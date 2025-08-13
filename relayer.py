# relayer.py 
import os
import json
import time
from pathlib import Path
from web3 import Web3
from dotenv import load_dotenv

# --- INITIAL SETUP ---
def load_configuration():
    script_location = Path(__file__)
    project_root = script_location.parent
    dotenv_path = project_root / '.env'
    load_dotenv(dotenv_path=dotenv_path)
    RELAYER_PRIVATE_KEY = os.getenv("RELAYER_PRIVATE_KEY")
    SOURCE_CHAIN_ID = int(os.getenv("SOURCE_CHAIN_ID"))
    DESTINATION_CHAIN_ID = int(os.getenv("DESTINATION_CHAIN_ID"))
    all_chain_ids = list(set([SOURCE_CHAIN_ID, DESTINATION_CHAIN_ID]))
    chains_config = {}
    for chain_id in all_chain_ids:
        rpc_url = os.getenv(f"CHAIN_{chain_id}_RPC_URL")
        if not rpc_url:
            raise ValueError(f"RPC URL for chain {chain_id} is not set.")
        chains_config[chain_id] = {
            "rpc_url": rpc_url,
            "source_bridge_address": os.getenv(f"CHAIN_{chain_id}_SOURCE_BRIDGE_ADDRESS"),
            "dest_bridge_address": os.getenv(f"CHAIN_{chain_id}_DEST_BRIDGE_ADDRESS"),
            "wrapped_nft_address": os.getenv(f"CHAIN_{chain_id}_WRAPPED_NFT_ADDRESS"),
            "original_nft_address": os.getenv(f"CHAIN_{chain_id}_SOURCE_NFT_ADDRESS") # For unlock
        }
    print(" Configuration loaded for chains:", all_chain_ids)
    return RELAYER_PRIVATE_KEY, chains_config

def initialize_connections(config):
    connections = {}
    script_dir = os.path.dirname(__file__)
    abi_path = os.path.join(script_dir, './artifacts/contracts/Bridge.sol/Bridge.json')
    try:
        with open(abi_path, 'r') as f:
            bridge_abi = json.load(f)['abi']
    except FileNotFoundError:
        print(f" ABI file not found. compile contracts")
        raise
    for chain_id, chain_data in config.items():
        w3 = Web3(Web3.HTTPProvider(chain_data['rpc_url']))
        if not w3.is_connected():
            raise ConnectionError(f"Failed to connect to chain {chain_id}")
        source_bridge = w3.eth.contract(address=Web3.to_checksum_address(chain_data['source_bridge_address']), abi=bridge_abi) if chain_data.get('source_bridge_address') else None
        dest_bridge = w3.eth.contract(address=Web3.to_checksum_address(chain_data['dest_bridge_address']), abi=bridge_abi) if chain_data.get('dest_bridge_address') else None
        connections[chain_id] = {"w3": w3, "source_bridge": source_bridge, "dest_bridge": dest_bridge}
        print(f"   - Connected to Chain ID: {chain_id}")
    return connections
    
last_scanned_blocks = {}
def scan_for_events(chain_id, connection):
    # This function does not need to be changed.
    w3 = connection["w3"]
    source_bridge = connection.get("source_bridge")
    dest_bridge = connection.get("dest_bridge")
    all_events = []
    
    if chain_id not in last_scanned_blocks:
        last_scanned_blocks[chain_id] = w3.eth.get_block_number() - 1
    from_block = last_scanned_blocks[chain_id] + 1
    to_block = w3.eth.get_block_number()
    if from_block > to_block: return []
    
    print(f"Scanning Chain {chain_id}: Blocks {from_block} -> {to_block}")
    
    if source_bridge:
        lock_filter = source_bridge.events.NFTLocked.create_filter(from_block=from_block, to_block=to_block)
        all_events.extend(lock_filter.get_all_entries())
    if dest_bridge:
        burn_filter = dest_bridge.events.NFTLocked.create_filter(from_block=from_block, to_block=to_block)
        all_events.extend(burn_filter.get_all_entries())

    last_scanned_blocks[chain_id] = to_block
    return all_events

def handle_event(event, connections, relayer_account, chains_config):
    # This function is correct and does not need changes.
    args = event['args']
    nonce = args['nonce']
    emitting_bridge_address = Web3.to_checksum_address(event['address'])
    print("\n" + "="*50)
    print(f" New Event Detected! Nonce: {nonce}")
    print(f"   - Emitted by bridge: {emitting_bridge_address}")
    SOURCE_CHAIN_ID = int(os.getenv("SOURCE_CHAIN_ID"))
    DESTINATION_CHAIN_ID = int(os.getenv("DESTINATION_CHAIN_ID"))
    source_bridge_address = chains_config[SOURCE_CHAIN_ID].get("source_bridge_address")
    dest_bridge_address = chains_config[DESTINATION_CHAIN_ID].get("dest_bridge_address")
    tx_type = ""
    try:
        if source_bridge_address and emitting_bridge_address == Web3.to_checksum_address(source_bridge_address):
            tx_type = "Mint"
            dest_chain_id = args['destinationChainId']
            print(f"   - Type: Lock Event. Preparing to {tx_type} on chain {dest_chain_id}.")
            dest_connection = connections[dest_chain_id]
            dest_w3 = dest_connection["w3"]
            mint_bridge_contract = dest_connection.get("dest_bridge")
            wrapped_nft_address = chains_config[dest_chain_id].get("wrapped_nft_address")
            if not mint_bridge_contract or not wrapped_nft_address:
                print(f" Mint config missing for chain {dest_chain_id}. Skipping."); return
            is_processed = mint_bridge_contract.functions.processedNonces(nonce).call()
            if is_processed:
                print(f"Nonce {nonce} already processed. Skipping."); return
            tx_function = mint_bridge_contract.functions.mint(args['owner'], Web3.to_checksum_address(wrapped_nft_address), args['tokenId'], nonce)
        elif dest_bridge_address and emitting_bridge_address == Web3.to_checksum_address(dest_bridge_address):
            tx_type = "Unlock"
            dest_chain_id = args['destinationChainId']
            print(f"   - Type: Burn Event. Preparing to {tx_type} on chain {dest_chain_id}.")
            unlock_connection = connections[dest_chain_id]
            dest_w3 = unlock_connection["w3"]
            unlock_bridge_contract = unlock_connection.get("source_bridge")
            original_nft_address = chains_config[dest_chain_id].get("original_nft_address")
            if not unlock_bridge_contract or not original_nft_address:
                print(f" Unlock config missing for chain {dest_chain_id}. Skipping."); return
            is_processed = unlock_bridge_contract.functions.processedNonces(nonce).call()
            if is_processed:
                print(f" Nonce {nonce} already processed. Skipping."); return
            tx_function = unlock_bridge_contract.functions.unlock(args['owner'], Web3.to_checksum_address(original_nft_address), args['tokenId'], nonce)
        else:
            print(f" Event from unknown bridge address {emitting_bridge_address}. Skipping."); return
        
        tx_nonce = dest_w3.eth.get_transaction_count(relayer_account.address)
        transaction = tx_function.build_transaction({'from': relayer_account.address, 'nonce': tx_nonce, 'gas': 500000, 'gasPrice': dest_w3.eth.gas_price, 'chainId': dest_chain_id})
        signed_tx = relayer_account.sign_transaction(transaction)
        tx_hash = dest_w3.eth.send_raw_transaction(signed_tx.raw_transaction)
        print(f"   - {tx_type} transaction sent! Hash: {tx_hash.hex()}")
        dest_w3.eth.wait_for_transaction_receipt(tx_hash, timeout=180)
        print(f" {tx_type} successful!")
    except Exception as e:
        if tx_type: print(f" {tx_type} failed: {e}")
        else: print(f"An error occurred: {e}")
    print("="*50 + "\n")


# --- MAIN EXECUTION ---
if __name__ == '__main__':
    print("Starting Cross-Chain Relayer...")
    private_key, chains_config = load_configuration()
    temp_w3 = Web3()
    relayer_account = temp_w3.eth.account.from_key(private_key)
    print(f"Relayer address: {relayer_account.address}")
    try:
        connections = initialize_connections(chains_config)
    except Exception as e:
        print(f" Could not initialize connections. Error: {e}"); exit()
    
    print("\n Relayer is running and listening for events on all configured chains...")
    
    while True:
        try:
            for chain_id, conn in connections.items():
                new_events = scan_for_events(chain_id, conn)
                if new_events:
                    for event in new_events:
                        handle_event(event, connections, relayer_account, chains_config)
            time.sleep(15)
        except Exception as e:
            print(f"An error occurred in the main loop: {e}"); time.sleep(30)

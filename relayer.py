# relayer.py (Final Version with Transaction Sending Logic)

import os
import json
import time
from pathlib import Path
from web3 import Web3
from dotenv import load_dotenv
from web3.providers.rpc import HTTPProvider

# --- INITIAL SETUP ---
def load_configuration():
    """
    Loads configuration from the .env file located in the project root,
    making it runnable from any path.
    """
    # FINAL FIX: Build the path to the .env file in the project's root directory
    # __file__ is the path to the current script (relayer.py)
    # .parent gives the directory of the script (relayer/)
    # .parent again gives the parent of that directory (the project root)
    script_dir = Path(__file__).parent
    project_root = script_dir.parent
    dotenv_path = project_root / '.env'
    
    # Load the .env file from the specific path
    load_dotenv(dotenv_path=dotenv_path)
    
    # --- The rest of the function remains the same ---
    RELAYER_PRIVATE_KEY = os.getenv("RELAYER_PRIVATE_KEY")
    supported_chain_ids_str = os.getenv("SUPPORTED_CHAIN_IDS")
    
    if not all([RELAYER_PRIVATE_KEY, supported_chain_ids_str]):
        print(f"❌ Could not find .env file at path: {dotenv_path}")
        raise ValueError("RELAYER_PRIVATE_KEY or SUPPORTED_CHAIN_IDS not set in .env")
    
    supported_chain_ids = [int(chain_id) for chain_id in supported_chain_ids_str.split(',')]
    chains_config = {}
    for chain_id in supported_chain_ids:
        rpc_url = os.getenv(f"CHAIN_{chain_id}_RPC_URL")
        source_bridge_address = os.getenv(f"CHAIN_{chain_id}_SOURCE_BRIDGE_ADDRESS")
        dest_bridge_address = os.getenv(f"CHAIN_{chain_id}_DEST_BRIDGE_ADDRESS")
        wrapped_nft_address = os.getenv(f"CHAIN_{chain_id}_WRAPPED_NFT_ADDRESS")
        
        if not rpc_url:
            raise ValueError(f"Config for chain {chain_id} is incomplete.")
        chains_config[chain_id] = {
            "rpc_url": rpc_url,
            "source_bridge_address": source_bridge_address,
            "dest_bridge_address": dest_bridge_address,
            "wrapped_nft_address": wrapped_nft_address
        }
        
    print("✅ Configuration loaded for chains:", supported_chain_ids)
    return RELAYER_PRIVATE_KEY, chains_config

def initialize_connections(config):
    connections = {}
    script_dir = os.path.dirname(__file__)
    abi_path = os.path.join(script_dir, '../artifacts/contracts/Bridge.sol/Bridge.json')
    try:
        with open(abi_path, 'r') as f:
            bridge_abi = json.load(f)['abi']
    except FileNotFoundError:
        print(f"❌ ABI file not found. Did you compile your contracts?")
        raise
        
    for chain_id, chain_data in config.items():
        http_provider = HTTPProvider(chain_data['rpc_url'], request_kwargs={'timeout': 60})
        w3 = Web3(http_provider)
        if not w3.is_connected():
            raise ConnectionError(f"Failed to connect to chain {chain_id}")
            
        # We might have different bridge contracts on the same chain for simulation
        source_bridge = w3.eth.contract(address=Web3.to_checksum_address(chain_data['source_bridge_address']), abi=bridge_abi) if chain_data['source_bridge_address'] else None
        dest_bridge = w3.eth.contract(address=Web3.to_checksum_address(chain_data['dest_bridge_address']), abi=bridge_abi) if chain_data['dest_bridge_address'] else None

        connections[chain_id] = {"w3": w3, "source_bridge": source_bridge, "dest_bridge": dest_bridge}
        print(f"   - Connected to Chain ID: {chain_id}")
    return connections

# --- CORE RELAYER LOGIC ---
last_scanned_blocks = {}

def scan_for_events(chain_id, connection):
    w3 = connection["w3"]
    # We only listen for events on the source bridge
    bridge_contract = connection["source_bridge"]
    if not bridge_contract:
        return []

    if chain_id not in last_scanned_blocks:
        last_scanned_blocks[chain_id] = w3.eth.get_block_number() - 1
    from_block = last_scanned_blocks[chain_id] + 1
    to_block = w3.eth.get_block_number()
    if from_block > to_block:
        return []
    print(f"Scanning Chain {chain_id}: Blocks {from_block} -> {to_block}")
    event_filter = bridge_contract.events.NFTLocked.create_filter(from_block=from_block, to_block=to_block)
    events = event_filter.get_all_entries()
    last_scanned_blocks[chain_id] = to_block
    return events

def handle_event(event, connections, relayer_account, chains_config):
    args = event['args']
    dest_chain_id = args['destinationChainId']

    print("\n" + "="*50)
    print("🔥 New Event Found! Initiating Relay Process...")
    print(f"   - Destination Chain ID: {dest_chain_id}, Nonce: {args['nonce']}")
    
    if dest_chain_id not in connections:
        print(f"⚠️ Destination chain {dest_chain_id} is not supported. Skipping.")
        return

    dest_connection = connections[dest_chain_id]
    dest_w3 = dest_connection["w3"]
    dest_bridge_contract = dest_connection["dest_bridge"]
    wrapped_nft_addr = chains_config[dest_chain_id].get("wrapped_nft_address")
    
    if not dest_bridge_contract or not wrapped_nft_addr:
        print(f"❌ Destination bridge or wrapped NFT not configured for chain {dest_chain_id}. Skipping.")
        return
        
    is_processed = dest_bridge_contract.functions.processedNonces(args['nonce']).call()
    if is_processed:
        print(f"ℹ️ Nonce {args['nonce']} already processed on chain {dest_chain_id}. Skipping.")
        return
        
    print(f"   - Action: Relaying 'mint' transaction to chain {dest_chain_id}...")

    try:
        tx_nonce = dest_w3.eth.get_transaction_count(relayer_account.address)
        
        # Build the 'mint' transaction
        mint_tx = dest_bridge_contract.functions.mint(
            args['owner'],
            Web3.to_checksum_address(wrapped_nft_addr),
            args['tokenId'],
            args['nonce']
        ).build_transaction({
            'from': relayer_account.address,
            'nonce': tx_nonce,
            'gas': 500000,
            'gasPrice': dest_w3.eth.gas_price
        })

        signed_tx = relayer_account.sign_transaction(mint_tx)
        tx_hash = dest_w3.eth.send_raw_transaction(signed_tx.raw_transaction)
        print(f"   - Transaction sent! Hash: {tx_hash.hex()}")

        print("   - Waiting for transaction receipt...")
        tx_receipt = dest_w3.eth.wait_for_transaction_receipt(tx_hash, timeout=120)
        
        if tx_receipt.status == 1:
            print(f"✅ Relay successful! Transaction confirmed in block {tx_receipt.blockNumber}.")
        else:
            print(f"❌ Relay failed! Transaction reverted on destination chain.")
        print("="*50 + "\n")

    except Exception as e:
        print(f"An error occurred while handling event: {e}")

# --- MAIN EXECUTION ---
if __name__ == '__main__':
    print("🚀 Starting Modular Cross-Chain Relayer...")
    private_key, chains_config = load_configuration()
    
    temp_w3 = Web3()
    relayer_account = temp_w3.eth.account.from_key(private_key)
    print(f"Relayer address: {relayer_account.address}")
    
    try:
        connections = initialize_connections(chains_config)
    except Exception as e:
        print(f"❌ Could not initialize connections. Error: {e}")
        exit()
    
    print("\n📡 Relayer is running and listening for events...")
    
    while True:
        try:
            for chain_id, conn in connections.items():
                new_events = scan_for_events(chain_id, conn)
                if new_events:
                    for event in new_events:
                        handle_event(event, connections, relayer_account, chains_config)
            time.sleep(15)
        except Exception as e:
            print(f"An error occurred in the main loop: {e}")
            time.sleep(30)
// src/App.tsx

import { useState, useEffect } from 'react';
import { ethers, BrowserProvider, Contract } from 'ethers';
import './App.css';

import MarketplaceAbi from './abis/Marketplace.json';
import NftAbi from './abis/MyNFT.json';
import BridgeAbi from './abis/Bridge.json';
import { config } from './config';

interface Listing { tokenId: number; seller: string; price: string; }

function App() {
  const [account, setAccount] = useState<string | null>(null);
  const [provider, setProvider] = useState<BrowserProvider | null>(null);
  const [networkConfig, setNetworkConfig] = useState<any>(null);
  const [marketplaceContract, setMarketplaceContract] = useState<Contract | null>(null);
  const [bridgeContract, setBridgeContract] = useState<Contract | null>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [tokenIdToList, setTokenIdToList] = useState<string>('');
  const [priceToList, setPriceToList] = useState<string>('');
  const [tokenIdToTransfer, setTokenIdToTransfer] = useState<string>('');
  const [nftAddressToTransfer, setNftAddressToTransfer] = useState<string>('');
  const [statusMessage, setStatusMessage] = useState<string>('');
  const [nftContract, setNftContract] = useState<Contract | null>(null);



  useEffect(() => {
    const setupApp = async () => {
      if (provider) {
        const network = await provider.getNetwork();
        const chainId = Number(network.chainId);
        const currentNetworkConfig = config[chainId];
        if (!currentNetworkConfig) { /* ... */ return; }
        setNetworkConfig(currentNetworkConfig);
        setStatusMessage(`Connected to ${currentNetworkConfig.chainName}`);

        const signer = await provider.getSigner();
        
        // Initialize all contracts that exist on the current network
        if (currentNetworkConfig.marketplaceAddress) {
          setMarketplaceContract(new ethers.Contract(currentNetworkConfig.marketplaceAddress, MarketplaceAbi.abi, signer));
        }
        const nftAddr = currentNetworkConfig.nftAddress || currentNetworkConfig.wrappedNftAddress;
        if (nftAddr) {
          setNftContract(new ethers.Contract(nftAddr, NftAbi.abi, signer));
        }
        const bridgeAddr = currentNetworkConfig.sourceBridgeAddress || currentNetworkConfig.destBridgeAddress;
        if (bridgeAddr) {
          setBridgeContract(new ethers.Contract(bridgeAddr, BridgeAbi.abi, signer));
        }
      }
    };
    setupApp();
  }, [provider, account]);
  
  // Function to connect to the user's MetaMask wallet
  const connectWallet = async () => {
    if (window.ethereum) {
      try {
        const browserProvider = new ethers.BrowserProvider(window.ethereum);
        const accounts = await browserProvider.send('eth_requestAccounts', []);
        setProvider(browserProvider);
        setAccount(accounts[0]);

        // Listen for network or account changes to automatically reload the app state
        window.ethereum.on('chainChanged', () => window.location.reload());
        window.ethereum.on('accountsChanged', () => window.location.reload());

      } catch (error) { 
        console.error("Error connecting wallet:", error);
        setStatusMessage("Failed to connect wallet.");
      }
    } else { 
      alert("Please install MetaMask!"); 
    }
  };

  // Function to lock an NFT on a source chain
 
  const handleLock = async () => {
    if (!provider || !bridgeContract || !nftAddressToTransfer || !tokenIdToTransfer || !networkConfig) {
        alert("Please fill all fields and connect your wallet.");
        return;
    }
    
    setStatusMessage(`Verifying ownership...`);
    try {
        const signer = await provider.getSigner();
        const userAddress = await signer.getAddress();
        
        const userNftContract = new ethers.Contract(nftAddressToTransfer, NftAbi.abi, signer);
        const readOnlyNftContract = new ethers.Contract(nftAddressToTransfer, NftAbi.abi, provider);

        // --- FINAL PRE-start CHECK ---
        console.log("--- Pre-start Check ---");
        console.log(`1. Account connected in MetaMask: ${userAddress}`);
        console.log(`2. NFT Contract Address entered in UI: ${nftAddressToTransfer}`);
        console.log(`3. Token ID entered in UI: ${tokenIdToTransfer}`);
        
        const actualOwner = await readOnlyNftContract.ownerOf(tokenIdToTransfer);
        console.log(`4. Actual owner of Token ${tokenIdToTransfer} on-chain is: ${actualOwner}`);

        if (userAddress.toLowerCase() !== actualOwner.toLowerCase()) {
            const errorMessage = "OWNERSHIP MISMATCH! The connected account does not own this NFT.";
            console.error(errorMessage);
            setStatusMessage(errorMessage);
            alert(errorMessage);
            return;
        }
        console.log(" Ownership verified successfully.");
        // --- END OF PRE-start CHECK ---

        setStatusMessage(`1/2 - Approving bridge for the token...`);
        const approveTx = await userNftContract.approve(networkConfig.sourceBridgeAddress, tokenIdToTransfer);
        await approveTx.wait();

        setStatusMessage(`2/2 - Locking token for transfer...`);
        const lockTx = await bridgeContract.lock(nftAddressToTransfer, tokenIdToTransfer, networkConfig.destinationChainId);
        await lockTx.wait();

        setStatusMessage(` Success! Token locked. Check your relayer's console.`);
    } catch (error) {
        console.error("Lock failed:", error);
        setStatusMessage("Lock transaction failed. Check console for details.");
    }
  };


  // Function to burn a wrapped NFT on a destination chain to initiate the return
  const handleBurn = async () => {
    if (!bridgeContract || !networkConfig?.wrappedNftAddress || !tokenIdToTransfer) {
        alert("Please enter the Token ID of the wrapped NFT you want to return.");
        return;
    }

    setStatusMessage(`Returning Token ID ${tokenIdToTransfer}...`);
    try {
        const returnChainId = networkConfig.returnChainId;
        // The user calls the burn function on the bridge, providing the wrapped NFT address
        const burnTx = await bridgeContract.burn(networkConfig.wrappedNftAddress, tokenIdToTransfer, returnChainId);
        await burnTx.wait();
        
        setStatusMessage(` Success! Token ${tokenIdToTransfer} burned. The relayer will now unlock the original.`);
    } catch (error) {
        console.error("Burn failed:", error);
        setStatusMessage("Burn transaction failed. Check console for details.");
    }
  };


  const fetchListings = async () => {
    if (!marketplaceContract || !provider) { alert("Marketplace not available on this network."); return; }
    setStatusMessage("Fetching market items...");
    try {
      const latestBlock = await provider.getBlockNumber();
      // Scan the last 50,000 blocks
      const fromBlock = Math.max(0, latestBlock - 50000);

      const filter = marketplaceContract.filters.ItemListed();
      const events = await marketplaceContract.queryFilter(filter, fromBlock, latestBlock);
      
      const items = await Promise.all(events.map(async (event: any) => {
        const listing = await marketplaceContract.listings(event.args.nftAddress, event.args.tokenId);
        if (listing.isForSale) {
            return {
                tokenId: Number(event.args.tokenId),
                nftAddress: event.args.nftAddress,
                seller: event.args.seller,
                price: ethers.formatEther(event.args.price),
            };
        }
        return null;
      }));
      const activeItems = items.filter(item => item !== null) as Listing[];
      setListings(activeItems);
      setStatusMessage(activeItems.length > 0 ? "" : "No items currently listed.");
    } catch (error) {
      console.error("Could not fetch listings:", error);
      setStatusMessage("Failed to fetch listings.");
    }
  };

  const handleListItem = async () => {
    if (!provider) { alert("Please connect your wallet first."); return; }
    const nftAddr = networkConfig?.nftAddress || networkConfig?.wrappedNftAddress;
    if (!marketplaceContract || !nftAddr || !tokenIdToList || !priceToList) {
        alert("Please fill all fields.");
        return;
    }
    const nftToApprove = new ethers.Contract(nftAddr, NftAbi.abi, await provider.getSigner());

    setStatusMessage("Processing... Please check MetaMask.");
    try {
      const approveTx = await nftToApprove.approve(networkConfig.marketplaceAddress, tokenIdToList, { gasLimit: 300000 });
      await approveTx.wait();
      const priceInWei = ethers.parseEther(priceToList);
      const listItemTx = await marketplaceContract.listItem(nftAddr, tokenIdToList, priceInWei);
      await listItemTx.wait();
      setStatusMessage(`Success! Token ID ${tokenIdToList} is now for sale.`);
      fetchListings();
    } catch (error) {
      console.error("Listing failed:", error);
      setStatusMessage("An error occurred during listing.");
    }
  };

  const handleBuyItem = async (listing: any) => {
    if (!marketplaceContract || !provider) return;
    setStatusMessage(`Buying Token ID ${listing.tokenId}...`);
    try {
      const priceInWei = ethers.parseEther(listing.price);
      const buyTx = await marketplaceContract.buyItem(listing.nftAddress, listing.tokenId, { value: priceInWei });
      await buyTx.wait();
      setStatusMessage(`Success! You now own Token ID ${listing.tokenId}.`);
      fetchListings();
    } catch (error) {
      console.error("Buy item failed:", error);
      setStatusMessage("An error occurred during purchase.");
    }
  };

  return (
    <div className="App">
      <header className="App-header">
        <h1>Cross-Chain NFT Market</h1>
        {networkConfig ? <h3>Network: {networkConfig.chainName}</h3> : <h3>Not Connected</h3>}
        {account ? <p>Connected: {`${account.substring(0, 6)}...`}</p> : <button onClick={connectWallet}>Connect Wallet</button>}
        <hr />

        {/* Transfer/Return Section */}
        {account && (
          networkConfig?.isSourceChain ? (
            <div className="form-section">
              <h2>Transfer NFT to Destination</h2>
              <input type="text" placeholder="NFT Contract Address" value={nftAddressToTransfer} onChange={(e) => setNftAddressToTransfer(e.target.value)} />
              <input type="text" placeholder="Token ID to transfer" value={tokenIdToTransfer} onChange={(e) => setTokenIdToTransfer(e.target.value)} />
              <button onClick={handleLock}>Lock & Transfer</button>
            </div>
          ) : (
            <div className="form-section">
              <h2>Return NFT to Source</h2>
              <input type="text" placeholder="Token ID to return" value={tokenIdToTransfer} onChange={(e) => setTokenIdToTransfer(e.target.value)} />
              <button onClick={handleBurn}>Burn & Return</button>
            </div>
          )
        )}
        <hr />
        
        {/* Marketplace Section */}
        {account && marketplaceContract && (
          <>
            <div className="form-section">
              <h2>List Your NFT for Sale</h2>
              <input type="text" placeholder="Token ID to list" value={tokenIdToList} onChange={(e) => setTokenIdToList(e.target.value)} />
              <input 
                type="text" 
                placeholder={`Price in ${networkConfig?.currencySymbol || 'Crypto'}`} 
                value={priceToList}
                onChange={(e) => setPriceToList(e.target.value)} 
              />
              <button onClick={handleListItem}>List Item</button>
            </div>
            
            <div className="marketplace-section">
              <h2>Marketplace Items</h2>
              <button onClick={fetchListings}>Refresh List</button>
              <div className="listings-container">
                {listings.map((listing, index) => (
                  <div key={index} className="listing-item">
                    <p>Token ID: {listing.tokenId}</p>
                    <p>Price: {listing.price} {networkConfig?.currencySymbol}</p>
                    <button onClick={() => handleBuyItem(listing)}>Buy</button>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
        
        {statusMessage && <p className="status-message">{statusMessage}</p>}
      </header>
    </div>
  );
}

export default App;

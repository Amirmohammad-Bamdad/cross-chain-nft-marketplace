// src/App.tsx (THE COMPLETE AND FINAL VERSION)

import { useState, useEffect } from 'react';
import { ethers, BrowserProvider, Contract } from 'ethers';
import './App.css';

// Import ABIs
import MarketplaceAbi from './abis/Marketplace.json';
import NftAbi from './abis/MyNFT.json';
import BridgeAbi from './abis/Bridge.json';

// Define an interface for our listing data for TypeScript
interface Listing {
  tokenId: number;
  seller: string;
  price: string; // We'll store it as a formatted string
}

// Define our target network details for local testing
const TARGET_CHAIN_ID = 1337;
const TARGET_CHAIN_ID_HEX = '0x539'; // Hexadecimal representation of 1337

function App() {
  // State variables
  const [account, setAccount] = useState<string | null>(null);
  const [provider, setProvider] = useState<BrowserProvider | null>(null);
  const [marketplaceContract, setMarketplaceContract] = useState<Contract | null>(null);
  const [nftContract, setNftContract] = useState<Contract | null>(null);
  const [bridgeContract, setBridgeContract] = useState<Contract | null>(null); // New state for Bridge contract
  const [listings, setListings] = useState<Listing[]>([]);
  const [tokenIdToList, setTokenIdToList] = useState<string>('');
  const [priceToList, setPriceToList] = useState<string>('');
  const [tokenIdToTransfer, setTokenIdToTransfer] = useState<string>(''); // New state for transfer input
  const [statusMessage, setStatusMessage] = useState<string>('');

  // --- Contract Addresses (from your local deployment) ---
  // IMPORTANT: Replace these with the actual addresses from your deployment output
  const marketplaceAddress = "0x2279B7A0a67DB372996a5FaB50D91eAA73d2eBe6"; 
  const nftAddress = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
  const bridgeAddress = "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0"; 

  // This effect hook handles contract initialization after wallet connection
  useEffect(() => {
    const initializeContracts = async () => {
      if (provider) {
        const signer = await provider.getSigner();
        setMarketplaceContract(new ethers.Contract(marketplaceAddress, MarketplaceAbi.abi, signer));
        setNftContract(new ethers.Contract(nftAddress, NftAbi.abi, signer));
        setBridgeContract(new ethers.Contract(bridgeAddress, BridgeAbi.abi, signer)); // Initialize Bridge contract
        console.log("All contracts initialized successfully.");
      }
    };
    initializeContracts();
  }, [provider]);

  // Function to check for the correct network and prompt a switch
  const checkAndSwitchNetwork = async (currentProvider: BrowserProvider): Promise<boolean> => {
    try {
      const network = await currentProvider.getNetwork();
      if (network.chainId !== BigInt(TARGET_CHAIN_ID)) {
        setStatusMessage("Please switch to the Hardhat network in MetaMask.");
        await window.ethereum.request({
          method: 'wallet_switchEthereumChain',
          params: [{ chainId: TARGET_CHAIN_ID_HEX }],
        });
        // A simple reload is the easiest way to re-initialize the app state after a network switch
        window.location.reload();
      }
      return true;
    } catch (error) {
      console.error("Failed to switch network:", error);
      setStatusMessage("Failed to switch network. Please add Hardhat (ID 1337) manually.");
      return false;
    }
  };

  // Function to connect to the user's wallet
  const connectWallet = async () => {
    if (window.ethereum) {
      try {
        const browserProvider = new ethers.BrowserProvider(window.ethereum);
        await checkAndSwitchNetwork(browserProvider);
        const accounts = await browserProvider.send('eth_requestAccounts', []);
        setAccount(accounts[0]);
        setProvider(browserProvider);
      } catch (error) {
        console.error("Error connecting wallet:", error);
      }
    } else {
      alert("Please install MetaMask!");
    }
  };

  // Function to fetch listed items from the marketplace
  const fetchListings = async () => {
    if (!marketplaceContract) { alert("Please connect wallet first."); return; }
    setStatusMessage("Fetching market items...");
    try {
      const filter = marketplaceContract.filters.ItemListed();
      const events = await marketplaceContract.queryFilter(filter);
      // This is a simplified logic. A real app would also check for sold/cancelled events.
      const items = events.map((event: any) => ({
        tokenId: Number(event.args.tokenId),
        seller: event.args.seller,
        price: ethers.formatEther(event.args.price),
      }));
      setListings(items);
      setStatusMessage(items.length > 0 ? "" : "No items currently listed.");
    } catch (error) {
      console.error("Could not fetch listings:", error);
      setStatusMessage("Failed to fetch listings.");
    }
  };

  // Function to handle the two-step process of listing an NFT
  const handleListItem = async () => {
    if (!provider) return;
    const networkOK = await checkAndSwitchNetwork(provider);
    if (!networkOK) { setStatusMessage("Please switch to the correct network first."); return; }
    if (!marketplaceContract || !nftContract || !tokenIdToList || !priceToList) { alert("Please fill in all fields."); return; }
    
    setStatusMessage("Processing... Please check MetaMask.");
    try {
      setStatusMessage(`1/2 - Approving marketplace for Token ID ${tokenIdToList}...`);
      const approveTx = await nftContract.approve(marketplaceAddress, tokenIdToList);
      await approveTx.wait();
      
      setStatusMessage(`2/2 - Listing Token ID ${tokenIdToList} for ${priceToList} ETH...`);
      const priceInWei = ethers.parseEther(priceToList);
      const listItemTx = await marketplaceContract.listItem(nftAddress, tokenIdToList, priceInWei);
      await listItemTx.wait();
      
      setStatusMessage(`Success! Token ID ${tokenIdToList} is now for sale.`);
      fetchListings();
    } catch (error) {
      console.error("Listing failed:", error);
      setStatusMessage("An error occurred during listing.");
    }
  };

  const handleBuyItem = async (listing: Listing) => {
    if (!marketplaceContract || !provider) {
      alert("Please connect your wallet first.");
      return;
    }

    // First, ensure we are on the correct network
    const networkOK = await checkAndSwitchNetwork(provider);
    if (!networkOK) {
        setStatusMessage("Please switch to the correct network to buy an item.");
        return;
    }

    setStatusMessage(`Buying Token ID ${listing.tokenId}... Please check MetaMask.`);
    try {
      // Convert the price from ETH string back to Wei for the transaction
      const priceInWei = ethers.parseEther(listing.price);

      // Call the buyItem function on the contract, sending the ETH value along
      const buyTx = await marketplaceContract.buyItem(
        nftAddress,
        listing.tokenId,
        { value: priceInWei } // This is how you send Ether with a transaction
      );
      
      await buyTx.wait();

      setStatusMessage(`Success! You now own Token ID ${listing.tokenId}.`);
      // Refresh the list to show the item is gone
      fetchListings();

    } catch (error) {
      console.error("Buy item failed:", error);
      setStatusMessage("An error occurred during purchase.");
    }
  };

  const handleTransfer = async () => {
    if (!bridgeContract || !nftContract || !provider || !tokenIdToTransfer) {
      alert("Please connect wallet and enter a Token ID.");
      return;
    }
    const networkOK = await checkAndSwitchNetwork(provider);
    if (!networkOK) { setStatusMessage("Please switch to the correct network first."); return; }

    setStatusMessage(`Transferring Token ID ${tokenIdToTransfer}... Check MetaMask.`);
    try {
      // Step 1: Approve the Bridge contract to manage this NFT
      setStatusMessage(`1/2 - Approving bridge for Token ID ${tokenIdToTransfer}...`);
      const approveTx = await nftContract.approve(bridgeAddress, tokenIdToTransfer, { gasLimit: 300000 });
      await approveTx.wait();

      // Step 2: Call the 'lock' function on the Bridge contract
      setStatusMessage(`2/2 - Locking Token ID ${tokenIdToTransfer}...`);
      // For local test, we send it to the same chain ID, the relayer will handle the logic
      const destinationChainId = 1337; 
      const lockTx = await bridgeContract.lock(nftAddress, tokenIdToTransfer, destinationChainId);
      await lockTx.wait();

      setStatusMessage(`✅ Success! Token ID ${tokenIdToTransfer} is locked. Check your relayer's console!`);
    } catch (error) {
      console.error("Transfer failed:", error);
      setStatusMessage("An error occurred during transfer.");
    }
  };

  // --- THIS IS THE FULL AND CORRECT JSX/HTML PART ---
  return (
    <div className="App">
      <header className="App-header">
        <h1>Cross-Chain NFT Marketplace</h1>
        
        {account ? (
          <div>
            <p>Connected: {`${account.substring(0, 6)}...${account.substring(account.length - 4)}`}</p>
          </div>
        ) : (
          <button onClick={connectWallet}>Connect Wallet</button>
        )}

        {account && (
          <div className="form-section">
            <h2>List Your NFT</h2>
            <input 
              type="text" 
              placeholder="Token ID to list" 
              value={tokenIdToList}
              onChange={(e) => setTokenIdToList(e.target.value)}
            />
            <input 
              type="text" 
              placeholder="Price in ETH (e.g., 0.1)" 
              value={priceToList}
              onChange={(e) => setPriceToList(e.target.value)}
            />
            <button onClick={handleListItem}>List Item</button>
          </div>
        )}
        
        {account && (
          <div className="form-section">
              <h2>Transfer Your NFT Cross-Chain</h2>
              <input 
                type="text" 
                placeholder="Token ID to transfer" 
                value={tokenIdToTransfer}
                onChange={(e) => setTokenIdToTransfer(e.target.value)}
              />
              <button onClick={handleTransfer}>Transfer to Destination</button>
          </div>
        )}

        <div className="marketplace-section">
          <h2>Marketplace Items</h2>
          <button onClick={fetchListings}>Refresh List</button>
          <div className="listings-container">
            {listings.length > 0 ? (
              listings.map((listing, index) => (
                <div key={index} className="listing-item">
                  <p>Token ID: {listing.tokenId}</p>
                  <p>Price: {listing.price} ETH</p>
                  <p>Seller: {`${listing.seller.substring(0, 6)}...`}</p>
                  <button onClick={() => handleBuyItem(listing)}>Buy</button>
                </div>
              ))
            ) : (
              <p>No items found.</p>
            )}
          </div>
        </div>

        {statusMessage && <p className="status-message">{statusMessage}</p>}
      </header>
    </div>
  );
}

export default App;
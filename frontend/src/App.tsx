// src/App.tsx

import { useState, useEffect } from 'react';
import { ethers, BrowserProvider, Contract } from 'ethers';
import './App.css';

// Import all necessary ABIs and the central config file
import NftAbi from './abis/MyNFT.json'; // This ABI works for any standard ERC721
import BridgeAbi from './abis/Bridge.json';
import { config } from './config';

function App() {
  // State variables for wallet and network connection
  const [account, setAccount] = useState<string | null>(null);
  const [provider, setProvider] = useState<BrowserProvider | null>(null);
  const [networkConfig, setNetworkConfig] = useState<any>(null);
  
  // State variables for contract instances
  const [bridgeContract, setBridgeContract] = useState<Contract | null>(null);
  
  // State variables for form inputs
  const [tokenIdToTransfer, setTokenIdToTransfer] = useState<string>('');
  const [nftAddressToTransfer, setNftAddressToTransfer] = useState<string>('');
  
  // State variable for user feedback
  const [statusMessage, setStatusMessage] = useState<string>('');

  // This effect hook initializes the application based on the connected network
  useEffect(() => {
    const setupApp = async () => {
      if (provider) {
        const network = await provider.getNetwork();
        const chainId = Number(network.chainId);
        const currentNetworkConfig = config[chainId];
        
        if (!currentNetworkConfig) {
          setStatusMessage(`Unsupported Network! Please switch to a supported network.`);
          setNetworkConfig(null);
          setBridgeContract(null);
          return;
        }
        
        setNetworkConfig(currentNetworkConfig);
        setStatusMessage(`Connected to ${currentNetworkConfig.chainName}`);

        const signer = await provider.getSigner();
        
        // Dynamically initialize the correct bridge contract for the current network
        const bridgeAddr = currentNetworkConfig.sourceBridgeAddress || currentNetworkConfig.destBridgeAddress;
        if (bridgeAddr) {
          setBridgeContract(new ethers.Contract(bridgeAddr, BridgeAbi.abi, signer));
        }
        
        console.log(`App initialized for chain ${currentNetworkConfig.chainName}`);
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
    if (!bridgeContract || !provider || !nftAddressToTransfer || !tokenIdToTransfer || !networkConfig) {
        alert("Please fill in both NFT Contract Address and Token ID.");
        return;
    }
    
    setStatusMessage(`Processing transfer for Token ${tokenIdToTransfer}...`);
    try {
        const signer = await provider.getSigner();
        // Create a dynamic contract instance for the user's specific NFT
        const userNftContract = new ethers.Contract(nftAddressToTransfer, NftAbi.abi, signer);

        // Step 1: Approve the Bridge contract to manage this NFT
        setStatusMessage(`1/2 - Approving bridge for the token...`);
        const approveTx = await userNftContract.approve(networkConfig.sourceBridgeAddress, tokenIdToTransfer);
        await approveTx.wait();

        // Step 2: Call the 'lock' function on the Bridge contract
        setStatusMessage(`2/2 - Locking token for transfer to chain ${networkConfig.destinationChainId}...`);
        const lockTx = await bridgeContract.lock(nftAddressToTransfer, tokenIdToTransfer, networkConfig.destinationChainId);
        await lockTx.wait();

        setStatusMessage(`✅ Success! Token locked. Check your relayer's console.`);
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
        
        setStatusMessage(`✅ Success! Token ${tokenIdToTransfer} burned. The relayer will now unlock the original.`);
    } catch (error) {
        console.error("Burn failed:", error);
        setStatusMessage("Burn transaction failed. Check console for details.");
    }
  };

  return (
    <div className="App">
      <header className="App-header">
        <h1>Generic Cross-Chain NFT Bridge</h1>
        
        {networkConfig ? <h3>Network: {networkConfig.chainName}</h3> : <h3>Not Connected</h3>}
        
        {account ? (
          <p>Connected: {`${account.substring(0, 6)}...${account.substring(account.length - 4)}`}</p>
        ) : (
          <button onClick={connectWallet}>Connect Wallet</button>
        )}
        
        <hr />

        {/* Dynamic UI: Show the correct form based on the connected network */}
        {account && (
          networkConfig?.isSourceChain ? (
            <div className="form-section">
              <h2>Transfer NFT to Destination</h2>
              <input 
                type="text" 
                placeholder="NFT Contract Address" 
                value={nftAddressToTransfer}
                onChange={(e) => setNftAddressToTransfer(e.target.value)}
              />
              <input 
                type="text" 
                placeholder="Token ID to transfer" 
                value={tokenIdToTransfer}
                onChange={(e) => setTokenIdToTransfer(e.target.value)}
              />
              <button onClick={handleLock}>Lock & Transfer</button>
            </div>
          ) : (
            <div className="form-section">
              <h2>Return NFT to Source</h2>
              <input 
                type="text" 
                placeholder="Token ID to return" 
                value={tokenIdToTransfer}
                onChange={(e) => setTokenIdToTransfer(e.target.value)}
              />
              <button onClick={handleBurn}>Burn & Return</button>
            </div>
          )
        )}

        {statusMessage && <p className="status-message">{statusMessage}</p>}
      </header>
    </div>
  );
}

export default App;

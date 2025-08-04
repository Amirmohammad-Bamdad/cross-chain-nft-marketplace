// Define an interface for the structure of each network's configuration
interface NetworkConfig {
    chainName: string;
    rpcUrl: string;
    chainId: number;
    chainIdHex: string;
    isSourceChain: boolean; // Is this a source chain for original NFTs?
    marketplaceAddress?: string;
    nftAddress?: string;
    sourceBridgeAddress?: string;
    destBridgeAddress?: string;
    wrappedNftAddress?: string;
    destinationChainId?: number; // The chain ID this network's bridge points to
    returnChainId?: number; // The chain ID to return to
}

// Define a mapping type for our config object
type Config = {
    [key: number]: NetworkConfig;
};

// This is our central configuration object
export const config: Config = {
    // Hardhat Local Network Configuration
    1337: {
        chainName: 'Hardhat Local Network',
        rpcUrl: 'http://127.0.0.1:8545',
        chainId: 1337,
        chainIdHex: '0x539',
        marketplaceAddress: "LOCALHOST_MARKETPLACE_ADDRESS",
        nftAddress: "LOCALHOST_MyNFT_ADDRESS",
        sourceBridgeAddress: "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0",
        destBridgeAddress: "0xCf7Ed3AccA5a467e9e704C703E8D87F634fB0Fc9",
        wrappedNftAddress: "LOCALHOST_WRAPPED_NFT_ADDRESS",
        destinationChainId: 1337, // For local testing, it points to itself
        isSourceChain: true,
        returnChainId: 1337
    },
    // Sepolia Testnet Configuration
    11155111: {
        chainName: 'Sepolia Testnet',
        rpcUrl: 'YOUR_SEPOLIA_RPC_URL', // From .env
        chainId: 11155111,
        chainIdHex: '0xaa36a7',
        isSourceChain: true,
        marketplaceAddress: "0x7f6633A577d6E263c5a9c9200867F930067E59F5",
        nftAddress: "0x72DA230eeb7B36ee69427Ca847E7c16406BE3f26",
        sourceBridgeAddress: "0x17Cca51cc1f31f7189b44D997D1E66826Ac4C30f",
        destinationChainId: 80002, // Points to Amoy
    },
    // Polygon Amoy Testnet Configuration
    80002: {
        chainName: 'Polygon Amoy',
        rpcUrl: 'YOUR_AMOY_RPC_URL', // From .env
        chainId: 80002,
        chainIdHex: '0x13882',
        isSourceChain: false,
        destBridgeAddress: "YOUR_AMOY_DEST_BRIDGE_ADDRESS",
        wrappedNftAddress: "YOUR_AMOY_WRAPPED_NFT_ADDRESS",
        returnChainId: 11155111, // Points BACK to Sepolia
    }
};
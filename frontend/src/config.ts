// Define an interface for the structure of each network's configuration
interface NetworkConfig {
    chainName: string;
    chainId: number;
    chainIdHex: string;
    isSourceChain: boolean;
    marketplaceAddress?: string;
    nftAddress?: string;
    sourceBridgeAddress?: string;
    destBridgeAddress?: string;
    wrappedNftAddress?: string;
    destinationChainId?: number;
    returnChainId?: number;
}

// Define a mapping type for our config object
type Config = {
    [key: number]: NetworkConfig;
};
const allChains: Config = {
    1337: {
        chainName: 'Hardhat Local Network',
        chainId: 1337,
        chainIdHex: '0x539',
        isSourceChain: true,
    },
    11155111: {
        chainName: 'Sepolia Testnet',
        chainId: 11155111,
        chainIdHex: '0xaa36a7',
        isSourceChain: true,
    },
    80002: {
        chainName: 'Polygon Amoy',
        chainId: 80002,
        chainIdHex: '0x13882',
        isSourceChain: false,
    }
};

const SOURCE_CHAIN_ID = parseInt(import.meta.env.VITE_SOURCE_CHAIN_ID || '0');
const DESTINATION_CHAIN_ID = parseInt(import.meta.env.VITE_DESTINATION_CHAIN_ID || '0');

export const config: Config = {
    // Configuration for the Source Chain
    [SOURCE_CHAIN_ID]: {
        ...allChains[SOURCE_CHAIN_ID], // Load static info like name and hex id
        marketplaceAddress: import.meta.env.VITE_MARKETPLACE_ADDRESS,
        nftAddress: import.meta.env.VITE_SOURCE_NFT_ADDRESS,
        sourceBridgeAddress: import.meta.env.VITE_SOURCE_BRIDGE_ADDRESS,
        destinationChainId: DESTINATION_CHAIN_ID, // Dynamically set the destination
    },
    // Configuration for the Destination Chain
    [DESTINATION_CHAIN_ID]: {
        ...allChains[DESTINATION_CHAIN_ID], // Load static info
        destBridgeAddress: import.meta.env.VITE_DESTINATION_BRIDGE_ADDRESS,
        wrappedNftAddress: import.meta.env.VITE_WRAPPED_NFT_ADDRESS,
        returnChainId: SOURCE_CHAIN_ID, // Dynamically set the return path
    },
    // We can also include the localhost config for easy switching
    1337: {
        ...allChains[1337],
        marketplaceAddress: import.meta.env.VITE_LOCALHOST_MARKETPLACE_ADDRESS,
        nftAddress: import.meta.env.VITE_LOCALHOST_NFT_ADDRESS,
        sourceBridgeAddress: import.meta.env.VITE_LOCALHOST_SOURCE_BRIDGE_ADDRESS,
        destBridgeAddress: import.meta.env.VITE_LOCALHOST_DEST_BRIDGE_ADDRESS,
        wrappedNftAddress: import.meta.env.VITE_LOCALHOST_WRAPPED_NFT_ADDRESS,
        destinationChainId: 1337,
        returnChainId: 1337
    }
};
// hardhat.config.ts (Final Version for MetaMask Compatibility)

import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";
import "dotenv/config";

const SEPOLIA_RPC_URL = process.env.CHAIN_11155111_RPC_URL || "";
const AMOY_RPC_URL = process.env.CHAIN_80002_RPC_URL || "";
const PRIVATE_KEY = process.env.RELAYER_PRIVATE_KEY || "";

const config: HardhatUserConfig = {
  solidity: "0.8.20",

  defaultNetwork: "hardhat",

  networks: {
    // This configuration block is now fully compatible with MetaMask
    hardhat: {
      chainId: 1337,
      // --- THE MAGIC FIX FOR METAMASK ---
      // We set these values to 0 to avoid gas estimation issues with MetaMask.
      //initialBaseFeePerGas: 0,
      gasPrice: 8000000000, 
      // ------------------------------------
    },
    localhost: {
      url: "http://127.0.0.1:8545/",
      chainId: 1337,
    },
    sepolia: {
      url: SEPOLIA_RPC_URL,
      accounts: [PRIVATE_KEY],
      chainId: 11155111,
    },
    amoy: {
      url: AMOY_RPC_URL,
      accounts: [PRIVATE_KEY],
      chainId: 80002,
    },
  },
};

export default config;
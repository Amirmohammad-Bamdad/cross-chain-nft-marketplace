# Cross-Chain NFT Marketplace

A decentralized cross-chain NFT marketplace built with **Hardhat**, **Solidity**, **TypeScript**, and a custom **Python Relayer**. This project enables users to mint, list, and trade NFTs across different blockchain networks seamlessly.

## 🛠 Tech Stack

* **Smart Contracts:** Solidity, Hardhat, TypeChain
* **Cross-Chain Bridge / Relayer:** Python (`relayer.py`)
* **Frontend:** TypeScript (located in `/frontend`)
* **Tooling & Deployment:** Hardhat Ignition, Hardhat Scripts

## 📂 Project Structure

```text
├── contracts/          # Solidity smart contracts
├── frontend/           # Frontend application
├── ignition/modules/   # Hardhat Ignition deployment modules
├── scripts/            # Deployment and interaction scripts
├── test/               # Smart contract unit and integration tests
├── typechain-types/    # Generated TypeScript typings for contracts
├── hardhat.config.ts   # Hardhat configuration
├── relayer.py          # Python cross-chain event relayer
└── deployment_info.txt # Deployed contract addresses and network info

// scripts/lock_nft.ts (Corrected for Public Testnets)

import { ethers } from "hardhat";

async function main() {
    // We only have one signer, the deployer, who also acts as the user.
    const [deployer] = await ethers.getSigners();
    
    // Paste the addresses from your deployment output here
    const bridgeAddress = "0x9fE46736679d2D9a65F0992F2272dE9f3c7fa6e0"; 
    const nftAddress = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
    
    const bridge = await ethers.getContractAt("Bridge", bridgeAddress);
    const nft = await ethers.getContractAt("MyNFT", nftAddress);

    const tokenId = 0;
    const destinationChainId = 80002; // Polygon Amoy Testnet ID

    console.log(`Account ${deployer.address} is approving bridge to spend NFT ${tokenId}...`);
    await nft.connect(deployer).approve(bridgeAddress, tokenId);

    console.log(`Locking NFT ${tokenId} for transfer to chain ${destinationChainId}...`);
    const tx = await bridge.connect(deployer).lock(nftAddress, tokenId, destinationChainId);
    
    console.log("Transaction sent, waiting for confirmation...");
    await tx.wait();

    console.log("✅ NFT locked successfully! Check your relayer's console.");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
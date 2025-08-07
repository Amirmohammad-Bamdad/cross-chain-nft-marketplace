// scripts/lock_nft.ts
import { ethers } from "hardhat";

async function main() {
    // Read arguments from the command line
    const bridgeAddress = process.argv[2];
    const nftAddress = process.argv[3];
    const tokenId = process.argv[4];
    const destinationChainId = process.argv[5];

    if (!bridgeAddress || !nftAddress || !tokenId || !destinationChainId) {
        console.error("Please provide all required arguments:");
        console.error("Usage: npx hardhat run scripts/lock_nft.ts --network <network> <bridgeAddress> <nftAddress> <tokenId> <destinationChainId>");
        process.exit(1);
    }

    const [user] = await ethers.getSigners();
    console.log(`Using account: ${user.address}`);
    
    const bridge = await ethers.getContractAt("Bridge", bridgeAddress);
    const nft = await ethers.getContractAt("MyNFT", nftAddress); // Using MyNFT ABI as a generic ERC721 interface

    console.log(`Approving bridge (${bridgeAddress}) to spend NFT contract ${nftAddress}, token ${tokenId}...`);
    const approveTx = await nft.connect(user).approve(bridgeAddress, tokenId);
    await approveTx.wait();
    console.log("Approval successful.");

    console.log(`Locking token ${tokenId} for transfer to chain ${destinationChainId}...`);
    const lockTx = await bridge.connect(user).lock(nftAddress, tokenId, destinationChainId);
    await lockTx.wait();

    console.log("NFT locked successfully! Check your relayer's console.");
}

main().catch(error => { 
  console.error(error); 
  process.exitCode = 1; 
});
// scripts/deploy-destination.ts

import { ethers } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log(`Deploying destination contracts with the account: ${deployer.address}`);

  // Deploy CrossChainNFT (The wrapped asset)
  const CrossChainNFTFactory = await ethers.getContractFactory("CrossChainNFT");
  const wrappedNft = await CrossChainNFTFactory.deploy(deployer.address);
  await wrappedNft.waitForDeployment();
  const wrappedNftAddress = await wrappedNft.getAddress();
  console.log(` -> WrappedNFT (CrossChainNFT) deployed to: ${wrappedNftAddress}`);

  // Deploy the Destination Bridge
  const BridgeFactory = await ethers.getContractFactory("Bridge");
  const bridgeDest = await BridgeFactory.deploy(deployer.address); // Deployer is the relayer
  await bridgeDest.waitForDeployment();
  const bridgeDestAddress = await bridgeDest.getAddress();
  console.log(` -> Destination Bridge deployed to: ${bridgeDestAddress}`);
  
  const MarketplaceFactory = await ethers.getContractFactory("Marketplace");
  const marketplace = await MarketplaceFactory.deploy();
  await marketplace.waitForDeployment();
  console.log(` -> Marketplace (for wrapped NFTs) deployed to: ${await marketplace.getAddress()}`);
  
  
  console.log("\nConfiguring destination contracts...");
  
  // Add the wrapped NFT to the bridge's supported list
  const tx1 = await bridgeDest.connect(deployer).addSupportedWrapped(wrappedNftAddress);
  await tx1.wait();
  console.log(` -> Destination Bridge now supports the WrappedNFT contract.`);

  // Transfer ownership of the WrappedNFT to the Destination Bridge
  const tx2 = await wrappedNft.connect(deployer).transferOwnership(bridgeDestAddress);
  await tx2.wait();
  console.log(" -> WrappedNFT ownership transferred to Destination Bridge.");
  console.log("\n Destination chain deployment complete!");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

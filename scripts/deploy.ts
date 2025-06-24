// scripts/deploy.ts (Corrected for Public Testnets)

import { ethers } from "hardhat";

async function main() {
  console.log("Deploying contracts...");
  // On a public network, getSigners() returns an array with only ONE signer: the one from your private key.
  const [deployer] = await ethers.getSigners();
  
  console.log("Deployer & Relayer account:", deployer.address);

  // 1. Deploy Asset Contracts
  const MyNFTFactory = await ethers.getContractFactory("MyNFT");
  const originalNft = await MyNFTFactory.deploy(deployer.address); // Deployer is the owner of the NFT contract
  await originalNft.waitForDeployment();
  const originalNftAddress = await originalNft.getAddress();
  console.log(` -> OriginalNFT (MyNFT) deployed to: ${originalNftAddress}`);

  const CrossChainNFTFactory = await ethers.getContractFactory("CrossChainNFT");
  const wrappedNft = await CrossChainNFTFactory.deploy(deployer.address); // Deployer is the initial owner
  await wrappedNft.waitForDeployment();
  const wrappedNftAddress = await wrappedNft.getAddress();
  console.log(` -> WrappedNFT (CrossChainNFT) deployed to: ${wrappedNftAddress}`);

  // 2. Deploy Bridge Contracts, configuring the deployer's address as the relayer
  const BridgeFactory = await ethers.getContractFactory("Bridge");
  const bridgeSource = await BridgeFactory.deploy(deployer.address);
  await bridgeSource.waitForDeployment();
  const bridgeSourceAddress = await bridgeSource.getAddress();
  console.log(` -> Source Bridge deployed to: ${bridgeSourceAddress}`);
  
  const bridgeDest = await BridgeFactory.deploy(deployer.address);
  await bridgeDest.waitForDeployment();
  const bridgeDestAddress = await bridgeDest.getAddress();
  console.log(` -> Destination Bridge deployed to: ${bridgeDestAddress}`);

  // 3. Configure the Bridges
  console.log("\nConfiguring bridges...");
  await bridgeSource.connect(deployer).addSupportedOriginal(originalNftAddress);
  await bridgeDest.connect(deployer).addSupportedWrapped(wrappedNftAddress);
  console.log(" -> Supported assets configured.");

  // 4. Transfer ownership of WrappedNFT to the Destination Bridge
  await wrappedNft.connect(deployer).transferOwnership(bridgeDestAddress);
  console.log(" -> WrappedNFT ownership transferred to Destination Bridge.");

  // 5. Mint an initial NFT to the deployer account itself for testing
  console.log("\nMinting initial NFT for the deployer account...");
  await originalNft.connect(deployer).safeMint(deployer.address);
  console.log(` -> Minted token with ID 0 to deployer: ${deployer.address}`);

  const ownerOfToken0 = await originalNft.ownerOf(0);
  console.log(` -> Verified owner of token 0: ${ownerOfToken0}`); 

  const MarketplaceFactory = await ethers.getContractFactory("Marketplace");
  const marketplace = await MarketplaceFactory.deploy();
  await marketplace.waitForDeployment();
  console.log(` -> Marketplace deployed to: ${await marketplace.getAddress()}`);

  console.log("\n✅ Deployment and configuration complete!");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
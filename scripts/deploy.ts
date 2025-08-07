// scripts/deploy.ts
import { ethers } from "hardhat";

// A simple helper function to wait for a few seconds
function delay(ms: number) {
    return new Promise( resolve => setTimeout(resolve, ms) );
}

async function main() {
  console.log("Deploying contracts...");
  const [deployer] = await ethers.getSigners();
  
  console.log("Deployer & Relayer account:", deployer.address);

  // Deploy all contracts...
  const MyNFTFactory = await ethers.getContractFactory("MyNFT");
  const originalNft = await MyNFTFactory.deploy(deployer.address);
  await originalNft.waitForDeployment();
  const originalNftAddress = await originalNft.getAddress();
  console.log(` -> OriginalNFT (MyNFT) deployed to: ${originalNftAddress}`);

  const CrossChainNFTFactory = await ethers.getContractFactory("CrossChainNFT");
  const wrappedNft = await CrossChainNFTFactory.deploy(deployer.address);
  await wrappedNft.waitForDeployment();
  const wrappedNftAddress = await wrappedNft.getAddress();
  console.log(` -> WrappedNFT (CrossChainNFT) deployed to: ${wrappedNftAddress}`);
  
  const MarketplaceFactory = await ethers.getContractFactory("Marketplace");
  const marketplace = await MarketplaceFactory.deploy();
  await marketplace.waitForDeployment();
  console.log(` -> Marketplace deployed to: ${await marketplace.getAddress()}`);

  const BridgeFactory = await ethers.getContractFactory("Bridge");
  const bridgeSource = await BridgeFactory.deploy(deployer.address);
  await bridgeSource.waitForDeployment();
  const bridgeSourceAddress = await bridgeSource.getAddress();
  console.log(` -> Source Bridge deployed to: ${bridgeSourceAddress}`);
  
  const bridgeDest = await BridgeFactory.deploy(deployer.address);
  await bridgeDest.waitForDeployment();
  const bridgeDestAddress = await bridgeDest.getAddress();
  console.log(` -> Destination Bridge deployed to: ${bridgeDestAddress}`);

  console.log("\nConfiguring bridges...");
  const tx1 = await bridgeSource.connect(deployer).addSupportedOriginal(originalNftAddress);
  await tx1.wait();
  const tx2 = await bridgeDest.connect(deployer).addSupportedWrapped(wrappedNftAddress);
  await tx2.wait();
  console.log(" -> Supported assets configured.");

  const tx3 = await wrappedNft.connect(deployer).transferOwnership(bridgeDestAddress);
  await tx3.wait();
  console.log(" -> WrappedNFT ownership transferred to Destination Bridge.");

  console.log("\nMinting 1 initial NFT for the deployer account...");
  const mintTx = await originalNft.connect(deployer).safeMint(deployer.address);
  console.log(` -> Minting token with ID 0... Tx hash: ${mintTx.hash}`);
  await mintTx.wait();
  console.log(` -> Confirmed mint for token ID 0.`);
  
  // FINAL FIX IS HERE: Wait for 10 seconds to allow network to sync
  console.log("\nWaiting for 10 seconds for network synchronization...");
  await delay(10000); // Wait for 10 seconds (10000 milliseconds)

  console.log("\nVerifying ownership...");
  const ownerOfToken0 = await originalNft.ownerOf(0);
  console.log(` -> Verified owner of token 0: ${ownerOfToken0}`);

  if (ownerOfToken0.toLowerCase() === deployer.address.toLowerCase()) {
    console.log("✅ Ownership verification successful!");
  } else {
    console.log("❌ CRITICAL ERROR: Ownership verification failed!");
  }

  console.log("\n✅ Deployment and configuration complete!");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
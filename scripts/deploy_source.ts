// scripts/deploy-source.ts
import { ethers } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log(`Deploying source contracts with the account: ${deployer.address}`);

  // Deploy MyNFT (The original asset)
  const MyNFTFactory = await ethers.getContractFactory("MyNFT");
  const originalNft = await MyNFTFactory.deploy(deployer.address);
  await originalNft.waitForDeployment();
  console.log(` -> OriginalNFT (MyNFT) deployed to: ${await originalNft.getAddress()}`);

  // Deploy Marketplace
  const MarketplaceFactory = await ethers.getContractFactory("Marketplace");
  const marketplace = await MarketplaceFactory.deploy();
  await marketplace.waitForDeployment();
  console.log(` -> Marketplace deployed to: ${await marketplace.getAddress()}`);

  // Deploy the Source Bridge
  const BridgeFactory = await ethers.getContractFactory("Bridge");
  const bridgeSource = await BridgeFactory.deploy(deployer.address); // Assuming deployer is the relayer for now
  await bridgeSource.waitForDeployment();
  console.log(` -> Source Bridge deployed to: ${await bridgeSource.getAddress()}`);

  console.log("\n Source chain deployment complete!");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
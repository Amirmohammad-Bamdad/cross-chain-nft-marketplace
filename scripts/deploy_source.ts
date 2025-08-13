
import { ethers } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log(`Deploying source contracts with the account: ${deployer.address}`);

  // Deploy MyNFT (The original asset)
  const MyNFTFactory = await ethers.getContractFactory("MyNFT");
  const originalNft = await MyNFTFactory.deploy(deployer.address);
  await originalNft.waitForDeployment();
  const originalNftAddress = await originalNft.getAddress();
  console.log(` -> OriginalNFT (MyNFT) deployed to: ${originalNftAddress}`);

  // Deploy Marketplace
  const MarketplaceFactory = await ethers.getContractFactory("Marketplace");
  const marketplace = await MarketplaceFactory.deploy();
  await marketplace.waitForDeployment();
  console.log(` -> Marketplace deployed to: ${await marketplace.getAddress()}`);
  
  // Deploy the Source Bridge
  const BridgeFactory = await ethers.getContractFactory("Bridge");
  const bridgeSource = await BridgeFactory.deploy(deployer.address);
  await bridgeSource.waitForDeployment();
  const bridgeSourceAddress = await bridgeSource.getAddress();
  console.log(` -> Source Bridge deployed to: ${bridgeSourceAddress}`);
  
  // --- Configure the MyNFT contract ---
  console.log("\nConfiguring the MyNFT contract...");
  const baseURITx = await originalNft.connect(deployer).setBaseURI("https://api.mynft.com/token/");
  await baseURITx.wait();
  console.log(" -> MyNFT base URI configured.");

  console.log("\nConfiguring the source bridge...");
  const tx = await bridgeSource.connect(deployer).addSupportedOriginal(originalNftAddress);
  await tx.wait();
  console.log(` -> Bridge now supports the MyNFT contract at ${originalNftAddress}`);

  console.log("\nMinting 1 initial NFT for the deployer account...");
  const mintTx = await originalNft.connect(deployer).safeMint(deployer.address);
  console.log(` -> Mint transaction sent, waiting for confirmation... Hash: ${mintTx.hash}`);
  await mintTx.wait();
  console.log(" -> Mint transaction confirmed.");
  
  console.log("\n Source chain deployment complete!");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
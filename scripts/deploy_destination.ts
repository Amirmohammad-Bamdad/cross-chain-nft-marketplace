// scripts/deploy-destination.ts
import { ethers } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();
  console.log(`Deploying destination contracts with the account: ${deployer.address}`);

  // Deploy CrossChainNFT (The wrapped asset)
  const CrossChainNFTFactory = await ethers.getContractFactory("CrossChainNFT");
  const wrappedNft = await CrossChainNFTFactory.deploy(ethers.ZeroAddress); // Initially owned by no one
  await wrappedNft.waitForDeployment();
  console.log(` -> WrappedNFT (CrossChainNFT) deployed to: ${await wrappedNft.getAddress()}`);

  // Deploy the Destination Bridge
  const BridgeFactory = await ethers.getContractFactory("Bridge");
  const bridgeDest = await BridgeFactory.deploy(deployer.address); // Assuming deployer is the relayer
  await bridgeDest.waitForDeployment();
  console.log(` -> Destination Bridge deployed to: ${await bridgeDest.getAddress()}`);

  console.log("\nConfiguring destination contracts...");
  // Transfer ownership of the WrappedNFT to the Destination Bridge
  const tx = await wrappedNft.connect(deployer).transferOwnership(await bridgeDest.getAddress());
  await tx.wait();
  console.log(" -> WrappedNFT ownership transferred to Destination Bridge.");

  console.log("\n Destination chain deployment complete!");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
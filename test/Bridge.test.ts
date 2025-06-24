// test/Bridge.test.ts (Final Corrected Test File)

const { expect } = require("chai");
const { ethers } = require("hardhat");
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { MyNFT, CrossChainNFT, Bridge } from "../typechain-types";

describe("General Purpose Bridge - Integration Test", function () {
    let originalNft: MyNFT;
    let wrappedNft: CrossChainNFT;
    let bridgeSource: Bridge;
    let bridgeDest: Bridge;
    let owner: HardhatEthersSigner;
    let user: HardhatEthersSigner;
    let relayer: HardhatEthersSigner;

    const SOURCE_CHAIN_ID = 1;
    const DEST_CHAIN_ID = 2;

    beforeEach(async function () {
        [owner, user, relayer] = await ethers.getSigners();
        const MyNFTFactory = await ethers.getContractFactory("MyNFT");
        originalNft = await MyNFTFactory.deploy(owner.address);
        const CrossChainNFTFactory = await ethers.getContractFactory("CrossChainNFT");
        wrappedNft = await CrossChainNFTFactory.deploy(owner.address);
        const BridgeFactory = await ethers.getContractFactory("Bridge");
        bridgeSource = await BridgeFactory.deploy(relayer.address);
        bridgeDest = await BridgeFactory.deploy(relayer.address);
        await originalNft.connect(owner).safeMint(user.address);
    });

    describe("Admin Functions & Configuration", function () {
        it("Should allow the owner to add supported assets", async function () {
            const originalNftAddress = await originalNft.getAddress();
            await bridgeSource.connect(owner).addSupportedOriginal(originalNftAddress);
            expect(await bridgeSource.supportedOriginals(originalNftAddress)).to.be.true;
        });
        it("Should NOT allow a non-owner to add assets", async function () {
            const originalNftAddress = await originalNft.getAddress();
            await expect(
                bridgeSource.connect(user).addSupportedOriginal(originalNftAddress)
            ).to.be.revertedWithCustomError(bridgeSource, "OwnableUnauthorizedAccount");
        });
    });

    describe("Full Cross-Chain Flow", function () {
        beforeEach(async function() {
            const originalNftAddress = await originalNft.getAddress();
            const wrappedNftAddress = await wrappedNft.getAddress();
            await bridgeSource.connect(owner).addSupportedOriginal(originalNftAddress);
            await bridgeDest.connect(owner).addSupportedWrapped(wrappedNftAddress);
            await wrappedNft.connect(owner).transferOwnership(await bridgeDest.getAddress());
        });

        it("Should handle the full lock-and-mint flow correctly", async function () {
            const tokenId = 0;
            const originalNftAddress = await originalNft.getAddress();
            const wrappedNftAddress = await wrappedNft.getAddress();

            await originalNft.connect(user).approve(await bridgeSource.getAddress(), tokenId);
            await expect(bridgeSource.connect(user).lock(originalNftAddress, tokenId, DEST_CHAIN_ID))
                .to.emit(bridgeSource, "NFTLocked");

            expect(await originalNft.ownerOf(tokenId)).to.equal(await bridgeSource.getAddress());

            const nonce = 0;
            await bridgeDest.connect(relayer).mint(user.address, wrappedNftAddress, tokenId, nonce);
            
            expect(await wrappedNft.ownerOf(tokenId)).to.equal(user.address);
            expect(await bridgeDest.processedNonces(nonce)).to.be.true;
        });

        it("Should handle the full burn-and-unlock flow correctly", async function () {
            const tokenId = 0;
            const originalNftAddress = await originalNft.getAddress();
            const wrappedNftAddress = await wrappedNft.getAddress();
            const nonceLock = 0;

            await originalNft.connect(user).approve(await bridgeSource.getAddress(), tokenId);
            await bridgeSource.connect(user).lock(originalNftAddress, tokenId, DEST_CHAIN_ID);
            await bridgeDest.connect(relayer).mint(user.address, wrappedNftAddress, tokenId, nonceLock);

            const nonceForUnlock = 1; 
            await expect(bridgeDest.connect(user).burn(wrappedNftAddress, tokenId, SOURCE_CHAIN_ID))
                .to.emit(bridgeDest, "NFTLocked");

            // FINAL FIX IS HERE: Check for the correct custom error.
            await expect(wrappedNft.ownerOf(tokenId))
                .to.be.revertedWithCustomError(wrappedNft, "ERC721NonexistentToken")
                .withArgs(tokenId);

            await bridgeSource.connect(relayer).unlock(user.address, originalNftAddress, tokenId, nonceForUnlock);

            expect(await originalNft.ownerOf(tokenId)).to.equal(user.address);
        });
    });
});
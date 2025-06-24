import { expect } from "chai";
const { ethers } = require("hardhat");
import { MyNFT, Marketplace } from "../typechain-types";
import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";

describe("Marketplace", function () {
    let marketplace: Marketplace;
    let myNFT: MyNFT;
    let owner: HardhatEthersSigner;
    let addr1: HardhatEthersSigner; // Seller of the NFT
    let addr2: HardhatEthersSigner; // Buyer of the NFT

    beforeEach(async function () {
        [owner, addr1, addr2] = await ethers.getSigners();
        
        const MyNFTFactory = await ethers.getContractFactory("MyNFT");
        myNFT = await MyNFTFactory.deploy(owner.address);
        
        const MarketplaceFactory = await ethers.getContractFactory("Marketplace");
        marketplace = await MarketplaceFactory.deploy();
        
        await myNFT.connect(owner).safeMint(addr1.address);
    });

    describe("Listing items", function () {
            const tokenId = 0;
            const price = ethers.parseEther("1.0"); // 1 ETH

            it("Should list an item and emit the ItemListed event", async function () {
                // addr1 must approve the marketplace to transfer the NFT
                await myNFT.connect(addr1).approve(await marketplace.getAddress(), tokenId);

                // Now, addr1 lists the item
                // We expect this transaction to emit an event
                await expect(
                    marketplace.connect(addr1).listItem(await myNFT.getAddress(), tokenId, price)
                    ).to.emit(marketplace, "ItemListed")
                 .withArgs(addr1.address, await myNFT.getAddress(), tokenId, price);

                // Verify the listing was created correctly in storage
                const listing = await marketplace.listings(await myNFT.getAddress(), tokenId);
                expect(listing.seller).to.equal(addr1.address);
                expect(listing.price).to.equal(price);
                expect(listing.isForSale).to.be.true;
            });

            it("Should fail if price is zero", async function () {
                await expect(
                    marketplace.connect(addr1).listItem(await myNFT.getAddress(), tokenId, 0)
                ).to.be.revertedWith("Marketplace: Price must be greater than zero");
            });

            it("Should fail if the marketplace is not approved", async function () {
                // Note: We are NOT calling approve() here
                await expect(
                    marketplace.connect(addr1).listItem(await myNFT.getAddress(), tokenId, price)
                ).to.be.revertedWith("Marketplace: Contract not approved to transfer this NFT");
            });
        });
    
        describe("Buying items", function () {
    const tokenId = 0;
    const price = ethers.parseEther("1.0");

    beforeEach(async function() {
        // In this block, we list an item before each "buy" test
        await myNFT.connect(addr1).approve(await marketplace.getAddress(), tokenId);
        await marketplace.connect(addr1).listItem(await myNFT.getAddress(), tokenId, price);
    });

        it("Should allow a user to buy an item, transfer NFT and funds", async function () {
            
            const sellerInitialBalance = await ethers.provider.getBalance(addr1.address);

            // addr2 buys the item, sending 1 ETH with the transaction
            const tx = await marketplace.connect(addr2).buyItem(await myNFT.getAddress(), tokenId, { value: price });
            await tx.wait(); // Wait for the transaction to be mined

            // Check new owner of the NFT
            expect(await myNFT.ownerOf(tokenId)).to.equal(addr2.address);
            
            // Check that the listing is marked as not for sale
            const listing = await marketplace.listings(await myNFT.getAddress(), tokenId);
            expect(listing.isForSale).to.be.false;

            // Check that the seller received the correct amount of Ether
            const sellerFinalBalance = await ethers.provider.getBalance(addr1.address);
            expect(sellerFinalBalance).to.equal(sellerInitialBalance + price);
        });
        
        it("Should fail if not enough Ether is sent", async function () {
            const insufficientPrice = ethers.parseEther("0.5");
            await expect(
                marketplace.connect(addr2).buyItem(await myNFT.getAddress(), tokenId, { value: insufficientPrice })
            ).to.be.revertedWith("Marketplace: Not enough Ether sent");
        });
    });

     describe("Cancelling items", function () {
        const tokenId = 0;
        const price = ethers.parseEther("1.0");

        beforeEach(async function() {
            await myNFT.connect(addr1).approve(await marketplace.getAddress(), tokenId);
            await marketplace.connect(addr1).listItem(await myNFT.getAddress(), tokenId, price);
        });

        it("Should allow the seller to cancel a listing", async function () {
            await expect(
                marketplace.connect(addr1).cancelListing(await myNFT.getAddress(), tokenId)
            ).to.emit(marketplace, "ItemCancelled");

            const listing = await marketplace.listings(await myNFT.getAddress(), tokenId);
            expect(listing.isForSale).to.be.false;
        });

        it("Should fail if a non-seller tries to cancel", async function () {
            await expect(
                marketplace.connect(addr2).cancelListing(await myNFT.getAddress(), tokenId)
            ).to.be.revertedWith("Marketplace: You are not the seller");
        });
    });
});
import { expect } from "chai";
import { ethers } from "hardhat";
import { MyNFT } from "../typechain-types"; 

describe("MyNFT", function () {
    let myNFT: MyNFT;
    let owner: any;
    let addr1: any;

    beforeEach(async function () {
        [owner, addr1] = await ethers.getSigners();

        const MyNFTFactory = await ethers.getContractFactory("MyNFT");
        myNFT = await MyNFTFactory.deploy(owner.address);
    });

    it("Should have correct name and symbol", async function () {
        expect(await myNFT.name()).to.equal("MyCrossChainNFT");
        expect(await myNFT.symbol()).to.equal("MCNFT");
    });

    it("Should allow the owner to mint an NFT", async function () {
        // Mint a token to addr1
        await myNFT.connect(owner).safeMint(addr1.address);
        
        // Check the owner of the newly minted token (tokenId 0)
        expect(await myNFT.ownerOf(0)).to.equal(addr1.address);
    });

    it("Should fail if a non-owner tries to mint", async function () {
        // Expect the transaction to be reverted
        await expect(
            myNFT.connect(addr1).safeMint(addr1.address)
        ).to.be.revertedWithCustomError(myNFT, "OwnableUnauthorizedAccount");
    });
});
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

/**
 * @title MyNFT
 * @dev Final and robust version.
 * Manually manages token IDs with a private counter variable to avoid
 * dependency issues with OpenZeppelin versions.
 */
contract MyNFT is ERC721, Ownable {
    // CHANGE: We are now managing the token ID with a simple private variable.
    // It starts at 0 by default.
    uint256 private _nextTokenId;

    constructor(address initialOwner)
        ERC721("MyCrossChainNFT", "MCNFT")
        Ownable(initialOwner)
    {}

    /**
     * @dev Mints a new NFT and assigns it to the 'to' address.
     * Only the owner of the contract can call this function.
     * @param to The address that will receive the minted NFT.
     * @return The ID of the newly minted token.
     */
    function safeMint(address to) public onlyOwner returns (uint256) {
        // Use the current value of our counter as the new token ID
        uint256 tokenId = _nextTokenId;
        
        // Increment the counter for the next mint
        _nextTokenId++;
        
        // Mint the new token
        _safeMint(to, tokenId);
        
        return tokenId;
    }
}
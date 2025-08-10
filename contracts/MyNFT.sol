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
    uint256 private _nextTokenId;

    string private _baseTokenURI;

    constructor(address initialOwner)
        ERC721("MyCrossChainNFT", "MCNFT")
        Ownable(initialOwner)
    {}

    function safeMint(address to) public onlyOwner returns (uint256) {
        // Use the current value of our counter as the new token ID
        uint256 tokenId = _nextTokenId;
        
        // Increment the counter for the next mint
        _nextTokenId++;
        
        // Mint the new token
        _safeMint(to, tokenId);
        
        return tokenId;
    }

    // set a base URI for metadata
    function setBaseURI(string memory baseURI) public onlyOwner {
        _baseTokenURI = baseURI;
    }

    function _baseURI() internal view override returns (string memory) {
        return _baseTokenURI;
    }
}
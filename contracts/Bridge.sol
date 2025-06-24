// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/access/Ownable.sol";
import "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import "@openzeppelin/contracts/token/ERC721/extensions/IERC721Metadata.sol";
import "@openzeppelin/contracts/token/ERC721/IERC721Receiver.sol";
import "./CrossChainNFT.sol"; 

contract Bridge is Ownable, IERC721Receiver {
    address public relayer;
    
    mapping(address => bool) public supportedOriginals;
    mapping(address => bool) public supportedWrapped;

    mapping(uint256 => bool) public processedNonces;

    event NFTLocked(
        address indexed owner,
        address indexed nftAddress,
        uint256 indexed tokenId,
        uint256 destinationChainId,
        string tokenURI,
        uint256 nonce
    );

    event NFTUnlocked(
        address indexed owner,
        address indexed nftAddress,
        uint256 tokenId,
        uint256 nonce
    );
    
    uint256 private _nonce;

    constructor(address _relayer) Ownable(msg.sender) {
        relayer = _relayer;
    }

    // --- ADMIN FUNCTIONS ---

    function addSupportedOriginal(address _nftAddress) public onlyOwner {
        supportedOriginals[_nftAddress] = true;
    }

    function addSupportedWrapped(address _nftAddress) public onlyOwner {
        supportedWrapped[_nftAddress] = true;
    }

    function removeSupportedOriginal(address _nftAddress) public onlyOwner {
        supportedOriginals[_nftAddress] = false;
    }

    function removeSupportedWrapped(address _nftAddress) public onlyOwner {
        supportedWrapped[_nftAddress] = false;
    }

    // --- CORE FUNCTIONS ---

    function lock(address nftAddress, uint256 tokenId, uint256 destinationChainId) external {
        require(supportedOriginals[nftAddress], "Bridge: This NFT is not supported");
        
        IERC721 originalNft = IERC721(nftAddress);
        require(originalNft.ownerOf(tokenId) == msg.sender, "Bridge: Not the owner");
        
        originalNft.safeTransferFrom(msg.sender, address(this), tokenId);
        
        string memory tokenURI = IERC721Metadata(nftAddress).tokenURI(tokenId);
        
        emit NFTLocked(msg.sender, nftAddress, tokenId, destinationChainId, tokenURI, _nonce);
        _nonce++;
    }

    // FINAL FIX is in this function:
    function mint(address to, address wrappedNftAddress, uint256 tokenId, /*string calldata originalTokenURI,*/ uint256 nonce) external {
        require(msg.sender == relayer, "Bridge: Not the relayer");
        require(supportedWrapped[wrappedNftAddress], "Bridge: This wrapped NFT is not supported");
        require(!processedNonces[nonce], "Bridge: Transaction already processed");

        processedNonces[nonce] = true;
        
        CrossChainNFT wrappedNft = CrossChainNFT(wrappedNftAddress);
        
        // The mint function is now called with the correct 2 arguments.
        // The tokenURI data from the event can be used by the relayer for off-chain purposes,
        // but is not needed for the on-chain mint function itself.
        wrappedNft.mint(to, tokenId);
    }
    
    function burn(address wrappedNftAddress, uint256 tokenId, uint256 destinationChainId) external {
        require(supportedWrapped[wrappedNftAddress], "Bridge: This wrapped NFT is not supported");
        
        CrossChainNFT wrappedNft = CrossChainNFT(wrappedNftAddress);
        address owner = wrappedNft.ownerOf(tokenId);
        require(owner == msg.sender, "Bridge: Not the owner of wrapped token");
        
        wrappedNft.burn(tokenId);
        
        emit NFTLocked(msg.sender, wrappedNftAddress, tokenId, destinationChainId, "", _nonce);
        _nonce++;
    }

    function unlock(address to, address originalNftAddress, uint256 tokenId, uint256 nonce) external {
        require(msg.sender == relayer, "Bridge: Not the relayer");
        require(supportedOriginals[originalNftAddress], "Bridge: This NFT is not supported");
        require(!processedNonces[nonce], "Bridge: Transaction already processed");

        processedNonces[nonce] = true;

        IERC721 originalNft = IERC721(originalNftAddress);
        originalNft.safeTransferFrom(address(this), to, tokenId);

        emit NFTUnlocked(to, originalNftAddress, tokenId, nonce);
    }
    
    function onERC721Received(
        address, /* operator */
        address, /* from */
        uint256, /* tokenId */
        bytes calldata /* data */
    ) external pure override returns (bytes4) {
        return this.onERC721Received.selector;
    }
}
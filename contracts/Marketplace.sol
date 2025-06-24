
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

import "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import "@openzeppelin/contracts/access/Ownable.sol";

contract Marketplace is Ownable {
    struct Listing {
        address seller;     
        address nftAddress; 
        uint256 tokenId;    
        uint256 price;     
        bool isForSale;    
    }

    // A mapping from NFT contract address to a list of NFT information (retrieved by NFT id)
    mapping(address => mapping(uint256 => Listing)) public listings;

    event ItemListed(
        address indexed seller,
        address indexed nftAddress,
        uint256 indexed tokenId,
        uint256 price
    );

    event ItemSold(
        address indexed seller,
        address indexed buyer,
        address indexed nftAddress,
        uint256 tokenId,
        uint256 price
    );

    event ItemCancelled(
        address indexed seller,
        address indexed nftAddress,
        uint256 indexed tokenId
    );

    constructor() Ownable(msg.sender) {}

    function listItem(address nftAddress, uint256 tokenId, uint256 price) external {
        require(price > 0, "Marketplace: Price must be greater than zero");

        IERC721 nft = IERC721(nftAddress);
        
        require(nft.ownerOf(tokenId) == msg.sender, "Marketplace: You are not the owner");
        
        require(
            nft.getApproved(tokenId) == address(this) || nft.isApprovedForAll(msg.sender, address(this)),
            "Marketplace: Contract not approved to transfer this NFT"
        );
   
        listings[nftAddress][tokenId] = Listing({
            seller: msg.sender,
            nftAddress: nftAddress,
            tokenId: tokenId,
            price: price,
            isForSale: true
        });

        emit ItemListed(msg.sender, nftAddress, tokenId, price);
    }

    function buyItem(address nftAddress, uint256 tokenId) external payable {
        
        Listing storage listing = listings[nftAddress][tokenId];

        require(listing.isForSale, "Marketplace: Item is not for sale");
        require(msg.value >= listing.price, "Marketplace: Not enough Ether sent");
        
        IERC721 nft = IERC721(nftAddress);

        // Change state BEFORE external calls to prevent re-entrancy attacks
        listing.isForSale = false;

        (bool success, ) = payable(listing.seller).call{value: listing.price}("");
        require(success, "Marketplace: Failed to send Ether to seller");

        nft.safeTransferFrom(listing.seller, msg.sender, tokenId);

        emit ItemSold(listing.seller, msg.sender, nftAddress, tokenId, listing.price);
    }

    function cancelListing(address nftAddress, uint256 tokenId) external {

        Listing storage listing = listings[nftAddress][tokenId];

        require(listing.isForSale, "Marketplace: Item is not for sale");
        require(listing.seller == msg.sender, "Marketplace: You are not the seller");

        listing.isForSale = false;

        emit ItemCancelled(msg.sender, nftAddress, tokenId);
    }
}
---
topic: tokens
subject: ERC721A for minting many NFTs in one transaction
checked: 2026-11-30
source: Chiru Labs, ERC721A README, migration guide, design documentation, tips documentation, and repository releases and metadata
---

# ERC721A cuts the gas of a batch mint and moves the cost of each owner to its first transfer

ERC721A implements `IERC721` and cuts the gas of minting several tokens in one transaction. Token IDs are minted in order, and `_mint` takes a quantity, not a token ID: `_mint(msg.sender, quantity)`. It writes the owner only at the first token of a batch, then writes each token's owner at its first transfer. The design page, last changed on 2022-06-11, measures the first transfer of the 5th token from a batch of 10 at 92,822 gas, against 45,331 for OpenZeppelin's ERC721, and later transfers at 44,499. Minting and transferring 5 tokens costs 63,748 plus 334,450 gas, against 155,949 plus 226,655, so mint and transfers together cost more gas and the saving is at the mint.

For a design:

- Offer ERC721A when one transaction mints several tokens; its latest release is v4.3.0, released on 2024-03-04, and the repository was last pushed on 2024-09-09 and is not archived
- Bound the first-transfer cost as the tips page says: cap the batch size of public mints, split large batches into smaller ones, or call `_initializeOwnershipAt` every few tokens
- When using an OpenZeppelin extension such as `ERC2981`, override `supportsInterface` as the `supportsInterface` part of the migration guide for 4.x shows, calling `ERC721A.supportsInterface` and `ERC2981.supportsInterface`, because `super.supportsInterface` may not work
- For a collection without a busy mint or without batch mints, prefer OpenZeppelin's ERC721 when its lower overall cost matters

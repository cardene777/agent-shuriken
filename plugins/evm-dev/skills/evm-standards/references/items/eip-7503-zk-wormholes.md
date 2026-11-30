---
status: specified
checked: 2026-11-28
source: ethereum/EIPs: the EIP-7503 document; the kbizikav/zERC20 repository
can: Wallets could burn ETH to an unspendable address derived from a secret and later re-mint the same amount with a zero-knowledge proof and a nullifier, so anyone without the secret could not link the re-mint to the burn.
---

# EIP-7503 (zero-knowledge wormholes for private ETH transfers)

A protocol change for private ETH transfers that burns ETH at an unspendable address derived from a secret, then re-mints the same amount with a zero-knowledge proof and a nullifier.
It defines a new EIP-2718 transaction type and covers ETH only.

| Point | What the document says |
|---|---|
| Burn | The sender sends ETH to an unspendable address derived from a secret |
| Re-mint | The same amount is later re-minted with a zero-knowledge proof and a nullifier |
| Transaction | The protocol change defines a new EIP-2718 transaction type |
| Setup | The proof system uses a transparent setup, ideally the EIP-4844 setup. Groth16 and other application-specific setups are ruled out |

## Current status

The document's status is `Stagnant` (Standards Track, Core), it was created on 2023-08-14, and it requires EIP-2718, EIP-4844, and EIP-7708.
The document is not scheduled for a fork; no network upgrade names it.

## Not yet shipped

Nothing of it runs on mainnet, and the text covers ETH only.
The `kbizikav/zERC20` project applied the same design to an ERC-20 token without a protocol change, and its repository is archived as of 2026-11-28.

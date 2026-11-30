---
status: live
checked: 2026-11-30
source: ethereum/EIPs: the EIP-7702 and EIP-7600 (the Pectra meta EIP) documents; Alchemy's Wallet APIs documentation: the EIP-7702 guide, read 2026-11-30, and the changelog entries of 2026-08-20 and 2026-09-17; the smart-accounts package of the alchemyplatform/aa-sdk repository on main, read 2026-11-30
can: An EOA can delegate its code to a contract, so an ordinary wallet can use smart account features such as batched calls and sponsored gas.
---

# EIP-7702 (Set a code delegation on an ordinary account)

A standard that lets an ordinary account held by a private key (an EOA) delegate its code to another contract through a transaction.

| Point | What the document says |
|---|---|
| New transaction | The `set code` transaction (type `0x04`) |
| Delegation marker | The account's code is set to `0xef0100` followed by an address |
| What it enables | Doing several operations at once, having someone else pay the gas, and using sub-keys with narrowed permissions |
| Caution | Delegated code has unrestricted access to the account. Applications must not expect to have the user sign an authorization, and wallets must not offer an interface for it |
| `tx.origin` | An account can send a transaction and run its own delegated code, so `msg.sender == tx.origin` can hold below the top call frame. Checks that rely on it against reentrancy or flash-loan sandwiches no longer hold |

## Current status

The document's status is `Final`, and it was created on 2024-05-07.
It is part of the Pectra meta EIP (EIP-7600, status `Final`) and was activated on mainnet at epoch 364032.
The timestamp is 1746612311, which falls on 2025-05-07.

When reading discussions of ERC-4337 and EIP-3074, assume that this standard, not EIP-3074, is what went into Pectra.

## Delegation targets of Alchemy's Wallet APIs

Since 2026-09-21, Wallet APIs (`@alchemy/wallet-apis`, SDK v5) delegate a new EIP-7702 account to `SemiModularAccount7702` v1.1.0 of Modular Account v2, at `0x77021100bD87b7008E5E1989d0eB38555d0d0000`, on every network they support.
v1.1.0 adds standard EOA signatures through ERC-1271 for Permit2 and similar apps, and Alchemy says Octane audited it.
Accounts already delegated keep their recorded delegate and do not need to sign a new authorization.
A new account gets v1.0.0, at `0x69007702764179f14F51cdce752f4f775d74E139`, only when the app asks for it in the `eip7702Auth` capability, and Wallet APIs accept only these two delegate addresses.
An app that does not want a delegation calls `wallet_requestAccount` first, which creates a Modular Account v2 smart account (`sma-b`, the default type) at a separate address.
For an owner already used in EIP-7702 mode, the app passes `creationHint: { accountType: "sma-b" }` to `wallet_requestAccount` to get a separate wallet.
Alchemy's guide notes that MetaMask lets users delegate only to its own contract and signs no arbitrary EIP-7702 authorization, so for its users an app relies on ERC-5792 batching.
The lower-level `@alchemy/smart-accounts` package keeps `DEFAULT_SMAV2_7702_VERSION` at v1.0.0 and makes newer versions opt-in, because moving the default would re-delegate every existing EIP-7702 account: `is7702Delegated` compares the code on chain with the delegation address.

## Not yet shipped

Nothing remains within the standard.
The delegation targets of wallets other than Alchemy's Wallet APIs have not been checked.

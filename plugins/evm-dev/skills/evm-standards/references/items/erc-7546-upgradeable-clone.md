---
status: specified
checked: 2026-11-30
source: ethereum/ERCs: the ERC-7546 document; the metacontract/mc repository
can: Many proxies of the same form can be cloned and upgraded together.
---

# ERC-7546 (proxies that can be cloned and upgraded)

A standard that lets many proxies of the same form be cloned and upgraded together.

| Point | What the document says |
|---|---|
| Per-function upgrades | Like ERC-2535 (Diamond), the implementation contract can be swapped for each function call |
| Upgrading together | Following ERC-1967's Beacon pattern, cloned proxies are updated at once, while each clone keeps its own state |
| Problem it solves | Because implementations are split by function, contracts are less likely to hit the contract size limit |
| Required standards | ERC-165, ERC-1967, ERC-7201 |
| Dictionary slot | The proxy SHOULD keep the dictionary address in storage slot `0x267691be3525af8a813d30db0c9e2bad08f63baecf6dceb85e2cf3676cff56f4`, which is `bytes32(uint256(keccak256('erc7546.proxy.dictionary')) - 1)`, the method of ERC-1967 |
| How a call finds its code | On every `CALL` and `STATICCALL`, the proxy MUST `delegatecall` to the address that `getImplementation(bytes4)` on the dictionary returns for the function selector |
| Proxy functions | The proxy SHOULD NOT define external functions, to avoid clashing with selectors in the dictionary, so it has no getter for the dictionary; read the slot instead. A change of the dictionary SHOULD emit an event, and the event MUST be `DictionaryUpgraded(address)` |
| Dictionary functions | `getImplementation(bytes4)` (MUST), `setImplementation(bytes4,address)` (SHOULD), `supportsInterface(bytes4)` from ERC-165 (RECOMMENDED), and `supportsInterfaces()` (RECOMMENDED), which returns the registered interface IDs |

## Current status

The document's status is `Draft`, and it was created on 2023-10-25.
Another standard for deploying minimal proxies is in the `erc-7760-minimal-upgradeable-proxies` item.
ERC-7760 swaps a single implementation, which differs from this standard, which splits implementations by function.
`metacontract/mc` is a Foundry framework that implements the standard (MIT).
A project starts from its template with `forge init <name> -t metacontract/template`.
Its README calls it a development version and asks for caution in production, and its last push was on 2024-12-27.

## Not yet shipped

Since it is not `Final`, its rules may change.
Which apps use it has not been checked.

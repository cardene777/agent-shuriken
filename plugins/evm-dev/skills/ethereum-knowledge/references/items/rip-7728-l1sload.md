---
status: specified
checked: 2026-11-28
source: The RIP-7728 document in ethereum/RIPs, the RIP-7728 thread on Ethereum Magicians, Scroll's official Euclid, Feynman, and Galileo upgrade documentation, and the mashharuki/devcon-l1sload-workshop repository
---

# RIP-7728 (L1SLOAD)

RIP-7728 defines the L1SLOAD precompile, which lets an L2 contract read storage slots of an L1 contract.
It reads the state at the latest L1 block that the L2 sequencer knows.

| Point | What the sources say |
|---|---|
| Input | A 20-byte L1 contract address and up to 5 storage keys of 32 bytes each |
| Output | The 32-byte value of each storage key |
| L1 state | The precompile reads the latest L1 block that the L2 sequencer knows |
| Address | The document assigns no address, and its examples use `0x101` |
| Gas and key limit | Gas is a provisional 2000 plus 2000 per slot, and the limit of 5 keys is provisional too |
| Implementations | Scroll ran L1SLOAD on a devnet, and a prototype in rollup-geth also came up |
| Workshop | The `mashharuki/devcon-l1sload-workshop` repository teaches L1SLOAD with Sepolia as L1 and Scroll Sepolia as L2 |

## Current status

The document's status is `Draft`, under Standards Track Core, and it was created on 2024-06-24.
The last post in the Ethereum Magicians thread dates from 2025-01-30, and no post talks about a mainnet launch.
Scroll's mainnet upgrades Euclid (2025-04), Feynman (2025-08-19), and Galileo (2025-12) do not list L1SLOAD.
No rollup was found to run RIP-7728 on mainnet.
The README of ethereum/RIPs has no table of the rollups that run each RIP.

The `mashharuki/devcon-l1sload-workshop` repository uses the MIT license, and its last push was on 2024-11-19.
Its README names Sepolia (chain ID 11155111) as the L1 and Scroll Sepolia (chain ID 534351) as the L2.

## Not yet shipped

The document assigns no address yet, and its examples use `0x101`.
The gas of 2000 plus 2000 per slot and the limit of 5 storage keys are provisional.
Whether Scroll Sepolia runs L1SLOAD today was not checked.

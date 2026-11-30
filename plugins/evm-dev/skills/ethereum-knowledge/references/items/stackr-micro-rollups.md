---
status: specified
checked: 2026-11-30
source: Stackr's documentation in the stackrlabs/docs repository (v0.6.0; the micro-rollup introduction, verification layer, settlement modes, configuration, FAQ, bridging, and network configuration pages), the README of stackrlabs/go-daash, the state of go-daash, blob-daddy, docs, and the other repositories of the stackrlabs organization in GitHub's REST API, ETHBEAT's scaling summary, and the Vulcan RPC and explorer hosts the documentation names, fetched on 2026-11-30
---

# Stackr micro-rollups

Stackr's micro-rollups (MRUs) are app-specific rollups built with Stackr's framework, which starts with TypeScript.
The app runs its state machine off-chain and sends its blocks to an outside verification layer named Vulcan instead of proving them on L1.
Vulcan checks each block, posts it to a DA layer, and settles batches of blocks on L1.

| Point | What the sources say |
|---|---|
| Deployment | The `deploy` command of the CLI compiles the Stackr state machine to a WASM binary and sends it to Vulcan with the genesis state. The genesis state is also stored in the micro-rollup's `AppInbox` contract |
| Verification | Vulcan re-executes each block pessimistically: it applies the block's actions one by one to the current state with the app's WASM binary, and keeps the blocks in height order. The documentation advises against floating point operations, which can make the resulting states differ |
| Confirmations | C2 is Vulcan's soft confirmation once a block passes verification. C3A comes once the publication of the data on the DA layer is proved, and C3B once the batch is appended to the chain on L1 |
| Data availability | Vulcan posts each verified block to the DA layer the developer chose. The verification layer page names Avail, Celestia, and EigenDA, while the configuration page lists only Avail, the default, and Celestia as values of `preferredDA` |
| Settlement | Vulcan sends each batch to the micro-rollup's `AppInbox` contract on the parent chain. The FAQ says Vulcan makes a batch every 6 hours or when the DA layer's largest blob is full, whichever comes first |
| Settlement modes | Settling directly on Ethereum mainnet (L1) is described as available. Settling on a general-purpose or an app-specific L2 is marked "Soon" |
| Proofs | Verification happens in Vulcan. Stackr says it is exploring zkWASM verification, in which Vulcan would run the WASM binary in a zkVM and wrap aggregated STARK proofs in a Groth16 SNARK that the parent chain verifies |
| Bridging | Message passing between micro-rollups through Vulcan is marked "Coming soon". An app can set a bridge contract in its `AppInbox`, and only that contract can create the tickets the micro-rollup processes |
| `go-daash` | A Go API that posts blobs to Avail, EigenDA, and Celestia for Vulcan. Its README lists NearDA and EIP-4844 blobs as planned. BlobDaddy is a web app built on it |

## Current status

The documentation repository was last changed on 2024-10-01, and the newest version in its changelog is v0.6.0.
Its FAQ and its network configuration page run micro-rollups against Sepolia, with a Vulcan RPC on a Sepolia host.
On 2026-11-30 the documented Vulcan RPC failed its TLS check, because its certificate did not name the host, and the host of the documented Vulcan explorer did not resolve, while the documentation site loaded.
`go-daash` shows no license and was last pushed on 2024-08-30, and `blob-daddy` was last pushed on 2024-09-06; neither is archived.
The latest pushes of the `stackrlabs` organization are `dchess` on 2026-02-11 and `whitepaper` on 2025-10-09.
ETHBEAT's scaling summary, which named 870 projects on 2026-11-30, lists no Stackr project or chain built with it.

## Not yet shipped

Settling on an L2, message passing between micro-rollups through Vulcan, and zkWASM verification are described as coming or being explored, with no date.
The documentation names no Vulcan endpoint for mainnet, and whether any micro-rollup runs on Ethereum mainnet was not confirmed.
No source read says whether Stackr still runs Vulcan.

---
status: specified
checked: 2026-11-30
source: The Essential specification book in the specs repository of essential-contributions (also read on its GitHub Pages site), the pint, essential-node, essential-integration, void-reference-impl, and void-pos repositories of essential-contributions with their state in GitHub's REST API, and Essential's official site and blog, fetched on 2026-11-30
---

# Essential

Essential calls itself a declarative blockchain.
A block states the state updates directly, and they are valid when they pass predefined constraint checks, instead of executing transactions to compute the new state as an imperative chain does.
Its specification describes the consensus as a based optimistic rollup, but no running network of it is stated.

| Point | What the sources say |
|---|---|
| Constraint engine | The parts are solutions (the state updates), predicates (the constraints), and a virtual machine that checks a solution against the predicates |
| Benefits the specification claims | No failed transactions, efficient light clients, a wider design space for contracts, and block validity that can be randomly sampled |
| Consensus | A based rollup: all consensus activity happens on the base L1 chain, with an open auction for block space, a native bridge for assets and messages, and fraud proofs that let blocks reach finality. Fast finality comes from a set of validators who attest to a block. The specification names no L1 |
| Users and solvers | Users send user data, and solvers complete it into a solution and submit it to a block builder |
| Pint | The declarative, constraint-based language for writing predicates. The `essential-contributions/pint` repository is under Apache-2.0, is not archived, and has no releases |

## Current status

The specification book in the `specs` repository of `essential-contributions` says it is a work in progress that is expected to change often, and its last commit is from 2024-07-05.
Its section on the optimistic rollup is a rough outline in active development.
The last commit on the default branch of `pint` is from 2025-04-20, and its last push is from 2026-05-10.
`essential-node` was last pushed on 2025-03-31, and `essential-integration` on 2025-01-14.
No specification or repository read states a mainnet, testnet, or devnet, and a pre-alpha devnet released in 2024 appears only in press reports.
On 2026-11-30 the official site redirected to an unrelated site and the official blog returned HTTP 525, while the specification book on GitHub Pages loaded.
Nothing read says that the project stopped.
The newest repositories of the organization are named VOID: `void-reference-impl`, last pushed on 2026-09-01, and `void-pos`, on 2026-01-23.
The README of `void-reference-impl` calls VOID a design pattern for verifiable apps, not a general-purpose rollup or a monolithic chain.

## Not yet shipped

The specification names no L1 and does not say in detail how the fraud proofs, fast finality, and the bridge work.
Whether any network of Essential runs today was not confirmed.
How VOID relates to Essential is not stated in any README read.

---
status: specified
checked: 2026-11-30
source: ethereum/ERCs: pull request #1953 and the draft ERCS/erc-8380.md at its head (commit 7068f2a, 2026-09-02), the ERC-8380 thread on Ethereum Magicians, and the main and erc/1953-submission branches of mzf11125/unclonable-agent-execution-credentials with their state in GitHub's REST API, read on 2026-11-30
can: An AI agent's wallet can spend a credential for one authorized action at most once, even when someone copies the agent's state, because a guard contract records a nullifier that every copy would have to reuse.
---

# ERC-8380 (unclonable agent execution credentials)

A draft standard for a capability that lets an AI agent run one authorized action at most once, even when its memory and keys are copied.
The capability holds one secret salt, and spending it reveals a nullifier made from that salt, which a guard contract records forever.
A clone holds the same salt, so it makes the same nullifier and the guard rejects it.

| Point | What the document says |
|---|---|
| Required standards | ERC-6900, ERC-7579, and ERC-8004, whose identity registry `agentId` should point to. The draft was created on 2026-08-17 |
| The salt | A secret for each issuance that only the agent holds. It never appears in calldata, an event, or anywhere on chain, since anyone who saw it could compute the nullifier and burn the capability first. Issuers should derive it with HKDF from `agentId`, `homeDomainId`, and a `capabilityIndex` that only grows per `agentId` and `homeDomainId`, and never issue a salt twice |
| Nullifier and commitment | The nullifier is `keccak256(NULLIFIER_TAG, salt)`. The capability commitment is the Keccak hash of `CAPABILITY_TAG`, the salt, `agentId`, `homeChainId`, `homeDomainId`, `capabilityIndex`, `actionCommitment` (the hash of the target and the calldata), `executor`, and `expiry`. `NULLIFIER_TAG` and `CAPABILITY_TAG` are the hashes of `ERC-8380/nullifier/v1` and `ERC-8380/capability/v1`, and a circuit and a guard that disagree on a tag accept nothing |
| The proof | The agent proves in zero-knowledge that it knows a salt opening the commitment. The verifier takes nine public inputs in a fixed order, and the circuit must recompute the commitment and derive the nullifier itself, so the guard compares a value the circuit derived, not one written in calldata. The draft leaves the proving system out |
| One chain | The chain ID stays out of the nullifier, or the same credential could be spent once on every chain. The check `homeChainId == block.chainid` binds the chain instead |
| The Guard | `issue` records each commitment and may be called only by the orchestrator registered for the domain. `execute` checks, in this order, the chain, the domain, the expiry, `msg.sender == executor`, that the nullifier is unused, that the commitment was issued, the action hash, and the proof; it then marks the nullifier used, emits `NullifierBurned`, and calls the target in the same transaction, and a revert of the action reverts the burn too. No path may burn a nullifier without the action or clear one |
| Clones and recovery | Every attempt after the first reverts with `CredentialAlreadySpent`, and `highestIssuedIndex` per `agentId` and `homeDomainId` tells a clone (an index never issued) from an issuer's reissue bug. A burned nullifier stays burned; the issuer reissues at the next index with a fresh salt |

## Current status

Pull request #1953 in ethereum/ERCs, which adds `ERCS/erc-8380.md` and its contracts and tests, opened on 2026-08-16 and was still open and not merged on 2026-11-30.
It carries the labels `s-draft`, `e-review`, `e-consensus`, `c-new`, and `t-erc`, and its head is commit `7068f2a` of 2026-09-02.
The draft's own status is `Draft`.

On the Ethereum Magicians thread, a review of 2026-09-10 found that the Noir circuit of the reference implementation does not compute what the draft says: its `noir/nullifier/src/hash.nr` returns the salt as both the capability commitment and the nullifier, so `executor` and `expiry` are inputs that bind nothing.
On 2026-11-30 `hash.nr` still returns the salt on both the `main` and `erc/1953-submission` branches of `mzf11125/unclonable-agent-execution-credentials`.
The Solidity at the head of the pull request and the `erc/1953-submission` branch use the ERC-8380 tags, while `main` of the reference repository still uses the ERC-1953 tags.
The 17 tests at the head pass, but they drive the guard through a stand-in verifier, `test/Harness.sol`, so they check what the guard binds, not what the circuit proves.
A fix that verifies the proof before it classifies a collision passed 21 of 21 tests when reproduced on 2026-10-07, and it is not at the head.

## Not yet shipped

On 2026-11-27 the thread kept three separate exit conditions for the pull request.
The circuit must derive the draft's commitment and nullifier and be checked with the real verifier in place of the stand-in.
The collision fix must land at the head.
The text must add wording on finality: a credential is used at most once only on the canonical chain, since a reorg can drop a burn, and a burn does not make an off-chain action final.
Since the pull request is not merged, the interface and the derivation may change, and which agent wallets use it has not been checked.

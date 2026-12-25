---
status: specified
checked: 2026-12-25
source: ethereum/ERCs: pull request #2196 with its review comments and the draft ERCS/erc-8511.md at its head (commit 331e14f, 2026-11-24), the ERC-8511 thread on Ethereum Magicians, and pull request #2 of palisec-dev/ERCs (commit 914c4d3, 2026-12-09), read on 2026-12-25
can: An app, wallet, or lender can read from the chain whether an AI agent's account needs an external policy signer, which policy commitment applies now and which one is pending, and can check a signed decision receipt before it acts on it.
---

# ERC-8511 (policy-enforced agent accounts)

A draft standard for reading, from the chain alone, whether a smart account can transact only with the approval of an external policy signer.
It reports the signers, the policy commitment in force, a pending change with its effective time, an emergency stop, and a signed receipt for each decision.
It is a read-and-evidence layer, and it does not define how a policy is evaluated or enforced.

| Point | What the document says |
|---|---|
| Required standards | ERC-165, EIP-712, and ERC-1271. The draft was created on 2026-11-21 |
| Where to read | A reader first calls `supportsInterface(0xf594edcd)` on the account. When it returns true, the account serves the interface itself. Otherwise the reader uses a registry that implements the interface and that the reader trusts. In a registry, only the account sets its own signers |
| The signers | `policySigner` returns the signer set: the policy signer (zero means not enforced), the `publisher` that alone may post commitments for the account, the `receiptSigner`, `since`, `minDelay`, and `signerType` (a co-signer in the signature path, a validator module, a guard or hook, or other). `signersAt` returns the set at a given time, and `pendingSignersOf` a set that is waiting |
| The policy | `policyOf` and `pendingPolicyOf` return the active and the pending commitment: `policyHash`, `version`, `effectiveAt`, `policyURI`, and `schemaURI`. `policyHash` is the `keccak256` of the policy document's RFC 8785 canonical JSON in UTF-8. A `policyURI` that is not empty serves the exact document over HTTPS, and a reader checks its hash before relying on it. An empty one means the document is private |
| The other reads | `mandateOf` returns a `mandateURI` and a `configHash`. `isStopped` returns the emergency stop, and `stopHeldByAccount` whether the account itself engaged it |
| A pending policy | From the publisher, a registry accepts a new policy only as a pending change with a higher version and an `effectiveAt` at least `minDelay` after the current block time. The publisher can confirm it only after `effectiveAt`, and the reads switch to it by block time even when nobody confirms it. A registry may let the account itself activate a higher version at once, and the account can cancel a pending one |
| Versions | `version` is a `uint64` that strictly increases per account. An activation with a lower version, or with the same version and a different hash, is rejected |
| Signer changes | An account's first signer set applies at once, and so does a set declared while the policy signer is zero. Any other change, a lower `minDelay` included, waits the `minDelay` in effect, and the account can cancel it until then. Clearing all signers to zero applies at once. `minDelay` binds the publisher, not the account: the account can clear its signers and declare new ones in one transaction |
| The stop | The publisher or the account can engage the emergency stop at once. Only the account can lift a stop the account engaged. A stop the publisher engaged can be lifted by either, and it becomes the account's when the account engages it too |
| Receipts | A decision receipt is an EIP-712 signature by the `receiptSigner` over the account, an `intentHash`, the decision (`ALLOW`, `DENY`, or `REVIEW`), a reason code, a detail code, `policyHash`, `policyVersion`, `issuedAt`, `expiresAt`, and `decisionId`. The intent binds the chain, the account, the target, the value, the hash of the calldata, and the operation (a call or a delegatecall). Every verifier checks `verifyingContract`, the expiry, the signer by `ecrecover` or ERC-1271, and the `intentHash` |
| Acting on an ALLOW | A verifier that acts on an `ALLOW` also checks, at the time it acts, that `policyHash` and `policyVersion` equal the account's current `policyOf` and that `isStopped` is false. In one atomic step it records `decisionId` and refuses a second use. A receipt is evidence of what the enforcer decided, not an authorization to execute |
| Outside the policy | A commitment covers only the actions that need the policy signer. Token allowances and permits, operator approvals such as `setApprovalForAll`, modules and executors, guards and hooks, fallback handlers, and an EIP-7702 delegation target can all move funds without it, so a reader checks them separately. A commitment proves what the publisher stated, not that the policy signer follows it |

## Current status

Pull request #2196 in ethereum/ERCs, which adds `ERCS/erc-8511.md` and its reference registry, tests, and client, opened on 2026-11-21 and was still open and not merged on 2026-12-25.
It carries the labels `t-erc`, `s-draft`, `c-new`, `e-consensus`, and `e-review`, and its head is commit `331e14f` of 2026-11-24.
The draft's own status is `Draft`.

A review of 2026-11-27 on the pull request marks one point as blocking: RFC 2119 keywords appear outside the Specification, in Backwards Compatibility and Security Considerations, and some of them are real requirements, such as the reader's duty to check standing authority.
The head has not changed since 2026-11-24, so the draft does not answer that point.
The draft says its reference registry has no owner and no upgrade path and is deployed on chain 4663, and that deployment was not checked on chain.

## Not yet shipped

On the Ethereum Magicians thread, a review of 2026-11-24 found that a leaked publisher key can queue a pending policy with the highest `uint64` version, since the draft asks only for a version above the current one.
If the account misses the `minDelay` window and that entry takes effect, nothing can replace it: an activation needs a higher version or the same hash, a pending change needs a higher version, and declaring the signers again leaves the active commitment in place.
The policy is then frozen on that registry.
A second reviewer reproduced the freeze on the reference registry at `331e14f` and proposed a fix on 2026-12-03 in pull request #2 of the author's fork `palisec-dev/ERCs`: a registry accepts a pending version at most 2^32 above the active one.
Since commit `914c4d3` of 2026-12-09 the same cap also applies to the account's own activation, because an activation without a cap could reach the highest version the same way.
That pull request was still open and not merged on 2026-12-25, so the draft at the head of pull request #2196 has no cap.
The fork's pull request says the fix changes the reference registry's bytecode, so its address would change.

In posts from 2026-12-07 to 2026-12-16, the thread also asks the draft to name the account's own key as standing authority when the account is an EOA delegated through EIP-7702, since that key can still send ordinary transactions and change the delegation target.
Review comments of 2026-12-23 on the pull request say that an audit of a receipt from a rotated-out signer relies on the `issuedAt` the signer wrote, and that nothing requires an enforcer to issue a receipt for a refusal.
None of these points is in the draft at the head.
Since the pull request is not merged, the interface, its identifier, and the receipt format may change, and which wallets or agent accounts serve the interface has not been checked.

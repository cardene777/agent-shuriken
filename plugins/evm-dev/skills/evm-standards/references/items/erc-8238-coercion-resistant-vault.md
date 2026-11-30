---
status: specified
checked: 2026-11-30
source: ethereum/ERCs: pull request #1703 and the draft ERCS/erc-8238.md at its latest commit (2026-10-23), the ERC-8238 thread on Ethereum Magicians, and the reference implementation DeFiRe-business/eip-proposal-5wrench with its state in GitHub's REST API, read on 2026-11-30
can: An ERC-4337 smart account can cap how much its owner moves at once, keep the rest behind a timelock that guardians can cancel or approve early, and let guardians pause it, so a coerced owner cannot hand over the whole balance.
---

# ERC-8238 (coercion-resistant vault)

A draft standard for a smart account that splits the owner's balance in two, so that someone who forces the owner to pay can take only a limited amount.
The hot balance can be spent at once up to a limit per period, and the rest is a cold vault that opens only after a timelock or with the approval of guardians.
The draft compares it to the delayed-opening safes of banks and cash-in-transit companies.

| Point | What the document says |
|---|---|
| Required standards | ERC-20, ERC-165, and ERC-4337. The draft was created on 2026-04-01 |
| Hot balance | Not a separate pool but a view of the whole balance: `hotSpend()` can move up to `spendingLimit` per `epochDuration`, and `remainingHotBudget()` returns the smaller of the unspent limit and the balance |
| ERC-20 tokens | Each token has its own limit, period, and spent amount. A token with no limit set has no hot budget, so all of it stays in the cold vault |
| Cold withdrawals | `requestWithdrawal()` sets the unlock time to the current time plus `timelockDuration`, which every asset shares, and `executeWithdrawal()` reverts before it. At most `MAX_PENDING_WITHDRAWALS` requests (32 recommended) can be pending. The owner or any guardian can cancel a request at any time before it runs, even after the timelock and while the vault is paused |
| Guardian path | Each guardian approves a request once, and when the approvals reach `multisigThreshold`, which must be at least 2 when guardians are set, the request can run at once. A guardian cannot be removed if fewer guardians than the threshold would remain. The rationale gives a 2-of-3 multisig for users with trusted cosigners, and a timelock of 72 hours or more for users without |
| Changes to the settings | Raising a limit, shortening `epochDuration` with the same limit, and shortening the timelock wait at least the current `timelockDuration`, and changing the guardians also waits a timelock. Lowering a limit and lengthening the timelock take effect at once, and so may setting a token's limit for the first time |
| Emergency pause | Any single guardian can call `pause()`, which stops hot spending, new withdrawal requests, `execute()`, and `approveToken()`, and ends by itself after `MAX_PAUSE_DURATION` (24 hours recommended). Ending it early with `unpause()` needs `multisigThreshold` guardians; the owner alone cannot. Rule 32 lets one guardian call `pause()` again to restart the timer |
| DeFi calls | `execute()` and `executeBatch()` reach only allowlisted targets, and ETH sent through them is not counted against the limit. `hotSpend()` and `hotSpendToken()` are the only ways to send assets to other addresses |
| How much a coercer gets | An attacker who holds the owner over several periods takes `spendingLimit` per period, so the draft suggests a low limit such as 0.1 ETH per 24 hours together with a 72-hour timelock |

## Current status

Pull request #1703 in ethereum/ERCs, which adds `ERCS/erc-8238.md`, opened on 2026-04-23 and was still open and not merged on 2026-11-30.
It carries the labels `s-draft`, `e-review`, `e-consensus`, `c-new`, `t-erc`, and `w-ci`, and its latest commit is from 2026-10-23.
The draft's own status is `Draft`.

On the Ethereum Magicians thread, the author answered a review on 2026-04-14 by noting that shortening `epochDuration` with the same limit raises the rate: 1 ETH per 24 hours cut to 1 ETH per hour moves 24 times as fast.
The same day the author moved shorter periods behind the timelock, like a higher limit, in the reference implementation and the draft.

The reference implementation `DeFiRe-business/eip-proposal-5wrench` is under CC0-1.0 and was last pushed on 2026-04-24.
The draft says it is deployed and verified on Sepolia, with a Foundry test suite of 71 tests.

## Not yet shipped

A post of 2026-11-28 on the thread found two problems in the current text, and it had no reply on 2026-11-30.
Pending changes of the guardians, the limits, and the timelock have no cancel path, and a pause does not stop them, so a stolen owner key can queue a guardian set of its own, wait out the timelock, and approve its own withdrawal through the guardian path.
The text also says through `MAX_PAUSE_DURATION` and the rationale that extending a pause needs a multisig, while rule 32 lets one guardian pause again.
The post suggests letting guardians cancel pending changes, and says it did not check whether the reference implementation already covers them.
Since the pull request is not merged, the interface and the rules may change, and which wallets use it has not been checked.

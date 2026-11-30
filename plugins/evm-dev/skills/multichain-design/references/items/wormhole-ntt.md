---
topic: tokens
subject: Wormhole Native Token Transfers (NTT) modes, rate limits, and transceiver threshold
checked: 2026-11-30
source: Wormhole, announcement of Native Token Transfers (2024-02-29) and the NTT overview and architecture pages of its documentation; the wormhole-foundation/native-token-transfers repository on main, read 2026-11-30 (README, LICENSE, docs/NttManager.md, and the EVM contracts NttManager.sol, ManagerBase.sol, PausableOwnable.sol, and RateLimiter.sol)
---

# An NTT queue only delays a transfer over the rate limit, and NTT's modes must pair

NTT is an open framework, not a token standard. Wormhole announced it on 2024-02-29 to move an existing ERC-20 token, burnable ones included, or an SPL token to other chains without liquidity pools, so a transfer pays no LP fee and has no slippage; NFTs and ERC-1155 tokens are out of scope. The deploying project keeps the token's behavior, metadata, ownership, and upgrade authority on every chain. The repository holds programs for EVM, Solana, Sui, and XRPL under Apache-2.0, which its LICENSE file states and GitHub's API does not name.

In hub-and-spoke mode the token is locked on one hub chain and minted on the other chains, so the total supply stays on the hub chain. In burn-and-mint mode the token is burned on the source chain and minted on the destination, so the supply is split across chains. Wormhole's documentation recommends hub-and-spoke for an existing token, and burn-and-mint for a new token or one whose contract can change. The README warns that a chain in locking mode must pair with chains in burning mode; otherwise transfers fail and funds can be lost.

The EVM source shows how the rate limits work. Each manager keeps one outbound limit, and one inbound limit for each source chain. Each limit refills linearly back to the full limit over a rate limit duration fixed at deployment, and a duration of 0 skips rate limiting. A received transfer refills the outbound limit by its amount, and a sent transfer refills the inbound limit of its destination chain. An outbound transfer over the limit reverts with `NotEnoughCapacity` unless it asks to queue; a queued one waits in the outbound queue, and its sender can cancel it. An inbound transfer over the limit is always queued. Once the rate limit duration has passed since a transfer was queued, anyone can complete it without using the limit again, unless the manager is paused, so the queue delays a transfer but does not refuse it.

Only the owner can call `setOutboundLimit`, `setInboundLimit`, `setThreshold`, and `setTransceiver`. The owner or the pauser can pause, and only the owner can unpause; the pauser is set when the manager is initialized, and the owner or the pauser moves it with `transferPauserCapability`. The manager on the destination releases a transfer only after a threshold of transceivers approve it. Wormhole's documentation gives 2 of 2, 2 of 3, and 3 of 5 as examples, and a project can add a transceiver of its own beside Wormhole's.

Wormhole's announcement and overview page describe a Global Accountant that keeps the amount minted on all chains from exceeding the amount burned or locked, without saying which mode can use it, and the repository's `docs/NttManager.md`, last changed 2024-10-04, names it only among the readers of the transfer payload. Whether it is offered today, and for which mode, could not be confirmed on 2026-11-30.

For a design:

- Choose hub-and-spoke for an existing token and burn-and-mint for a new token, name the hub chain or say that the supply is split, and set every other chain to burning mode when one chain is in locking mode
- Require a threshold of at least two transceivers, and three or more for high-value transfers, from independent operators, beside or instead of Wormhole's alone, and write the threshold per chain in the design; one approving transceiver is the single verifier that failed in the LayerZero item
- Set an outbound limit and an inbound limit for every chain, with a rate limit duration other than 0, and size them for the loss the design can take: a forged message can take the full capacity at once and then each refill, and a transfer over the limit is only delayed by the duration, so someone must watch the queues and pause within that time
- Name the owner and the pauser on every chain, say who can unpause, and keep the owner on a multisig or timelock that can act within the rate limit duration

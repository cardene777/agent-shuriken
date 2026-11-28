---
layout: guide
note: pop
---

# Typed data signing

An EIP-2612 token accepts a permit only when the deadline has not passed and the signature recovers the owner from a digest that holds the owner's next nonce.

## Signing

### Permit check [menu: Permit check]

> The token refuses a permit after its deadline, then rebuilds the digest with the owner's current nonce and accepts it only when the recovered signer is the owner.

#### Conditions

Two checks decide the outcome, and the nonce and the chain are folded into the second one.

| Condition | Passes | Fails |
|---|---|---|
| `block.timestamp <= deadline` | A deadline one hour ahead | A deadline one minute ago |
| Recovered signer equals `owner` | The digest holds the owner's current nonce and this chain's domain | A nonce already used, or a signature made for another chain |

#### Branches

Follow one permit through the two checks: a late permit stops at the first, and a wrong digest at the second.

```dragon
flow Accept or refuse a permit

box call as permit call
choice late as Deadline passed?
box digest as Rebuild the digest
choice signer as Signer is owner?
box ok as Set allowance [color: green]
box refuse as Revert [color: rose]

late -> refuse: Yes
signer -> refuse: No

step Call
  say A permit call arrives with its fields and its signature.
  start -> call
  call -> late: deadline

step Rebuild
  say The deadline is ahead, so the token rebuilds the digest with nonces(owner) and its own domain.
  late -> digest: No
  digest -> signer: recover

step Accept
  say The recovered signer is the owner, so the allowance is set and the nonce goes up by one.
  signer -> ok: Yes
  ok -> finish
```

The token never compares the nonce or the chain on their own: both are inside the digest, so a wrong one shows up as a signer that is not the owner.
That is why a replayed permit and a permit for another chain fail at the same branch.

#### Cases

Each case below is a real outcome of one permit with the same fields.

| Case | Outcome |
|---|---|
| Fresh permit, deadline ahead | Allowance set, nonce 0 becomes 1 |
| Same permit sent again | Reverts: the digest now holds nonce 1, so another address is recovered |
| Permit signed for chain 10, sent on chain 1 | Reverts: the domain differs, so another address is recovered |
| Permit with a deadline in the past | Reverts at the first check |

<details>
<summary>Why does a replayed permit fail at the signer check and not at a nonce check?</summary>

The token reads the nonce only to build the digest, so a used nonce makes a different digest and the recovered address is not the owner.

</details>

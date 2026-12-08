---
layout: guide
note: pop
---

# Typed data signing

Wallets offer three ways to sign off-chain, and only typed data shows the reader named fields and ties the signature to one chain and one contract.

## Signing

### Signing methods [menu: Signing methods]

> `eth_signTypedData_v4` shows named fields and binds the chain and the contract through the domain, `personal_sign` shows a text bound to nothing, and `eth_sign` signs, in wallets such as MetaMask, a raw hash that the owner cannot read.

#### Options

The three methods differ in what the wallet hashes before the key signs.

| Point | `eth_sign` | `personal_sign` | `eth_signTypedData_v4` |
|---|---|---|---|
| What the key signs | The 32-byte hash the app sends, in wallets such as MetaMask | The text after the EIP-191 prefix and its length | The digest of `0x1901`, the domain hash, and the message hash |
| What the wallet shows | A hash | The text | Each field by name |
| What ties it to a chain or a contract | Nothing | Nothing | `chainId` and `verifyingContract` in the domain |

#### Differences

Read the table column by column: each rule is a question a signer would ask before signing.

```dragon
// still
judge Which methods a signer can trust [note: under]

rule fields as Named fields [value: shown]
rule chain as One chain [value: bound]
rule contract as One contract [value: bound]
rule tx as No transaction [value: safe]

case signTypedData_v4 [note: EIP-712]
case personal_sign [note: EIP-191]
  fail fields: text
  fail chain: no
  fail contract: no
case eth_sign [note: raw hash]
  fail fields: hash
  fail chain: no
  fail contract: no
  fail tx: tx hash
```

Only typed data passes every rule, because the domain carries `chainId` and `verifyingContract` and the wallet shows the fields by name.
`personal_sign` is safe from transactions, since the prefix makes its hash differ from any transaction hash, but the text it shows binds nothing.
`eth_sign` in such wallets can be fed the hash of a transaction, which is why MetaMask turns it off unless the user turns it on.

#### Choice

Use `eth_signTypedData_v4` whenever a contract checks the signature, and keep `personal_sign` for a sign-in message that no contract reads.

<details>
<summary>Why can personal_sign never sign a transaction?</summary>

The wallet adds the EIP-191 prefix before hashing, so the signed hash cannot equal the hash of a transaction.

</details>

---
layout: guide
note: pop
---

# Typed data signing

The Mail example of EIP-712 was hashed and signed step by step with Foundry's `cast`, and every value matched the one the specification gives.

## Records

### Mail example run [menu: Mail example run]

> Hashing the Mail example field by field with `cast` gave the digest `0xbe60…7bd2` of the specification, and signing it gave the same signature as signing the typed data at once.

#### Setup

The run used `cast` 1.5.1 on macOS, the typed data of the Mail example saved as `mail.json`, and the key of the specification, the Keccak-256 hash of the word `cow`, whose address is the `from` wallet of the example.

```bash
key="$(cast keccak cow)"
cast wallet address --private-key "$key"
```

#### Run

The hashes were built in the order EIP-712 gives: the type hashes, the struct hashes of the domain and the two people, the hash of the mail, and the digest.

```bash
cast keccak 'Person(string name,address wallet)'
cast abi-encode 'f(bytes32,bytes32,address)' \
  <type hash of Person> <hash of Cow> 0xCD2a3d9F938E13CD947Ec05AbC7FE734Df8DD826
cast keccak 0x1901<domain separator><hash of the mail>
cast wallet sign --no-hash --private-key "$key" <digest>
cast wallet sign --data --from-file --private-key "$key" mail.json
```

#### Results

Each stage of the run handed fewer bytes to the next, down to the 32 bytes the key signs.

```dragon
// still
chart Bytes at each stage of the run [shape: bar]

item domain as Domain encodeData
item mail as Mail encodeData
item input as Digest input
item digest as Digest

step Hash
  say The domain and the mail are encoded as 32-byte words, then joined into 66 bytes and hashed to 32.
  set domain: 160
  set mail: 128
  set input: 66
  set digest: 32

step All sizes
  say The four bars show every size from the run together.
```

The domain takes five words (its type hash and four fields) and the mail four (its type hash and three fields), whatever the length of the texts, since strings are hashed to one word each.
The digest input is always 66 bytes, the two bytes `0x1901` and two hashes, so the size of the message never reaches the key.

| Value | Result of the run |
|---|---|
| Signer address | `0xCD2a3d9F938E13CD947Ec05AbC7FE734Df8DD826` |
| Domain separator | `0xf2cee375fa42b42143804025fc449deafd50cc031ca257e0b194a650a912090f` |
| Hash of the mail | `0xc52c0ee5d84264471806290a3f2c4cecfc5490626bf912d01f240d7a274b371e` |
| Digest | `0xbe609aee343fb3c4b28e1df9e632fca64fcfaede20f02e86244efddf30957bd2` |
| Signature | `0x4355…1c9d` (`r`), `0x0729…1562` (`s`), and `0x1c` (`v` = 28), the same when the digest is signed and when `mail.json` is signed at once |

<details>
<summary>Why are the encoded domain and mail a whole number of 32-byte words?</summary>

`encodeData` turns each field into one 32-byte word, hashing strings, bytes, and structs, so the length is 32 bytes for the type hash and 32 more for each field.

</details>

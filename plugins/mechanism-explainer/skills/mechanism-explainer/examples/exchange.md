---
layout: guide
note: pop
---

# How DNS finds an address

One lookup of `example.com` is three questions from the resolver, each answered with a referral or with the address.

## The lookup

### Messages [menu: Messages]

> The resolver sends the same question to the root, to a `.com` server, and to a server of `example.com`, and the first two answer with referrals while the last answers with the `A` records and the `aa` flag.

#### Parties

Four parties exchange the messages: the resolver that walks the tree, a root server, a `.com` server, and a server that `example.com` hands its records to.

#### Messages

Follow the question down the tree: it never changes, and the answers move it one level at a time.

```dragon
sequence Three questions for example.com [note: pop]

box resolver as Resolver [note: Walks the tree on behalf of the device]
box root as Root server [note: f.root-servers.net in the run below]
box tld as .com server [note: l.gtld-servers.net in the run below]
box auth as example.com server [note: hera.ns.cloudflare.com in the run below]

step Root
  say The root does not hold the name, so it refers the resolver to the .com servers.
  resolver -> root: example.com A?
  root -> resolver: referral to .com

step Com
  say The .com server refers the resolver to the two servers of example.com.
  resolver -> tld: example.com A?
  tld -> resolver: referral to hera, elliott

step Answer
  say The server of example.com answers with two A records, marked as its own.
  resolver -> auth: example.com A?
  auth -> resolver: two A records, aa
```

A referral fills the authority section with `NS` records and leaves the answer section empty, which tells the resolver to ask again lower down.
Only the last server sets the `aa` flag, so the resolver knows the address came from a server that owns the name.

| Message | From and to | What it carries |
|---|---|---|
| Question | Resolver to each server | The name `example.com`, the type `A`, and the class `IN` |
| Referral | Root and `.com` to the resolver | `NS` records of the next level in the authority section, and their addresses in the additional section |
| Answer | `example.com` server to the resolver | The `A` records with their TTL, and the flag `aa` |

```text
;; flags: qr aa; QUERY: 1, ANSWER: 2, AUTHORITY: 0, ADDITIONAL: 1
;; ANSWER SECTION:
example.com.		300	IN	A	172.66.147.243
example.com.		300	IN	A	104.20.23.154
```

#### Failures

A lookup ends early with an answer code instead of records.

`NXDOMAIN` means the name does not exist, and the resolver stops there.
`SERVFAIL` or no answer within the timeout makes the resolver try another server of the same level, since every level lists more than one.

<details>
<summary>How does the resolver tell a referral from an answer?</summary>

A referral has an empty answer section and `NS` records in the authority section, while an answer has records in the answer section and the `aa` flag.

</details>

---
layout: guide
note: pop
---

# How DNS finds an address

The words of DNS name the servers of one lookup, the records they hold, and how long an answer is kept.

## Reference

### Words of DNS [menu: Words of DNS]

> A resolver walks from the root through the TLD servers to the authoritative server of a name, following referrals, and keeps each record for its TTL.

#### Terms

Each term is listed with its meaning and the question of this explainer where it first appears.

| Term | Meaning | First appears in |
|---|---|---|
| Resolver | The server that walks the tree on behalf of a device and keeps the answers | Resolver |
| Root server | One of the 13 server names that know the servers of every top-level domain | Resolver |
| TLD | A top-level domain, the label right under the root, such as `com` or `jp` | Resolver |
| Authoritative server | A server that holds the records of a name and answers with the `aa` flag | Resolver |
| Zone | The part of the name tree that one set of servers answers for | Cache or ask |
| Referral | An answer with `NS` records of the next level instead of the record asked for | Messages |
| `A` record | A record that holds one IPv4 address of a name | Resolver |
| TTL | The number of seconds a resolver may keep a record | Resolver |
| `NXDOMAIN` | The answer code for a name that does not exist | Messages |

<details>
<summary>Which server sets the aa flag in a lookup of example.com?</summary>

The authoritative server of `example.com`, since it is the only one that holds the name's records.

</details>

---
layout: guide
note: pop
---

# How DNS finds an address

DNS turns a name such as `example.com` into an IP address by asking a chain of servers, from the root down to the server that holds the name.

## The lookup

### Resolver [menu: Resolver]

> The resolver asks the root, the `.com` servers, and the server of `example.com` in turn, each pointing to the next, and keeps the answer for as long as its TTL allows.

#### Parts

Five parts take part in one lookup, and only the last one holds the address.

| Part | What it does |
|---|---|
| Stub resolver | Runs on the device and hands every name to one resolver |
| Resolver | Asks the other servers on behalf of the device and keeps their answers |
| Root server | Knows the servers of every top-level domain, such as `.com` |
| TLD server | Knows the servers of every name under its domain, such as `example.com` |
| Authoritative server | Holds the records of the name, such as its `A` record |

#### Flow

Follow one question from the browser to the authoritative server and back: each server either answers or points one level down.

```dragon
architecture Look up example.com [note: pop]

box stub as Stub resolver [note: Part of the operating system of the device]
box resolver as Resolver [note: "Run by the network or a public service, and keeps a cache"]
box root as Root server [color: blue, note: "13 names, a.root-servers.net to m.root-servers.net"]
box tld as .com server [color: blue, note: Points to the servers of each .com name]
box auth as example.com server [color: blue, note: Holds the A record of example.com]

step Ask
  say The device's stub resolver hands the name to the resolver.
  stub -> resolver: example.com A?

step Follow
  say The root and the .com server each answer with the servers one level down.
  resolver -> root: example.com A?
  root -> resolver: referral
  resolver -> tld: example.com A?
  tld -> resolver: referral

step Answer
  say The server of example.com answers with the address.
  resolver -> auth: example.com A?
  auth -> resolver: A record

step Hand back
  say The resolver keeps the address for its TTL and hands it to the device.
  resolver -> stub: address
```

No server but the last knows the address: the root and `.com` only know who to ask next, which keeps each of them small.
The resolver does the walking, so the device sends one question and waits for one answer.

#### Limits

The cache makes a lookup fast and makes a change slow: a resolver keeps an old address until its TTL runs out, whatever the server of the name says now.

<details>
<summary>Why does the root server not answer with the address of example.com?</summary>

The root only holds the servers of the top-level domains, so it answers with the `.com` servers and the resolver asks them next.

</details>

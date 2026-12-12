---
layout: guide
note: pop
---

# How DNS finds an address

DNS turns a name such as example.com into an IP address by asking a chain of servers, from the root down to the server that holds the name.

```dragon
architecture The whole lookup

box browser as Browser [note: Asks for the address of a name, icon: user]
box resolver as Resolver [link: #the-lookup, note: Asks the other servers on behalf of the browser, icon: server]
box root as Root server [link: #the-lookup, note: Points to the server of the top-level domain, icon: server]
box ttl as TTL [link: #reference, note: How long an answer is kept, icon: clock]

step Ask
  say The browser asks the resolver for the address of a name.
  browser -> resolver: name
step Follow
  say The resolver follows the chain of servers down to the name.
  resolver -> root: name
```

## The lookup

One lookup passes through four kinds of servers, and each of them points to the next one until the address is found.

```dragon
architecture The servers of one lookup

box resolver as Resolver [link: #resolver, note: Asks on behalf of the browser, icon: server]
box tld as TLD server [link: #root-and-tld-servers, note: Points to the server that holds the name, icon: server]
box auth as Authoritative server [link: #authoritative-server, note: Holds the records of the name, icon: db]

step Ask down the chain
  say The resolver asks each server in turn until one holds the name.
  resolver -> tld: name
  tld -> auth: name
```

Each server answers only the part of the name it knows. The resolver keeps every answer, so the next lookup of the same name stops at the resolver.

### Resolver [menu: Resolver]

> The resolver asks the other servers on behalf of the browser and keeps their answers for later lookups.

#### Cache

A resolver answers from its cache for as long as the TTL of the record allows.

Look at where the second lookup stops.

```dragon
sequence Two lookups of one name

box browser as Browser
box resolver as Resolver
box auth as Authoritative server

step First lookup
  say The resolver has no answer yet, so it asks the authoritative server.
  browser -> resolver: example.com
  resolver -> auth: example.com
  auth -> resolver: 93.184.215.14
step Second lookup
  say The answer is still in the cache, so the resolver answers at once.
  browser -> resolver: example.com
  resolver -> browser: 93.184.215.14
```

The second lookup never leaves the resolver. A long TTL saves lookups, and a short TTL lets a changed address reach the browser sooner.

Look at how the 120 lookups divide between the cache and the authoritative server before their answers return.

```dragon
// still
sankey Where 120 lookups get their answer

box lookups as 120 lookups [color: slate]
box cache as Resolver cache [color: green]
box auth as Authoritative server [color: blue]
box answers as Answers [color: violet]

step Split the lookups
  say Most lookups stop in the cache, while the rest reach the authoritative server.
  lookups -> cache: 90 lookups
  lookups -> auth: 30 lookups
  cache -> answers: 90 answers
  auth -> answers: 30 answers
step Whole split
  say All 120 lookups get an answer, but only 30 reach the authoritative server.
```

The cache answers three quarters of the lookups, so the authoritative server handles only the remaining quarter.

### Root and TLD servers [menu: Root and TLD]

> The root servers point to the server of the top-level domain, and that server points to the server that holds the name.

#### Root servers

The root servers know where the server of every top-level domain such as `.com` is.

Look at which server knows which part of the name.

```dragon
// still
architecture Who knows which part of the name [note: under]

box root as Root server [note: Knows the servers of every top-level domain, icon: server]
box com as .com server [note: Knows the servers of every name under .com, icon: server]
box auth as Authoritative server [note: Holds the records of example.com, icon: db]

step Follow the name
  say Each server points to the server that knows the next part.
  root -> com: .com [carry: none]
  com -> auth: example.com [carry: none]
step Whole chain
  say The resolver needs every answer in the chain.
```

Each server knows one more part of the name than the one above it. The resolver needs all three answers before it has the address.

### Authoritative server [menu: Authoritative]

> The authoritative server holds the records of the name and gives the final answer.

#### A and AAAA records

An `A` record holds an IPv4 address and an `AAAA` record holds an IPv6 address.

| Record | Holds |
|---|---|
| `A` | An IPv4 address |
| `AAAA` | An IPv6 address |

## Reference

Caching reduces repeated DNS lookups until a record's TTL expires.

### Terms [menu: Terms]

> A shorter TTL makes resolvers ask the authoritative server again sooner.

#### TTL

TTL is the number of seconds a resolver may keep a record before it asks again.

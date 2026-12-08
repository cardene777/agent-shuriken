---
layout: guide
note: pop
---

# How DNS finds an address

DNS names form one tree that grows from the root, and each branch can be handed to its own servers.

## The lookup

### Name space [menu: Name space]

> Every name is a path in one tree, read from the right: the root, a top-level domain such as `com`, then the labels under it, and a zone is the part of the tree one set of servers answers for.

#### Whole

The whole name space is one tree whose root has no name and is written as the final dot, as in `example.com.`.

#### Parts

Read the map from the middle: the root, the top-level domains around it, and a few names under each.

```dragon
// still
mind The DNS name space

step Root
  say The root is the topic in the middle, written as a single dot.
  idea root as "Root ( . )"

step com
  say com is a top-level domain, and example.com is a name under it.
  idea com as com of root
  idea example as example.com of com
  idea github as github.com of com

step org
  say org holds names such as wikipedia.org and iana.org.
  idea org as org of root
  idea wiki as wikipedia.org of org
  idea iana as iana.org of org

step jp
  say jp holds names under it directly and under second levels such as co.jp.
  idea jp as jp of root
  idea cojp as co.jp of jp
  idea jprs as jprs.jp of jp

step Whole name space
  say The root, top-level domains, and names form one name space.
```

Each label is read right to left, so `example.com.` is the path root, `com`, `example`.
A branch can be handed to other servers at any label: the root hands `com` to the `.com` servers, and `com` hands `example.com` to the servers its owner picks.

| Part | What it holds | Who answers for it |
|---|---|---|
| Root | The servers of every top-level domain | The 13 root server names |
| Top-level domain | The servers of every name directly under it | The registry, such as Verisign for `com` |
| Name | Its records, such as `A`, `AAAA`, and `MX` | The servers its owner picks |

#### Boundaries

A zone ends where an `NS` record hands a branch to other servers, so `com` and `example.com` sit in one tree but in two zones.

```text
example.com.   NS   hera.ns.cloudflare.com.
example.com.   NS   elliott.ns.cloudflare.com.
```

<details>
<summary>Is co.jp a top-level domain?</summary>

No. `jp` is the top-level domain, and `co.jp` is a second-level name inside the `jp` zone, answered by the `jp` servers themselves.

</details>

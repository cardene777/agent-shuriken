---
layout: guide
note: pop
---

# How DNS finds an address

`dig` asks a resolver for one record of a name and prints the whole answer, so you can see the address, its TTL, and why a lookup failed.

## Tasks

### Look up with dig [menu: Look up with dig]

> Run `dig example.com A`, read the `status` in the header and the records in the answer section, and ask another resolver with `@1.1.1.1` when the status is `SERVFAIL`.

#### Preparation

`dig` ships with macOS and comes with the DNS tools package of most Linux systems, and the only other thing a lookup needs is the name and the type of record.

| Option | What it picks |
|---|---|
| `A` or `AAAA` | The IPv4 or the IPv6 address |
| `@1.1.1.1` | The resolver to ask, instead of the one the system uses |
| `+short` | Only the values of the records |
| `+trace` | Walk from the root instead of asking one resolver |

#### Steps

Follow one lookup from the command to the answer, and read the dotted paths as the two other statuses: `SERVFAIL` sends you to another resolver, and `NXDOMAIN` back to the name.

```dragon
flow Look up a name with dig

box run as dig example.com A
choice ok as NOERROR?
choice fail as SERVFAIL?
box read as Read the answer section [color: green]
box name as Check the name [color: rose]
box other as Ask @1.1.1.1 [color: amber]

ok -> fail: No
fail -> other: Yes
fail -> name: No

step Ask
  say Run dig with the name and the type of record.
  start -> run
  run -> ok

step Read
  say The status is NOERROR, so the answer section holds the records.
  ok -> read: Yes
  read -> finish
```

`NOERROR` with an empty answer section means the name exists but has no record of that type, so try `AAAA` or `CNAME`.
`NXDOMAIN` means the name does not exist at all, which is most often a typo, and asking another resolver does not change it.

```bash
dig example.com A
dig +short example.com A
dig @1.1.1.1 example.com A
```

#### Check

A working lookup prints `status: NOERROR` in the header and at least one record in the answer section.

```text
;; ->>HEADER<<- opcode: QUERY, status: NOERROR, id: 9326
;; ANSWER SECTION:
example.com.		300	IN	A	172.66.147.243
```

<details>
<summary>dig prints NOERROR, but the answer section is empty. What does it mean?</summary>

The name exists, but it has no record of the type asked for, such as a name with only an `AAAA` record asked for `A`.

</details>

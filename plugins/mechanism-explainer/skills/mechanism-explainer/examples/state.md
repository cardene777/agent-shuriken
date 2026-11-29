---
layout: guide
note: pop
---

# How DNS finds an address

A record in a resolver's cache counts down its TTL from the moment it is stored, and the resolver forgets it when the count reaches zero.

## The lookup

### Cached record [menu: Cached record]

> A cached record is fresh from the moment it is stored until its TTL reaches zero, then it is dropped, and the next question stores a fresh copy with a new TTL.

#### States

A record is in one of three states in a resolver, and only Not cached sends the question on to the name servers.

| State | What holds |
|---|---|
| Not cached | The resolver has never asked for the name, or has dropped it |
| Fresh | Stored with the TTL of the answer, counting down by the second |
| Negative | The name does not exist, and the `NXDOMAIN` answer is kept for the time the zone's SOA record gives |

#### Transitions

Follow the `A` record of `example.com` through one TTL and the next question, and read the side path at the top as a name that does not exist.

```dragon
state The A record of example.com in a cache [note: pop]

box none as Not cached
box fresh as Fresh [color: green, note: "Answers devices with the TTL that is left"]
box negative as Negative [color: amber, note: Answers NXDOMAIN without asking again]

none -> negative: NXDOMAIN stored

step Store
  say The first question asks the name servers and stores the answer with its TTL.
  start -> none: first question
  none -> fresh: answer stored [tag: TTL 300]

step Expire
  say After 300 seconds the TTL reaches zero, and the resolver drops the record.
  fresh -> none: TTL is 0

step Ask again
  say The next question stores a fresh copy with the TTL the servers give now.
  none -> fresh: answer stored [tag: TTL 300]
```

Fresh falls back to Not cached when its TTL runs out, and Negative, whose way back the last row of the table gives, does the same when the time of the SOA record runs out, so a cache never holds an answer forever.
A device asking during Fresh gets the TTL that is left, not the full one, so its own cache ends at the same time as the resolver's.

| Event | Before | After |
|---|---|---|
| An answer with an `A` record arrives | Not cached | Fresh |
| The TTL reaches zero | Fresh | Not cached |
| An `NXDOMAIN` answer arrives | Not cached | Negative |
| The time of the SOA record runs out | Negative | Not cached |

#### End states

None of the states is final: a record that is dropped comes back with the next question, with the TTL the name servers give at that moment.

<details>
<summary>A device asks 100 seconds after the resolver stored a record with a TTL of 300. Which TTL does the device see?</summary>

200 seconds, the time left in the resolver's cache.

</details>

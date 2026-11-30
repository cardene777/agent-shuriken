---
tool: solc
since: 0.8.12
checked: 2026-11-30
source: Solidity changelog, 0.8.12; Solidity documentation, Types (bytes.concat and string.concat); solady, src/utils/DynamicBufferLib.sol
detect: \b(\w+)\s*=\s*(?:(?:string|bytes)\s*\(\s*)?(?:string\.concat|bytes\.concat|abi\.encodePacked)\s*\(\s*\1\s*,
---

# Appending to bytes or a string in a loop copies the whole result each time

A line such as `out = string.concat(out, part);` or `out = abi.encodePacked(out, part);` makes a new array and copies the whole result into it.
A loop over N parts copies the whole result N times, so its cost grows as O(N^2).
Contracts that build on-chain metadata or an SVG image in `tokenURI` often write this loop.

`string.concat` and `bytes.concat` take any number of arguments, so when the parts are known, join them all in one call.
The Solidity changelog first names `string.concat` in 0.8.12, where it began to take strings and return `string memory`.

When the number of parts is known only at run time, append through a buffer in memory that grows its capacity, such as solady's `DynamicBufferLib` (MIT).
Its `p` appends up to 7 values in one call:

```solidity
using DynamicBufferLib for DynamicBufferLib.DynamicBuffer;

DynamicBufferLib.DynamicBuffer memory buf;
for (uint256 i; i < parts.length; ++i) {
    buf.p(bytes(parts[i])); // parts is a string[]
}
string memory out = buf.s();
```

`scan` names a line where the assigned variable is passed back as the first argument, which is the append, and not a call that joins other values.

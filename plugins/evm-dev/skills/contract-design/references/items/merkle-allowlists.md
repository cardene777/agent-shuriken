---
topic: access
subject: Merkle allowlists and claims with OpenZeppelin MerkleProof, solady MerkleProofLib, and murky
checked: 2026-11-28
source: OpenZeppelin, Contracts MerkleProof.sol and merkle-tree README; solady, src/utils/MerkleProofLib.sol; dmfxyz, murky README, Merkle.sol, CompleteMerkle.sol, and Foundry script
---

# Merkle allowlists hash each leaf twice and record each claim

The leaf hash must match the tool that builds the tree. A leaf value that is 64 bytes before hashing has the same shape as two inner nodes joined, so accepting an inner node as a leaf enables a second preimage attack; OpenZeppelin's `MerkleProof` warns against such leaves.

For a design:

- Hash each leaf twice, as `StandardMerkleTree` does; for an address and amount, use `keccak256(bytes.concat(keccak256(abi.encode(addr, amount))))`
- Ensure the contract records each claimed leaf or account, in a mapping or a bitmap of claimed indexes, so one proof cannot claim twice
- Check proofs with OpenZeppelin's `MerkleProof` by default; solady's `MerkleProofLib` uses lower gas, with `verify` for a proof in memory, `verifyCalldata` for a proof in calldata, and multi-proof versions of both
- Keep murky in Foundry tests and out of deployed contracts because its README says it is not audited; `Merkle.sol` builds a full binary tree, `CompleteMerkle.sol` builds a complete binary tree, both hash sorted pairs, and the Foundry script hashes each leaf twice

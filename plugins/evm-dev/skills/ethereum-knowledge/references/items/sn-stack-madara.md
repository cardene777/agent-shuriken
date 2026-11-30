---
status: live
checked: 2026-11-30
source: Madara's documentation (the overview and the settlement and prover pages), the README history of Madara's old repository, Madara's orchestrator repository, Herodotus' Integrity repository (its README and `deployed_contracts.md`), Herodotus' documentation (Integrity Verifier), the Herodotus Cloud documentation (Dynamic Layout on L2 and the L2 Proof Verification entry of its table of contents), the README of Herodotus' Bankai, Herodotus' post on X of 2024-04-04 (read through X's embed data), the Starknet blog post "The Integrity Verifier: A Leap Toward Starknet Hyperscaling", and the transaction and contracts read through a public Starknet RPC, fetched on 2026-11-30
---

# SN Stack and Madara

Madara is the official implementation of the SN Stack (the set of parts that launch chains with Starknet's technology).
Anyone can launch an app-specific chain (an appchain) that settles to Ethereum or Starknet.
A chain that settles to Starknet becomes an L3, and Starknet in turn settles to Ethereum.
Madara's documentation says today's Starknet production network uses parts that are not public, while Madara is entirely public.

| Point | What the official documents say |
|---|---|
| Where it settles | Ethereum or Starknet. The settlement layer needs a zero-knowledge proof verifier contract and a Starknet `core contract` that holds the state updates. Settling to Starknet uses Piltover as the `core contract` |
| Provers | The main prover available today is Stone; Stwo is under construction and not ready for use. Madara recommends having Herodotus' Atlantic make Stone proofs, and Atlantic sends the proofs to the settlement layer |
| Recursive proofs | Several proofs can be combined into one and sent to the settlement layer. For that, the settlement layer's verifier must be able to verify recursive proofs |
| Away from Substrate | Madara in 2023 was built on Substrate. On 2024-08-02, the old repository added a notice at the top of its README that support ends because it is moving to an implementation without Substrate |
| What Integrity is | Integrity is a STARK proof verifier written in Cairo by Herodotus, with contracts on Starknet mainnet and testnet (Sepolia). It verifies Stone prover proofs and records the verified proofs in a registry contract (`FactRegistry`) |
| What a caller checks | `FactRegistry` routes each call to the verifier that matches the proof's settings and stores every verified proof. After a verification it emits `FactRegistered` with `fact_hash` (the Poseidon hash of the program hash and the output hash), `verification_hash` (the Poseidon hash of `fact_hash`, `security_bits`, and `settings`), `security_bits`, and `settings`. The README says a registered `fact_hash` alone does not show that a proof secure enough was verified, so a caller reads `security_bits` and `settings` with `get_verification` or `get_all_verifications_for_fact_hash`, or uses `is_fact_hash_valid_with_security` of the Cairo library with the number of security bits it needs |
| Who can change it | The README calls `FactRegistry` trustless: its owner can only add verifiers and cannot change how existing ones behave. The Proxy contract is upgradable, so every function of it can be changed or removed, and it keeps one address while the verifier logic is updated |
| Integrity's limits | The layouts of proofs it can verify (how the circuit is arranged when proving) are limited to six: `dex`, `recursive`, `recursive_with_poseidon`, `small`, `starknet`, and `starknet_with_keccak`. Stone versions are limited to `stone5` and `stone6` |
| Dynamic layouts | The Herodotus Cloud documentation says Integrity cannot verify proofs with the `dynamic` and `all_cairo` layouts. In that case the original proof is proven again on StarkWare's Cairo0 verifier, and Integrity verifies that proof. The README of Herodotus' Bankai says the rewrapped proof has the `recursive_with_poseidon` layout |

## Current status

Madara's documentation gives the steps for launching an appchain with Madara that settles to Ethereum or Starknet.
The old repositories of Madara's orchestrator and bootstrapper are archived (last updated in 2025-05) and say they were merged into the madara repository.

On 2026-11-11, opening the madara repository of madara-alliance on GitHub found nothing.
Other repositories of the same organization were updated in 2026-11 too.

The 2023 post's "a sequencer assembled with Substrate" differs from the current implementation.

Integrity has contracts on Starknet mainnet: `deployed_contracts.md` of its repository (last changed 2025-03-08) lists a mainnet FactRegistry and Proxy, and both had a class on Starknet mainnet on 2026-11-30.
The Herodotus Cloud documentation says Atlantic uses Integrity when verifying proofs on Starknet.

Herodotus posted "First STARK proof verified on Starknet Mainnet" on X on 2024-04-04 at 16:28 UTC, with the transaction `0x1a60fac39ad596eb14bd5d849758110b808e8e08d106dcf4f529f131d462ccf`.
A public Starknet RPC showed on 2026-11-30 that the transaction succeeded in block 629832, made at 08:57 UTC on 2024-04-04, and was accepted on L1.
The contract it called is not among the mainnet FactRegistry, Proxy, and verifiers that `deployed_contracts.md` lists today.
The Starknet blog announced the Integrity verifier on 2024-04-21: Herodotus built it with StarkWare's support to verify Stone proofs, and the post names Stwo proofs as next.

## Not yet shipped

Whether chains launched with Madara that settle to Starknet actually verify their proofs with Integrity has not been checked.
Madara's documentation and the orchestrator's code say that when settling to Starknet the proofs go to Atlantic and the verifier contract's address comes from configuration, but they do not name that contract as Integrity.

Why the madara repository cannot be found, and where its code lives now, have not been checked.
The names of appchains launched with Madara and running in production have not been checked.
Which build of Integrity the contract called on 2024-04-04 ran has not been checked, since that contract is not in `deployed_contracts.md`.

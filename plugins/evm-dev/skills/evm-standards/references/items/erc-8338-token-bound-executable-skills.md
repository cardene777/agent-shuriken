---
status: specified
checked: 2026-12-01
source: ethereum/ERCs: pull request #1879 and the draft ERCS/erc-8338.md at its merge commit 6693390 (2026-11-25), the reference assets under assets/erc-8338/, and the ERC-8338 thread on Ethereum Magicians, read on 2026-12-01
can: A contract can bind an ERC-721 token to a hash-verifiable executable skill package, and an AI agent can fetch, verify, pin, and run the exact version that the token records.
---

# ERC-8338 (token-bound executable skills)

A draft standard that binds an ERC-721 token to a package of executable skill files led by one primary Markdown document.
An off-chain runtime, including an LLM agent, fetches the package, checks it byte for byte against the token's hashes, and runs only the verified content.
Owning the token, publishing updates, and pointing at where the package is stored are separate rights, and a freeze is permanent.

| Point | What the document says |
|---|---|
| Required standards | EIP-165 and EIP-721. The draft was created on 2026-07-10 |
| The skill | A skill is a package of files led by one primary Markdown document. An off-chain runtime, including an LLM agent, fetches it, checks it byte for byte, and runs it |
| The binding | `mdHash` is the SHA-256 of the exact plaintext primary Markdown document. `packageHash` is the SHA-256 of the SkillRoot encoded in deterministic CBOR as published, so it covers ciphertext when files are encrypted. `version` starts at 1, the contract adds exactly 1 at each successful update, callers never pass the version, and versions are append-only |
| Updates and history | Each update sets both hashes at once and must change `packageHash`, while `mdHash` may stay the same when only companion files or encryption keys changed. From version 2, the SkillRoot's `prev` holds the `packageHash` of the version before. `setSkillURI` changes only the transport hint `packageURI` and never the version, and `packageURI` is not a trust input |
| Update authority | Only the update authority may call `updateSkill`, `setSkillURI`, `setUpdateAuthority`, and `freezeSkill`. ERC-721 transfers do not change the update authority, and ERC-721 approvals grant none of these powers, so a buyer should first read `updateAuthorityOf` and `isSkillFrozen`. The authority cannot be set to the zero address |
| Freezing | `freezeSkill` is irreversible and stops content updates for good, while `setSkillURI` and `setUpdateAuthority` stay callable |
| Runtime checks | Runtimes must pin the versions they run by hash, must not follow updates on their own, and should ask for explicit approval again after seeing `SkillUpdated`. Consumers check every fetched object against the hashes, whatever its source, and drop anything that does not match. An unknown `entry.profile` must not be run by guesswork |
| Optional parts | `IOnchainSkillDocument` can hold an on-chain copy of the primary document, which once published stays published. A confidentiality descriptor inside the package makes encryption a property of the package rather than a token flag. ERC-1155 rights contracts are left to companion standards |

## Current status

Pull request #1879 in ethereum/ERCs merged on 2026-11-25 with the labels `t-erc`, `s-draft`, `c-new`, `e-consensus`, and `e-review`.
The draft's own status is `Draft`.

## Not yet shipped

On the Ethereum Magicians thread, a review of 2026-11-30 found that the draft does not say what a burn does or whether a burned `tokenId` can be minted again.
Three rules are kept per `tokenId`, and a token minted again on a burned ID pulls them in different directions.
A new mint starts the version at 1, so a runtime that keys its history by contract and `tokenId` sees the history restart.
`freezeSkill` and the on-chain document are permanent, so a token minted again on a frozen ID is born frozen if the flag stays, and the freeze was not permanent if the burn cleared it.
ERC-721 counts mint and burn as transfers, and transfers must not change the update authority, so a literal reading keeps the authority through a burn.
The reviewer asked for a rule that a burned ID is never minted again, or for a rule that says what a burn clears.
The reference `SkillToken` mints sequential IDs and has no burn function, so it does not exercise this case, and no answer was posted by 2026-12-01.
Since the draft is still `Draft`, the interface may change, and which wallets or agent runtimes use it has not been checked.

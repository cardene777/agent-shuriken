---
tool: openzeppelin
since: 5.0.0
checked: 2026-11-30
source: OpenZeppelin Contracts changelog, 5.0.0 (Removals Summary), and the published 4.9.6 and 5.0.0 packages and their v4.9.6 and v5.0.0 tags
detect: utils/(Counters|Timers|Checkpoints)\.sol|utils/math/(Signed)?SafeMath\.sol|security/(Pausable|ReentrancyGuard|PullPayment)\.sol|utils/introspection/(ERC165Storage|I?ERC1820Implementer)\.sol|utils/escrow/|token/ERC777/|token/ERC(20|721|1155)/presets/|token/ERC20/extensions/ERC20(Snapshot|VotesComp)\.sol|token/ERC20/utils/TokenTimelock\.sol|finance/PaymentSplitter\.sol|governance/extensions/Governor(ProposalThreshold|VotesComp)\.sol|crosschain/|access/AccessControlCrossChain\.sol|vendor/(amb|arbitrum|optimism|polygon)/|\.isContract\(|Checkpoints\.History\b
---

# 5.0.0 removed Counters, SafeMath, ERC777, isContract, and more, and the security folder moved

OpenZeppelin Contracts 5.0.0, released on 2023-10-05, removed the contracts, libraries, and functions below, and moved `ReentrancyGuard` and `Pausable` to the `utils` folder.
The paths are those of the published 4.9.6 package, and an import of any of them fails to build on 5.x.

| Before 5.0.0 (4.9.6 path) | From 5.0.0 |
|---|---|
| `security/ReentrancyGuard.sol` | Moved to `utils/ReentrancyGuard.sol` |
| `security/Pausable.sol` | Moved to `utils/Pausable.sol` |
| `utils/Counters.sol` | Removed; use a plain `uint256` counter |
| `utils/math/SafeMath.sol`, `utils/math/SignedSafeMath.sol` | Removed; Solidity's checked arithmetic does the same, and the `try*` functions moved into `Math` |
| `utils/Checkpoints.sol` and its `Checkpoints.History` | `Checkpoints` moved to `utils/structs/Checkpoints.sol`, and `Checkpoints.History` was removed |
| `utils/Timers.sol` | Removed |
| `utils/introspection/ERC165Storage.sol` | Removed in favor of inheritance: override `supportsInterface` |
| `utils/introspection/ERC1820Implementer.sol`, `utils/introspection/IERC1820Implementer.sol` | Removed; `interfaces/IERC1820Implementer.sol` and `interfaces/IERC1820Registry.sol` remain |
| `token/ERC777/` (`ERC777` and its interfaces there) | Removed; `interfaces/IERC777.sol`, `interfaces/IERC777Recipient.sol`, and `interfaces/IERC777Sender.sol` remain |
| `token/ERC20/extensions/ERC20Snapshot.sol` | Removed |
| `token/ERC20/extensions/ERC20VotesComp.sol` | Removed |
| `token/ERC20/utils/TokenTimelock.sol` | Removed in favor of `VestingWallet` |
| `security/PullPayment.sol` | Removed |
| `finance/PaymentSplitter.sol` | Removed |
| `governance/extensions/GovernorVotesComp.sol` | Removed |
| `governance/extensions/GovernorProposalThreshold.sol` | Removed; it was deprecated since 4.4 |
| `utils/escrow/` (`Escrow`, `ConditionalEscrow`, `RefundEscrow`) | Removed |
| `crosschain/`, `access/AccessControlCrossChain.sol`, and the vendored bridge interfaces in `vendor/amb`, `vendor/arbitrum`, `vendor/optimism`, and `vendor/polygon` | Removed |
| The `presets/` folders of `token/ERC20`, `token/ERC721`, `token/ERC777`, and `token/ERC1155` | Removed in favor of the Contracts Wizard, which writes the contract instead |
| `Address.isContract` | Removed |

The changelog removed `Address.isContract` because of its ambiguous nature and potential for misuse, and names no replacement.
Do not rebuild it from `code.length`; follow the rule of `SKILL.md` that never relies on a caller's code size to keep contract code out, and the item `ethereum-eip-7702-eoa-checks`.

# How Agent Guards works

English · [日本語](how-it-works.ja.md)

Claude Code and Codex start each hook before a shell command, a file read, or a file edit, and pass the call as JSON on standard input.
A hook prints a deny decision with its reason when it refuses the call.
It may also print a one-use settings notice, and prints nothing when it has neither a refusal nor a notice.
It never prints an approval, so a call it does not refuse still goes through the agent's own permission rules.
All hooks share one Python file, `hooks/lib/agent_guards.py`, and each `hooks/<name>.sh` starts it with the hook's name.
Four hooks run more than one check in the same process, so a check starts no process of its own.
Each check turns off with its own variable, and a hook whose checks are all off exits at once.
The default branch checks are the exception: they wait until `AGENT_GUARDS_DEFAULT_BRANCH=on` is set or the conventions file has a `default-branch` line.
`AGENT_GUARDS_DEFAULT_BRANCH=off` turns them off even with the line.
The convention checks refuse nothing until you write your choices in the conventions file.

| Hook | Check | Runs before | Turned off with |
|---|---|---|---|
| `secret-read.sh` | Secret read | A shell command and the Read tool | `AGENT_GUARDS_SECRET_READ=off` |
| `secret-write.sh` | Secret write | A shell command, the Write, Edit, MultiEdit, and NotebookEdit tools, and Codex's `apply_patch` | `AGENT_GUARDS_SECRET_WRITE=off` |
| `secret-write.sh` | Hard links | The same calls as secret write | `AGENT_GUARDS_HARD_LINKS=off` |
| `secret-write.sh` | Startup keys | The same calls as secret write | `AGENT_GUARDS_STARTUP_KEYS=off` |
| `secret-write.sh` | Default branch edits | The Write, Edit, MultiEdit, and NotebookEdit tools, and Codex's `apply_patch` | `AGENT_GUARDS_DEFAULT_BRANCH=off`, even with the line. Off until `AGENT_GUARDS_DEFAULT_BRANCH=on` or the `default-branch` line |
| `secret-write.sh` | CI files | The same calls as secret write, with `no-ci` in the conventions file | `AGENT_GUARDS_CI=off` |
| `secret-write.sh` | New dependencies in files | The Write, Edit, and MultiEdit tools, and Codex's `apply_patch`, with `no-new-deps` in the conventions file | `AGENT_GUARDS_NO_NEW_DEPS=off` |
| `onepassword.sh` | 1Password | A shell command | `AGENT_GUARDS_ONEPASSWORD=off` |
| `outbound.sh` | Outbound | A shell command | `AGENT_GUARDS_OUTBOUND=off` |
| `outbound.sh` | Chain | A shell command | `AGENT_GUARDS_CHAIN=off` |
| `outbound.sh` | Other repositories | A shell command | `AGENT_GUARDS_OTHER_REPOS=off` |
| `outbound.sh` | Title prefix | A shell command, with `title-prefixes` in the conventions file | `AGENT_GUARDS_TITLE_PREFIX=off` |
| `outbound.sh` | Title rejects | A shell command, with `title-rejects` in the conventions file | `AGENT_GUARDS_TITLE_REJECTS=off` |
| `git.sh` | Git | A shell command | `AGENT_GUARDS_GIT=off` |
| `git.sh` | Default branch commands | A shell command | `AGENT_GUARDS_DEFAULT_BRANCH=off`, even with the line. Off until `AGENT_GUARDS_DEFAULT_BRANCH=on` or the `default-branch` line |
| `git.sh` | New dependencies | A shell command, with `no-new-deps` in the conventions file | `AGENT_GUARDS_NO_NEW_DEPS=off` |
| `git.sh` | Package manager | A shell command, with `package-manager` in the conventions file | `AGENT_GUARDS_PACKAGE_MANAGER=off` |
| `git.sh` | Commit subject | A shell command, with `commit-prefixes` in the conventions file | `AGENT_GUARDS_COMMIT_SUBJECT=off` |
| `git.sh` | Git hook managers | A shell command, with `no-ci` in the conventions file | `AGENT_GUARDS_CI=off` |
| `delete.sh` | Delete | A shell command | `AGENT_GUARDS_DELETE=off` |
| `delete.sh` | System | A shell command | `AGENT_GUARDS_SYSTEM=off` |
| `delete.sh` | Processes | A shell command | `AGENT_GUARDS_PROCESSES=off` |
| `settings.sh` | Settings | Claude Code `SessionStart` and `ConfigChange` | `AGENT_GUARDS_SETTINGS=off` |

## Settings guard

The settings guard does nothing in Codex.
Codex has no settings change event, so it skips the `ConfigChange` registration in the shared hooks file.
Codex sets `PLUGIN_ROOT` when it starts a plugin hook, and the guard exits at once when that variable is set.

For `user_settings` and `local_settings`, `ConfigChange` compares the changed file with its last guarded copy.
The user file defaults to `~/.claude/settings.json` when the event has no path.
The local file is `.claude/settings.local.json` under the session's working folder.
The hook ignores `project_settings`, `policy_settings`, and `skills` without creating its data folder.

| Guarded key | Change treated as weaker |
|---|---|
| `disableAllHooks` | Set to `true` |
| `permissions.deny`, `permissions.ask` | A copied rule is missing |
| `hooks` | A copied entry is missing or changed, compared as canonical JSON within each event |
| `permissions.defaultMode` | Moves from `dontAsk` or `plan`, through `default` or `manual`, `acceptEdits`, and `auto`, toward `bypassPermissions` |
| `sandbox.enabled`, `sandbox.failIfUnavailable` | Enabled sandboxing is disabled or removed, or failure when unavailable changes from `true` to `false` |
| `sandbox.allowUnsandboxedCommands`, `sandbox.autoAllowBashIfSandboxed`, `sandbox.filesystem.disabled` | Set to `true` |
| `sandbox.excludedCommands` | An entry is added |
| `skipDangerousModePermissionPrompt`, `enableAllProjectMcpServers` | Set to `true` |
| `permissions.disableBypassPermissionsMode` | Removed after the copy held it |
| `permissions.allow` | Adds `*`, or a bare `Bash`, `Edit`, `Write`, `MultiEdit`, or `NotebookEdit` rule, optionally containing `*`, `**`, `/**`, `//**`, `~/**`, or `./**` |
| `env` | Adds an `AGENT_GUARDS_*` value equal to `off`, compared without case |
| `enabledPlugins` | Sets an `agent-guards@...` entry to `false`, or removes one that was `true` |

The first readable version becomes the copy and produces no output.
A stronger or unrelated change replaces the copy.
A weaker change exits with status 2, writes a one-use session notice, prints the keys to the debug log, and leaves the copy unchanged.
Invalid JSON is refused in the same way and keeps the copy.
An unexpected internal error fails open and writes the error to the debug log, so a guard bug cannot stop every settings edit forever.

At `SessionStart`, the hook reads `~/.claude/settings.json` and the working folder's `.claude/settings.local.json` when they exist.
It reports files and keys that became weaker since their copies, says that agent-guards did not change the files, and then replaces the copies.
It emits `additionalContext` only when it finds a weaker key.

After a refused `ConfigChange`, the existing hooks tell the next shell command, file read, or file edit in that session which keys were refused.
They claim the notice once and add it to `additionalContext` without changing their permission decision.
A tool none of those hooks sees, such as a search or a web fetch, is not told.
A rule saved with "Yes, and don't ask again" or `/permissions` has no `ConfigChange`, so the hook sees it at the next `SessionStart`.

The hook never writes a settings file.
A refused change remains saved and takes effect in the next session, where `SessionStart` reports it.
Copies live under `$XDG_DATA_HOME/agent-guards/settings/`, or `~/.local/share/agent-guards/settings/` without `XDG_DATA_HOME`.
Notices live beside them in `settings-notices/`.
Folders use mode 700, files use mode 600, and each file is replaced atomically.
Setting `AGENT_GUARDS_SETTINGS=off` leaves the data folder absent.

## How a command is read

The hooks read the command the way a shell splits it.
They cut the command at `;`, `&&`, `||`, `|`, `&`, parentheses, and line breaks, and read each part on its own.
They skip leading variable assignments and the words `sudo`, `doas`, `env`, `command`, `builtin`, `nohup`, `nice`, `time`, `timeout`, and `exec` with their options, so `sudo rm -rf /` is read as `rm`.
An option that takes a value is skipped with its value, so `sudo -u root rm -rf /`, `nice -n 10 rm -rf /`, and `env -C /tmp rm -rf ~` are read as `rm` too.
They also pass over the shell words `if`, `then`, `else`, `elif`, `do`, `while`, `until`, `!`, and `coproc`, so a command in the body of `if`, `while`, `until`, or `for`, in an `else` or `elif` branch, or after `!` or `coproc` is read as itself.
The string after `env -S` is read as the words that follow, as env splits it.
They read the text after `bash -c`, `sh -c`, `zsh -c`, and `eval`, the command `xargs` runs, each command after `find -exec`, `-execdir`, `-ok`, and `-okdir`, and the text `watch` runs, as other commands, up to three levels deep.
The text that `echo` or `printf` pipes into `bash`, `sh`, or `zsh` with no `-c` and no script file, and the text after `<<<` of such a shell, are read as other commands within the same three levels, so `echo 'rm -rf ~' | bash` is read as `rm -rf ~`.
The words that `echo` or `printf` pipes into `xargs` are added to the command `xargs` runs, so `echo ~ | xargs rm -rf` is read as `rm -rf ~`.
A `$'...'` string is read as the text bash makes of its escapes, so `eval $'rm -rf ~'` is read as `eval 'rm -rf ~'`.
The text of each `$(...)` substitution, backtick substitution, and `<(...)` or `>(...)` process substitution is read as other commands too, also inside double quotes, within the same three levels; `$((...))` is arithmetic, and text in single quotes or after a `#` comment is not read.
The body of a here-document fed to `bash`, `sh`, `zsh`, `dash`, or `ksh` is read as commands; a body fed to another program is not.
`~`, `$HOME`, and `${HOME}` become your home folder, and `~name` becomes the home folder of the account `name`; any other variable or command substitution is left unknown.
The delete check splits a word at `$IFS` and expands its braces as bash does, so `rm${IFS}-rf${IFS}~` and `{rm,-rf,~}` are read as `rm -rf ~`, and it reads `$(pwd)`, `` `pwd` ``, and `$PWD` as the current folder.
The delete check also reads a variable that the same command sets earlier, or in front of the delete, as its value, so `x=~; rm -rf $x` is read as `rm -rf ~`, while `x=build; rm -rf $x` passes.
It judges the words as written as well, because bash expands the words of a command before the assignments in front of it take effect, so `HOME=/tmp/x rm -rf $HOME` is still refused.

## Secret read

The hook looks at the files that reading commands take: `cat`, `head`, `tail`, `less`, `more`, `grep`, `rg`, `sed`, `awk`, `jq`, `cut`, `sort`, `diff`, `base64`, `source`, and the other readers in the source, the files after `<`, and the sources of `cp`, `scp`, and `rsync`.
For `grep`, `rg`, `sed`, `awk`, and `jq`, the first word is the pattern or the program, not a file.
For `python`, `node`, `ruby`, `perl`, `php`, `bun`, and `deno`, it looks at the quoted strings in the code after `-c` or `-e`.
For the Read tool, it looks at `file_path`.

| A file is secret when | Examples |
|---|---|
| Its name is `.env` or starts with `.env.`, except names ending in `.example`, `.sample`, or `.template`, and `.env.test` | `.env`, `.env.local`, `.env.production` |
| It is a private key or ends in `.pem`, `.key`, `.p12`, `.pfx`, `.token`, `.secret`, or `.private` | `id_ed25519`, `server.pem` |
| Its name has `_token` or `_key` and it is not source code | `api_token.txt`, `service_key.json` |
| It is inside a folder named `secrets` or `.secrets` | `secrets/api.txt` |
| It is a credential file or a shell history | `~/.aws/credentials`, `~/.npmrc`, `~/.netrc`, `~/.git-credentials`, `~/.docker/config.json`, `~/.kube/config`, `~/.pgpass`, `~/.zsh_history`, files under `~/.config/gcloud/`, `~/.azure/`, and `~/.gnupg/` |
| It is private app data on macOS | files under `~/Library/Keychains`, `Messages`, `Mail`, `Calendars`, `Safari`, `Cookies`, `Group Containers`, and the Chrome, Firefox, 1Password, and address book folders of `~/Library/Application Support` |
| It is one of Claude Code's conversation records | `~/.claude/history.jsonl`, `~/.claude/projects/*/*.jsonl` |
| It is in your `secret-paths` list | `~/Documents` |

When a reading command's file is a variable or a command substitution, such as `cat "$FILE"` or `cat $(find . -name '*.key')`, the hook cannot tell what it reads and refuses it.
When `xargs` hands files to a reader, the hook refuses the command if any word of it is a secret file.
When `find -exec` hands the found files to a reader through `{}`, the hook refuses it if any word of the `find` command is a secret file, as in `find . -name .env -exec cat {} \;`.

## Secret write

The hook refuses a write to a file that the secret read hook counts as secret, the places in your `secret-paths` list included.
These files are seldom in git, so an overwrite cannot be undone.

| Where | What it looks at |
|---|---|
| A shell command | The files after `>`, `>>`, `>\|`, `&>`, and `>&`, the files `tee` writes, the last file of `cp`, `mv`, `install`, `ln`, `rsync`, and `scp`, the files of `sed -i` and `perl -i`, the files of `truncate`, and `of=` of `dd` |
| The Write, Edit, and MultiEdit tools | `file_path` |
| The NotebookEdit tool | `notebook_path` |
| Codex's `apply_patch` | The files after `*** Add File:`, `*** Update File:`, `*** Delete File:`, and `*** Move to:` in the patch |

`2>&1` and the other forms that point a stream at another stream are not files.
A write whose file comes from a variable or a command substitution, such as `echo x > "$OUT"`, is let through, since such a file is far more often a temporary one than a secret one.

## Hard links

A file can have more than one name (a hard link), made with `ln`.
A write through one name changes the file under every name, so a harmless name such as `notes.txt` can overwrite `.env`, and the name alone cannot show what the file holds.
The check refuses a write to a regular file whose link count is two or more.

| Where | What it looks at |
|---|---|
| A shell command | The files after `>`, `>>`, and the other redirects, and the files `tee`, `cp`, `scp`, `truncate`, and `of=` of `dd` write, since they write through the name |
| The Write, Edit, MultiEdit, and NotebookEdit tools | `file_path` and `notebook_path` |
| Codex's `apply_patch` | The files the patch adds or changes |

`mv`, `ln`, `install`, `rsync`, `sed -i`, and `perl -i` replace the name with a new file and leave the other names as they were, so they pass.
A file that does not exist yet and a file whose link count cannot be read pass, and a symbolic link is judged by the file it points to.
The refusal says to copy the file with `cp` to a file of its own, which has one name, and write that.
Package managers such as pnpm on Linux link the files of `node_modules` to a shared store, so an edit there is refused too.

## Startup keys

The check reads what a call writes into a shell startup file and refuses a key.

| Startup files | Examples |
|---|---|
| zsh and bash startup files by name, in any folder | `.zshrc`, `.zprofile`, `.zshenv`, `.zlogin`, `.bashrc`, `.bash_profile`, `.bash_login`, and `.profile`, in the home folder or a dotfiles folder |
| The fish config | `config.fish` in a folder named `fish` |
| The same files under chezmoi source names | `dot_zshrc`, `private_dot_zshrc.tmpl`, and `dot_config/fish/config.fish` |

| Where | What it reads |
|---|---|
| The Write tool | `content` |
| The Edit tool and each edit of MultiEdit | `new_string` |
| Codex's `apply_patch` | The lines the patch adds to the file |
| A shell command that writes a startup file | The whole command, as in `echo 'export FOO_TOKEN=abc' >> ~/.zshrc` |

| Refused | Passes |
|---|---|
| `export NAME=value` of zsh and bash, and `set -x NAME value` or `set -gx NAME value` of fish, when the name ends in `_KEY`, `_TOKEN`, `_SECRET`, or `_PASSWORD` and the value is written as it is | A value read at startup, such as `"$(security find-generic-password -s NAME -w)"`, `$OTHER`, or `${OTHER}`, an empty value, a placeholder such as `REPLACE_ME`, `CHANGEME`, `TODO`, or `xxx`, and a commented line |
| A key shape the outbound check knows, such as a GitHub or AWS key, in any line | Lines without one |

The refusal names the file and the variable or the kind of key, never the value.
It says to keep the value in a secret store, such as the macOS keychain or 1Password, and read it at startup; the secure-dotfile plugin of this marketplace moves such values.

## 1Password

The hook reads every `op` command of the 1Password CLI, also after `&&`, `;`, and pipes, inside `bash -c` and `eval`, and inside `$(...)` and backquotes.
It passes only the commands that print no value stored in 1Password and delete nothing.

| Passes | Why |
|---|---|
| `op whoami`, `op account list`, `op vault list`, `op item list`, `op document list` | They print names and ids, not stored values |
| `op document create`, `op document edit` | They store a file, such as a `.env` file, without printing it |
| `op --version`, `op help`, and `op` alone | They print the CLI's own text |

Every other `op` command is refused, because values come out through many subcommands and flags: `op read`, `op item get` (with `--format json`, `--otp`, or `--share-link` as well as `--reveal`), `op document get`, `op run`, `op inject`, and `op signin`, which prints a session token.
`op item create` and `op item edit` are refused too, since a value written on their command line stays in the conversation, and the delete commands are refused because they remove items from your vault.
The global options `--account`, `--config`, `--encoding`, `--format`, and `--session` are skipped with their values before the subcommand is read.
A refused command is not shown with a leading `!`, since a value printed by your own `!` command would reach the conversation too; run it in a terminal outside the agent.

## Outbound

The hook looks at commands that send text or record it: `gh issue`, `gh pr`, `gh release`, and `gh gist` commands that create, comment, edit, review, or close, every `gh api` command, and `git commit`.
It checks, for key-shaped values:

| Where | What it reads |
|---|---|
| The command line | The whole command, since it goes out with the text |
| Body files | The files after `--body-file`, `-F`, and `--notes-file`, `-F field=@file` and `--input` of `gh api`, and `git commit -F` |
| A commit | The staged change, the working change with `-a` or paths, and the files that a `git add` earlier in the same command names |

| Key shapes | |
|---|---|
| Tokens with a fixed prefix | GitHub, npm, Anthropic, AWS, GitLab, Google, Slack, Stripe, PyPI, Hugging Face, DigitalOcean, Shopify, Linear, Doppler, SendGrid, and OpenAI |
| Other forms | A private key block, a password in an `Authorization` header, and a password in a URL |

The shapes with a fixed prefix follow the default rules of gitleaks (MIT).
The refusal names the kind of key, the file, and the line, and never the value.
When the text cannot be read, as with `--body "$(cat file)"`, `--body -`, a body file named by a variable, or a commit message built from another command, the hook refuses and shows the `--body-file <path>` or `git commit -F <path>` form.
A message built from a here-document written in the command is read, since its text is in the command.

## Chain

The check refuses a command that sends a signed transaction to a chain that is not on this machine, since a sent transaction cannot be taken back.

| Sends | Example |
|---|---|
| `cast send` and `cast publish`, also as `cast s` and `cast p` | `cast send 0xabc "f()" --rpc-url https://rpc.example.org` |
| `eth_sendRawTransaction` and `eth_sendTransaction` through `cast rpc` | `cast rpc eth_sendRawTransaction 0x02f8 --rpc-url https://rpc.example.org` |
| `transfer`, `approve`, `mint`, and `burn` of `cast erc20-token` | `cast erc20-token transfer 0xabc 0xdef 1 --rpc-url https://rpc.example.org` |
| `forge script` with `--broadcast`, and `forge create` | `forge script script/Deploy.s.sol --broadcast --rpc-url https://rpc.example.org` |
| `hardhat ignition deploy`, also through `npx`, `pnpm`, `yarn`, `bunx`, and `npm exec` | `npx hardhat ignition deploy ignition/modules/A.ts --network sepolia` |

The target comes from `--rpc-url` and `-r` of cast, from `--rpc-url`, `--fork-url`, and `-f` of forge, and from an `ETH_RPC_URL=` written before the command.
It passes when its URL uses `http`, `https`, `ws`, or `wss`, holds no user name or password, and its host is `127.0.0.1`, `localhost`, or `::1`.
A command without a target, a target held in a variable, a name from `foundry.toml` such as `--rpc-url sepolia`, and `cast` with `--flashbots` are refused, because the check cannot tell that they stay on this machine.
A Hardhat deploy passes on the `hardhat` and `localhost` networks and without `--network`, and a network named by `--network` or `HARDHAT_NETWORK=` is refused otherwise.
Reads and signing without sending pass, such as `cast call`, `cast mktx`, `cast wallet sign`, and `forge script` without `--broadcast`.
The refusal names the host and never the whole URL, since the path of an RPC URL can hold an API key, and it ends with the command after a leading `!`.

## Other repositories

The check refuses sends to repositories of owners that are not yours, since what is sent there is public at once and cannot be taken back.
It reads the GitHub users and organizations that are yours from `~/.config/agent-guards/own-owners`, one per line, and compares them without case.
Without the file, or with no owner in it, the check refuses nothing, since it cannot tell whose repositories are yours.

| Send | Where the owner comes from |
|---|---|
| `gh issue create`, `gh pr create`, `gh issue comment`, `gh pr comment`, and `gh pr review` | `-R` or `--repo`, `GH_REPO`, or an issue or pull request URL given as the argument |
| `gh issue edit` and `gh pr edit` that change the title, the body, or the attachments, and `gh issue close` and `gh pr close` with a comment | The same |
| `gh api` with POST, PATCH, PUT, or DELETE, or with fields and no method, to `repos/<owner>/<name>/...` | The endpoint |
| `git push` | The URL of the remote it pushes to, which is the remote it names, `--repo`, or the push remote of the branch, and `origin` otherwise |

| Refused whatever the owner | Why |
|---|---|
| A GraphQL mutation through `gh api graphql`, and a query the check cannot read | It names its target by an ID |
| A repository, an endpoint, or a remote held in a variable | The check cannot tell whose it is |

A `gh` send without `-R` goes to a repository that gh picks from the remotes of the clone, which is the upstream in a fork.
The check refuses it when the remote chosen with `gh repo set-default`, or any remote when none was chosen, names an owner outside the list, and says to name the repository with `-R`.
Reads, label and assignee changes, and a close without a comment pass.
To read the remotes, it runs `git config`, `git symbolic-ref`, and `git remote get-url` in the clone.
The refusal ends with the command after a leading `!`.

## Git

| Refused | Why |
|---|---|
| `git push` with `--force`, `-f`, `--force-with-lease`, `--force-if-includes`, or a `+` refspec | It overwrites the remote branch's history |
| `--no-verify` on any git command, and `git commit -n` | It skips the repository's checks |
| `git reset --hard` | It throws away uncommitted work |
| `git clean` with `-f` and without `-n` | It deletes untracked files |
| `git checkout` and `git switch` with `--`, `.`, `-f`, `--force`, or `--discard-changes` | It throws away uncommitted changes |
| `git restore` without `--staged`, or with `--worktree` | It throws away uncommitted changes |
| A push that deletes the remote's default branch, such as `git push origin --delete main`, `git push origin -d main`, `git push origin :main`, or `git push origin :refs/heads/main`, from any branch | The default branch is gone for everyone who works on it |
| In Claude Code, `git branch -D`, `git branch --delete --force`, and `git branch -df` ask before deleting a branch whose commits are nowhere else, or whose state cannot be read; Codex refuses the same command | Allowing it deletes commits that are on no other branch; `git branch -d` refuses an unmerged branch on its own |

The default branch of a remote is the branch its `refs/remotes/<remote>/HEAD` names.
Without one, `main`, `master`, and the value of `init.defaultBranch` count as the default branch.
A push that deletes another branch passes.
A force delete passes when another local branch, including the default branch, holds its tip; when a remote-tracking branch holds its tip; or when it was squash merged and the files it changed have the same content on the default branch.
The squash merge check finds the merge base with the default branch, lists the files changed on the branch since that base, and compares those files with the default branch.
If the hook cannot tell which branch is being deleted, cannot find a default branch ref, or a git call fails, Claude Code asks and Codex refuses.
The git check reads `cd <folder>` and `git -C <folder>` to find the repository a command runs in, starting from the folder the agent runs the command in.

## Default branch

With `AGENT_GUARDS_DEFAULT_BRANCH=on`, or a `default-branch` line in the conventions file, the git hook and the secret write hook refuse changes made on the checked-out default branch of a repository, so work starts on its own branch and reaches the default branch through a pull request.
Without the variable and the line, these checks do nothing, so an update of agent-guards does not start refusing work you do on the default branch today.
`AGENT_GUARDS_DEFAULT_BRANCH=off` turns them off even with the line, and the line holds in every repository, as the variable does, not only in your own.

| Refused | Passes |
|---|---|
| A Write, Edit, MultiEdit, or NotebookEdit tool call, or a Codex patch, to a file git does not ignore, new or tracked, in a repository or a linked worktree whose checked-out branch is its default branch | The same edit on another branch or in a detached HEAD, to a file git ignores (read with `git check-ignore`), to a file inside `.git`, to a file outside any repository, to a file of a submodule checked out on another branch, and in a repository with no commit yet |
| `git add`, `git commit`, `git push`, `git merge`, and `git rebase` on the default branch, in the folder the command runs in, with `git -C <folder>`, or after `cd <folder>` | The same commands on another branch, a push that sends only tags (`--tags`, `tag <name>`, `refs/tags/<name>`, or a name that is a tag and not a branch), and every other git command |
| The same five commands on a detached HEAD, which is on no branch. During a rebase, the branch being rebased is judged instead | |
| The same five commands when a `cd` or `-C` path comes from a variable or a command substitution, since the branch cannot be read | |

The default branch of a repository is found as for a remote above, from `refs/remotes/origin/HEAD`, or `main`, `master`, and `init.defaultBranch`.
A repository you work in on its default branch on purpose, such as a notes repository, goes into `default-branch-repos` in the agent-guards config folder, and every default branch check passes in it.
A push that deletes its remote default branch is still refused by the git check.
A refusal says to make a branch first, such as `git switch -c feat/<topic>`, and a refused command comes back after a leading `!`, so you can run it yourself.

## Conventions

The file `conventions` in the agent-guards config folder holds the conventions you chose, one per line, and each line turns on its checks.
A line that starts with `#`, an unknown line, a missing line, and a missing file choose nothing, so the checks refuse nothing until you write them.

| Line | Check | Refused | Passes |
|---|---|---|---|
| `package-manager <name>`, where `<name>` is `npm`, `pnpm`, `yarn`, or `bun` | Package manager | The commands of the other three that change the dependencies: install, ci, add, update, and remove, with their short forms such as `npm i` and `npm un`, and a bare `yarn`, also behind `sudo`, `env`, and `bash -c`. An install that names packages is read as an add. The reason names the command of the chosen one, such as `pnpm add left-pad` for `npm install left-pad` | Running scripts (`npm run`, `npm test`, `yarn run`, `bun run`), package runners (`npx`, `npm exec`, `pnpm dlx`, `bunx`), `--version` and `--help`, and every command of the chosen package manager |
| `commit-prefixes <prefix> ...` | Commit subject | A `git commit` whose message, given with `-m`, `--message`, `-F`, or `--file`, has a first line that starts with none of the prefixes. Only the first `-m` is read as the subject. A prefix in quotes may contain a space | A subject with a prefix, `--amend`, `--fixup`, and `--squash` that write no new message, a commit that opens an editor, a message read from standard input with `-F -`, and a message from a variable, which the outbound check already refuses as unreadable |
| `title-prefixes <prefix> ...` | Title prefix | An issue or pull request title sent to your own repository by `gh issue create`, `gh pr create`, their `edit` forms, or `gh api` for the matching issue and pull request endpoints, when the title starts with none of the prefixes. Leading spaces are ignored, and a prefix in quotes may contain a space | A title with a prefix, a command that supplies no title or reads it from a file or editor, a send to another owner's repository, and every command without the line |
| `title-rejects <pattern> [reason]` | Title rejects | An issue or pull request title sent to your own repository by the same commands, when the Python regular expression matches anywhere in the whole title. Each line is a separate rule, and only the first matching line supplies the reason. A pattern containing `"` or `\` is easier to write in single quotes | A title that matches no valid pattern, a command that supplies no title or reads it from a file or editor, a send to another owner's repository, every command without the line, and a line whose pattern does not compile |
| `no-ci` | CI files | Writes by the file tools, a Codex patch, or a shell write to `.github/workflows/`, `.gitlab-ci.yml`, `.circleci/`, `Jenkinsfile`, `azure-pipelines.yml`, `bitbucket-pipelines.yml`, `.travis.yml`, `.drone.yml`, `.buildkite/`, `.husky/`, `lefthook.yml` and its other names, and `.pre-commit-config.yaml`, new or existing, since a new job in an existing workflow adds CI too | Deleting those files, with a patch or `rm`, and writing other files |
| `default-branch` | Default branch | The edits and the commands the default branch section above refuses, as with `AGENT_GUARDS_DEFAULT_BRANCH=on` | What that section lets through. `AGENT_GUARDS_DEFAULT_BRANCH=off` turns the checks off even with the line |
| `no-ci` | Git hook managers | `husky init`, `husky install`, `husky add`, `lefthook install`, `lefthook add`, and `pre-commit install`, also through `npx`, `pnpm exec`, `pnpm dlx`, and the other package runners | The other commands of these tools |
| `no-new-deps [owner/name ...]` | New dependencies | A part of a shell command that starts with a command naming a package to add: `npm install`, `npm i`, and `npm add`, `pnpm add`, `yarn add`, `bun add`, `pip install`, `pip3 install`, `python -m pip install`, `uv add`, `uv pip install`, `uv tool install`, `cargo add`, `cargo install`, `go get`, `go install`, `gem install`, and `brew install`, with options before or between the words, also behind `sudo`, `env`, and `bash -c` and after `&&`. The reason names the command, says to ask the owner before adding the dependency, and says to remove the line or set `AGENT_GUARDS_NO_NEW_DEPS=off` | The same commands without a package, such as `npm install`, `pnpm install`, `yarn install`, and a bare `yarn`, and `npm ci` and `uv sync`. The file after `-r`, `--requirement`, `-c`, and `--constraint`, the project after `-e` and `--editable`, and a local path such as `.` or `./...` are not packages |
| `no-new-deps [owner/name ...]` | New dependencies in files | A Write or a MultiEdit whose new text, an Edit whose `new_string`, or a Codex patch whose added lines hold a line that, read as shell, has a part that starts with one of those commands, as in a script with `pip install requests` | A mention after `echo` or `printf`, a sentence such as `Run npm install left-pad to try it.`, an install in backticks within a sentence, a commented line, a script that installs only the listed dependencies, and documentation files ending in `.md`, `.mdx`, `.markdown`, `.txt`, `.rst`, or `.adoc`, whose code blocks show commands to readers |

The conventions hold in your own repositories.
A repository is yours when its GitHub remotes, read with `git config`, name only owners in your `own-owners` list, or when it has no GitHub remote; a folder outside any repository counts as yours too.
In a clone of another owner's project, including a fork whose upstream belongs to another owner, the project's own package manager, commit and issue title styles, and CI pass.
Without an `own-owners` list, the conventions hold everywhere.
A `no-new-deps` line that names repositories holds only in clones with a remote, read with `git config`, whose `owner/name` is one of the names, compared without case and whoever the owner is; HTTPS remotes such as `https://github.com/owner/name.git`, SSH remotes such as `github.com:owner/name.git` after the user name, and `ssh://` remotes are read alike, and a file write is judged by the clone that holds the file. Without names, it holds where the other lines hold.
The `default-branch` line is the exception: like the variable, it holds in every repository except those in `default-branch-repos`.

## Delete

| Refused | Examples |
|---|---|
| `rm -r` or `mv` of the root, the home folder, the current folder, a folder above the home folder or the current folder however the path reaches it, `*`, or a top-level system folder such as `/usr` or `/Users` | `rm -rf /`, `rm -rf ~`, `rm -rf .`, `rm -rf docs/../..` |
| `rm`, `mv`, `rmdir`, `unlink`, or `find -delete` of a credential place, a password store, a place of programs started at login, a shell startup or logout file, or the conversation records of Claude Code and Codex in your home folder, or of a folder that holds one: `.ssh`, `.aws`, `.config/gcloud`, `.azure`, `.gnupg`, `.docker`, `.kube`, `.npmrc`, `.git-credentials`, `.netrc`, `.pgpass`, the keychains, mail, messages, cookies, and browser data under `Library`, the password stores `.password-store` (pass), `.local/share/keyrings` (GNOME Keyring), `Library/Application Support/Bitwarden`, `Library/Application Support/Bitwarden CLI`, and `.config/Bitwarden CLI`, the privacy permissions in `Library/Application Support/com.apple.TCC`, the programs started at login in `Library/LaunchAgents` and `.config/systemd`, the conversation records in `~/.codex/sessions`, `~/.codex/archived_sessions`, and `~/.claude/projects`, and `.zshrc`, `.zprofile`, `.zshenv`, `.zlogin`, `.zlogout`, `.bashrc`, `.bash_profile`, `.bash_login`, `.bash_logout`, and `.profile`. The places you add to `secret-paths` are kept from reads only | `rm -rf ~/.aws`, `rm -rf ~/Library/Keychains`, `rm -rf ~/.password-store`, `rm -rf ~/Library/LaunchAgents`, `rm -f ~/.zshrc`, `rm -rf ~/.codex/sessions` |
| The delete check follows `cd` within a command before judging a relative target, and refuses writing over a conversation record | `cd ~/.codex/sessions && rm -rf 2026`, `echo x > ~/.codex/sessions/a.jsonl` |
| A `find` piped to a deleting `xargs` command when it starts at any place refused for `find -delete`; a here-document body fed to a shell, such as `bash <<EOF`, that deletes a conversation record; and code given to Python, Perl, Ruby, or Node.js that deletes a record or opens one for writing | `find /tmp -type f \| xargs rm`, `python3 -c "shutil.rmtree('~/.codex/sessions')"`, `python3 -c "open('<record>', 'w')"` |
| Clearing a whole temporary folder at once. A named entry, such as the agent's own `mktemp -d` folder, still passes | `rm -rf /tmp/*` |
| The same commands on a place inside a system folder: `/etc`, `/usr`, `/bin`, `/sbin`, `/var`, `/System`, `/Library`, `/opt`, `/root`, `/boot`, `/dev`, `/proc`, `/sys`, `/run`, and the system folders under `/private`. Named entries inside `/tmp`, `/var/tmp`, the temporary folders under `/var/folders`, and the folder in `TMPDIR` stay allowed, as do your home folder and the repository the command runs in | `rm -rf /usr/local`, `rm -f /etc/hosts` |
| The same commands on a place in the home folder of another account under `/Users` or `/home`, other than its shared folder `Shared` | `rm -rf /Users/<name>` |
| `rm -r` or `mv` of a `.git` folder. A single file inside it, such as `.git/index.lock`, can still be removed | `rm -rf .git` |
| `find` with `-delete` or `-exec rm` that starts at one of those places; starting at the current folder is allowed with `-name`, `-path`, or `-regex` | `find / -delete` |
| `rm`, `mv`, `rmdir`, `unlink`, or `find -delete` of a place in your `protected-paths` list, or inside one | `rm ~/work/keep/a.txt` |
| Writing over a place in your `protected-paths` list, or inside one: `cp`, `install`, `ln`, `rsync`, `scp`, or `mv` with that destination (also through `-t` or `--target-directory`), `tee`, `dd of=`, `sed -i`, `truncate`, and the redirects `>`, `>>`, and `&>`. Copying out of the place and the agent's Write and Edit tools stay allowed | `cp build/claude ~/.local/bin/claude`, `echo x > ~/work/keep/a.txt` |
| `git rm` of a place in your `protected-paths` list, or inside one, also with `-r`, `--cached`, or `git -C <folder>` | `git rm -r ~/work/keep` |
| `chmod`, `chown`, or `chgrp` with `-R` or `--recursive` on one of those places or a place in your `protected-paths` list, since a whole tree without permissions locks you out like a delete. The first word is the mode or the owner, and a mode such as `-w` is read as the mode | `chmod -R 000 ~`, `chown -R nobody ~` |

## System

The check refuses commands that change the whole machine, which are hard to undo.

| Refused | Why |
|---|---|
| `mount` and `umount` | They change what is mounted on the machine |
| `chroot` | It runs a command inside another root folder |
| `pfctl` | It changes the packet filter, the firewall of macOS |
| `mkfs` and `mkfs.*` | They format a disk, which erases what it holds |
| `osascript` with `do shell script ... with administrator privileges` | It runs a shell script as an administrator, like `sudo` |

They are read behind `sudo`, `env`, an absolute path such as `/sbin/mount`, and `bash -c`, as the section on reading a command says.
A name that is only an argument, such as `grep mount notes.txt`, and `osascript` without administrator privileges pass.
The refusal ends with the command after a leading `!`.

## Processes

The check refuses commands that end processes when they hit the whole machine or cannot be checked before they run.

| Refused | Why |
|---|---|
| `kill` of PID 1, PID 0, or a negative PID, as in `kill -9 -1` or `kill -- -4242` | PID 1 is launchd or init, PID 0 is the agent's own process group, a negative PID is a process group, and `-1` is every process the user can signal |
| `kill` of a PID that `ps -o pid=,comm= -p <PID>` reports as a system process | Ending launchd, WindowServer, Finder, Dock, loginwindow, systemd, dbus-daemon, the display server, sshd, or a similar process ends the desktop session, the logins, or the machine |
| `killall` of a system process name, and `pkill` or `killall -m` of a name or pattern that `pgrep` matches to PID 1 or a system process, as in `pkill -f .` | The same processes, chosen by name |
| `pkill` and `killall` that pick processes only by user, as in `pkill -u alice` | They end every process of that user, the agent and its terminal included |
| `killall`, `pkill`, or `kill` of a terminal app: `Terminal`, `iTerm2`, ghostty, wezterm-gui, alacritty, kitty, gnome-terminal-server, konsole, or xterm, by the name `ps` reports | Ending the app closes every window it holds, the agent's own included |
| `kill`, `pkill`, or `killall` whose target comes from a variable or a command substitution, other than `$!` and `$$` | The processes it ends cannot be checked before it runs; the refusal says to look up the PID and name it |

`pkill` asks `pgrep` with the same options and pattern, without the signal, so the PIDs checked are the ones `pkill` would end.
A redirect such as `2>&1` or `2>/dev/null` is read as a redirect, so its numbers are never taken as PIDs; a number set apart by a space, as in `kill 2 > out.txt`, stays a PID.
bash reads every `-s` and `-n` option of `kill`, so the last one decides the signal, and a second `-<signal>` word, as in `kill -0 -9 1`, makes the signal uncertain and the command is judged as one that ends processes.
A `kill -0` probe with one signal option sends no signal, so it passes whatever its target, as in `kill -0 $PPID`; `kill %1` of a job, `kill -l`, and a PID with no process pass too.
They are read behind `sudo`, `env`, and `bash -c`, as the section on reading a command says.
The refusal ends with the command after a leading `!`.

## When a hook cannot judge

A hook that cannot read the event, or fails while judging, refuses the call and says so, rather than letting it through unseen.
Without Python 3, each hook refuses every call and says to install Python 3 or turn its checks off.
Each check turns off with its own variable set to `off`, as the table at the top lists, and a hook whose checks are all off exits at once.
The default branch checks run only while `AGENT_GUARDS_DEFAULT_BRANCH=on` is set or the conventions file has the `default-branch` line, and the convention checks only for the lines of the conventions file.

## Limits

- The hooks see only the command text the agent sends. A script file the command runs is not read, so `bash cleanup.sh` is not checked inside
- Key shapes without a fixed prefix, such as a random password, are not found
- A command built at run time, for example by `cat cmds.txt` or `curl` piped into `sh`, is not read; of the text piped into a shell, only what `echo` and `printf` print is read
- A variable set in a loop, as `t` in `for t in ...; do rm -rf $t; done`, is left unknown
- The body of a here-document is read only when it is fed to `bash`, `sh`, `zsh`, `dash`, or `ksh`, as in `bash <<EOF`; a body fed to another program is not read
- A write whose file comes from a variable is not refused, and interpreter code that writes a file outside the conversation records, such as `python3 -c "open('.env', 'w')"`, is not read
- A startup file written by copying another file over it, as with `cp`, is not read for keys, since only the command text is read
- A deploy run by `hardhat run` or a script, and a Hardhat network chosen by `defaultNetwork` in the config, are not read
- A send to GitHub by a program's own code, such as `curl` to the GitHub API, is not read
- `kill` of PIDs read from standard input, as in `pgrep -f node | xargs kill`, is not checked against the processes it ends, and a machine without `ps` and `pgrep` lets `kill`, `pkill`, and `killall` through
- The default branch checks read the file tools, Codex patches, and the five git commands; a file written on the default branch by a shell command, such as `echo x > notes.md`, is refused only when it is committed
- The package manager check reads the command name, so a package manager run through a script, or a lock file written by hand, is not read
- The new dependency check reads commands and the lines of written files, so a dependency written by hand into `package.json`, `requirements.txt`, `pyproject.toml`, `Cargo.toml`, or another manifest, and a package manager it does not list, such as `poetry add`, are not read

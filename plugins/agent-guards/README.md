# Agent Guards

Hooks that stop your agent, in Claude Code and Codex, before it reads or overwrites a key file, prints a value stored in 1Password, sends a key to GitHub, runs a force push, deletes your home folder, or ends the processes your desktop runs on.

English · [日本語](README.ja.md)

An agent that runs shell commands for you can read `~/.ssh/id_ed25519` or `.env` while it looks for a setting, paste what it read into an issue, run `git push --force` to get past a rejected push, or run `rm -rf ~ /tmp/build` with a stray space.
Each of these takes one command, and none of them can be undone after the command runs.
This plugin adds six hooks that run before every shell command, file read, and file edit the agent makes, and refuse those commands with a reason the agent can act on.
Claude Code also gets a settings guard that watches settings changes and reports weaker settings.
Four of the hooks run more than one check in the same process, so the eighteen checks start no more processes than the six hooks.
The hooks never approve a command.
The force-delete check below asks in Claude Code instead of refusing; anything the hooks neither ask about nor refuse goes on to your agent's own permission rules as before.

## Install

```
/plugin marketplace add cardene777/agent-shuriken        # Claude Code
/plugin install agent-guards@agent-shuriken

codex plugin marketplace add cardene777/agent-shuriken   # Codex
codex plugin add agent-guards@agent-shuriken
```

The hooks start working in the next session.
Codex runs a plugin's hooks only after you trust them: in a Codex session, open `/hooks` and trust the nine agent-guards hooks.
One of them starts the settings guard, which does nothing in Codex.
After an update changes a hook, Codex marks it as modified and stops running it until you trust it again in `/hooks`.

## What each check refuses

Each check turns off with its own variable; a check named after another one in parentheses runs in that hook.

| Check | Refuses | Lets through | Turn off with |
|---|---|---|---|
| Secret read | Reading `.env` files, private keys, `.pem` and `.key` files, files in a `secrets` folder, credential files such as `~/.aws/credentials`, `~/.npmrc`, and `~/.netrc`, shell histories, the private data of macOS apps (the keychains, Messages, Mail, Calendars, Safari, cookies, Chrome, Firefox, 1Password, and the address book), and Claude Code's conversation records, through a shell command or the Read tool. It also refuses a read whose file comes from a variable or a command substitution | `.env.example`, `.env.sample`, `.env.template`, `.env.test`, public keys, and every other file | `AGENT_GUARDS_SECRET_READ=off` |
| Secret write | Writing the same secret files, and the places in your `secret-paths` list, with `>`, `>>`, `tee`, `cp`, `mv`, `sed -i`, `truncate`, or `dd`, with the Write, Edit, MultiEdit, and NotebookEdit tools of Claude Code, and with a Codex patch that adds, changes, moves, or deletes one. These files are not in git, so an overwrite cannot be undone | Writes to `.env.example` and every other file, and writes whose target comes from a variable | `AGENT_GUARDS_SECRET_WRITE=off` |
| 1Password | Every `op` command of the 1Password CLI that can print a stored value, such as `op read`, `op item get`, `op document get`, `op run`, `op inject`, and `op signin`, and the commands that create or delete items, also inside `bash -c` and `$(...)` | `op whoami`, `op account list`, `op vault list`, `op item list`, `op document list`, `op document create`, `op document edit`, `op --version`, and `op help`, so a `.env` file can be stored in 1Password without being read | `AGENT_GUARDS_ONEPASSWORD=off` |
| Outbound | `gh issue`, `gh pr`, `gh release`, `gh gist`, and `gh api` commands, and `git commit`, whose command line, body file, or staged change holds a key-shaped value, such as a GitHub, AWS, Anthropic, OpenAI, Google, Slack, or Stripe key, a private key block, or a password in a URL. It names the kind of key and the line, never the value. It also refuses a body it cannot read, such as `--body "$(cat file)"` or `--body -`, and shows the `--body-file <path>` form | Text without a key-shaped value | `AGENT_GUARDS_OUTBOUND=off` |
| Git | `git push --force` and its other forms, `git reset --hard`, `--no-verify`, `git clean -f`, and `git checkout -- .`, `git restore`, and the other forms that throw away uncommitted changes. A push that deletes the remote's default branch, such as `git push origin --delete main` or `git push origin :main`, from any branch. For `git branch -D` of a branch whose commits are nowhere else, or whose state cannot be read, Claude Code asks and Codex refuses | Ordinary pushes, branch switches, `git clean -n`, `git restore --staged`, pushes that delete other branches, and `git branch -D` when the branch is on another local branch or the default branch, has been pushed to a remote-tracking branch, or was squash merged and its changed files have the same content on the default branch; every other git command | `AGENT_GUARDS_GIT=off` |
| Delete | `rm -r` and `mv` of the root, the home folder, the current folder, a top-level system folder, or `*`, `find` with `-delete` on them, and `chmod -R`, `chown -R`, and `chgrp -R` on them, which can lock you out of the folder like a delete | Deletes and permission changes of a named file or folder, such as `rm -rf ./build` and `chmod -R 755 ./build` | `AGENT_GUARDS_DELETE=off` |
| Settings | Weaker guarded values in `~/.claude/settings.json` or `.claude/settings.local.json`, including disabled hooks, removed deny or ask rules, changed hooks, looser permission or sandbox settings, broad allow rules, an `AGENT_GUARDS_*` variable set to `off`, or the plugin disabled | Stronger settings, unrelated settings, project and policy settings, and skills | `AGENT_GUARDS_SETTINGS=off` |
| Hard links (secret write) | A write through a file that has a second name (hard link), by the file tools, a Codex patch, `>`, `tee`, `cp`, `truncate`, or `dd`, since a harmless name can overwrite a key file under its other name | Files with one name, new files, and `mv`, `ln`, and `sed -i`, which replace the name instead | `AGENT_GUARDS_HARD_LINKS=off` |
| Startup keys (secret write) | A literal value in a variable named like a key (ending in `_KEY`, `_TOKEN`, `_SECRET`, or `_PASSWORD`), or any key-shaped value, written into `.zshrc`, `.bashrc`, `.profile`, the fish config, or another shell startup file, also in a dotfiles folder or under a chezmoi source name, by the file tools, a Codex patch, or a command such as `echo ... >> ~/.zshrc`. It names the file and the variable, never the value | Values read at startup, such as `"$(security find-generic-password -s NAME -w)"`, placeholders such as `REPLACE_ME`, and every other line | `AGENT_GUARDS_STARTUP_KEYS=off` |
| Chain (outbound) | `cast send`, `cast publish`, the sending forms of `cast rpc` and `cast erc20-token`, `forge script --broadcast`, `forge create`, and `hardhat ignition deploy`, when the target is not `127.0.0.1`, `localhost`, or `::1`, or cannot be read | The same commands against a chain on this machine, and reads such as `cast call` | `AGENT_GUARDS_CHAIN=off` |
| Other repositories (outbound) | With an `own-owners` list, issues, pull requests, comments, reviews, and title or body edits sent with `gh` or `gh api` to a repository of an owner not in the list, a `git push` to such a repository, GraphQL mutations, and repositories held in variables | Sends to your own owners, reads, label changes, and every send when there is no list | `AGENT_GUARDS_OTHER_REPOS=off` |
| Title prefix (outbound) | With `title-prefixes <prefix> ...` in your `conventions` file, issue and pull request titles sent to your own repositories by `gh issue create`, `gh pr create`, their `edit` forms, or the matching `gh api` endpoints, when the title starts with none of the prefixes | Titles with a prefix, commands that supply no title, sends to another owner's repository, and everything without the line | `AGENT_GUARDS_TITLE_PREFIX=off` |
| Title rejects (outbound) | With a `title-rejects <pattern> [reason]` line in your `conventions` file, issue and pull request titles sent to your own repositories by the same commands, when the Python regular expression matches anywhere in the whole title | Titles that match no valid pattern, commands that supply no title, sends to another owner's repository, and everything without the line | `AGENT_GUARDS_TITLE_REJECTS=off` |
| System (delete) | `mount`, `umount`, `chroot`, `pfctl`, `mkfs`, and `osascript` running a shell script with administrator privileges, also behind `sudo` and `bash -c` | The same names as arguments, such as `grep mount notes.txt`, and other `osascript` scripts | `AGENT_GUARDS_SYSTEM=off` |
| Default branch (git and secret write) | Only with `AGENT_GUARDS_DEFAULT_BRANCH=on` or a `default-branch` line in your conventions file: a Write, Edit, MultiEdit, or NotebookEdit tool call or a Codex patch to a file git does not ignore, and `git add`, `git commit`, `git push`, `git merge`, and `git rebase`, in a repository whose checked-out branch is its default branch, also with `git -C <folder>`, after `cd <folder>`, in a linked worktree, and on a detached HEAD. A `cd` or `-C` path from a variable is refused too | The same on another branch, files git ignores, files outside a repository, a repository with no commit yet, pushes that send only tags, and the repositories in your `default-branch-repos` list | `AGENT_GUARDS_DEFAULT_BRANCH=off`, even with the line. Off until `AGENT_GUARDS_DEFAULT_BRANCH=on` or the `default-branch` line |
| Package manager (git) | With `package-manager <name>` in your `conventions` file, the installing commands of the other package managers among npm, pnpm, yarn, and bun, such as `npm install`, `npm ci`, `yarn add`, a bare `yarn`, and `bun add`, also behind `sudo`, `env`, and `bash -c`. The reason names the command of the chosen one | Running scripts, `npx`, `pnpm dlx`, and the other package runners, every command of the chosen package manager, and everything without the line | `AGENT_GUARDS_PACKAGE_MANAGER=off` |
| Commit subject (git) | With `commit-prefixes <prefix> ...` in your `conventions` file, `git commit -m`, `--message`, and `-F` whose first line starts with none of the prefixes | Subjects with a prefix, `--amend` and `--fixup` that write no new message, a commit that opens an editor, and everything without the line | `AGENT_GUARDS_COMMIT_SUBJECT=off` |
| CI (secret write and git) | With `no-ci` in your `conventions` file, writes, new or existing, to `.github/workflows/`, `.gitlab-ci.yml`, `.circleci/`, `Jenkinsfile`, `azure-pipelines.yml`, `bitbucket-pipelines.yml`, `.travis.yml`, `.drone.yml`, `.buildkite/`, `.husky/`, lefthook files, and `.pre-commit-config.yaml`, by the file tools, a Codex patch, or a shell write, and `husky init`, `husky install`, `lefthook install`, and `pre-commit install`, also through `npx` and `pnpm exec` | Deleting those files, writing other files, and everything without the line | `AGENT_GUARDS_CI=off` |
| New dependencies (git and secret write) | With `no-new-deps [owner/name ...]` in your `conventions` file, a command that adds a dependency by naming a package, such as `npm install <package>`, `pnpm add`, `yarn add`, `bun add`, `pip install`, `python -m pip install`, `uv add`, `uv pip install`, `uv tool install`, `cargo add`, `cargo install`, `go get`, `go install`, `gem install`, and `brew install`, also behind `sudo` and `bash -c` and after `&&`, and a Write, Edit, MultiEdit, or Codex patch whose new lines run one. The reason names the command and says to ask the owner first | `npm install`, `pnpm install`, `npm ci`, `yarn install`, a bare `yarn`, `pip install -r requirements.txt`, `pip install -e .`, `uv sync`, a mention after `echo` or in a sentence, documentation files such as Markdown, repositories the line does not name, and everything without the line | `AGENT_GUARDS_NO_NEW_DEPS=off` |
| Processes (delete) | `kill` of PID 1, PID 0, or a negative PID such as `-1`, which signals every process; `kill` of a PID that `ps` reports as a system process, such as launchd, WindowServer, Finder, systemd, or sshd; `pkill` or `killall` of a system process name or of a pattern that `pgrep` matches to one; `pkill` and `killall` that pick processes only by user; ending a terminal app such as `Terminal`, `iTerm2`, ghostty, or konsole, which closes the agent's own window; and targets taken from a variable or a command substitution, such as `kill $PID` or `kill $(pgrep -f node)`, also behind `sudo` and `bash -c` | `kill` of other PIDs, also with a redirect such as `2>&1`, `kill $!`, `kill %1`, a `kill -0` probe of any target, `pkill -f` of a pattern that matches no system process, and `killall node` | `AGENT_GUARDS_PROCESSES=off` |

The delete check reads a variable that the same command sets earlier, or in front of the delete, as its value, so `x=~; rm -rf $x` is refused like `rm -rf ~`, and `x=build; rm -rf $x` passes.
Every check reads the text that `echo` or `printf` pipes into a shell with no `-c` and no script file, and the text after `<<<` of such a shell, as commands, so `echo 'rm -rf ~' | bash` and `bash <<< 'rm -rf ~'` are refused, and `echo 'ls' | bash` passes.
Every check also reads the words `echo` or `printf` pipes into `xargs` as part of the command `xargs` runs, so `echo ~ | xargs rm -rf` is refused, and reads a `$'...'` string as the text bash makes of it, so `eval $'rm -rf ~'` is refused.
The delete check splits a word at `$IFS` and expands its braces, so `{rm,-rf,~}` and `rm${IFS}-rf${IFS}~` are refused, and judges a path that reaches the current folder or a folder above it, such as `rm -rf docs/../..` and `rm -rf $(pwd)`, like `rm -rf .`.
It refuses `rm`, `mv`, and `find -delete` of the credential places, password stores, places of programs started at login, shell startup and logout files, and the conversation records of Claude Code and Codex in `~/.codex/sessions`, `~/.codex/archived_sessions`, and `~/.claude/projects` in your home folder, such as `rm -rf ~/.aws`, `rm -rf ~/.password-store`, `rm -rf ~/Library/LaunchAgents`, `rm -f ~/.zshrc`, and `rm -rf ~/.codex/sessions`, of a place inside a system folder outside the temporary folders, such as `rm -rf /usr/local`, and of another account's home folder, such as `rm -rf /Users/<name>`. It refuses `rm -rf .git`, while `rm -f .git/index.lock` passes.
The delete check follows `cd` within a command, so it refuses `cd ~/.codex/sessions && rm -rf 2026`, and it refuses writing over a conversation record, such as `echo x > ~/.codex/sessions/a.jsonl`.
Like `find -delete`, a `find` piped to a deleting `xargs` command is checked at its start places, so `find /tmp -type f | xargs rm` is refused while a named entry passes. Code given to Python, Perl, Ruby, or Node.js that uses a delete call such as `shutil.rmtree` inside the conversation records is refused too.
The delete check reads the body of a here-document fed to a shell, such as `bash <<EOF`, and refuses interpreter code that opens a conversation record for writing, such as `python3 -c "open('<record>', 'w')"`.
It also refuses clearing a whole temporary folder at once with a command such as `rm -rf /tmp/*`; a named entry such as the agent's own `mktemp -d` folder still passes.

A refused git, default branch, package manager, new dependency, commit subject, title prefix, git hook manager, delete, system, process, chain, or other-repository command comes back with the same command after a leading `!`, so you can run it yourself when you mean it.
In Claude Code, a line typed with a leading `!` runs in your shell as your own command; in Codex, run the command in a terminal.

Set a variable in the `env` field of `~/.claude/settings.json` for Claude Code, or in your shell's startup file for Codex.

## Settings guard

The settings guard does nothing in Codex.
Codex has no settings change event, so it skips the `ConfigChange` registration in the shared hooks file.
Codex sets `PLUGIN_ROOT` when it starts a plugin hook, and the guard exits at once when that variable is set.

The guard reads `~/.claude/settings.json` and the `.claude/settings.local.json` under the session's working folder.
It keeps one copy of the guarded keys per settings file under `~/.local/share/agent-guards/settings/`.
It writes a one-use notice under `~/.local/share/agent-guards/settings-notices/` when `ConfigChange` refuses a change.
`XDG_DATA_HOME` replaces `~/.local/share` when it is set.

The guard never writes a settings file.
A refused `ConfigChange` prevents the weaker settings from loading in the current session, but the saved change takes effect in the next session.
The next `SessionStart` names the weaker keys and then updates its copy.
The existing hooks tell the next shell command, file read, or file edit in the refused session which keys were refused, once.
A tool none of those hooks sees, such as a search or a web fetch, is not told.

Claude Code does not send `ConfigChange` for a permission rule saved with "Yes, and don't ask again" or `/permissions`.
The guard sees that rule at the next `SessionStart`.
Set `AGENT_GUARDS_SETTINGS=off` to stop the guard without creating its data folders.

## Your own places

Three list files add places on your machine, and a fourth names the GitHub owners that are yours.
A place list holds one place per line; a line that starts with `~/` starts at your home folder, a line without `/` matches a file name anywhere, and a line that starts with `#` is a comment.
A missing file adds nothing.

| File | What it does |
|---|---|
| `~/.config/agent-guards/secret-paths` | Its places are refused for reading and writing, with everything inside them |
| `~/.config/agent-guards/protected-paths` | Its places are refused for deleting, moving, `chmod -R`, writing over them with a copy, a link, `tee`, `dd`, or a redirect, and `git rm`, with everything inside them. Reading from them and the agent's own file tools stay allowed |
| `~/.config/agent-guards/default-branch-repos` | Its repositories are ones you work in on the default branch on purpose, such as a notes repository, and every default branch check passes in them. A push that deletes their remote default branch is still refused |
| `~/.config/agent-guards/own-owners` | Each line names a GitHub user or organization that is yours, and sends to repositories of other owners are refused. Without it, no send is refused for where it goes |

```
# ~/.config/agent-guards/secret-paths
~/Documents
~/work/keys
*.dump
```

```
# ~/.config/agent-guards/own-owners
your-github-name
your-organization
```

## Your conventions

A fifth file, `~/.config/agent-guards/conventions`, holds the conventions you chose for your projects, one per line.
Each line turns on its checks, and a missing file or line refuses nothing.

| Line | What it does |
|---|---|
| `package-manager <name>` | `<name>` is `npm`, `pnpm`, `yarn`, or `bun`, and the installing commands of the other three are refused |
| `commit-prefixes <prefix> ...` | A commit subject must start with one of the prefixes; quote a prefix to include a space |
| `title-prefixes <prefix> ...` | An issue or pull request title sent to your own repository must start with one of the prefixes; quote a prefix to include a space |
| `title-rejects <pattern> [reason]` | A Python regular expression is searched in the whole issue or pull request title. Each line is its own rule, and a pattern that does not compile is skipped. A pattern containing `"` or `\` is easier to write in single quotes |
| `no-ci` | CI files and local git hook managers are not written |
| `no-new-deps [owner/name ...]` | Commands and file lines that add a dependency, such as `pip install requests`, are refused in the repositories named, compared without case with the `owner/name` of their GitHub remote, or, with no names, wherever the conventions hold |
| `default-branch` | Edits and `git add`, `git commit`, `git push`, `git merge`, and `git rebase` on the default branch are refused, as with `AGENT_GUARDS_DEFAULT_BRANCH=on`. `AGENT_GUARDS_DEFAULT_BRANCH=off` turns them off even with the line |

```
# ~/.config/agent-guards/conventions
package-manager pnpm
commit-prefixes ✨ 🐛 🔧 📝 ✅ 🎨 ⚡ 🔐 🔥 🚚 ⏪
title-prefixes "✨ feat" "🐛 fix" "🔧 refactor" "📝 docs"
title-rejects '(?<![0-9A-Za-z#.-])[0-9]{3}(?![0-9A-Za-z.])' "Say what the number guards instead of the number"
no-ci
no-new-deps your-github-name/your-project
default-branch
```

The conventions hold in your own repositories: those whose GitHub remotes name only owners in your `own-owners` list, those with no GitHub remote, and folders outside any repository.
In a clone of another owner's project, its own package manager, commit style, and CI pass.
Without an `own-owners` list, the conventions hold everywhere.
A `no-new-deps` line that names repositories holds only in clones whose GitHub remote is one of them, whoever owns them.
The `default-branch` line holds in every repository, as the variable does, except those in your `default-branch-repos` list.

When `XDG_CONFIG_HOME` is set, the files live in `$XDG_CONFIG_HOME/agent-guards/` instead.

## Records

The command guards write nothing by default.
The settings guard keeps guarded-key copies and one-use notices as described above.
With `AGENT_GUARDS_RECORD=on`, each refusal adds one line with the time, the hook, and the kind of refusal to `~/.local/share/agent-guards/refusals.log`.
The line never holds the command or a value.

## Requirements

| Needs | For |
|---|---|
| Python 3 | Every hook. Without it, every hook refuses each call and says to install Python 3 or turn the hook off |
| `bash` | Starting the hooks |
| `git` | Reading the staged change of a commit, and the remotes of a clone that a `gh` send or a push goes from |
| `ps` and `pgrep` | Finding which processes a `kill`, `pkill`, or `killall` names. Without them, those commands go on to your agent's permission rules |

## What it reads, runs, and sends

- It reads the event Claude Code or Codex sends before each shell command, file read, and file edit, the body files a `gh` command names, the staged change and the files `git add` names before a commit, the link count of each file a write names, the branch a rebase is on from the repository's `.git` folder, the four list files, the conventions file, and the first line of the file `git commit -F` names. In Claude Code, the settings guard also reads `~/.claude/settings.json` and the working folder's `.claude/settings.local.json`. The existing hooks read a one-use notice for the event's session when one is waiting
- It runs `git rev-parse`, `git diff`, and `git ls-files` in the repository of a commit, and `git config`, `git symbolic-ref`, and `git remote get-url` in the clone of a `gh` send or a push to read its remotes, `git symbolic-ref`, `git rev-parse`, and `git for-each-ref` to read the default branch of a push that deletes a branch and the branches that hold a force-deleted branch, and `ps` and `pgrep` to find which processes a `kill`, `pkill`, or `killall` names. With `AGENT_GUARDS_DEFAULT_BRANCH=on` or the `default-branch` line, it also runs `git rev-parse`, `git symbolic-ref`, `git config`, and `git check-ignore` in the repository of each file edit and of each add, commit, push, merge, and rebase. With a conventions file and an `own-owners` list, or a `no-new-deps` line that names repositories, it runs `git config` to read the remotes of the repository a convention would refuse in. It runs nothing else
- It sends nothing anywhere. The settings guard keeps guarded-key copies and one-use notices under the data folder; other hooks keep nothing unless `AGENT_GUARDS_RECORD=on` is set
- It is not uploaded to OpenAI's plugin directory, because a plugin with hooks is not accepted there; install it from this marketplace

[How it works](docs/how-it-works.md) has the rules each hook follows.

## License

MIT

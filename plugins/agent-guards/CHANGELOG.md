# Changelog

Releases of the agent-guards plugin, newest first.
Versions follow semantic versioning: a major release changes how the plugin is called or what it stores, a minor release adds behavior, and a patch release fixes behavior.

## [Unreleased]

## [0.19.0] - 2026-12-04

- The `git branch -D` check asks in Claude Code and refuses in Codex when deletion would lose commits or cannot be judged, while passing a branch held by another local or remote-tracking branch and a squash merged branch whose changed files match the default branch.

## [0.18.0] - 2026-12-03

- A settings guard uses `ConfigChange` to refuse weaker Claude Code settings during a session and reports saved weakening at the next `SessionStart`. The existing hooks report a refusal once on the next shell command, file read, or file edit in that session. The guard does nothing in Codex. Set `AGENT_GUARDS_SETTINGS=off` to turn it off.

## [0.17.0] - 2026-12-03

- A `title-rejects <pattern> [reason]` convention refuses issue and pull request titles that match its Python regular expression in your own repositories, keeps each line as a separate rule, skips patterns that do not compile, and turns off with `AGENT_GUARDS_TITLE_REJECTS=off`.

## [0.16.0] - 2026-12-02

- A `no-new-deps [owner/name ...]` convention refuses commands that add a dependency, such as `npm install <package>`, `pip install <package>`, `cargo add`, `go get`, and `brew install`, and file writes whose lines run one, in the repositories it names, or in your own repositories when it names none, says to ask the owner first, and turns off with `AGENT_GUARDS_NO_NEW_DEPS=off`.

## [0.15.0] - 2026-12-02

- A `title-prefixes <prefix> ...` convention refuses issue and pull request titles that start with none of its prefixes in your own repositories, turns off with `AGENT_GUARDS_TITLE_PREFIX=off`, and, like `commit-prefixes`, accepts quoted prefixes that contain spaces.

## [0.14.0] - 2026-12-02

- The delete check reads a here-document fed to a shell, recognizes `find -exec` programs by full path and BSD `sed -i ''`, and refuses interpreter code that writes over a conversation record.

## [0.13.0] - 2026-12-02

- The delete check follows `cd` within a command and refuses writing over the conversation records of Claude Code or Codex.

## [0.12.0] - 2026-12-01

- The delete check treats `find ... | xargs rm` like `find -delete`, and refuses interpreter delete calls such as `shutil.rmtree` when they target the conversation records of Claude Code or Codex.

## [0.11.0] - 2026-12-01

- The `delete` hook refuses clearing a whole temporary folder at once, such as `rm -rf /tmp/*` or `rm -rf "$TMPDIR"/*`, and lets named entries inside it through.

## [0.10.0] - 2026-12-01

- The delete check also refuses deleting and moving the conversation records of Claude Code and Codex, `~/.codex/sessions`, `~/.codex/archived_sessions`, and `~/.claude/projects`, so `find ~/.codex/sessions -type f -delete` is refused, and the refusal tells the person to run the command themselves.

## [0.9.0] - 2026-11-30

- The delete check also refuses deleting and moving the password stores `~/.password-store` (pass), `~/.local/share/keyrings` (GNOME Keyring), and the data of the Bitwarden app and CLI, the macOS privacy permissions in `~/Library/Application Support/com.apple.TCC`, the programs started at login in `~/Library/LaunchAgents` and `~/.config/systemd`, and `~/.zlogout` and `~/.bash_logout`, with no `protected-paths` file, so `rm -rf ~/.password-store` and `rm -rf ~/Library/LaunchAgents` are refused like `rm -rf ~/.aws`.

## [0.8.0] - 2026-11-29

- The delete check refuses `rm`, `mv`, and `find -delete` of the credential places and shell startup files in your home folder, such as `rm -rf ~/.aws`, `rm -rf ~/Library/Keychains`, and `rm -f ~/.zshrc`, of a place inside a system folder outside the temporary folders, such as `rm -rf /usr/local` and `rm -f /etc/hosts`, and of another account's home folder, such as `rm -rf /Users/<name>`. It refuses `rm -rf .git` and `mv .git`, while `rm -f .git/index.lock` passes.
- The delete check reads deletes written to hide their target: brace expansion such as `{rm,-rf,~}`, `$IFS` such as `rm${IFS}-rf${IFS}~`, a path that climbs to the current folder or above it such as `rm -rf docs/../..`, and `$(pwd)`, `` `pwd` ``, and `$PWD` as the current folder. Every check reads `$'...'` strings, so `eval $'rm -rf ~'` is refused, and the words `echo` or `printf` pipes into `xargs`, so `echo ~ | xargs rm -rf` is refused.

## [0.7.1] - 2026-11-29

- The delete check reads a variable that the same command sets earlier, or in front of the delete, as its value, so `x=~; rm -rf $x` and `d=/; rm -rf "$d"` are refused like `rm -rf ~` and `rm -rf /`, and `x=build; rm -rf $x` still passes. It judges the words as written too, so `HOME=/tmp/x rm -rf $HOME` is still refused.
- Every check reads the text that `echo` or `printf` pipes into a shell with no `-c` and no script file, and the text after `<<<` of such a shell, as commands, so `echo 'rm -rf ~' | bash`, `printf 'rm -rf /\n' | sh`, and `bash <<< 'rm -rf ~'` are refused, and `echo 'ls' | bash` passes.

## [0.7.0] - 2026-11-29

- A `default-branch` line in `~/.config/agent-guards/conventions` turns on the default branch checks, as `AGENT_GUARDS_DEFAULT_BRANCH=on` does, so one file holds the conventions for both Claude Code and Codex. `AGENT_GUARDS_DEFAULT_BRANCH=off` turns them off even with the line, and the git and secret write hooks exit at once when every check of theirs is off, with a conventions file or without
- A file `~/.config/agent-guards/conventions` turns on three checks with one line each, and nothing changes without it. `package-manager <name>` refuses the installing commands of the other package managers among npm, pnpm, yarn, and bun and names the command of the chosen one (`AGENT_GUARDS_PACKAGE_MANAGER=off`). `commit-prefixes <prefix> ...` refuses commit subjects that start with none of the prefixes (`AGENT_GUARDS_COMMIT_SUBJECT=off`). `no-ci` refuses writes to CI files and local git hook manager files, and `husky`, `lefthook`, and `pre-commit` setups (`AGENT_GUARDS_CI=off`). They hold in repositories whose GitHub remotes name only owners in `own-owners`, in repositories with no GitHub remote, and outside repositories
- With `AGENT_GUARDS_DEFAULT_BRANCH=on`, the secret write hook refuses file edits and Codex patches to files git does not ignore, and the git hook refuses `git add`, `git commit`, `git push`, `git merge`, and `git rebase`, in a repository whose checked-out branch is its default branch, also with `git -C`, after `cd`, in a linked worktree, and on a detached HEAD. Pushes that send only tags pass, and so do the repositories in `~/.config/agent-guards/default-branch-repos`. Without the variable, nothing changes
- The git check refuses a push that deletes the remote's default branch, such as `git push origin --delete main` or `git push origin :main`, from any branch, and `git branch -D` of a branch whose commits are on no other branch and no remote

## [0.6.0] - 2026-11-28

- Every Bash check reads a command in the body of `if`, `while`, `until`, and `for`, in an `else` or `elif` branch, after `!` and `coproc`, and inside a backtick, a `$(...)` in double quotes, and a `<(...)` or `>(...)` process substitution, so `if true; then rm -rf ~; fi`, `` echo `git reset --hard` ``, and `echo "$(cat ~/.ssh/id_ed25519)"` are refused like the plain commands. Text in single quotes stays text
- The process check refuses ending a terminal app, such as Terminal, iTerm2, ghostty, wezterm-gui, alacritty, kitty, gnome-terminal-server, konsole, or xterm, with `killall`, `pkill`, or `kill`, since it closes the agent's own window
- The process check no longer refuses `kill <PID> 2>&1` and other commands with a redirect, which it read as PID 1, and it passes a `kill -0` probe whose target comes from a variable, such as `kill -0 $PPID`
- The process check reads every `-s` and `-n` option of `kill`, so `kill -0 -s 9 1`, which sends SIGKILL to PID 1, is refused instead of passing as a probe, and a second signal word, as in `kill -0 -9 1`, is judged as ending processes

## [0.5.0] - 2026-11-27

- The delete hook refuses `kill` of PID 1, PID 0, or a negative PID such as `-1`, `kill` of a system process such as launchd, WindowServer, Finder, systemd, or sshd, `pkill` and `killall` of a system process or that pick processes only by user, and targets taken from a variable or a command substitution. It asks `ps` and `pgrep` which processes a command names. Turn it off with `AGENT_GUARDS_PROCESSES=off`

## [0.4.0] - 2026-11-27

- The delete hook also refuses writing over a place in `~/.config/agent-guards/protected-paths`: `cp`, `install`, `ln`, `rsync`, `scp`, or `mv` into it (also with `-t` or `--target-directory`), `tee`, `dd of=`, `sed -i`, `truncate`, and redirects into it, and `git rm` of it. Copying out of the place and the agent's Write and Edit tools stay allowed

## [0.3.0] - 2026-11-27

- The secret write hook refuses a write through a file that has a second name (hard link), since a harmless name can overwrite a key file under its other name. Turn it off with `AGENT_GUARDS_HARD_LINKS=off`
- The secret write hook refuses a key written into a shell startup file such as `.zshrc`, `.bashrc`, `.profile`, or the fish config, also in a dotfiles folder or under a chezmoi source name, by the file tools, a Codex patch, or a command such as `echo ... >> ~/.zshrc`. Turn it off with `AGENT_GUARDS_STARTUP_KEYS=off`
- The outbound hook refuses chain transactions sent to a target that is not on this machine: `cast send`, `cast publish`, the sending forms of `cast rpc` and `cast erc20-token`, `forge script --broadcast`, `forge create`, and `hardhat ignition deploy`. Turn it off with `AGENT_GUARDS_CHAIN=off`
- With a list of your GitHub owners in `~/.config/agent-guards/own-owners`, the outbound hook refuses issues, pull requests, comments, reviews, and edits sent with `gh` or `gh api` to repositories of other owners, a `git push` to them, GraphQL mutations, and repositories held in variables. Turn it off with `AGENT_GUARDS_OTHER_REPOS=off`
- The delete hook refuses `mount`, `umount`, `chroot`, `pfctl`, `mkfs`, and `osascript` running a shell script with administrator privileges. Turn it off with `AGENT_GUARDS_SYSTEM=off`
- The new checks run in the process of the hook they belong to, so no hook starts on a call that did not start before, and a hook exits at once only when every check it runs is off

## [0.2.1] - 2026-11-26

- The hooks skip the value of a wrapper option, so `sudo -u root rm -rf /`, `nice -n 10 op read`, and `env -C /tmp git push --force` are judged like the command alone, and they read the string of `env -S`, the command `xargs` runs, each command after `find -exec`, `-execdir`, `-ok`, and `-okdir`, and the text `watch` runs. The secret read hook refuses `find -exec` that hands a found secret file to a reader through `{}`

## [0.2.0] - 2026-11-25

- A secret write hook refuses writes to `.env` files, key files, and the places in `secret-paths` from a shell command (`>`, `>>`, `tee`, `cp`, `mv`, `sed -i`, `truncate`, `dd`), the Write, Edit, MultiEdit, and NotebookEdit tools, and a Codex patch. Turn it off with `AGENT_GUARDS_SECRET_WRITE=off`
- A 1Password hook lets through only the `op` commands that print no stored value and delete nothing, such as `op whoami`, `op item list`, and `op document create`, and refuses `op read`, `op item get`, `op run`, `op signin`, and the rest. Turn it off with `AGENT_GUARDS_ONEPASSWORD=off`
- The delete hook also refuses `chmod -R`, `chown -R`, and `chgrp -R` on the root, the home folder, the current folder, system folders, and the places in `protected-paths`

## [0.1.0] - 2026-11-24

- Four hooks for Claude Code and Codex that run before each shell command and file read: secret read, outbound, git, and delete
- The secret read hook refuses reads of `.env` files, private keys, credential files, shell histories, the private data of macOS apps, and Claude Code's conversation records, and refuses a read whose file comes from a variable or a command substitution
- The outbound hook refuses `gh` sends and `git commit` whose command, body file, or staged change holds a key-shaped value, naming the kind and the line without the value, and refuses a body it cannot read
- The git hook refuses force pushes, `git reset --hard`, `--no-verify`, `git clean -f`, and commands that throw away uncommitted changes, and the delete hook refuses deletes of the root, the home folder, the current folder, and system folders; both show the refused command with a leading `!`
- `~/.config/agent-guards/secret-paths` and `protected-paths` add your own places, each hook turns off with its own `AGENT_GUARDS_*` variable, and `AGENT_GUARDS_RECORD=on` writes one line per refusal

[Unreleased]: https://github.com/cardene777/agent-shuriken/compare/agent-guards--v0.18.0...HEAD
[0.18.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-guards--v0.18.0
[0.17.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-guards--v0.17.0
[0.16.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-guards--v0.16.0
[0.15.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-guards--v0.15.0
[0.14.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-guards--v0.14.0
[0.13.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-guards--v0.13.0
[0.12.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-guards--v0.12.0
[0.11.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-guards--v0.11.0
[0.10.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-guards--v0.10.0
[0.9.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-guards--v0.9.0
[0.8.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-guards--v0.8.0
[0.7.1]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-guards--v0.7.1
[0.7.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-guards--v0.7.0
[0.6.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-guards--v0.6.0
[0.5.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-guards--v0.5.0
[0.4.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-guards--v0.4.0
[0.3.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-guards--v0.3.0
[0.2.1]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-guards--v0.2.1
[0.2.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-guards--v0.2.0
[0.1.0]: https://github.com/cardene777/agent-shuriken/releases/tag/agent-guards--v0.1.0

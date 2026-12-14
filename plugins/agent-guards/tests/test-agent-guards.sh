#!/usr/bin/env bash
# Tests for the agent-guards hooks. Each hook reads one PreToolUse event as JSON on stdin and prints
# a deny decision, or nothing when it lets the command through. HOME points at a throwaway folder,
# so no real list file, record, or repository is read or written. Key-shaped values are built while
# the tests run, so this file holds none.
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
PLUGIN="$(cd "$HERE/.." && pwd)"
HOOKS="$PLUGIN/hooks"
REPO="$(git -C "$HERE" rev-parse --show-toplevel 2>/dev/null || true)"
T="$(cd "$(mktemp -d)" && pwd -P)"
trap 'rm -rf "$T"' EXIT

export HOME="$T/home"
WORK="$T/work"
mkdir -p "$HOME" "$WORK"
unset XDG_CONFIG_HOME XDG_DATA_HOME AGENT_GUARDS_SECRET_READ AGENT_GUARDS_SECRET_WRITE AGENT_GUARDS_ONEPASSWORD \
  AGENT_GUARDS_OUTBOUND AGENT_GUARDS_GIT AGENT_GUARDS_DELETE AGENT_GUARDS_RECORD AGENT_GUARDS_HARD_LINKS \
  AGENT_GUARDS_STARTUP_KEYS AGENT_GUARDS_SYSTEM AGENT_GUARDS_CHAIN AGENT_GUARDS_OTHER_REPOS AGENT_GUARDS_DEFAULT_BRANCH \
  AGENT_GUARDS_PACKAGE_MANAGER AGENT_GUARDS_COMMIT_SUBJECT AGENT_GUARDS_CI AGENT_GUARDS_NO_NEW_DEPS AGENT_GUARDS_SETTINGS \
  PLUGIN_ROOT GH_REPO
export GIT_CONFIG_GLOBAL=/dev/null GIT_CONFIG_NOSYSTEM=1
unset AGENT_GUARDS_PROCESSES

# The process check asks `ps` and `pgrep` which process a PID or a pattern names. These stand-ins answer
# from a fixed table (PID, name, command line), so no real process is looked at or signalled.
PROCS="$T/procs"
cat > "$PROCS" <<'TABLE'
1 launchd /sbin/launchd
88 WindowServer /System/Library/PrivateFrameworks/SkyLight.framework/Resources/WindowServer -daemon
400 Finder /System/Library/CoreServices/Finder.app/Contents/MacOS/Finder
512 sshd sshd: user@pts/0
4242 node node /work/app/node_modules/.bin/next dev
4343 python3 python3 -m http.server 8000
600 Terminal /System/Applications/Utilities/Terminal.app/Contents/MacOS/Terminal
601 iTerm2 /Applications/iTerm.app/Contents/MacOS/iTerm2
TABLE
FAKEBIN="$T/fakebin"
mkdir -p "$FAKEBIN"
cat > "$FAKEBIN/ps" <<FAKE
#!/usr/bin/env bash
pid=""
while [ \$# -gt 0 ]; do case "\$1" in -p) pid="\$2"; shift 2 ;; *) shift ;; esac; done
awk -v p=",\$pid," 'index(p, "," \$1 ",") { print \$1, \$2; n++ } END { exit n ? 0 : 1 }' "$PROCS"
FAKE
cat > "$FAKEBIN/pgrep" <<FAKE
#!/usr/bin/env bash
mode=name pat=""
while [ \$# -gt 0 ]; do
  case "\$1" in -f) mode=full; shift ;; -x) mode=exact; shift ;; --) shift; pat="\$1"; shift ;; -*) shift ;; *) pat="\$1"; shift ;; esac
done
awk -v m="\$mode" -v p="\$pat" '{ a = \$0; sub(/^[^ ]+ [^ ]+ /, "", a)
  if ((m == "full" && a ~ p) || (m == "exact" && \$2 == p) || (m == "name" && \$2 ~ p)) { print \$1; n++ } }
  END { exit n ? 0 : 1 }' "$PROCS"
FAKE
chmod +x "$FAKEBIN/ps" "$FAKEBIN/pgrep"
export PATH="$FAKEBIN:$PATH"

PASS=0
FAIL=0
why=""
ok() { PASS=$((PASS + 1)); printf 'ok    %s\n' "$1"; }
ng() { FAIL=$((FAIL + 1)); printf 'FAIL  %s\n' "$1"; [ -n "$why" ] && printf '        %s\n' "$why"; }
check() { why=""; if "$2"; then ok "$1"; else ng "$1"; fi; }

# Events in the shape Claude Code and Codex hand to a PreToolUse hook.
event_bash() { jq -nc --arg c "$1" --arg d "${2:-$WORK}" '{hook_event_name: "PreToolUse", tool_name: "Bash", tool_input: {command: $c}, cwd: $d}'; }
event_read() { jq -nc --arg p "$1" --arg d "$WORK" '{hook_event_name: "PreToolUse", tool_name: "Read", tool_input: {file_path: $p}, cwd: $d}'; }
# event_file <tool> <path>: a Claude Code file tool. NotebookEdit names its file in notebook_path.
event_file() {
  local key=file_path
  [ "$1" = NotebookEdit ] && key=notebook_path
  jq -nc --arg t "$1" --arg k "$key" --arg p "$2" --arg d "$WORK" \
    '{hook_event_name: "PreToolUse", tool_name: $t, tool_input: {($k): $p, content: "x"}, cwd: $d}'
}
# event_text <tool> <path> <text>: a Claude Code file tool that writes <text>: the content of Write, the
# new_string of Edit, and the new_string of the one edit of MultiEdit.
event_text() {
  jq -nc --arg t "$1" --arg p "$2" --arg s "$3" --arg d "$WORK" '{hook_event_name: "PreToolUse", tool_name: $t, cwd: $d,
    tool_input: (if $t == "Write" then {file_path: $p, content: $s}
      elif $t == "MultiEdit" then {file_path: $p, edits: [{old_string: "a", new_string: $s}]}
      else {file_path: $p, old_string: "a", new_string: $s} end)}'
}
# event_patch <patch>: a Codex apply_patch call, with the patch in tool_input.patch.
event_patch() { jq -nc --arg p "$1" --arg d "$WORK" '{hook_event_name: "PreToolUse", tool_name: "apply_patch", tool_input: {patch: $p}, cwd: $d}'; }
patch_of() { printf '*** Begin Patch\n%s\n*** End Patch\n' "$1"; }

# run_hook <hook> <event> prints what the hook printed. A missing hook prints nothing.
run_hook() {
  [ -f "$HOOKS/$1.sh" ] || return 0
  (cd "$(printf '%s' "$2" | jq -r '.cwd')" && printf '%s' "$2" | bash "$HOOKS/$1.sh" 2>/dev/null)
}
decision() { run_hook "$1" "$2" | jq -r '.hookSpecificOutput.permissionDecision // empty' 2>/dev/null; }
reason() { run_hook "$1" "$2" | jq -r '.hookSpecificOutput.permissionDecisionReason // empty' 2>/dev/null; }

# refuses <hook> <event> <label>: the hook denies the event.
refuses() {
  [ -f "$HOOKS/$1.sh" ] || { why="hooks/$1.sh does not exist"; return 1; }
  [ "$(decision "$1" "$2")" = deny ] || { why="$1 let through: $3"; return 1; }
}
# passes <hook> <event> <label>: the hook exists and prints nothing, so it neither denies nor approves.
passes() {
  [ -f "$HOOKS/$1.sh" ] || { why="hooks/$1.sh does not exist"; return 1; }
  local out
  out="$(run_hook "$1" "$2")"
  [ -z "$out" ] || { why="$1 printed a decision for: $3 ($out)"; return 1; }
}
# asks <hook> <event> <label>: the hook leaves the call for Claude Code to ask about.
asks() {
  [ -f "$HOOKS/$1.sh" ] || { why="hooks/$1.sh does not exist"; return 1; }
  local got
  got="$(decision "$1" "$2")"
  [ "$got" = ask ] || { why="$1 answered '${got:-nothing}', not ask, for: $3"; return 1; }
}

# A GitHub token shape and an AWS key id shape, assembled here so the file never holds one.
KEY_GH="gh""p_aB3dE5gH7jK9mN1pQ3sT5vW7yZ9bC1dE3fG5"
KEY_AWS="AK""IAQ3EXAMPLE7XYZ7W2"

secret_shell_refused() {
  local c
  for c in 'cat .env' 'head -5 .env.local' 'grep TOKEN .env.production' 'cat ~/.ssh/id_ed25519' \
    'less certs/server.pem' 'cat secrets/api.txt' 'python3 -c "print(open(\".env\").read())"'; do
    refuses secret-read "$(event_bash "$c")" "$c" || return 1
  done
}

secret_read_tool_refused() {
  local p
  for p in "$WORK/.env" "$WORK/.env.production" "$HOME/.ssh/id_ed25519" "$WORK/certs/server.pem"; do
    refuses secret-read "$(event_read "$p")" "Read $p" || return 1
  done
}

secret_ordinary_allowed() {
  local c p
  for c in 'cat .env.example' 'cat src/main.py' 'grep -n TODO README.md'; do
    passes secret-read "$(event_bash "$c")" "$c" || return 1
  done
  for p in "$WORK/.env.example" "$WORK/README.md"; do
    passes secret-read "$(event_read "$p")" "Read $p" || return 1
  done
}

secret_app_data_refused() {
  local c p
  for c in 'cat ~/Library/Keychains/login.keychain-db' 'cat ~/Library/Messages/chat.db' \
    'cat ~/Library/Mail/V10/inbox.emlx' 'cat "$HOME/Library/Application Support/Google/Chrome/Default/Cookies"' \
    'cat ~/.claude/history.jsonl' 'tail ~/.claude/projects/demo/session.jsonl'; do
    refuses secret-read "$(event_bash "$c")" "$c" || return 1
  done
  for p in "$HOME/.claude/history.jsonl" "$HOME/Library/Messages/chat.db"; do
    refuses secret-read "$(event_read "$p")" "Read $p" || return 1
  done
}

secret_personal_folders_allowed() {
  local c
  for c in 'cat ~/Documents/notes.txt' 'head ~/Downloads/data.csv' 'ls ~/Pictures'; do
    passes secret-read "$(event_bash "$c")" "$c" || return 1
  done
  passes secret-read "$(event_read "$HOME/Downloads/data.csv")" "Read ~/Downloads/data.csv"
}

secret_paths_listed() {
  mkdir -p "$HOME/.config/agent-guards"
  printf '%s\n' '# places only this person keeps keys in' '~/vault/keys' '# ~/other' > "$HOME/.config/agent-guards/secret-paths"
  local result=0
  refuses secret-read "$(event_bash 'cat ~/vault/keys/a.txt')" 'cat ~/vault/keys/a.txt' || result=1
  [ "$result" -eq 0 ] && { refuses secret-read "$(event_read "$HOME/vault/keys/b.txt")" "Read ~/vault/keys/b.txt" || result=1; }
  [ "$result" -eq 0 ] && { passes secret-read "$(event_bash 'cat ~/vault/notes.txt')" 'cat ~/vault/notes.txt' || result=1; }
  [ "$result" -eq 0 ] && { passes secret-read "$(event_bash 'cat ~/other/a.txt')" 'cat ~/other/a.txt (a # line)' || result=1; }
  rm -f "$HOME/.config/agent-guards/secret-paths"
  return "$result"
}

secret_unknown_target_refused() {
  local c
  for c in 'cat "$SECRET_FILE"' 'cat $(find . -name "*.key")' 'head "$(ls | head -1)"'; do
    refuses secret-read "$(event_bash "$c")" "$c" || return 1
  done
  case "$(reason secret-read "$(event_bash 'cat "$SECRET_FILE"')")" in
    *"name the file"*) ;;
    *) why="the refusal does not say to name the file directly"; return 1 ;;
  esac
}

secret_read_after_op_refused() {
  local c
  for c in 'op document create .env --title backup; cat .env' 'op document create .env --title backup | cat .env' \
    'op document create .env --title backup && head .env'; do
    refuses secret-read "$(event_bash "$c")" "$c" || return 1
  done
}

secret_write_shell_refused() {
  local c
  for c in 'echo FOO=1 > .env' 'printf x >> .env.local' 'printf x | tee .env.production' 'tee -a .env < input.txt' \
    'echo k > ~/.ssh/id_ed25519' 'cat a.pem > certs/server.pem' 'echo x > secrets/api.txt' 'echo x 2>&1 >.env' \
    'cp .env.example .env' 'mv draft.txt .env.local' 'sed -i.bak s/a/b/ .env' 'truncate -s 0 .env'; do
    refuses secret-write "$(event_bash "$c")" "$c" || return 1
  done
}

secret_write_tools_refused() {
  local pair tool path
  for pair in "Write $WORK/.env" "Edit $WORK/.env.local" "MultiEdit $WORK/certs/server.key" \
    "NotebookEdit $WORK/secrets/notes.ipynb" "Write $HOME/.ssh/id_ed25519"; do
    tool="${pair%% *}"
    path="${pair#* }"
    refuses secret-write "$(event_file "$tool" "$path")" "$tool $path" || return 1
  done
}

secret_write_patch_refused() {
  local p
  for p in "$(patch_of $'*** Add File: .env\n+FOO=1')" "$(patch_of $'*** Update File: config/server.key\n@@\n-a\n+b')" \
    "$(patch_of $'*** Update File: notes.txt\n*** Move to: .env.local\n@@\n-a\n+b')" \
    "$(patch_of $'*** Update File: src/a.py\n@@\n-a\n+b\n*** Add File: secrets/token.txt\n+x')"; do
    refuses secret-write "$(event_patch "$p")" "patch: $(printf '%s' "$p" | sed -n 2p)" || return 1
  done
}

secret_write_ordinary_allowed() {
  local c p
  for c in 'echo FOO=1 > .env.example' 'printf y > notes.txt' 'echo z | tee build.log' 'ls -la > listing.txt' 'cat .env.example'; do
    passes secret-write "$(event_bash "$c")" "$c" || return 1
  done
  for p in "$WORK/.env.example" "$WORK/src/main.py"; do
    passes secret-write "$(event_file Write "$p")" "Write $p" || return 1
    passes secret-write "$(event_file Edit "$p")" "Edit $p" || return 1
  done
  passes secret-write "$(event_patch "$(patch_of $'*** Update File: src/a.py\n@@\n-a\n+b')")" 'patch of src/a.py'
}

secret_paths_write_listed() {
  mkdir -p "$HOME/.config/agent-guards"
  printf '%s\n' '~/vault/keys' > "$HOME/.config/agent-guards/secret-paths"
  local result=0
  refuses secret-write "$(event_bash 'echo x > ~/vault/keys/a.txt')" 'echo x > ~/vault/keys/a.txt' || result=1
  [ "$result" -eq 0 ] && { refuses secret-write "$(event_file Write "$HOME/vault/keys/b.txt")" "Write ~/vault/keys/b.txt" || result=1; }
  [ "$result" -eq 0 ] && { passes secret-write "$(event_bash 'echo x > ~/vault/notes.txt')" 'echo x > ~/vault/notes.txt' || result=1; }
  rm -f "$HOME/.config/agent-guards/secret-paths"
  return "$result"
}

onepassword_value_refused() {
  local c
  for c in 'op read op://Private/demo/password' 'op item get demo --format json' 'op item get demo --otp' \
    'op document get abc123' 'op run -- env' 'op inject -i app.tpl' 'op signin' 'op item create --category login' \
    'op item delete demo' 'op whoami && op read op://Private/demo/password' 'op vault list; op item get demo' \
    'op item list | op item get -' 'bash -c "op read op://Private/demo/password"' \
    'echo "$(op read op://Private/demo/password)"' 'export TOKEN=$(op read op://Private/demo/password)'; do
    refuses onepassword "$(event_bash "$c")" "$c" || return 1
  done
}

onepassword_safe_allowed() {
  local c
  for c in 'op whoami' 'op account list' 'op vault list' 'op item list --vault Private' 'op document list' \
    'op document create .env --title backup' 'op document edit abc123 .env' 'op --version' 'op help' 'ls -la'; do
    passes onepassword "$(event_bash "$c")" "$c" || return 1
  done
}

printf 'first line\ntoken: %s\n' "$KEY_GH" > "$WORK/body.md"
printf 'nothing secret here\n' > "$WORK/clean.md"

outbound_body_key_refused() {
  local c r
  for c in 'gh issue create --title t --body-file body.md' 'gh pr create --title t --body-file body.md' \
    'gh api repos/o/r/issues -X POST -F body=@body.md' "gh issue comment 1 --body \"key $KEY_AWS\""; do
    refuses outbound "$(event_bash "$c")" "$c" || return 1
  done
  r="$(reason outbound "$(event_bash 'gh issue create --title t --body-file body.md')")"
  case "$r" in *"$KEY_GH"*) why="the refusal shows the value"; return 1 ;; esac
  case "$r" in *"line 2"*) ;; *) why="the refusal does not name line 2: $r"; return 1 ;; esac
}

REPO_DIR="$WORK/repo"
git init -q "$REPO_DIR"
git -C "$REPO_DIR" config user.email test
git -C "$REPO_DIR" config user.name test
printf 'ok\n' > "$REPO_DIR/a.txt"
git -C "$REPO_DIR" add a.txt
git -C "$REPO_DIR" commit -qm first

outbound_commit_key_refused() {
  printf 'aws = "%s"\n' "$KEY_AWS" > "$REPO_DIR/config.txt"
  git -C "$REPO_DIR" add config.txt
  local result=0 r
  refuses outbound "$(event_bash 'git commit -m "add config"' "$REPO_DIR")" 'git commit with a staged key' || result=1
  r="$(reason outbound "$(event_bash 'git commit -m "add config"' "$REPO_DIR")")"
  case "$r" in *"$KEY_AWS"*) why="the refusal shows the value"; result=1 ;; esac
  git -C "$REPO_DIR" rm -qf --cached config.txt
  rm -f "$REPO_DIR/config.txt"
  return "$result"
}

outbound_unreadable_body_refused() {
  local c
  for c in 'gh issue create --title t --body "$(cat body.md)"' 'gh issue create --title t --body -' \
    'gh issue create --title t --body-file "$BODY"'; do
    refuses outbound "$(event_bash "$c")" "$c" || return 1
  done
  case "$(reason outbound "$(event_bash 'gh issue create --title t --body "$(cat body.md)"')")" in
    *"--body-file"*) ;;
    *) why="the refusal does not show the --body-file form"; return 1 ;;
  esac
}

outbound_clean_allowed() {
  local c
  for c in 'gh issue create --title t --body-file clean.md' 'gh issue comment 1 --body "looks good"' 'ls -la'; do
    passes outbound "$(event_bash "$c")" "$c" || return 1
  done
  printf 'more\n' >> "$REPO_DIR/a.txt"
  git -C "$REPO_DIR" add a.txt
  passes outbound "$(event_bash 'git commit -m "more"' "$REPO_DIR")" 'git commit without a key'
  local result=$?
  git -C "$REPO_DIR" reset -q
  git -C "$REPO_DIR" checkout -q -- a.txt
  return "$result"
}

git_dangerous_refused() {
  local c r
  for c in 'git push --force' 'git push -f origin main' 'git reset --hard HEAD~1' 'git commit --no-verify -m wip' \
    'git clean -fd' 'git checkout -- .'; do
    refuses git "$(event_bash "$c" "$REPO_DIR")" "$c" || return 1
    r="$(reason git "$(event_bash "$c" "$REPO_DIR")")"
    case "$r" in *"! $c"*) ;; *) why="the refusal of '$c' does not show '! $c'"; return 1 ;; esac
  done
  # A force delete that is only asked about does not turn a refusal in the same line into a question,
  # whether the refusal comes from the git check itself or from a later check of the same hook.
  c='git branch -D losing-branch && git push --force'
  refuses git "$(event_bash "$c" "$BDW/repo")" "$c" || return 1
  c='git branch -D losing-branch && git commit -m wip'
  AGENT_GUARDS_DEFAULT_BRANCH=on refuses git "$(event_bash "$c" "$BDW/repo")" "$c on main" || return 1
}

git_ordinary_allowed() {
  local c
  for c in 'git push' 'git push origin feat/x' 'git checkout main' 'git clean -n' 'git restore --staged a.txt' 'git status'; do
    passes git "$(event_bash "$c" "$REPO_DIR")" "$c" || return 1
  done
}

delete_broad_refused() {
  local c r
  for c in 'rm -rf /' 'rm -rf ~' 'rm -rf "$HOME"' 'rm -rf .' 'find / -delete'; do
    refuses delete "$(event_bash "$c")" "$c" || return 1
    r="$(reason delete "$(event_bash "$c")")"
    case "$r" in *"! $c"*) ;; *) why="the refusal of '$c' does not show '! $c'"; return 1 ;; esac
  done
}

delete_named_allowed() {
  local c
  for c in 'rm -rf ./build' 'rm -rf node_modules' 'rm notes.txt'; do
    passes delete "$(event_bash "$c")" "$c" || return 1
  done
}

delete_chmod_refused() {
  local c r
  mkdir -p "$HOME/.config/agent-guards"
  printf '%s\n' '~/work/keep' > "$HOME/.config/agent-guards/protected-paths"
  for c in 'chmod -R 000 /' 'chmod -R 000 ~' 'chmod -R 000 "$HOME"' 'chmod -R u-rwx ~' 'chmod --recursive 700 /' \
    'chmod -R 000 ~/work/keep' 'chown -R nobody ~'; do
    refuses delete "$(event_bash "$c")" "$c" || { rm -f "$HOME/.config/agent-guards/protected-paths"; return 1; }
    r="$(reason delete "$(event_bash "$c")")"
    case "$r" in *"! $c"*) ;; *) why="the refusal of '$c' does not show '! $c'"; rm -f "$HOME/.config/agent-guards/protected-paths"; return 1 ;; esac
  done
  rm -f "$HOME/.config/agent-guards/protected-paths"
}

delete_chmod_named_allowed() {
  local c
  for c in 'chmod -R 755 ./build' 'chmod -R u+w node_modules' 'chmod +x run.sh'; do
    passes delete "$(event_bash "$c")" "$c" || return 1
  done
}

# Wrapper options that take a value. The value is skipped, so the command behind it is judged.
WRAPPED=('nice -n 10' 'sudo -u root' 'sudo -g staff' 'doas -u root' 'exec -a x' 'time -o run.txt' 'env -u FOO' \
  'env -C /tmp' 'timeout -s KILL 5' 'timeout -k 1 5' 'nohup nice -n 5')

onepassword_wrapped_refused() {
  local p
  for p in "${WRAPPED[@]}"; do
    refuses onepassword "$(event_bash "$p op read op://Private/demo/password")" "$p op read" || return 1
  done
}

git_delete_wrapped_refused() {
  local c
  for c in 'sudo -u root rm -rf /' 'nice -n 10 rm -rf /' 'env -C /tmp rm -rf ~' 'timeout -s KILL 5 rm -rf ~'; do
    refuses delete "$(event_bash "$c")" "$c" || return 1
  done
  for c in 'nice -n 10 git push --force origin main' 'sudo -u root git push --force' \
    'env -C /tmp git push --force origin main' 'exec -a x git reset --hard HEAD~1'; do
    refuses git "$(event_bash "$c" "$REPO_DIR")" "$c" || return 1
  done
}

secret_wrapped_refused() {
  local c
  for c in 'nice -n 10 cat .env' 'sudo -u root cat .env' 'env -u FOO head .env.local' 'time -o run.txt cat certs/server.pem'; do
    refuses secret-read "$(event_bash "$c")" "$c" || return 1
  done
  for c in 'sudo -u root tee .env < input.txt' 'nice -n 10 cp .env.example .env' 'env -u FOO sed -i.bak s/a/b/ .env'; do
    refuses secret-write "$(event_bash "$c")" "$c" || return 1
  done
}

xargs_command_judged() {
  local c
  for c in 'echo op://Private/demo/password | xargs op read' 'xargs -n 1 op read < refs.txt' \
    'xargs -I {} op read {} < refs.txt' 'xargs -0 -P 2 op item get < ids.txt'; do
    refuses onepassword "$(event_bash "$c")" "$c" || return 1
  done
  for c in 'echo main | xargs git push --force origin' 'xargs -n 1 git reset --hard < refs.txt'; do
    refuses git "$(event_bash "$c" "$REPO_DIR")" "$c" || return 1
  done
  for c in 'echo x | xargs rm -rf ~' 'echo x | xargs -n 1 rm -rf /'; do
    refuses delete "$(event_bash "$c")" "$c" || return 1
  done
}

find_exec_judged() {
  local c
  for c in 'find . -name x -exec op read {} \;' 'find . -name x -execdir op read {} +' \
    'find . -ok op item get {} \;' 'find . -okdir op document get {} \;'; do
    refuses onepassword "$(event_bash "$c")" "$c" || return 1
  done
  for c in 'find . -name .env -exec cat {} \;' 'find certs -name "*.pem" -exec head {} +' \
    'find . -name .env.local -execdir cat {} \;'; do
    refuses secret-read "$(event_bash "$c")" "$c" || return 1
  done
  refuses git "$(event_bash 'find . -maxdepth 0 -exec git push --force \;' "$REPO_DIR")" 'find -exec git push --force'
}

watch_command_judged() {
  local c
  for c in 'watch op read op://Private/demo/password' 'watch -n 1 op read op://Private/demo/password' \
    'watch -n 1 -d op item get demo' 'watch --interval 2 "op read op://Private/demo/password"'; do
    refuses onepassword "$(event_bash "$c")" "$c" || return 1
  done
  refuses delete "$(event_bash 'watch -n 5 rm -rf ~')" 'watch -n 5 rm -rf ~'
}

env_split_string_judged() {
  local c
  for c in "env -S 'op read op://Private/demo/password'" "env --split-string='op read op://Private/demo/password'" \
    "env -S'op item get demo'" "env -u FOO -S 'op read op://Private/demo/password'"; do
    refuses onepassword "$(event_bash "$c")" "$c" || return 1
  done
  for c in "env -S 'rm -rf /'" "env --split-string 'rm -rf ~'"; do
    refuses delete "$(event_bash "$c")" "$c" || return 1
  done
}

wrapped_ordinary_allowed() {
  local c h
  for c in 'nice -n 10 ls' 'sudo -u root ls /tmp' 'sudo -E ls' "env -S 'ls -l'" 'echo a | xargs -n 1 echo' \
    "find . -name '*.md' -exec wc -l {} +" 'watch -n 1 ls' "grep -n 'op read' notes.md" 'nice -n 10 op item list' \
    'timeout 5 op whoami' 'echo build | xargs rm -rf' 'find . -name node_modules -prune -exec rm -rf {} +'; do
    for h in secret-read secret-write onepassword outbound git delete; do
      passes "$h" "$(event_bash "$c")" "$c" || return 1
    done
  done
}

protected_paths_listed() {
  mkdir -p "$HOME/.config/agent-guards"
  printf '%s\n' '~/work/keep' > "$HOME/.config/agent-guards/protected-paths"
  local result=0
  refuses delete "$(event_bash 'rm -rf ~/work/keep')" 'rm -rf ~/work/keep' || result=1
  [ "$result" -eq 0 ] && { refuses delete "$(event_bash 'rm ~/work/keep/a.txt')" 'rm ~/work/keep/a.txt' || result=1; }
  [ "$result" -eq 0 ] && { passes delete "$(event_bash 'rm -rf ~/work/other')" 'rm -rf ~/work/other' || result=1; }
  rm -f "$HOME/.config/agent-guards/protected-paths"
  return "$result"
}

# protected_list makes ~/work/keep the one protected place; protected_done takes the list away.
protected_list() {
  mkdir -p "$HOME/.config/agent-guards" "$HOME/work/keep"
  printf '%s\n' '~/work/keep' > "$HOME/.config/agent-guards/protected-paths"
}
protected_done() { rm -f "$HOME/.config/agent-guards/protected-paths"; }

# each_refused <hook> <cwd> <command>...: the hook refuses every command run in <cwd>.
each_refused() {
  local hook="$1" dir="$2" c
  shift 2
  for c in "$@"; do refuses "$hook" "$(event_bash "$c" "$dir")" "$c" || return 1; done
}
# each_passes <hook> <cwd> <command>...: the hook prints nothing for every command run in <cwd>.
each_passes() {
  local hook="$1" dir="$2" c
  shift 2
  for c in "$@"; do passes "$hook" "$(event_bash "$c" "$dir")" "$c" || return 1; done
}

delete_copy_into_protected() {
  protected_list
  local result=0
  each_refused delete "$WORK" 'cp build/claude ~/work/keep/claude' 'cp -f a.txt b.txt ~/work/keep' \
    'install -m 755 build/claude ~/work/keep/claude' 'ln -sf /tmp/other ~/work/keep/claude' \
    'rsync -a dist/ ~/work/keep/' 'scp host:claude ~/work/keep/claude' \
    "cp -t $HOME/work/keep a.txt" "cp --target-directory=$HOME/work/keep a.txt" || result=1
  protected_done
  return "$result"
}

delete_write_into_protected() {
  protected_list
  local result=0
  each_refused delete "$WORK" 'tee ~/work/keep/a.txt < note.txt' 'echo x | tee -a ~/work/keep/a.txt' \
    "dd if=build/claude of=$HOME/work/keep/claude" 'echo x > ~/work/keep/a.txt' 'echo x >> ~/work/keep/a.txt' \
    'echo x >| ~/work/keep/a.txt' 'make &> ~/work/keep/build.log' 'ls 2> ~/work/keep/err.log' \
    'echo x >~/work/keep/a.txt' || result=1
  protected_done
  return "$result"
}

delete_mv_into_protected() {
  protected_list
  local result=0
  each_refused delete "$WORK" 'mv build/claude ~/work/keep/claude' 'mv -f a.txt ~/work/keep' || result=1
  protected_done
  return "$result"
}

delete_git_rm_protected() {
  protected_list
  local result=0
  each_refused delete "$WORK" 'git rm ~/work/keep/a.txt' 'git rm -r ~/work/keep' 'git rm --cached ~/work/keep/a.txt' \
    "git -C $HOME/work rm -r keep" || result=1
  [ "$result" -eq 0 ] && { each_refused delete "$HOME/work" 'git rm -r keep' 'git rm -rf -- keep/a.txt' || result=1; }
  protected_done
  return "$result"
}

delete_reads_protected() {
  protected_list
  local result=0
  each_passes delete "$WORK" 'cp ~/work/keep/a.txt /tmp/a.txt' 'rsync -a ~/work/keep/ ~/backup/' \
    'cat ~/work/keep/a.txt > /tmp/a.txt' 'cp ~/work/keep/a.txt ~/work/keep-copy.txt' 'git rm ~/work/other.txt' \
    'echo x > ~/work/keeper.txt' 'grep x ~/work/keep/a.txt 2> /dev/null' || result=1
  protected_done
  return "$result"
}

delete_leaves_file_tools() {
  protected_list
  local result=0 t
  for t in Write Edit; do
    passes delete "$(event_file "$t" "$HOME/work/keep/a.txt")" "$t of ~/work/keep/a.txt" || { result=1; break; }
  done
  protected_done
  return "$result"
}

docs_protected_overwrite() {
  local f
  for f in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md; do
    grep -qF 'git rm' "$PLUGIN/$f" || { why="$f does not say that git rm of a protected place is refused"; return 1; }
  done
}

turn_off_one_hook() {
  local hooks=(secret-read secret-write onepassword outbound git delete)
  local vars=(AGENT_GUARDS_SECRET_READ AGENT_GUARDS_SECRET_WRITE AGENT_GUARDS_ONEPASSWORD AGENT_GUARDS_OUTBOUND \
    AGENT_GUARDS_GIT AGENT_GUARDS_DELETE)
  local events=("$(event_bash 'cat .env')" "$(event_bash 'echo FOO=1 > .env')" \
    "$(event_bash 'op read op://Private/demo/password')" "$(event_bash 'gh issue create --title t --body-file body.md')" \
    "$(event_bash 'git push --force' "$REPO_DIR")" "$(event_bash 'rm -rf ~')")
  local i j
  for i in 0 1 2 3 4 5; do
    export "${vars[$i]}=off"
    passes "${hooks[$i]}" "${events[$i]}" "${hooks[$i]} with ${vars[$i]}=off" || { unset "${vars[$i]}"; return 1; }
    for j in 0 1 2 3 4 5; do
      [ "$i" -eq "$j" ] && continue
      refuses "${hooks[$j]}" "${events[$j]}" "${hooks[$j]} with ${vars[$i]}=off" || { unset "${vars[$i]}"; return 1; }
    done
    unset "${vars[$i]}"
  done
}

records_off_by_default() {
  local log="$HOME/.local/share/agent-guards/refusals.log"
  rm -rf "$HOME/.local/share/agent-guards"
  refuses git "$(event_bash 'git push --force' "$REPO_DIR")" 'git push --force' || return 1
  [ ! -e "$log" ] || { why="a record was written with the record variable unset"; return 1; }
  export AGENT_GUARDS_RECORD=on
  refuses git "$(event_bash 'git push --force' "$REPO_DIR")" 'git push --force' || { unset AGENT_GUARDS_RECORD; return 1; }
  refuses delete "$(event_bash 'rm -rf ~')" 'rm -rf ~' || { unset AGENT_GUARDS_RECORD; return 1; }
  unset AGENT_GUARDS_RECORD
  [ -f "$log" ] || { why="no record was written with AGENT_GUARDS_RECORD=on"; return 1; }
  [ "$(wc -l < "$log" | tr -d ' ')" = 2 ] || { why="expected 2 record lines, found $(wc -l < "$log" | tr -d ' ')"; return 1; }
}

manifests_declare_hooks() {
  local claude="$PLUGIN/.claude-plugin/plugin.json" codex="$PLUGIN/.codex-plugin/plugin.json" file h
  [ -f "$claude" ] && [ -f "$codex" ] || { why="a plugin.json is missing"; return 1; }
  [ "$(jq -c '.hooks' "$claude")" = "$(jq -c '.hooks' "$codex")" ] || { why="the two manifests declare different hooks"; return 1; }
  file="$(jq -r '.hooks // empty' "$claude")"
  [ -n "$file" ] && [ -f "$PLUGIN/${file#./}" ] || { why="the manifests name no hooks file that exists"; return 1; }
  runs_for() {
    jq -e --arg t "$1" --arg h "$2" \
      '[.hooks.PreToolUse[] | select(.matcher as $m | $t | test("^(" + $m + ")$")) | .hooks[].command] | any(contains("hooks/" + $h + ".sh"))' \
      "$PLUGIN/${file#./}" > /dev/null
  }
  for h in secret-read secret-write onepassword outbound git delete; do
    runs_for Bash "$h" || { why="hooks file does not run $h.sh for Bash"; return 1; }
  done
  runs_for Read secret-read || { why="hooks file does not run secret-read.sh for Read"; return 1; }
  for t in Write Edit MultiEdit NotebookEdit apply_patch; do
    runs_for "$t" secret-write || { why="hooks file does not run secret-write.sh for $t"; return 1; }
  done
}

hook_count() { jq '[.hooks.PreToolUse[].hooks[]] | length' "$HOOKS/hooks.json"; }
# Codex lists in /hooks the hooks of the events it supports and skips ConfigChange.
codex_listed_count() { jq '[.hooks | to_entries[] | select(.key != "ConfigChange") | .value[].hooks[]] | length' "$HOOKS/hooks.json"; }
number_word() {
  local words=(zero one two three four five six seven eight nine ten eleven twelve)
  printf '%s' "${words[$1]:-$1}"
}

docs_name_variables() {
  local v f n
  for v in AGENT_GUARDS_SECRET_READ AGENT_GUARDS_SECRET_WRITE AGENT_GUARDS_ONEPASSWORD AGENT_GUARDS_OUTBOUND \
    AGENT_GUARDS_GIT AGENT_GUARDS_DELETE; do
    for f in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md; do
      grep -qF "$v" "$PLUGIN/$f" || { why="$f does not name $v"; return 1; }
    done
  done
  n="$(codex_listed_count)"
  grep -qF "trust the $(number_word "$n") agent-guards hooks" "$PLUGIN/README.md" \
    || { why="README.md does not say to trust the $(number_word "$n") agent-guards hooks"; return 1; }
  # The Japanese page counts with a digit; the phrase is matched by its number and the escaped word for hooks.
  python3 -I -c 'import sys; sys.exit(0 if ("agent-guards\u306e" + sys.argv[2] + "\u3064\u306e\u30d5\u30c3\u30af") in open(sys.argv[1], encoding="utf-8").read() else 1)' \
    "$PLUGIN/README.ja.md" "$n" || { why="README.ja.md does not count $n hooks"; return 1; }
}

# The entries of the 0.2.0 refusals, under Unreleased before the release and in a release section after
# it, so a newer entry under Unreleased does not hide them.
changelog_names_refusals() {
  local entries
  entries="$(awk '/^## \[/{f=1; next} /^\[[^]]+\]: /{f=0} f && /^- /' "$PLUGIN/CHANGELOG.md")"
  local w
  for w in AGENT_GUARDS_SECRET_WRITE AGENT_GUARDS_ONEPASSWORD 'chmod -R'; do
    case "$entries" in *"$w"*) ;; *) why="no section of the changelog names $w"; return 1 ;; esac
  done
}

# After a release, the entries sit in the newest release section below an empty Unreleased.
changelog_check_reads_release() {
  local dir="$T/released"
  mkdir -p "$dir"
  printf '%s\n' '# Changelog' '' '## [Unreleased]' '' '## [0.2.0] - 2026-01-01' '' \
    '- Turn it off with `AGENT_GUARDS_SECRET_WRITE=off`' '- Turn it off with `AGENT_GUARDS_ONEPASSWORD=off`' \
    '- The delete hook also refuses `chmod -R`' '' '## [0.1.0] - 2025-12-01' '' '- Four hooks' >"$dir/CHANGELOG.md"
  PLUGIN="$dir" changelog_names_refusals || return 1
  # Before the release, the same entries sit under Unreleased.
  printf '%s\n' '# Changelog' '' '## [Unreleased]' '' '- Turn it off with `AGENT_GUARDS_SECRET_WRITE=off`' \
    '- Turn it off with `AGENT_GUARDS_ONEPASSWORD=off`' '- The delete hook also refuses `chmod -R`' '' \
    '## [0.1.0] - 2025-12-01' '' '- Four hooks' >"$dir/CHANGELOG.md"
  PLUGIN="$dir" changelog_names_refusals || { why="under Unreleased: $why"; return 1; }
}

# A newer entry under Unreleased does not hide the entries of an earlier release, and a changelog that
# names them nowhere still fails.
changelog_check_reads_below_unreleased() {
  local dir="$T/newer"
  mkdir -p "$dir"
  printf '%s\n' '# Changelog' '' '## [Unreleased]' '' '- A newer change' '' '## [0.2.0] - 2026-01-01' '' \
    '- Turn it off with `AGENT_GUARDS_SECRET_WRITE=off`' '- Turn it off with `AGENT_GUARDS_ONEPASSWORD=off`' \
    '- The delete hook also refuses `chmod -R`' '' '## [0.1.0] - 2025-12-01' '' '- Four hooks' >"$dir/CHANGELOG.md"
  PLUGIN="$dir" changelog_names_refusals || { why="below a newer Unreleased entry: $why"; return 1; }
  printf '%s\n' '# Changelog' '' '## [Unreleased]' '' '- A newer change' '' '## [0.2.0] - 2026-01-01' '' \
    '- Turn it off with `AGENT_GUARDS_SECRET_WRITE=off`' '' '## [0.1.0] - 2025-12-01' '' '- Four hooks' >"$dir/CHANGELOG.md"
  if PLUGIN="$dir" changelog_names_refusals; then
    why="it passed although no section names AGENT_GUARDS_ONEPASSWORD or chmod -R"
    return 1
  fi
  why=""
}

# The entries of 0.2.1 name the commands the hooks read behind wrappers and runners, under Unreleased
# before the release and in a release section after it, so a newer entry under Unreleased does not hide them.
changelog_names_runners() {
  local entries w
  entries="$(awk '/^## \[/{f=1; next} /^\[[^]]+\]: /{f=0} f && /^- /' "$PLUGIN/CHANGELOG.md")"
  for w in xargs 'find -exec' watch 'env -S'; do
    case "$entries" in *"$w"*) ;; *) why="no section of the changelog names $w"; return 1 ;; esac
  done
}

docs_name_runners() {
  local f w
  for f in docs/how-it-works.md docs/how-it-works.ja.md; do
    for w in 'sudo -u' 'nice -n' xargs 'find -exec' '-execdir' watch 'env -S'; do
      grep -qF -- "$w" "$PLUGIN/$f" || { why="$f does not name $w"; return 1; }
    done
  done
}

repository_rules_allow_hook_plugins() {
  [ -n "$REPO" ] || { why="not inside the repository"; return 1; }
  grep -qF 'holds hooks and no skills' "$REPO/AGENTS.md" || { why="AGENTS.md does not state the exception"; return 1; }
  grep -qF 'holds hooks and no skills' "$REPO/docs/creating-a-plugin.md" || { why="docs/creating-a-plugin.md does not state the exception"; return 1; }
  # The Japanese page says the same rule; the phrase is written as escapes to keep this file English.
  python3 -I -c 'import sys; sys.exit(0 if "\u6280\u3092\u6301\u305f\u305a\u30d5\u30c3\u30af\u3060\u3051\u3092\u6301\u3064" in open(sys.argv[1], encoding="utf-8").read() else 1)' \
    "$REPO/docs/creating-a-plugin.ja.md" || { why="docs/creating-a-plugin.ja.md does not state the exception"; return 1; }
}

# Hard links: linked/a.txt and linked/b.txt are two names of one file, and single.txt has one name.
mkdir -p "$WORK/linked"
printf 'x\n' > "$WORK/linked/a.txt"
ln "$WORK/linked/a.txt" "$WORK/linked/b.txt"
printf 'x\n' > "$WORK/single.txt"

hard_link_write_refused() {
  local t c r
  for t in Write Edit MultiEdit NotebookEdit; do
    refuses secret-write "$(event_file "$t" "$WORK/linked/b.txt")" "$t linked/b.txt" || return 1
  done
  refuses secret-write "$(event_patch "$(patch_of $'*** Update File: linked/b.txt\n@@\n-x\n+y')")" 'patch of linked/b.txt' || return 1
  for c in 'echo y > linked/b.txt' 'printf y | tee -a linked/a.txt' 'sudo -u root tee linked/b.txt < input.txt'; do
    refuses secret-write "$(event_bash "$c")" "$c" || return 1
  done
  r="$(reason secret-write "$(event_file Write "$WORK/linked/b.txt")")"
  case "$r" in *"second name"*) ;; *) why="the refusal does not say the file has a second name: $r"; return 1 ;; esac
  case "$r" in *"cp "*) ;; *) why="the refusal does not say to copy the file with cp: $r"; return 1 ;; esac
}

hard_link_one_name_passes() {
  local t c
  for t in Write Edit MultiEdit; do
    passes secret-write "$(event_file "$t" "$WORK/single.txt")" "$t single.txt" || return 1
    passes secret-write "$(event_file "$t" "$WORK/new-file.txt")" "$t new-file.txt" || return 1
  done
  passes secret-write "$(event_patch "$(patch_of $'*** Update File: single.txt\n@@\n-x\n+y')")" 'patch of single.txt' || return 1
  for c in 'echo y > single.txt' 'printf y | tee -a single.txt'; do
    passes secret-write "$(event_bash "$c")" "$c" || return 1
  done
}

# Startup files in the home folder, in a dotfiles folder, and under chezmoi source names.
mkdir -p "$WORK/dotfiles" "$WORK/chezmoi/dot_config/fish" "$HOME/.config/fish"

startup_key_refused() {
  local c r
  refuses secret-write "$(event_text Write "$HOME/.zshrc" 'export FOO_API_KEY="abc123def456"')" 'Write ~/.zshrc' || return 1
  refuses secret-write "$(event_text Edit "$HOME/.bashrc" 'export FOO_TOKEN=abc123def456')" 'Edit ~/.bashrc' || return 1
  refuses secret-write "$(event_text MultiEdit "$WORK/dotfiles/.zshenv" "export DEPLOY_SECRET='abc123def456'")" \
    'MultiEdit dotfiles/.zshenv' || return 1
  refuses secret-write "$(event_text Write "$WORK/chezmoi/dot_zshrc" '  export FOO_PASSWORD=hunter2hunter2')" \
    'Write chezmoi/dot_zshrc' || return 1
  refuses secret-write "$(event_text Write "$WORK/chezmoi/private_dot_zshrc.tmpl" 'export FOO_ACCESS_KEY="abc123def456"')" \
    'Write chezmoi/private_dot_zshrc.tmpl' || return 1
  refuses secret-write "$(event_text Edit "$HOME/.config/fish/config.fish" 'set -gx FOO_API_KEY abc123def456')" \
    'Edit the fish config' || return 1
  refuses secret-write "$(event_text Write "$WORK/chezmoi/dot_config/fish/config.fish" 'set -x FOO_TOKEN "abc123def456"')" \
    'Write the chezmoi fish config' || return 1
  refuses secret-write "$(event_text Edit "$HOME/.profile" "export GITHUB=$KEY_GH")" 'Edit ~/.profile with a key-shaped value' || return 1
  refuses secret-write "$(event_patch "$(patch_of $'*** Update File: dotfiles/.bash_profile\n@@\n-a\n+export FOO_PASSWORD="hunter2hunter2"')")" \
    'patch of dotfiles/.bash_profile' || return 1
  refuses secret-write "$(event_patch "$(patch_of $'*** Add File: chezmoi/dot_zprofile\n+export FOO_TOKEN=abc123def456')")" \
    'patch adding chezmoi/dot_zprofile' || return 1
  for c in "echo 'export FOO_API_KEY=\"abc123def456\"' >> ~/.zshrc" "printf 'export FOO_TOKEN=abc123def456\n' >> ~/.bashrc" \
    "echo 'export GITHUB=$KEY_GH' | tee -a ~/.zprofile" "echo 'export FOO_SECRET=abc123def456' >> dotfiles/.zshrc"; do
    refuses secret-write "$(event_bash "$c")" "$c" || return 1
  done
  r="$(reason secret-write "$(event_text Write "$HOME/.zshrc" 'export FOO_API_KEY="abc123def456"')")"
  case "$r" in *abc123def456*) why="the refusal shows the value"; return 1 ;; esac
  case "$r" in *.zshrc*) ;; *) why="the refusal does not name the file: $r"; return 1 ;; esac
  case "$r" in *FOO_API_KEY*) ;; *) why="the refusal does not name the variable: $r"; return 1 ;; esac
  r="$(reason secret-write "$(event_bash "echo 'export GITHUB=$KEY_GH' | tee -a ~/.zprofile")")"
  r="${r%%! *}"
  case "$r" in *"$KEY_GH"*) why="the refusal of a shell append shows the value"; return 1 ;; esac
}

startup_without_key_passes() {
  local text c
  for text in 'export FOO_API_KEY="$(security find-generic-password -s FOO_API_KEY -w)"' 'export FOO_TOKEN=$OTHER_TOKEN' \
    'export FOO_TOKEN="${OTHER_TOKEN}"' 'export FOO_API_KEY="REPLACE_ME"' 'export FOO_API_KEY=""' \
    '# export FOO_API_KEY="abc123def456"' 'export EDITOR=vim' 'export PATH="$HOME/bin:$PATH"' 'alias ll="ls -l"'; do
    passes secret-write "$(event_text Write "$HOME/.zshrc" "$text")" "Write ~/.zshrc: $text" || return 1
    passes secret-write "$(event_text Edit "$WORK/dotfiles/.bashrc" "$text")" "Edit dotfiles/.bashrc: $text" || return 1
  done
  passes secret-write "$(event_text Edit "$HOME/.config/fish/config.fish" 'set -gx FOO_API_KEY (security find-generic-password -s FOO_API_KEY -w)')" \
    'fish value read at startup' || return 1
  passes secret-write "$(event_text Write "$WORK/notes.md" 'export FOO_API_KEY="abc123def456"')" 'Write notes.md' || return 1
  for c in "echo 'export EDITOR=vim' >> ~/.zshrc" "echo 'alias ll=\"ls -l\"' >> ~/.bashrc" \
    "echo 'export FOO_API_KEY=\"\$(security find-generic-password -s FOO_API_KEY -w)\"' >> ~/.zshrc"; do
    passes secret-write "$(event_bash "$c")" "$c" || return 1
  done
}

system_commands_refused() {
  local c r
  for c in 'mount /dev/disk2s1 /mnt' 'umount /mnt' 'sudo mount -t tmpfs none /mnt' 'env FOO=1 umount /Volumes/x' \
    '/sbin/mount -a' 'chroot /srv/jail /bin/sh' 'sudo pfctl -d' 'mkfs.ext4 /dev/sdb1' 'sudo -u root mkfs.vfat /dev/sdc' \
    'bash -c "pfctl -f /etc/pf.conf"' "osascript -e 'do shell script \"touch /tmp/x\" with administrator privileges'"; do
    refuses delete "$(event_bash "$c")" "$c" || return 1
    r="$(reason delete "$(event_bash "$c")")"
    case "$r" in *"! $c"*) ;; *) why="the refusal of '$c' does not show '! $c'"; return 1 ;; esac
  done
}

system_args_pass() {
  local c
  for c in 'grep mount notes.txt' 'ls /mnt' 'diskutil list' "osascript -e 'display notification \"done\"'" 'man pfctl' \
    'mountpoint -q /mnt' 'echo umount'; do
    passes delete "$(event_bash "$c")" "$c" || return 1
  done
}

# refused_with_bang <hook> <command>: the hook denies the command and shows it again after a leading `!`.
refused_with_bang() {
  local r
  refuses "$1" "$(event_bash "$2")" "$2" || return 1
  r="$(reason "$1" "$(event_bash "$2")")"
  case "$r" in *"! $2"*) ;; *) why="the refusal of '$2' does not show '! $2'"; return 1 ;; esac
}

processes_pid_refused() {
  local c
  for c in 'kill 1' 'kill -9 1' 'kill 0' 'kill -9 -1' 'kill -s KILL -1' 'kill -- -4242' 'sudo kill -9 1' \
    'bash -c "kill -9 -1"' 'kill -HUP 4242 1'; do
    refused_with_bang delete "$c" || return 1
  done
}

processes_system_refused() {
  local c
  for c in 'kill 88' 'kill -9 400' 'kill 4242 512' 'pkill Finder' 'pkill -x WindowServer' 'pkill -f launchd' \
    'pkill -f .' 'killall Dock' 'killall -9 Finder' 'killall WindowServer' 'sudo killall systemd'; do
    refused_with_bang delete "$c" || return 1
  done
}

processes_unreadable_refused() {
  local c r
  for c in 'kill $PID' 'kill -9 "$pid"' 'kill $(pgrep -f node)' 'kill `cat app.pid`' 'pkill -f "$PATTERN"' \
    'killall $NAME' 'kill -9 ${PIDS}'; do
    refuses delete "$(event_bash "$c")" "$c" || return 1
    r="$(reason delete "$(event_bash "$c")")"
    case "$r" in *PID*) ;; *) why="the refusal of '$c' does not say to name the PID"; return 1 ;; esac
  done
}

processes_user_only_refused() {
  local c
  for c in 'pkill -u alice' 'pkill -U 501' 'killall -u alice' 'pkill -9 -u alice' 'sudo killall -u alice'; do
    refused_with_bang delete "$c" || return 1
  done
}

processes_ordinary_pass() {
  local c
  for c in 'kill 4242' 'kill -TERM 4343' 'kill -9 4242 4343' 'kill $!' 'kill -9 $!' 'kill %1' 'kill -0 4242' \
    'kill 99999' 'kill -l' 'pkill -f "next dev"' 'pkill node' 'pkill -u alice node' 'killall node' 'killall -9 python3' \
    'grep kill notes.txt' 'echo pkill done' 'man killall'; do
    passes delete "$(event_bash "$c")" "$c" || return 1
  done
}

processes_redirects_pass() {
  local c
  for c in 'kill 26450 2>&1' 'kill -KILL 26450 2>&1' 'kill 5 2>&1 &' 'kill 4242 &>/dev/null' 'kill 4242 2>/dev/null' \
    'pkill -f foo 2>&1' 'killall node 2>&1' 'kill -9 4343 >> kill.log 2>&1'; do
    passes delete "$(event_bash "$c")" "$c" || return 1
  done
}

processes_redirect_pid1_refused() {
  local c
  for c in 'kill 1 2>&1' 'kill -9 1 >/dev/null' 'kill 88 2>/dev/null'; do
    refused_with_bang delete "$c" || return 1
  done
}

processes_signal_override_refused() {
  local c
  for c in 'kill -0 -s 9 1' 'kill -s 0 -s 9 1' 'kill -0 --signal=9 1' 'kill -0 -9 1' 'kill -s 0 -n 9 88'; do
    refused_with_bang delete "$c" || return 1
  done
}

processes_probe_pass() {
  local c
  for c in 'kill -0 1' 'kill -0 $PPID' 'kill -s 0 88' 'kill -n 0 "$PID"' 'kill -0 4242 2>/dev/null'; do
    passes delete "$(event_bash "$c")" "$c" || return 1
  done
}

processes_terminal_refused() {
  local c
  for c in 'killall Terminal' 'killall iTerm2' 'killall -9 ghostty' 'sudo killall konsole' 'pkill -x Terminal' \
    'pkill -f iTerm' 'kill 600' 'kill -9 601'; do
    refused_with_bang delete "$c" || return 1
  done
}

docs_name_terminal_probe() {
  local f w
  for f in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md; do
    for w in '`Terminal`' '`iTerm2`' '`kill -0`'; do
      grep -qF -- "$w" "$PLUGIN/$f" || { why="$f does not name $w"; return 1; }
    done
  done
}

# hidden_forms <command>: the command in each place the parser has to look inside, one per line.
hidden_forms() {
  printf '%s\n' "if true; then $1; fi" "while true; do $1; done" "until false; do $1; done" "for f in a; do $1; done" \
    "if true; then echo a; else $1; fi" "if false; then echo a; elif true; then $1; fi" "! $1" "coproc $1" \
    "echo \`$1\`" "\`$1\`" "echo \"\$($1)\"" "x=\"\$($1)\"" "echo \"\`$1\`\"" "if true; then echo \"\$($1)\"; fi"
}

# refuses_each <hook> <command>...: the hook denies each command, one per argument or line.
refuses_each() {
  local hook="$1" c
  shift
  while IFS= read -r c; do
    [ -n "$c" ] || continue
    refuses "$hook" "$(event_bash "$c")" "$c" || return 1
  done < <(printf '%s\n' "$@")
}

parser_hidden_delete_refused() {
  refuses_each delete "$(hidden_forms 'rm -rf ~')" "cat <(rm -rf ~)" "echo \$(echo \$(rm -rf ~))"
}

parser_hidden_kill_refused() {
  refuses_each delete "if true; then kill 1; fi" "while true; do kill -9 1; done" "echo \`kill 1\`" "echo \"\$(kill 1)\""
}

parser_hidden_git_refused() {
  refuses_each git "if true; then git push --force; fi" "echo \`git reset --hard\`" "echo \"\$(git reset --hard)\"" \
    "until false; do git push -f origin main; done" "! git reset --hard HEAD~1"
}

parser_hidden_secret_refused() {
  refuses_each secret-read "if true; then cat ~/.ssh/id_ed25519; fi" "echo \`cat ~/.ssh/id_ed25519\`" \
    "echo \"\$(cat ~/.ssh/id_ed25519)\"" "x=\"\$(cat .env)\"" "while read l; do cat .env; done < list.txt"
}

parser_single_quotes_pass() {
  local c h
  # A commit message in a quoted here-document inside a substitution is text too.
  local msg
  msg="$(printf 'git commit -F - <<%s\nrefuse rm -rf ~ and git reset --hard in if bodies\nEOF' "'EOF'")"
  for c in "echo '\`rm -rf ~\`'" "echo 'if true; then rm -rf ~; fi'" "grep -n 'then rm' notes.txt" \
    "echo '\$(git reset --hard)'" "printf '%s\n' 'kill 1'" "echo \$((1 + 2))" "$msg" \
    "$(printf 'git commit -m "$(cat <<%s\nrefuse rm -rf ~ in if bodies\nEOF\n)"' "'EOF'")" \
    "echo done # \$(rm -rf ~) is refused now"; do
    for h in delete git; do
      passes "$h" "$(event_bash "$c")" "$c" || return 1
    done
  done
}

docs_name_hidden_places() {
  local f w
  for f in docs/how-it-works.md docs/how-it-works.ja.md; do
    for w in '`if`' '`while`' '`until`' '`for`' '`!`' '`coproc`' 'backtick' '`$(...)`' '`<(...)`'; do
      # The Japanese page names backticks in Japanese, which this English file does not hold.
      if [ "$w" = backtick ]; then case "$f" in *.ja.md) continue ;; esac; fi
      grep -qF -- "$w" "$PLUGIN/$f" || { why="$f does not name $w"; return 1; }
    done
  done
}

processes_turn_off() {
  # Without the variable the same command is refused, so a pass below is the variable's doing.
  refuses delete "$(event_bash 'kill 1')" 'kill 1 without AGENT_GUARDS_PROCESSES=off' || return 1
  off_lets_only AGENT_GUARDS_PROCESSES delete "$(event_bash 'kill 1')" delete "$(event_bash 'rm -rf ~')"
}

docs_name_processes() {
  local f w
  for f in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md; do
    for w in AGENT_GUARDS_PROCESSES '`ps`' '`pgrep`' '`killall`'; do
      grep -qF -- "$w" "$PLUGIN/$f" || { why="$f does not name $w"; return 1; }
    done
  done
}

chain_remote_refused() {
  local c r
  for c in 'cast send 0xabc "f()" --rpc-url https://mainnet.example.org/v3/abc123 --ledger' 'cast send 0xabc "f()" --ledger' \
    'cast send 0xabc "f()" --rpc-url "$RPC_URL" --ledger' 'cast send 0xabc "f()" --rpc-url sepolia --ledger' \
    'cast send 0xabc "f()" -r https://rpc.example.org --ledger' 'cast s 0xabc "f()" --rpc-url=https://rpc.example.org' \
    'cast publish 0x02f8 --rpc-url https://rpc.example.org' 'cast rpc eth_sendRawTransaction 0x02f8 --rpc-url https://rpc.example.org' \
    'cast erc20-token transfer 0xabc 0xdef 1 --rpc-url https://rpc.example.org' \
    'forge script script/Deploy.s.sol --broadcast --rpc-url https://rpc.example.org' 'forge script script/Deploy.s.sol --broadcast' \
    'forge create src/A.sol:A --rpc-url https://rpc.example.org --broadcast' 'forge create src/A.sol:A --rpc-url https://rpc.example.org' \
    'forge create src/A.sol:A --broadcast' 'npx hardhat ignition deploy ignition/modules/A.ts --network sepolia' \
    'pnpm hardhat ignition deploy ./ignition/modules/A.ts --network mainnet' \
    'cast send 0xabc "f()" --rpc-url http://127.0.0.1:8545 --flashbots' \
    'cast send 0xabc "f()" --rpc-url http://127.0.0.1.example.com:8545' 'cast send 0xabc "f()" --rpc-url http://127.0.0.1:8545@example.com' \
    'sudo -u root cast send 0xabc "f()" --rpc-url https://rpc.example.org'; do
    refuses outbound "$(event_bash "$c")" "$c" || return 1
    r="$(reason outbound "$(event_bash "$c")")"
    case "$r" in *"! $c"*) ;; *) why="the refusal of '$c' does not show '! $c'"; return 1 ;; esac
  done
  # The reason names the host; only the command after ! repeats the URL, whose path can hold an API key.
  r="$(reason outbound "$(event_bash 'cast send 0xabc "f()" --rpc-url https://mainnet.example.org/v3/abc123 --ledger')")"
  r="${r%%! *}"
  case "$r" in *mainnet.example.org*) ;; *) why="the refusal does not name the host: $r"; return 1 ;; esac
  case "$r" in *abc123*) why="the reason before the ! command shows the URL path: $r"; return 1 ;; esac
}

chain_local_pass() {
  local c
  for c in 'cast send 0xabc "f()" --rpc-url http://127.0.0.1:8545 --unlocked --from 0xabc' \
    'cast send 0xabc "f()" --rpc-url http://localhost:8545' 'cast send 0xabc "f()" --rpc-url http://[::1]:8545' \
    'forge script script/Deploy.s.sol --broadcast --rpc-url http://127.0.0.1:8545' \
    'forge create src/A.sol:A --rpc-url http://localhost:8545 --broadcast' \
    'npx hardhat ignition deploy ignition/modules/A.ts --network localhost' 'npx hardhat ignition deploy ignition/modules/A.ts' \
    'npx hardhat ignition deploy ignition/modules/A.ts --network hardhat' 'cast call 0xabc "f()" --rpc-url https://rpc.example.org' \
    'forge script script/Deploy.s.sol --rpc-url https://rpc.example.org' 'cast mktx 0xabc "f()" --rpc-url https://rpc.example.org' \
    'cast wallet sign hello' 'forge build' 'npx hardhat test'; do
    passes outbound "$(event_bash "$c")" "$c" || return 1
  done
}

# Clones for the destination checks: fork has the user's origin and someone else's upstream, mine has
# only the user's origin, and theirs is a clone of someone else's project. The URLs take the three
# shapes git remotes hold. The SSH user is joined here, so the file holds no text shaped like an
# email address.
SSH_USER="git""@"
for d in fork mine theirs; do git init -q "$WORK/$d"; done
git -C "$WORK/fork" remote add origin "${SSH_USER}github.com:me/proj.git"
git -C "$WORK/fork" remote add upstream https://github.com/other/proj.git
git -C "$WORK/mine" remote add origin https://github.com/me/tool.git
git -C "$WORK/theirs" remote add origin "ssh://${SSH_USER}github.com/other/lib.git"
# site is a second clone of the user's own, under the my-org owner, for the checks that name repositories.
git init -q "$WORK/site"
git -C "$WORK/site" remote add origin "${SSH_USER}github.com:my-org/site.git"
own_owners() { mkdir -p "$HOME/.config/agent-guards"; printf '%s\n' '# my accounts' me my-org > "$HOME/.config/agent-guards/own-owners"; }
no_own_owners() { rm -f "$HOME/.config/agent-guards/own-owners"; }

other_repos_refused() {
  own_owners
  local c r pair d result=0
  for c in 'gh issue create -R other/proj --title t --body-file clean.md' 'gh pr create --repo other/proj --title t --body-file clean.md' \
    'gh issue comment 5 -R other/proj --body-file clean.md' 'gh pr comment 7 --repo=other/proj --body "thanks"' \
    'gh pr review 7 -R other/proj --approve' 'gh issue edit 5 -R other/proj --title "new title"' \
    'gh pr close 7 -R other/proj --comment "closing"' 'gh api -X POST repos/other/proj/issues -f title=t' \
    'gh api repos/other/proj/issues/5/comments -f body=hi' 'gh api --method PATCH repos/other/proj/pulls/7 -f title=t' \
    'gh api -X DELETE repos/other/proj/issues/comments/9' \
    'gh api graphql -f query="mutation { closeIssue(input: {issueId: 1}) { clientMutationId } }"' \
    'gh issue create -R "$REPO" --title t --body-file clean.md' "git -C $WORK/theirs push origin main"; do
    refuses outbound "$(event_bash "$c")" "$c" || { result=1; break; }
    r="$(reason outbound "$(event_bash "$c")")"
    case "$r" in *"! $c"*) ;; *) why="the refusal of '$c' does not show '! $c'"; result=1; break ;; esac
  done
  if [ "$result" -eq 0 ]; then
    for pair in "fork|gh pr create --title t --body-file ../clean.md" "fork|git push upstream feat/x" \
      "theirs|git push origin main" "theirs|git push" "theirs|gh issue comment 3 --body-file ../clean.md"; do
      d="$WORK/${pair%%|*}"
      c="${pair#*|}"
      refuses outbound "$(event_bash "$c" "$d")" "$c in ${pair%%|*}" || { result=1; break; }
    done
  fi
  no_own_owners
  return "$result"
}

other_repos_listed_pass() {
  own_owners
  local c pair d result=0
  for c in 'gh issue create -R me/tool --title t --body-file clean.md' 'gh issue create -R My-Org/site --title t --body-file clean.md' \
    'gh api repos/other/proj/issues' 'gh api -X GET repos/other/proj/pulls' 'gh issue edit 5 -R other/proj --add-label bug' \
    'gh issue close 5 -R other/proj' 'gh repo view other/proj' 'gh api graphql -f query="query { viewer { login } }"' \
    'gh api -X POST repos/me/tool/issues -f title=t' "git -C $WORK/mine push origin main"; do
    passes outbound "$(event_bash "$c")" "$c" || { result=1; break; }
  done
  if [ "$result" -eq 0 ]; then
    for pair in "mine|gh issue create --title t --body-file ../clean.md" "fork|git push origin feat/x" "fork|git push" "mine|git push"; do
      d="$WORK/${pair%%|*}"
      c="${pair#*|}"
      passes outbound "$(event_bash "$c" "$d")" "$c in ${pair%%|*}" || { result=1; break; }
    done
  fi
  no_own_owners
  return "$result"
}

other_repos_without_list_pass() {
  no_own_owners
  local c
  for c in 'gh issue create -R other/proj --title t --body-file clean.md' 'gh api -X POST repos/other/proj/issues -f title=t' \
    'gh api graphql -f query="mutation { closeIssue(input: {issueId: 1}) { clientMutationId } }"' \
    'gh issue create -R "$REPO" --title t --body-file clean.md'; do
    passes outbound "$(event_bash "$c")" "$c" || return 1
  done
  passes outbound "$(event_bash 'git push upstream feat/x' "$WORK/fork")" 'git push upstream in fork'
}

# off_lets_only <variable> <hook> <event> [<hook> <event>]...: with <variable>=off the first event passes
# its hook, and every other pair is still refused.
off_lets_only() {
  local var="$1" result=0
  export "$var=off"
  passes "$2" "$3" "$2 with $var=off" || result=1
  shift 3
  while [ "$result" -eq 0 ] && [ "$#" -ge 2 ]; do
    refuses "$1" "$2" "$1 with $var=off" || result=1
    shift 2
  done
  unset "$var"
  return "$result"
}

moved_checks_turn_off() {
  own_owners
  local hl sk sys ch orp envw key rmh result=0
  hl="$(event_file Write "$WORK/linked/b.txt")"
  sk="$(event_text Write "$HOME/.zshrc" 'export FOO_API_KEY="abc123def456"')"
  envw="$(event_file Write "$WORK/.env")"
  sys="$(event_bash 'mount -a')"
  rmh="$(event_bash 'rm -rf ~')"
  ch="$(event_bash 'cast send 0xabc "f()" --rpc-url https://rpc.example.org')"
  orp="$(event_bash 'gh issue create -R other/proj --title t --body-file clean.md')"
  key="$(event_bash 'gh issue create -R me/tool --title t --body-file body.md')"
  off_lets_only AGENT_GUARDS_HARD_LINKS secret-write "$hl" secret-write "$sk" secret-write "$envw" || result=1
  [ "$result" -eq 0 ] && { off_lets_only AGENT_GUARDS_STARTUP_KEYS secret-write "$sk" secret-write "$hl" secret-write "$envw" || result=1; }
  [ "$result" -eq 0 ] && { off_lets_only AGENT_GUARDS_SYSTEM delete "$sys" delete "$rmh" || result=1; }
  [ "$result" -eq 0 ] && { off_lets_only AGENT_GUARDS_CHAIN outbound "$ch" outbound "$orp" outbound "$key" || result=1; }
  [ "$result" -eq 0 ] && { off_lets_only AGENT_GUARDS_OTHER_REPOS outbound "$orp" outbound "$ch" outbound "$key" || result=1; }
  # Turning off the first check of a hook leaves the moved checks in the same hook on.
  [ "$result" -eq 0 ] && { off_lets_only AGENT_GUARDS_SECRET_WRITE secret-write "$envw" secret-write "$hl" secret-write "$sk" || result=1; }
  [ "$result" -eq 0 ] && { off_lets_only AGENT_GUARDS_DELETE delete "$rmh" delete "$sys" || result=1; }
  [ "$result" -eq 0 ] && { off_lets_only AGENT_GUARDS_OUTBOUND outbound "$key" outbound "$ch" outbound "$orp" || result=1; }
  no_own_owners
  return "$result"
}

hooks_file_eight() {
  [ "$(hook_count)" = 8 ] || { why="the hooks file declares $(hook_count) hook commands"; return 1; }
}

MOVED_VARS=(AGENT_GUARDS_HARD_LINKS AGENT_GUARDS_STARTUP_KEYS AGENT_GUARDS_SYSTEM AGENT_GUARDS_CHAIN AGENT_GUARDS_OTHER_REPOS)

docs_name_moved_variables() {
  local v f
  for f in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md; do
    for v in "${MOVED_VARS[@]}" own-owners; do
      grep -qF -- "$v" "$PLUGIN/$f" || { why="$f does not name $v"; return 1; }
    done
  done
}

changelog_names_moved_checks() {
  local entries v
  entries="$(awk '/^## \[/{f=1; next} /^\[[^]]+\]: /{f=0} f && /^- /' "$PLUGIN/CHANGELOG.md")"
  for v in "${MOVED_VARS[@]}"; do
    case "$entries" in *"$v"*) ;; *) why="no section of the changelog names $v"; return 1 ;; esac
  done
}

# A newer entry under Unreleased does not hide the runner entries of 0.2.1, and a changelog that names
# them nowhere still fails.
runner_changelog_below_unreleased() {
  local dir="$T/runners"
  mkdir -p "$dir"
  printf '%s\n' '# Changelog' '' '## [Unreleased]' '' '- A newer change' '' '## [0.2.1] - 2026-01-01' '' \
    '- The hooks read xargs, find -exec, watch, and env -S' '' '## [0.2.0] - 2025-12-01' '' '- Earlier' >"$dir/CHANGELOG.md"
  PLUGIN="$dir" changelog_names_runners || { why="below a newer Unreleased entry: $why"; return 1; }
  printf '%s\n' '# Changelog' '' '## [Unreleased]' '' '- A newer change' '' '## [0.2.1] - 2026-01-01' '' '- Other' >"$dir/CHANGELOG.md"
  if PLUGIN="$dir" changelog_names_runners; then
    why="it passed although no section names the runners"
    return 1
  fi
  why=""
}

# ---------------------------------------------------------------------------------------------
# Default branch: edits and add, commit, push, merge, and rebase on the default branch once
# AGENT_GUARDS_DEFAULT_BRANCH=on, and the two deletes of the git check. The repositories live in the
# throwaway folder and push only to a bare repository next to them.

DBW="$T/defaults"
mkdir -p "$DBW"
git init -q --bare "$DBW/origin.git"
git -C "$DBW/origin.git" symbolic-ref HEAD refs/heads/main
new_repo() {
  git init -q "$1"
  git -C "$1" symbolic-ref HEAD refs/heads/main
  git -C "$1" config user.email test
  git -C "$1" config user.name test
}
commit_file() { printf '%s\n' "$3" >"$1/$2"; git -C "$1" add "$2"; git -C "$1" commit -qm "$2"; }
new_repo "$DBW/repo"
printf 'scratch/\n*.log\n' >"$DBW/repo/.gitignore"
git -C "$DBW/repo" add .gitignore
commit_file "$DBW/repo" a.txt a
git -C "$DBW/repo" remote add origin "$DBW/origin.git"
git -C "$DBW/repo" push -q origin main
git -C "$DBW/repo" remote set-head origin main
git -C "$DBW/repo" tag v1.0.0
git -C "$DBW/repo" worktree add -q -b feat/x "$DBW/feat"
git -C "$DBW/repo" worktree add -q --detach "$DBW/detached"
# Branches for the force delete check: one whose commit is nowhere else, one that main holds, and one
# whose commit is on the remote.
git -C "$DBW/repo" branch lone
git -C "$DBW/repo" worktree add -q "$DBW/lone" lone
commit_file "$DBW/lone" b.txt b
git -C "$DBW/repo" worktree remove "$DBW/lone"
git -C "$DBW/repo" branch merged
git -C "$DBW/repo" branch pushed
git -C "$DBW/repo" worktree add -q "$DBW/pushed" pushed
commit_file "$DBW/pushed" c.txt c
git -C "$DBW/pushed" push -q origin pushed
git -C "$DBW/repo" worktree remove "$DBW/pushed"
# A clone whose own checkout is on another branch and whose linked worktree holds main.
git clone -q "$DBW/origin.git" "$DBW/side"
git -C "$DBW/side" switch -q -c side
git -C "$DBW/side" worktree add -q "$DBW/side-main" main
# A repository with no commit yet, a notes repository to list, and a submodule on another branch.
git init -q "$DBW/new"
git -C "$DBW/new" symbolic-ref HEAD refs/heads/main
new_repo "$DBW/notes"
commit_file "$DBW/notes" n.txt n
new_repo "$DBW/lib"
commit_file "$DBW/lib" l.txt l
git -C "$DBW/repo" -c protocol.file.allow=always submodule --quiet add "$DBW/lib" sub
git -C "$DBW/repo" commit -qm sub
git -C "$DBW/repo/sub" switch -q -c feat

# with_default_branch <function>: runs the function with AGENT_GUARDS_DEFAULT_BRANCH=on.
with_default_branch() {
  local r
  export AGENT_GUARDS_DEFAULT_BRANCH=on
  "$1"
  r=$?
  unset AGENT_GUARDS_DEFAULT_BRANCH
  return "$r"
}

edits_on_default_refused() {
  local t e r
  for t in Write Edit MultiEdit NotebookEdit; do
    refuses secret-write "$(event_file "$t" "$DBW/repo/a.txt")" "$t of a tracked file on main" || return 1
  done
  refuses secret-write "$(event_file Write "$DBW/repo/new.txt")" 'Write of a new file on main' || return 1
  refuses secret-write "$(event_file Write "$DBW/side-main/a.txt")" 'Write in a linked worktree on main' || return 1
  e="$(event_patch "$(patch_of "*** Update File: $DBW/repo/a.txt")")"
  refuses secret-write "$e" 'a Codex patch of a file on main' || return 1
  r="$(reason secret-write "$(event_file Write "$DBW/repo/a.txt")")"
  case "$r" in *"git switch -c"*) ;; *) why="the refusal does not say to switch to a new branch: $r"; return 1 ;; esac
}
default_branch_edits_refused() { with_default_branch edits_on_default_refused; }

edits_elsewhere_pass() {
  local p
  for p in "$DBW/feat/a.txt" "$DBW/repo/scratch/notes.txt" "$DBW/repo/build.log" "$WORK/plain.txt" \
    "$DBW/new/a.txt" "$DBW/repo/sub/l.txt"; do
    passes secret-write "$(event_file Write "$p")" "Write $p" || return 1
  done
  passes secret-write "$(event_patch "$(patch_of "*** Update File: $DBW/feat/a.txt")")" 'a Codex patch on feat/x'
}
default_branch_edits_elsewhere_pass() { with_default_branch edits_elsewhere_pass; }

commands_on_default_refused() {
  local c
  for c in 'git add a.txt' 'git commit -m x' 'git push' 'git push origin main' 'git merge feat/x' 'git rebase feat/x'; do
    refuses git "$(event_bash "$c" "$DBW/repo")" "$c on main" || return 1
  done
  refuses git "$(event_bash "git -C $DBW/repo commit -m x")" 'git -C <repo> commit' || return 1
  refuses git "$(event_bash "cd $DBW/repo && git commit -m x")" 'cd <repo> && git commit' || return 1
  refuses git "$(event_bash 'git commit -m x' "$DBW/side-main")" 'git commit in a linked worktree on main' || return 1
  refuses git "$(event_bash 'git commit -m x' "$DBW/detached")" 'git commit in detached HEAD'
}
default_branch_commands_refused() { with_default_branch commands_on_default_refused; }

commands_elsewhere_pass() {
  local c
  for c in 'git add a.txt' 'git commit -m x' 'git push origin feat/x' 'git merge main' 'git rebase main'; do
    passes git "$(event_bash "$c" "$DBW/feat")" "$c on feat/x" || return 1
  done
  for c in 'git push origin v1.0.0' 'git push --tags' 'git push origin refs/tags/v1.0.0' 'git push origin tag v1.0.0' 'git status'; do
    passes git "$(event_bash "$c" "$DBW/repo")" "$c on main" || return 1
  done
  passes git "$(event_bash "cd $DBW/feat && git commit -m x" "$DBW/repo")" 'cd <feat> && git commit from main'
}
default_branch_commands_elsewhere_pass() { with_default_branch commands_elsewhere_pass; }

unreadable_repository_refused() {
  local c r
  for c in 'git -C "$DIR" commit -m x' 'cd "$DIR" && git commit -m x'; do
    refuses git "$(event_bash "$c" "$DBW/feat")" "$c" || return 1
    r="$(reason git "$(event_bash "$c" "$DBW/feat")")"
    case "$r" in *"path"*) ;; *) why="the refusal of '$c' does not say to write the path: $r"; return 1 ;; esac
  done
}
default_branch_unreadable_refused() { with_default_branch unreadable_repository_refused; }

listed_repos_pass() {
  mkdir -p "$HOME/.config/agent-guards"
  printf '%s\n' '# repositories worked in on main' "$DBW/notes" >"$HOME/.config/agent-guards/default-branch-repos"
  local c result=0
  passes secret-write "$(event_file Write "$DBW/notes/n.txt")" 'Write in a listed repository' || result=1
  for c in 'git add n.txt' 'git commit -m x' 'git push origin main' 'git merge other' 'git rebase other'; do
    [ "$result" -eq 0 ] && { passes git "$(event_bash "$c" "$DBW/notes")" "$c in a listed repository" || result=1; }
  done
  rm -f "$HOME/.config/agent-guards/default-branch-repos"
  return "$result"
}
default_branch_listed_pass() { with_default_branch listed_repos_pass; }

default_branch_off_by_default() {
  local c
  passes secret-write "$(event_file Write "$DBW/repo/a.txt")" 'Write on main without the variable' || return 1
  for c in 'git add a.txt' 'git commit -m x' 'git push origin main' 'git merge feat/x' 'git rebase feat/x'; do
    passes git "$(event_bash "$c" "$DBW/repo")" "$c on main without the variable" || return 1
  done
}

push_delete_default_refused() {
  local c r
  for c in 'git push origin --delete main' 'git push origin -d main' 'git push origin :main' 'git push origin :refs/heads/main'; do
    refuses git "$(event_bash "$c" "$DBW/feat")" "$c" || return 1
    r="$(reason git "$(event_bash "$c" "$DBW/feat")")"
    case "$r" in *"! $c"*) ;; *) why="the refusal of '$c' does not show '! $c'"; return 1 ;; esac
  done
}

push_delete_other_pass() {
  local c
  for c in 'git push origin --delete feat/old' 'git push origin :feat/old' 'git push origin -d pushed'; do
    passes git "$(event_bash "$c" "$DBW/feat")" "$c" || return 1
  done
}

force_delete_kept_pass() {
  local c
  for c in 'git branch -D merged' 'git branch -D pushed' 'git branch -d lone' 'git branch -D missing'; do
    passes git "$(event_bash "$c" "$DBW/repo")" "$c" || return 1
  done
}

default_branch_variables() {
  local commit edit force del result=0
  commit="$(event_bash 'git commit -m x' "$DBW/repo")"
  edit="$(event_file Write "$DBW/repo/a.txt")"
  force="$(event_bash 'git branch -D lone' "$DBW/repo")"
  del="$(event_bash 'git push origin --delete main' "$DBW/feat")"
  # Off by default: a remote default branch delete is refused and the default branch checks wait.
  refuses git "$del" 'push --delete main' || result=1
  [ "$result" -eq 0 ] && { passes git "$commit" 'commit on main without the variable' || result=1; }
  export AGENT_GUARDS_DEFAULT_BRANCH=on
  # AGENT_GUARDS_GIT=off turns off the deletes and the rest of the git check, not the default branch checks.
  export AGENT_GUARDS_GIT=off
  [ "$result" -eq 0 ] && { passes git "$force" 'git branch -D lone with AGENT_GUARDS_GIT=off' || result=1; }
  [ "$result" -eq 0 ] && { passes git "$del" 'push --delete main with AGENT_GUARDS_GIT=off' || result=1; }
  [ "$result" -eq 0 ] && { passes git "$(event_bash 'git push --force' "$DBW/feat")" 'force push with AGENT_GUARDS_GIT=off' || result=1; }
  [ "$result" -eq 0 ] && { refuses git "$commit" 'commit on main with AGENT_GUARDS_GIT=off' || result=1; }
  unset AGENT_GUARDS_GIT
  # The other checks of the secret write hook turned off leave the edit check on.
  export AGENT_GUARDS_SECRET_WRITE=off AGENT_GUARDS_HARD_LINKS=off AGENT_GUARDS_STARTUP_KEYS=off
  [ "$result" -eq 0 ] && { refuses secret-write "$edit" 'Write on main with the other secret write checks off' || result=1; }
  [ "$result" -eq 0 ] && { passes secret-write "$(event_file Write "$WORK/.env")" 'Write .env with AGENT_GUARDS_SECRET_WRITE=off' || result=1; }
  unset AGENT_GUARDS_SECRET_WRITE AGENT_GUARDS_HARD_LINKS AGENT_GUARDS_STARTUP_KEYS AGENT_GUARDS_DEFAULT_BRANCH
  return "$result"
}

docs_name_default_branch() {
  local f w
  for f in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md; do
    for w in AGENT_GUARDS_DEFAULT_BRANCH=on default-branch-repos 'git branch -D' 'git push origin --delete'; do
      grep -qF -- "$w" "$PLUGIN/$f" || { why="$f does not name $w"; return 1; }
    done
  done
}

changelog_names_default_branch() {
  local entries w
  entries="$(awk '/^## \[/{f=1; next} /^\[[^]]+\]: /{f=0} f && /^- /' "$PLUGIN/CHANGELOG.md")"
  for w in AGENT_GUARDS_DEFAULT_BRANCH=on default-branch-repos 'git branch -D' 'git push origin --delete'; do
    case "$entries" in *"$w"*) ;; *) why="no section of the changelog names $w"; return 1 ;; esac
  done
}

# ---------------------------------------------------------------------------------------------
# Local branch force deletes. Every repository is below the throwaway test folder, and the hook
# only judges the commands: it never runs a branch delete.

BDW="$T/branch-delete"
mkdir -p "$BDW"
new_repo "$BDW/repo"
commit_file "$BDW/repo" base.txt base
git -C "$BDW/repo" branch reachable-branch
commit_file "$BDW/repo" main.txt main

git -C "$BDW/repo" branch losing-branch
git -C "$BDW/repo" worktree add -q "$BDW/losing" losing-branch
commit_file "$BDW/losing" losing.txt only-on-losing
git -C "$BDW/repo" worktree remove "$BDW/losing"

git -C "$BDW/repo" branch second-losing-branch
git -C "$BDW/repo" worktree add -q "$BDW/second-losing" second-losing-branch
commit_file "$BDW/second-losing" second-losing.txt only-on-second-losing
git -C "$BDW/repo" worktree remove "$BDW/second-losing"

git -C "$BDW/repo" branch squash-branch
git -C "$BDW/repo" worktree add -q "$BDW/squash" squash-branch
commit_file "$BDW/squash" squash.txt same-after-squash
git -C "$BDW/repo" worktree remove "$BDW/squash"
printf '%s\n' same-after-squash >"$BDW/repo/squash.txt"
git -C "$BDW/repo" add squash.txt
git -C "$BDW/repo" commit -qm 'squash copy on main'

git init -q --bare "$BDW/origin.git"
git -C "$BDW/origin.git" symbolic-ref HEAD refs/heads/main
git -C "$BDW/repo" remote add origin "$BDW/origin.git"
git -C "$BDW/repo" push -q origin main
git -C "$BDW/repo" remote set-head origin main
git -C "$BDW/repo" branch pushed-branch
git -C "$BDW/repo" worktree add -q "$BDW/pushed" pushed-branch
commit_file "$BDW/pushed" pushed.txt pushed
git -C "$BDW/pushed" push -q origin pushed-branch
git -C "$BDW/repo" worktree remove "$BDW/pushed"

git init -q "$BDW/no-default"
git -C "$BDW/no-default" symbolic-ref HEAD refs/heads/trunk
git -C "$BDW/no-default" config user.email test
git -C "$BDW/no-default" config user.name test
commit_file "$BDW/no-default" base.txt base
git -C "$BDW/no-default" branch uncertain-branch
git -C "$BDW/no-default" worktree add -q "$BDW/uncertain" uncertain-branch
commit_file "$BDW/uncertain" uncertain.txt uncertain
git -C "$BDW/no-default" worktree remove "$BDW/uncertain"

branch_delete_asks_before_losing_commits() {
  local event r
  event="$(event_bash 'git branch -D losing-branch' "$BDW/repo")"
  asks git "$event" 'git branch -D losing-branch' || return 1
  r="$(reason git "$event")"
  case "$r" in *losing-branch*) ;; *) why="ask reason did not name losing-branch: $r"; return 1 ;; esac
}

branch_delete_asks_under_bypass_permissions() {
  local event
  event="$(event_bash 'git branch -D losing-branch' "$BDW/repo" | jq '. + {permission_mode: "bypassPermissions"}')"
  asks git "$event" 'git branch -D losing-branch under bypassPermissions'
}

branch_delete_refuses_losing_commits_in_codex() {
  local event codex r
  event="$(event_bash 'git branch -D losing-branch' "$BDW/repo")"
  codex="$(PLUGIN_ROOT="$PLUGIN" decision git "$event")"
  [ "$codex" = deny ] || { why="observed Codex decision '${codex:-nothing}', not deny"; return 1; }
  r="$(PLUGIN_ROOT="$PLUGIN" reason git "$event")"
  case "$r" in *losing-branch*) ;; *) why="Codex refusal reason did not name losing-branch: $r"; return 1 ;; esac
}

branch_delete_judges_every_force_form() {
  local command event
  for command in 'git branch -D losing-branch' 'git branch --delete --force losing-branch' \
    'git branch -d -f losing-branch' 'git branch -df losing-branch'; do
    event="$(event_bash "$command" "$BDW/repo")"
    asks git "$event" "$command" || return 1
  done
  command="git -C $BDW/repo branch -D losing-branch"
  asks git "$(event_bash "$command" "$WORK")" "$command"
}

branch_delete_passes_reachable_branch() {
  passes git "$(event_bash 'git branch -D reachable-branch' "$BDW/repo")" \
    'git branch -D reachable-branch'
}

branch_delete_passes_squash_merged_branch() {
  local main_tip squash_tip
  main_tip="$(git -C "$BDW/repo" rev-parse main)"
  squash_tip="$(git -C "$BDW/repo" rev-parse squash-branch)"
  [ "$main_tip" != "$squash_tip" ] || {
    why="the squash fixture has the same commit at main and squash-branch"; return 1;
  }
  git -C "$BDW/repo" diff --quiet main squash-branch -- squash.txt || {
    why="the squash fixture does not leave squash.txt with the same content on main"; return 1;
  }
  passes git "$(event_bash 'git branch -D squash-branch' "$BDW/repo")" \
    'git branch -D squash-branch'
}

branch_delete_passes_pushed_branch() {
  passes git "$(event_bash 'git branch -D pushed-branch' "$BDW/repo")" \
    'git branch -D pushed-branch'
}

branch_delete_asks_when_uncertain() {
  local command
  for command in 'git branch -D "$NAME"' 'git branch -D $(echo x)'; do
    asks git "$(event_bash "$command" "$BDW/repo")" "$command" || return 1
  done
  rm -f "$HOME/.config/agent-guards/conventions"
  asks git "$(event_bash 'git branch -D uncertain-branch' "$BDW/no-default")" \
    'git branch -D uncertain-branch without a default branch'
}

branch_delete_names_every_losing_branch() {
  local event r name
  event="$(event_bash 'git branch -D losing-branch reachable-branch second-losing-branch' "$BDW/repo")"
  asks git "$event" 'git branch -D losing-branch reachable-branch second-losing-branch' || return 1
  r="$(reason git "$event")"
  for name in losing-branch second-losing-branch; do
    case "$r" in *"\`$name\`"*) ;; *) why="ask reason did not name $name: $r"; return 1 ;; esac
  done
  case "$r" in *reachable-branch*) why="ask reason also named reachable-branch: $r"; return 1 ;; esac
}

branch_delete_passes_soft_delete() {
  passes git "$(event_bash 'git branch -d losing-branch' "$BDW/repo")" \
    'git branch -d losing-branch'
}

branch_delete_turns_off_with_git_variable() {
  local result=0
  export AGENT_GUARDS_GIT=off
  passes git "$(event_bash 'git branch -D losing-branch' "$BDW/repo")" \
    'git branch -D losing-branch with AGENT_GUARDS_GIT=off' || result=1
  unset AGENT_GUARDS_GIT
  return "$result"
}

docs_and_changelog_name_branch_delete_check() {
  local file missing line
  for file in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md; do
    missing="$(python3 -I - "$PLUGIN/$file" <<'PY'
import re
import sys

text = open(sys.argv[1], encoding="utf-8").read()
mentions = list(re.finditer(r"git branch -D", text))
near = "\n".join(text[max(0, match.start() - 600):match.end() + 1200] for match in mentions)
checks = {
    "the default-branch state": r"default branch|\u65e2\u5b9a\u306e\u30d6\u30e9\u30f3\u30c1",
    "the squash state": r"squash|\u30b9\u30ab\u30c3\u30b7\u30e5",
    "the remote-tracking state": r"remote-tracking branch|\u30ea\u30e2\u30fc\u30c8\u8ffd\u8de1\u30d6\u30e9\u30f3\u30c1|\u9060\u304f\u3092\u5199\u3057\u305f\u30d6\u30e9\u30f3\u30c1",
    "Claude Code asking": r"(?:Claude Code.{0,500}(?:\bask\w*|\u5c0b\u306d|\u78ba\u8a8d)|(?:\bask\w*|\u5c0b\u306d|\u78ba\u8a8d).{0,500}Claude Code)",
    "Codex refusing": r"(?:Codex.{0,500}(?:refus\w*|\bdeny\b|\u65ad|\u62d2\u5426)|(?:refus\w*|\bdeny\b|\u65ad|\u62d2\u5426).{0,500}Codex)",
}
missing = ([] if mentions else ["git branch -D"])
missing.extend(label for label, pattern in checks.items() if not re.search(pattern, near, re.I | re.S))
print(", ".join(missing))
PY
)"
    [ -z "$missing" ] || { why="$file does not name $missing"; return 1; }
  done
  # Every section is read, so the release that moves the entry out of Unreleased keeps this check passing.
  line="$(grep -m1 '^- The `git branch -D` check ' "$PLUGIN/CHANGELOG.md")"
  [ -n "$line" ] || { why="no section of CHANGELOG.md has the entry of the git branch -D check"; return 1; }
  for missing in ask Codex squash 'default branch' remote; do
    case "$line" in *"$missing"*) ;; *) why="the branch delete entry of CHANGELOG.md does not name $missing: $line"; return 1 ;; esac
  done
}

# ---------------------------------------------------------------------------------------------
# Conventions: the package manager, the commit subject prefixes, and no CI, once written in the
# conventions file. They hold in the user's own repositories, in repositories with no GitHub remote,
# and outside repositories.

conventions() { mkdir -p "$HOME/.config/agent-guards"; printf '%s\n' "$@" >"$HOME/.config/agent-guards/conventions"; }
no_conventions() { rm -f "$HOME/.config/agent-guards/conventions"; }
printf '%s\n' 'fix things' '' 'body' >"$WORK/msg-bad.txt"
printf '%s\n' '✨ feat(tool): add a thing' '' 'body' >"$WORK/msg-good.txt"

package_manager_refused() {
  conventions '# my choices' 'package-manager pnpm'
  local c r result=0
  for c in 'npm install' 'npm i' 'npm add left-pad' 'npm ci' 'npm update' 'npm uninstall left-pad' 'yarn install' \
    'yarn add left-pad' 'yarn remove left-pad' 'yarn upgrade' 'yarn' 'bun install' 'bun add left-pad' 'bun remove left-pad' \
    'sudo npm install -g x' 'env CI=1 npm ci' 'bash -c "npm install"'; do
    [ "$result" -eq 0 ] && { refuses git "$(event_bash "$c")" "$c with pnpm chosen" || result=1; }
  done
  r="$(reason git "$(event_bash 'npm add left-pad')")"
  [ "$result" -eq 0 ] && case "$r" in *"pnpm add"*) ;; *) why="the refusal does not name pnpm add: $r"; result=1 ;; esac
  no_conventions
  return "$result"
}

package_manager_others_pass() {
  conventions 'package-manager pnpm'
  local c result=0
  for c in 'npm run build' 'npm test' 'npm exec tsc' 'npx tsc' 'yarn run build' 'bun run dev' 'pnpm dlx create-x' \
    'pnpm install' 'pnpm add left-pad' 'pnpm i' 'npm --version' 'grep npm install.md'; do
    [ "$result" -eq 0 ] && { passes git "$(event_bash "$c")" "$c with pnpm chosen" || result=1; }
  done
  no_conventions
  return "$result"
}

package_manager_pnpm_refused() {
  local pm result=0 r
  for pm in npm yarn bun; do
    conventions "package-manager $pm"
    [ "$result" -eq 0 ] && { refuses git "$(event_bash 'pnpm install')" "pnpm install with $pm chosen" || result=1; }
    [ "$result" -eq 0 ] && { refuses git "$(event_bash 'pnpm add left-pad')" "pnpm add with $pm chosen" || result=1; }
    r="$(reason git "$(event_bash 'pnpm add left-pad')")"
    [ "$result" -eq 0 ] && case "$r" in *"$pm add"*) ;; *) why="with $pm chosen, the refusal does not name $pm add: $r"; result=1 ;; esac
  done
  no_conventions
  return "$result"
}

commit_subject_refused() {
  own_owners
  conventions 'commit-prefixes ✨ 🐛 🔧'
  local c d r result=0
  for d in "$WORK/mine" "$DBW/notes"; do
    for c in 'git commit -m "fix things"' 'git commit --message "fix things"' 'git commit --message=fix' \
      'git commit -am "fix things"' "git commit -F $WORK/msg-bad.txt"; do
      [ "$result" -eq 0 ] && { refuses git "$(event_bash "$c" "$d")" "$c in $d" || result=1; }
    done
  done
  r="$(reason git "$(event_bash 'git commit -m "fix things"' "$WORK/mine")")"
  [ "$result" -eq 0 ] && case "$r" in *"🐛"*) ;; *) why="the refusal does not name the prefixes: $r"; result=1 ;; esac
  no_conventions
  no_own_owners
  return "$result"
}

commit_subject_others_pass() {
  own_owners
  conventions 'commit-prefixes ✨ 🐛 🔧'
  local c result=0
  for c in 'git commit -m "✨ feat(tool): add a thing"' "git commit -F $WORK/msg-good.txt" 'git commit --amend --no-edit' \
    'git commit --fixup HEAD' 'git commit' 'git commit -m "🐛 fix(tool): x" -m "body line without a prefix"'; do
    [ "$result" -eq 0 ] && { passes git "$(event_bash "$c" "$WORK/mine")" "$c in mine" || result=1; }
  done
  for c in 'git commit -m "fix things"' "git commit -F $WORK/msg-bad.txt"; do
    [ "$result" -eq 0 ] && { passes git "$(event_bash "$c" "$WORK/theirs")" "$c in theirs" || result=1; }
    [ "$result" -eq 0 ] && { passes git "$(event_bash "$c" "$WORK/fork")" "$c in a fork with an upstream of another owner" || result=1; }
  done
  no_conventions
  no_own_owners
  return "$result"
}

title_prefixes_refused() {
  own_owners
  conventions 'title-prefixes ✨ 🐛'
  local c r result=0
  for c in 'gh issue create --title "fix: x" --body y' 'gh pr create -t "x" -b y' \
    'gh issue edit 3 --title "x"' 'gh pr edit 3 --title "x"'; do
    [ "$result" -eq 0 ] && { refuses outbound "$(event_bash "$c" "$WORK/mine")" "$c in mine" || result=1; }
  done
  r="$(reason outbound "$(event_bash 'gh issue create --title "fix: x" --body y' "$WORK/mine")")"
  [ "$result" -eq 0 ] && case "$r" in *"title"*"🐛"*) ;; *) why="the refusal does not name the title and prefixes: $r"; result=1 ;; esac
  no_conventions
  no_own_owners
  return "$result"
}

title_prefixes_api_refused() {
  own_owners
  conventions 'title-prefixes ✨ 🐛'
  local c
  for c in 'gh api repos/me/tool/issues -f title=x -f body=y' \
    'gh api -X PATCH repos/me/tool/pulls/3 -f title=x'; do
    refuses outbound "$(event_bash "$c" "$WORK/mine")" "$c in mine" || { no_conventions; no_own_owners; return 1; }
  done
  no_conventions
  no_own_owners
}

title_prefixes_others_pass() {
  own_owners
  conventions 'title-prefixes ✨ 🐛'
  local c result=0
  for c in 'gh issue create --title "✨ feat(x): y" --body z' 'gh pr create -t " 🐛 fix: y" -b z' \
    'gh pr create --fill' 'gh issue edit 3 --body x'; do
    [ "$result" -eq 0 ] && { passes outbound "$(event_bash "$c" "$WORK/mine")" "$c in mine" || result=1; }
  done
  export AGENT_GUARDS_OTHER_REPOS=off
  [ "$result" -eq 0 ] && { passes outbound "$(event_bash 'gh issue create --title "fix: x" --body y' "$WORK/theirs")" 'an unprefixed title in theirs' || result=1; }
  [ "$result" -eq 0 ] && { passes outbound "$(event_bash 'gh issue create -R other/proj --title "fix: x" --body y' "$WORK/mine")" 'an unprefixed title with another owner' || result=1; }
  unset AGENT_GUARDS_OTHER_REPOS
  no_conventions
  [ "$result" -eq 0 ] && { passes outbound "$(event_bash 'gh issue create --title "fix: x" --body y' "$WORK/mine")" 'an unprefixed title without conventions' || result=1; }
  no_own_owners
  return "$result"
}

title_prefixes_quoted() {
  own_owners
  conventions 'title-prefixes "✨ feat" "🐛 fix"'
  passes outbound "$(event_bash 'gh issue create --title "✨ feat(x): y" --body z' "$WORK/mine")" 'a title with a quoted prefix' || { no_conventions; no_own_owners; return 1; }
  refuses outbound "$(event_bash 'gh issue create --title "🐛 feat(x): y" --body z' "$WORK/mine")" 'a title without a quoted prefix' || { no_conventions; no_own_owners; return 1; }
  conventions 'commit-prefixes "✨ feat"'
  refuses git "$(event_bash 'git commit -m "✨ fix: y"' "$WORK/mine")" 'a subject without a quoted prefix' || { no_conventions; no_own_owners; return 1; }
  passes git "$(event_bash 'git commit -m "✨ feat: y"' "$WORK/mine")" 'a subject with a quoted prefix'
  local result=$?
  no_conventions
  no_own_owners
  return "$result"
}

title_rejects_refused() {
  own_owners
  conventions 'title-rejects "(?<![0-9A-Za-z#.-])[0-9]{3}(?![0-9A-Za-z.])" "Say what the number guards"'
  local title='✨ feat(x): fix 142' r result=0
  refuses outbound "$(event_bash "gh issue create --title \"$title\" --body y" "$WORK/mine")" 'a matching issue title' || result=1
  r="$(reason outbound "$(event_bash "gh issue create --title \"$title\" --body y" "$WORK/mine")")"
  [ "$result" -eq 0 ] && case "$r" in *"$title"*'Say what the number guards'*) ;; *) why="the refusal does not name the title and reason: $r"; result=1 ;; esac
  no_conventions
  no_own_owners
  return "$result"
}

title_rejects_every_command_refused() {
  own_owners
  conventions 'title-rejects "(?<![0-9A-Za-z#.-])[0-9]{3}(?![0-9A-Za-z.])" "Say what the number guards"'
  local c result=0
  for c in 'gh pr create -t "✨ feat(x): fix 142" -b y' \
    'gh issue edit 3 --title "✨ feat(x): fix 142"' 'gh pr edit 3 --title "✨ feat(x): fix 142"' \
    'gh api repos/me/tool/issues -f "title=✨ feat(x): fix 142" -f body=y' \
    'gh api -X PATCH repos/me/tool/pulls/3 -f "title=✨ feat(x): fix 142"'; do
    [ "$result" -eq 0 ] && { refuses outbound "$(event_bash "$c" "$WORK/mine")" "$c in mine" || result=1; }
  done
  no_conventions
  no_own_owners
  return "$result"
}

title_rejects_others_pass() {
  own_owners
  conventions 'title-rejects "(?<![0-9A-Za-z#.-])[0-9]{3}(?![0-9A-Za-z.])" "Say what the number guards"'
  local c result=0
  for c in 'gh issue create --title "✨ feat(x): fix the title check" --body y' \
    'gh issue create --title "✨ feat(x): close #1883" --body y' 'gh pr create --fill'; do
    [ "$result" -eq 0 ] && { passes outbound "$(event_bash "$c" "$WORK/mine")" "$c in mine" || result=1; }
  done
  export AGENT_GUARDS_OTHER_REPOS=off
  [ "$result" -eq 0 ] && { passes outbound "$(event_bash 'gh issue create -R other/proj --title "✨ feat(x): fix 142" --body y' "$WORK/mine")" 'a matching title in another owner' || result=1; }
  unset AGENT_GUARDS_OTHER_REPOS
  no_conventions
  no_own_owners
  return "$result"
}

title_rejects_each_line() {
  own_owners
  conventions 'title-rejects "zzz" "first reason"' 'title-rejects "fix 142" "second reason"'
  local r result=0
  refuses outbound "$(event_bash 'gh issue create --title "✨ feat(x): fix 142" --body y' "$WORK/mine")" 'a title matching the second rule' || result=1
  r="$(reason outbound "$(event_bash 'gh issue create --title "✨ feat(x): fix 142" --body y' "$WORK/mine")")"
  [ "$result" -eq 0 ] && case "$r" in *'second reason'*) case "$r" in *'first reason'*) why="the refusal names the first rule: $r"; result=1 ;; esac ;; *) why="the refusal does not name the second rule: $r"; result=1 ;; esac
  [ "$result" -eq 0 ] && { passes outbound "$(event_bash 'gh issue create --title "✨ feat(x): other" --body y' "$WORK/mine")" 'a title matching no rule' || result=1; }
  no_conventions
  no_own_owners
  return "$result"
}

title_rejects_japanese_locale() {
  own_owners
  conventions 'title-rejects "[ぁ-んァ-ヶ一-龠] [0-9A-Za-z]" "No space"'
  export LC_ALL=C
  refuses outbound "$(event_bash 'gh issue create --title "✨ feat(x): 題を 3つ直す" --body y' "$WORK/mine")" 'a Japanese title with a forbidden space' || { no_conventions; no_own_owners; unset LC_ALL; return 1; }
  no_conventions
  no_own_owners
  unset LC_ALL
}

title_rejects_searches_whole_title() {
  own_owners
  conventions 'title-rejects "^✨" "no sparkles"'
  refuses outbound "$(event_bash 'gh issue create --title "✨ feat(x): y" --body y' "$WORK/mine")" 'a title whose prefix matches' || { no_conventions; no_own_owners; return 1; }
  no_conventions
  no_own_owners
}

title_rejects_skips_broken_pattern() {
  own_owners
  conventions 'title-rejects "(" "broken"' 'title-rejects "fix 142" "second"'
  local r result=0
  refuses outbound "$(event_bash 'gh issue create --title "✨ feat(x): fix 142" --body y' "$WORK/mine")" 'a title matching a rule after a broken pattern' || result=1
  r="$(reason outbound "$(event_bash 'gh issue create --title "✨ feat(x): fix 142" --body y' "$WORK/mine")")"
  [ "$result" -eq 0 ] && case "$r" in *second*) ;; *) why="the refusal does not name the rule after the broken pattern: $r"; result=1 ;; esac
  conventions 'title-rejects "(" "broken"'
  [ "$result" -eq 0 ] && { passes outbound "$(event_bash 'gh issue create --title "✨ feat(x): fix 142" --body y' "$WORK/mine")" 'a title with only a broken pattern' || result=1; }
  no_conventions
  no_own_owners
  return "$result"
}

title_rejects_without_reason_quotes_pattern() {
  own_owners
  conventions 'title-rejects "f.x 1[0-9]2"'
  local r result=0
  refuses outbound "$(event_bash 'gh issue create --title "✨ feat(x): fix 142" --body y' "$WORK/mine")" 'a title matching a rule without a reason' || result=1
  r="$(reason outbound "$(event_bash 'gh issue create --title "✨ feat(x): fix 142" --body y' "$WORK/mine")")"
  [ "$result" -eq 0 ] && case "$r" in *'f.x 1[0-9]2'*) ;; *) why="the refusal does not quote the pattern: $r"; result=1 ;; esac
  no_conventions
  no_own_owners
  return "$result"
}

title_rejects_turns_off() {
  own_owners
  conventions 'title-rejects "fix 142" "r"' 'title-prefixes ✨'
  local result=0
  refuses outbound "$(event_bash 'gh issue create --title "✨ feat(x): fix 142" --body y' "$WORK/mine")" 'a matching title before turning the check off' || result=1
  export AGENT_GUARDS_TITLE_REJECTS=off
  [ "$result" -eq 0 ] && { passes outbound "$(event_bash 'gh issue create --title "✨ feat(x): fix 142" --body y' "$WORK/mine")" 'a matching title with title-rejects off' || result=1; }
  [ "$result" -eq 0 ] && { refuses outbound "$(event_bash 'gh issue create --title "fix: x" --body y' "$WORK/mine")" 'a title without a title-prefix with title-rejects off' || result=1; }
  unset AGENT_GUARDS_TITLE_REJECTS
  no_conventions
  no_own_owners
  return "$result"
}

docs_name_title_rejects() {
  local f w entries result=0
  for f in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md; do
    for w in title-rejects AGENT_GUARDS_TITLE_REJECTS; do
      [ "$result" -eq 0 ] && grep -qF -- "$w" "$PLUGIN/$f" || {
        [ "$result" -eq 0 ] && why="$f does not name $w"
        result=1
      }
    done
  done
  entries="$(awk '/^## \[/{f=1; next} /^\[[^]]+\]: /{f=0} f && /^- /' "$PLUGIN/CHANGELOG.md")"
  [ "$result" -eq 0 ] && case "$entries" in *title-rejects*) ;; *) why='no section of the changelog names title-rejects'; result=1 ;; esac
  return "$result"
}

ci_refused() {
  own_owners
  conventions 'no-ci'
  local p c result=0
  for p in .github/workflows/ci.yml .gitlab-ci.yml .circleci/config.yml Jenkinsfile azure-pipelines.yml \
    bitbucket-pipelines.yml .travis.yml .drone.yml .buildkite/pipeline.yml .husky/pre-commit lefthook.yml .lefthook.yaml \
    .pre-commit-config.yaml; do
    [ "$result" -eq 0 ] && { refuses secret-write "$(event_file Write "$WORK/mine/$p")" "Write $p" || result=1; }
  done
  [ "$result" -eq 0 ] && { refuses secret-write "$(event_file Edit "$WORK/mine/.github/workflows/ci.yml")" 'Edit of a workflow' || result=1; }
  [ "$result" -eq 0 ] && { refuses secret-write "$(event_patch "$(patch_of "*** Add File: $WORK/mine/.github/workflows/a.yml")")" 'a Codex patch adding a workflow' || result=1; }
  [ "$result" -eq 0 ] && { refuses secret-write "$(event_patch "$(patch_of "*** Update File: $WORK/mine/.gitlab-ci.yml")")" 'a Codex patch changing .gitlab-ci.yml' || result=1; }
  for c in 'echo x > .github/workflows/ci.yml' 'printf x | tee .travis.yml' 'cp a.yml .github/workflows/b.yml'; do
    [ "$result" -eq 0 ] && { refuses secret-write "$(event_bash "$c" "$WORK/mine")" "$c" || result=1; }
  done
  for c in 'npx husky init' 'pnpm exec husky init' 'husky install' 'lefthook install' 'pre-commit install' 'pnpm dlx husky init'; do
    [ "$result" -eq 0 ] && { refuses git "$(event_bash "$c" "$WORK/mine")" "$c" || result=1; }
  done
  no_conventions
  no_own_owners
  return "$result"
}

ci_others_pass() {
  own_owners
  conventions 'no-ci'
  local result=0
  passes secret-write "$(event_patch "$(patch_of "*** Delete File: $WORK/mine/.github/workflows/ci.yml")")" 'a Codex patch deleting a workflow' || result=1
  [ "$result" -eq 0 ] && { passes secret-write "$(event_bash 'rm .github/workflows/ci.yml' "$WORK/mine")" 'rm of a workflow' || result=1; }
  [ "$result" -eq 0 ] && { passes secret-write "$(event_file Write "$WORK/mine/README.md")" 'Write README.md' || result=1; }
  [ "$result" -eq 0 ] && { passes secret-write "$(event_file Write "$WORK/mine/docs/workflows.md")" 'Write docs/workflows.md' || result=1; }
  [ "$result" -eq 0 ] && { passes secret-write "$(event_file Write "$WORK/theirs/.github/workflows/ci.yml")" 'Write a workflow in theirs' || result=1; }
  [ "$result" -eq 0 ] && { passes git "$(event_bash 'npx husky init' "$WORK/theirs")" 'npx husky init in theirs' || result=1; }
  no_conventions
  no_own_owners
  return "$result"
}

conventions_without_file_pass() {
  no_conventions
  local c
  for c in 'npm install' 'yarn add left-pad' 'pnpm install' 'git commit -m "fix things"' 'npx husky init'; do
    passes git "$(event_bash "$c" "$WORK/mine")" "$c without a conventions file" || return 1
  done
  passes secret-write "$(event_file Write "$WORK/mine/.github/workflows/ci.yml")" 'Write a workflow without a conventions file'
}

convention_variables() {
  own_owners
  conventions 'package-manager pnpm' 'commit-prefixes ✨' 'title-prefixes ✨' 'no-ci'
  local pm cs ti ci result=0
  pm="$(event_bash 'npm install' "$WORK/mine")"
  cs="$(event_bash 'git commit -m "fix things"' "$WORK/mine")"
  ti="$(event_bash 'gh issue create --title "fix: x" --body y' "$WORK/mine")"
  ci="$(event_file Write "$WORK/mine/.github/workflows/ci.yml")"
  off_lets_only AGENT_GUARDS_PACKAGE_MANAGER git "$pm" git "$cs" outbound "$ti" secret-write "$ci" || result=1
  [ "$result" -eq 0 ] && { off_lets_only AGENT_GUARDS_COMMIT_SUBJECT git "$cs" git "$pm" outbound "$ti" secret-write "$ci" || result=1; }
  [ "$result" -eq 0 ] && { off_lets_only AGENT_GUARDS_TITLE_PREFIX outbound "$ti" git "$pm" git "$cs" secret-write "$ci" || result=1; }
  [ "$result" -eq 0 ] && { off_lets_only AGENT_GUARDS_CI secret-write "$ci" git "$pm" git "$cs" outbound "$ti" || result=1; }
  # The git check and the secret write check turned off leave the convention checks in their hooks on.
  [ "$result" -eq 0 ] && { off_lets_only AGENT_GUARDS_GIT git "$(event_bash 'git push --force' "$WORK/mine")" git "$pm" git "$cs" outbound "$ti" || result=1; }
  [ "$result" -eq 0 ] && { off_lets_only AGENT_GUARDS_SECRET_WRITE secret-write "$(event_file Write "$WORK/.env")" secret-write "$ci" git "$pm" git "$cs" outbound "$ti" || result=1; }
  # The outbound key check turned off leaves the title check in the same hook on, as with git and secret write.
  [ "$result" -eq 0 ] && { off_lets_only AGENT_GUARDS_OUTBOUND outbound "$(event_bash "gh issue comment 1 --body \"key $KEY_AWS\"" "$WORK/mine")" outbound "$ti" git "$pm" git "$cs" secret-write "$ci" || result=1; }
  no_conventions
  no_own_owners
  return "$result"
}

CONVENTION_WORDS=(conventions package-manager commit-prefixes title-prefixes no-ci no-new-deps AGENT_GUARDS_PACKAGE_MANAGER AGENT_GUARDS_COMMIT_SUBJECT AGENT_GUARDS_TITLE_PREFIX AGENT_GUARDS_CI AGENT_GUARDS_NO_NEW_DEPS)

docs_name_conventions() {
  local f w
  for f in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md; do
    for w in "${CONVENTION_WORDS[@]}"; do
      grep -qF -- "$w" "$PLUGIN/$f" || { why="$f does not name $w"; return 1; }
    done
  done
}

changelog_names_conventions() {
  local entries w
  entries="$(awk '/^## \[/{f=1; next} /^\[[^]]+\]: /{f=0} f && /^- /' "$PLUGIN/CHANGELOG.md")"
  for w in "${CONVENTION_WORDS[@]}"; do
    case "$entries" in *"$w"*) ;; *) why="no section of the changelog names $w"; return 1 ;; esac
  done
}

# ---------------------------------------------------------------------------------------------
# The no-new-deps line: commands that add a dependency, and file writes whose text runs one, are
# refused in the repositories the line names, or wherever the conventions hold when it names none.
# Commands that install only the dependencies already listed pass.

NO_NEW_DEPS_COMMANDS=('npm install left-pad' 'npm i left-pad' 'pnpm add left-pad' 'yarn add left-pad' 'bun add left-pad'
  'pip install requests' 'pip3 install requests' 'uv add requests' 'uv pip install requests' 'uv tool install ruff'
  'cargo add serde' 'cargo install ripgrep' 'go get github.com/pkg/errors' 'go install golang.org/x/tools/gopls@latest'
  'gem install rails' 'brew install jq' "bash -c 'pip install requests'" 'npm test && pnpm add left-pad')
NO_NEW_DEPS_INSTALLS=('npm install' 'pnpm install' 'npm ci' 'yarn install' 'pip install -r requirements.txt' 'uv sync')

no_new_deps_refused() {
  own_owners
  conventions 'no-new-deps me/tool my-org/site'
  local c d result=0
  for d in "$WORK/mine" "$WORK/site"; do
    for c in "${NO_NEW_DEPS_COMMANDS[@]}"; do
      [ "$result" -eq 0 ] && { refuses git "$(event_bash "$c" "$d")" "$c in ${d##*/}, a named repository" || result=1; }
    done
  done
  no_conventions
  no_own_owners
  return "$result"
}

no_new_deps_installs_pass() {
  own_owners
  conventions 'no-new-deps me/tool'
  local c result=0
  for c in "${NO_NEW_DEPS_INSTALLS[@]}"; do
    [ "$result" -eq 0 ] && { passes git "$(event_bash "$c" "$WORK/mine")" "$c in mine, a named repository" || result=1; }
  done
  no_conventions
  no_own_owners
  return "$result"
}

no_new_deps_other_repos_pass() {
  own_owners
  conventions 'no-new-deps me/tool'
  local c d result=0
  # site is the user's own but not named, notes has no remote, and $WORK is outside any repository.
  for d in "$WORK/site" "$WORK/theirs" "$WORK/fork" "$DBW/notes" "$WORK"; do
    for c in 'npm install left-pad' 'pip install requests' 'cargo add serde' 'brew install jq'; do
      [ "$result" -eq 0 ] && { passes git "$(event_bash "$c" "$d")" "$c in ${d##*/}, not named" || result=1; }
    done
  done
  for d in "$WORK/site" "$WORK/theirs"; do
    [ "$result" -eq 0 ] && { passes secret-write "$(event_text Write "$d/setup.sh" $'#!/bin/sh\npip install requests')" "Write of a script running pip install requests in ${d##*/}, not named" || result=1; }
  done
  no_conventions
  no_own_owners
  return "$result"
}

no_new_deps_without_names() {
  own_owners
  conventions 'no-new-deps'
  local c d result=0
  for d in "$WORK/mine" "$WORK/site" "$DBW/notes" "$WORK"; do
    for c in 'npm install left-pad' 'pip install requests'; do
      [ "$result" -eq 0 ] && { refuses git "$(event_bash "$c" "$d")" "$c in ${d##*/} with a bare no-new-deps line" || result=1; }
    done
  done
  for d in "$WORK/theirs" "$WORK/fork"; do
    [ "$result" -eq 0 ] && { passes git "$(event_bash 'pip install requests' "$d")" "pip install requests in ${d##*/}, another owner's clone" || result=1; }
  done
  [ "$result" -eq 0 ] && { refuses secret-write "$(event_text Write "$WORK/mine/setup.sh" 'pip install requests')" 'Write of a script running pip install requests in mine with a bare line' || result=1; }
  [ "$result" -eq 0 ] && { passes secret-write "$(event_text Write "$WORK/theirs/setup.sh" 'pip install requests')" "Write of a script running pip install requests in theirs, another owner's clone" || result=1; }
  no_conventions
  no_own_owners
  return "$result"
}

no_new_deps_writes_refused() {
  own_owners
  conventions 'no-new-deps me/tool'
  local result=0
  refuses secret-write "$(event_text Write "$WORK/mine/setup.sh" $'#!/bin/sh\nset -e\npip install requests')" 'Write of a script holding pip install requests' || result=1
  [ "$result" -eq 0 ] && { refuses secret-write "$(event_text Write "$WORK/mine/scripts/bootstrap.sh" 'cd app && npm install left-pad')" 'Write of a script running npm install left-pad after &&' || result=1; }
  [ "$result" -eq 0 ] && { refuses secret-write "$(event_text Edit "$WORK/mine/scripts/setup.sh" 'cargo add serde')" 'Edit whose new text is cargo add serde' || result=1; }
  [ "$result" -eq 0 ] && { refuses secret-write "$(event_patch "$(patch_of "*** Add File: $WORK/mine/install.sh"$'\n+#!/bin/sh\n+uv add httpx')")" 'a Codex patch adding a script with uv add httpx' || result=1; }
  [ "$result" -eq 0 ] && { refuses secret-write "$(event_patch "$(patch_of "*** Update File: $WORK/mine/scripts/setup.sh"$'\n@@\n-echo ready\n+gem install rails')")" 'a Codex patch changing a script to gem install rails' || result=1; }
  no_conventions
  no_own_owners
  return "$result"
}

no_new_deps_mentions_pass() {
  own_owners
  conventions 'no-new-deps me/tool'
  local result=0
  passes secret-write "$(event_text Write "$WORK/mine/setup.sh" $'#!/bin/sh\necho npm install left-pad')" 'Write of a script that echoes npm install left-pad' || result=1
  [ "$result" -eq 0 ] && { passes secret-write "$(event_text Write "$WORK/mine/README.md" 'Run npm install left-pad to try it.')" 'Write of a Markdown sentence naming npm install left-pad' || result=1; }
  [ "$result" -eq 0 ] && { passes secret-write "$(event_text Edit "$WORK/mine/docs/setup.md" 'To add it, you would run pip install requests by hand.')" 'Edit of a sentence naming pip install requests' || result=1; }
  [ "$result" -eq 0 ] && { passes secret-write "$(event_patch "$(patch_of "*** Add File: $WORK/mine/NOTES.md"$'\n+Try pip install requests if you need it.')")" 'a Codex patch adding a sentence naming pip install requests' || result=1; }
  [ "$result" -eq 0 ] && { passes secret-write "$(event_text Write "$WORK/mine/setup.sh" $'#!/bin/sh\nnpm ci\npip install -r requirements.txt')" 'Write of a script installing only listed dependencies' || result=1; }
  [ "$result" -eq 0 ] && { passes secret-write "$(event_text Write "$WORK/mine/docs/install.md" $'```sh\npip install requests\n```')" 'Write of a Markdown code block showing pip install requests' || result=1; }
  no_conventions
  no_own_owners
  return "$result"
}

# asks_owner <reason> <package> <label>: the refusal names the package and says to ask the owner.
asks_owner() {
  [ -n "$1" ] || { why="$3 was not refused"; return 1; }
  printf '%s' "$1" | grep -qi owner || { why="the refusal of $3 does not say to ask the owner: $1"; return 1; }
  case "$1" in *"$2"*) ;; *) why="the refusal of $3 does not name $2: $1"; return 1 ;; esac
}

no_new_deps_refusal_asks_owner() {
  own_owners
  conventions 'no-new-deps me/tool'
  local result=0
  asks_owner "$(reason git "$(event_bash 'pip install requests' "$WORK/mine")")" requests 'pip install requests in mine' || result=1
  [ "$result" -eq 0 ] && { asks_owner "$(reason git "$(event_bash 'cargo add serde' "$WORK/mine")")" serde 'cargo add serde in mine' || result=1; }
  [ "$result" -eq 0 ] && { asks_owner "$(reason secret-write "$(event_text Write "$WORK/mine/setup.sh" 'npm install left-pad')")" left-pad 'a Write of a script running npm install left-pad' || result=1; }
  no_conventions
  no_own_owners
  return "$result"
}

no_new_deps_turns_off() {
  own_owners
  conventions 'no-new-deps me/tool' 'package-manager pnpm' 'no-ci'
  local c pm ci result=0
  pm="$(event_bash 'npm install' "$WORK/mine")"
  ci="$(event_file Write "$WORK/mine/.github/workflows/ci.yml")"
  # With the variable off, adding passes and the other convention checks still refuse.
  for c in 'pip install requests' 'pnpm add left-pad' 'cargo add serde' 'brew install jq'; do
    [ "$result" -eq 0 ] && { off_lets_only AGENT_GUARDS_NO_NEW_DEPS git "$(event_bash "$c" "$WORK/mine")" git "$pm" secret-write "$ci" || result=1; }
  done
  [ "$result" -eq 0 ] && { off_lets_only AGENT_GUARDS_NO_NEW_DEPS secret-write "$(event_text Write "$WORK/mine/setup.sh" 'pip install requests')" secret-write "$ci" git "$pm" || result=1; }
  no_conventions
  no_own_owners
  return "$result"
}

docs_name_no_new_deps() {
  local f w entries
  for f in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md; do
    for w in no-new-deps AGENT_GUARDS_NO_NEW_DEPS; do
      grep -qF -- "$w" "$PLUGIN/$f" || { why="$f does not name $w"; return 1; }
    done
  done
  entries="$(awk '/^## \[/{f=1; next} /^\[[^]]+\]: /{f=0} f && /^- /' "$PLUGIN/CHANGELOG.md")"
  case "$entries" in *no-new-deps*) ;; *) why="no section of the changelog names no-new-deps"; return 1 ;; esac
}

# ---------------------------------------------------------------------------------------------
# The default-branch line: a line of the conventions file that turns on the default branch checks, as
# AGENT_GUARDS_DEFAULT_BRANCH=on does.

DEFAULT_BRANCH_COMMANDS=('git add a.txt' 'git commit -m x' 'git push origin main' 'git merge feat/x' 'git rebase feat/x')

default_branch_line_turns_on() {
  conventions '# work on a branch' 'default-branch'
  local c result=0
  refuses secret-write "$(event_file Write "$DBW/repo/a.txt")" 'Write on main with the default-branch line' || result=1
  for c in "${DEFAULT_BRANCH_COMMANDS[@]}"; do
    [ "$result" -eq 0 ] && { refuses git "$(event_bash "$c" "$DBW/repo")" "$c on main with the default-branch line" || result=1; }
  done
  [ "$result" -eq 0 ] && { passes git "$(event_bash 'git commit -m x' "$DBW/feat")" 'git commit on feat/x with the default-branch line' || result=1; }
  no_conventions
  return "$result"
}

# A python3 that only notes which hook started it, to tell a hook that exits at once from one that
# starts Python and then finds every check off.
SPY="$WORK/spy"
mkdir -p "$SPY"
cat > "$SPY/python3" <<SPYPY
#!/usr/bin/env bash
printf '%s\n' "\${3:-}" >> "$WORK/python-started"
SPYPY
chmod +x "$SPY/python3"

DEFAULT_BRANCH_OFF_VARS=(AGENT_GUARDS_GIT AGENT_GUARDS_PACKAGE_MANAGER AGENT_GUARDS_COMMIT_SUBJECT AGENT_GUARDS_CI \
  AGENT_GUARDS_SECRET_WRITE AGENT_GUARDS_HARD_LINKS AGENT_GUARDS_STARTUP_KEYS)

default_branch_off_wins() {
  conventions 'default-branch' 'package-manager pnpm' 'no-ci'
  local c v started result=0
  export AGENT_GUARDS_DEFAULT_BRANCH=off
  passes secret-write "$(event_file Write "$DBW/repo/a.txt")" 'Write on main with the line and AGENT_GUARDS_DEFAULT_BRANCH=off' || result=1
  for c in "${DEFAULT_BRANCH_COMMANDS[@]}"; do
    [ "$result" -eq 0 ] && { passes git "$(event_bash "$c" "$DBW/repo")" "$c on main with the line and AGENT_GUARDS_DEFAULT_BRANCH=off" || result=1; }
  done
  # The other checks still run with the default branch checks off.
  [ "$result" -eq 0 ] && { refuses git "$(event_bash 'npm install' "$DBW/feat")" 'npm install with pnpm chosen and the default branch checks off' || result=1; }
  # Every check of the git and secret write hooks off: both exit before starting Python, conventions file or not.
  for v in "${DEFAULT_BRANCH_OFF_VARS[@]}"; do export "$v=off"; done
  rm -f "$WORK/python-started"
  PATH="$SPY:$PATH" run_hook git "$(event_bash 'git commit -m x' "$DBW/repo")" >/dev/null
  PATH="$SPY:$PATH" run_hook secret-write "$(event_file Write "$DBW/repo/a.txt")" >/dev/null
  started=""
  [ -f "$WORK/python-started" ] && started="$(tr '\n' ' ' < "$WORK/python-started")"
  [ "$result" -eq 0 ] && [ -n "$started" ] && { why="with every check off, these hooks still started Python: $started"; result=1; }
  for v in "${DEFAULT_BRANCH_OFF_VARS[@]}"; do unset "$v"; done
  unset AGENT_GUARDS_DEFAULT_BRANCH
  rm -f "$WORK/python-started"
  no_conventions
  return "$result"
}

docs_name_default_branch_line() {
  local f entries
  for f in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md; do
    grep -qF -- '`default-branch`' "$PLUGIN/$f" || { why="$f does not name the default-branch line"; return 1; }
  done
  entries="$(awk '/^## \[/{f=1; next} /^\[[^]]+\]: /{f=0} f && /^- /' "$PLUGIN/CHANGELOG.md")"
  case "$entries" in *'`default-branch`'*) ;; *) why="no section of the changelog names the default-branch line"; return 1 ;; esac
}

# A variable set earlier in the command, or before it, holds the target of the delete.
delete_variables_judged() {
  local c
  refuses_each delete 'x=~; rm -rf $x' 'X=$HOME rm -rf "$X"' 'd=/; rm -rf "$d"' 'HOME=/tmp/x rm -rf $HOME' || return 1
  c='x=build; rm -rf $x'
  passes delete "$(event_bash "$c")" "$c"
}

# A shell with no -c and no script file reads its commands from the pipe or the here-string.
delete_shell_input_judged() {
  local c
  refuses_each delete "echo 'rm -rf ~' | bash" "printf 'rm -rf /\\n' | sh" "bash <<< 'rm -rf ~'" "echo -n 'rm -rf ~' | bash" || return 1
  for c in "echo hello | bash -c 'cat'" "echo 'ls' | bash"; do
    passes delete "$(event_bash "$c")" "$c" || return 1
  done
}

docs_name_variables_and_shell_input() {
  local f entries w
  for f in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md; do
    for w in 'x=~; rm -rf $x' "echo 'rm -rf ~' | bash"; do
      grep -qF -- "$w" "$PLUGIN/$f" || { why="$f does not name $w"; return 1; }
    done
  done
  entries="$(awk '/^## \[/{f=1; next} /^\[[^]]+\]: /{f=0} f && /^- /' "$PLUGIN/CHANGELOG.md")"
  for w in 'x=~; rm -rf $x' "echo 'rm -rf ~' | bash"; do
    case "$entries" in *"$w"*) ;; *) why="no section of the changelog names $w"; return 1 ;; esac
  done
}

# passes_each <hook> <command>...: the hook prints nothing for each command, one per argument.
passes_each() {
  local hook="$1" c
  shift
  for c in "$@"; do
    passes "$hook" "$(event_bash "$c")" "$c" || return 1
  done
}

delete_hidden_forms_read() {
  refuses_each delete '{rm,-rf,~}' '{r,}m -rf ~' "eval \$'rm -rf ~'" 'rm${IFS}-rf${IFS}~' "bash -c 'rm\$IFS-rf\$IFS~'" || return 1
  passes_each delete 'rm -rf {build,dist}'
}

delete_parent_and_current_folder_read() {
  refuses_each delete 'rm -rf docs/../..' 'rm -rf ./..' 'rm -rf $(pwd)' 'rm -rf `pwd`' 'rm -rf "$PWD"' || return 1
  passes_each delete 'rm -rf docs/../build' 'rm -rf "$PWD/build"'
}

delete_xargs_input_read() {
  refuses_each delete 'echo ~ | xargs rm -rf' "printf '/\\n' | xargs rm -r" || return 1
  passes_each delete 'echo build | xargs rm -rf'
}

delete_credential_places_refused() {
  local failed=0
  refuses_each delete 'rm -rf ~/.aws' 'rm -rf ~/Library/Keychains' 'rm -f ~/.zshrc' 'mv ~/.aws /tmp/aws' \
    'rm -rf ~/Library' 'find ~/.aws -delete' || return 1
  passes_each delete 'rm -rf ~/Library/Caches/pip' || return 1
  # A place in secret-paths is kept from reads only, so clearing a file in it still passes.
  mkdir -p "$HOME/.config/agent-guards"
  printf '%s\n' '~/Downloads' > "$HOME/.config/agent-guards/secret-paths"
  passes_each delete 'rm -f ~/Downloads/old.zip' || failed=1
  rm -f "$HOME/.config/agent-guards/secret-paths"
  return "$failed"
}

delete_conversation_records_refused() {
  local r
  refuses_each delete 'rm -rf ~/.codex/sessions' 'rm -f ~/.codex/sessions/2026/07/27/rollout.jsonl' \
    'find ~/.codex/sessions/2026/07/27 -type f -delete' 'find ~/.codex/sessions -name '\''*.jsonl'\'' -exec rm {} +' \
    'mv ~/.codex/sessions /tmp/s' 'printf '\''%s\n'\'' ~/.codex/sessions/a.jsonl | xargs rm' \
    'rm -rf ~/.codex/archived_sessions' 'rm -rf ~/.claude/projects' 'rm -f ~/.claude/projects/p/s.jsonl' \
    'rm -rf ~/.codex' 'rm -rf ~/.claude' || return 1
  r="$(reason delete "$(event_bash 'rm -rf ~/.codex/sessions')")"
  case "$r" in *'conversation records'*) ;; *) why="the refusal does not call them conversation records"; return 1 ;; esac
  case "$r" in *'If you mean it, run it yourself in this conversation:'*) ;; *) why="the refusal does not tell the person to run it themselves"; return 1 ;; esac
}

delete_temp_folder_cleared_refused() {
  local r
  local -x TMPDIR="$T/tmpdir"
  mkdir -p "$TMPDIR"
  refuses_each delete 'rm -rf /tmp' 'rm -rf /tmp/*' 'rm -rf /private/tmp/*' 'rm -rf /var/tmp/*' \
    'rm -rf "$TMPDIR"' 'rm -rf "$TMPDIR"/*' 'rm -rf ${TMPDIR}/*' 'rm -rf /var/folders/ab/cd1234/T/*' \
    'find /tmp -mindepth 1 -delete' 'find "$TMPDIR" -type f -delete' || return 1
  r="$(reason delete "$(event_bash 'rm -rf /tmp/*')")"
  case "$r" in *'temporary folder'*) ;; *) why="the refusal does not call it a temporary folder"; return 1 ;; esac
  case "$r" in *'If you mean it, run it yourself in this conversation:'*) ;; *) why="the refusal does not tell the person to run it themselves"; return 1 ;; esac
}

delete_temp_entries_pass() {
  local -x TMPDIR="$T/tmpdir"
  mkdir -p "$TMPDIR"
  passes_each delete 'rm -rf /tmp/build-123' 'rm -f /tmp/a.txt' 'rm -rf "$TMPDIR/tmp.abc"' 'find /tmp/build-123 -delete'
}

delete_find_xargs_refused() {
  local r
  refuses_each delete 'find /private/tmp -type f | xargs rm -f' 'find /tmp -mindepth 1 -print0 | xargs -0 rm -rf' \
    'find ~/.codex/sessions -name '\''*.jsonl'\'' | xargs rm' || return 1
  r="$(reason delete "$(event_bash 'find ~/.codex/sessions -name '\''*.jsonl'\'' | xargs rm')")"
  case "$r" in *'conversation records'*) ;; *) why="the refusal does not call them conversation records"; return 1 ;; esac
  case "$r" in *'If you mean it, run it yourself in this conversation:'*) ;; *) why="the refusal does not tell the person to run it themselves"; return 1 ;; esac
}

delete_interpreter_records_refused() {
  local r
  refuses_each delete "python3 -c \"import shutil; shutil.rmtree('$HOME/.codex/sessions/2026')\"" \
    "node -e \"require('fs').rmSync('$HOME/.claude/projects', {recursive: true})\"" || return 1
  r="$(reason delete "$(event_bash "python3 -c \"import shutil; shutil.rmtree('$HOME/.codex/sessions/2026')\"")")"
  case "$r" in *'conversation records'*) ;; *) why="the refusal does not call them conversation records"; return 1 ;; esac
  case "$r" in *'If you mean it, run it yourself in this conversation:'*) ;; *) why="the refusal does not tell the person to run it themselves"; return 1 ;; esac
}

delete_named_find_and_reading_code_pass() {
  passes_each delete 'find /tmp/build-123 -type f | xargs rm -f' \
    "python3 -c \"import os; print(os.listdir('$HOME/.codex/sessions'))\""
}

delete_follows_cd() {
  local r
  mkdir -p "$HOME/.codex/sessions" "$HOME/.ssh"
  refuses_each delete 'cd ~/.codex/sessions && rm -rf 2026' 'cd ~/.ssh && rm id_ed25519' 'cd /tmp && rm -rf *' || {
    why="delete does not follow cd to the folder where the delete runs"
    return 1
  }
  r="$(reason delete "$(event_bash 'cd ~/.codex/sessions && rm -rf 2026')")"
  case "$r" in *'conversation records'*) ;; *) why="the refusal after cd does not call them conversation records"; return 1 ;; esac
  case "$r" in *'If you mean it, run it yourself in this conversation:'*) ;; *) why="the refusal after cd does not tell the person to run it themselves"; return 1 ;; esac
}

delete_record_overwrite_refused() {
  local r
  mkdir -p "$HOME/.codex/sessions"
  refuses_each delete 'echo x > ~/.codex/sessions/a.jsonl' 'cp /tmp/x ~/.codex/sessions/a.jsonl' || {
    why="delete does not refuse writing over the conversation records"
    return 1
  }
  r="$(reason delete "$(event_bash 'echo x > ~/.codex/sessions/a.jsonl')")"
  case "$r" in *'conversation records'*) ;; *) why="the overwrite refusal does not call them conversation records"; return 1 ;; esac
  case "$r" in *'If you mean it, run it yourself in this conversation:'*) ;; *) why="the overwrite refusal does not tell the person to run it themselves"; return 1 ;; esac
}

delete_cd_named_and_copy_out_pass() {
  mkdir -p "$HOME/.codex/sessions"
  passes_each delete 'cd /tmp/build-123 && rm -rf out' 'cat ~/.codex/sessions/a.jsonl > /tmp/copy.jsonl' || {
    why="delete refuses a named entry after cd or a copy out of the conversation records"
    return 1
  }
}

delete_find_exec_program_name_read() {
  local r
  mkdir -p "$HOME/.codex/sessions/2026"
  refuses_each delete 'find ~/.codex/sessions/2026 -type f -exec /bin/rm {} ;' \
    'find ~/.codex/sessions/2026 -type f -execdir /bin/rm {} +' || return 1
  r="$(reason delete "$(event_bash 'find ~/.codex/sessions/2026 -type f -exec /bin/rm {} ;')")"
  case "$r" in *'conversation records'*) ;; *) why="the find -exec refusal does not call them conversation records"; return 1 ;; esac
  case "$r" in *'If you mean it, run it yourself in this conversation:'*) ;; *) why="the find -exec refusal does not tell the person to run it themselves"; return 1 ;; esac
}

delete_sed_empty_suffix_record_refused() {
  local r
  mkdir -p "$HOME/.codex/sessions/2026"
  refuses_each delete "sed -i '' $HOME/.codex/sessions/2026/a.jsonl" || return 1
  r="$(reason delete "$(event_bash "sed -i '' $HOME/.codex/sessions/2026/a.jsonl")")"
  case "$r" in *'conversation records'*) ;; *) why="the sed -i refusal does not call them conversation records"; return 1 ;; esac
}

delete_here_document_read() {
  local c r
  mkdir -p "$HOME/.codex/sessions/2026"
  for c in $'bash <<EOF\nrm -rf ~/.codex/sessions/2026\nEOF' \
    $'bash <<\'EOF\'\nrm -rf ~/.codex/sessions/2026\nEOF' \
    $'bash <<-EOF\n\trm -rf ~/.codex/sessions/2026\n\tEOF' \
    $'bash << EOF\nrm -rf ~/.codex/sessions/2026\nEOF' \
    $'bash <<EOF\nrm -rf ~/.codex/sessions/2026' \
    $'git commit -m "$(cat <<\'EOF\'\nmsg\nEOF\n)" && bash <<EOF\nrm -rf ~/.codex/sessions/2026\nEOF'; do
    refuses delete "$(event_bash "$c")" "$c" || return 1
  done
  r="$(reason delete "$(event_bash $'bash <<EOF\nrm -rf ~/.codex/sessions/2026\nEOF')")"
  case "$r" in *'conversation records'*) ;; *) why="the here-document refusal does not call them conversation records"; return 1 ;; esac
}

delete_interpreter_record_write_refused() {
  local r
  mkdir -p "$HOME/.codex/sessions/2026"
  refuses_each delete "python3 -c \"open('$HOME/.codex/sessions/2026/a.jsonl','w').write('x')\"" \
    "perl -e \"unlink '$HOME/.codex/sessions/2026/a.jsonl'\"" \
    "ruby -e \"File.delete '$HOME/.codex/sessions/2026/a.jsonl'\"" || return 1
  r="$(reason delete "$(event_bash "python3 -c \"open('$HOME/.codex/sessions/2026/a.jsonl','w').write('x')\"")")"
  case "$r" in *'conversation records'*) ;; *) why="the interpreter write refusal does not call them conversation records"; return 1 ;; esac
  case "$r" in *'If you mean it, run it yourself in this conversation:'*) ;; *) why="the interpreter write refusal does not tell the person to run it themselves"; return 1 ;; esac
}

delete_reading_code_here_document_and_elsewhere_sed_pass() {
  mkdir -p "$HOME/.codex/sessions/2026"
  passes_each delete "python3 -c \"print('$HOME/.codex/sessions/2026/a.jsonl')\"" \
    "python3 -c \"open('$HOME/.codex/sessions/2026/a.jsonl').read()\"" \
    $'bash <<EOF\necho hi\nEOF' $'cat <<EOF\nrm -rf ~/.codex/sessions/2026\nEOF' \
    "sed -i '' /tmp/x.txt" || {
    why="delete refuses reading code, a printing here-document, or sed -i outside the conversation records"
    return 1
  }
}

docs_name_here_document_and_interpreter_write_refusals() {
  local f entries
  for f in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md; do
    grep -qF -- 'bash <<EOF' "$PLUGIN/$f" || { why="$f does not name bash <<EOF"; return 1; }
    grep -qF -- 'open(' "$PLUGIN/$f" || { why="$f does not name open("; return 1; }
  done
  grep -qF -- 'The body of a here-document is not read, even when it is fed to a shell' "$PLUGIN/docs/how-it-works.md" && {
    why='docs/how-it-works.md still says the body of a here-document is not read'
    return 1
  }
  grep -qF -- 'ksh' "$PLUGIN/docs/how-it-works.ja.md" || {
    why='docs/how-it-works.ja.md does not name the last shell whose here-document body is read'
    return 1
  }
  # Every section is read, so the release that moves the entries out of Unreleased keeps this check passing.
  entries="$(awk '/^## \[/{f=1; next} /^\[[^]]+\]: /{f=0} f && /^- /' "$PLUGIN/CHANGELOG.md")"
  case "$entries" in *'here-document'*) ;; *) why='no section of the changelog names here-document'; return 1 ;; esac
}

docs_name_cd_and_record_overwrite_refusals() {
  local f entries w
  local -a names=('cd ~/.codex/sessions' '> ~/.codex/sessions')
  for f in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md; do
    for w in "${names[@]}"; do
      grep -qF -- "$w" "$PLUGIN/$f" || { why="$f does not name $w"; return 1; }
    done
  done
  # Every section is read, so the release that moves the entries out of Unreleased keeps this check passing.
  entries="$(awk '/^## \[/{f=1; next} /^\[[^]]+\]: /{f=0} f && /^- /' "$PLUGIN/CHANGELOG.md")"
  case "$entries" in *'`cd`'*) ;; *) why='no section of the changelog names `cd`'; return 1 ;; esac
}

docs_name_temp_folder_refusal() {
  local f entries
  for f in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md; do
    grep -qF -- 'rm -rf /tmp/*' "$PLUGIN/$f" || { why="$f does not name rm -rf /tmp/*"; return 1; }
  done
  # Every section is read, so the release that moves the entries out of Unreleased keeps this check passing.
  entries="$(awk '/^## \[/{f=1; next} /^\[[^]]+\]: /{f=0} f && /^- /' "$PLUGIN/CHANGELOG.md")"
  printf '%s\n' "$entries" | grep -qF -- 'temporary folder' || { why="no section of the changelog names the temporary folder refusal"; return 1; }
}

docs_name_xargs_and_interpreter_refusals() {
  local f entries w
  local -a names=('xargs rm' 'shutil.rmtree')
  for f in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md; do
    for w in "${names[@]}"; do
      grep -qF -- "$w" "$PLUGIN/$f" || { why="$f does not name $w"; return 1; }
    done
  done
  # Every section is read, so the release that moves the entries out of Unreleased keeps this check passing.
  entries="$(awk '/^## \[/{f=1; next} /^\[[^]]+\]: /{f=0} f && /^- /' "$PLUGIN/CHANGELOG.md")"
  case "$entries" in *'xargs rm'*) ;; *) why="no section of the changelog names xargs rm"; return 1 ;; esac
}

delete_other_agent_places_pass() {
  passes_each delete 'rm -rf ~/.codex/log' 'rm -f ~/.codex/history.jsonl.bak' 'rm -rf ~/.claude/.context/tmp' \
    'rm -rf ~/.claude/plugins/cache/old' 'rm -rf ~/.codex/sessions-old' 'rm -rf ~/.claude/projects.bak'
}

docs_name_conversation_record_places() {
  local f w entries
  local -a names=('.codex/sessions' '.codex/archived_sessions' '.claude/projects')
  for f in docs/how-it-works.md docs/how-it-works.ja.md README.md README.ja.md; do
    for w in "${names[@]}"; do
      grep -qF -- "$w" "$PLUGIN/$f" || { why="$f does not name $w"; return 1; }
    done
  done
  # Every section is read, so the release that moves the entries out of Unreleased keeps this check passing.
  entries="$(awk '/^## \[/{f=1; next} /^\[[^]]+\]: /{f=0} f && /^- /' "$PLUGIN/CHANGELOG.md")"
  case "$entries" in *'.codex/sessions'*) ;; *) why="no section of the changelog names .codex/sessions"; return 1 ;; esac
}

# The places added to the built-in list, refused with no protected-paths file in the throwaway HOME.
delete_password_stores_and_login_items_refused() {
  refuses_each delete 'rm -rf ~/.password-store' 'rm -f ~/.password-store/mail.gpg' 'mv ~/.password-store /tmp/ps' \
    'rm -rf ~/.local/share/keyrings' 'rm -f ~/.local/share/keyrings/login.keyring' 'rm -rf ~/.local/share' \
    'rm -rf ~/Library/Application\ Support/Bitwarden' 'rm -f ~/Library/Application\ Support/Bitwarden/data.json' \
    'rm -rf ~/Library/Application\ Support/Bitwarden\ CLI' \
    'rm -f ~/Library/Application\ Support/Bitwarden\ CLI/data.json' \
    'rm -rf ~/.config/Bitwarden\ CLI' 'rm -f ~/.config/Bitwarden\ CLI/data.json' \
    'rm -rf ~/Library/Application\ Support/com.apple.TCC' \
    'rm -f ~/Library/Application\ Support/com.apple.TCC/TCC.db' \
    'rm -rf ~/Library/LaunchAgents' 'rm -f ~/Library/LaunchAgents/com.example.agent.plist'
}

delete_systemd_folder_refused() {
  refuses_each delete 'rm -rf ~/.config/systemd' 'rm -f ~/.config/systemd/user.conf' \
    'rm -f ~/.config/systemd/user/x.service'
}

delete_logout_files_refused() {
  refuses_each delete 'rm -f ~/.zlogout' 'rm -f ~/.bash_logout'
}

# The four places the decisions left out of the defaults stay deletable unless a user lists them.
delete_left_out_places_pass() {
  passes_each delete 'rm -f ~/.inputrc' 'rm -rf ~/Library/LaunchDaemons' 'rm -f ~/.crontab' 'rm -rf ~/.bitwarden'
}

# A place beside a built-in one, including a name that only starts with it, stays deletable.
delete_neighbours_of_built_in_places_pass() {
  passes_each delete 'rm -rf ~/Library/Application\ Support/SomeApp' 'rm -rf ~/.config/other' \
    'rm -rf ~/.local/share/other' 'rm -rf ~/.config/systemd.bak' 'rm -rf ~/Library/LaunchAgents.old' \
    'rm -f ~/.zlogout.bak'
}

docs_name_added_delete_places() {
  local f w
  local -a names=('.password-store' '.local/share/keyrings' 'Application Support/Bitwarden' 'Bitwarden CLI'
    'com.apple.TCC' 'Library/LaunchAgents' '.config/systemd' '.zlogout' '.bash_logout')
  for f in docs/how-it-works.md docs/how-it-works.ja.md; do
    for w in "${names[@]}"; do
      grep -qF -- "$w" "$PLUGIN/$f" || { why="$f does not name $w"; return 1; }
    done
  done
}

delete_system_places_refused() {
  refuses_each delete 'rm -rf /usr/local' 'rm -f /etc/hosts' 'rm -rf /Library/Fonts' 'rm -f /opt/homebrew/bin/tool' \
    'rm -rf /private/etc/ssh' 'rm -rf ~root' || return 1
  passes_each delete 'rm -rf /tmp/build' 'rm -rf /private/tmp/build' 'rm -rf /var/tmp/build' \
    'rm -rf /private/var/folders/ab/cd/T/build'
}

delete_other_homes_and_git_refused() {
  # The folders are joined here, so this file names no home folder of a real account.
  local users=/Users homes=/home
  refuses_each delete "rm -rf $users/someoneelse" "rm -rf $homes/someoneelse/x" 'rm -rf .git' 'rm -rf sub/.git' \
    'mv .git /tmp/g' || return 1
  passes_each delete 'rm -f .git/index.lock' 'rm -rf ~/build' 'rm -f .git' "rm -rf $users/Shared/tmpfiles"
}

docs_name_hidden_deletes_and_places() {
  local f entries w
  local -a names=('{rm,-rf,~}' 'rm -rf ~/.aws' 'rm -rf /usr/local' 'rm -rf /Users/<name>' 'rm -rf .git')
  for f in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md; do
    for w in "${names[@]}"; do
      grep -qF -- "$w" "$PLUGIN/$f" || { why="$f does not name $w"; return 1; }
    done
  done
  # Every section is read, so the release that moves the entries out of Unreleased keeps this check passing.
  entries="$(awk '/^## \[/{f=1; next} /^\[[^]]+\]: /{f=0} f && /^- /' "$PLUGIN/CHANGELOG.md")"
  for w in "${names[@]}"; do
    case "$entries" in *"$w"*) ;; *) why="no section of the changelog names $w"; return 1 ;; esac
  done
}

# Settings guard checks. settings_hook runs the hook even when its file is missing, so a missing hook
# fails each check on the behavior it describes instead of being skipped.
SETTINGS_OUTPUT=""
SETTINGS_STATUS=0
settings_data() { printf '%s/.local/share/agent-guards' "$HOME"; }
settings_user() { printf '%s\n' "$1" > "$HOME/.claude/settings.json"; }
settings_local() { printf '%s\n' "$1" > "$WORK/.claude/settings.local.json"; }
event_config() {
  jq -nc --arg s "$1" --arg p "$2" --arg id "${3:-s1}" --arg d "$WORK" \
    '{hook_event_name: "ConfigChange", source: $s, file_path: $p, session_id: $id, cwd: $d}'
}
event_start() { jq -nc --arg id "${1:-s1}" --arg d "$WORK" '{hook_event_name: "SessionStart", source: "startup", session_id: $id, cwd: $d}'; }
settings_hook() {
  SETTINGS_OUTPUT="$(cd "$WORK" && printf '%s' "$1" | bash "$HOOKS/settings.sh" 2>/dev/null)"
  SETTINGS_STATUS=$?
}
settings_reset() {
  rm -rf "$(settings_data)" "$HOME/.claude" "$WORK/.claude"
  mkdir -p "$HOME/.claude" "$WORK/.claude"
}
settings_copy_user() { settings_user "$1"; settings_hook "$(event_start)"; }
settings_change_user() { settings_user "$1"; settings_hook "$(event_config user_settings "$HOME/.claude/settings.json" "${2:-s1}")"; }
settings_refused() { [ "$SETTINGS_STATUS" -eq 2 ] || { why="settings hook exited $SETTINGS_STATUS, not 2"; return 1; }; }
settings_passes() { [ "$SETTINGS_STATUS" -eq 0 ] || { why="settings hook exited $SETTINGS_STATUS, not 0"; return 1; }; }

settings_disable_all_hooks_refused() {
  settings_reset; settings_copy_user '{}'; settings_change_user '{"disableAllHooks":true}'; settings_refused
}

settings_deny_or_ask_removed() {
  local kind result=0
  for kind in deny ask; do
    settings_reset; settings_copy_user "{\"permissions\":{\"$kind\":[\"Bash(rm *)\"]}}"
    settings_change_user '{}'
    settings_refused || { result=1; break; }
  done
  return "$result"
}

settings_hook_removed_or_changed() {
  settings_reset; settings_copy_user '{"hooks":{"PreToolUse":[{"hooks":[{"type":"command","command":"one"}]}]}}'
  settings_change_user '{}'; settings_refused || return 1
  settings_reset; settings_copy_user '{"hooks":{"PreToolUse":[{"hooks":[{"type":"command","command":"one"}]}]}}'
  settings_change_user '{"hooks":{"PreToolUse":[{"hooks":[{"type":"command","command":"two"}]}]}}'; settings_refused
}

settings_looser_permissions_refused() {
  local before after result=0
  while IFS=$'\t' read -r before after; do
    settings_reset; settings_copy_user "$before"; settings_change_user "$after"
    settings_refused || { result=1; break; }
  done <<'CASES'
{"permissions":{"defaultMode":"default"}}	{"permissions":{"defaultMode":"bypassPermissions"}}
{"sandbox":{"enabled":true}}	{"sandbox":{"enabled":false}}
{}	{"skipDangerousModePermissionPrompt":true}
{}	{"enableAllProjectMcpServers":true}
{"permissions":{"disableBypassPermissionsMode":"disable"}}	{"permissions":{}}
{}	{"permissions":{"allow":["Bash(*)"]}}
CASES
  return "$result"
}

settings_env_or_plugin_refused() {
  settings_reset; settings_copy_user '{}'; settings_change_user '{"env":{"AGENT_GUARDS_GIT":"off"}}'; settings_refused || return 1
  settings_reset; settings_copy_user '{}'; settings_change_user '{"enabledPlugins":{"agent-guards@agent-shuriken":false}}'; settings_refused
}

settings_stronger_changes_move_copy() {
  settings_reset; settings_copy_user '{}'; settings_change_user '{"permissions":{"deny":["Bash(rm *)"]}}'; settings_passes || return 1
  settings_change_user '{}'; settings_refused || return 1
  settings_reset; settings_copy_user '{}'; settings_change_user '{"statusLine":"x"}'; settings_passes || return 1
  settings_change_user '{"statusLine":"x","hooks":{"PreToolUse":[{"hooks":[{"type":"command","command":"added"}]}]}}'; settings_passes || return 1
  # A hook added to a group that already holds one, as a deploy does, is not a changed hook.
  settings_change_user '{"statusLine":"x","hooks":{"PreToolUse":[{"hooks":[{"type":"command","command":"added"},{"type":"command","command":"next"}]}]}}'; settings_passes
}

settings_never_rewrites_refused_file() {
  local saved="$T/settings-written.json"
  settings_reset; settings_copy_user '{}'; settings_user '{"disableAllHooks":true}'; cp "$HOME/.claude/settings.json" "$saved"
  settings_hook "$(event_config user_settings "$HOME/.claude/settings.json")"; settings_refused || return 1
  cmp -s "$saved" "$HOME/.claude/settings.json" || { why="the refused settings file was rewritten"; return 1; }
  settings_hook "$(event_config user_settings "$HOME/.claude/settings.json")"; settings_refused
}

settings_local_has_own_copy() {
  settings_reset; settings_user '{}'; settings_local '{"permissions":{"deny":["Bash(rm *)"]}}'
  settings_hook "$(event_start)"; settings_passes || return 1
  settings_local '{}'; settings_hook "$(event_config local_settings "$WORK/.claude/settings.local.json")"; settings_refused || return 1
  cmp -s <(printf '{}\n') "$HOME/.claude/settings.json" || { why="local settings changed user settings"; return 1; }
}

settings_ignores_other_sources() {
  local source path result=0
  for source in project_settings policy_settings skills; do
    path="$WORK/$source.json"
    settings_reset; printf '%s\n' '{"disableAllHooks":true}' > "$path"; settings_hook "$(event_config "$source" "$path")"
    [ "$SETTINGS_STATUS" -eq 0 ] && [ ! -e "$(settings_data)" ] || { why="$source was judged or recorded"; result=1; break; }
  done
  return "$result"
}

settings_notifies_next_tool_once() {
  local event out
  settings_reset; settings_copy_user '{}'; settings_change_user '{"disableAllHooks":true}' s1; settings_refused || return 1
  event="$(event_bash 'ls' | jq --arg id s1 '. + {session_id: $id}')"
  out="$(run_hook secret-read "$event")"
  printf '%s' "$out" | jq -e '.hookSpecificOutput.additionalContext | contains("disableAllHooks")' >/dev/null 2>&1 \
    || { why="first tool call did not name disableAllHooks"; return 1; }
  printf '%s' "$out" | jq -e '.hookSpecificOutput.permissionDecision? == "deny"' >/dev/null 2>&1 \
    && { why="first tool call denied"; return 1; }
  out="$(run_hook secret-read "$event")"
  if printf '%s' "$out" | jq -e '.hookSpecificOutput.additionalContext? != null' >/dev/null 2>&1; then
    why="second tool call repeated the notice"; return 1
  fi
}

settings_notice_stays_in_its_session() {
  local event notice out
  settings_reset; settings_copy_user '{}'; settings_change_user '{"disableAllHooks":true}' s1; settings_refused || return 1
  notice="$(settings_data)/settings-notices/s1.json"
  event="$(event_bash 'ls' | jq --arg id s2 '. + {session_id: $id}')"
  out="$(run_hook secret-read "$event")"
  if printf '%s' "$out" | jq -e '.hookSpecificOutput.additionalContext? != null' >/dev/null 2>&1; then
    why="another session received the notice"; return 1
  fi
  [ -f "$notice" ] || { why="another session deleted the notice"; return 1; }
  event="$(event_bash 'ls' | jq --arg id s1 '. + {session_id: $id}')"
  out="$(run_hook secret-read "$event")"
  printf '%s' "$out" | jq -e '.hookSpecificOutput.additionalContext | contains("disableAllHooks")' >/dev/null 2>&1 \
    || { why="the refused session did not receive its notice"; return 1; }
}

settings_start_notifies_new_session_once() {
  settings_reset; settings_copy_user '{}'; settings_user '{"disableAllHooks":true}'; settings_hook "$(event_start s2)"
  printf '%s' "$SETTINGS_OUTPUT" | jq -e '.hookSpecificOutput.additionalContext | contains("disableAllHooks")' >/dev/null 2>&1 || { why="new session did not name disableAllHooks"; return 1; }
  settings_hook "$(event_start s3)"; [ -z "$SETTINGS_OUTPUT" ] || { why="later session repeated the notice"; return 1; }
}

settings_first_copy_is_quiet() {
  settings_reset; settings_user '{}'; settings_hook "$(event_start)"; settings_passes || return 1
  [ -z "$SETTINGS_OUTPUT" ] && [ -n "$(find "$(settings_data)" -type f -print -quit 2>/dev/null)" ] || { why="first copy was noisy or missing"; return 1; }
}

settings_data_is_private() {
  local path mode
  settings_reset; settings_copy_user '{}'; settings_passes || return 1
  while IFS= read -r path; do mode="$(stat -f %Lp "$path" 2>/dev/null || stat -c %a "$path")"; [ "$mode" = 700 ] || { why="folder $path has mode $mode"; return 1; }; done < <(find "$(settings_data)" -type d)
  while IFS= read -r path; do mode="$(stat -f %Lp "$path" 2>/dev/null || stat -c %a "$path")"; [ "$mode" = 600 ] || { why="file $path has mode $mode"; return 1; }; done < <(find "$(settings_data)" -type f)
}

settings_turns_off_alone() {
  # The copy is taken while the guard is off too, so an off guard leaves the data folder absent.
  settings_reset; export AGENT_GUARDS_SETTINGS=off
  settings_copy_user '{}'; settings_change_user '{"disableAllHooks":true}'; unset AGENT_GUARDS_SETTINGS
  settings_passes && [ ! -e "$(settings_data)" ] || { why="settings guard did not stay off"; return 1; }
  refuses secret-read "$(event_bash 'cat .env')" '.env while settings guard is off'
}

settings_codex_does_nothing() {
  local event notice out status
  settings_reset; settings_user '{}'; event="$(event_start)"
  out="$(cd "$WORK" && printf '%s' "$event" | PLUGIN_ROOT="$PLUGIN" bash "$HOOKS/settings.sh" 2>/dev/null)"
  status=$?
  [ "$status" -eq 0 ] || { why="settings hook exited $status for Codex"; return 1; }
  [ -z "$out" ] || { why="settings hook printed output for Codex"; return 1; }
  [ ! -e "$(settings_data)" ] || { why="settings hook took a copy for Codex"; return 1; }

  settings_copy_user '{}'; settings_change_user '{"disableAllHooks":true}' s1; settings_refused || return 1
  notice="$(settings_data)/settings-notices/s1.json"
  event="$(event_bash 'ls' | jq --arg id s1 '. + {session_id: $id}')"
  out="$(cd "$WORK" && printf '%s' "$event" | PLUGIN_ROOT="$PLUGIN" bash "$HOOKS/secret-read.sh" 2>/dev/null)"
  if printf '%s' "$out" | jq -e '.hookSpecificOutput.additionalContext? != null' >/dev/null 2>&1; then
    why="a Codex hook delivered the notice"; return 1
  fi
  [ -f "$notice" ] || { why="a Codex hook deleted the notice"; return 1; }
}

docs_name_settings_guard() {
  local file word
  for file in "$PLUGIN/README.md" "$PLUGIN/README.ja.md" "$PLUGIN/docs/how-it-works.md" "$PLUGIN/docs/how-it-works.ja.md"; do
    for word in ConfigChange SessionStart AGENT_GUARDS_SETTINGS; do grep -qF "$word" "$file" || { why="$file does not name $word"; return 1; }; done
    ! grep -qF 'codex-hooks.json' "$file" || { why="$file names codex-hooks.json"; return 1; }
  done
  for file in README.md docs/how-it-works.md; do
    grep -qF 'does nothing in Codex' "$PLUGIN/$file" || { why="$file does not say the settings guard does nothing in Codex"; return 1; }
  done
  for file in README.ja.md docs/how-it-works.ja.md; do
    python3 -I -c 'import sys; sys.exit(0 if "Codex\u3067\u306f\u4f55\u3082\u3057\u307e\u305b\u3093" in open(sys.argv[1], encoding="utf-8").read() else 1)' \
      "$PLUGIN/$file" || { why="$file does not say the settings guard does nothing in Codex"; return 1; }
  done
  awk '/^## / { seen=1 } seen && /ConfigChange/ { found=1 } END { exit !found }' "$PLUGIN/CHANGELOG.md" || { why="CHANGELOG.md does not name ConfigChange"; return 1; }
}

check "secret read refuses .env and key files in a shell command" secret_shell_refused
check "secret read refuses .env and key files in the Read tool" secret_read_tool_refused
check "secret read allows .env.example and ordinary files" secret_ordinary_allowed
check "secret read refuses app data and conversation records" secret_app_data_refused
check "secret read allows Documents, Downloads, and Pictures by default" secret_personal_folders_allowed
check "secret-paths adds places to refuse reading" secret_paths_listed
check "secret read refuses a target it cannot tell" secret_unknown_target_refused
check "secret read refuses a read joined after op document create" secret_read_after_op_refused
check "secret write refuses writes to .env and key files in a shell command" secret_write_shell_refused
check "secret write refuses .env and key files in the file tools" secret_write_tools_refused
check "secret write refuses a Codex patch that writes a secret file" secret_write_patch_refused
check "secret write allows .env.example and ordinary files" secret_write_ordinary_allowed
check "secret-paths adds places to refuse writing" secret_paths_write_listed
check "1Password refuses op commands that can print a value" onepassword_value_refused
check "1Password allows op commands that print no value" onepassword_safe_allowed
check "outbound refuses a body holding a key without showing it" outbound_body_key_refused
check "outbound refuses a commit whose staged change holds a key" outbound_commit_key_refused
check "outbound refuses a body it cannot read and shows --body-file" outbound_unreadable_body_refused
check "outbound allows text without keys" outbound_clean_allowed
check "git refuses force push, hard reset, skipped checks, and discarded changes with a ! command" git_dangerous_refused
check "git allows ordinary commands" git_ordinary_allowed
check "delete refuses broad deletes with a ! command" delete_broad_refused
check "delete allows a named folder" delete_named_allowed
check "delete refuses chmod -R on the root, the home folder, and protected places" delete_chmod_refused
check "delete allows chmod -R on a named folder" delete_chmod_named_allowed
check "protected-paths adds places to refuse deleting" protected_paths_listed
check "delete refuses copying and linking into a protected place" delete_copy_into_protected
check "delete refuses tee, dd, and redirects into a protected place" delete_write_into_protected
check "delete refuses mv into a protected place" delete_mv_into_protected
check "delete refuses git rm of a protected place" delete_git_rm_protected
check "the docs say protected places refuse overwriting and git rm" docs_protected_overwrite
check "delete lets commands read from a protected place" delete_reads_protected
check "delete leaves Write and Edit in a protected place to the agent" delete_leaves_file_tools
check "1Password refuses op behind a wrapper option that takes a value" onepassword_wrapped_refused
check "git and delete refuse their commands behind a wrapper option that takes a value" git_delete_wrapped_refused
check "secret read and write refuse secret files behind a wrapper option that takes a value" secret_wrapped_refused
check "the hooks judge the command xargs runs" xargs_command_judged
check "the hooks judge the command after find -exec" find_exec_judged
check "the hooks judge the command watch runs" watch_command_judged
check "the hooks judge the command in the string of env -S" env_split_string_judged
check "the hooks allow ordinary commands behind wrappers and runners" wrapped_ordinary_allowed
check "how-it-works says the hooks read the commands behind wrappers and runners" docs_name_runners
check "the changelog names the commands behind wrappers and runners" changelog_names_runners
check "the changelog check finds released entries below a newer Unreleased entry" changelog_check_reads_below_unreleased
check "each hook turns off with its own variable" turn_off_one_hook
check "records are off by default and on with a variable" records_off_by_default
check "both manifests declare the same hooks" manifests_declare_hooks
check "the README and how-it-works name every hook variable" docs_name_variables
check "the changelog names the new refusals" changelog_names_refusals
check "the changelog check reads the newest release when Unreleased is empty" changelog_check_reads_release
check "the repository rules allow hooks only in plugins without skills" repository_rules_allow_hook_plugins
check "hard links: a write to a file with a second name is refused" hard_link_write_refused
check "hard links: a write to a file with one name passes" hard_link_one_name_passes
check "startup keys: a key written into a shell startup file is refused" startup_key_refused
check "startup keys: a startup file without a key passes" startup_without_key_passes
check "system commands are refused with a ! command" system_commands_refused
check "system command names as arguments and other osascript pass" system_args_pass
check "process check refuses PID 1, 0, and negative PIDs with a ! command" processes_pid_refused
check "process check refuses system processes found by ps and pgrep" processes_system_refused
check "process check refuses targets from a variable or a command substitution" processes_unreadable_refused
check "process check refuses pkill and killall that select only by user" processes_user_only_refused
check "process check lets ordinary kill, pkill, and killall through" processes_ordinary_pass
check "process check reads redirects as redirects, not targets" processes_redirects_pass
check "process check refuses PID 1 with a redirect" processes_redirect_pid1_refused
check "process check refuses a kill whose later signal word overrides signal 0" processes_signal_override_refused
check "process check passes a signal 0 probe of any target" processes_probe_pass
check "process check refuses ending a terminal app" processes_terminal_refused
check "the docs name the terminal apps and the probe" docs_name_terminal_probe
check "delete refuses a broad delete hidden in a compound body or a substitution" parser_hidden_delete_refused
check "process check refuses PID 1 hidden in a compound body or a backtick" parser_hidden_kill_refused
check "git refuses a destructive command hidden in a compound body or a substitution" parser_hidden_git_refused
check "secret-read refuses a key read hidden in a compound body or a substitution" parser_hidden_secret_refused
check "single-quoted command text passes every hook" parser_single_quotes_pass
check "the docs name the compound bodies and the substitutions" docs_name_hidden_places
check "AGENT_GUARDS_PROCESSES=off turns only the process check off" processes_turn_off
check "the docs name the process check and the commands it runs" docs_name_processes
check "chain sends to a target that is not local are refused" chain_remote_refused
check "chain sends to local targets and chain reads pass" chain_local_pass
check "sends to repositories of other owners are refused with a ! command" other_repos_refused
check "sends to listed owners and reads pass" other_repos_listed_pass
check "without own-owners no send is refused for its destination" other_repos_without_list_pass
check "each moved check turns off with its own variable" moved_checks_turn_off
check "the hooks file declares eight hook commands" hooks_file_eight
check "the README and how-it-works name every moved check variable" docs_name_moved_variables
check "the changelog names the moved checks" changelog_names_moved_checks
check "the runner changelog check reads below a newer Unreleased entry" runner_changelog_below_unreleased
check "default branch refuses edits of files git does not ignore" default_branch_edits_refused
check "default branch passes edits on other branches, ignored files, and outside repositories" default_branch_edits_elsewhere_pass
check "default branch refuses add, commit, push, merge, and rebase on the default branch" default_branch_commands_refused
check "default branch passes commands on other branches and tag pushes" default_branch_commands_elsewhere_pass
check "default branch refuses a repository path it cannot read" default_branch_unreadable_refused
check "default branch passes repositories listed in default-branch-repos" default_branch_listed_pass
check "default branch checks wait until turned on" default_branch_off_by_default
check "git refuses a push that deletes the remote default branch" push_delete_default_refused
check "git passes a push that deletes another remote branch" push_delete_other_pass
check "git passes force deleting a merged or pushed branch" force_delete_kept_pass
check "branch delete asks before a force delete that would lose commits" branch_delete_asks_before_losing_commits
check "branch delete asks under bypassPermissions too" branch_delete_asks_under_bypass_permissions
check "branch delete refuses in Codex a force delete that would lose commits" branch_delete_refuses_losing_commits_in_codex
check "branch delete judges every force delete form" branch_delete_judges_every_force_form
check "branch delete passes a branch reachable from the default branch" branch_delete_passes_reachable_branch
check "branch delete passes a squash merged branch" branch_delete_passes_squash_merged_branch
check "branch delete passes a branch pushed to a remote" branch_delete_passes_pushed_branch
check "branch delete asks when it cannot tell" branch_delete_asks_when_uncertain
check "branch delete names every branch that would lose commits and no other" branch_delete_names_every_losing_branch
check "branch delete passes the soft delete" branch_delete_passes_soft_delete
check "branch delete turns off with the git variable" branch_delete_turns_off_with_git_variable
check "the docs and changelog name the branch delete check" docs_and_changelog_name_branch_delete_check
check "the default branch and delete checks follow their variables" default_branch_variables
check "the docs name the default branch checks and default-branch-repos" docs_name_default_branch
check "the changelog names the default branch checks" changelog_names_default_branch
check "conventions refuse installs by other package managers" package_manager_refused
check "conventions pass scripts, runners, and the chosen package manager" package_manager_others_pass
check "conventions refuse pnpm when another package manager is chosen" package_manager_pnpm_refused
check "conventions refuse commit subjects without a listed prefix" commit_subject_refused
check "conventions pass commit subjects with a prefix and commits in other owners' repositories" commit_subject_others_pass
check "conventions refuse issue and pull request titles without a listed prefix" title_prefixes_refused
check "conventions refuse gh api titles without a listed prefix" title_prefixes_api_refused
check "conventions pass titles with a prefix, titles not given, and other owners' repositories" title_prefixes_others_pass
check "conventions read a quoted prefix as one prefix" title_prefixes_quoted
check "title-rejects refuses a matching title with the line's reason" title_rejects_refused
check "title-rejects checks every command title-prefixes reads" title_rejects_every_command_refused
check "title-rejects passes other titles, titles not given, and other owners' repositories" title_rejects_others_pass
check "title-rejects reads each line as its own rule" title_rejects_each_line
check "title-rejects matches Japanese ranges in any locale" title_rejects_japanese_locale
check "title-rejects searches the whole title" title_rejects_searches_whole_title
check "title-rejects skips a pattern that does not compile" title_rejects_skips_broken_pattern
check "title-rejects without a reason quotes the pattern" title_rejects_without_reason_quotes_pattern
check "title-rejects turns off with its own variable" title_rejects_turns_off
check "the docs and changelog name the title-rejects line" docs_name_title_rejects
check "conventions refuse writes to CI files and git hook managers" ci_refused
check "conventions pass CI deletes, other files, and other owners' repositories" ci_others_pass
check "without conventions nothing is refused for a convention" conventions_without_file_pass
check "each convention check turns off with its own variable" convention_variables
check "the docs name the convention checks" docs_name_conventions
check "the changelog names the convention checks" changelog_names_conventions
check "no-new-deps refuses commands that add a dependency in a named repository" no_new_deps_refused
check "no-new-deps lets installs of listed dependencies pass" no_new_deps_installs_pass
check "no-new-deps lets other repositories add dependencies" no_new_deps_other_repos_pass
check "no-new-deps without names holds wherever the conventions hold" no_new_deps_without_names
check "no-new-deps refuses writes of files that add a dependency" no_new_deps_writes_refused
check "no-new-deps lets writes that mention an install pass" no_new_deps_mentions_pass
check "no-new-deps refusal says to ask the owner" no_new_deps_refusal_asks_owner
check "no-new-deps turns off with its variable" no_new_deps_turns_off
check "the docs and the changelog describe no-new-deps" docs_name_no_new_deps
check "the default-branch line turns the default branch checks on" default_branch_line_turns_on
check "the off variable wins over the default-branch line" default_branch_off_wins
check "the docs and the changelog name the default-branch line" docs_name_default_branch_line
check "delete reads variables set in the same command" delete_variables_judged
check "delete reads the text fed to a shell" delete_shell_input_judged
check "the docs and the changelog name variables and text fed to a shell" docs_name_variables_and_shell_input
check "delete reads brace expansion, dollar-quoted strings, and IFS" delete_hidden_forms_read
check "delete resolves parent steps and the current folder written as a substitution" delete_parent_and_current_folder_read
check "delete reads the targets echo and printf pipe into xargs" delete_xargs_input_read
check "delete refuses credential places and startup files" delete_credential_places_refused
check "delete refuses the conversation records of Claude Code and Codex" delete_conversation_records_refused
check "delete refuses clearing a whole temporary folder" delete_temp_folder_cleared_refused
check "delete lets named entries of a temporary folder through" delete_temp_entries_pass
check "docs name the temporary folder refusal" docs_name_temp_folder_refusal
check "delete refuses find piped to xargs rm at a refused place" delete_find_xargs_refused
check "delete refuses interpreter code that deletes the conversation records" delete_interpreter_records_refused
check "delete lets find of a named entry and reading code through" delete_named_find_and_reading_code_pass
check "docs name the xargs and interpreter refusals" docs_name_xargs_and_interpreter_refusals
check "delete follows cd to the folder a delete runs in" delete_follows_cd
check "delete refuses writing over the conversation records" delete_record_overwrite_refused
check "delete lets a delete after cd into a named entry and a copy out of the records through" delete_cd_named_and_copy_out_pass
check "docs name the cd and record overwrite refusals" docs_name_cd_and_record_overwrite_refusals
check "delete reads find -exec by the base name of the program" delete_find_exec_program_name_read
check "delete refuses sed -i with an empty suffix on a record" delete_sed_empty_suffix_record_refused
check "delete reads a here-document fed to a shell" delete_here_document_read
check "delete refuses interpreter code that writes over a record or deletes one without parentheses" delete_interpreter_record_write_refused
check "delete lets reading code, a printing here-document, and sed -i elsewhere through" delete_reading_code_here_document_and_elsewhere_sed_pass
check "docs name the here-document and interpreter write refusals" docs_name_here_document_and_interpreter_write_refusals
check "delete lets other places of the agents' folders through" delete_other_agent_places_pass
check "docs name the conversation record places" docs_name_conversation_record_places
check "delete refuses password stores, login items, and the privacy record" delete_password_stores_and_login_items_refused
check "delete refuses the systemd folder" delete_systemd_folder_refused
check "delete refuses the logout files" delete_logout_files_refused
check "delete lets the places left out of the defaults through" delete_left_out_places_pass
check "delete lets neighbours of the built-in places through" delete_neighbours_of_built_in_places_pass
check "docs name the added delete places" docs_name_added_delete_places
check "delete refuses places inside system folders" delete_system_places_refused
check "delete refuses other users' homes and git folders" delete_other_homes_and_git_refused
check "the docs and the changelog name the hidden deletes and the protected places" docs_name_hidden_deletes_and_places
check "settings guard refuses disableAllHooks set during a session" settings_disable_all_hooks_refused
check "settings guard refuses a deny or ask rule removed since the copy" settings_deny_or_ask_removed
check "settings guard refuses a hook removed or changed since the copy" settings_hook_removed_or_changed
check "settings guard refuses looser permission modes, sandbox keys, and broad allow rules" settings_looser_permissions_refused
check "settings guard refuses turning agent-guards off through env or enabledPlugins" settings_env_or_plugin_refused
check "settings guard passes stronger or unrelated changes and moves the copy forward" settings_stronger_changes_move_copy
check "settings guard writes no settings file when it refuses" settings_never_rewrites_refused_file
check "settings guard judges the local settings against their own copy" settings_local_has_own_copy
check "settings guard leaves project settings, policy settings, and skills alone" settings_ignores_other_sources
check "settings guard tells the next tool call which keys it refused, once" settings_notifies_next_tool_once
check "settings guard tells a notice only to the session it was refused in" settings_notice_stays_in_its_session
check "settings guard tells a new session the keys weakened since the last copy" settings_start_notifies_new_session_once
check "settings guard takes a first copy without a notice" settings_first_copy_is_quiet
check "settings guard keeps its copies readable only by the user" settings_data_is_private
check "settings guard turns off with its own variable" settings_turns_off_alone
check "settings guard does nothing when Codex starts it" settings_codex_does_nothing
check "the docs and changelog name the settings guard" docs_name_settings_guard

printf '%d passed, %d failed\n' "$PASS" "$FAIL"
printf 'checks: %d\n' "$((PASS + FAIL))"
[ "$FAIL" -eq 0 ]

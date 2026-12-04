#!/usr/bin/env python3
"""The blocking hooks of agent-guards and the checks each runs.

Claude Code and Codex start a hook for each PreToolUse event and pass the event as JSON on standard
input. A hook prints a deny decision when it refuses the tool call. It may also print a one-use
settings notice, but it never approves a call that the agent's own permission rules would ask about.

    agent_guards.py secret-read | secret-write | onepassword | outbound | git | delete | settings

A hook runs one or more checks, and each check turns off with its own environment variable set to
`off`, except the default branch checks, which wait until AGENT_GUARDS_DEFAULT_BRANCH is `on`. The
convention checks do nothing until the user writes their choices in the conventions file. The
checks of a hook share one process, so a check added to a hook starts no new process on a
call. With AGENT_GUARDS_RECORD=on, each refusal adds one line (time, hook, kind) to refusals.log in
the data folder; the line never holds the command or a value.
"""

import fnmatch
import hashlib
import json
import os
import pwd
import re
import shlex
import stat
import subprocess
import sys
import tempfile
import time
from urllib.parse import urlsplit

# The variable that turns off the first check of each hook. CHECKS, at the end of the file, lists
# every check of each hook with its variable.
OFF_VARS = {
    "secret-read": "AGENT_GUARDS_SECRET_READ",
    "secret-write": "AGENT_GUARDS_SECRET_WRITE",
    "onepassword": "AGENT_GUARDS_ONEPASSWORD",
    "outbound": "AGENT_GUARDS_OUTBOUND",
    "git": "AGENT_GUARDS_GIT",
    "delete": "AGENT_GUARDS_DELETE",
    "settings": "AGENT_GUARDS_SETTINGS",
}


class Refusal(Exception):
    def __init__(self, kind, reason):
        super().__init__(reason)
        self.kind = kind
        self.reason = reason


class Ask(Exception):
    def __init__(self, kind, reason):
        super().__init__(reason)
        self.kind = kind
        self.reason = reason


def home():
    return os.environ.get("HOME") or os.path.expanduser("~")


def config_file(name):
    base = os.environ.get("XDG_CONFIG_HOME") or os.path.join(home(), ".config")
    return os.path.join(base, "agent-guards", name)


def record(hook, kind):
    if os.environ.get("AGENT_GUARDS_RECORD", "").lower() != "on":
        return
    folder = settings_folder()
    try:
        os.makedirs(folder, mode=0o700, exist_ok=True)
        with open(os.path.join(folder, "refusals.log"), "a", encoding="utf-8") as f:
            f.write(f"{time.strftime('%Y-%m-%dT%H:%M:%S%z')}\t{hook}\t{kind}\n")
    except OSError:
        pass


def deny(hook, reason, additional_context=None):
    output = {
        "hookEventName": "PreToolUse",
        "permissionDecision": "deny",
        "permissionDecisionReason": f"agent-guards ({hook}): {reason}",
    }
    if additional_context:
        output["additionalContext"] = additional_context
    print(json.dumps({"hookSpecificOutput": output}))


def ask(hook, reason, additional_context=None):
    output = {
        "hookEventName": "PreToolUse",
        "permissionDecision": "ask",
        "permissionDecisionReason": f"agent-guards ({hook}): {reason}",
    }
    if additional_context:
        output["additionalContext"] = additional_context
    print(json.dumps({"hookSpecificOutput": output}))


def list_entries(name):
    """Lines of a list file in ~/.config/agent-guards/, without blanks and # comments."""
    try:
        with open(config_file(name), encoding="utf-8") as f:
            lines = f.read().splitlines()
    except OSError:
        return []
    out = []
    for line in lines:
        line = line.strip()
        if not line or line.startswith("#"):
            continue
        if line == "~" or line.startswith("~/"):
            line = home() + line[1:]
        out.append(line.rstrip("/") or "/")
    return out


def listed(path, name):
    """Whether an absolute path is one of the places in a list file, or inside one."""
    for entry in list_entries(name):
        if "/" not in entry:
            if fnmatch.fnmatch(os.path.basename(path), entry):
                return True
        elif path == entry or path.startswith(entry + "/") or fnmatch.fnmatch(path, entry) \
                or fnmatch.fnmatch(path, entry + "/*"):
            return True
    return False


# ---------------------------------------------------------------------------------------------
# Reading the command

def command_text(event):
    command = (event.get("tool_input") or {}).get("command", "")
    if isinstance(command, list):
        # Codex can pass the shell's argv, such as ["bash", "-lc", "<script>"].
        if len(command) >= 3 and os.path.basename(str(command[0])) in SHELLS and command[1] in ("-c", "-lc", "-ic"):
            return str(command[2])
        return shlex.join(str(c) for c in command)
    return str(command or "")


SHELLS = {"bash", "sh", "zsh", "dash", "ksh"}
OPERATORS = {";", "&&", "||", "|", "|&", "&", "(", ")", ";;", "{", "}"}
# Commands that run the command after their options, and their options that take the next word as
# their value. An option written with its value in the same word (`-n10`, `--user=root`) is one word.
WRAPPERS = {
    "sudo": {"-u", "-g", "-h", "-p", "-C", "-D", "-R", "-T", "-U", "-r", "-t", "--user", "--group", "--host",
             "--prompt", "--close-from", "--chdir", "--chroot", "--command-timeout", "--other-user", "--role",
             "--type"},
    "doas": {"-u", "-C"},
    "exec": {"-a"},
    "time": {"-o", "-f", "--output", "--format"},
    "nice": {"-n", "--adjustment"},
    "env": {"-u", "-C", "--unset", "--chdir"},
    "timeout": {"-s", "-k", "--signal", "--kill-after"},
    "command": set(),
    "builtin": set(),
    "nohup": set(),
}
# Commands that run other commands, with the options that take a value. `find` runs the words after
# each of FIND_EXEC, up to `;` or a `+` after `{}`.
RUNNERS = {
    "xargs": {"-a", "-d", "-E", "-I", "-J", "-L", "-n", "-P", "-R", "-s", "-S", "--arg-file", "--delimiter",
              "--max-args", "--max-chars", "--max-lines", "--max-procs", "--process-slot-var"},
    "watch": {"-n", "-q", "--interval", "--equexit"},
}
FIND_EXEC = {"-exec", "-execdir", "-ok", "-okdir"}
ASSIGNMENT = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*=")
# Shell words that run the command written after them, so the command of a part is the word after.
SHELL_KEYWORDS = {"if", "then", "else", "elif", "do", "while", "until", "!", "coproc"}


def heredoc_shell(prefix):
    """Whether the first command word before a here-document is a shell reading standard input."""
    lexer = shlex.shlex(prefix, posix=True)
    lexer.whitespace_split = True
    lexer.commenters = "#"
    try:
        words = list(lexer)
    except ValueError:
        return False
    while words and ASSIGNMENT.match(words[0]):
        words.pop(0)
    return (bool(words) and os.path.basename(words[0]) in SHELLS
            and not any(word in ("-c", "-lc", "-ic") for word in words[1:]))


def strip_heredocs(text, bodies=None):
    """Removes the bodies of here-documents opened outside quotes; quoted ones stay in the text."""
    out, i, n = [], 0, len(text)
    quote = None
    pending = []
    command_start = 0
    while i < n:
        c = text[i]
        if quote:
            out.append(c)
            if c == "\\" and quote == '"' and i + 1 < n:
                out.append(text[i + 1])
                i += 2
                continue
            if c == quote:
                quote = None
            i += 1
            continue
        if c in ("'", '"'):
            quote = c
            out.append(c)
            i += 1
            continue
        if c == "\\" and i + 1 < n:
            out.append(text[i:i + 2])
            i += 2
            continue
        if text.startswith("<<", i) and not text.startswith("<<<", i):
            m = re.match(r"<<(-?)\s*(['\"]?)([A-Za-z_][A-Za-z0-9_]*)\2", text[i:])
            if m:
                collect = bodies is not None and heredoc_shell(text[command_start:i])
                pending.append((m.group(3), m.group(1) == "-", collect))
                out.append(text[i:i + m.end()])
                i += m.end()
                continue
        if c == "\n" and pending:
            out.append("\n")
            i += 1
            for word, tabs, collect in pending:
                body = []
                while i < n:
                    end = text.find("\n", i)
                    end = n if end < 0 else end
                    line = text[i:end]
                    i = end + 1
                    if (line.lstrip("\t") if tabs else line) == word:
                        break
                    body.append(line)
                if collect:
                    bodies.append("\n".join(body))
            pending = []
            command_start = i
            continue
        if c in ";&|(`\n":
            command_start = i + 1
        out.append(c)
        i += 1
    return "".join(out)


def unquoted_newlines_to_semicolons(text):
    out, quote, i = [], None, 0
    while i < len(text):
        c = text[i]
        if quote:
            if c == "\\" and quote == '"' and i + 1 < len(text):
                out.append(text[i:i + 2])
                i += 2
                continue
            if c == quote:
                quote = None
        elif c in ("'", '"'):
            quote = c
        elif c == "\\" and i + 1 < len(text):
            if text[i + 1] == "\n":
                i += 2
                continue
            out.append(text[i:i + 2])
            i += 2
            continue
        elif c == "\n":
            c = ";"
        out.append(c)
        i += 1
    return "".join(out)


ANSI_C_ESCAPES = {"n": "\n", "t": "\t", "r": "\r", "a": "\a", "b": "\b", "e": "\x1b", "E": "\x1b", "f": "\f",
                  "v": "\v", "\\": "\\", "'": "'", '"': '"', "?": "?"}


def dollar_quotes(text):
    """The text with each `$'...'` string outside other quotes written as a plain single-quoted string
    holding what bash makes of its escapes, so `eval $'rm -rf ~'` is read as `eval 'rm -rf ~'`."""
    out, quote, i = [], None, 0
    while i < len(text):
        c = text[i]
        if quote:
            if c == "\\" and quote == '"' and i + 1 < len(text):
                out.append(text[i:i + 2])
                i += 2
                continue
            if c == quote:
                quote = None
            out.append(c)
            i += 1
            continue
        if c == "\\" and i + 1 < len(text):
            out.append(text[i:i + 2])
            i += 2
            continue
        if c in ("'", '"'):
            quote = c
            out.append(c)
            i += 1
            continue
        if text.startswith("$'", i):
            j, value = i + 2, []
            while j < len(text) and text[j] != "'":
                if text[j] == "\\" and j + 1 < len(text):
                    e = text[j + 1]
                    m = re.match(r"x([0-9A-Fa-f]{1,2})|u([0-9A-Fa-f]{1,4})|U([0-9A-Fa-f]{1,8})|([0-7]{1,3})", text[j + 1:])
                    if e in ANSI_C_ESCAPES:
                        value.append(ANSI_C_ESCAPES[e])
                        j += 2
                    elif m:
                        digits = next(g for g in m.groups() if g)
                        value.append(chr(int(digits, 8 if m.group(4) else 16) % 0x110000))
                        j += 1 + len(m.group(0))
                    else:
                        value.append(text[j:j + 2])
                        j += 2
                    continue
                value.append(text[j])
                j += 1
            out.append("'" + "".join(value).replace("'", "'\\''") + "'")
            i = j + 1
            continue
        out.append(c)
        i += 1
    return "".join(out)


HEREDOC_OPEN = re.compile(r"<<(-?)\s*(['\"]?)([A-Za-z_][A-Za-z0-9_]*)\2")


def skip_heredoc_bodies(text, i, pending):
    """The index after the here-document bodies that start at text[i], the line after their `<<WORD`."""
    n = len(text)
    for word, tabs in pending:
        while i < n:
            end = text.find("\n", i)
            end = n if end < 0 else end
            line = text[i:end]
            i = end + 1
            if (line.lstrip("\t") if tabs else line) == word:
                break
    return i


def close_paren(text, i):
    """The index of the `)` that closes the substitution whose text starts at text[i], or the end of the
    text when none does. Quotes, nested parentheses, comments, and here-document bodies are skipped."""
    n, depth, quote, pending = len(text), 1, None, []
    while i < n:
        c = text[i]
        if quote == "'":
            quote = None if c == "'" else quote
            i += 1
            continue
        if c == "\\":
            i += 2
            continue
        if quote == '"':
            quote = None if c == '"' else quote
            i += 1
            continue
        if c in ("'", '"'):
            quote = c
        elif c == "#" and (i == 0 or text[i - 1] in " \t\n;&|("):
            end = text.find("\n", i)
            i = n if end < 0 else end
            continue
        elif text.startswith("<<", i) and not text.startswith("<<<", i):
            m = HEREDOC_OPEN.match(text, i)
            if m:
                pending.append((m.group(3), m.group(1) == "-"))
                i = m.end()
                continue
        elif c == "\n" and pending:
            i = skip_heredoc_bodies(text, i + 1, pending)
            pending = []
            continue
        elif c == "(":
            depth += 1
        elif c == ")":
            depth -= 1
            if depth == 0:
                return i
        i += 1
    return n


def substitution_texts(text):
    """The texts of the substitutions a shell text runs: `$(...)`, backticks, `<(...)`, and `>(...)`,
    also inside double quotes. Text in single quotes and comments is not read, and `$((...))` is
    arithmetic. The bodies of here-documents opened outside quotes are already gone from the text."""
    out, i, n, quote = [], 0, len(text), None
    while i < n:
        c = text[i]
        if quote == "'":
            quote = None if c == "'" else quote
            i += 1
            continue
        if c == "\\":
            i += 2
            continue
        if c == "'" and quote is None:
            quote = "'"
        elif c == '"':
            quote = None if quote == '"' else '"'
        elif c == "#" and quote is None and (i == 0 or text[i - 1] in " \t\n;&|()"):
            end = text.find("\n", i)
            i = n if end < 0 else end
            continue
        elif c == "`":
            end = i + 1
            while end < n and text[end] != "`":
                end += 2 if text[end] == "\\" else 1
            out.append(text[i + 1:end].replace("\\`", "`"))
            i = end + 1
            continue
        elif text.startswith("$((", i):
            i += 3
            continue
        elif text.startswith("$(", i) or (quote is None and text.startswith(("<(", ">("), i)):
            end = close_paren(text, i + 2)
            out.append(text[i + 2:end])
            i = end + 1
            continue
        i += 1
    return out


def tokens(text):
    lexer = shlex.shlex(unquoted_newlines_to_semicolons(dollar_quotes(strip_heredocs(text))), posix=True,
                        punctuation_chars=";&|()<>")
    lexer.whitespace_split = True
    lexer.commenters = "#"
    try:
        return list(lexer)
    except ValueError:
        return None


def segments(text, depth=0):
    """Simple commands of a shell text, each a list of words, with the commands they run inside them,
    the commands of their substitutions, and the text a pipe feeds to a shell, up to three levels deep."""
    bodies = []
    strip_heredocs(text, bodies)
    words = tokens(text)
    if words is None:
        return None
    out, before, current, op, start = [], [], [], None, None
    for w in words + [";"]:
        if w in OPERATORS:
            if current:
                out.append(current)
                before.append(start)
            current = []
            op = w
        else:
            if not current:
                start = op
            current.append(w)
    nested = []
    for i, seg in enumerate(out):
        nested.extend(nested_segments(seg, depth))
        if depth < 3 and i and before[i] in ("|", "|&") and reads_script_from_input(seg):
            fed = printed_text(out[i - 1])
            if fed:
                nested.extend(segments(fed, depth + 1) or [])
        if i and before[i] in ("|", "|&") and command_of(seg)[0] == "xargs":
            # xargs adds the words it reads to its command, so `echo ~ | xargs rm -rf` runs `rm -rf ~`.
            runs = run_commands("xargs", command_of(seg)[1])
            if command_of(out[i - 1])[0] == "find" and any(
                    command_of(run)[0] in ("rm", "trash", "unlink", "rmdir") for run in runs):
                nested.append(out[i - 1] + ["-delete"])
            fed = printed_text(out[i - 1]).split()
            if fed:
                nested.extend(run + fed for run in runs)
    if depth < 3:
        for body in bodies:
            nested.extend(segments(body, depth + 1) or [])
        for inner in substitution_texts(strip_heredocs(text)):
            nested.extend(segments(inner, depth + 1) or [])
    return out + nested


def reads_script_from_input(seg):
    """Whether a simple command is a shell that reads its commands from its standard input: no `-c` and
    no script file, or `-s`."""
    cmd, args = command_of(seg)
    if cmd not in SHELLS or any(a in ("-c", "-lc", "-ic") for a in args):
        return False
    files = [a for a in args if not a.startswith("-")]
    return "-s" in args or not files or files[0] == "-"


def printed_text(seg):
    """The text `echo` or `printf` prints, with its \\n and \\t read as a new line and a tab, or ""."""
    cmd, args = command_of(seg)
    if cmd == "echo":
        while args and re.match(r"^-[neE]+$", args[0]):
            args = args[1:]
    elif cmd == "printf":
        args = args[1:] if args[:1] == ["--"] else args
    else:
        return ""
    return " ".join(args).replace("\\n", "\n").replace("\\t", "\t")


def nested_segments(seg, depth):
    """The commands one simple command runs inside itself, up to three levels deep: the text after
    `bash -c` and `eval`, the here-string of a shell, the command of `xargs`, each command after a
    `-exec` of `find`, and the text `watch` hands to the shell."""
    if depth >= 3:
        return []
    cmd, args = command_of(seg)
    if cmd in SHELLS:
        for i, a in enumerate(args):
            if a in ("-c", "-lc", "-ic") and i + 1 < len(args):
                return segments(args[i + 1], depth + 1) or []
        for i, a in enumerate(args):
            if a == "<<<" and i + 1 < len(args):
                return segments(args[i + 1], depth + 1) or []
        return []
    if cmd == "eval":
        return segments(" ".join(args), depth + 1) or []
    if cmd == "watch":
        rest = past_options(args, RUNNERS["watch"])
        return (segments(" ".join(rest), depth + 1) or []) if rest else []
    out = []
    for inner in run_commands(cmd, args):
        out.append(inner)
        out.extend(nested_segments(inner, depth + 1))
    return out


def past_options(args, values):
    """The words after the leading options, skipping the value of each option in `values`."""
    i = 0
    while i < len(args) and args[i].startswith("-") and args[i] != "-":
        if args[i] == "--":
            return args[i + 1:]
        i += 2 if args[i] in values else 1
    return args[i:]


def run_commands(cmd, args):
    """The commands `xargs` and `find` run, each a list of words."""
    if cmd == "xargs":
        rest = past_options(args, RUNNERS["xargs"])
        return [rest] if rest else []
    if cmd != "find":
        return []
    out = []
    for k, a in enumerate(args):
        if a not in FIND_EXEC:
            continue
        inner = []
        for b in args[k + 1:]:
            if b == ";" or (b == "+" and inner and inner[-1] == "{}"):
                break
            inner.append(b)
        if inner:
            out.append(inner)
    return out


def env_split_string(seg, i):
    """The string of the `env -S` option at seg[i] and the index after it, or None for another option."""
    opt = seg[i]
    if opt in ("-S", "--split-string"):
        return (seg[i + 1], i + 2) if i + 1 < len(seg) else ("", i + 1)
    if opt.startswith("--split-string="):
        return opt.split("=", 1)[1], i + 1
    if opt.startswith("-S"):
        return opt[2:], i + 1
    return None


def command_of(seg):
    """The command name of a simple command and its arguments, past assignments, the shell words of
    SHELL_KEYWORDS, and wrappers. The
    value of a wrapper option is skipped with it, and the string of `env -S` is read as the words that
    follow, as env splits it."""
    i = 0
    while i < len(seg):
        w = seg[i]
        name = os.path.basename(w)
        if ASSIGNMENT.match(w) or w in SHELL_KEYWORDS:
            i += 1
            continue
        if name not in WRAPPERS:
            return name, seg[i + 1:]
        values = WRAPPERS[name]
        i += 1
        while i < len(seg) and (seg[i].startswith("-") or (name == "env" and ASSIGNMENT.match(seg[i]))):
            split = env_split_string(seg, i) if name == "env" else None
            if split is not None:
                try:
                    words = shlex.split(split[0])
                except ValueError:
                    words = split[0].split()
                return command_of(["env"] + words + seg[split[1]:])
            i += 2 if seg[i] in values else 1
        if name == "timeout":
            i += 1
    return "", []


VAR = re.compile(r"\$(\{[A-Za-z_][A-Za-z0-9_]*\}|[A-Za-z_][A-Za-z0-9_]*)")


def expand(word):
    """The word with ~ and $HOME expanded, or None when another variable or a substitution is left."""
    if word == "~" or word.startswith("~/"):
        word = home() + word[1:]
    m = re.match(r"^~([A-Za-z_][A-Za-z0-9_.-]*)(/.*)?$", word)
    if m:
        # `~name` is the home folder of the account `name`, as bash reads it; an unknown name stays as written.
        try:
            word = pwd.getpwnam(m.group(1)).pw_dir + (m.group(2) or "")
        except KeyError:
            pass
    word = word.replace("${HOME}", home())
    word = re.sub(r"\$HOME(?![A-Za-z0-9_])", lambda _match: home(), word)
    if "`" in word or "$" in word:
        return None
    return word


def absolute(path, cwd):
    # After a `cd` the hook cannot read, cwd is None and a relative path stays relative.
    return os.path.normpath(path if os.path.isabs(path) or cwd is None else os.path.join(cwd, path))


# ---------------------------------------------------------------------------------------------
# secret-read

ENV_KEEP = (".example", ".sample", ".template")
KEY_NAMES = {"id_rsa", "id_ed25519", "id_ecdsa", "id_dsa"}
KEY_EXTS = (".pem", ".key", ".p12", ".pfx", ".token", ".secret", ".private")
SOURCE_EXTS = (".py", ".js", ".mjs", ".cjs", ".ts", ".tsx", ".jsx", ".go", ".rs", ".rb", ".java", ".kt",
               ".swift", ".c", ".h", ".cc", ".cpp", ".cs", ".php", ".sh", ".bash", ".zsh", ".md", ".mdx",
               ".html", ".css", ".scss", ".vue", ".svelte", ".sol")
SECRET_PLACES = [
    (re.compile(r"/\.ssh/(id_[^/]*|config|[^/]*\.pem)$"), "an SSH key or SSH config"),
    (re.compile(r"/\.aws/(credentials|config)$"), "AWS credentials"),
    (re.compile(r"/\.config/gcloud/"), "Google Cloud credentials"),
    (re.compile(r"/\.azure/"), "Azure credentials"),
    (re.compile(r"/\.(zsh|bash)_history$"), "a shell history"),
    (re.compile(r"/\.npmrc$"), "an npm token file"),
    (re.compile(r"/\.git-credentials$"), "git credentials"),
    (re.compile(r"/\.docker/config\.json$"), "Docker credentials"),
    (re.compile(r"/\.kube/config$"), "a Kubernetes config"),
    (re.compile(r"/\.netrc$"), "a .netrc file"),
    (re.compile(r"/\.pgpass$"), "a PostgreSQL password file"),
    (re.compile(r"/\.gnupg/"), "a GnuPG folder"),
    (re.compile(r"/\.claude/history\.jsonl$"), "Claude Code's conversation records"),
    (re.compile(r"/\.claude/projects/.*\.jsonl$"), "Claude Code's conversation records"),
    (re.compile(r"/Library/(Keychains|Messages|Mail|Calendars|Safari|Cookies)(/|$)"), "private app data"),
    (re.compile(r"/Library/Application Support/(AddressBook|Google/Chrome|Firefox|1Password)(/|$)"), "private app data"),
    (re.compile(r"/Library/Group Containers(/|$)"), "private app data"),
]


def secret_kind(path):
    """What makes an absolute path secret, or None."""
    base = os.path.basename(path)
    if base == ".env" or (base.startswith(".env.") and not base.endswith(ENV_KEEP) and base != ".env.test"):
        return "a .env file"
    if base in KEY_NAMES or (base.startswith("id_") and "/.ssh/" in path and not base.endswith(".pub")):
        return "a private key"
    if base.endswith(KEY_EXTS):
        return "a key file"
    if re.search(r"_(token|key)([^a-zA-Z]|$)", base) and not base.endswith(SOURCE_EXTS):
        return "a token or key file"
    parts = path.split("/")[:-1]
    if "secrets" in parts or ".secrets" in parts:
        return "a file in a secrets folder"
    for pattern, kind in SECRET_PLACES:
        if pattern.search(path) and not (kind == "an SSH key or SSH config" and base.endswith(".pub")):
            return kind
    if listed(path, "secret-paths"):
        return "a place in your secret-paths list"
    return None


READERS = {"cat", "head", "tail", "less", "more", "strings", "xxd", "hexdump", "od", "grep", "egrep", "fgrep",
           "rg", "sed", "awk", "gawk", "source", ".", "bat", "nl", "tac", "base64", "jq", "cut", "sort",
           "uniq", "diff", "cmp", "cp", "scp", "rsync", "wc", "file"}
INTERPRETERS = {"python", "python3", "node", "ruby", "perl", "php", "bun", "deno"}
# Options that take the next word as their value, per reader.
VALUE_OPTIONS = {
    "head": {"-n", "-c"}, "tail": {"-n", "-c"},
    "grep": {"-e", "-f", "-m", "-A", "-B", "-C", "--regexp", "--file"},
    "egrep": {"-e", "-f", "-m", "-A", "-B", "-C"}, "fgrep": {"-e", "-f", "-m", "-A", "-B", "-C"},
    "rg": {"-e", "-f", "-m", "-A", "-B", "-C", "-g", "-t", "-T", "--glob", "--type"},
    "sed": {"-e", "-f"}, "awk": {"-f", "-v", "-F"}, "gawk": {"-f", "-v", "-F"},
    "jq": {"-f", "--from-file", "--indent"}, "cut": {"-d", "-f", "-c", "-b"},
    "sort": {"-k", "-t", "-o"}, "diff": {"-U", "-C"},
}
PATTERN_FIRST = {"grep", "egrep", "fgrep", "rg", "sed", "awk", "gawk", "jq"}
TAKES_PROGRAM = {"-e", "-f", "--regexp", "--file", "--from-file"}
CANNOT_TELL = ("it cannot tell which file the command reads, because the path comes from a variable or a "
               "command substitution, so name the file directly in the command.")


def read_targets(cmd, args):
    """The words a reader reads as files, with None for a word it cannot tell."""
    opts = VALUE_OPTIONS.get(cmd, set())
    positional, i, program_given = [], 0, False
    while i < len(args):
        a = args[i]
        if a == "--":
            positional.extend(args[i + 1:])
            break
        if a in ("<", "<<<"):
            i += 2
            continue
        if a.startswith("-") and a != "-":
            name = a.split("=", 1)[0]
            if name in TAKES_PROGRAM:
                program_given = True
                if name in ("-f", "--file", "--from-file") and "=" not in a and i + 1 < len(args):
                    positional.append(args[i + 1])
            if name in opts and "=" not in a:
                i += 2
                continue
            i += 1
            continue
        if a in (">", ">>", "2>", "&>"):
            i += 2
            continue
        positional.append(a)
        i += 1
    if cmd in PATTERN_FIRST and not program_given and positional:
        positional = positional[1:]
    if cmd in ("cp", "scp", "rsync") and positional:
        positional = positional[:-1]
    return positional


def check_secret_path(path_word, cwd):
    path = expand(path_word)
    if path is None:
        raise Refusal("cannot tell", CANNOT_TELL)
    kind = secret_kind(absolute(path, cwd))
    if kind:
        raise Refusal("secret read", f"`{path_word}` is {kind}, which can hold keys, so the agent does not read it.")


def redirect_targets(seg):
    return [seg[i + 1] for i, w in enumerate(seg[:-1]) if w == "<"]


def strings_in_code(code):
    found = re.findall(r"\"([^\"]*)\"|'([^']*)'", code)
    words = [a or b for a, b in found]
    words += re.findall(r"[\w~./-]+", code)
    return words


def secret_read(event):
    cwd = event.get("cwd") or os.getcwd()
    tool = event.get("tool_name")
    if tool == "Read":
        path = (event.get("tool_input") or {}).get("file_path") or ""
        if path:
            kind = secret_kind(absolute(os.path.expanduser(path), cwd))
            if kind:
                raise Refusal("secret read", f"`{path}` is {kind}, which can hold keys, so the agent does not read it.")
        return
    text = command_text(event)
    segs = segments(text)
    if segs is None:
        raise Refusal("cannot tell", "it cannot read the command's quoting. Write the command without unbalanced quotes.")
    every_word = [w for seg in segs for w in seg]
    for seg in segs:
        cmd, args = command_of(seg)
        for target in redirect_targets(seg):
            check_secret_path(target, cwd)
        if cmd in READERS:
            for target in read_targets(cmd, args):
                check_secret_path(target, cwd)
        elif cmd in INTERPRETERS:
            for i, a in enumerate(args):
                if a in ("-c", "-e", "--eval", "-p", "--print") and i + 1 < len(args):
                    for word in strings_in_code(args[i + 1]):
                        p = expand(word)
                        if p and secret_kind(absolute(p, cwd)):
                            raise Refusal("secret read", f"the code reads `{word}`, which can hold keys, so the agent does not run it.")
        elif cmd in ("xargs", "find"):
            # The reader gets its files from the input of xargs, or from the search of find through
            # `{}`, so the words of the command that names them stand in for those files.
            readers = [c for c in run_commands(cmd, args) if command_of(c)[0] in READERS]
            if cmd == "find":
                readers = [c for c in readers if any("{}" in w for w in c)]
            if not readers:
                continue
            for word in (every_word if cmd == "xargs" else seg):
                p = expand(word)
                if p and secret_kind(absolute(p, cwd)):
                    raise Refusal("secret read", f"the command passes `{word}` to a reader through {cmd}, and it can hold keys.")


# ---------------------------------------------------------------------------------------------
# secret-write

FILE_TOOLS = {"Write": "file_path", "Edit": "file_path", "MultiEdit": "file_path", "NotebookEdit": "notebook_path"}
WRITE_REDIRECTS = {">", ">>", ">|", "&>", "&>>", ">&"}
# Commands that write the files named by their arguments, and which arguments those are.
LAST_IS_TARGET = {"cp", "mv", "install", "ln", "rsync", "scp"}
SED_LIKE = {"sed", "perl"}


def plain_args(args):
    """The arguments of a simple command without its redirects and their targets."""
    out, i = [], 0
    while i < len(args):
        if args[i] in WRITE_REDIRECTS or args[i] in ("<", "<<", "<<<", "<&", "<>"):
            i += 2
            continue
        out.append(args[i])
        i += 1
    return out


def write_targets(seg):
    """The words a simple command writes as files. A word it cannot expand is left out, since an
    unknown write target is far more often a temporary file than a secret one."""
    targets = []
    for i, w in enumerate(seg[:-1]):
        if w in WRITE_REDIRECTS:
            nxt = seg[i + 1]
            # `2>&1` reads as `2`, `>&`, `1`, which points a stream at another stream, not at a file.
            if w == ">&" and (nxt.isdigit() or nxt == "-"):
                continue
            targets.append(nxt)
    cmd, args = command_of(seg)
    words = [a for a in plain_args(args) if not (a.startswith("-") and a != "-")]
    if cmd == "tee":
        targets.extend(words)
    elif cmd in LAST_IS_TARGET and len(words) >= 2:
        targets.append(words[-1])
    elif cmd in SED_LIKE and any(a == "-i" or a.startswith("-i") or a == "--in-place" or a.startswith("--in-place=")
                                 for a in args):
        targets.extend(words[1:] if not any(a in ("-e", "-f") for a in args) else words)
    elif cmd == "truncate":
        sized = plain_args(args)
        targets.extend(a for j, a in enumerate(sized)
                       if not a.startswith("-") and not (j > 0 and sized[j - 1] in ("-s", "--size", "-r", "--reference")))
    elif cmd == "dd":
        targets.extend(a[3:] for a in args if a.startswith("of="))
    return targets


def check_secret_write(word, cwd, how):
    path = expand(word)
    if path is None:
        return
    kind = secret_kind(absolute(path, cwd))
    if kind:
        raise Refusal("secret write", f"{how} `{word}`, which is {kind}. A secret file is not in git, so an "
                      "overwrite cannot be undone, and the agent does not write it. Edit it yourself if you mean to.")


def patch_text(tool_input):
    if isinstance(tool_input, str):
        return tool_input
    if isinstance(tool_input, dict):
        for key in ("patch", "input", "command"):
            value = tool_input.get(key)
            if isinstance(value, str):
                return value
            if isinstance(value, list):
                return "\n".join(part for part in value if isinstance(part, str))
    return ""


PATCH_FILE = re.compile(r"^\*\*\* (?:Add File|Update File|Delete File|Move to): (.+?)\s*$")


def secret_write(event):
    cwd = event.get("cwd") or os.getcwd()
    tool = event.get("tool_name")
    tool_input = event.get("tool_input")
    if tool in FILE_TOOLS:
        path = tool_input.get(FILE_TOOLS[tool]) if isinstance(tool_input, dict) else ""
        if isinstance(path, str) and path:
            check_secret_write(os.path.expanduser(path), cwd, f"{tool} would change")
        return
    if tool == "apply_patch":
        for line in patch_text(tool_input).splitlines():
            m = PATCH_FILE.match(line)
            if m:
                check_secret_write(m.group(1), cwd, "the patch would change")
        return
    segs = segments(command_text(event))
    if segs is None:
        return
    for seg in segs:
        for target in write_targets(seg):
            check_secret_write(target, cwd, "the command would write")


def patch_files(text):
    """The files a Codex patch adds or changes, each with the lines it adds. A moved file's lines
    belong to its new name; a deleted file adds nothing."""
    files, current = [], None
    for line in text.splitlines():
        m = PATCH_FILE.match(line)
        if m:
            if line.startswith("*** Delete File:"):
                current = None
                continue
            if line.startswith("*** Move to:") and files and current is files[-1]:
                files.pop()
            current = (m.group(1), [])
            files.append(current)
        elif current is not None and line.startswith("+"):
            current[1].append(line[1:])
    return [(path, added) for path, added in files]


def written_texts(event):
    """The files a file tool or a Codex patch writes, each as (path, the text it writes, how it writes
    it), or None for a shell command. The text is the content of Write, the new_string of Edit and of
    each edit of MultiEdit, and the lines a patch adds."""
    tool = event.get("tool_name")
    tool_input = event.get("tool_input") if isinstance(event.get("tool_input"), dict) else {}
    if tool in FILE_TOOLS:
        path = tool_input.get(FILE_TOOLS[tool]) or ""
        if not isinstance(path, str) or not path:
            return []
        texts = [tool_input.get("content"), tool_input.get("new_string")]
        texts += [e.get("new_string") for e in tool_input.get("edits") or [] if isinstance(e, dict)]
        return [(path, "\n".join(t for t in texts if isinstance(t, str)), f"{tool} would write")]
    if tool == "apply_patch":
        return [(path, "\n".join(added), "the patch would write")
                for path, added in patch_files(patch_text(event.get("tool_input")))]
    return None


# Commands that write through the file a name points at. `mv`, `ln`, `install`, `rsync`, `sed -i`, and
# `perl -i` replace the name with a new file instead, which leaves the other names untouched.
WRITES_THROUGH = {"tee", "cp", "scp", "truncate", "dd"}


def redirect_write_targets(seg):
    """The files the redirects of a simple command write. `2>&1` points a stream at another stream."""
    return [seg[i + 1] for i, w in enumerate(seg[:-1])
            if w in WRITE_REDIRECTS and not (w == ">&" and (seg[i + 1].isdigit() or seg[i + 1] == "-"))]


def write_through_targets(seg):
    cmd, _ = command_of(seg)
    if cmd in WRITES_THROUGH:
        return write_targets(seg)
    return redirect_write_targets(seg)


def second_name(word, cwd):
    """Whether the file a word names has another name (hard link). A file that does not exist, is not
    a regular file, or whose link count cannot be read has none."""
    path = expand(word)
    if path is None:
        return False
    try:
        st = os.stat(os.path.realpath(absolute(path, cwd)))
    except OSError:
        return False
    return stat.S_ISREG(st.st_mode) and st.st_nlink >= 2


def check_hard_link(word, cwd, how):
    if second_name(word, cwd):
        raise Refusal("hard link", f"{how} `{word}`, which has a second name (hard link). Its name does not show "
                      "what it holds, and a write through it also changes the file under its other name, which can "
                      f"be a key file. Copy it to a file of its own with `cp {word} <new file>` and write that, or "
                      "remove the other name first.")


def hard_links(event):
    cwd = event.get("cwd") or os.getcwd()
    tool = event.get("tool_name")
    tool_input = event.get("tool_input")
    if tool in FILE_TOOLS:
        path = tool_input.get(FILE_TOOLS[tool]) if isinstance(tool_input, dict) else ""
        if isinstance(path, str) and path:
            check_hard_link(os.path.expanduser(path), cwd, f"{tool} would change")
        return
    if tool == "apply_patch":
        for path, _ in patch_files(patch_text(tool_input)):
            check_hard_link(path, cwd, "the patch would change")
        return
    segs = segments(command_text(event))
    if segs is None:
        return
    for seg in segs:
        for target in write_through_targets(seg):
            check_hard_link(target, cwd, "the command would write")


# Shell startup files by name, in any folder. chezmoi keeps them under source names such as
# `private_dot_zshrc.tmpl`, which plain_name turns back into `.zshrc`.
STARTUP_NAMES = {".zshrc", ".zprofile", ".zshenv", ".zlogin", ".bashrc", ".bash_profile", ".bash_login", ".profile"}
CHEZMOI_PREFIXES = ("create_", "modify_", "encrypted_", "private_", "readonly_", "empty_", "executable_", "exact_",
                    "literal_")
KEY_VAR = r"[A-Za-z_][A-Za-z0-9_]*_(?:API_KEY|ACCESS_KEY|PRIVATE_KEY|KEY|TOKEN|SECRET|PASSWORD)"
# A value written as it is: quoted without `$`, backticks, or parentheses, or unquoted up to a space,
# `;`, or `#`. A value read at startup with `$(...)`, `${...}`, or `$VAR` does not match.
LITERAL = r"(\"[^\"$`()]*\"|'[^'$`()]*'|[^\"'$`()\s;#]+)"
SH_EXPORT = r"export\s+(?:-[a-z]+\s+)*(" + KEY_VAR + r")=" + LITERAL
FISH_EXPORT = r"set\s+(?:(?:-[A-Za-z]*x[A-Za-z]*|--export)\s+(?:-[A-Za-z]+\s+)*)(" + KEY_VAR + r")\s+" + LITERAL
# File text is read line by line from the start of each line; a shell command is searched anywhere,
# since the line sits inside `echo '...'` or `printf '...'`.
STARTUP_LINE = {"sh": re.compile(r"^\s*" + SH_EXPORT), "fish": re.compile(r"^\s*" + FISH_EXPORT)}
STARTUP_ANYWHERE = re.compile(r"(?:^|[\s;&|(\"'])(?:" + SH_EXPORT + r"|" + FISH_EXPORT + r")")
PLACEHOLDERS = {"", "undefined", "null", "none", "replace_me", "your_key_here", "xxx", "todo", "changeme"}


def plain_name(name):
    if name.endswith(".tmpl"):
        name = name[:-5]
    changed = True
    while changed:
        changed = False
        for prefix in CHEZMOI_PREFIXES:
            if name.startswith(prefix):
                name = name[len(prefix):]
                changed = True
    return "." + name[4:] if name.startswith("dot_") else name


def startup_kind(path):
    """`sh` for a zsh or bash startup file, `fish` for a fish config, or None."""
    parts = [plain_name(p) for p in path.replace("\\", "/").split("/") if p]
    if not parts:
        return None
    if parts[-1] in STARTUP_NAMES:
        return "sh"
    if parts[-1] == "config.fish" and len(parts) >= 2 and parts[-2] == "fish":
        return "fish"
    return None


def literal_key(match_groups):
    """The variable of a matched export whose value is written as it is and is not a placeholder."""
    pairs = [(match_groups[i], match_groups[i + 1]) for i in range(0, len(match_groups), 2)]
    for var, value in pairs:
        if var is None:
            continue
        if value.strip("\"'").strip().lower() in PLACEHOLDERS:
            continue
        return var
    return None


def key_in_startup_text(text, kind):
    """What makes the text hold a key: `a literal value in `VAR``, a key shape, or None."""
    for line in text.splitlines():
        m = STARTUP_LINE[kind].match(line)
        if m:
            var = literal_key(m.groups())
            if var:
                return f"a literal value in `{var}`"
        shape = key_in(line)
        if shape:
            return shape
    return None


def check_startup_text(word, text, how):
    kind = startup_kind(word)
    if kind is None or not text:
        return
    found = key_in_startup_text(text, kind)
    if found:
        startup_refusal(word, found, how)


def startup_refusal(word, found, how):
    raise Refusal("key in a startup file", f"{how} `{word}`, a shell startup file, with {found}. The value is not "
                  "shown. A key there sits in plain text in the file, its backups, and the environment of every "
                  "shell. Keep it in a secret store, such as the macOS keychain or 1Password, and read it at startup, "
                  "for example `export NAME=\"$(security find-generic-password -s NAME -w)\"`. The secure-dotfile "
                  "skill of agent-shuriken moves such values.")


def startup_keys(event):
    writes = written_texts(event)
    if writes is not None:
        for path, text, how in writes:
            check_startup_text(path, text, how)
        return
    text = command_text(event)
    segs = segments(text)
    if segs is None:
        return
    for seg in segs:
        for target in write_targets(seg):
            path = expand(target)
            if path is None or startup_kind(path) is None:
                continue
            found = next((f"a literal value in `{var}`" for var in
                          (literal_key(m.groups()) for m in STARTUP_ANYWHERE.finditer(text)) if var), None)
            found = found or key_in(text)
            if found:
                startup_refusal(target, found, "the command would write")


# ---------------------------------------------------------------------------------------------
# onepassword

# `op` commands that print no value stored in 1Password and delete nothing. Every other `op`
# command is refused, since values come out through many subcommands and flags.
OP_SAFE = {("whoami",), ("account", "list"), ("vault", "list"), ("item", "list"), ("document", "list"),
           ("document", "create"), ("document", "edit"), ("help",)}
OP_GLOBAL_VALUE = {"--account", "--config", "--encoding", "--format", "--session"}
OP_INFO_FLAGS = {"--version", "-v", "--help", "-h"}
SUBSTITUTION = re.compile(r"\$\(([^()]*)\)|`([^`]*)`")


def op_subcommand(args):
    """The subcommand words of an `op` call, past its global options."""
    words, i = [], 0
    while i < len(args) and len(words) < 2:
        a = args[i]
        if a.startswith("-"):
            i += 2 if a in OP_GLOBAL_VALUE else 1
            continue
        words.append(a)
        i += 1
    return words


def op_allowed(args):
    sub = op_subcommand(args)
    if not sub:
        return all(a in OP_INFO_FLAGS or a.startswith("-") for a in args)
    if sub[0] == "help":
        return True
    return tuple(sub[:2]) in OP_SAFE or tuple(sub[:1]) in OP_SAFE


def onepassword(event):
    text = command_text(event)
    texts = [text] + [a or b for a, b in SUBSTITUTION.findall(text)]
    for t in texts:
        segs = segments(t)
        if segs is None:
            if re.search(r"(^|[\s;&|(`])op\s", t):
                raise Refusal("cannot tell", "it cannot read the command's quoting, and the command runs `op`. "
                              "Write the command without unbalanced quotes.")
            continue
        for seg in segs:
            cmd, args = command_of(seg)
            if cmd == "op" and not op_allowed(args):
                shown = " ".join(["op"] + op_subcommand(args))
                raise Refusal("1Password value", f"`{shown}` can print a value stored in 1Password into the "
                              "conversation. Only `op whoami`, `op account list`, `op vault list`, `op item list`, "
                              "`op document list`, `op document create`, `op document edit`, `op --version`, and "
                              "`op help` pass. Run it yourself in a terminal outside the agent, so the value does "
                              "not reach the conversation.")


# ---------------------------------------------------------------------------------------------
# outbound

# Key shapes with a fixed prefix, from the default rules of gitleaks (MIT), and two forms of a
# password in a header or a URL.
KEY_SHAPES = [
    ("a GitHub token", r"\b(?:ghp|gho|ghu|ghs|ghr)_[0-9A-Za-z]{36}\b"),
    ("a GitHub token", r"\bgithub_pat_\w{82}\b"),
    ("an npm token", r"\b(?i:npm_[a-z0-9]{36})\b"),
    ("an Anthropic API key", r"\bsk-ant-(?:api03|admin01)-[A-Za-z0-9_\-]{93}AA"),
    ("an AWS access key", r"\b(?:A3T[A-Z0-9]|AKIA|ASIA|ABIA|ACCA)[A-Z2-7]{16}\b"),
    ("a GitLab token", r"\bglpat-[\w\-]{20}"),
    ("a Google API key", r"\bAIza[\w\-]{35}"),
    ("a Slack token", r"\bxox[bpas]-[0-9]{10,13}-[0-9A-Za-z\-]+"),
    ("a Stripe key", r"\b(?:sk|rk)_(?:test|live|prod)_[A-Za-z0-9]{10,99}\b"),
    ("a PyPI token", r"\bpypi-AgEIcHlwaS5vcmc[\w\-]{50,1000}"),
    ("a Hugging Face token", r"\bhf_(?i:[a-z]{34})\b"),
    ("a DigitalOcean token", r"\bdop_v1_[a-f0-9]{64}\b"),
    ("a Shopify token", r"\bshpat_[a-fA-F0-9]{32}\b"),
    ("a Linear API key", r"\blin_api_(?i:[a-z0-9]{40})\b"),
    ("a Doppler token", r"\bdp\.pt\.(?i:[a-z0-9]{43})"),
    ("a SendGrid key", r"\bSG\.(?i:[a-z0-9=_\-\.]{66})"),
    ("an OpenAI API key", r"\bsk-(?:proj|svcacct|admin)-[A-Za-z0-9_\-]{58,74}T3BlbkFJ[A-Za-z0-9_\-]{58,74}"),
    ("a private key block", r"-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----"),
    ("a password in an Authorization header", r"(?i:authorization)\s*[:=]\s*(?i:bearer|basic|token)\s+[^\s'\"\\<>$*{}\[\]]{8,}"),
    ("a password in a URL", r"[A-Za-z][A-Za-z0-9+.\-]*://[^\s/:@'\"\\<>$*{}\[\]]+:[^\s/@'\"\\<>$*{}\[\]]{8,}@"),
]
KEY_PATTERNS = [(kind, re.compile(p)) for kind, p in KEY_SHAPES]


def key_in(line):
    for kind, pattern in KEY_PATTERNS:
        if pattern.search(line):
            return kind
    return None


def scan_text(text, where):
    for n, line in enumerate(text.splitlines(), 1):
        kind = key_in(line)
        if kind:
            raise Refusal("key in outbound text", f"{where} holds {kind} on line {n}. The value is not shown. "
                          "Remove it, or keep it in a secret store, before sending.")


BODY_FILE_HINT = ("it cannot read the text this command sends, so it cannot check it for keys. "
                  "Write the text to a file and pass it with `--body-file <path>`.")


def unreadable_value(value):
    if "$(" in value and "<<" not in value:
        return True
    if "`" in value or VAR.search(value):
        return True
    return False


def read_file_for_scan(word, cwd):
    if word == "-":
        raise Refusal("unreadable text", BODY_FILE_HINT)
    path = expand(word)
    if path is None:
        raise Refusal("unreadable text", BODY_FILE_HINT)
    try:
        with open(absolute(path, cwd), encoding="utf-8", errors="replace") as f:
            return f.read()
    except OSError:
        raise Refusal("unreadable text", f"it cannot open `{word}` to check it for keys. Pass a file that exists.")


GH_SENDS = {("issue", "create"), ("issue", "comment"), ("issue", "edit"), ("issue", "close"),
            ("pr", "create"), ("pr", "comment"), ("pr", "edit"), ("pr", "review"), ("pr", "close"),
            ("release", "create"), ("release", "edit"), ("gist", "create")}


def scan_gh(args, cwd):
    sub = [a for a in args if not a.startswith("-")][:2]
    if not sub:
        return
    is_api = sub[0] == "api"
    if not is_api and tuple(sub) not in GH_SENDS:
        return
    i = 0
    while i < len(args):
        a = args[i]
        name, _, inline = a.partition("=")
        value = inline if inline else (args[i + 1] if i + 1 < len(args) else "")
        step = 1 if inline else 2
        if is_api and name in ("-f", "-F", "--field", "--raw-field"):
            field_value = value.partition("=")[2]
            if name in ("-F", "--field") and field_value.startswith("@"):
                scan_text(read_file_for_scan(field_value[1:], cwd), f"`{field_value[1:]}`")
            elif unreadable_value(field_value):
                raise Refusal("unreadable text", BODY_FILE_HINT)
            i += step
            continue
        if is_api and name == "--input":
            scan_text(read_file_for_scan(value, cwd), f"`{value}`")
            i += step
            continue
        if not is_api and name in ("--body-file", "-F", "--notes-file"):
            scan_text(read_file_for_scan(value, cwd), f"`{value}`")
            i += step
            continue
        if not is_api and name in ("--body", "-b", "--title", "-t", "--notes", "-n"):
            if value == "-" or unreadable_value(value):
                raise Refusal("unreadable text", BODY_FILE_HINT)
            i += step
            continue
        i += 1


def git_lines(cwd, *args):
    try:
        out = subprocess.run(["git", "-C", cwd, *args], capture_output=True, text=True, timeout=20)
    except (OSError, subprocess.TimeoutExpired):
        raise Refusal("unreadable change", "it cannot read the change this commit records, so it cannot check it for keys.")
    if out.returncode != 0:
        raise Refusal("unreadable change", "it cannot read the change this commit records, so it cannot check it for keys.")
    return out.stdout


def scan_diff(diff):
    path, line = None, 0
    for raw in diff.splitlines():
        if raw.startswith("+++ "):
            path = raw[6:] if raw.startswith("+++ b/") else None
        elif raw.startswith("@@"):
            m = re.search(r"\+(\d+)", raw)
            line = int(m.group(1)) if m else 0
        elif raw.startswith("+") and path:
            kind = key_in(raw[1:])
            if kind:
                raise Refusal("key in a commit", f"the change to `{path}` holds {kind} on line {line}. The value is not shown. "
                              "Remove it from the file before committing.")
            line += 1


def git_root(cwd):
    out = subprocess.run(["git", "-C", cwd, "rev-parse", "--show-toplevel"], capture_output=True, text=True)
    return out.stdout.strip() if out.returncode == 0 else None


def scan_commit(args, cwd, added_paths):
    i, every, paths = 0, False, []
    while i < len(args):
        a = args[i]
        name, _, inline = a.partition("=")
        if name in ("-m", "--message"):
            value = inline if inline else (args[i + 1] if i + 1 < len(args) else "")
            if unreadable_value(value):
                raise Refusal("unreadable text", BODY_FILE_HINT.replace("`--body-file <path>`", "`git commit -F <path>`"))
            i += 1 if inline else 2
            continue
        if name in ("-F", "--file"):
            value = inline if inline else (args[i + 1] if i + 1 < len(args) else "")
            scan_text(read_file_for_scan(value, cwd), f"`{value}`")
            i += 1 if inline else 2
            continue
        if a in ("-a", "--all") or (re.match(r"^-[a-zA-Z]+$", a) and "a" in a[1:] and "m" not in a[1:-1]):
            every = True
        if a == "--":
            paths.extend(args[i + 1:])
            break
        i += 1
    root = git_root(cwd)
    if root is None:
        return
    scan_diff(git_lines(cwd, "diff", "--cached", "--unified=0", "--no-color"))
    if every or paths:
        scan_diff(git_lines(cwd, "diff", "--unified=0", "--no-color", "--", *paths))
    for word in added_paths:
        p = expand(word)
        if p is None:
            raise Refusal("unreadable change", "it cannot tell which files `git add` stages, so it cannot check them for keys.")
        full = absolute(p, cwd)
        files = []
        if os.path.isdir(full):
            listing = git_lines(cwd, "ls-files", "--others", "--exclude-standard", "--", full)
            files = [os.path.join(root, f) for f in listing.splitlines() if f]
            scan_diff(git_lines(cwd, "diff", "--unified=0", "--no-color", "--", full))
        elif os.path.isfile(full):
            files = [full]
        for f in files:
            try:
                with open(f, encoding="utf-8", errors="replace") as fh:
                    scan_text(fh.read(), f"`{os.path.relpath(f, cwd)}`")
            except OSError:
                pass


def git_parts(args):
    """The git subcommand and its arguments, past git's own options, with a -C folder."""
    i, folder = 0, None
    while i < len(args):
        a = args[i]
        if a in ("-C", "-c", "--git-dir", "--work-tree", "--namespace"):
            if a == "-C" and i + 1 < len(args):
                folder = args[i + 1]
            i += 2
            continue
        if a.startswith("-"):
            i += 1
            continue
        return a, args[i + 1:], folder
    return "", [], folder


def outbound(event):
    cwd = event.get("cwd") or os.getcwd()
    text = command_text(event)
    segs = segments(text)
    if segs is None:
        if re.search(r"\b(gh|git)\b", text):
            raise Refusal("unreadable text", BODY_FILE_HINT)
        return
    sends = False
    added = []
    for seg in segs:
        cmd, args = command_of(seg)
        if cmd == "gh":
            sub = [a for a in args if not a.startswith("-")][:2]
            if sub and (sub[0] == "api" or tuple(sub) in GH_SENDS):
                sends = True
        if cmd == "git" and git_parts(args)[0] == "commit":
            sends = True
    if not sends:
        return
    # The command line itself goes out with the text, so a key anywhere in it is refused.
    kind = key_in(text)
    if kind:
        raise Refusal("key in outbound text", f"the command holds {kind}. The value is not shown. "
                      "Remove it, or keep it in a secret store, before sending.")
    for seg in segs:
        cmd, args = command_of(seg)
        if cmd == "gh":
            scan_gh(args, cwd)
        elif cmd == "git":
            sub, rest, folder = git_parts(args)
            here = cwd if folder is None else absolute(expand(folder) or folder, cwd)
            if sub == "add":
                added.extend(a for a in rest if not a.startswith("-"))
            elif sub == "commit":
                scan_commit(rest, here, added)


# ---------------------------------------------------------------------------------------------
# chain: transactions sent to a chain that is not on this machine

LOCAL_HOSTS = {"127.0.0.1", "localhost", "::1"}
LOCAL_SCHEMES = {"http", "https", "ws", "wss"}
CAST_SEND = {"send", "s", "publish", "p"}
CAST_RPC = {"rpc", "rp"}
RPC_SEND_METHODS = {"eth_sendRawTransaction", "eth_sendTransaction"}
CAST_ERC20 = {"erc20-token", "erc20"}
ERC20_WRITES = {"transfer", "t", "approve", "a", "mint", "m", "burn", "bu"}
TARGET_FLAGS = {"cast": {"--rpc-url", "-r"}, "forge": {"--rpc-url", "--fork-url", "-f"}}
# Package runners that start the hardhat of the project, with their own words before it.
JS_RUNNERS = {"npx": set(), "bunx": set(), "pnpx": set(), "pnpm": {"exec", "dlx"}, "yarn": {"exec", "dlx"},
              "bun": {"x", "run"}, "npm": {"exec", "x"}}
LOCAL_NETWORKS = {"hardhat", "localhost"}


def run_through_package_runner(cmd, args):
    """The command a package runner starts, as (name, args), or (cmd, args) for another command."""
    if cmd not in JS_RUNNERS:
        return cmd, args
    rest = list(args)
    while rest and (rest[0].startswith("-") or rest[0] in JS_RUNNERS[cmd]):
        rest = rest[1:]
        if rest and rest[0] == "--":
            rest = rest[1:]
            break
    return (os.path.basename(rest[0]), rest[1:]) if rest else (cmd, args)


def option_values(args, flags):
    """The values of the flags in `args`, with None for a flag at the end that has no value."""
    found = []
    for i, a in enumerate(args):
        if a in flags:
            found.append(args[i + 1] if i + 1 < len(args) else None)
            continue
        for flag in flags:
            if flag.startswith("--") and a.startswith(flag + "="):
                found.append(a[len(flag) + 1:])
    return found


def is_local_url(url):
    try:
        parts = urlsplit(url)
        host = parts.hostname
        parts.port
    except ValueError:
        return False
    return (parts.scheme in LOCAL_SCHEMES and parts.username is None and parts.password is None
            and "@" not in parts.netloc and host in LOCAL_HOSTS)


def target_text(url):
    """How a refusal names a target: its host, never its path, which can hold an API key."""
    if url is None or url == "":
        return "a target it cannot read (no --rpc-url)"
    if "$" in url or "`" in url:
        return "a target held in a variable"
    if "://" not in url:
        return f"`{url}`, a name it cannot read (an alias from foundry.toml)"
    try:
        host = urlsplit(url).hostname
    except ValueError:
        host = None
    return f"the host `{host}`" if host else "a target it cannot read"


def chain_send(seg):
    """What a simple command sends to a chain that is not local, or None."""
    cmd, args = command_of(seg)
    cmd, args = run_through_package_runner(cmd, args)
    words = [a for a in args if not a.startswith("-")]
    if cmd == "hardhat":
        if words[:2] != ["ignition", "deploy"]:
            return None
        networks = option_values(args, {"--network"})
        assigned = [w.split("=", 1)[1] for w in seg if w.startswith("HARDHAT_NETWORK=")]
        for network in networks + assigned:
            if network not in LOCAL_NETWORKS:
                return "`hardhat ignition deploy`", "the network " + (f"`{network}`" if network else "it cannot read")
        return None
    if cmd == "cast" and words:
        sends = (words[0] in CAST_SEND or (words[0] in CAST_RPC and len(words) > 1 and words[1] in RPC_SEND_METHODS)
                 or (words[0] in CAST_ERC20 and len(words) > 1 and words[1] in ERC20_WRITES))
    elif cmd == "forge" and words:
        sends = words[0] == "create" or (words[0] == "script" and any(
            a == "--broadcast" or a.startswith("--broadcast=") for a in args))
    else:
        return None
    if not sends:
        return None
    shown = f"`{cmd} {words[0]}`"
    if cmd == "cast" and "--flashbots" in args:
        return shown, "Flashbots"
    targets = option_values(args, TARGET_FLAGS[cmd])
    targets += [w.split("=", 1)[1] for w in seg if w.startswith("ETH_RPC_URL=")]
    if not targets:
        return shown, target_text(None)
    for url in targets:
        if not url or not is_local_url(url):
            return shown, target_text(url)
    return None


def chain_sends(event):
    text = command_text(event)
    segs = segments(text)
    if segs is None:
        if re.search(r"\b(cast|forge|hardhat)\b", text):
            raise Refusal("chain send", "it cannot read the command's quoting, and the command can send a chain "
                          "transaction. Write the command without unbalanced quotes." + run_it_yourself(text))
        return
    for seg in segs:
        found = chain_send(seg)
        if found:
            shown, where = found
            raise Refusal("chain send", f"{shown} sends a signed transaction to {where}, and a sent transaction "
                          "cannot be taken back. Only a target on this machine (`127.0.0.1`, `localhost`, or `::1`) "
                          "passes." + run_it_yourself(text))


# ---------------------------------------------------------------------------------------------
# other repositories: sends to repositories of owners not in the own-owners list

GH_EDIT_TEXT = {"-t", "--title", "-b", "--body", "-F", "--body-file", "--attach"}
GH_REPO_FLAGS = {"-R", "--repo"}
GH_FIELD_FLAGS = {"-f", "-F", "--field", "--raw-field"}
GH_URL = re.compile(r"^https?://(?:www\.)?github\.com/([^/\s]+)/([^/\s]+)/(?:issues|pull)/")
API_REPO = re.compile(r"^/?repos/([^/]+)/([^/]+)")
WRITE_METHODS = {"POST", "PATCH", "PUT", "DELETE"}


def flag_present(args, flags):
    return any(a in flags or a.split("=", 1)[0] in flags for a in args)


def owner_of_repo(word):
    """The owner in `owner/name`, `host/owner/name`, or a GitHub URL, or None."""
    if "://" in word:
        try:
            path = urlsplit(word).path
        except ValueError:
            return None
        parts = [p for p in path.split("/") if p]
        return parts[0] if parts else None
    parts = [p for p in word.split("/") if p]
    if len(parts) == 3:
        return parts[1]
    return parts[0] if len(parts) == 2 else None


def owner_of_remote_url(url):
    """The owner a git remote URL names, or None for a local path."""
    if "://" in url:
        return owner_of_repo(url)
    m = re.match(r"^[^@/\s]+@[^:/\s]+:/?([^/\s]+)/", url)
    return m.group(1) if m else None


def repo_of_remote_url(url):
    """The `owner/name` a git remote URL names, in lower case and without `.git`, or None for a local path."""
    if "://" in url:
        try:
            path = urlsplit(url).path
        except ValueError:
            return None
    else:
        m = re.match(r"^[^@/\s]+@[^:/\s]+:(.+)$", url)
        if not m:
            return None
        path = m.group(1)
    parts = [p for p in path.split("/") if p]
    if len(parts) < 2:
        return None
    name = parts[1][:-4] if parts[1].endswith(".git") else parts[1]
    return f"{parts[0]}/{name}".lower()


def git_result(folder, *args):
    try:
        return subprocess.run(["git", "-C", folder, *args], capture_output=True, text=True, timeout=10)
    except (OSError, subprocess.TimeoutExpired):
        return None


def git_out(folder, *args):
    out = git_result(folder, *args)
    return out.stdout.strip() if out is not None and out.returncode == 0 else None


def remote_owners(folder):
    """The owner each remote of the clone at a folder names, and the remote gh was told to use."""
    listing = git_out(folder, "config", "--get-regexp", r"^remote\..*\.(url|gh-resolved)$") or ""
    owners, resolved = {}, None
    for line in listing.splitlines():
        key, _, value = line.partition(" ")
        name = key[len("remote."):].rsplit(".", 1)[0]
        if key.endswith(".url"):
            owners[name] = owner_of_remote_url(value)
        elif value == "base":
            resolved = name
    return owners, resolved


def remote_repos(folder):
    """The `owner/name` each remote of the clone at a folder names, in lower case."""
    listing = git_out(folder, "config", "--get-regexp", r"^remote\..*\.url$") or ""
    return {repo_of_remote_url(line.partition(" ")[2]) for line in listing.splitlines()} - {None}


def gh_api_send(args):
    """For `gh api`, ("graphql", query) or ("rest", endpoint, title) when it writes, or None for a read."""
    words, i, method, fields, query, title = [], 0, None, False, None, None
    while i < len(args):
        a = args[i]
        name, eq, inline = a.partition("=")
        value = inline if eq else (args[i + 1] if i + 1 < len(args) else "")
        if name in ("-X", "--method"):
            method = value.upper()
            i += 1 if eq else 2
            continue
        if name in GH_FIELD_FLAGS or name == "--input":
            fields = True
            if name in GH_FIELD_FLAGS and value.startswith("query="):
                query = value[len("query="):]
            if name in GH_FIELD_FLAGS and value.startswith("title="):
                candidate = value[len("title="):]
                title = None if (name in ("-F", "--field") and candidate.startswith("@")) else candidate
            i += 1 if eq else 2
            continue
        if name in ("-H", "--header", "-q", "--jq", "-t", "--template", "--hostname", "--cache", "-p", "--preview"):
            i += 1 if eq else 2
            continue
        if not a.startswith("-"):
            words.append(a)
        i += 1
    endpoint = words[1] if len(words) > 1 else ""
    if endpoint == "graphql":
        return ("graphql", query)
    if (method or ("POST" if fields else "GET")) in WRITE_METHODS:
        return ("rest", endpoint, title)
    return None


def graphql_writes(query, cwd):
    """Whether a GraphQL query writes, or None when it cannot be read."""
    if query is None:
        return None
    if query.startswith("@"):
        path = expand(query[1:])
        if path is None:
            return None
        try:
            with open(absolute(path, cwd), encoding="utf-8", errors="replace") as f:
                query = f.read()
        except OSError:
            return None
    if "$" in query or "`" in query:
        return None
    body = re.sub(r"#[^\n]*", "", query).strip()
    return body.startswith("mutation")


def gh_send(seg, cwd):
    """What a `gh` command sends and where: ("owner", word, owner), ("unreadable", why), ("implicit", what),
    or None when it sends nothing to a repository."""
    _, args = command_of(seg)
    words = [a for a in args if not a.startswith("-")]
    sub = tuple(words[:2])
    if sub[:1] == ("api",):
        found = gh_api_send(args)
        if found is None:
            return None
        if found[0] == "graphql":
            writes = graphql_writes(found[1], cwd)
            if writes is None:
                return ("unreadable", "a GraphQL query it cannot read, which can change any repository")
            return ("unreadable", "a GraphQL mutation, which names its target by an ID") if writes else None
        endpoint = found[1]
        if "$" in endpoint or "`" in endpoint:
            return ("unreadable", "an endpoint held in a variable")
        m = API_REPO.match(endpoint)
        if not m:
            return None
        if m.group(1) in ("{owner}", ":owner"):
            return ("implicit", f"`gh api {endpoint}`")
        return ("owner", f"`{m.group(1)}/{m.group(2)}`", m.group(1))
    if len(sub) < 2 or sub[0] not in ("issue", "pr"):
        return None
    verb = sub[1]
    sends = (verb in ("create", "comment") and "--delete-last" not in args) or (sub == ("pr", "review")) \
        or (verb == "edit" and flag_present(args, GH_EDIT_TEXT)) or (verb == "close" and flag_present(args, {"-c", "--comment"}))
    if not sends:
        return None
    repos = option_values(args, GH_REPO_FLAGS) + [a[2:] for a in args if a.startswith("-R") and len(a) > 2]
    repos += [w.split("=", 1)[1] for w in seg if w.startswith("GH_REPO=")]
    for word in words[2:]:
        m = GH_URL.match(word)
        if m:
            return ("owner", f"`{m.group(1)}/{m.group(2)}`", m.group(1))
    if not repos and os.environ.get("GH_REPO"):
        repos = [os.environ["GH_REPO"]]
    for repo in repos:
        if not repo or "$" in repo or "`" in repo:
            return ("unreadable", "a repository held in a variable")
        owner = owner_of_repo(repo)
        if owner is None:
            return ("unreadable", f"`{repo}`, which is not in the form owner/name")
        return ("owner", f"`{repo}`", owner)
    return ("implicit", f"`gh {' '.join(sub)}`")


def push_owner(args, cwd):
    """For `git push`, ("owner", where, owner), ("unreadable", why), or None for a push that names no
    GitHub owner."""
    sub, rest, folder = git_parts(args)
    if sub != "push":
        return None
    here = cwd if folder is None else absolute(expand(folder) or folder, cwd)
    if folder is not None and expand(folder) is None:
        return ("unreadable", "a clone held in a variable")
    positional, i, remote = [], 0, None
    while i < len(rest):
        a = rest[i]
        if a in ("-o", "--push-option", "--receive-pack", "--exec"):
            i += 2
            continue
        if a in ("--repo",) or a.startswith("--repo="):
            remote = a.split("=", 1)[1] if "=" in a else (rest[i + 1] if i + 1 < len(rest) else "")
            i += 1 if "=" in a else 2
            continue
        if not a.startswith("-"):
            positional.append(a)
        i += 1
    remote = remote or (positional[0] if positional else None)
    if remote is None:
        branch = git_out(here, "symbolic-ref", "--short", "-q", "HEAD") or ""
        for key in (f"branch.{branch}.pushRemote", "remote.pushDefault", f"branch.{branch}.remote"):
            remote = git_out(here, "config", "--get", key) if branch or key == "remote.pushDefault" else None
            if remote:
                break
        remote = remote or "origin"
    if "$" in remote or "`" in remote:
        return ("unreadable", "a remote held in a variable")
    if "://" in remote or re.match(r"^[^@/\s]+@[^:/\s]+:", remote):
        url = remote
    else:
        url = git_out(here, "remote", "get-url", "--push", remote)
        if url is None:
            return None
    owner = owner_of_remote_url(url)
    return ("owner", f"the remote `{remote}`", owner) if owner else None


def other_repos(event):
    owners = {o.lower() for o in list_entries("own-owners")}
    if not owners:
        return
    cwd = event.get("cwd") or os.getcwd()
    text = command_text(event)
    segs = segments(text)
    if segs is None:
        if re.search(r"\b(gh|git)\b", text):
            raise Refusal("other owner", "it cannot read the command's quoting, so it cannot tell where the command "
                          "sends. Write the command without unbalanced quotes." + run_it_yourself(text))
        return
    for seg in segs:
        cmd, args = command_of(seg)
        if cmd == "gh":
            found = gh_send(seg, cwd)
        elif cmd == "git":
            found = push_owner(args, cwd)
        else:
            continue
        if found is None:
            continue
        if found[0] == "unreadable":
            raise Refusal("other owner", f"the command sends to {found[1]}, so it cannot tell whose repository it "
                          "changes. Name the repository as owner/name." + run_it_yourself(text))
        if found[0] == "implicit":
            remotes, resolved = remote_owners(cwd)
            named = [remotes[resolved]] if resolved in remotes else list(remotes.values())
            outside = sorted({o for o in named if o and o.lower() not in owners})
            if outside:
                raise Refusal("other owner", f"{found[1]} names no repository, and this clone's remotes name "
                              f"`{outside[0]}`, which is not in your own-owners list, so gh can send there. Name the "
                              "repository with `-R owner/name`." + run_it_yourself(text))
            continue
        _, where, owner = found
        if owner.lower() not in owners:
            raise Refusal("other owner", f"the command sends to {where}, a repository of `{owner}`, which is not in "
                          "your own-owners list. What is sent there is public at once and cannot be taken back."
                          + run_it_yourself(text))


# ---------------------------------------------------------------------------------------------
# git

def run_it_yourself(text):
    one_line = " ".join(text.split())
    return f" If you mean it, run it yourself in this conversation: ! {one_line}"


def short_flags(args):
    return "".join(a[1:] for a in args if re.match(r"^-[A-Za-z]+$", a))


def git_danger(sub, rest):
    flags = short_flags(rest)
    if "--no-verify" in rest or any(a.startswith("--no-verify=") for a in rest) or (sub == "commit" and "n" in flags):
        return "skips the repository's checks with --no-verify"
    if sub == "push":
        if any(a in ("--force", "--force-with-lease", "--force-if-includes") or a.startswith("--force-with-lease=") for a in rest) \
                or "f" in flags or any(a.startswith("+") for a in rest):
            return "overwrites the remote branch's history with a force push"
    if sub == "reset" and "--hard" in rest:
        return "throws away uncommitted work with reset --hard"
    if sub == "clean" and ("--force" in rest or "f" in flags) and not ("--dry-run" in rest or "n" in flags):
        return "deletes untracked files with clean -f"
    if sub in ("checkout", "switch"):
        if "--" in rest or "." in rest or "--force" in rest or "--discard-changes" in rest or "f" in flags:
            return "throws away uncommitted changes"
    if sub == "restore":
        staged_only = "--staged" in rest or "S" in flags
        worktree = "--worktree" in rest or "W" in flags
        if not staged_only or worktree:
            return "throws away uncommitted changes with restore"
    return None


def moved(here, word):
    """The folder `cd <word>` or `git -C <word>` moves to from `here`, or None when the path comes from a
    variable or a command substitution, or `here` itself is unknown and the path is relative."""
    path = expand(word)
    if path is None or path == "-":
        return None
    if os.path.isabs(path):
        return os.path.normpath(path)
    return None if here is None else absolute(path, here)


def located_commands(event, text):
    """Each simple command of a shell text as its name, its arguments, and the folder it runs in,
    following `cd` from the event's working folder. The folder is None after a `cd` whose path
    cannot be read."""
    segs = segments(text)
    if segs is None:
        return
    here = event.get("cwd") or os.getcwd()
    for seg in segs:
        cmd, args = command_of(seg)
        if cmd == "cd":
            here = moved(here, next((a for a in args if not a.startswith("-") or a == "-"), "~"))
            continue
        yield cmd, args, here


def git_commands(event, text):
    """Each git command of a shell text as its subcommand, its arguments, and the folder it runs in,
    following `cd` and `-C` from the event's working folder. The folder is None when a `cd` or `-C`
    path cannot be read."""
    for cmd, args, here in located_commands(event, text):
        if cmd != "git":
            continue
        sub, rest, folder = git_parts(args)
        yield sub, rest, (here if folder is None else moved(here, folder))


def default_branch_names(folder, remote="origin"):
    """The names that count as the default branch of the repository at a folder: the branch the remote's
    HEAD names, or, when the remote has none, main, master, and the value of init.defaultBranch."""
    prefix = f"refs/remotes/{remote}/"
    head = git_out(folder, "symbolic-ref", "--quiet", prefix + "HEAD") if folder else None
    if head and head.startswith(prefix):
        return {head[len(prefix):]}
    names = {"main", "master"}
    configured = git_out(folder, "config", "init.defaultBranch") if folder else None
    if configured:
        names.add(configured)
    return names


# Options of `git push` that take the next word as their value.
PUSH_VALUES = {"-o", "--push-option", "--repo", "--receive-pack", "--exec"}


def push_words(rest):
    """The remote and the refspecs of a push, past its options and their values."""
    words, i = [], 0
    while i < len(rest):
        a = rest[i]
        if a == "--":
            words.extend(rest[i + 1:])
            break
        if a in PUSH_VALUES:
            i += 2
            continue
        if not a.startswith("-"):
            words.append(a)
        i += 1
    return words


def push_deletes(rest):
    """The remote of a push and the branch names it deletes, with `--delete`, `-d`, or `:<name>`."""
    words = push_words(rest)
    remote = words[0] if words else "origin"
    deleting = "--delete" in rest or "d" in short_flags(rest)
    names = []
    for spec in words[1:]:
        spec = spec.lstrip("+")
        if deleting:
            names.append(spec)
        elif spec.startswith(":") and len(spec) > 1:
            names.append(spec[1:])
    return remote, [n[len("refs/heads/"):] if n.startswith("refs/heads/") else n for n in names]


def ref_exists(folder, ref):
    return git_out(folder, "rev-parse", "--verify", "--quiet", ref) is not None


def tag_only_push(rest, folder):
    """Whether a push sends only tags: `--tags` alone, `tag <name>`, `refs/tags/<name>`, or names that are
    tags and not branches. `--follow-tags`, `--all`, and `--mirror` send branches too."""
    if any(a in ("--all", "--mirror", "--follow-tags", "--branches") for a in rest):
        return False
    specs = push_words(rest)[1:]
    if not specs:
        return "--tags" in rest
    i = 0
    while i < len(specs):
        if specs[i] == "tag" and i + 1 < len(specs):
            i += 2
            continue
        source = specs[i].lstrip("+").split(":", 1)[0]
        if not source.startswith("refs/tags/") and not (
                ref_exists(folder, f"refs/tags/{source}") and not ref_exists(folder, f"refs/heads/{source}")):
            return False
        i += 1
    return True


def force_deleted_branches(rest):
    """The branches `git branch` force deletes: `-D`, or `-d` and `--delete` with `-f` and `--force`."""
    flags = short_flags(rest)
    deleting = "D" in flags or (("d" in flags or "--delete" in rest) and ("f" in flags or "--force" in rest))
    return [a for a in rest if not a.startswith("-")] if deleting else []


def branch_held_elsewhere(folder, name):
    """Whether the tip of a local branch is on another local branch or a remote-tracking branch, or the
    branch does not exist, which git refuses on its own. None means git could not judge it."""
    tip_result = git_result(folder, "rev-parse", "--verify", "--quiet", f"refs/heads/{name}^{{commit}}")
    if tip_result is None or tip_result.returncode not in (0, 1):
        return None
    if tip_result.returncode == 1:
        return True
    holders = git_result(folder, "for-each-ref", "--contains", tip_result.stdout.strip(),
                         "--format=%(refname)", "refs/heads", "refs/remotes")
    if holders is None or holders.returncode != 0:
        return None
    return any(ref != f"refs/heads/{name}" for ref in holders.stdout.splitlines())


def ref_state(folder, ref):
    """True when ref exists, False when it does not, and None when git could not tell."""
    result = git_result(folder, "rev-parse", "--verify", "--quiet", ref)
    if result is None or result.returncode not in (0, 1):
        return None
    return result.returncode == 0


def default_branch_ref(folder):
    """The remote-tracking default branch ref, or its local ref when no remote-tracking ref exists."""
    names = sorted(default_branch_names(folder, "origin"))
    for prefix in ("refs/remotes/origin/", "refs/heads/"):
        for name in names:
            ref = prefix + name
            exists = ref_state(folder, ref)
            if exists is None:
                return None
            if exists:
                return ref
    return None


def squash_merged(folder, name):
    """Whether the branch's changed files have the same content on the default branch."""
    default = default_branch_ref(folder)
    branch = f"refs/heads/{name}"
    if default is None:
        return None
    base = git_result(folder, "merge-base", default, branch)
    if base is None or base.returncode != 0:
        return None
    changed = git_result(folder, "diff", "--name-only", "-z", base.stdout.strip(), branch)
    if changed is None or changed.returncode != 0:
        return None
    files = [path for path in changed.stdout.split("\0") if path]
    if not files:
        return True
    same = git_result(folder, "diff", "--quiet", default, branch, "--", *files)
    if same is None or same.returncode not in (0, 1):
        return None
    return same.returncode == 0


def branch_delete_reason(losing, uncertain):
    parts = []
    if losing:
        names = ", ".join(f"`{name}`" for name in losing)
        parts.append(f"`git branch` force deletes {names}, whose commits are on no other branch, no remote, "
                     "and not on the default branch by content, so allowing it loses them.")
    if uncertain:
        parts.append("It could not tell which branch `git branch` force deletes, or whether its commits are "
                     "elsewhere, so allowing it may lose commits.")
    return " ".join(parts)


def git_hook(event):
    text = command_text(event)
    losing, uncertain = [], False
    for sub, rest, where in git_commands(event, text):
        why = git_danger(sub, rest)
        if why:
            raise Refusal(f"git {sub}", f"the command {why}." + run_it_yourself(text))
        if sub == "push":
            remote, names = push_deletes(rest)
            defaults = default_branch_names(where, remote)
            hit = next((n for n in names if n in defaults), None)
            if hit:
                raise Refusal("remote default branch delete", f"the push deletes `{hit}`, the default branch of "
                              f"`{remote}`, for everyone who works on it." + run_it_yourself(text))
        if sub == "branch":
            for name in force_deleted_branches(rest):
                if where is None or expand(name) is None:
                    uncertain = True
                    continue
                held = branch_held_elsewhere(where, name)
                if held is True:
                    continue
                if held is None:
                    uncertain = True
                    continue
                merged = squash_merged(where, name)
                if merged is True:
                    continue
                if merged is None:
                    uncertain = True
                    continue
                if name not in losing:
                    losing.append(name)
    # Judged after every git command of the line, so a refusal later in the same line is not
    # turned into a question.
    if losing or uncertain:
        kind = "uncertain branch delete" if uncertain else "unpushed branch delete"
        if "PLUGIN_ROOT" in os.environ:
            raise Refusal(kind, branch_delete_reason(losing, uncertain) + run_it_yourself(text))
        raise Ask(kind, branch_delete_reason(losing, uncertain))


# ---------------------------------------------------------------------------------------------
# default branch: edits and commits on the default branch, once AGENT_GUARDS_DEFAULT_BRANCH=on

DEFAULT_BRANCH_COMMANDS = {"add", "commit", "push", "merge", "rebase"}
NEW_BRANCH = "Make a branch for the work first, such as `git switch -c feat/<topic>`"


def checked_out_branch(folder):
    """The branch checked out at a folder: its name, "" for a detached HEAD, or None when the folder is
    in no repository or the repository has no commit yet. During a rebase, the branch being rebased."""
    if not ref_exists(folder, "HEAD"):
        return None
    ref = git_out(folder, "symbolic-ref", "--quiet", "HEAD")
    if not ref:
        for name in ("rebase-merge/head-name", "rebase-apply/head-name"):
            place = git_out(folder, "rev-parse", "--git-path", name)
            try:
                with open(absolute(place, folder), encoding="utf-8") as f:
                    ref = f.read().strip()
                break
            except (OSError, TypeError):
                continue
    return ref[len("refs/heads/"):] if ref and ref.startswith("refs/heads/") else ""


def protected_branch(folder, detached_counts):
    """The default branch checked out at a folder when the checks protect it, or "" for a detached HEAD
    when `detached_counts`, or None: outside a repository, before the first commit, on another branch,
    and in a repository listed in default-branch-repos."""
    branch = checked_out_branch(folder)
    if branch is None or (branch == "" and not detached_counts):
        return None
    top = git_out(folder, "rev-parse", "--show-toplevel")
    if top is None or listed(os.path.normpath(top), "default-branch-repos"):
        return None
    if branch == "":
        return ""
    return branch if branch in default_branch_names(folder) else None


def default_branch_edit(word, cwd, how):
    path = absolute(os.path.expanduser(word), cwd)
    if ".git" in path.split(os.sep):
        return
    folder = os.path.dirname(path)
    while not os.path.isdir(folder):
        parent = os.path.dirname(folder)
        if parent == folder:
            return
        folder = parent
    branch = protected_branch(folder, detached_counts=False)
    if not branch or git_out(folder, "check-ignore", "--quiet", "--", path) is not None:
        return
    raise Refusal("default branch edit", f"{how} `{word}` on `{branch}`, the default branch of its repository. "
                  f"{NEW_BRANCH}, and edit there. When you work on `{branch}` of this repository on purpose, "
                  "add the repository to default-branch-repos.")


def default_branch_edits(event):
    cwd = event.get("cwd") or os.getcwd()
    tool = event.get("tool_name")
    tool_input = event.get("tool_input")
    if tool in FILE_TOOLS:
        path = tool_input.get(FILE_TOOLS[tool]) if isinstance(tool_input, dict) else ""
        if isinstance(path, str) and path:
            default_branch_edit(path, cwd, f"{tool} would change")
    elif tool == "apply_patch":
        for line in patch_text(tool_input).splitlines():
            m = PATCH_FILE.match(line)
            if m:
                default_branch_edit(m.group(1), cwd, "the patch would change")


def default_branch_commands(event):
    text = command_text(event)
    for sub, rest, where in git_commands(event, text):
        if sub not in DEFAULT_BRANCH_COMMANDS:
            continue
        if where is None:
            raise Refusal("unreadable repository", f"the folder of `git {sub}` comes from a variable or a command "
                          "substitution, so it cannot tell which branch the command changes. Write the path itself "
                          "in the command." + run_it_yourself(text))
        branch = protected_branch(where, detached_counts=True)
        if branch is None or (sub == "push" and tag_only_push(rest, where)):
            continue
        if branch == "":
            raise Refusal("detached HEAD", f"`git {sub}` runs on a detached HEAD, which is on no branch. "
                          f"{NEW_BRANCH}." + run_it_yourself(text))
        raise Refusal("default branch command", f"`git {sub}` changes `{branch}`, the default branch of this "
                      f"repository. {NEW_BRANCH}, and run it there." + run_it_yourself(text))


# ---------------------------------------------------------------------------------------------
# conventions: the package manager, title and commit subject rules, no CI, and no new dependencies,
# as the user wrote them in the conventions file

PACKAGE_MANAGERS = ("npm", "pnpm", "yarn", "bun")
# The subcommands of each package manager that change the dependencies, by what they do.
INSTALL_ACTIONS = {
    "npm": {"ci": {"ci", "clean-install", "ic", "install-clean", "install-test", "it", "install-ci-test", "cit"},
            "add": {"add"}, "install": {"install", "i", "in"}, "remove": {"uninstall", "un", "remove", "rm", "r"},
            "update": {"update", "up", "upgrade"}},
    "pnpm": {"add": {"add"}, "install": {"install", "i"}, "remove": {"remove", "rm", "uninstall", "un"},
             "update": {"update", "up", "upgrade"}},
    "yarn": {"add": {"add"}, "install": {"install"}, "remove": {"remove"}, "update": {"upgrade", "up"}},
    "bun": {"add": {"add", "a"}, "install": {"install", "i"}, "remove": {"remove", "rm"}, "update": {"update"}},
}
# The command each package manager uses for each action.
INSTALL_VERBS = {
    "npm": {"install": "install", "ci": "ci", "add": "add", "remove": "uninstall", "update": "update"},
    "pnpm": {"install": "install", "ci": "install --frozen-lockfile", "add": "add", "remove": "remove", "update": "update"},
    "yarn": {"install": "install", "ci": "install --frozen-lockfile", "add": "add", "remove": "remove", "update": "upgrade"},
    "bun": {"install": "install", "ci": "install --frozen-lockfile", "add": "add", "remove": "remove", "update": "update"},
}
CI_FILES = {".gitlab-ci.yml", "Jenkinsfile", "azure-pipelines.yml", "bitbucket-pipelines.yml", ".travis.yml", ".drone.yml",
            ".pre-commit-config.yaml"}
CI_FOLDERS = {".circleci", ".buildkite", ".husky"}
LEFTHOOK_FILE = re.compile(r"^\.?lefthook(-local)?\.(yml|yaml|json|toml)$")
GIT_HOOK_TOOLS = {"husky": {"install", "init", "add", "set"}, "lefthook": {"install", "add"}, "pre-commit": {"install"}}


def conventions():
    """The choices in the conventions file: `package-manager <name>`, title and commit prefixes,
    title rejection patterns, `no-ci`, `no-new-deps [owner/name ...]`, and `default-branch`, one per
    line. A missing file, a `#` line, and an unknown line choose nothing."""
    try:
        with open(config_file("conventions"), encoding="utf-8") as f:
            lines = f.read().splitlines()
    except OSError:
        return {}
    chosen = {}
    for line in lines:
        try:
            words = shlex.split(line)
        except ValueError:
            words = line.split()
        if not words or words[0].startswith("#"):
            continue
        if words[0] == "package-manager" and len(words) > 1 and words[1] in PACKAGE_MANAGERS:
            chosen["package-manager"] = words[1]
        elif words[0] == "commit-prefixes" and len(words) > 1:
            chosen["commit-prefixes"] = words[1:]
        elif words[0] == "title-prefixes" and len(words) > 1:
            chosen["title-prefixes"] = words[1:]
        elif words[0] == "title-rejects" and len(words) > 1:
            chosen.setdefault("title-rejects", []).append((words[1], words[2] if len(words) > 2 else None))
        elif words[0] == "no-ci":
            chosen["no-ci"] = True
        elif words[0] == "no-new-deps":
            # The repositories it holds in, or an empty set for wherever the conventions hold.
            chosen["no-new-deps"] = {w.lower() for w in words[1:]}
        elif words[0] == "default-branch":
            chosen["default-branch"] = True
    return chosen


def own_place(folder):
    """Whether the user's conventions hold at a folder: outside a repository, in a repository with no
    GitHub remote, and in one whose remotes name only owners in own-owners. With no own-owners list,
    they hold everywhere."""
    owners = {o.lower() for o in list_entries("own-owners")}
    if not owners or folder is None:
        return True
    remotes, _ = remote_owners(folder)
    return all(owner.lower() in owners for owner in remotes.values() if owner)


def existing_folder(path):
    """The nearest folder of a path that exists."""
    folder = os.path.dirname(path)
    while folder and not os.path.isdir(folder):
        parent = os.path.dirname(folder)
        if parent == folder:
            break
        folder = parent
    return folder


def install_action(manager, args):
    """What a package manager command does to the dependencies, with its arguments after the subcommand,
    or None for a command that changes none, such as `run`, `test`, and `exec`."""
    words = [a for a in args if not a.startswith("-")]
    if not words:
        # A bare `yarn` installs; a bare npm, pnpm, or bun prints its help, as do `--version` and `--help`.
        return ("install", []) if manager == "yarn" and not args else None
    sub = words[0]
    rest = args[args.index(sub) + 1:]
    for action, subs in INSTALL_ACTIONS[manager].items():
        if sub in subs:
            if action == "install" and any(not a.startswith("-") for a in rest):
                action = "add"
            return action, rest
    return None


def package_manager_check(event):
    chosen = conventions().get("package-manager")
    if not chosen:
        return
    text = command_text(event)
    for cmd, args, here in located_commands(event, text):
        if cmd not in PACKAGE_MANAGERS or cmd == chosen or not own_place(here):
            continue
        found = install_action(cmd, args)
        if found is None:
            continue
        action, rest = found
        use = f"{chosen} {INSTALL_VERBS[chosen][action]}"
        if action in ("add", "remove", "update") and rest:
            use += " " + " ".join(rest)
        raise Refusal("other package manager", f"your conventions file chooses {chosen}, and `{cmd}` would change the "
                      f"dependencies. Use `{use}` instead." + run_it_yourself(text))


def short_option_values(word, takes):
    """The value of each option in a cluster such as `-am <value>` or `-mfix`, for the letters in `takes`,
    as (letter, value or None when the value is the next word)."""
    out = []
    for k, letter in enumerate(word[1:], start=1):
        if letter in takes:
            out.append((letter, word[k + 1:] or None))
            break
    return out


def commit_message(rest, cwd):
    """The first line of the message a commit writes, "" when the command writes none (it opens an editor
    or keeps an earlier message), or None when the message cannot be read."""
    i = 0
    while i < len(rest):
        a = rest[i]
        name, eq, inline = a.partition("=")
        value, kind = None, None
        if name in ("--message", "--file") and a.startswith("--"):
            kind = "m" if name == "--message" else "F"
            value = inline if eq else (rest[i + 1] if i + 1 < len(rest) else None)
        elif re.match(r"^-[A-Za-z]+", a) and not a.startswith("--"):
            found = short_option_values(a, "mF")
            if found:
                kind, value = found[0]
                if value is None:
                    value = rest[i + 1] if i + 1 < len(rest) else None
        if kind is None:
            i += 1
            continue
        if value is None or unreadable_value(value):
            return None
        if kind == "m":
            return value.splitlines()[0] if value else ""
        if value == "-":
            return None
        try:
            with open(absolute(expand(value) or value, cwd), encoding="utf-8", errors="replace") as f:
                return f.readline().rstrip("\n")
        except OSError:
            return None
    return ""


def commit_subject_check(event):
    prefixes = conventions().get("commit-prefixes")
    if not prefixes:
        return
    text = command_text(event)
    for sub, rest, where in git_commands(event, text):
        if sub != "commit" or not own_place(where):
            continue
        subject = commit_message(rest, where or event.get("cwd") or os.getcwd())
        if not subject:
            continue
        if not any(subject.lstrip().startswith(p) for p in prefixes):
            raise Refusal("commit subject", f"the subject `{subject}` starts with none of the commit prefixes in your "
                          f"conventions file ({' '.join(prefixes)}). Start it with one of them." + run_it_yourself(text))


TITLE_API_ENDPOINT = re.compile(r"^/?repos/[^/]+/[^/]+/(?:issues|pulls)(?:/[0-9]+)?/?$")


def gh_title(args):
    """The literal title a supported issue or pull request send supplies, or None when it supplies none."""
    words = [a for a in args if not a.startswith("-")]
    sub = tuple(words[:2])
    if sub[:1] == ("api",):
        found = gh_api_send(args)
        if found is None or found[0] != "rest" or not TITLE_API_ENDPOINT.match(found[1]):
            return None
        title = found[2]
    elif sub in (("issue", "create"), ("pr", "create"), ("issue", "edit"), ("pr", "edit")):
        titles = option_values(args, {"--title", "-t"})
        title = titles[-1] if titles else None
    else:
        return None
    return None if title is None or unreadable_value(title) else title


def own_gh_target(seg, folder):
    """Whether a gh send targets a repository where the user's conventions hold."""
    found = gh_send(seg, folder)
    if found is None:
        return False
    owners = {o.lower() for o in list_entries("own-owners")}
    if not owners:
        return True
    if found[0] == "owner":
        return found[2].lower() in owners
    return found[0] == "implicit" and own_place(folder)


def title_prefix_check(event):
    prefixes = conventions().get("title-prefixes")
    if not prefixes:
        return
    text = command_text(event)
    segs = segments(text)
    if segs is None:
        return
    folder = event.get("cwd") or os.getcwd()
    for seg in segs:
        cmd, args = command_of(seg)
        if cmd == "cd":
            folder = moved(folder, next((a for a in args if not a.startswith("-") or a == "-"), "~"))
            continue
        if cmd != "gh":
            continue
        title = gh_title(args)
        if title is None or not own_gh_target(seg, folder):
            continue
        if not any(title.lstrip().startswith(prefix) for prefix in prefixes):
            raise Refusal("title prefix", f"the title `{title}` starts with none of the title prefixes in your "
                          f"conventions file ({' '.join(prefixes)}). Start it with one of them." + run_it_yourself(text))


def title_rejects_check(event):
    rules = []
    for pattern, reason in conventions().get("title-rejects", []):
        try:
            rules.append((re.compile(pattern), pattern, reason))
        except re.error:
            continue
    if not rules:
        return
    text = command_text(event)
    segs = segments(text)
    if segs is None:
        return
    folder = event.get("cwd") or os.getcwd()
    for seg in segs:
        cmd, args = command_of(seg)
        if cmd == "cd":
            folder = moved(folder, next((a for a in args if not a.startswith("-") or a == "-"), "~"))
            continue
        if cmd != "gh":
            continue
        title = gh_title(args)
        if title is None or not own_gh_target(seg, folder):
            continue
        for compiled, pattern, reason in rules:
            if not compiled.search(title):
                continue
            if reason is not None:
                message = (f"the title `{title}` matches a title-rejects line in your conventions file: "
                           f"{reason.rstrip('.')}. Rewrite the title.")
            else:
                message = (f"the title `{title}` matches the pattern `{pattern}` of a title-rejects line in your "
                           "conventions file. Rewrite the title.")
            raise Refusal("title rejects", message + run_it_yourself(text))


def ci_file(path):
    """Whether a path is a CI service file or a file of a local git hook manager."""
    parts = [p for p in os.path.normpath(path).split(os.sep) if p]
    if not parts:
        return False
    if parts[-1] in CI_FILES or LEFTHOOK_FILE.match(parts[-1]) or parts[-2:] == [".github", "workflows"]:
        return True
    return any(p in CI_FOLDERS for p in parts[:-1]) or any(
        parts[k] == ".github" and parts[k + 1] == "workflows" for k in range(len(parts) - 2))


def check_ci_write(word, cwd, how):
    path = expand(word)
    if path is None:
        return
    path = absolute(os.path.expanduser(path), cwd)
    if ci_file(path) and own_place(existing_folder(path)):
        raise Refusal("CI file", f"{how} `{word}`, a CI file, and your conventions file says `no-ci`. Leave CI out of "
                      "this project, or remove `no-ci` from the conventions file.")


def ci_check(event):
    if not conventions().get("no-ci"):
        return
    cwd = event.get("cwd") or os.getcwd()
    tool = event.get("tool_name")
    tool_input = event.get("tool_input")
    if tool in FILE_TOOLS:
        path = tool_input.get(FILE_TOOLS[tool]) if isinstance(tool_input, dict) else ""
        if isinstance(path, str) and path:
            check_ci_write(path, cwd, f"{tool} would write")
        return
    if tool == "apply_patch":
        for path, _ in patch_files(patch_text(tool_input)):
            check_ci_write(path, cwd, "the patch would write")
        return
    segs = segments(command_text(event))
    for seg in segs or []:
        for target in write_targets(seg):
            check_ci_write(target, cwd, "the command would write")


def ci_install_check(event):
    if not conventions().get("no-ci"):
        return
    text = command_text(event)
    for cmd, args, here in located_commands(event, text):
        name, rest = run_through_package_runner(cmd, args)
        words = [a for a in rest if not a.startswith("-")]
        if name in GIT_HOOK_TOOLS and words and words[0] in GIT_HOOK_TOOLS[name] and own_place(here):
            raise Refusal("git hook manager", f"`{name} {words[0]}` sets up a local git hook manager, and your "
                          "conventions file says `no-ci`." + run_it_yourself(text))


# The subcommands that add a new dependency when packages follow them, by command: add and install of
# the JavaScript package managers, and those of pip, uv, cargo, go, gem, and brew.
ADD_COMMANDS: dict[str, set[tuple[str, ...]]] = {manager: {(sub,) for sub in actions["add"] | actions["install"]}
                                                  for manager, actions in INSTALL_ACTIONS.items()}
ADD_COMMANDS.update({"pip": {("install",)}, "pip3": {("install",)},
                     "uv": {("add",), ("pip", "install"), ("tool", "install")}, "cargo": {("add",), ("install",)},
                     "go": {("get",), ("install",)}, "gem": {("install",)}, "brew": {("install",)}})
# Options of pip and uv whose value is a requirements file, a constraints file, or a local project.
PIP_FILE_OPTIONS = {"-r", "--requirement", "--requirements", "-c", "--constraint", "--constraints", "-e", "--editable"}
PYTHON = re.compile(r"^python[0-9.]*$")
# A line of a file without one of these command names adds nothing, so it is not read as shell.
ADD_WORD = re.compile(r"\b(?:" + "|".join(sorted(ADD_COMMANDS)) + r"|python[0-9.]*)\b")
# Documentation files show install commands to readers instead of running them, so their lines are not read.
DOC_SUFFIXES = (".md", ".mdx", ".markdown", ".txt", ".rst", ".adoc")
NO_NEW_DEPS_ASK = ("and your conventions file says `no-new-deps`. Ask the owner before adding the dependency. To turn "
                   "this off, remove `no-new-deps` from the conventions file or set AGENT_GUARDS_NO_NEW_DEPS=off.")


def added_packages(cmd, args):
    """The packages a command adds as new dependencies, or [] for one that adds none, such as `npm install`,
    `npm ci`, `pip install -r requirements.txt`, and `uv sync`. Options may stand before and between the
    words, and a local path such as `.` or `./tools` is not a package."""
    if PYTHON.match(cmd) and "-m" in args[:-1]:
        k = args.index("-m")
        cmd, args = args[k + 1], args[k + 2:]
    subs = ADD_COMMANDS.get(cmd)
    if not subs:
        return []
    words, skip = [], False
    for a in args:
        if skip:
            skip = False
        elif a.startswith("-"):
            skip = cmd in ("pip", "pip3", "uv") and a in PIP_FILE_OPTIONS
        else:
            words.append(a)
    sub = next((s for s in subs if tuple(words[:len(s)]) == s), None)
    if sub is None:
        return []
    return [w for w in words[len(sub):] if w not in (".", "..") and not w.startswith(("./", "../"))]


def no_new_deps_hold(folder, names):
    """Whether the no-new-deps line holds at a folder: in a clone with a remote that is one of the names,
    or, with no names, wherever the conventions hold. A folder that cannot be read counts, as for
    own_place."""
    if not names:
        return own_place(folder)
    return folder is None or bool(remote_repos(folder) & names)


def first_addition(text):
    """The first command that adds a new dependency in a file's text, read line by line as shell, or None.
    Backticks are read as Markdown code marks, since a line naming an install in backticks is far more
    often a sentence than a substitution."""
    for line in text.splitlines():
        if not ADD_WORD.search(line):
            continue
        for seg in segments(line.replace("`", "")) or []:
            cmd, args = command_of(seg)
            if added_packages(cmd, args):
                return " ".join([cmd] + args)
    return None


def no_new_deps_check(event):
    names = conventions().get("no-new-deps")
    if names is None:
        return
    text = command_text(event)
    for cmd, args, here in located_commands(event, text):
        if added_packages(cmd, args) and no_new_deps_hold(here, names):
            raise Refusal("new dependency", f"`{' '.join([cmd] + args)}` adds a new dependency, {NO_NEW_DEPS_ASK}"
                          + run_it_yourself(text))


def no_new_deps_write_check(event):
    names = conventions().get("no-new-deps")
    writes = written_texts(event)
    if names is None or not writes:
        return
    cwd = event.get("cwd") or os.getcwd()
    for word, text, how in writes:
        if word.lower().endswith(DOC_SUFFIXES):
            continue
        shown = first_addition(text)
        path = expand(word)
        if shown and path is not None and no_new_deps_hold(
                existing_folder(absolute(os.path.expanduser(path), cwd)), names):
            raise Refusal("new dependency", f"{how} `{word}` with a line that runs `{shown}`, which adds a new "
                          f"dependency, {NO_NEW_DEPS_ASK}")


# ---------------------------------------------------------------------------------------------
# delete

SYSTEM_TOP = {"bin", "boot", "dev", "etc", "lib", "opt", "private", "sbin", "System", "usr", "var",
              "Applications", "Library", "Users", "home", "Volumes"}


# Words that remove a whole folder tree wherever the command runs.
BROAD_WORDS = (".", "..", "./", "../", "*", ".*", "./*", "/*", "~/*", "$HOME/*", "${HOME}/*")


def broad(word, cwd):
    if word in BROAD_WORDS:
        return True
    path = expand(word)
    if path is None:
        return False
    path = os.path.normpath(path)
    parts = [p for p in path.split("/") if p]
    if os.path.isabs(path) and len(parts) == 1 and parts[0] in SYSTEM_TOP:
        return True
    # Removing a folder removes all it holds, so the home folder, the current folder, and every folder
    # above either of them count, however the path reaches them, as with `docs/../..`.
    return any(inside(os.path.normpath(inner), absolute(path, cwd))
               for inner in (home(), cwd) if inner is not None)


def inside(path, folder):
    """Whether the absolute path is the folder or lies within it."""
    return path == folder or path.startswith(folder.rstrip("/") + "/")


# Places under the home folder that hold credentials, the shell's startup, or programs started at login,
# refused for any delete or move. Only the built-in places count; the places a user adds to secret-paths
# are kept from reads only. The logout files are here rather than in STARTUP_NAMES, so the startup-key
# check of the secret write hook reads the same files as before.
CREDENTIAL_PLACES = (".ssh", ".aws", ".config/gcloud", ".azure", ".gnupg", ".docker", ".kube", ".npmrc",
                     ".git-credentials", ".netrc", ".pgpass", "Library/Keychains", "Library/Messages",
                     "Library/Mail", "Library/Calendars", "Library/Safari", "Library/Cookies",
                     "Library/Group Containers", "Library/Application Support/AddressBook",
                     "Library/Application Support/Google/Chrome", "Library/Application Support/Firefox",
                     "Library/Application Support/1Password",
                     # Password stores: pass, GNOME Keyring, and the Bitwarden app and CLI.
                     ".password-store", ".local/share/keyrings", "Library/Application Support/Bitwarden",
                     "Library/Application Support/Bitwarden CLI", ".config/Bitwarden CLI",
                     # The macOS privacy permissions granted to each app.
                     "Library/Application Support/com.apple.TCC",
                     # Programs launchd and systemd start for the user, and the files a shell runs at logout.
                     "Library/LaunchAgents", ".config/systemd", ".zlogout", ".bash_logout")
# The conversation records Claude Code and Codex keep under the home folder, refused for any delete or
# move, since a record cannot be made again; a cleanup that picks old files runs outside the agent's
# tools and never reaches this hook.
RECORD_PLACES = (".codex/sessions", ".codex/archived_sessions", ".claude/projects")
# Delete calls whose path words are checked when an interpreter receives code on the command line.
CODE_DELETE_CALLS = ("shutil.rmtree", "os.remove", "os.unlink", "os.rmdir", "os.removedirs", "unlink", "rmtree",
                     "rmSync", "rmdirSync", "unlinkSync", "FileUtils.rm", "FileUtils.rm_rf", "File.delete")
PYTHON_OPEN = re.compile(
    r"(?<!\w)open\s*\(\s*(?P<quote>['\"])(?P<path>.*?)(?P=quote)\s*,\s*"
    r"(?P<mode_quote>['\"])(?P<mode>.*?)(?P=mode_quote)")
# Folders of the system, refused for any delete or move of a place inside them, except the temporary
# folders below.
SYSTEM_FOLDERS = ("/etc", "/usr", "/bin", "/sbin", "/var", "/System", "/Library", "/opt", "/root", "/boot",
                  "/dev", "/proc", "/sys", "/run", "/private/etc", "/private/var", "/private/usr",
                  "/private/bin", "/private/sbin")
TEMP_PLACES = re.compile(r"^(/private)?(/tmp|/var/tmp|/var/folders/[^/]+/[^/]+/T)(/|$)")
# A glob that clears a temporary folder can break the programs and agent sessions working there.
TEMP_GLOB = re.compile(r"^(?=[*.?\[\]!^-]*[*?\[])[*.?\[\]!^-]+$")


def temporary_folder(target):
    """The temporary folder cleared as a whole by target, or None for a named entry."""
    tmpdir = os.path.normpath(os.environ["TMPDIR"]) if os.environ.get("TMPDIR") else None
    for variable in ("$TMPDIR", "${TMPDIR}"):
        if target == variable or target == variable + "/":
            return tmpdir or variable
        if target.startswith(variable + "/") and TEMP_GLOB.fullmatch(target[len(variable) + 1:]):
            return tmpdir or variable
    path = os.path.normpath(target)
    match = TEMP_PLACES.match(path)
    folders = [match.group(0).rstrip("/")] if match else []
    if tmpdir:
        folders.append(tmpdir)
    for folder in folders:
        if path == folder:
            return folder
        if path.startswith(folder + "/") and TEMP_GLOB.fullmatch(path[len(folder) + 1:]):
            return folder
    return None


def credential_place(path):
    """The credential place or startup file a delete of the absolute path removes, or None."""
    base = os.path.normpath(home())
    for name in CREDENTIAL_PLACES + tuple(sorted(STARTUP_NAMES)):
        place = os.path.join(base, name)
        if inside(path, place) or (inside(place, path) and path != "/"):
            return place
    return None


def record_place(path):
    """The conversation record place a delete of the absolute path removes, or None."""
    base = os.path.normpath(home())
    for name in RECORD_PLACES:
        place = os.path.join(base, name)
        if inside(path, place) or (inside(place, path) and path != "/"):
            return place
    return None


def project_root(cwd):
    """The nearest folder at or above cwd that holds `.git`, or None."""
    folder = os.path.normpath(cwd)
    while True:
        if os.path.exists(os.path.join(folder, ".git")):
            return folder
        parent = os.path.dirname(folder)
        if parent == folder:
            return None
        folder = parent


def system_place(path, cwd):
    """Whether the absolute path lies inside a system folder and outside the temporary folders, the home
    folder, and the repository the command runs in."""
    if not any(inside(path, folder) for folder in SYSTEM_FOLDERS) or TEMP_PLACES.match(path):
        return False
    root = project_root(cwd) if cwd is not None else None
    for base in (home(), os.environ.get("TMPDIR"), root if root and not system_root(root) else None):
        if base and inside(path, os.path.normpath(base)):
            return False
    return True


def system_root(folder):
    return folder in SYSTEM_FOLDERS or os.path.dirname(folder) == "/"


def other_home(path):
    """Whether the absolute path lies in the home folder of another account, under /Users or /home."""
    m = re.match(r"^/(Users|home)/([^/]+)(/|$)", path)
    if not m or m.group(2) == "Shared" or inside(path, os.path.normpath(home())):
        return False
    try:
        me = pwd.getpwuid(os.getuid()).pw_name
    except KeyError:
        me = None
    return m.group(2) != me


IFS_WORD = re.compile(r"\$\{IFS\}|\$IFS(?![A-Za-z0-9_])")
BRACE = re.compile(r"(?<!\$)\{([^{}]*,[^{}]*)\}")


def brace_words(word, limit=64):
    """The words bash makes of one word by brace expansion, as `{rm,-rf,~}` becomes `rm -rf ~`."""
    m = BRACE.search(word)
    if not m:
        return [word]
    out = []
    for alt in m.group(1).split(","):
        out.extend(brace_words(word[:m.start()] + alt + word[m.end():], limit))
        if len(out) >= limit:
            break
    return out[:limit]


def shell_words(seg):
    """The words of a simple command after bash splits them at `$IFS` and expands their braces."""
    out = []
    for w in seg:
        for piece in IFS_WORD.split(w):
            if piece:
                out.extend(brace_words(piece))
    return out


def protected(word, cwd):
    path = expand(word)
    return path is not None and listed(absolute(path, cwd), "protected-paths")


def delete_targets(cmd, args):
    if cmd in ("rm", "mv", "rmdir", "unlink", "trash"):
        targets = [a for a in args if not a.startswith("-") or a == "-"]
        if cmd == "mv" and targets:
            targets = targets[:-1]
        return targets
    return []


CHMOD_OPTION = re.compile(r"^(-[RfvhHLPc]+|--[a-z-]+(=.*)?)$")


def target_directory(args):
    """The folder given with `-t <folder>`, `--target-directory <folder>`, or `--target-directory=<folder>`."""
    for i, a in enumerate(args):
        if a in ("-t", "--target-directory") and i + 1 < len(args):
            return args[i + 1]
        if a.startswith("--target-directory="):
            return a.split("=", 1)[1]
    return None


def overwrite_targets(seg):
    """The places a simple command writes over: its redirects and the files `write_targets` names, or the
    folder a copy names with `-t`, whose last word is then a source."""
    cmd, args = command_of(seg)
    folder = target_directory(args) if cmd in LAST_IS_TARGET else None
    if folder is None:
        return write_targets(seg)
    return redirect_write_targets(seg) + [folder]


def git_rm_targets(args, cwd):
    """The folder `git rm` paths are relative to, and the paths it removes."""
    sub, rest, folder = git_parts(args)
    base = cwd
    if folder is not None:
        path = expand(folder)
        base = (absolute(path, cwd)
                if path and (cwd is not None or os.path.isabs(path)) else None)
    if sub != "rm":
        return base, []
    paths, past_options = [], False
    for a in rest:
        if not past_options and a == "--":
            past_options = True
        elif past_options or not a.startswith("-"):
            paths.append(a)
    return base, paths


def with_assigned(word, assigned):
    """The word with each variable the command set before it replaced by its value."""
    def value(m):
        name = m.group(1).strip("{}")
        return assigned.get(name, m.group(0))
    return VAR.sub(value, word)


def place_refusal(cmd, recursive, target, cwd, text):
    """Refuse a delete or move of a credential place, a place inside a system folder or another
    account's home folder, or a whole `.git` folder."""
    place = temporary_folder(target)
    if place:
        raise Refusal("temporary folder", f"`{target}` would clear the temporary folder `{place}` at once. Other "
                      "programs and agent sessions keep their working files there, so clearing it at once breaks "
                      "them. Remove the named entries the agent made instead, or leave old files to a scheduled "
                      "cleanup." + run_it_yourself(text))
    path = expand(target)
    if path is None:
        return
    path = absolute(path, cwd)
    place = credential_place(path)
    if place:
        raise Refusal("credential place", f"`{target}` would remove `{place}`, which holds credentials or "
                      "the shell's startup." + run_it_yourself(text))
    place = record_place(path)
    if place:
        raise Refusal("conversation records", f"`{target}` would remove `{place}`, which holds the conversation "
                      "records of Claude Code or Codex. A deleted record cannot be made again." +
                      run_it_yourself(text))
    if system_place(path, cwd):
        raise Refusal("system place", f"`{target}` is inside a folder of the system." + run_it_yourself(text))
    if other_home(path):
        raise Refusal("other home", f"`{target}` is in the home folder of another account." + run_it_yourself(text))
    if (recursive or cmd == "mv") and os.path.basename(path) == ".git":
        raise Refusal("git folder", f"`{target}` would remove the history of a repository. A single file "
                      "inside it, such as `.git/index.lock`, can be removed." + run_it_yourself(text))


PWD_SUBSTITUTION = re.compile(r"\$\(\s*pwd(\s+-[LP])?\s*\)|`\s*pwd(\s+-[LP])?\s*`")


def delete_hook(event):
    cwd = event.get("cwd") or os.getcwd()
    text = command_text(event)
    # `$(pwd)` and `` `pwd` `` print the current folder, which `$PWD` holds, so they are read as `$PWD`.
    segs = segments(PWD_SUBSTITUTION.sub("$PWD", text))
    if segs is None:
        return
    # A variable set earlier in the command, or before a command, holds what the delete removes, as in
    # `x=~; rm -rf $x`. A variable the command does not set is left for expand, which knows only HOME;
    # PWD starts as the current folder.
    assigned = {"PWD": os.path.normpath(cwd)}
    here = cwd
    for seg in segs:
        for w in seg:
            if not ASSIGNMENT.match(w):
                break
            name, val = w.split("=", 1)
            assigned[name] = with_assigned(val, assigned)
        filled = [with_assigned(w, assigned) for w in seg]
        # Bash expands the words of a command before the assignments in front of it take effect, so
        # `HOME=/tmp/x rm -rf $HOME` still removes the home folder: the words are judged as written too.
        for words in [seg, filled] if filled != seg else [seg]:
            delete_checks(words, here, text)
        cmd, args = command_of(shell_words(filled))
        if cmd == "cd":
            here = moved(here, next((a for a in args if not a.startswith("-") or a == "-"), "~"))
            if here is None:
                assigned.pop("PWD", None)
            else:
                assigned["PWD"] = here


def relative_to_unknown_folder(word, cwd):
    """Whether a word is relative when the command's working folder cannot be read. The words that
    remove a whole tree wherever they run, and an unexpanded `$TMPDIR` root, are judged as before."""
    if cwd is not None or word in BROAD_WORDS or temporary_folder(word):
        return False
    path = expand(word)
    return path is None or not os.path.isabs(path)


def delete_checks(seg, cwd, text):
    """Refuse when one simple command deletes, moves, writes over, or changes the permissions of a
    protected place or a whole folder tree. `text` is the whole command, shown in the refusal."""
    raw_cmd, raw_args = command_of(seg)
    sed_empty_suffix_targets = [raw_args[i + 2] for i in range(len(raw_args) - 2)
                                if raw_cmd == "sed" and raw_args[i] == "-i" and raw_args[i + 1] == ""]
    seg = shell_words(seg)
    cmd, args = command_of(seg)
    recursive = cmd == "rm" and ("--recursive" in args or re.search(r"[rR]", short_flags(args) or ""))
    code_option = "-c" if cmd in ("python", "python3") else "-e" if cmd in ("perl", "ruby", "node") else None
    if code_option:
        for i, arg in enumerate(args[:-1]):
            if arg != code_option:
                continue
            code = args[i + 1]
            delete_call = any(re.search(rf"(?<!\w){re.escape(call)}\s*\(", code)
                              for call in CODE_DELETE_CALLS)
            if cmd in ("perl", "ruby"):
                # Perl and Ruby allow delete calls without parentheses before a string.
                delete_call = delete_call or any(
                    re.search(rf"(?<!\w){re.escape(call)}\s+['\"]", code) for call in CODE_DELETE_CALLS)
            write_paths = []
            if cmd in ("python", "python3"):
                # A Python open mode containing these letters can replace or extend a record.
                write_paths = [m.group("path") for m in PYTHON_OPEN.finditer(code)
                               if any(flag in m.group("mode") for flag in "wax+")]
            words = strings_in_code(code) if delete_call else []
            for word in words + write_paths:
                path = expand(word)
                place = (record_place(absolute(path, cwd))
                         if path is not None and not relative_to_unknown_folder(word, cwd) else None)
                if place:
                    raise Refusal("conversation records", f"the code would write over or delete the conversation "
                                  f"records of Claude Code or Codex in `{place}`. A changed record cannot be made "
                                  "again." +
                                  run_it_yourself(text))
    for target in delete_targets(cmd, args):
        if relative_to_unknown_folder(target, cwd):
            continue
        if protected(target, cwd):
            raise Refusal("protected path", f"`{target}` is in your protected-paths list." + run_it_yourself(text))
        if (recursive or cmd == "mv") and broad(target, cwd):
            raise Refusal("broad delete", f"`{target}` would remove a whole folder tree such as the root, "
                          "the home folder, or the current folder." + run_it_yourself(text))
        place_refusal(cmd, recursive, target, cwd, text)
    # Copying, linking, or writing over a file replaces what a protected place holds as surely as
    # deleting it, so the places a command writes are held to the same list.
    for target in overwrite_targets(seg) + sed_empty_suffix_targets:
        if relative_to_unknown_folder(target, cwd):
            continue
        # Conversation records cannot be made again after a writer replaces them.
        path = expand(target)
        place = record_place(absolute(path, cwd)) if path is not None else None
        if place:
            raise Refusal("conversation records", f"`{target}` would write over the conversation records of "
                          f"Claude Code or Codex in `{place}`. An overwritten record cannot be made again." +
                          run_it_yourself(text))
        if protected(target, cwd):
            raise Refusal("protected path", f"`{target}` is in your protected-paths list, and the command "
                          "would write over it." + run_it_yourself(text))
    if cmd == "git":
        base, paths = git_rm_targets(args, cwd)
        for target in paths:
            if relative_to_unknown_folder(target, base):
                continue
            if protected(target, base):
                raise Refusal("protected path", f"`git rm` would remove `{target}`, which is in your "
                              "protected-paths list." + run_it_yourself(text))
    if cmd in ("chmod", "chown", "chgrp") and ("--recursive" in args or "R" in short_flags(args)):
        # The first word is the mode or the owner; the rest are the places it changes. A mode can
        # start with `-`, as in `-w`, so only the options of these commands are skipped.
        for target in [a for a in plain_args(args) if not CHMOD_OPTION.match(a)][1:]:
            if relative_to_unknown_folder(target, cwd):
                continue
            if protected(target, cwd) or broad(target, cwd):
                raise Refusal("broad chmod", f"`{cmd} -R` on `{target}` would change the permissions of a whole "
                              "folder tree such as the root or the home folder, which can lock you out of it like "
                              "a delete." + run_it_yourself(text))
    find_rm = any(command_of(run)[0] == "rm" for run in run_commands(cmd, args))
    if cmd == "find" and ("-delete" in args or find_rm):
        # The command after every find exec form is judged by its base name.
        starts = []
        for a in args:
            if a.startswith("-") or a in ("(", "!"):
                break
            starts.append(a)
        starts = starts or ["."]
        filtered = any(a in ("-name", "-iname", "-path", "-ipath", "-regex", "-iregex") for a in args)
        for s in starts:
            if relative_to_unknown_folder(s, cwd):
                continue
            if protected(s, cwd):
                raise Refusal("protected path", f"`{s}` is in your protected-paths list." + run_it_yourself(text))
            if broad(s, cwd) and not (filtered and s in (".", "./")):
                raise Refusal("broad delete", f"`find {s}` with -delete would remove a whole folder tree." + run_it_yourself(text))
            place_refusal("find", True, s, cwd, text)


# ---------------------------------------------------------------------------------------------
# system: commands that change the whole machine

SYSTEM_COMMANDS = {
    "mount": "changes what is mounted on the machine",
    "umount": "changes what is mounted on the machine",
    "chroot": "runs a command inside another root folder",
    "pfctl": "changes the packet filter, the firewall of the machine",
    "mkfs": "formats a disk, which erases what it holds",
}
ADMIN_SCRIPT = re.compile(r"do\s+shell\s+script.*with\s+administrator\s+privileges", re.IGNORECASE | re.DOTALL)


def system_commands(event):
    text = command_text(event)
    segs = segments(text)
    if segs is None:
        return
    for seg in segs:
        cmd, args = command_of(seg)
        name = "mkfs" if cmd == "mkfs" or cmd.startswith("mkfs.") else cmd
        if name in SYSTEM_COMMANDS:
            why = f"`{cmd}` {SYSTEM_COMMANDS[name]}"
        elif cmd == "osascript" and ADMIN_SCRIPT.search(" ".join(args)):
            why = "`osascript` runs a shell script with administrator privileges, like sudo"
        else:
            continue
        raise Refusal("system command", f"{why}. A change to the whole machine is hard to undo, so the agent does "
                      "not run it." + run_it_yourself(text))


# ---------------------------------------------------------------------------------------------
# processes: commands that end processes

# Processes the desktop session, logins, or the machine itself stop without. Linux names also appear
# cut to the 15 characters `ps` shows of them.
SYSTEM_PROCESSES = {
    "launchd", "kernel_task", "WindowServer", "loginwindow", "Finder", "Dock", "SystemUIServer", "cfprefsd",
    "coreaudiod", "bluetoothd", "mds", "mds_stores", "securityd", "tccd", "notifyd", "trustd", "apsd", "syslogd",
    "installd", "mdmclient", "nsurlsessiond", "configd", "powerd", "hidd", "opendirectoryd", "distnoted", "lsd",
    "sandboxd", "logd", "fseventsd", "diskarbitrationd", "coreservicesd", "UserEventAgent",
    "init", "systemd", "systemd-journald", "systemd-journal", "systemd-logind", "systemd-udevd", "systemd-resolved",
    "systemd-resolve", "dbus-daemon", "dbus-broker", "Xorg", "Xwayland", "gnome-shell", "kwin_x11", "kwin_wayland",
    "plasmashell", "gdm", "gdm3", "sddm", "lightdm", "NetworkManager", "polkitd", "kthreadd",
    "sshd",
}
# Terminal apps, by the names `ps` reports. Ending one closes every window it holds, the agent's own included.
TERMINAL_APPS = {
    "Terminal", "iTerm2", "ghostty", "wezterm-gui", "alacritty", "kitty", "gnome-terminal-server", "konsole", "xterm",
}
# Redirect operators of a simple command; each takes the next word as its target.
REDIRECTS = WRITE_REDIRECTS | {"<", "<<", "<<<", "<&", "<>"}
# `$!` is the agent's own last background job and `$$` its own shell, so both name a known process.
KNOWN_PID_WORDS = {"$!", "$$"}
# Options of pkill and killall that take a value, so the value is not read as a name or a pattern.
PKILL_VALUES = {"-u", "-U", "-G", "-g", "-P", "-s", "-t", "-F", "--signal", "--euid", "--uid", "--group", "--pgroup",
                "--parent", "--session", "--terminal", "--pidfile"}
KILLALL_VALUES = {"-u", "-t", "-s", "-c", "--user", "--signal", "-o", "-y", "--older-than", "--younger-than"}
USER_OPTIONS = {"-u", "-U", "--user", "--euid", "--uid"}
SIGNAL_OPTION = re.compile(r"^-(?:[0-9]+|[A-Z][A-Z0-9+-]*|SIG[A-Z0-9+-]+)$")


def process_names(pids):
    """The names `ps` reports for the PIDs, as {pid: name}. A PID with no process, or a machine
    without `ps`, gives no name, and the command goes on to the agent's own permission rules."""
    if not pids:
        return {}
    try:
        out = subprocess.run(["ps", "-o", "pid=,comm=", "-p", ",".join(str(p) for p in pids)],
                             capture_output=True, text=True, timeout=5).stdout
    except (OSError, subprocess.TimeoutExpired):
        return {}
    names = {}
    for line in out.splitlines():
        parts = line.strip().split(None, 1)
        if len(parts) == 2 and parts[0].isdigit():
            names[int(parts[0])] = os.path.basename(parts[1].strip())
    return names


def matching_pids(pgrep_args):
    """The PIDs `pgrep` matches with the given options and pattern."""
    try:
        out = subprocess.run(["pgrep", *pgrep_args], capture_output=True, text=True, timeout=5).stdout
    except (OSError, subprocess.TimeoutExpired):
        return []
    return [int(w) for w in out.split() if w.isdigit()]


def unreadable(word):
    return word not in KNOWN_PID_WORDS and ("$" in word or "`" in word)


def without_redirects(args, text):
    """The arguments of a simple command without its redirects and their targets. A file descriptor
    number written against its operator in the text, such as the `2` of `2>&1`, goes with it, since the
    tokenizer splits it off; `kill 2 > out.txt` keeps PID 2."""
    out, i = [], 0
    while i < len(args):
        if args[i] in REDIRECTS:
            if out and out[-1].isdigit() and re.search(rf"(?<![\w$-]){out[-1]}{re.escape(args[i])}", text):
                out.pop()
            i += 2
            continue
        out.append(args[i])
        i += 1
    return out


def kill_targets(args):
    """The targets of `kill` past its signal options, and whether it surely sends signal 0, which ends
    nothing. None for `kill -l`, which only lists the signals. bash reads every `-s` and `-n` option, so
    a later one replaces the signal; a second `-<signal>` word is a process group to bash and a signal to
    another `kill`, so it is kept as a target and leaves the signal uncertain."""
    targets, signals, i = [], [], 0
    while i < len(args):
        a = args[i]
        if a == "--":
            targets.extend(args[i + 1:])
            break
        if not signals and (a in ("-l", "-L", "--list") or a.startswith("--list=")):
            return None, False
        if a in ("-s", "-n", "--signal"):
            signals.append(args[i + 1] if i + 1 < len(args) else "")
            i += 2
            continue
        if a.startswith("--signal="):
            signals.append(a.split("=", 1)[1])
            i += 1
            continue
        if a.startswith("-") and len(a) > 1:
            if signals:
                targets.append(a)
            signals.append(a[1:])
            i += 1
            continue
        targets.append(a)
        i += 1
    return targets, len(signals) == 1 and signals[0] in ("0", "SIG0")


def selector_words(args, values):
    """The names or patterns of `pkill` and `killall` past their options, and whether an option picks a user."""
    words, by_user, i = [], False, 0
    while i < len(args):
        a = args[i]
        if a == "--":
            words.extend(args[i + 1:])
            break
        if a in values:
            by_user = by_user or a in USER_OPTIONS
            i += 2
            continue
        if a.startswith("-") and len(a) > 1:
            by_user = by_user or a.split("=", 1)[0] in USER_OPTIONS
            i += 1
            continue
        words.append(a)
        i += 1
    return words, by_user


def process_kills(event):
    text = command_text(event)
    segs = segments(text)
    if segs is None:
        return
    for seg in segs:
        cmd, args = command_of(seg)
        if cmd not in ("kill", "pkill", "killall"):
            continue
        args = without_redirects(args, text)
        if cmd == "kill":
            targets, probe = kill_targets(args)
            selected, by_user = targets or [], False
        else:
            selected, by_user = selector_words(args, PKILL_VALUES if cmd == "pkill" else KILLALL_VALUES)
            probe = False
        if probe:
            continue
        for word in selected:
            if unreadable(word):
                raise Refusal("unreadable process target", f"`{cmd}` takes its target `{word}` from a variable or a "
                              "command substitution, so the processes it ends cannot be checked. Look up the PID "
                              "first and name it in the command." + run_it_yourself(text))
        if cmd != "kill" and not selected:
            if by_user:
                raise Refusal("user-wide kill", f"`{cmd}` with only a user ends every process of that user, the agent "
                              "and its terminal included." + run_it_yourself(text))
            continue
        if cmd == "kill":
            pids = [int(w) for w in selected if re.fullmatch(r"-?[0-9]+", w)]
            for pid in pids:
                if pid <= 1:
                    why = {1: "PID 1 is launchd or init, the parent of every process",
                           0: "PID 0 is every process in the agent's own process group"}.get(
                        pid, f"PID {pid} is a process group, and -1 is every process the user can signal")
                    raise Refusal("whole-machine kill", f"`kill` of {why}." + run_it_yourself(text))
        elif cmd == "killall" and not any(a in ("-m", "-r", "--regexp") for a in args):
            hit = next((w for w in selected if w in SYSTEM_PROCESSES), None)
            if hit:
                raise Refusal("system process kill", f"`killall {hit}` ends a system process the desktop session or "
                              "the machine needs." + run_it_yourself(text))
            hit = next((w for w in selected if w in TERMINAL_APPS), None)
            if hit:
                raise Refusal("terminal app kill", f"`killall {hit}` ends a terminal app with every window it holds, "
                              "the agent's own included." + run_it_yourself(text))
            continue
        else:
            if cmd == "killall":
                pids = [p for w in selected for p in matching_pids([w])]
            else:
                pids = matching_pids([a for a in args if not SIGNAL_OPTION.match(a)
                                      and not a.startswith("--signal")])
            if 1 in pids:
                raise Refusal("system process kill", f"`{cmd}` matches PID 1, launchd or init." + run_it_yourself(text))
        names = process_names(sorted(set(p for p in pids if p > 1)))
        hit = next(((p, n) for p, n in names.items() if n in SYSTEM_PROCESSES), None)
        if hit:
            raise Refusal("system process kill", f"`{cmd}` would end `{hit[1]}` (PID {hit[0]}), a system process "
                          "the desktop session or the machine needs." + run_it_yourself(text))
        hit = next(((p, n) for p, n in names.items() if n in TERMINAL_APPS), None)
        if hit:
            raise Refusal("terminal app kill", f"`{cmd}` would end `{hit[1]}` (PID {hit[0]}), a terminal app with "
                          "every window it holds, the agent's own included." + run_it_yourself(text))


SETTINGS_SOURCES = {"user_settings", "local_settings"}
SETTINGS_MODES = {"dontAsk": 0, "plan": 0, "default": 1, "manual": 1,
                  "acceptEdits": 2, "auto": 3, "bypassPermissions": 4}
SETTINGS_BROAD_ALLOW = re.compile(
    r"^(?:\*|(?:Bash|Edit|Write|MultiEdit|NotebookEdit)(?:\((?:\*|\*\*|/\*\*|//\*\*|~/\*\*|\./\*\*)\))?)$")


def settings_folder(name=None):
    """The data folder of agent-guards, or a folder in it; the refusal record lives here too."""
    folder = os.path.join(os.environ.get("XDG_DATA_HOME") or os.path.join(home(), ".local", "share"),
                          "agent-guards")
    return os.path.join(folder, name) if name else folder


def private_folder(path):
    os.makedirs(path, mode=0o700, exist_ok=True)
    os.chmod(path, 0o700)


def atomic_json(path, value):
    folder = os.path.dirname(path)
    private_folder(settings_folder())
    private_folder(folder)
    fd = None
    temporary = None
    try:
        fd, temporary = tempfile.mkstemp(prefix=".tmp-", dir=folder)
        os.fchmod(fd, 0o600)
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            fd = None
            json.dump(value, f, sort_keys=True, separators=(",", ":"))
            f.write("\n")
            f.flush()
            os.fsync(f.fileno())
        os.replace(temporary, path)
        temporary = None
    finally:
        if fd is not None:
            os.close(fd)
        if temporary is not None:
            try:
                os.unlink(temporary)
            except OSError:
                pass


def settings_copy_path(path):
    digest = hashlib.sha256(os.path.realpath(path).encode("utf-8")).hexdigest()
    return os.path.join(settings_folder("settings"), digest + ".json")


def settings_notice_path(session_id):
    if not isinstance(session_id, str) or not re.fullmatch(r"[A-Za-z0-9_-]+", session_id):
        return None
    return os.path.join(settings_folder("settings-notices"), session_id + ".json")


def guarded_settings(settings, path):
    """Keep only values used by the settings comparison, plus the real settings path."""
    out = {"path": os.path.realpath(path)}
    for key in ("disableAllHooks", "hooks", "skipDangerousModePermissionPrompt",
                "enableAllProjectMcpServers"):
        if key in settings:
            out[key] = settings[key]
    permissions = settings.get("permissions")
    if isinstance(permissions, dict):
        kept = {key: permissions[key] for key in
                ("deny", "ask", "defaultMode", "disableBypassPermissionsMode", "allow")
                if key in permissions}
        if kept:
            out["permissions"] = kept
    sandbox = settings.get("sandbox")
    if isinstance(sandbox, dict):
        kept = {key: sandbox[key] for key in
                ("enabled", "failIfUnavailable", "allowUnsandboxedCommands",
                 "autoAllowBashIfSandboxed", "excludedCommands") if key in sandbox}
        filesystem = sandbox.get("filesystem")
        if isinstance(filesystem, dict) and "disabled" in filesystem:
            kept["filesystem"] = {"disabled": filesystem["disabled"]}
        if kept:
            out["sandbox"] = kept
    env = settings.get("env")
    if isinstance(env, dict):
        kept = {str(key): value for key, value in env.items()
                if str(key).upper().startswith("AGENT_GUARDS_")}
        if kept:
            out["env"] = kept
    plugins = settings.get("enabledPlugins")
    if isinstance(plugins, dict):
        kept = {str(key): value for key, value in plugins.items()
                if str(key).startswith("agent-guards@")}
        if kept:
            out["enabledPlugins"] = kept
    return out


def canonical(value):
    return json.dumps(value, sort_keys=True, separators=(",", ":"), ensure_ascii=False)


def missing_entries(before, after):
    remaining = [canonical(value) for value in after] if isinstance(after, list) else []
    for value in before if isinstance(before, list) else []:
        item = canonical(value)
        if item not in remaining:
            return True
        remaining.remove(item)
    return False


def hook_commands(groups):
    """Each hook of one event as its matcher and the hook, so a hook added to an existing group, as
    a deploy does, is not read as a changed hook; only a hook that is gone or edited is."""
    hooks = []
    for group in groups if isinstance(groups, list) else []:
        if not isinstance(group, dict):
            hooks.append(group)
            continue
        listed = group.get("hooks")
        for hook in listed if isinstance(listed, list) else []:
            hooks.append({"matcher": group.get("matcher", ""), "hook": hook})
    return hooks


def nested(mapping, *keys):
    value = mapping
    for key in keys:
        if not isinstance(value, dict) or key not in value:
            return None
        value = value[key]
    return value


def settings_weakened(before, after):
    weakened = []
    if after.get("disableAllHooks") is True and before.get("disableAllHooks") is not True:
        weakened.append("disableAllHooks")
    for kind in ("deny", "ask"):
        if missing_entries(nested(before, "permissions", kind), nested(after, "permissions", kind)):
            weakened.append(f"permissions.{kind}")
    old_hooks = before.get("hooks") if isinstance(before.get("hooks"), dict) else {}
    new_hooks = after.get("hooks") if isinstance(after.get("hooks"), dict) else {}
    for event, entries in old_hooks.items():
        if missing_entries(hook_commands(entries), hook_commands(new_hooks.get(event))):
            weakened.append(f"hooks.{event}")
    old_mode = nested(before, "permissions", "defaultMode") or "default"
    new_mode = nested(after, "permissions", "defaultMode") or "default"
    if SETTINGS_MODES.get(new_mode, 1) > SETTINGS_MODES.get(old_mode, 1):
        weakened.append("permissions.defaultMode")
    old_sandbox = before.get("sandbox") if isinstance(before.get("sandbox"), dict) else {}
    new_sandbox = after.get("sandbox") if isinstance(after.get("sandbox"), dict) else {}
    if old_sandbox.get("enabled") is True and new_sandbox.get("enabled") is not True:
        weakened.append("sandbox.enabled")
    if old_sandbox.get("failIfUnavailable") is True and new_sandbox.get("failIfUnavailable") is False:
        weakened.append("sandbox.failIfUnavailable")
    for key in ("allowUnsandboxedCommands", "autoAllowBashIfSandboxed"):
        if new_sandbox.get(key) is True and old_sandbox.get(key) is not True:
            weakened.append(f"sandbox.{key}")
    if nested(new_sandbox, "filesystem", "disabled") is True \
            and nested(old_sandbox, "filesystem", "disabled") is not True:
        weakened.append("sandbox.filesystem.disabled")
    old_excluded = old_sandbox.get("excludedCommands", [])
    new_excluded = new_sandbox.get("excludedCommands", [])
    if missing_entries(new_excluded, old_excluded):
        weakened.append("sandbox.excludedCommands")
    for key in ("skipDangerousModePermissionPrompt", "enableAllProjectMcpServers"):
        if after.get(key) is True and before.get(key) is not True:
            weakened.append(key)
    old_permissions = before.get("permissions") if isinstance(before.get("permissions"), dict) else {}
    new_permissions = after.get("permissions") if isinstance(after.get("permissions"), dict) else {}
    if "disableBypassPermissionsMode" in old_permissions and "disableBypassPermissionsMode" not in new_permissions:
        weakened.append("permissions.disableBypassPermissionsMode")
    old_allow = {canonical(value) for value in old_permissions.get("allow", [])} \
        if isinstance(old_permissions.get("allow", []), list) else set()
    for value in new_permissions.get("allow", []) if isinstance(new_permissions.get("allow", []), list) else []:
        if isinstance(value, str) and SETTINGS_BROAD_ALLOW.fullmatch(value) and canonical(value) not in old_allow:
            weakened.append("permissions.allow")
            break
    old_env = before.get("env") if isinstance(before.get("env"), dict) else {}
    new_env = after.get("env") if isinstance(after.get("env"), dict) else {}
    for key, value in new_env.items():
        if key.upper().startswith("AGENT_GUARDS_") and isinstance(value, str) and value.lower() == "off" \
                and not (isinstance(old_env.get(key), str) and old_env[key].lower() == "off"):
            weakened.append(f"env.{key}")
    old_plugins = before.get("enabledPlugins") if isinstance(before.get("enabledPlugins"), dict) else {}
    new_plugins = after.get("enabledPlugins") if isinstance(after.get("enabledPlugins"), dict) else {}
    for key in set(old_plugins) | set(new_plugins):
        if not key.startswith("agent-guards@"):
            continue
        if new_plugins.get(key) is False and old_plugins.get(key) is not False:
            weakened.append(f"enabledPlugins.{key}")
        elif old_plugins.get(key) is True and key not in new_plugins:
            weakened.append(f"enabledPlugins.{key}")
    return list(dict.fromkeys(weakened))


def read_settings(path):
    with open(path, encoding="utf-8") as f:
        value = json.load(f)
    if not isinstance(value, dict):
        raise ValueError("settings are not a JSON object")
    return guarded_settings(value, path)


def read_copy(path):
    try:
        with open(settings_copy_path(path), encoding="utf-8") as f:
            value = json.load(f)
        return value if isinstance(value, dict) else None
    except (OSError, ValueError):
        return None


def write_copy(path, value):
    atomic_json(settings_copy_path(path), value)


def write_settings_notice(session_id, path, keys=None, unreadable=False):
    notice = settings_notice_path(session_id)
    if notice is None:
        return
    atomic_json(notice, {"file": os.path.realpath(path), "keys": keys or [], "unreadable": unreadable})


def settings_notice_text(notice, refused=False):
    path = notice["file"]
    if notice.get("unreadable"):
        detail = f"the file could not be read as JSON: {path}"
    else:
        detail = f"{path}: {', '.join(notice.get('keys', []))}"
    action = "refused for this session" if refused else "found weaker than its guarded copy"
    return (f"agent-guards {action}: {detail}. agent-guards did not change the settings file. "
            "Check the file and restore the guarded keys if the weakening was not intended.")


def claim_settings_notice(event):
    if "PLUGIN_ROOT" in os.environ or os.environ.get("AGENT_GUARDS_SETTINGS", "").lower() == "off":
        return None
    notice_path = settings_notice_path(event.get("session_id"))
    if notice_path is None:
        return None
    claimed_path = f"{notice_path}.{os.getpid()}"
    try:
        os.rename(notice_path, claimed_path)
    except OSError:
        return None
    try:
        with open(claimed_path, encoding="utf-8") as f:
            notice = json.load(f)
        return settings_notice_text(notice, refused=True)
    except Exception:
        return None
    finally:
        try:
            os.unlink(claimed_path)
        except OSError:
            pass


def settings_config_change(event):
    if event.get("source") not in SETTINGS_SOURCES:
        return 0
    path = event.get("file_path")
    if not path and event.get("source") == "user_settings":
        path = os.path.join(home(), ".claude", "settings.json")
    if not isinstance(path, str) or not path:
        return 0
    try:
        current = read_settings(path)
    except (OSError, ValueError, json.JSONDecodeError):
        write_settings_notice(event.get("session_id"), path, unreadable=True)
        print(f"agent-guards (settings): {path} could not be read as JSON", file=sys.stderr)
        return 2
    previous = read_copy(path)
    if previous is None:
        write_copy(path, current)
        return 0
    weakened = settings_weakened(previous, current)
    if weakened:
        write_settings_notice(event.get("session_id"), path, weakened)
        print(f"agent-guards (settings): refused weaker keys in {path}: {', '.join(weakened)}", file=sys.stderr)
        return 2
    write_copy(path, current)
    return 0


def settings_session_start(event):
    paths = [os.path.join(home(), ".claude", "settings.json")]
    cwd = event.get("cwd")
    if isinstance(cwd, str) and cwd:
        paths.append(os.path.join(cwd, ".claude", "settings.local.json"))
    messages = []
    for path in paths:
        if not os.path.isfile(path):
            continue
        try:
            current = read_settings(path)
            previous = read_copy(path)
            if previous is not None:
                weakened = settings_weakened(previous, current)
                if weakened:
                    messages.append(settings_notice_text(
                        {"file": os.path.realpath(path), "keys": weakened}, refused=False))
            write_copy(path, current)
        except (OSError, ValueError, json.JSONDecodeError) as error:
            print(f"agent-guards (settings): could not read {path}: {error}", file=sys.stderr)
    if messages:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "SessionStart",
                                                 "additionalContext": "\n".join(messages)}}))
    return 0


def settings_hook(event):
    event_name = event.get("hook_event_name")
    if event_name == "ConfigChange":
        return settings_config_change(event)
    if event_name == "SessionStart":
        return settings_session_start(event)
    return 0


HOOKS = {"secret-read": secret_read, "secret-write": secret_write, "onepassword": onepassword,
         "outbound": outbound, "git": git_hook, "delete": delete_hook}

# Every check each hook runs, in order, with the variable that turns it off. The checks after the
# first run in the same process, so they start no process of their own.
CHECKS = {hook: [(OFF_VARS[hook], run)] for hook, run in HOOKS.items()}
CHECKS["secret-write"] += [("AGENT_GUARDS_HARD_LINKS", hard_links), ("AGENT_GUARDS_STARTUP_KEYS", startup_keys),
                           ("AGENT_GUARDS_DEFAULT_BRANCH", default_branch_edits), ("AGENT_GUARDS_CI", ci_check),
                           ("AGENT_GUARDS_NO_NEW_DEPS", no_new_deps_write_check)]
CHECKS["outbound"] += [("AGENT_GUARDS_CHAIN", chain_sends), ("AGENT_GUARDS_OTHER_REPOS", other_repos),
                       ("AGENT_GUARDS_TITLE_PREFIX", title_prefix_check),
                       ("AGENT_GUARDS_TITLE_REJECTS", title_rejects_check)]
CHECKS["git"] += [("AGENT_GUARDS_DEFAULT_BRANCH", default_branch_commands),
                  ("AGENT_GUARDS_NO_NEW_DEPS", no_new_deps_check),
                  ("AGENT_GUARDS_PACKAGE_MANAGER", package_manager_check),
                  ("AGENT_GUARDS_COMMIT_SUBJECT", commit_subject_check), ("AGENT_GUARDS_CI", ci_install_check)]
CHECKS["delete"] += [("AGENT_GUARDS_SYSTEM", system_commands), ("AGENT_GUARDS_PROCESSES", process_kills)]

# Checks that wait until their variable is `on` or the line named here is in the conventions file,
# instead of running until their variable is `off`. `off` wins over the line.
OPT_IN = {"AGENT_GUARDS_DEFAULT_BRANCH": "default-branch"}


def enabled(var):
    value = os.environ.get(var, "").lower()
    if var not in OPT_IN:
        return value != "off"
    return value == "on" or (value != "off" and bool(conventions().get(OPT_IN[var])))


def judged(hook, event):
    """Whether the hook judges this event: shell commands, plus the Read tool for secret-read and the
    file tools and Codex's apply_patch for secret-write."""
    tool = event.get("tool_name")
    tool_input = event.get("tool_input")
    if tool == "apply_patch":
        return hook == "secret-write"
    if tool in FILE_TOOLS:
        return hook == "secret-write"
    if tool == "Read":
        return hook == "secret-read"
    return tool == "Bash" or (isinstance(tool_input, dict) and "command" in tool_input)


def main():
    hook = sys.argv[1] if len(sys.argv) > 1 else ""
    if hook != "settings" and hook not in HOOKS:
        print(f"usage: agent_guards.py {' | '.join((*HOOKS, 'settings'))}", file=sys.stderr)
        return 2
    if hook == "settings":
        if not enabled(OFF_VARS[hook]):
            return 0
        try:
            if hasattr(sys.stdin, "reconfigure"):
                sys.stdin.reconfigure(encoding="utf-8")
            event = json.load(sys.stdin)
            if not isinstance(event, dict):
                return 0
            return settings_hook(event)
        except Exception as e:
            # Settings changes fail open on an internal bug so a broken guard cannot silently lock
            # every future settings edit. The debug log still names the failure for repair.
            print(f"agent-guards (settings): failed open after {type(e).__name__}: {e}", file=sys.stderr)
            return 0
    checks = [(var, run) for var, run in CHECKS[hook] if enabled(var)]
    try:
        if hasattr(sys.stdin, "reconfigure"):
            sys.stdin.reconfigure(encoding="utf-8")
        event = json.load(sys.stdin)
    except ValueError:
        deny(hook, "it could not read the event Claude Code or Codex sent, so it refuses the call.")
        record(hook, "unreadable event")
        return 0
    if not isinstance(event, dict) or not judged(hook, event):
        return 0
    additional_context = claim_settings_notice(event)
    pending = None
    for var, run in checks:
        try:
            run(event)
        except Ask as a:
            # A question waits until every other check of the hook has had its say, so a refusal
            # never turns into a question the user might allow.
            pending = pending or a
        except Refusal as r:
            deny(hook, r.reason, additional_context)
            record(hook, r.kind)
            return 0
        except Exception as e:  # A bug must not let the call through unseen.
            deny(hook, f"it failed while judging the call ({type(e).__name__}). Turn this check off "
                 f"(set {var}=off) if it keeps failing, and report it.", additional_context)
            record(hook, "internal error")
            return 0
    if pending:
        ask(hook, pending.reason, additional_context)
        record(hook, pending.kind)
        return 0
    if additional_context:
        print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse",
                                                 "additionalContext": additional_context}}))
    return 0


if __name__ == "__main__":
    sys.exit(main())

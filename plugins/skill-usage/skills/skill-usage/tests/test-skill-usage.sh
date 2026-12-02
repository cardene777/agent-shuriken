#!/usr/bin/env bash
# Tests for the read-only skill usage summary against throwaway call logs.
set -u

HERE="$(cd "$(dirname "$0")" && pwd)"
PLUGIN="$HERE/../../.."
ROOT="$PLUGIN/../.."
SCRIPT="$HERE/../scripts/skill_usage.sh"
PASS=0
FAIL=0
T="$(mktemp -d)"
trap 'rm -rf "$T"' EXIT

ok() { PASS=$((PASS + 1)); printf 'ok    %s\n' "$1"; }
ng() { FAIL=$((FAIL + 1)); printf 'FAIL  %s\n' "$1"; printf '  %s\n' "$why"; }
check() { why=""; if "$2"; then ok "$1"; else ng "$1"; fi; }

export HOME="$T/home"
unset XDG_DATA_HOME SKILL_USAGE_LOG_DIR
export SKILL_USAGE_NOW=2000000000
mkdir -p "$HOME"

stamp() { jq -nr --argjson at "$((SKILL_USAGE_NOW - $1))" '$at | todate | sub("Z$"; ".123Z")'; }
clean_stamp() { stamp "$1" | sed 's/\.123Z$/Z/'; }
skill_line() {
  jq -nc --arg skill "$1" --arg start "$(stamp "$2")" --argjson duration "$3" --argjson ok "$4" \
    '{v:1, skill:$skill, start:$start, end:$start, duration_ms:$duration, ok:$ok}'
}
mcp_line() {
  jq -nc --arg server "$1" --arg tool "$2" --arg start "$(stamp "$3")" --argjson duration "$4" --argjson ok "$5" \
    '{v:1, server:$server, tool:$tool, start:$start, end:$start, duration_ms:$duration, ok:$ok}'
}
run() {
  if [ -n "${RUN_CWD:-}" ]; then
    (cd "$RUN_CWD" && bash "$SCRIPT" "$@")
  else
    bash "$SCRIPT" "$@"
  fi
}
json_ok() { printf '%s\n' "$1" | jq -e "$2" > /dev/null 2>&1; }

make_skill_fixture() {
  LOG="$T/skill-log"
  mkdir -p "$LOG"
  skill_line alpha $((20 * 86400)) 1000 true > "$LOG/skill-calls.jsonl.1"
  {
    skill_line alpha 3600 4000 true
    skill_line alpha 7200 2500 false
    skill_line beta $((3 * 86400)) 1000 true
    skill_line alpha $((40 * 86400)) 1000 true
    jq -nc --arg start "$(stamp 3600)" '{v:2,skill:"alpha",start:$start,end:$start,duration_ms:1000,ok:true}'
    printf 'not json\n'
  } > "$LOG/skill-calls.jsonl"
  export SKILL_USAGE_LOG_DIR="$LOG"
}

table_counts_skill_calls_per_period_from_the_log_and_its_1() {
  make_skill_fixture
  local out table alpha_last
  out="$(run --json 2>"$T/err")" || { why="--json did not exit 0 while the skill script is missing"; return 1; }
  alpha_last="$(clean_stamp 3600)"
  printf '%s\n' "$out" | jq -e --arg last "$alpha_last" '."24h" | length == 1 and .[0] == {name:"alpha",count:2,mean_sec:3,success_rate:0.5,last_call:$last}' > /dev/null 2>&1 || { why="24h did not contain alpha with its count, floor mean, success rate, and latest call"; return 1; }
  json_ok "$out" '."7d" | map(.name) == ["alpha", "beta"] and .[0].count == 2 and .[1].count == 1' || { why="7d did not sort alpha then beta with their counts"; return 1; }
  json_ok "$out" '."30d" | length == 2 and .[0].name == "alpha" and .[0].count == 3' || { why="30d did not include the rotated alpha call and exclude invalid or old calls"; return 1; }
  table="$(run 2>"$T/err")" || { why="table mode did not exit 0"; return 1; }
  printf '%s\n' "$table" | grep -q '^=== last 24h ===$' &&
    printf '%s\n' "$table" | grep -q '^=== last 7d ===$' &&
    printf '%s\n' "$table" | grep -q '^=== last 30d ===$' &&
    printf '%s\n' "$table" | grep -Eq '^NAME +COUNT +MEAN_SEC +SUCCESS +LAST_CALL' &&
    printf '%s\n' "$table" | grep -E '^alpha .*50%' > /dev/null || { why="tables did not have all period titles, the required header, and alpha at 50%"; return 1; }
}

mcp_counts_calls_per_mcp_server_and_tool() {
  LOG="$T/mcp-log"
  mkdir -p "$LOG"
  {
    mcp_line files read_file 3600 100 true
    mcp_line files read_file 7200 100 false
  } > "$LOG/mcp-calls.jsonl.1"
  mcp_line web fetch $((5 * 86400)) 100 true > "$LOG/mcp-calls.jsonl"
  skill_line should_not_appear 3600 1 true > "$LOG/skill-calls.jsonl"
  export SKILL_USAGE_LOG_DIR="$LOG"
  local out
  out="$(run --mcp --json 2>"$T/err")" || { why="--mcp --json did not exit 0"; return 1; }
  json_ok "$out" '."24h" | length == 1 and .[0].name == "files/read_file" and .[0].count == 2 and .[0].mean_sec == 0 and .[0].success_rate == 0.5 and (.[0].last_call | type) == "string"' || { why="24h did not summarize files/read_file"; return 1; }
  json_ok "$out" '."7d" | map(.name) == ["files/read_file", "web/fetch"]' || { why="7d did not include both MCP rows"; return 1; }
  json_ok "$out" '[."24h"[], ."7d"[], ."30d"[]] | all(.name != "should_not_appear")' || { why="MCP mode read the skill log"; return 1; }
}

skill_period_and_json_work_and_an_unknown_argument_exits_64() {
  make_skill_fixture
  local detail json period rc recent_first
  detail="$(run --skill alpha 2>"$T/err")" || { why="--skill alpha did not exit 0"; return 1; }
  recent_first="$(clean_stamp $((40 * 86400)))"
  printf '%s\n' "$detail" | grep -q '^=== skill: alpha ===$' &&
    printf '%s\n' "$detail" | grep -q '^\[24h\] count=2 ' &&
    printf '%s\n' "$detail" | grep -q '^=== last 30 calls ===$' || { why="skill detail omitted its title, 24h count, or recent title"; return 1; }
  [ "$(printf '%s\n' "$detail" | awk '/^=== last 30 calls ===$/{on=1;next} on {n++} END {print n+0}')" = 4 ] || { why="skill detail did not print four recent calls"; return 1; }
  [ "$(printf '%s\n' "$detail" | awk '/^=== last 30 calls ===$/{getline; print}' | jq -r .start)" = "$recent_first" ] || { why="recent calls were not oldest first"; return 1; }
  json="$(run --skill alpha --json 2>"$T/err")" || { why="skill JSON did not exit 0"; return 1; }
  json_ok "$json" '.skill == "alpha" and has("24h") and has("7d") and has("30d") and has("recent") and (.recent | length == 4)' || { why="skill JSON did not have the required period and recent keys"; return 1; }
  period="$(run --period 7d 2>"$T/err")" || { why="--period 7d did not exit 0"; return 1; }
  printf '%s\n' "$period" | grep -q '^=== last 7d ===$' && ! printf '%s\n' "$period" | grep -q '^=== last 24h ===$' || { why="--period 7d printed the wrong tables"; return 1; }
  period="$(run --period 7d --json 2>"$T/err")" || { why="--period 7d --json did not exit 0"; return 1; }
  json_ok "$period" 'type == "array" and length == 2' || { why="period JSON was not the seven-day array"; return 1; }
  for args in '--period 1y' '--steps' '--bogus' '--skill' '--skill alpha --mcp'; do
    run $args > /dev/null 2>"$T/err"; rc=$?
    [ "$rc" = 64 ] || { why="$args did not exit 64"; return 1; }
  done
  run --help > /dev/null 2>"$T/err"; rc=$?
  [ "$rc" = 0 ] || { why="--help did not exit 0"; return 1; }
}

a_missing_or_empty_log_names_the_setting_to_turn_on() {
  LOG="$T/missing-log"
  mkdir -p "$LOG"
  export SKILL_USAGE_LOG_DIR="$LOG"
  local out rc
  out="$(run 2>"$T/err")"; rc=$?
  [ "$rc" = 0 ] && printf '%s\n' "$out" | grep -q 'AGENT_NOTICES_SKILL_LOG=on' || { why="missing skill log did not name its setting and exit 0"; return 1; }
  out="$(run --mcp 2>"$T/err")"; rc=$?
  [ "$rc" = 0 ] && printf '%s\n' "$out" | grep -q 'AGENT_NOTICES_MCP_LOG=on' || { why="missing MCP log did not name its setting and exit 0"; return 1; }
  out="$(run --json 2>"$T/err")" || { why="missing JSON log did not exit 0"; return 1; }
  json_ok "$out" '.warn == "log-missing" and ."24h" == [] and ."7d" == [] and ."30d" == []' || { why="missing JSON log did not return empty periods and log-missing"; return 1; }
  : > "$LOG/skill-calls.jsonl"
  out="$(run 2>"$T/err")"; rc=$?
  [ "$rc" = 0 ] && printf '%s\n' "$out" | grep -q 'no calls logged yet' || { why="empty log did not identify itself without failing"; return 1; }
}

the_log_folder_follows_xdg_data_home_and_skill_usage_log_dir() {
  local out
  unset SKILL_USAGE_LOG_DIR XDG_DATA_HOME
  mkdir -p "$HOME/.local/share/agent-notices" "$T/xdg/agent-notices" "$T/custom"
  skill_line gamma 3600 1 true > "$HOME/.local/share/agent-notices/skill-calls.jsonl"
  skill_line delta 3600 1 true > "$T/xdg/agent-notices/skill-calls.jsonl"
  skill_line eps 3600 1 true > "$T/custom/skill-calls.jsonl"
  out="$(run --period 24h --json 2>"$T/err")" || { why="default log location did not run"; return 1; }
  json_ok "$out" 'map(.name) == ["gamma"]' || { why="default location did not select HOME data"; return 1; }
  export XDG_DATA_HOME="$T/xdg"
  out="$(run --period 24h --json 2>"$T/err")" || { why="XDG log location did not run"; return 1; }
  json_ok "$out" 'map(.name) == ["delta"]' || { why="XDG_DATA_HOME location did not win"; return 1; }
  export SKILL_USAGE_LOG_DIR="$T/custom"
  out="$(run --period 24h --json 2>"$T/err")" || { why="custom log location did not run"; return 1; }
  json_ok "$out" 'map(.name) == ["eps"]' || { why="SKILL_USAGE_LOG_DIR did not override XDG_DATA_HOME"; return 1; }
}

the_skill_only_reads_and_has_no_step_trace_mode() {
  make_skill_fixture
  local before after rc
  run --steps > /dev/null 2>"$T/err"; rc=$?
  [ "$rc" = 64 ] || { why="--steps was not refused with exit 64"; return 1; }
  [ -f "$SCRIPT" ] || { why="the skill script is missing"; return 1; }
  ! grep -Eq 'step-trace|curl|wget' "$SCRIPT" &&
    ! grep -Eq '(^|[;&|[:space:](])rm[[:space:]]' "$SCRIPT" || { why="the script declared a forbidden trace, network, or removal command"; return 1; }
  grep -Fq 'It only reads the logs; it writes nothing, runs no other program, and sends nothing.' "$PLUGIN/skills/skill-usage/SKILL.md" || { why="SKILL.md lacks the read-only promise"; return 1; }
  before="$(find "$LOG" -type f -exec cksum {} + | LC_ALL=C sort)"
  run > /dev/null 2>"$T/err" && run --json > /dev/null 2>"$T/err" || { why="read-only runs did not exit 0"; return 1; }
  after="$(find "$LOG" -type f -exec cksum {} + | LC_ALL=C sort)"
  [ "$before" = "$after" ] || { why="the log files or contents changed after reading"; return 1; }
}

the_plugin_is_listed_and_documented() {
  local path
  jq -e '.plugins[] | select(.name == "skill-usage" and .source == "./plugins/skill-usage")' "$ROOT/.claude-plugin/marketplace.json" > /dev/null 2>&1 || { why="marketplace lacks the skill-usage entry"; return 1; }
  grep -Fq '[skill-usage](plugins/skill-usage)' "$ROOT/README.md" &&
    grep -Fq '[skill-usage](plugins/skill-usage)' "$ROOT/README.ja.md" || { why="root READMEs do not link to the plugin"; return 1; }
  for path in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md CHANGELOG.md LICENSE .claude-plugin/plugin.json .codex-plugin/plugin.json assets/icon.svg skills/skill-usage/agents/openai.yaml; do
    [ -f "$PLUGIN/$path" ] || { why="plugin is missing $path"; return 1; }
  done
  grep -Fq AGENT_NOTICES_SKILL_LOG "$PLUGIN/README.md" && grep -Fq AGENT_NOTICES_MCP_LOG "$PLUGIN/README.md" || { why="plugin README does not name both logging settings"; return 1; }
}

installed_skill() {
  local root="$1" name="$2" description="$3"
  mkdir -p "$root/$name"
  printf '%s\n' '---' "name: $name" "$description" '---' 'Fixture body.' > "$root/$name/SKILL.md"
}

make_installed_fixture() {
  local cache="$HOME/.claude/plugins/cache/marketplace/catalog" log="$T/installed-log"
  INSTALLED_PROJECT="$T/installed-project"
  INSTALLED_EXTRA="$T/extra-skills"
  INSTALLED_CLAUDE="$HOME/.claude/skills"
  INSTALLED_CODEX="$HOME/.codex/skills"
  INSTALLED_AGENTS="$HOME/.agents/skills"
  INSTALLED_PLUGIN="$cache/2.0.0/skills"

  installed_skill "$INSTALLED_CLAUDE" claude-one 'description: Shared words travel together'
  installed_skill "$INSTALLED_CLAUDE" claude-same 'description: Shared words travel together'
  installed_skill "$INSTALLED_CLAUDE" claude-none 'description: Quartz velvet nebula'
  installed_skill "$INSTALLED_CLAUDE" claude-other 'description: Crimson amber saffron'
  installed_skill "$INSTALLED_CLAUDE" folded $'description: >\n  Folded words travel\n  together'
  installed_skill "$INSTALLED_CLAUDE" literal $'description: |\n  Literal words\n  stay separate'
  installed_skill "$INSTALLED_CLAUDE" zero-long 'description: A deliberately long description with isolated vocabulary for ordering the zero call skills before every shorter description'
  installed_skill "$INSTALLED_CLAUDE" zero-short 'description: Tiny description'
  installed_skill "$INSTALLED_CLAUDE" called-one 'description: One call ordering sample'
  installed_skill "$cache/1.0.0/skills" retired 'description: This older plugin version must not be listed'
  installed_skill "$INSTALLED_PLUGIN" catalog 'description: Plugin catalog description'
  installed_skill "$INSTALLED_CODEX" codex-skill 'description: Codex folder description'
  installed_skill "$INSTALLED_AGENTS" agents-skill 'description: Agents folder description'
  installed_skill "$INSTALLED_PROJECT/.claude/skills" project-skill 'description: Project folder description'
  installed_skill "$INSTALLED_EXTRA" extra-skill 'description: Extra folder description'

  mkdir -p "$log"
  {
    skill_line claude-one $((2 * 86400)) 1 true
    skill_line catalog:catalog $((3 * 86400)) 1 true
    skill_line catalog:catalog $((4 * 86400)) 1 true
  } > "$log/skill-calls.jsonl.1"
  {
    skill_line claude-one $((5 * 86400)) 1 true
    skill_line called-one $((6 * 86400)) 1 true
    skill_line catalog:catalog $((31 * 86400)) 1 true
    skill_line catalog $((1 * 86400)) 1 true
  } > "$log/skill-calls.jsonl"
  export SKILL_USAGE_LOG_DIR="$log"
  RUN_CWD="$INSTALLED_PROJECT"
}

installed_json() {
  run --installed --json 2>"$T/err"
}

--installed_lists_the_skills_of_each_folder_with_their_measures() {
  make_installed_fixture
  local out name source
  out="$(installed_json)" || { why="--installed --json did not exit 0; --installed is not implemented"; return 1; }
  while IFS=$'\t' read -r name source; do
    printf '%s\n' "$out" | jq -e --arg name "$name" --arg source "$source" '[.[] | select(.name == $name)] | length == 1 and .[0].source == $source and (.[0].description_length | type) == "number" and (.[0].calls | type) == "number" and (.[0].closest | type) == "string" and (.[0].overlap | type) == "number"' > /dev/null 2>&1 || { why="--installed did not give $name its source and all measures"; return 1; }
  done <<EOF
claude-one	$INSTALLED_CLAUDE
claude-same	$INSTALLED_CLAUDE
claude-none	$INSTALLED_CLAUDE
claude-other	$INSTALLED_CLAUDE
folded	$INSTALLED_CLAUDE
literal	$INSTALLED_CLAUDE
zero-long	$INSTALLED_CLAUDE
zero-short	$INSTALLED_CLAUDE
called-one	$INSTALLED_CLAUDE
catalog:catalog	$INSTALLED_PLUGIN
codex-skill	$INSTALLED_CODEX
agents-skill	$INSTALLED_AGENTS
project-skill	$INSTALLED_PROJECT/.claude/skills
EOF
  for name in claude-one claude-same claude-none claude-other folded literal zero-long zero-short called-one catalog:catalog codex-skill agents-skill project-skill; do
    printf '%s\n' "$out" | jq -e --arg name "$name" '[.[] | select(.name == $name)] | length == 1' > /dev/null 2>&1 || { why="--installed did not list fixture skill $name exactly once"; return 1; }
  done
  printf '%s\n' "$out" | jq -e 'all(.[]; .name != "retired")' > /dev/null 2>&1 || { why="--installed included the older plugin version"; return 1; }
}

--installed_counts_calls_by_the_name_the_agent_calls() {
  make_installed_fixture
  local out
  out="$(installed_json)" || { why="--installed --json did not exit 0; --installed is not implemented"; return 1; }
  printf '%s\n' "$out" | jq -e '[.[] | select(.name == "claude-one")][0].calls == 2 and [.[] | select(.name == "catalog:catalog")][0].calls == 2 and ([.[] | select(.name == "catalog")] | length) == 0 and [.[] | select(.name == "zero-short")][0].calls == 0' > /dev/null 2>&1 || { why="--installed did not count exact 30-day log names, including the plugin prefix"; return 1; }
}

--installed_measures_overlap_from_shared_words_and_character_pairs() {
  make_installed_fixture
  # Japanese descriptions written without spaces, built from code points so this file stays in English.
  installed_skill "$INSTALLED_CLAUDE" japanese-one "description: $(jq -rn '[26085,26412,35486,35500,26126,12399,20284,12383,25991,23383,21015,12391,12377] | implode')"
  installed_skill "$INSTALLED_CLAUDE" japanese-two "description: $(jq -rn '[26085,26412,35486,35500,26126,12399,20284,12383,25991,23383,12391,12377] | implode')"
  local out
  out="$(installed_json)" || { why="--installed --json did not exit 0; --installed is not implemented"; return 1; }
  printf '%s\n' "$out" | jq -e '[.[] | select(.name == "claude-one")][0] | .closest == "claude-same" and .overlap == 100' > /dev/null 2>&1 || { why="--installed did not give identical English descriptions 100 percent overlap"; return 1; }
  printf '%s\n' "$out" | jq -e '[.[] | select(.name == "claude-none")][0] | .overlap == 0' > /dev/null 2>&1 || { why="--installed did not give disjoint English descriptions 0 percent overlap"; return 1; }
  printf '%s\n' "$out" | jq -e '[.[] | select(.name == "japanese-one")][0] | .closest == "japanese-two" and .overlap > 0' > /dev/null 2>&1 || { why="--installed did not measure Japanese character-pair overlap"; return 1; }
}

--installed_reads_one-line_and_block_descriptions() {
  make_installed_fixture
  local out one folded literal
  one='Shared words travel together'
  folded=$'Folded words travel together\n'
  literal=$'Literal words\nstay separate\n'
  out="$(installed_json)" || { why="--installed --json did not exit 0; --installed is not implemented"; return 1; }
  printf '%s\n' "$out" | jq -e --argjson one "$(jq -n --arg text "$one" '$text | length')" --argjson folded "$(jq -n --arg text "$folded" '$text | length')" --argjson literal "$(jq -n --arg text "$literal" '$text | length')" '[.[] | select(.name == "claude-one")][0].description_length == $one and [.[] | select(.name == "folded")][0].description_length == $folded and [.[] | select(.name == "literal")][0].description_length == $literal' > /dev/null 2>&1 || { why="--installed did not count one-line, folded, and literal frontmatter text"; return 1; }
}

--installed_sorts_by_calls_length_overlap_or_name() {
  make_installed_fixture
  local default calls length overlap name rc
  default="$(installed_json)" || { why="--installed --json did not exit 0; --installed is not implemented"; return 1; }
  calls="$(run --installed --sort calls --json 2>"$T/err")" || { why="--installed --sort calls did not exit 0; --installed is not implemented"; return 1; }
  length="$(run --installed --sort length --json 2>"$T/err")" || { why="--installed --sort length did not exit 0; --installed is not implemented"; return 1; }
  overlap="$(run --installed --sort overlap --json 2>"$T/err")" || { why="--installed --sort overlap did not exit 0; --installed is not implemented"; return 1; }
  name="$(run --installed --sort name --json 2>"$T/err")" || { why="--installed --sort name did not exit 0; --installed is not implemented"; return 1; }
  printf '%s\n' "$default" | jq -e '([.[].name] | index("zero-long")) < ([.[].name] | index("zero-short")) and ([.[].name] | index("zero-short")) < ([.[].name] | index("called-one"))' > /dev/null 2>&1 || { why="default --installed order was not fewest calls then longest description"; return 1; }
  [ "$(printf '%s\n' "$calls" | jq -c '[.[] | .name]')" = "$(printf '%s\n' "$default" | jq -c '[.[] | .name]')" ] || { why="--sort calls did not order by fewest calls"; return 1; }
  printf '%s\n' "$length" | jq -e '.[0].name == "zero-long"' > /dev/null 2>&1 || { why="--sort length did not put the longest description first"; return 1; }
  printf '%s\n' "$overlap" | jq -e '.[0].overlap == 100' > /dev/null 2>&1 || { why="--sort overlap did not put the greatest overlap first"; return 1; }
  printf '%s\n' "$name" | jq -e '[.[].name] == ([.[].name] | sort)' > /dev/null 2>&1 || { why="--sort name did not sort names alphabetically"; return 1; }
  run --installed --sort x > /dev/null 2>"$T/err"; rc=$?
  [ "$rc" = 64 ] || { why="--installed --sort x did not exit 64"; return 1; }
}

--installed_takes_--dir_skips_missing_folders_and_gives_JSON() {
  make_installed_fixture
  local table json table_names json_names
  table="$(run --installed --dir "$INSTALLED_EXTRA" --dir "$T/missing-skills" 2>"$T/err")" || { why="--installed --dir did not exit 0; --installed is not implemented"; return 1; }
  json="$(run --installed --dir "$INSTALLED_EXTRA" --dir "$T/missing-skills" --json 2>"$T/err")" || { why="--installed --dir --json did not exit 0; --installed is not implemented"; return 1; }
  printf '%s\n' "$json" | jq -e --arg source "$INSTALLED_EXTRA" 'any(.[]; .name == "extra-skill" and .source == $source)' > /dev/null 2>&1 || { why="--installed --dir did not list the additional skill folder"; return 1; }
  table_names="$(printf '%s\n' "$table" | awk 'NR > 1 { print $1 }' | LC_ALL=C sort)"
  json_names="$(printf '%s\n' "$json" | jq -r '.[].name' | LC_ALL=C sort)"
  [ "$table_names" = "$json_names" ] || { why="--installed table and --json did not contain the same rows"; return 1; }
}

the_pages_describe_--installed() {
  local path missing=""
  for path in README.md README.ja.md docs/how-it-works.md docs/how-it-works.ja.md CHANGELOG.md; do
    grep -Fq -- '--installed' "$PLUGIN/$path" || missing="${missing}${missing:+, }$path"
  done
  awk '/^## \[Unreleased\]/{on=1; next} on && /^## /{exit} on && /--installed/{found=1} END{exit !found}' "$PLUGIN/CHANGELOG.md" || missing="${missing}${missing:+, }CHANGELOG.md Unreleased"
  [ -z "$missing" ] || { why="$missing do not describe the unimplemented --installed option"; return 1; }
}

check "the table counts skill calls per period from the log and its .1" table_counts_skill_calls_per_period_from_the_log_and_its_1
check "--mcp counts calls per MCP server and tool" mcp_counts_calls_per_mcp_server_and_tool
check "--skill, --period, and --json work and an unknown argument exits 64" skill_period_and_json_work_and_an_unknown_argument_exits_64
check "a missing or empty log names the setting to turn on" a_missing_or_empty_log_names_the_setting_to_turn_on
check "the log folder follows XDG_DATA_HOME and SKILL_USAGE_LOG_DIR" the_log_folder_follows_xdg_data_home_and_skill_usage_log_dir
check "the skill only reads and has no step trace mode" the_skill_only_reads_and_has_no_step_trace_mode
check "the plugin is listed and documented" the_plugin_is_listed_and_documented
check "--installed lists the skills of each folder with their measures" --installed_lists_the_skills_of_each_folder_with_their_measures
check "--installed counts calls by the name the agent calls" --installed_counts_calls_by_the_name_the_agent_calls
check "--installed measures overlap from shared words and character pairs" --installed_measures_overlap_from_shared_words_and_character_pairs
check "--installed reads one-line and block descriptions" --installed_reads_one-line_and_block_descriptions
check "--installed sorts by calls, length, overlap, or name" --installed_sorts_by_calls_length_overlap_or_name
check "--installed takes --dir, skips missing folders, and gives JSON" --installed_takes_--dir_skips_missing_folders_and_gives_JSON
check "the pages describe --installed" the_pages_describe_--installed

total=$((PASS + FAIL))
printf '%d passed, %d failed\n' "$PASS" "$FAIL"
printf 'checks: %d\n' "$total"
[ "$FAIL" -eq 0 ] || exit 1

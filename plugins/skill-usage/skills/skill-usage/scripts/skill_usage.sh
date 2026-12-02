#!/usr/bin/env bash
# Summarize agent-notices skill and MCP call logs without changing them.
set -u

usage() {
  cat <<'EOF'
Usage: skill_usage.sh [--mcp] [--period 24h|7d|30d] [--skill NAME] [--json]
       skill_usage.sh --installed [--sort calls|length|overlap|name] [--dir FOLDER]... [--json]
       skill_usage.sh --help
EOF
}

die_usage() {
  printf 'ERROR: %s\n' "$1" >&2
  usage >&2
  exit 64
}

read_description() {
  local skill_md="$1"
  jq -Rnc --rawfile content "$skill_md" '
    ($content | gsub("\r\n"; "\n") | split("\n")) as $lines
    | ([range(1; $lines | length) | select($lines[.] == "---")] | .[0]) as $end
    | if $end == null then ""
      else
        ($lines[1:$end]) as $frontmatter
        | ([range(0; $frontmatter | length) | select($frontmatter[.] | test("^description:[[:space:]]*"))] | .[0]) as $at
        | if $at == null then ""
          else
            ($frontmatter[$at] | capture("^description:[[:space:]]*(?<value>.*)$").value) as $value
            | if ($value | test("^[>|][-+0-9]*$")) then
                ([range($at + 1; $frontmatter | length)
                  | select($frontmatter[.] != "" and ($frontmatter[.] | test("^[[:space:]]+") | not))]
                  | .[0] // ($frontmatter | length)) as $block_end
                | ([$frontmatter[$at + 1:$block_end][]
                    | sub("^[[:space:]]+"; "")]) as $block
                | if ($value | startswith(">")) then ($block | join(" ")) + "\n"
                  else ($block | join("\n")) + "\n"
                  end
              else $value
              end
          end
      end'
}

add_skill_folder() {
  local folder="$1" prefix="${2:-}" skill_md skill_dir skill_name description record
  [ -d "$folder" ] || return 0
  for skill_md in "$folder"/*/SKILL.md; do
    [ -f "$skill_md" ] || continue
    skill_dir="${skill_md%/SKILL.md}"
    skill_name="${skill_dir##*/}"
    description="$(read_description "$skill_md")" || continue
    record="$(jq -cn \
      --arg name "${prefix}${skill_name}" \
      --arg source "$folder" \
      --argjson description "$description" \
      '{name:$name, source:$source, description:$description, description_length:($description | length)}')"
    installed_records+=("$record")
  done
}

version_is_newer() {
  local candidate="$1" current="$2" index left right
  local -a candidate_parts current_parts
  [ -n "$current" ] || return 0
  IFS='.-_+' read -r -a candidate_parts <<<"$candidate"
  IFS='.-_+' read -r -a current_parts <<<"$current"
  for ((index = 0; index < ${#candidate_parts[@]} || index < ${#current_parts[@]}; index++)); do
    left="${candidate_parts[index]:-0}"
    right="${current_parts[index]:-0}"
    [ "$left" = "$right" ] && continue
    if [[ "$left" =~ ^[0-9]+$ && "$right" =~ ^[0-9]+$ ]]; then
      ((10#$left > 10#$right)) && return 0
      return 1
    fi
    [[ "$left" > "$right" ]]
    return
  done
  return 1
}

add_plugin_skills() {
  local cache="$HOME/.claude/plugins/cache"
  local marketplace_dir plugin_dir version_dir newest newest_name plugin_name
  [ -d "$cache" ] || return 0
  for marketplace_dir in "$cache"/*; do
    [ -d "$marketplace_dir" ] || continue
    for plugin_dir in "$marketplace_dir"/*; do
      [ -d "$plugin_dir" ] || continue
      newest=""
      newest_name=""
      for version_dir in "$plugin_dir"/*; do
        [ -d "$version_dir/skills" ] || continue
        if version_is_newer "${version_dir##*/}" "$newest_name"; then
          newest="$version_dir"
          newest_name="${version_dir##*/}"
        fi
      done
      [ -n "$newest" ] || continue
      plugin_name="${plugin_dir##*/}"
      add_skill_folder "$newest/skills" "$plugin_name:"
    done
  done
}

print_installed() {
  local installed_json="$1" name source description_length calls closest overlap
  printf '%-32s  %-48s  %10s  %9s  %-32s  %7s\n' \
    "NAME" "SOURCE" "DESC_CHARS" "CALLS_30D" "CLOSEST" "OVERLAP"
  while IFS=$'\t' read -r name source description_length calls closest overlap; do
    printf '%-32s  %-48s  %10d  %9d  %-32s  %6d%%\n' \
      "$name" "$source" "$description_length" "$calls" "$closest" "$overlap"
  done < <(jq -r '.[] | [.name, .source, .description_length, .calls, .closest, .overlap] | @tsv' <<<"$installed_json")
}

mode="skill"
period=""
skill_name=""
json_mode=0
sort_mode="calls"
installed_dirs=()

while [ "$#" -gt 0 ]; do
  case "$1" in
    --mcp)
      mode="mcp"
      shift
      ;;
    --installed)
      mode="installed"
      shift
      ;;
    --sort)
      [ "$#" -ge 2 ] || die_usage "--sort needs calls, length, overlap, or name"
      sort_mode="$2"
      case "$sort_mode" in
        calls|length|overlap|name) ;;
        *) die_usage "unknown sort: $sort_mode" ;;
      esac
      shift 2
      ;;
    --dir)
      [ "$#" -ge 2 ] || die_usage "--dir needs a folder"
      [ -n "$2" ] || die_usage "--dir needs a folder"
      installed_dirs+=("$2")
      shift 2
      ;;
    --period)
      [ "$#" -ge 2 ] || die_usage "--period needs 24h, 7d, or 30d"
      period="$2"
      case "$period" in
        24h|7d|30d) ;;
        *) die_usage "unknown period: $period" ;;
      esac
      shift 2
      ;;
    --skill)
      [ "$#" -ge 2 ] || die_usage "--skill needs a name"
      [ -n "$2" ] || die_usage "--skill needs a name"
      case "$2" in
        -*) die_usage "--skill needs a name" ;;
      esac
      skill_name="$2"
      shift 2
      ;;
    --json)
      json_mode=1
      shift
      ;;
    --help|-h)
      usage
      exit 0
      ;;
    *)
      die_usage "unknown argument: $1"
      ;;
  esac
done

[ -z "$skill_name" ] || [ "$mode" = "skill" ] || die_usage "--skill cannot be used with --mcp"
[ "$mode" = "installed" ] || { [ "$sort_mode" = "calls" ] && [ "${#installed_dirs[@]}" -eq 0 ]; } || die_usage "--sort and --dir need --installed"
[ "$mode" != "installed" ] || { [ -z "$period" ] && [ -z "$skill_name" ]; } || die_usage "--installed cannot be used with --period or --skill"

if [ -n "${SKILL_USAGE_LOG_DIR:-}" ]; then
  log_dir="$SKILL_USAGE_LOG_DIR"
elif [ -n "${XDG_DATA_HOME:-}" ]; then
  log_dir="$XDG_DATA_HOME/agent-notices"
else
  log_dir="$HOME/.local/share/agent-notices"
fi

if [ "$mode" = "mcp" ]; then
  log_name="mcp-calls.jsonl"
  log_setting="AGENT_NOTICES_MCP_LOG=on"
else
  log_name="skill-calls.jsonl"
  log_setting="AGENT_NOTICES_SKILL_LOG=on"
fi

log_path="$log_dir/$log_name"
files=()
[ ! -f "$log_path.1" ] || files+=("$log_path.1")
[ ! -f "$log_path" ] || files+=("$log_path")

if [ "${#files[@]}" -eq 0 ] && [ "$mode" != "installed" ]; then
  if [ "$json_mode" -eq 1 ]; then
    printf '%s\n' '{"24h":[],"7d":[],"30d":[],"warn":"log-missing"}'
  else
    printf 'Log not found: %s\n' "$log_path"
    printf 'Install the agent-notices plugin and set %s in the environment that starts the agent.\n' "$log_setting"
  fi
  exit 0
fi

now="${SKILL_USAGE_NOW:-$(date +%s)}"

if [ "$mode" = "installed" ]; then
  call_counts='{}'
  if [ "${#files[@]}" -gt 0 ]; then
    call_counts="$(jq -Rnc --argjson now "$now" '
      [inputs
        | fromjson?
        | select(type == "object" and .v == 1 and (.start | type) == "string" and (.skill | type) == "string")
        | (.start | sub("\\.[0-9]+Z$"; "Z") | fromdateiso8601?) as $epoch
        | select($epoch != null and $epoch <= $now and $epoch >= ($now - 2592000))
        | .skill
      ]
      | group_by(.)
      | map({key: .[0], value: length})
      | from_entries' "${files[@]}")"
  fi

  installed_records=()
  add_skill_folder "$HOME/.claude/skills"
  add_plugin_skills
  add_skill_folder "$HOME/.codex/skills"
  add_skill_folder "$HOME/.agents/skills"
  add_skill_folder "$PWD/.claude/skills"
  for installed_dir in "${installed_dirs[@]}"; do
    add_skill_folder "$installed_dir"
  done

  if [ "${#installed_records[@]}" -eq 0 ]; then
    installed='[]'
  else
    installed="$(printf '%s\n' "${installed_records[@]}" | jq -sc \
      --argjson calls "$call_counts" --arg sort "$sort_mode" '
      def stop_words:
        ["and","are","but","for","from","has","have","into","its","not","of","on","or","that","the","their","them","then","they","this","to","was","were","will","with","you","your"];
      # Han (with extension A), hiragana, katakana, and Hangul syllables, by code point.
      def cjk($c):
        ($c >= 13312 and $c <= 19903) or ($c >= 19968 and $c <= 40959) or ($c >= 12353 and $c <= 12543)
        or ($c >= 44032 and $c <= 55203);
      def tokens($text):
        ([ $text | scan("[A-Za-z0-9]{3,}") | ascii_downcase | select(. as $word | stop_words | index($word) | not) ]
         + [ ($text | explode) as $characters
             | range(0; (($characters | length) - 1)) as $at
             | select(cjk($characters[$at]) and cjk($characters[$at + 1]))
             | [$characters[$at], $characters[$at + 1]] | implode ])
        | unique;
      def overlap($left; $right):
        ([ $left[] as $word | select($right | index($word)) | $word ] | length) as $shared
        | (($left + $right) | unique | length) as $all
        | if $all == 0 then 0 else (($shared * 100 / $all) | round) end;
      map(. + {tokens: tokens(.description), calls: ($calls[.name] // 0)}) as $skills
      | [range(0; $skills | length) as $left
          | ([range(0; $skills | length) as $right
              | select($right != $left)
              | {name: $skills[$right].name, overlap: overlap($skills[$left].tokens; $skills[$right].tokens)}]
             | sort_by(-.overlap, .name)
             | .[0] // {name:"", overlap:0}) as $closest
          | $skills[$left]
          | {name, source, description_length, calls, closest:$closest.name, overlap:$closest.overlap}]
      | if $sort == "length" then sort_by(-.description_length, .name)
        elif $sort == "overlap" then sort_by(-.overlap, .name)
        elif $sort == "name" then sort_by(.name)
        else sort_by(.calls, -.description_length, .name)
        end')"
  fi

  if [ "$json_mode" -eq 1 ]; then
    printf '%s\n' "$installed"
  else
    print_installed "$installed"
  fi
  exit 0
fi

if [ "$mode" = "mcp" ]; then
  rows="$(jq -Rnc '
    [inputs
      | fromjson?
      | select(type == "object" and .v == 1 and (.start | type) == "string" and (.server | type) == "string" and (.tool | type) == "string")
      | (.start | sub("\\.[0-9]+Z$"; "Z")) as $start
      | ($start | fromdateiso8601?) as $epoch
      | select($epoch != null)
      | {
          name: (.server + "/" + .tool),
          start: $start,
          epoch: $epoch,
          end: (if (.end | type) == "string" then (.end | sub("\\.[0-9]+Z$"; "Z")) else .end end),
          duration_ms: .duration_ms,
          ok: .ok
        }
    ]' "${files[@]}")"
else
  rows="$(jq -Rnc '
    [inputs
      | fromjson?
      | select(type == "object" and .v == 1 and (.start | type) == "string" and (.skill | type) == "string")
      | (.start | sub("\\.[0-9]+Z$"; "Z")) as $start
      | ($start | fromdateiso8601?) as $epoch
      | select($epoch != null)
      | {
          name: .skill,
          start: $start,
          epoch: $epoch,
          end: (if (.end | type) == "string" then (.end | sub("\\.[0-9]+Z$"; "Z")) else .end end),
          duration_ms: .duration_ms,
          ok: .ok
        }
    ]' "${files[@]}")"
fi

if [ "$(jq 'length' <<<"$rows")" -eq 0 ]; then
  if [ "$json_mode" -eq 1 ]; then
    printf '%s\n' '{"24h":[],"7d":[],"30d":[]}'
  else
    printf 'no calls logged yet\n'
  fi
  exit 0
fi

summary="$(jq -cn --argjson rows "$rows" --argjson now "$now" '
  def summarize($seconds):
    [$rows[] | select(.epoch <= $now and .epoch >= ($now - $seconds))]
    | group_by(.name)
    | map(
        . as $calls
        | [$calls[] | .duration_ms | select(type == "number" and . >= 0)] as $durations
        | {
            name: $calls[0].name,
            count: ($calls | length),
            mean_sec: (if ($durations | length) == 0 then 0 else (($durations | add) / ($durations | length) / 1000 | floor) end),
            success_rate: (([$calls[] | select(.ok == true)] | length) / ($calls | length)),
            last_call: ($calls | map(.start) | max)
          }
      )
    | sort_by(-.count, .name);
  {
    "24h": summarize(86400),
    "7d": summarize(604800),
    "30d": summarize(2592000)
  }
')"

detail=""
if [ -n "$skill_name" ]; then
  detail="$(jq -cn --argjson summary "$summary" --argjson rows "$rows" --arg skill "$skill_name" '
    $summary + {
      skill: $skill,
      recent: ([$rows[] | select(.name == $skill)] | sort_by(.epoch) | .[-30:] | map({start, end, duration_ms, ok}))
    }
  ')"
fi

if [ "$json_mode" -eq 1 ]; then
  if [ -n "$skill_name" ]; then
    jq -c '{skill, "24h", "7d", "30d", recent}' <<<"$detail"
  elif [ -n "$period" ]; then
    jq -c --arg period "$period" '.[$period]' <<<"$summary"
  else
    jq -c . <<<"$summary"
  fi
  exit 0
fi

print_table() {
  local key="$1"
  local count
  printf '=== last %s ===\n' "$key"
  printf '%-32s  %5s  %8s  %7s  %-19s\n' "NAME" "COUNT" "MEAN_SEC" "SUCCESS" "LAST_CALL"
  count="$(jq --arg key "$key" '.[$key] | length' <<<"$summary")"
  if [ "$count" -eq 0 ]; then
    printf '(no calls)\n'
  else
    while IFS=$'\t' read -r name calls mean success last; do
      printf '%-32s  %5d  %8d  %6s%%  %-19s\n' "$name" "$calls" "$mean" "$success" "$last"
    done < <(jq -r --arg key "$key" '.[$key][] | [.name, .count, .mean_sec, (.success_rate * 100 | round), (.last_call | sub("T"; " ") | sub("Z$"; ""))] | @tsv' <<<"$summary")
  fi
}

if [ -n "$skill_name" ]; then
  printf '=== skill: %s ===\n' "$skill_name"
  for key in 24h 7d 30d; do
    row="$(jq -c --arg key "$key" --arg name "$skill_name" '.[$key][] | select(.name == $name)' <<<"$summary")"
    if [ -z "$row" ]; then
      printf '[%s] no calls\n' "$key"
    else
      jq -r --arg key "$key" '"[\($key)] count=\(.count) mean_sec=\(.mean_sec) success=\(.success_rate * 100 | round)% last_call=\(.last_call | sub("T"; " ") | sub("Z$"; ""))"' <<<"$row"
    fi
  done
  printf '=== last 30 calls ===\n'
  jq -c '.recent[]' <<<"$detail"
elif [ -n "$period" ]; then
  print_table "$period"
else
  print_table 24h
  print_table 7d
  print_table 30d
fi

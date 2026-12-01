#!/usr/bin/env bash
# Summarize agent-notices skill and MCP call logs without changing them.
set -u

usage() {
  cat <<'EOF'
Usage: skill_usage.sh [--mcp] [--period 24h|7d|30d] [--skill NAME] [--json]
       skill_usage.sh --help
EOF
}

die_usage() {
  printf 'ERROR: %s\n' "$1" >&2
  usage >&2
  exit 64
}

mode="skill"
period=""
skill_name=""
json_mode=0

while [ "$#" -gt 0 ]; do
  case "$1" in
    --mcp)
      mode="mcp"
      shift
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

if [ "${#files[@]}" -eq 0 ]; then
  if [ "$json_mode" -eq 1 ]; then
    printf '%s\n' '{"24h":[],"7d":[],"30d":[],"warn":"log-missing"}'
  else
    printf 'Log not found: %s\n' "$log_path"
    printf 'Install the agent-notices plugin and set %s in the environment that starts the agent.\n' "$log_setting"
  fi
  exit 0
fi

now="${SKILL_USAGE_NOW:-$(date +%s)}"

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

#!/usr/bin/env bash
# agent-notices: Notes old CSS custom-property values that remain after a commit changes them.
# Reads one hook event on stdin and prints a notice for the agent, or nothing; it never stops a call.
# AGENT_NOTICES_CSS_VARS=off turns it off.

case "${AGENT_NOTICES_CSS_VARS:-}" in [Oo][Ff][Ff]) exit 0 ;; esac
command -v git > /dev/null 2>&1 || exit 0
command -v jq > /dev/null 2>&1 || exit 0
export LC_ALL=C

event="$(</dev/stdin)"
jq -e 'type == "object"' > /dev/null 2>&1 <<< "$event" || exit 0
if jq -e '
  ((.error? // null) as $error | $error != null and $error != "") or
  ((.tool_response? // {}) as $response |
    $response.is_error? == true or
    $response.interrupted? == true or
    (($response.exit_code? // null) as $code |
      $code != null and ($code | tostring) != "0"))
' > /dev/null 2>&1 <<< "$event"; then
  exit 0
fi

command_text="$(jq -r '(.tool_input.command? // "") | tostring' <<< "$event" 2>/dev/null)" || exit 0
event_cwd="$(jq -r '.cwd? // empty' <<< "$event" 2>/dev/null)" || exit 0
[ -n "$event_cwd" ] || event_cwd="$PWD"

unquote_path() {
  UNQUOTED="$1"
  case "$UNQUOTED" in
    \"*\") UNQUOTED="${UNQUOTED:1:${#UNQUOTED}-2}" ;;
    \'*\') UNQUOTED="${UNQUOTED:1:${#UNQUOTED}-2}" ;;
  esac
  case "$UNQUOTED" in
    '~') UNQUOTED="${HOME:-}" ;;
    '~/'*) UNQUOTED="${HOME:-}/${UNQUOTED#\~/}" ;;
  esac
}

absolute_from() {
  local base="$1" path="$2"
  unquote_path "$path"
  case "$UNQUOTED" in
    /*) ABSOLUTE="$UNQUOTED" ;;
    *) ABSOLUTE="$base/$UNQUOTED" ;;
  esac
}

# Follow the same command shapes as the other commit hook: git -C <path>, a leading
# cd <path>, or the event's working directory.
split="$command_text"
split="${split//$'\n'/;}"
split="${split//&&/;}"
split="${split//||/;}"
split="${split//|/;}"
IFS=';' read -r -a segments <<< "$split"
folder="$event_cwd"
commit_folder=""
for segment in "${segments[@]}"; do
  read -r -a words <<< "$segment"
  [ "${#words[@]}" -gt 0 ] || continue
  if [ "${words[0]}" = "cd" ] && [ "${#words[@]}" -gt 1 ]; then
    absolute_from "$folder" "${words[1]}"
    folder="$ABSOLUTE"
    continue
  fi
  [ "${words[0]##*/}" = "git" ] || continue
  target="$folder"
  index=1
  while [ "$index" -lt "${#words[@]}" ] && [[ "${words[$index]}" == -* ]]; do
    option="${words[$index]}"
    index=$((index + 1))
    if [ "$option" = "-C" ] && [ "$index" -lt "${#words[@]}" ]; then
      absolute_from "$folder" "${words[$index]}"
      target="$ABSOLUTE"
      index=$((index + 1))
    elif [ "$option" = "-c" ] || [ "$option" = "--git-dir" ] || [ "$option" = "--work-tree" ]; then
      index=$((index + 1))
    fi
  done
  if [ "$index" -lt "${#words[@]}" ] && [ "${words[$index]}" = "commit" ]; then
    commit_folder="$target"
  fi
done
[ -n "$commit_folder" ] || exit 0

top="$(git -C "$commit_folder" rev-parse --show-toplevel 2>/dev/null)" || exit 0
git -C "$top" rev-parse --verify --quiet 'HEAD^' > /dev/null 2>&1 || exit 0

pathspecs=(
  '*.css' '*.scss' '*.sass' '*.less' '*.styl' '*.html' '*.htm' '*.vue' '*.svelte'
  '*.astro' '*.js' '*.jsx' '*.ts' '*.tsx' '*.mjs' '*.cjs'
)
diff_text="$(git -C "$top" diff --unified=0 --no-color 'HEAD^' HEAD -- "${pathspecs[@]}" 2>/dev/null)" || exit 0

trim() {
  TRIMMED="$1"
  while [ -n "$TRIMMED" ] && [[ "${TRIMMED:0:1}" =~ [[:space:]] ]]; do
    TRIMMED="${TRIMMED:1}"
  done
  while [ -n "$TRIMMED" ] && [[ "${TRIMMED: -1}" =~ [[:space:]] ]]; do
    TRIMMED="${TRIMMED:0:${#TRIMMED}-1}"
  done
}

property_line() {
  local body="$1"
  PROP=""
  VALUE=""
  if [[ "$body" =~ (--[A-Za-z0-9_-]+)[[:space:]]*:[[:space:]]*(.*) ]]; then
    PROP="${BASH_REMATCH[1]}"
    VALUE="${BASH_REMATCH[2]}"
    VALUE="${VALUE%%;*}"
    VALUE="${VALUE%%\}*}"
    VALUE="${VALUE%%!important*}"
    trim "$VALUE"
    VALUE="$TRIMMED"
  fi
}

separator=$'\034'
old_keys=()
old_values=()
new_keys=()
new_values=()

set_old() {
  local key="$1" value="$2" i
  for ((i = 0; i < ${#old_keys[@]}; i++)); do
    if [ "${old_keys[$i]}" = "$key" ]; then
      old_values[$i]="$value"
      return
    fi
  done
  old_keys[${#old_keys[@]}]="$key"
  old_values[${#old_values[@]}]="$value"
}

set_new() {
  local key="$1" value="$2" i
  for ((i = 0; i < ${#new_keys[@]}; i++)); do
    if [ "${new_keys[$i]}" = "$key" ]; then
      new_values[$i]="$value"
      return
    fi
  done
  new_keys[${#new_keys[@]}]="$key"
  new_values[${#new_values[@]}]="$value"
}

current_file=""
while IFS= read -r line; do
  case "$line" in
    '+++ '*)
      current_file="${line#+++ }"
      [ "$current_file" = "/dev/null" ] && current_file=""
      current_file="${current_file#b/}"
      ;;
    '--- '*) ;;
    -*)
      [ -n "$current_file" ] || continue
      property_line "${line#-}"
      [ -n "$PROP" ] && set_old "$current_file$separator$PROP" "$VALUE"
      ;;
    +*)
      [ -n "$current_file" ] || continue
      property_line "${line#+}"
      [ -n "$PROP" ] && set_new "$current_file$separator$PROP" "$VALUE"
      ;;
  esac
done <<< "$diff_text"

change_props=()
change_olds=()
change_news=()
for ((old_index = 0; old_index < ${#old_keys[@]}; old_index++)); do
  key="${old_keys[$old_index]}"
  for ((new_index = 0; new_index < ${#new_keys[@]}; new_index++)); do
    [ "$key" = "${new_keys[$new_index]}" ] || continue
    old_value="${old_values[$old_index]}"
    new_value="${new_values[$new_index]}"
    [ "$old_value" != "$new_value" ] || continue
    prop="${key#*$separator}"
    duplicate=0
    for ((change_index = 0; change_index < ${#change_props[@]}; change_index++)); do
      if [ "${change_props[$change_index]}" = "$prop" ] &&
         [ "${change_olds[$change_index]}" = "$old_value" ] &&
         [ "${change_news[$change_index]}" = "$new_value" ]; then
        duplicate=1
        break
      fi
    done
    if [ "$duplicate" -eq 0 ]; then
      change_props[${#change_props[@]}]="$prop"
      change_olds[${#change_olds[@]}]="$old_value"
      change_news[${#change_news[@]}]="$new_value"
    fi
  done
done
[ "${#change_props[@]}" -gt 0 ] || exit 0

ere_escape() {
  local text="$1" char i
  ESCAPED=""
  for ((i = 0; i < ${#text}; i++)); do
    char="${text:$i:1}"
    case "$char" in
      '.'|'['|']'|'\\'|'^'|'$'|'*'|'+'|'?'|'{'|'}'|'('|')'|'|') ESCAPED="$ESCAPED\\$char" ;;
      *) ESCAPED="$ESCAPED$char" ;;
    esac
  done
}

add_grep_output() {
  local output="$1" entry path rest number content seen_key i
  while IFS= read -r entry; do
    [ -n "$entry" ] || continue
    path="${entry%%:*}"
    rest="${entry#*:}"
    number="${rest%%:*}"
    content="${rest#*:}"
    [[ "$number" =~ ^[0-9]+$ ]] || continue
    trim "$content"
    seen_key="$path$separator$number"
    for ((i = 0; i < ${#place_keys[@]}; i++)); do
      [ "${place_keys[$i]}" = "$seen_key" ] && continue 2
    done
    place_keys[${#place_keys[@]}]="$seen_key"
    places[${#places[@]}]="$path$separator$number$separator$TRIMMED"
  done <<< "$output"
}

place_greater() {
  local left="$1" right="$2" left_path left_rest left_number right_path right_rest right_number
  left_path="${left%%$separator*}"
  left_rest="${left#*$separator}"
  left_number="${left_rest%%$separator*}"
  right_path="${right%%$separator*}"
  right_rest="${right#*$separator}"
  right_number="${right_rest%%$separator*}"
  [[ "$left_path" > "$right_path" ]] ||
    { [ "$left_path" = "$right_path" ] && [ "$left_number" -gt "$right_number" ]; }
}

notice=""
for ((change_index = 0; change_index < ${#change_props[@]}; change_index++)); do
  prop="${change_props[$change_index]}"
  old_value="${change_olds[$change_index]}"
  new_value="${change_news[$change_index]}"
  ere_escape "$prop"
  prop_pattern="$ESCAPED"
  ere_escape "$old_value"
  old_pattern="$ESCAPED"
  definition_pattern="$prop_pattern[[:space:]]*:[[:space:]]*$old_pattern[[:space:]]*(;|\}|!|$)"

  places=()
  place_keys=()
  grep_output="$(git -C "$top" grep -n -I -E -e "$definition_pattern" -- "${pathspecs[@]}" 2>/dev/null)"
  add_grep_output "$grep_output"
  if [[ "$old_value" =~ ^#([[:xdigit:]]{3}|[[:xdigit:]]{4}|[[:xdigit:]]{6}|[[:xdigit:]]{8})$ ]]; then
    literal_pattern="$old_pattern([^[:xdigit:]]|$)"
    grep_output="$(git -C "$top" grep -n -I -i -E -e "$literal_pattern" -- "${pathspecs[@]}" 2>/dev/null)"
    add_grep_output "$grep_output"
  fi
  [ "${#places[@]}" -gt 0 ] || continue

  for ((i = 1; i < ${#places[@]}; i++)); do
    item="${places[$i]}"
    j=$((i - 1))
    while [ "$j" -ge 0 ] && place_greater "${places[$j]}" "$item"; do
      places[$((j + 1))]="${places[$j]}"
      j=$((j - 1))
    done
    places[$((j + 1))]="$item"
  done

  [ -z "$notice" ] || notice="$notice
"
  notice="${notice}Custom property \`$prop\` changed from \`$old_value\` to \`$new_value\`, but the old value remains at:"
  for place in "${places[@]}"; do
    path="${place%%$separator*}"
    rest="${place#*$separator}"
    number="${rest%%$separator*}"
    content="${rest#*$separator}"
    notice="$notice
$path:$number: $content"
  done
done
[ -n "$notice" ] || exit 0

notice="$notice
The commit was not stopped; update these places, or leave them when the old value is meant there."
jq -nc --arg text "agent-notices (css-vars): $notice" \
  '{hookSpecificOutput: {hookEventName: "PostToolUse", additionalContext: $text}}' 2>/dev/null || true
exit 0

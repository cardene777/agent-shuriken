#!/bin/bash
# Checks the musubi declarations (musubi.json) of every skill: the follows inside the repository, and
# the follows of dragon against the dragon release DRAGON_REF names. scripts/check.sh runs this script.
# Usage: bash scripts/check-musubi.sh
# Prints one line per check. Exits 0 when no check fails and 1 when any check fails.
# A check whose tool is missing, or the dragon check when dragon cannot be fetched, is reported as
# "skip" with the reason and does not fail the run.
set -u
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root" || exit 1

# The musubi command, pinned so that a new release changes the result only through a pull request.
MUSUBI_CLI="musubi-cli@0.3.0"
# The dragon skill is fetched at the release tag DRAGON_REF, the newest dragon version a skill here
# runs, so a change on dragon's default branch or a new dragon release changes the result only through
# a pull request here, the same way MUSUBI_CLI is pinned. When a skill moves to a newer dragon, move
# DRAGON_REF with it and rewrite the fingerprints of the follows of dragon with musubi check --update.
DRAGON_URL="https://github.com/cardene777/dragon.git"
DRAGON_REF="v0.93.1"
DRAGON_SKILLS="plugins/dragon/skills"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

pass=0 fail=0 skip=0

# run <name> <function>: the check fails when the function exits non-zero, and is skipped on 77.
# Whatever the function prints is shown under a failing or skipped check as the reason.
run() {
  local name="$1" out status
  out="$("$2" 2>&1)"
  status=$?
  if [ "$status" -eq 0 ]; then
    printf 'ok    %s\n' "$name"
    pass=$((pass + 1))
  elif [ "$status" -eq 77 ]; then
    printf 'skip  %s (%s)\n' "$name" "$(printf '%s' "$out" | tail -1)"
    skip=$((skip + 1))
  else
    printf 'FAIL  %s\n' "$name"
    printf '%s\n' "$out" | grep -v '^warning:' | head -20 | sed 's/^/        /'
    fail=$((fail + 1))
  fi
}

# The skills folder of every plugin.
skills_folders() {
  local d
  for d in plugins/*/skills; do
    [ -d "$d" ] && printf '%s\n' "$d"
  done
}

need_npx() {
  command -v npx > /dev/null 2>&1 || { echo "npx is not installed"; return 77; }
}

# musubi_check <folder>...: musubi check on the skills folders, ending as musubi ends.
musubi_check() {
  npx -y "$MUSUBI_CLI" check "$@"
}

# fetch_dragon <url> <dir> <ref>: a shallow clone at ref of only the skills folder of dragon, about 2 seconds.
fetch_dragon() {
  git clone --quiet --depth 1 --filter=blob:none --sparse --branch "$3" "$1" "$2" > /dev/null 2>&1 \
    && git -C "$2" sparse-checkout set "$DRAGON_SKILLS" > /dev/null 2>&1 \
    && [ -d "$2/$DRAGON_SKILLS/dragon" ]
}

# dragon_check <url> <ref>: the repository's skills checked together with the dragon skill fetched
# from the release tag at <url>, so the follows of dragon are compared with it instead of being skipped.
dragon_check() {
  local dir="$work/dragon-$RANDOM" folders=() f status
  git ls-remote --exit-code --tags "$1" "refs/tags/$2" > /dev/null 2>&1
  status=$?
  if [ "$status" -eq 2 ]; then
    echo "dragon has no tag $2 at $1, so the follows of dragon cannot be checked against it"
    return 1
  elif [ "$status" -ne 0 ]; then
    echo "could not fetch the dragon skill from $1, so the follows of dragon were not checked"
    return 77
  fi
  fetch_dragon "$1" "$dir" "$2" \
    || { echo "could not fetch the dragon skill from $1, so the follows of dragon were not checked"; return 77; }
  need_npx || return $?
  while IFS= read -r f; do folders+=("$f"); done < <(skills_folders)
  musubi_check "${folders[@]}" "$dir/$DRAGON_SKILLS"
}

check_inside() {
  need_npx || return $?
  local folders=() f
  while IFS= read -r f; do folders+=("$f"); done < <(skills_folders)
  musubi_check "${folders[@]}"
}

# The dragon check names a release before comparing the follows with the dragon skill.
check_dragon() {
  [ -n "${DRAGON_REF:-}" ] \
    || { echo "DRAGON_REF is not set, so no dragon release is named"; return 1; }
  dragon_check "$DRAGON_URL" "$DRAGON_REF"
}

# Fetching a tagged dragon release reads the skill content at that tag, not the default branch.
check_fetches_dragon_ref() {
  local repo="$work/dragon-at-tag" dir="$work/dragon-at-tag-clone" read_at_tag read_after_tag
  mkdir -p "$repo/$DRAGON_SKILLS/dragon" || return 1
  git init --quiet "$repo" || return 1
  printf 'at the tag\n' > "$repo/$DRAGON_SKILLS/dragon/SKILL.md"
  git -C "$repo" add "$DRAGON_SKILLS/dragon/SKILL.md" || return 1
  git -C "$repo" -c user.name=t -c user.email=test@example.com commit --quiet -m "🎨 chore(test): add tagged dragon skill" || return 1
  git -C "$repo" tag v1.0.0 || return 1
  printf 'after the tag\n' > "$repo/$DRAGON_SKILLS/dragon/SKILL.md"
  git -C "$repo" add "$DRAGON_SKILLS/dragon/SKILL.md" || return 1
  git -C "$repo" -c user.name=t -c user.email=test@example.com commit --quiet -m "🎨 chore(test): change dragon skill after tag" || return 1
  read_at_tag="$(git -C "$repo" show v1.0.0:"$DRAGON_SKILLS/dragon/SKILL.md")" || return 1
  read_after_tag="$(git -C "$repo" show HEAD:"$DRAGON_SKILLS/dragon/SKILL.md")" || return 1
  [ "$read_at_tag" = "at the tag" ] && [ "$read_after_tag" = "after the tag" ] \
    || { echo "the fixture does not hold v1.0.0 with at the tag and its default branch with after the tag"; return 1; }
  fetch_dragon "file://$repo" "$dir" v1.0.0 || { echo "fetch_dragon could not fetch v1.0.0"; return 1; }
  read_at_tag="$(<"$dir/$DRAGON_SKILLS/dragon/SKILL.md")"
  [ "$read_at_tag" = "at the tag" ] \
    || { echo "fetch_dragon read: $read_at_tag"; return 1; }
}

# DRAGON_REF names the newest dragon version invoked by a skill.
check_dragon_ref_is_newest() {
  local versions="$work/dragon-versions" match newest actual
  : > "$versions"
  while IFS= read -r match; do
    printf '%s\n' "${match##*@}" >> "$versions"
  done < <(grep -rhoE '@cardenelabs/dragon@[0-9]+\.[0-9]+\.[0-9]+' plugins/*/skills/)
  newest="$(LC_ALL=C sort -t. -k1,1n -k2,2n -k3,3n "$versions" | tail -1)"
  [ -n "$newest" ] || { echo "no skill runs @cardenelabs/dragon@X.Y.Z"; return 1; }
  actual="${DRAGON_REF:-not set}"
  [ "$actual" = "v$newest" ] \
    || { echo "DRAGON_REF is $actual, but the newest dragon version a skill runs is $newest"; return 1; }
}

# A copy of a provider whose content changed after the consumer's last check is refused, and the
# refusal names the consumer and the content.
check_refuses_stale() {
  need_npx || return $?
  local d="$work/stale" out status
  mkdir -p "$d/provider" "$d/consumer"
  cp -R plugins/japanese-writing/skills/japanese-writing "$d/provider/" || return 1
  cp -R plugins/convey/skills/convey "$d/consumer/" || return 1
  printf '\nA changed line.\n' >> "$d/provider/japanese-writing/references/connecting.md"
  out="$(musubi_check "$d/provider" "$d/consumer" 2>&1)"
  status=$?
  [ "$status" -eq 1 ] || { echo "musubi check exited $status after connecting.md of japanese-writing changed, not 1"; return 1; }
  printf '%s\n' "$out" | grep -q 'convey: the fingerprint of japanese-writing/connecting does not match' \
    || { echo "convey was not refused after connecting.md of japanese-writing changed:"; printf '%s\n' "$out" | tail -3; return 1; }
}

# A tag missing from a reachable dragon repository fails the dragon check and names the tag.
check_dragon_missing_tag() {
  local repo="$work/dragon-without-tags" out status
  mkdir -p "$repo/$DRAGON_SKILLS/dragon" || return 1
  git init --quiet "$repo" || return 1
  printf 'untagged dragon skill\n' > "$repo/$DRAGON_SKILLS/dragon/SKILL.md"
  git -C "$repo" add "$DRAGON_SKILLS/dragon/SKILL.md" || return 1
  git -C "$repo" -c user.name=t -c user.email=test@example.com commit --quiet -m "🎨 chore(test): add untagged dragon skill" || return 1
  out="$(dragon_check "file://$repo" v9.9.9 2>&1)"
  status=$?
  [ "$status" -eq 1 ] && printf '%s\n' "$out" | grep -qF v9.9.9 \
    || { echo "the dragon check exited $status for v9.9.9:"; printf '%s\n' "$out"; return 1; }
}

# The release documentation says that follows use the dragon release named by DRAGON_REF.
check_dragon_release_docs() {
  local failed=0 file
  for file in AGENTS.md docs/releasing.md docs/releasing.ja.md; do
    grep -qF DRAGON_REF "$file" || { echo "$file does not contain DRAGON_REF"; failed=1; }
  done
  for file in AGENTS.md docs/releasing.md CHANGELOG.md; do
    grep -qF "dragon's default branch" "$file" && { echo "$file contains dragon's default branch"; failed=1; }
  done
  # The Japanese words for "the default branch of dragon", built from code points to keep this file in English.
  python3 -c '
import sys
words = "dragon" + "".join(map(chr, (0x306E, 0x65E2, 0x5B9A, 0x306E, 0x30D6, 0x30E9, 0x30F3, 0x30C1)))
sys.exit(1 if words in open(sys.argv[1], encoding="utf-8").read() else 0)' docs/releasing.ja.md \
    || { echo 'docs/releasing.ja.md names the default branch of dragon'; failed=1; }
  return "$failed"
}

# When dragon cannot be fetched, the dragon check is skipped and names where it tried to fetch from.
check_dragon_skip() {
  local url="file://$work/no-such-repository" out status
  out="$(dragon_check "$url" v9.9.9 2>&1)"
  status=$?
  [ "$status" -eq 77 ] || { echo "the dragon check exited $status for $url, not 77 (skip)"; return 1; }
  printf '%s\n' "$out" | grep -qF "could not fetch the dragon skill from $url" \
    || { echo "the skip does not name $url: $out"; return 1; }
}

check_run_by_check_sh() {
  grep -qF 'bash scripts/check-musubi.sh' scripts/check.sh \
    && grep -qE '^run "[^"]+" check_musubi$' scripts/check.sh \
    || { echo "scripts/check.sh does not run scripts/check-musubi.sh as a check"; return 1; }
}

run "musubi declarations inside the repository match" check_inside
run "musubi follows of dragon match the dragon skill" check_dragon
run "the dragon check reads the dragon skill at the tag DRAGON_REF names" check_fetches_dragon_ref
run "DRAGON_REF is the newest dragon version a skill runs" check_dragon_ref_is_newest
run "musubi check refuses a stale fingerprint" check_refuses_stale
run "the dragon check fails on a tag dragon does not have" check_dragon_missing_tag
run "the dragon check skips when dragon cannot be fetched" check_dragon_skip
run "the docs say the follows of dragon are checked against the release DRAGON_REF names" check_dragon_release_docs
run "scripts/check.sh runs these checks" check_run_by_check_sh

printf 'check-musubi: ran %d checks, %d passed, %d failed, %d skipped\n' "$((pass + fail + skip))" "$pass" "$fail" "$skip"
[ "$fail" -eq 0 ]

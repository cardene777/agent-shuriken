#!/usr/bin/env bash
set -euo pipefail
test_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
exec node "$test_dir/test-whiteboard-explainer.mjs" "$@"

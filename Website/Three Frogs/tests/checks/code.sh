#!/bin/bash
# The code itself, without a server: syntax, the game list, links between files.
# Run by tests/run-tests.sh; also works on its own: bash tests/checks/code.sh
cd "$(dirname "$0")/../.."
STATUS=0
problem() { echo "FAIL  $1"; [ -n "$2" ] && echo "      ${2:0:600}"; STATUS=1; }

OUT=$(for f in Assets/PHP/*.php; do php -l "$f" 2>&1 | grep -v "^No syntax errors"; done | sed '/^$/d')
[ -z "$OUT" ] || problem "PHP syntax" "$OUT"
OUT=$(for f in tests/*.sh tests/checks/*.sh; do bash -n "$f" 2>&1; done)
[ -z "$OUT" ] || problem "shell script syntax" "$OUT"
if command -v node >/dev/null; then
  node tests/checks/code.mjs || STATUS=1
else
  echo "code: Node isn't installed, so the JavaScript and link checks were skipped"
fi
exit $STATUS

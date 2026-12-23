#!/bin/bash
# The site in a real browser (Google Chrome), on a throwaway database:
#
#   bash tests/browser-tests.sh               everything
#   bash tests/browser-tests.sh behavior      one part: behavior or looks
#   bash tests/browser-tests.sh looks staff   how the pages with "staff" in their name look
#   bash tests/browser-tests.sh booking       only behavior checks with "booking" in the name
#
#   bash tests/browser-tests.sh --setup       once, before the first run: installs the
#                                             two packages below into tests/.tmp
source "$(dirname "$0")/lib.sh"

PACKAGES="playwright-core@1.66.1 axe-core@4.14.1"
if [ "$1" = --setup ]; then
  exec npm install --prefix "$TMP_DIR" --no-audit --no-fund --save-exact $PACKAGES
fi

PORT=8085
if [ ! -d "$TMP_DIR/node_modules/playwright-core" ] || [ ! -d "$TMP_DIR/node_modules/axe-core" ]; then
  echo "These checks need two packages. Install them with:"
  echo "  bash tests/browser-tests.sh --setup"
  exit 1
fi

require_database
use_pid_file browser-tests
trap stop_all EXIT
rm -rf "$TMP_DIR/mail-browser" "$TMP_DIR/php_errors-$PORT.log"
fresh_database threefrogs_browser_test
start_mail_sink 2585 "$TMP_DIR/mail-browser"
start_apache browser "$PORT:threefrogs_browser_test:2585:mail-browser"

SITE="http://localhost:$PORT" MYSQL="$MYSQL" DB_NAME=threefrogs_browser_test MAIL_DIR="$(native_path "$TMP_DIR/mail-browser")" \
  node "$(native_path "$TESTS_DIR/browser/run.mjs")" "$@"
STATUS=$?

if grep -E "PHP (Warning|Notice|Deprecated|Fatal|Parse)" "$TMP_DIR/php_errors-$PORT.log" 2>/dev/null | sed 's/^\[[^]]*\] //' | sort | uniq -c | head -20 | grep .; then
  echo "FAIL  PHP logged the problems above"
  STATUS=1
fi
exit $STATUS

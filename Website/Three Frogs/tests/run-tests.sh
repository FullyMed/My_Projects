#!/bin/bash
# One-command test run (Git Bash, from anywhere):
#
#   bash tests/run-tests.sh                    everything
#   bash tests/run-tests.sh bookings staff     only these suites
#   VERBOSE=1 bash tests/run-tests.sh          print every check, not only failures
#
# Suites: code pages accounts profile bookings staff. They run at the same time, each
# with a database, a port and a mail folder of its own.
#
# Needs MariaDB started (XAMPP Control Panel) and Python; Node adds the
# JavaScript checks. It never touches your dev data: the databases are called
# threefrogs_<suite>_test and are recreated from Data/schema.sql every time.
# The browser checks are separate: see tests/browser-tests.sh.
source "$(dirname "$0")/lib.sh"

declare -A PORTS=([pages]=8081 [accounts]=8082 [bookings]=8083 [staff]=8084 [profile]=8086)
SUITES=("$@")
[ ${#SUITES[@]} -eq 0 ] && SUITES=(code pages accounts profile bookings staff)
for s in "${SUITES[@]}"; do
  [ -f "$TESTS_DIR/checks/$s.sh" ] && [ "$s" != helpers ] || { echo "No suite called '$s'. Pick from: code pages accounts profile bookings staff"; exit 1; }
done
STARTED=$SECONDS

SITES=()
for s in "${SUITES[@]}"; do [ -n "${PORTS[$s]}" ] && SITES+=("${PORTS[$s]}:threefrogs_${s}_test:$((PORTS[$s] - 5500)):mail-$s"); done

if [ ${#SITES[@]} -gt 0 ]; then
  require_database
  use_pid_file run-tests
  trap stop_all EXIT
  for site in "${SITES[@]}"; do
    IFS=: read -r port db smtp mail <<< "$site"
    rm -rf "${TMP_DIR:?}/$mail" "$TMP_DIR/php_errors-$port.log"
    fresh_database "$db"
    start_mail_sink "$smtp" "$TMP_DIR/$mail"
  done
  start_apache tests "${SITES[@]}"
fi

declare -A RUNNING
for s in "${SUITES[@]}"; do
  port="${PORTS[$s]}"
  BASE="http://127.0.0.1:$port" DB_NAME="threefrogs_${s}_test" MAIL_DIR="$TMP_DIR/mail-$s" MYSQL="$MYSQL" \
    bash "$TESTS_DIR/checks/$s.sh" > "$TMP_DIR/result-$s.txt" 2>&1 &
  RUNNING[$s]=$!
done

STATUS=0
for s in "${SUITES[@]}"; do
  wait "${RUNNING[$s]}" || STATUS=1
  cat "$TMP_DIR/result-$s.txt"
done

# Anything PHP logged as a warning, notice or error is a bug, even if the page answered.
for s in "${SUITES[@]}"; do
  log="$TMP_DIR/php_errors-${PORTS[$s]}.log"
  if [ -n "${PORTS[$s]}" ] && grep -qE "PHP (Warning|Notice|Deprecated|Fatal|Parse)" "$log" 2>/dev/null; then
    echo "FAIL  PHP logged problems during '$s':"
    grep -hE "PHP (Warning|Notice|Deprecated|Fatal|Parse)" "$log" | sed 's/^\[[^]]*\] //' | sort | uniq -c | head -20
    STATUS=1
  fi
done

echo
[ $STATUS -eq 0 ] && echo "ALL TESTS PASSED in $((SECONDS - STARTED)) s" || echo "TESTS FAILED"
exit $STATUS

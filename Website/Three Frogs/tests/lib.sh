#!/bin/bash
# Shared helpers for run-tests.sh and dev-server.sh. Sourced, not run directly.
# Works in Git Bash on Windows with XAMPP, and on Linux (GitHub Actions) with
# apache2, mod_php and MySQL.

TESTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$TESTS_DIR/.." && pwd)"
TMP_DIR="$TESTS_DIR/.tmp"
mkdir -p "$TMP_DIR"

case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*)
    ON_WINDOWS=1
    XAMPP="${XAMPP:-C:/xampp}"
    MYSQL_PORT="${MYSQL_PORT:-3307}"
    MYSQL="${MYSQL:-$(cygpath -u "$XAMPP")/mysql/bin/mysql.exe -uroot -P$MYSQL_PORT -h127.0.0.1}"
    HTTPD="$(cygpath -u "$XAMPP")/apache/bin/httpd.exe"
    PYTHON=python
    export PATH="$(cygpath -u "$XAMPP")/php:$PATH"
    native_path() { cygpath -m "$1"; }
    ;;
  *)
    ON_WINDOWS=""
    MYSQL_PORT="${MYSQL_PORT:-3306}"
    MYSQL="${MYSQL:-mysql -uroot -P$MYSQL_PORT -h127.0.0.1}"   # password: MYSQL_PWD
    HTTPD="${HTTPD:-/usr/sbin/apache2}"
    PYTHON=python3
    native_path() { echo "$1"; }
    ;;
esac

PIDS_TO_KILL=()
# PIDs of everything this run starts, so the next run can clean up if this one
# was killed without running its EXIT trap (e.g. the window was closed).
PID_FILE=""

# Is this PID still one of ours? After a restart Windows gives old PIDs to other
# programs, so a PID on its own is never enough to kill something.
is_ours() {
  if [ -n "$ON_WINDOWS" ]; then
    # Git Bash records its own wrapper; Apache and Python are the wrapper's
    # children, with this project's temp folder in their command line
    powershell.exe -NoProfile -Command "(Get-CimInstance Win32_Process -Filter 'ProcessId=$1 OR ParentProcessId=$1').CommandLine" 2>/dev/null \
      | tr '\\' '/' | grep -qiF "$(native_path "$TMP_DIR")"
  else
    tr '\0' ' ' < "/proc/$1/cmdline" 2>/dev/null | grep -qF "$TMP_DIR"
  fi
}

kill_tree() {
  if [ -n "$ON_WINDOWS" ]; then taskkill //F //T //PID "$1" >/dev/null 2>&1   # Apache is a parent + child here
  else kill "$1" 2>/dev/null; fi
}

# use_pid_file NAME: stop anything a previous run of NAME left behind, then
# record this run's processes in tests/.tmp/NAME.pids
use_pid_file() {
  PID_FILE="$TMP_DIR/$1.pids"
  if [ -f "$PID_FILE" ]; then
    while read -r pid; do
      [[ "$pid" =~ ^[0-9]+$ ]] && is_ours "$pid" && kill_tree "$pid" && sleep 1
    done < "$PID_FILE"
    rm -f "$PID_FILE"
  fi
}

remember_pid() { # SHELL_PID of a program started with &
  local pid=$1
  [ -n "$ON_WINDOWS" ] && pid="$(cat "/proc/$1/winpid")"
  PIDS_TO_KILL+=("$pid")
  [ -n "$PID_FILE" ] && echo "$pid" >> "$PID_FILE"
}

stop_all() {
  for pid in "${PIDS_TO_KILL[@]}"; do kill_tree "$pid"; done
  PIDS_TO_KILL=()
  [ -n "$PID_FILE" ] && rm -f "$PID_FILE"
}

require_database() {
  if ! $MYSQL -e "SELECT 1" >/dev/null 2>&1; then
    echo "ERROR: can't reach MariaDB on port $MYSQL_PORT as root."
    echo "       Start MySQL in the XAMPP Control Panel and try again."
    exit 1
  fi
}

# fresh_database NAME: (re)creates a throwaway database from Data/schema.sql.
# The site connects as the user in db_config.php, so that user gets access too.
fresh_database() {
  local name=$1 host user
  [[ "$name" == *_test ]] || { echo "Refusing to recreate '$name': the name doesn't end in _test."; exit 1; }
  $MYSQL -e "DROP DATABASE IF EXISTS $name; CREATE DATABASE $name CHARACTER SET utf8mb4 COLLATE utf8mb4_general_ci;" || exit 1
  $MYSQL "$name" < "$PROJECT_DIR/Data/schema.sql" || exit 1
  user=$(grep -o 'DB_USER", *"[^"]*"' "$PROJECT_DIR/Assets/PHP/db_config.php" | sed 's/.*"\([^"]*\)"$/\1/')
  for host in localhost 127.0.0.1; do
    $MYSQL -e "GRANT ALL PRIVILEGES ON $name.* TO '$user'@'$host';" 2>/dev/null
  done
}

apache_modules() {
  local dir=modules m
  [ -n "$ON_WINDOWS" ] || dir=/usr/lib/apache2/modules
  if [ -n "$ON_WINDOWS" ]; then
    echo "ServerRoot \"$XAMPP/apache\""
    echo "LoadModule log_config_module $dir/mod_log_config.so"
    for m in php8ts libpq libsqlite3; do echo "LoadFile \"$XAMPP/php/$m.dll\""; done
    echo "LoadModule php_module \"$XAMPP/php/php8apache2_4.dll\""
    echo "PHPIniDir \"$XAMPP/php\""
  else
    echo "DefaultRuntimeDir \"$TMP_DIR\""
    echo "LoadModule mpm_prefork_module $dir/mod_mpm_prefork.so"
    echo "LoadModule php_module $(ls $dir/libphp*.so | tail -1)"
  fi
  for m in mime authz_core access_compat dir rewrite headers setenvif env filter deflate expires; do
    echo "LoadModule ${m}_module $dir/mod_$m.so"
  done
  echo "TypesConfig $([ -n "$ON_WINDOWS" ] && echo conf/mime.types || echo /etc/mime.types)"
}

# start_apache NAME SITE...   where SITE is PORT:DB_NAME:SMTP_PORT:MAIL_DIR_NAME
# One Apache serves the project once per SITE, each with a database and a mail
# folder of its own, so parts of the test suite can run at the same time.
start_apache() {
  local name=$1; shift
  local conf="$TMP_DIR/httpd-$name.conf" tmp site port db smtp mail
  tmp="$(native_path "$TMP_DIR")"
  {
    apache_modules
    sed -e "s#@TMP@#$tmp#g" -e "s#@NAME@#$name#g" -e "s#@DOCROOT@#$(native_path "$PROJECT_DIR")#g" "$TESTS_DIR/httpd.conf.template"
    for site in "$@"; do
      IFS=: read -r port db smtp mail <<< "$site"
      echo "Listen 127.0.0.1:$port"
      echo "<VirtualHost 127.0.0.1:$port>"
      echo "    ServerName localhost:$port"
      echo "    SetEnv THREEFROGS_DB_NAME $db"
      echo "    php_admin_value error_log \"$tmp/php_errors-$port.log\""
      if [ -n "$ON_WINDOWS" ]; then
        echo "    php_admin_value SMTP 127.0.0.1"
        echo "    php_admin_value smtp_port $smtp"
      else
        echo "    php_admin_value sendmail_path \"$PYTHON '$TESTS_DIR/smtp_sink.py' --stdin '$TMP_DIR/$mail'\""   # quoted: "Three Frogs" has a space
      fi
      echo "</VirtualHost>"
    done
  } > "$conf"

  local out
  if ! out="$("$HTTPD" -t -f "$(native_path "$conf")" 2>&1)"; then
    echo "ERROR: the generated Apache config ($conf) is invalid:"; echo "$out"
    exit 1
  fi

  "$HTTPD" -f "$(native_path "$conf")" -DFOREGROUND &
  remember_pid $!

  for site in "$@"; do
    port="${site%%:*}"
    for _ in $(seq 1 60); do
      curl -s -o /dev/null "http://127.0.0.1:$port/robots.txt" && continue 2
      sleep 0.25
    done
    echo "ERROR: Apache didn't start on port $port (is something else using it?)."
    echo "       See $TMP_DIR/apache_error-$name.log"
    exit 1
  done
}

# start_mail_sink PORT FOLDER: catches what PHP's mail() sends. Linux doesn't
# need it: there the mail goes straight to smtp_sink.py --stdin.
start_mail_sink() {
  mkdir -p "$2"
  [ -z "$ON_WINDOWS" ] && return
  "$PYTHON" "$(native_path "$TESTS_DIR/smtp_sink.py")" "$1" "$(native_path "$2")" >/dev/null &
  remember_pid $!
}

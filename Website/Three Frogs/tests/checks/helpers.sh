# Helpers for the checks in this folder. run-tests.sh sets, for each suite:
#   BASE      site URL (e.g. http://127.0.0.1:8081)
#   DB_NAME   throwaway database (must end in _test; the checks wipe rows in it)
#   MAIL_DIR  folder the site's emails are caught in
#   MYSQL     mysql client command
#   VERBOSE   1 to print every check, not only the failures
: "${BASE:?set BASE}" "${DB_NAME:?set DB_NAME}" "${MAIL_DIR:?set MAIL_DIR}" "${MYSQL:?set MYSQL}"
if [[ "$DB_NAME" != *_test ]]; then
  echo "Refusing to run: DB_NAME '$DB_NAME' doesn't end in _test, and these checks change its data."
  exit 1
fi

B="$BASE/Assets/PHP"
JAR_DIR="$(mktemp -d)"
trap 'rm -rf "$JAR_DIR"' EXIT
DB="$MYSQL $DB_NAME -N -e"
PASS=0; FAIL=0

section() { [ -n "$VERBOSE" ] && echo "=== $1"; SECTION=$1; }
pass() { PASS=$((PASS+1)); [ -n "$VERBOSE" ] && echo "PASS  $1"; return 0; }
fail() { FAIL=$((FAIL+1)); echo "FAIL  $SECTION: $1"; echo "      $2"; echo "      got: ${3:0:400}"; }
check()     { if [[ "$3" == *"$2"* ]]; then pass "$1"; else fail "$1" "expected: $2" "$3"; fi; } # NAME EXPECTED_SUBSTRING ACTUAL
check_not() { if [[ "$3" != *"$2"* ]]; then pass "$1"; else fail "$1" "did not expect: $2" "$3"; fi; }
check_is()  { if [[ "$3" == "$2" ]]; then pass "$1"; else fail "$1" "expected exactly: $2" "$3"; fi; }
finish() { echo "$1: $PASS passed, $FAIL failed"; [ $FAIL -eq 0 ]; }

# Each USER below is a browser: a cookie jar of its own.
jar() { echo "$JAR_DIR/$1"; }
session() { curl -s -b "$(jar $1)" -c "$(jar $1)" -X POST $B/check_session.php; }
tok() { session "$1" | sed -n 's/.*"csrfToken":"\([0-9a-f]*\)".*/\1/p'; }
post_form() { local u=$1 ep=$2; shift 2; curl -s -w " [%{http_code}]" -b "$(jar $u)" -c "$(jar $u)" -X POST $B/$ep "$@"; }
post_json() { curl -s -w " [%{http_code}]" -b "$(jar $1)" -c "$(jar $1)" -X POST $B/$2 -H "Content-Type: application/json" -d "$3"; }
status() { curl -s -o /dev/null -w '%{http_code}' "$@"; }

signup() { # USER NAME EMAIL
  post_form $1 signup.php --data-urlencode "name=$2" --data-urlencode "email=$3" -d "password=password123&avatar=Assets/Images/Avatars/Shark.jpg&csrf_token=$(tok $1)"
}
login() { # USER EMAIL [PASSWORD]
  local t; t=$(tok $1)
  post_form $1 login.php --data-urlencode "email=$2" --data-urlencode "password=${3:-password123}" -d "csrf_token=$t"
}
# account USER NAME EMAIL: a verified account (password123), logged in. Goes
# straight into the database, so the sign-up limits don't get in the way.
PASSWORD_HASH=$(php -r 'echo password_hash("password123", PASSWORD_BCRYPT, ["cost" => 4]);')
account() {
  $DB "INSERT INTO users (name, email, password, email_verified_at) VALUES (\"$2\", '$3', '$PASSWORD_HASH', NOW())"
  login "$1" "$3" >/dev/null
}
book() { # USER DATE START END PEOPLE [NAME]
  post_json $1 booking.php "{\"name\":\"${6:-Tester}\",\"date\":\"$2\",\"start\":\"$3\",\"end\":\"$4\",\"people\":\"$5\",\"csrf_token\":\"$(tok $1)\"}"
}
# with_token USER ENDPOINT 'JSON fields': a JSON request with a good CSRF token
with_token() { post_json $1 $2 "{$3,\"csrf_token\":\"$(tok $1)\"}"; }
self_cancel()  { with_token $1 cancel_booking.php "\"id\":$2"; }
staff_list()   { post_json $1 staff_bookings.php "{\"date\":\"$2\"}"; }
staff_cancel() { with_token $1 staff_cancel_booking.php "\"id\":$2,\"reason\":\"$3\""; }
resend() { post_form $1 resend_verification.php -d "csrf_token=$(tok $1)"; }
verify() { post_form nobody verify_email.php -d "token=$1"; }
verification_token() { $DB "SELECT token FROM email_verification_tokens WHERE email='$1'"; }
clear_rate_limits() { $DB "DELETE FROM rate_limits"; }
all_mail() { cat "$MAIL_DIR"/*.eml 2>/dev/null; }

# Dates in the café's timezone, like the site
day() { php -r 'date_default_timezone_set("Asia/Jakarta"); echo date("Y-m-d", strtotime($argv[1]));' -- "$1"; }

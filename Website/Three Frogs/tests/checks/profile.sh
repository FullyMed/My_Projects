#!/bin/bash
# Profile: change name, change password, log out, sessions, old links cleaned up.
# Run by tests/run-tests.sh, which sets up the site and the database it needs.
source "$(dirname "$0")/helpers.sh"

account n1 'Name Frog' namefrog@example.com

section "Logging out"
check "a GET doesn't log anyone out"     '405'                          "$(curl -s -o /dev/null -w '%{http_code}' -b "$(jar n1)" "$B/logout.php")"
check "still logged in after it"         '"loggedIn":true'              "$(session n1)"

section "Session ids made up by someone else"
R=$(curl -s -i -b 'PHPSESSID=madeupbyanattacker' -X POST $B/check_session.php)
check "a new id is given instead"        'Set-Cookie: PHPSESSID='       "$R"

section "Change name"
login n2 namefrog@example.com >/dev/null
change_name() { post_form $1 update_name.php --data-urlencode "name=$2" -d "csrf_token=$(tok $1)"; }
check "needs a login"                    '[401]'                        "$(change_name nobody 'New Name')"
check "needs a CSRF token"               '[403]'                        "$(post_form n1 update_name.php -d 'name=New Name&csrf_token=bad')"
check "bad name refused"                 'have to start with a letter'  "$(change_name n1 '<b>Bob</b>')"
check "blank name refused"               'Please enter your name'       "$(change_name n1 '  ')"
check "name sent as an array: clean 400" '[400]'                        "$(post_form n1 update_name.php -d "name[]=x&csrf_token=$(tok n1)")"
check "name changed and tidied"          '"name":"New Frog"'            "$(change_name n1 ' New   Frog ')"
check "stored"                           'New Frog'                     "$($DB "SELECT name FROM users WHERE email='namefrog@example.com'")"
check "shown on the other device too"    '"name":"New Frog"'            "$(session n2)"
check "nobody else renamed"              '1'                            "$($DB "SELECT COUNT(*) FROM users WHERE name='New Frog'")"

section "Change password"
change_password() { post_form $1 change_password.php --data-urlencode "current_password=$2" --data-urlencode "new_password=$3" -d "csrf_token=$(tok $1)"; }
check "needs a login"                    '[401]'                        "$(change_password nobody password123 newpassword9)"
check "needs a CSRF token"               '[403]'                        "$(post_form n1 change_password.php -d 'current_password=password123&new_password=newpassword9&csrf_token=bad')"
check "wrong current password"           "isn't your current password"  "$(change_password n1 wrongwrong newpassword9)"
check "short new password"               'at least 8'                   "$(change_password n1 password123 short)"
check "too long new password"            '72 characters max'            "$(change_password n1 password123 "$(printf 'a%.0s' {1..73})")"
check "both are needed"                  'fill in both'                 "$(change_password n1 '' newpassword9)"
check "nothing changed so far"           '"loggedIn":true'              "$(session n2)"
post_form nobody request_reset.php -d 'email=namefrog@example.com' >/dev/null
OLD_LINK=$($DB "SELECT token FROM password_reset_tokens WHERE email='namefrog@example.com'")
OLD_ID=$(grep PHPSESSID "$(jar n1)" | awk '{print $NF}')
check "password changed"                 '"success":true'               "$(change_password n1 password123 newpassword9)"
check "this device stays logged in"      '"loggedIn":true'              "$(session n1)"
check_not "and gets a new session id"    "$OLD_ID"                      "$(grep PHPSESSID "$(jar n1)")"
check "the other device is logged out"   '"loggedIn":false'             "$(session n2)"
check "old password refused"             '[401]'                        "$(login n2 namefrog@example.com)"
check "new password works"               '"success":true'               "$(login n2 namefrog@example.com newpassword9)"
check "an unused reset link stops working" "doesn't work anymore"       "$(post_form nobody forgot_password.php -d "token=$OLD_LINK&password=newpassword8")"
check "the owner gets an email about it" 'Your password was changed'    "$(all_mail)"
clear_rate_limits
for i in 1 2 3 4 5; do change_password n1 wrongwrong newpassword7 >/dev/null; done
check "locked after 5 wrong tries"       '[429]'                        "$(change_password n1 newpassword9 newpassword7)"

section "Old links are cleaned up"
$DB "INSERT INTO password_reset_tokens (email,token,expires_at) VALUES ('gone@example.com','oldreset',NOW() - INTERVAL 20 DAY), ('gone@example.com','newreset',NOW())"
$DB "INSERT INTO email_verification_tokens (email,token,expires_at) VALUES ('gone@example.com','oldverify',NOW() - INTERVAL 20 DAY)"
# The clean-up runs on about 1 in 100 recorded attempts, so call it until it has
SITE_PHP="$(cd "$(dirname "$0")/../../Assets/PHP" && (pwd -W 2>/dev/null || pwd))"
THREEFROGS_DB_NAME=$DB_NAME php -r '
  chdir($argv[1]); require "db_connect.php"; require "security.php";
  for ($i = 0; $i < 3000; $i++) {
    record_attempt($conn, "cleanup_check", "x");
    if ($conn->query("SELECT COUNT(*) FROM password_reset_tokens WHERE token = \"oldreset\"")->fetch_row()[0] == 0) break;
  }' -- "$SITE_PHP"
check_is "expired links are gone"        '0'                            "$($DB "SELECT (SELECT COUNT(*) FROM password_reset_tokens WHERE token='oldreset') + (SELECT COUNT(*) FROM email_verification_tokens WHERE token='oldverify')")"
check_is "recent ones stay"              '1'                            "$($DB "SELECT COUNT(*) FROM password_reset_tokens WHERE token='newreset'")"

finish profile

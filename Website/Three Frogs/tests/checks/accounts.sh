#!/bin/bash
# Accounts: sign up, verify, log in, avatar, password reset, rate limits.
# Run by tests/run-tests.sh, which sets up the site and the database it needs.
source "$(dirname "$0")/helpers.sh"

section "Signup + name rules"
R=$(signup a 'Alice Tester' 'Alice@Example.com')
check "signup ok"                        '[201]'                        "$R"
check "signup sends verification email"  '"verificationEmailSent":true' "$R"
check "new account starts unverified"    '"emailVerified":false'        "$(session a)"
check "signup duplicate"                 '[409]'                        "$(signup x 'Alice Again' 'alice@example.com')"
check "signup bad csrf"                  '[403]'                        "$(post_form x signup.php -d 'name=X&email=x@x.com&password=password123&csrf_token=bad')"
check "name with apostrophe ok"          '[201]'                        "$(signup b "Siti  Nur'aini" 'userb@example.com')"
check "stored name: spaces collapsed"    "Siti Nur'aini"                "$($DB "SELECT name FROM users WHERE email='userb@example.com'")"
check "name with hyphen ok"              '[201]'                        "$(signup c 'Jean-Luc Picard' 'userc@example.com')"
# Accented names go through files: Windows programs would re-encode them as arguments.
printf 'Jos\303\251 M\303\274ller' > "$JAR_DIR/utf8-name"
printf 'Jos\351' > "$JAR_DIR/latin1-name"
signup_from() { post_form $1 signup.php --data-urlencode "name@$(cd "$JAR_DIR" && (pwd -W 2>/dev/null || pwd))/$2" --data-urlencode "email=$3" -d "password=password123&csrf_token=$(tok $1)"; }
check "name with accents ok"             '[201]'                        "$(signup_from d utf8-name userd@example.com)"
check "stored accented name intact"      '4A6F73C3A9204DC3BC6C6C6572'   "$($DB "SELECT HEX(name) FROM users WHERE email='userd@example.com'")"  # "José Müller" in UTF-8
check "non-UTF-8 name: clean 400"        'characters we can'           "$(signup_from x latin1-name x0@example.com)"
check "name with period ok"              '[201]'                        "$(signup e 'M. Rizky' 'usere@example.com')"
clear_rate_limits   # signup allows 8 per IP per hour
check "name with < rejected"             'have to start with a letter'     "$(signup x 'Bob<script>' 'x1@example.com')"
check "name starting with ' rejected"    'have to start with a letter'     "$(signup x "'Bob" 'x2@example.com')"
check "name with digits rejected"        'have to start with a letter'     "$(signup x 'R2D2' 'x3@example.com')"
check "blank name rejected"              '[400]'                        "$(signup x '   ' 'x4@example.com')"
check "short password rejected"          'at least 8'                   "$(t=$(tok x); post_form x signup.php -d "name=Bob&email=bob@example.com&password=short&csrf_token=$t")"
check "email with odd characters refused" "email address doesn't look right" "$(signup x 'Bob' 'b ob(x)@example.com')"
check "nothing stored for it"            '0'                            "$($DB "SELECT COUNT(*) FROM users WHERE email='bobx@example.com'")"
check "password over 72 bytes refused"   '72 characters max'           "$(t=$(tok x); post_form x signup.php -d "name=Bob&email=bob@example.com&password=$(printf 'a%.0s' {1..73})&csrf_token=$t")"
clear_rate_limits
for i in 1 2 3 4; do tok race$i >/dev/null; done
RACE=$(for i in 1 2 3 4; do signup race$i 'Same Person' 'same@example.com' & done; wait)
check "4 sign-ups at once: one account"  '1'                            "$(grep -o '\[201\]' <<< "$RACE" | wc -l | tr -d ' ')"
check_not "4 sign-ups at once: no 500"   '[500]'                        "$RACE"
check "array email: clean 400"           '[400]'                        "$(t=$(tok x); post_form x login.php -d "email[]=a&password=b&csrf_token=$t")"
check "array csrf token: clean 403"      '[403]'                        "$(post_form x login.php -d 'email=a&password=b&csrf_token[]=x')"
check "array reset email: clean 400"     '[400]'                        "$(post_form nobody request_reset.php -d 'email[]=a')"
check "array reset token: clean 400"     '[400]'                        "$(post_form nobody forgot_password.php -d 'token[]=a&password=password123')"
check "array verify token: clean 400"    '[400]'                        "$(post_form nobody verify_email.php -d 'token[]=a')"
clear_rate_limits
check "email stored lowercase"           'alice@example.com'            "$($DB "SELECT email FROM users WHERE name='Alice Tester'")"

section "Email verification"
check "unverified can't book"            '"code":"email_unverified"'    "$(book a $(day "+1 day") 14:00 16:00 2)"
check "verification email has link"      "/Verify-email.html?token="    "$(all_mail)"
FIRST_TOKEN=$(verification_token alice@example.com)
check "resend logged out"                '[401]'                        "$(post_form nobody resend_verification.php -d 'csrf_token=x')"
check "resend without csrf"              '[403]'                        "$(post_form a resend_verification.php -d 'csrf_token=bad')"
check "resend ok"                        '"success":true'               "$(resend a)"
SECOND_TOKEN=$(verification_token alice@example.com)
check "resend replaces the token"        'x'                            "$([ -n "$SECOND_TOKEN" ] && [ "$FIRST_TOKEN" != "$SECOND_TOKEN" ] && echo x)"
check "old link no longer works"         'already used it' "$(verify "$FIRST_TOKEN")"
check "garbage token rejected"           '[400]'                        "$(verify deadbeef)"
check "verify ok"                        '"success":true'               "$(verify "$SECOND_TOKEN")"
check "link is single-use"               'already used it'            "$(verify "$SECOND_TOKEN")"
check "other device's session catches up" '"emailVerified":true'        "$(session a)"
check "resend when already verified"     '"alreadyVerified":true'       "$(resend a)"
signup f 'User F' 'userf@example.com' >/dev/null
check "resend 1"                         '"success":true'               "$(resend f)"
check "resend 2"                         '"success":true'               "$(resend f)"
check "resend 3"                         '"success":true'               "$(resend f)"
check "resend 4 rate-limited"            '[429]'                        "$(resend f)"
signup g 'User G' 'userg@example.com' >/dev/null
$DB "SET time_zone='+07:00'; UPDATE email_verification_tokens SET expires_at = NOW() - INTERVAL 1 MINUTE WHERE email='userg@example.com'"
check "expired link rejected"            'has expired'                  "$(verify "$(verification_token userg@example.com)")"
signup h 'User H' 'userh@example.com' >/dev/null
post_form nobody request_reset.php -d 'email=userh@example.com' >/dev/null
RESET_H=$($DB "SELECT token FROM password_reset_tokens WHERE email='userh@example.com'")
post_form nobody forgot_password.php -d "token=$RESET_H&password=password123" >/dev/null
check "password reset also verifies"     '1'                            "$($DB "SELECT email_verified_at IS NOT NULL FROM users WHERE email='userh@example.com'")"
check "reset ends the signup session"    '"loggedIn":false'             "$(session h)"
login h userh@example.com >/dev/null     # h books later on

section "Login / session"
check "logout"                           '"success":true'               "$(post_form a logout.php)"
check "session cleared"                  '"loggedIn":false'             "$(session a)"
check "login wrong password"             '[401]'                        "$(login a alice@example.com wrongpass1)"
check "login mixed-case email"           '"success":true'               "$(login a ALICE@example.COM)"
S=$(session a)
check "session has avatar"               'Shark.jpg'                    "$S"
check "session: verified"                '"emailVerified":true'         "$S"
check "session: not staff"               '"isStaff":false'              "$S"

section "Avatar"
check "avatar update ok"                 '"success":true'               "$(t=$(tok a); post_form a update_avatar.php -d "avatar=Assets/Images/Avatars/Whale.jpg&csrf_token=$t")"
check "avatar not whitelisted"           '[400]'                        "$(t=$(tok a); post_form a update_avatar.php -d "avatar=../../evil.jpg&csrf_token=$t")"
check "avatar no csrf"                   '[403]'                        "$(post_form a update_avatar.php -d "avatar=Assets/Images/Avatars/Cow.jpg")"
check "avatar logged out"                '[401]'                        "$(post_form nobody update_avatar.php -d "avatar=Assets/Images/Avatars/Cow.jpg")"

section "Password reset"
check "reset invalid email"              '[400]'                        "$(post_form nobody request_reset.php -d 'email=notanemail')"
check "reset unknown email"              '"success":true'               "$(post_form nobody request_reset.php -d 'email=nobody@example.com')"
check "reset known email"                '"success":true'               "$(post_form nobody request_reset.php -d 'email=userb@example.com')"
TOKEN=$($DB "SELECT token FROM password_reset_tokens WHERE email='userb@example.com'")
check "reset token stored"               'x'                            "x${TOKEN:0:1}"
check "reset bad token"                  'work anymore'           "$(post_form nobody forgot_password.php -d 'token=deadbeef&password=newpassword1')"
check "reset short password"             'at least 8'                   "$(post_form nobody forgot_password.php -d "token=$TOKEN&password=short")"
check "reset ok"                         '"success":true'               "$(post_form nobody forgot_password.php -d "token=$TOKEN&password=newpassword1")"
check "token consumed"                   '0'                            "$($DB "SELECT COUNT(*) FROM password_reset_tokens WHERE email='userb@example.com'")"
check "login with new password"          '"success":true'               "$(login y userb@example.com newpassword1)"
post_form nobody request_reset.php -d 'email=userd@example.com' >/dev/null
$DB "SET time_zone='+07:00'; UPDATE password_reset_tokens SET expires_at = NOW() - INTERVAL 1 MINUTE"
check "reset expired token"              'expired'                      "$(post_form nobody forgot_password.php -d "token=$($DB "SELECT token FROM password_reset_tokens WHERE email='userd@example.com'")&password=newpassword1")"

section "Password reset logs out every device (users.session_version)"
login e1 usere@example.com >/dev/null
login e2 usere@example.com >/dev/null
login e3 usere@example.com >/dev/null
E3_TOKEN=$(tok e3)
check "two devices logged in"            '"loggedIn":true'              "$(session e1)"
check "session_version starts at 0"      '0'                            "$($DB "SELECT session_version FROM users WHERE email='usere@example.com'")"
post_form nobody request_reset.php -d 'email=usere@example.com' >/dev/null
RESET_E=$($DB "SELECT token FROM password_reset_tokens WHERE email='usere@example.com'")
check "reset ok"                         '"success":true'               "$(post_form nobody forgot_password.php -d "token=$RESET_E&password=newpassword2")"
check "reset bumps session_version"      '1'                            "$($DB "SELECT session_version FROM users WHERE email='usere@example.com'")"
check "old session: booking refused"     '[401]'                        "$(post_json e3 booking.php "{\"name\":\"E\",\"date\":\"$(day "+2 days")\",\"start\":\"16:00\",\"end\":\"17:00\",\"people\":2,\"csrf_token\":\"$E3_TOKEN\"}")"
check "old session: bookings refused"    '[401]'                        "$(post_form e2 get_bookings.php)"
check "old session: logged out"          '"loggedIn":false'             "$(session e1)"
check "signup session: logged out"       '"loggedIn":false'             "$(session e)"
check "old password no longer works"     '[401]'                        "$(login e1 usere@example.com)"
check "new password logs in"             '"success":true'               "$(login e1 usere@example.com newpassword2)"
check "new session stays logged in"      '"loggedIn":true'              "$(session e1)"
check "new session can load bookings"    '"success":true'               "$(post_form e1 get_bookings.php)"
signup z 'User Z' 'userz@example.com' >/dev/null
$DB "DELETE FROM users WHERE email='userz@example.com'"
check "deleted account: session ends"    '"loggedIn":false'             "$(session z)"

section "Rate limiting"
clear_rate_limits
for i in 1 2 3 4 5; do login r userd@example.com wrongwrong >/dev/null; done
check "login locked after 5 failures"    '[429]'                        "$(login r userd@example.com password123)"
post_form nobody request_reset.php -d 'email=userd@example.com' >/dev/null
post_form nobody forgot_password.php -d "token=$($DB "SELECT token FROM password_reset_tokens WHERE email='userd@example.com'")&password=newpassword3" >/dev/null
check "a reset lifts the lock"           '"success":true'               "$(login r userd@example.com newpassword3)"
clear_rate_limits
for i in 1 2 3 4; do login r userd@example.com wrongwrong >/dev/null; done
login r userd@example.com newpassword3 >/dev/null
check "right password clears the count"  '[401]'                        "$(login r userd@example.com wrongwrong)"
check "and the next try still works"     '"success":true'               "$(login r userd@example.com newpassword3)"

section "Emails"
MAILS=$(all_mail)
check "verification email sent"          'Please verify your email'     "$MAILS"
check "emails carry MIME-Version"        'MIME-Version: 1.0'            "$MAILS"
check_not "emails don't name the PHP version" 'X-Mailer'                "$MAILS"
check "reset link in email"              '/Forgot-password.html?token=' "$MAILS"

finish accounts

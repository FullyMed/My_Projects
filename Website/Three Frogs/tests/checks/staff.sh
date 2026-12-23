#!/bin/bash
# The staff page: who can open it, what it shows, cancelling for a customer.
# Run by tests/run-tests.sh, which sets up the site and the database it needs.
source "$(dirname "$0")/helpers.sh"

YESTERDAY=$(day "-1 day"); D3=$(day "+3 days"); D30=$(day "+30 days")
account a 'Alice Tester' alice@example.com
account b "Siti Nur'aini" userb@example.com
for u in c d f h; do account $u "User $u" user$u@example.com; done
$DB "INSERT INTO bookings (name,email,date,start_time,end_time,people,status) VALUES ('Old','userb@example.com','$YESTERDAY','14:00','16:00',2,'active')"
OLD=$($DB "SELECT id FROM bookings WHERE date='$YESTERDAY'")

section "Staff page"
for u in b c d f; do book $u $D3 15:00 16:00 3 >/dev/null; done
check "staff list logged out"            '[401]'                        "$(staff_list nobody $D3)"
check "staff list as non-staff"          '[403]'                        "$(staff_list a $D3)"
$DB "UPDATE users SET is_staff = 1 WHERE email='userc@example.com'"
SL=$(staff_list c $D3)
check "staff list (role checked in DB)"  '"success":true'               "$SL"
check "staff sees booking names"         "Siti Nur'aini"                "$SL"
check "hourly: 4/4 at 15:00"             '"15:00":4'                    "$SL"
check "hourly: 0 at 14:00"               '"14:00":0'                    "$SL"
$DB "DELETE FROM bookings WHERE date='$D30'"
for i in 1 2 3 4; do for t in "14:00','14:30" "14:30','15:00"; do $DB "INSERT INTO bookings (name,email,date,start_time,end_time,people) VALUES ('N','n$i@example.com','$D30','$t',2)"; done; done
check "hourly: back-to-back shares a table" '"14:00":4'                 "$(staff_list c $D30)"
$DB "DELETE FROM bookings WHERE date='$D30'"
check "totals"                           '"totals":{"bookings":4,"people":12}' "$SL"
check "staff list bad date"              '[400]'                        "$(staff_list c 2026-13-01)"
login c userc@example.com >/dev/null
check "staff flag in session after login" '"isStaff":true'              "$(session c)"
SB=$($DB "SELECT id FROM bookings WHERE email='userb@example.com' AND date='$D3'")
check "staff cancel: non-staff"          '[403]'                        "$(staff_cancel a $SB 'x')"
check "staff cancel: no csrf"            '[403]'                        "$(post_json c staff_cancel_booking.php "{\"id\":$SB}")"
R=$(staff_cancel c $SB 'Private event')
check "staff cancel ok"                  '"success":true'               "$R"
check "staff cancel emails customer"     '"emailSent":true'             "$R"
check "booking kept as cancelled_by_cafe" 'cancelled_by_cafe'           "$($DB "SELECT status FROM bookings WHERE id=$SB")"
check "doesn't use customer's cancels"   '0'                            "$($DB "SELECT COUNT(*) FROM cancellations WHERE email='userb@example.com'")"
check "customer sees café cancellation"  '"status":"cancelled_by_cafe"' "$(post_form b get_bookings.php)"
check "customer can't self-cancel it"    '[404]'                        "$(self_cancel b $SB)"
check "staff cancel twice"               '[409]'                        "$(staff_cancel c $SB 'again')"
check "staff can't cancel past booking"  '[409]'                        "$(staff_cancel c $OLD 'x')"
check "freed table: 3/4 at 15:00"        '"15:00":3'                    "$(staff_list c $D3)"
check "freed table is bookable"          '[201]'                        "$(book h $D3 15:00 16:00 2)"
check "cancellation email content"       'Reason: Private event'        "$(all_mail)"
check "cancellation email sent"          'Your booking has been cancelled' "$(all_mail)"

finish staff

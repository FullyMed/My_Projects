#!/bin/bash
# Bookings: the rules, the four tables, the Dashboard list and cancelling.
# Run by tests/run-tests.sh, which sets up the site and the database it needs.
source "$(dirname "$0")/helpers.sh"

YESTERDAY=$(day "-1 day"); TOMORROW=$(day "+1 day"); D2=$(day "+2 days"); D30=$(day "+30 days"); D31=$(day "+31 days")
account a 'Alice Tester' alice@example.com
account b "Siti Nur'aini" userb@example.com
for u in c d e f g h; do account $u "User $u" user$u@example.com; done

section "Booking validation"
check "booking logged out"               '[401]'                        "$(book nobody $TOMORROW 14:00 16:00 2)"
check "booking bad csrf"                 '[403]'                        "$(post_json a booking.php "{\"name\":\"A\",\"date\":\"$TOMORROW\",\"start\":\"14:00\",\"end\":\"15:00\",\"people\":2,\"csrf_token\":\"bad\"}")"
check "booking past date"                'already passed'        "$(book a $YESTERDAY 14:00 16:00 2)"
check "booking 31 days ahead"            'up to 30 days ahead'     "$(book a $D31 14:00 16:00 2)"
check "booking invalid date"             'date isn'                 "$(book a 2026-02-31 14:00 16:00 2)"
check "booking before open"              'between 12:00 and 22:00'      "$(book a $TOMORROW 11:00 13:00 2)"
check "booking after close"              'between 12:00 and 22:00'      "$(book a $TOMORROW 21:00 23:00 2)"
check "booking end<=start"               'needs to be after the start'       "$(book a $TOMORROW 16:00 15:00 2)"
check "booking 9 people"                 '1 to 8 people'              "$(book a $TOMORROW 14:00 16:00 9)"
check "booking 0 people"                 '1 to 8 people'              "$(book a $TOMORROW 14:00 16:00 0)"
check "booking 2.5 people"               '1 to 8 people'              "$(book a $TOMORROW 14:00 16:00 2.5)"
check "booking bad time"                 'time isn'                 "$(book a $TOMORROW 1400 16:00 2)"
check "booking name with <"              'characters we can'           "$(book a $TOMORROW 14:00 16:00 2 'A<b>')"
check "booking name sent as a list"      'fill in every field'          "$(t=$(tok a); post_json a booking.php "{\"name\":[\"x\"],\"date\":\"$TOMORROW\",\"start\":\"14:00\",\"end\":\"15:00\",\"people\":2,\"csrf_token\":\"$t\"}")"
check "booking name only odd spaces"     'fill in every field'          "$(book a $TOMORROW 14:00 16:00 2 '\u00a0')"
printf '{"name":"Jos\351"}' > "$JAR_DIR/latin1-body"
check "booking body not UTF-8: clean 400" '[400]'                       "$(post_json a booking.php "@$(cd "$JAR_DIR" && (pwd -W 2>/dev/null || pwd))/latin1-body")"
check "booking empty body"               '[400]'                        "$(post_json a booking.php 'nope')"
check "booking 30 days ahead ok"         '[201]'                        "$(book h $D30 12:00 13:00 2)"

section "Booking limits + capacity (4 tables, 3 upcoming per account)"
check "a books 14-16"                    '[201]'                        "$(book a $TOMORROW 14:00 16:00 2 'Alice Tester')"
check "confirmation emailed"             '"emailSent":true'             "$(book a $TOMORROW 18:00 19:00 8)"
check "a overlaps self"                  'already have a booking'       "$(book a $TOMORROW 15:00 17:00 2)"
check "a exact duplicate"                'already have a booking'       "$(book a $TOMORROW 14:00 16:00 2)"
check "a 3rd upcoming ok"                '[201]'                        "$(book a $D2 12:00 13:00 2)"
check "a 4th upcoming refused"           'the most one account can hold'         "$(book a $D2 14:00 15:00 2)"
check "b books 14-16 (table 2)"          '[201]'                        "$(book b $TOMORROW 14:00 16:00 4)"
check "c books 15-17 (table 3)"          '[201]'                        "$(book c $TOMORROW 15:00 17:00 4)"
check "d books 13-14:30 (table 4)"       '[201]'                        "$(book d $TOMORROW 13:00 14:30 4)"
check "e 14-15 ok (only 3 in use)"       '[201]'                        "$(book e $TOMORROW 14:00 15:00 2)"
check "e 15:30-16 ok (table 4)"          '[201]'                        "$(book e $TOMORROW 15:30 16:00 2)"
check "f 15:45-16 full (4 in use)"       'All 4 tables are taken'      "$(book f $TOMORROW 15:45 16:00 2)"
check "f 12-14 ok"                       '[201]'                        "$(book f $TOMORROW 12:00 14:00 2)"
check "g 19-22 ok (back-to-back)"        '[201]'                        "$(book g $TOMORROW 19:00 22:00 8)"

section "Free tables per hour"
free() { post_json $1 availability.php "{\"date\":\"$2\"}"; }
hour() { grep -oE "\{\"start\":\"$1\"[^}]*\}" <<< "$2"; }
DAY5=$(day "+5 days")
check "needs a login"                    '[401]'                        "$(free nobody $DAY5)"
check "bad date refused"                 '[400]'                        "$(free a 2026-02-31)"
check "date sent as an array: clean 400" '[400]'                        "$(post_json a availability.php '{"date":["x"]}')"
check "yesterday refused"                '[400]'                        "$(free a $(day "-1 day"))"
check "31 days ahead refused"            '[400]'                        "$(free a $(day "+31 days"))"
R=$(free a $DAY5)
check_is "ten opening hours"             10                             "$(grep -o '"start"' <<< "$R" | wc -l | tr -d ' ')"
check "an empty day has 4 free"          '"end":"13:00","free":4,"yours":false,"past":false' "$(hour 12:00 "$R")"
$DB "INSERT INTO bookings (name,email,date,start_time,end_time,people,status) VALUES
  ('B','userb@example.com','$DAY5','14:30','15:30',2,'active'), ('F','userf@example.com','$DAY5','15:00','16:00',2,'active'),
  ('A','alice@example.com','$DAY5','18:00','19:00',2,'active'), ('F','userf@example.com','$DAY5','20:00','21:00',2,'cancelled_by_cafe')"
R=$(free a $DAY5)
check "a booking takes a table"          '"free":3'                     "$(hour 14:00 "$R")"
check "two at once take two"             '"free":2'                     "$(hour 15:00 "$R")"
check "the next hour is free again"      '"free":4'                     "$(hour 16:00 "$R")"
check "your own booking is marked"       '"yours":true'                 "$(hour 18:00 "$R")"
check "someone else's isn't"             '"yours":false'                "$(hour 14:00 "$R")"
check "a cancelled booking frees it"     '"free":4'                     "$(hour 20:00 "$R")"
check_not "nobody's email is shown"      '@'                            "$R"
$DB "DELETE FROM bookings WHERE date = '$DAY5'"

section "Dashboard bookings + self-cancel"
GB=$(post_form a get_bookings.php)
check "get bookings"                     '"remaining_cancels":2'        "$GB"
check "times are HH:MM"                  '"start_time":"14:00"'         "$GB"
check "status included"                  '"status":"active"'            "$GB"
A1=$($DB "SELECT id FROM bookings WHERE email='alice@example.com' ORDER BY date, start_time LIMIT 1")
A2=$($DB "SELECT id FROM bookings WHERE email='alice@example.com' ORDER BY date, start_time LIMIT 1 OFFSET 1")
BID=$($DB "SELECT id FROM bookings WHERE email='userb@example.com' LIMIT 1")
check "cancel someone else's"            '[404]'                        "$(self_cancel a $BID)"
check "cancel without csrf"              '[403]'                        "$(post_json a cancel_booking.php "{\"id\":$A1}")"
check "cancel bad id"                    '[400]'                        "$(self_cancel a abc)"
check "cancel #1"                        '"remaining_cancels":1'        "$(self_cancel a $A1)"
check "cancel same again"                '[404]'                        "$(self_cancel a $A1)"
check "cancel #2"                        '"remaining_cancels":0'        "$(self_cancel a $A2)"
book a $TOMORROW 20:00 21:00 2 >/dev/null
A3=$($DB "SELECT id FROM bookings WHERE email='alice@example.com' AND start_time='20:00:00'")
check "monthly cancel limit"             'cancellations for this month'   "$(self_cancel a $A3)"
check "cancellations logged"             '2'                            "$($DB "SELECT COUNT(*) FROM cancellations WHERE email='alice@example.com'")"
$DB "INSERT INTO bookings (name,email,date,start_time,end_time,people,status) VALUES ('Old','userb@example.com','$YESTERDAY','14:00','16:00',2,'active')"
OLD=$($DB "SELECT id FROM bookings WHERE date='$YESTERDAY'")
check "history includes past"            "\"date\":\"$YESTERDAY\""      "$(post_form b get_bookings.php)"
check "can't cancel past booking"        'already started'              "$(self_cancel b $OLD)"

section "Emails"
check "booking confirmation sent"        'Booking confirmed'            "$(all_mail)"

finish bookings

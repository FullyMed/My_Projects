#!/usr/bin/env bash
# Prambanan Batik regression checks.
#
#   bash prambanan_batik_checks.sh        (Git Bash on Windows, or any Linux shell)
#
# The database server must be running; Apache isn't needed. The script does the rest: it makes a
# throwaway database from schema.sql and seed.sql, a database user that can only touch that
# database, a random admin account and two PHP servers (one with the database "down"), and removes
# all of it at the end. Your own database is never opened. It takes about a minute.
# Expect "RESULT: <n> passed, 0 failed"; the exit code is 1 when anything failed.
#
# Settings, all optional (the defaults fit the XAMPP setup in README.md):
#   DB_PORT            the database port (from .env, else 3306)
#   TEST_DB_ROOT       an account that may create databases and users (root)
#   TEST_DB_ROOT_PW    its password (empty)
#   TEST_DB_NAME       the throwaway database; must end in _test (prambanan_batik_test)
#   TEST_PORT          the first of two free ports for the PHP servers (8192)
#   PHP_BIN, PHP_ARGS, MYSQL_BIN   which php and mysql to use
#
# Some checks match exact page wording, so update them when the copy changes.

P="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$P" || exit 1

find_tool() { command -v "$1" 2>/dev/null || { [ -x "$2" ] && echo "$2"; }; }
PHP_BIN="${PHP_BIN:-$(find_tool php /c/xampp/php/php.exe)}"
MYSQL_BIN="${MYSQL_BIN:-$(find_tool mysql /c/xampp/mysql/bin/mysql.exe)}"
[ -n "$PHP_BIN" ] && [ -n "$MYSQL_BIN" ] || { echo "Can't find php and mysql. Set PHP_BIN and MYSQL_BIN."; exit 1; }

[ -f .env ] && ENV_PORT="$(sed -n 's/^DB_PORT=//p' .env | tr -d '\r')"
export DB_PORT="${DB_PORT:-${ENV_PORT:-3306}}"
ROOT="${TEST_DB_ROOT:-root}"
DB="${TEST_DB_NAME:-prambanan_batik_test}"
case "$DB" in *_test) ;; *) echo "TEST_DB_NAME must end in _test, so a real database can't be dropped."; exit 1 ;; esac
case "$DB" in *[!a-zA-Z0-9_]*) echo "TEST_DB_NAME may only have letters, digits and _."; exit 1 ;; esac
PORT="${TEST_PORT:-8192}"
B="http://localhost:$PORT"
N="http://localhost:$((PORT + 1))"
UA="Mozilla/5.0 (checks)"

secret() { od -An -N12 -tx1 /dev/urandom | tr -d ' \n'; }
DBUSER="pbt_$(secret | cut -c1-10)"
DBPW="$(secret)"
AEMAIL="checks@example.com"
APW="$(secret)"

W="$(mktemp -d)"
S="$W"; command -v cygpath >/dev/null && S="$(cygpath -m "$W")"
J="$S/jar.txt"
LOG="$S/php.log"
: > "$LOG"

MYSQL_PWD="${TEST_DB_ROOT_PW:-}" "$MYSQL_BIN" -h 127.0.0.1 -P "$DB_PORT" -u "$ROOT" --default-character-set=utf8mb4 -e "
  DROP DATABASE IF EXISTS $DB;
  CREATE DATABASE $DB CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  CREATE USER '$DBUSER'@'localhost' IDENTIFIED BY '$DBPW';
  CREATE USER '$DBUSER'@'127.0.0.1' IDENTIFIED BY '$DBPW';
  GRANT ALL ON $DB.* TO '$DBUSER'@'localhost';
  GRANT ALL ON $DB.* TO '$DBUSER'@'127.0.0.1';" || { echo "Can't set up the test database. Is the database server running on port $DB_PORT?"; rm -rf "$W"; exit 1; }

cleanup() {
  kill $PIDS 2>/dev/null
  wait $PIDS 2>/dev/null
  MYSQL_PWD="${TEST_DB_ROOT_PW:-}" "$MYSQL_BIN" -h 127.0.0.1 -P "$DB_PORT" -u "$ROOT" -e "
    DROP DATABASE IF EXISTS $DB; DROP USER IF EXISTS '$DBUSER'@'localhost', '$DBUSER'@'127.0.0.1';"
  rm -rf "$W"
}
PIDS=""
trap cleanup EXIT

SQL() { MYSQL_PWD="$DBPW" "$MYSQL_BIN" -h 127.0.0.1 -P "$DB_PORT" -u "$DBUSER" --default-character-set=utf8mb4 "$DB" -N -e "$1" | tr -d '\r'; }
for f in schema.sql seed.sql; do
  MYSQL_PWD="$DBPW" "$MYSQL_BIN" -h 127.0.0.1 -P "$DB_PORT" -u "$DBUSER" --default-character-set=utf8mb4 "$DB" < "$f" || exit 1
done

export DB_HOST=127.0.0.1 DB_NAME="$DB" DB_USER="$DBUSER" DB_PASSWORD="$DBPW"
serve() { # url, port, database port
  BASE_URL="$1" DB_PORT="$3" "$PHP_BIN" $PHP_ARGS -d error_reporting=-1 -d display_errors=0 -d log_errors=1 -d error_log="$LOG" -S "localhost:$2" >/dev/null 2>&1 &
  PIDS="$PIDS $!"
}
serve "$B" "$PORT" "$DB_PORT"
serve "$N" "$((PORT + 1))" 1
for i in $(seq 50); do curl -s -o /dev/null "$B/robots.php" && curl -s -o /dev/null "$N/robots.php" && break; sleep 0.2; done

PASS=0; FAIL=0
check() { if [ "$2" = "1" ]; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); echo "  FAIL  $1 ${3:+-> $3}"; fi; }
has() { case "$1" in *"$2"*) echo 1 ;; *) echo 0 ;; esac; }
hasnt() { case "$1" in *"$2"*) echo 0 ;; *) echo 1 ;; esac; }
is() { [ "$1" = "$2" ] && echo 1 || echo 0; }
get() { curl -s -b "$J" -c "$J" "$1"; }
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
# Send a form the way a browser does, redirect included. An argument "name=value" is one field.
# Files go through curl's -F.
post() {
  local url="$1" args=() a; shift
  for a in "$@"; do args+=(--data-urlencode "$a"); done
  curl -s -L -b "$J" -c "$J" "$B$url" --data-urlencode "csrf_token=$T" "${args[@]}"
}
upload() { curl -s -L -b "$J" -c "$J" "$B/admin/import_products.php" -F action=import -F "csrf_token=$T" -F "csv_file=@$1;type=text/csv"; }
token() { curl -s -b "$2" -c "$2" "$1" | grep -o 'name="csrf_token" value="[a-f0-9]*"' | head -1 | cut -d'"' -f4; }

echo "== Command line"
R="$(printf '%s\n' short | "$PHP_BIN" $PHP_ARGS admin/create-admin.php "$AEMAIL" 2>&1)"
check "create-admin refuses a short password" $(has "$R" "Use a password of at least 8 characters.")
R="$(printf '%s\n' "$APW" | "$PHP_BIN" $PHP_ARGS admin/create-admin.php "$AEMAIL" 2>&1)"
check "create-admin makes the first admin" $(has "$R" "Admin account created.")
R="$(printf '%s\n' "$APW" | "$PHP_BIN" $PHP_ARGS admin/create-admin.php "$AEMAIL" 2>&1)"
check "create-admin refuses the same address" $(has "$R" "already has an admin account")

echo "== Public pages"
for u in / /products.php "/products.php?category=accessories" "/products.php?category=nope" "/product.php?id=1" /terms.php /privacy.php /sitemap.php /robots.php "/products.php?q[]=x&sort[]=y&category[]=z&motif[]=a&page[]=b" "/?motif[]=x"; do
  check "200 $u" $(is "$(code -g "$B$u")" 200)
done
check "404 unknown product" $(is "$(code "$B/product.php?id=999")" 404)
for f in header.php footer.php functions.php motifs.php admin/auth.php admin/layout.php admin/create-admin.php; do
  check "$f shows nothing on its own" $(is "$(code "$B/$f")" 404)
done
H=$(get "$B/")
check "home hero" $(has "$H" "One line of wax")
check "home button" $(has "$H" "See the collection")
check "home section" $(has "$H" "Top-rated batik")
check "no handmade claim" $(hasnt "$H" "made by hand")
check "footer copy" $(has "$H" "check out on Shopee or Tokopedia")
check "nav sentence case" $(has "$H" ">Batik collection</a>")
check "no preview banner when DB up" $(hasnt "$H" "Preview mode")
check "home meta" $(has "$H" "See photos, prices and what other customers thought")
check "home structured data" $(has "$H" '"@type":"WebSite"')
check "home opens on Parang" $(has "$H" 'data-motif="parang"')
HK=$(get "$B/?motif=kawung")
check "home opens on the motif in the link" $(has "$HK" '<html lang="en" data-motif="kawung">')
check "that motif is picked" $(is "$(printf '%s' "$HK" | tr '\n' ' ' | grep -oE '<input[^>]*value="kawung"[^>]*checked' | wc -l | tr -d ' ')" 1)
check "one canonical home page" $(has "$HK" "<link rel=\"canonical\" href=\"$B/\">")
C=$(get "$B/products.php")
check "collection subtitle" $(has "$C" "Everything we sell, highest rated first")
check "all categories option" $(has "$C" ">All categories<")
check "category in filter" $(has "$C" ">Batik Tulis<")
check "search field" $(has "$C" 'type="search" name="q"')
check "filters work without a script" $(has "$C" '>Show</button>')
E=$(get "$B/products.php?category=nope")
check "unknown category message" $(has "$E" "We don't have a category by that name.")
check "unknown category stays out of search engines" $(has "$E" 'content="noindex, follow"')
E=$(get "$B/products.php?category=accessories")
check "category meta" $(has "$E" "Accessories from Prambanan Batik")
check "a real category is indexable" $(hasnt "$E" 'content="noindex')
PR=$(get "$B/product.php?id=1")
check "product name" $(has "$PR" "Parang Sogan Batik Cloth")
check "product description" $(has "$PR" "rows of slanting S-shapes")
check "seed review" $(has "$PR" "The parang lines are crisp")
check "breadcrumb" $(has "$PR" ">Batik collection</a>")
check "reviews heading" $(has "$PR" "Customer reviews")
check "back button" $(has "$PR" "Back to the collection")
check "more batik" $(has "$PR" ">More batik</h2>")
check "four more pieces" $(is "$(printf '%s' "$PR" | grep -c 'class="product-card"')" 4)
check "a product isn't in its own list" $(is "$(printf '%s' "$PR" | grep -cE '<h3><a href="/product.php\?id=1">')" 0)
check "reviewer initial without a script" $(is "$(printf '%s' "$PR" | grep -cE 'reviewer-avatar" aria-hidden="true">[^<]+<')" "$(printf '%s' "$PR" | grep -c 'reviewer-avatar')")
N4=$(get "$B/product.php?id=999")
check "404 heading" $(has "$N4" "Page not found")
check "404 text" $(has "$N4" "The link may be old")
check "404 button" $(has "$N4" "Go to the home page")
TM=$(get "$B/terms.php"); PV=$(get "$B/privacy.php")
check "terms updated date" $(has "$TM" "Last updated: October 2026")
check "terms plain" $(has "$TM" "We don't take orders or payments on this site")
check "privacy updated date" $(has "$PV" "Last updated: December 2026")
check "privacy retention" $(has "$PV" "more than a day old")
check "privacy no public form" $(has "$PV" "You can't post a review on the site yourself")
check "privacy: no cookies for visitors" $(has "$PV" "The pages you visit here don't set any cookies.")
check "no em dash on public pages" $(hasnt "$H$C$PR$N4$TM$PV" "—")
check "motif picker" $(has "$H" ">Four motifs<")
check "motif data for the cloth" $(has "$H" 'id="motif-data"')
check "cloth script on home" $(has "$H" "assets/js/cloth.js")
check "no cloth script on collection" $(hasnt "$C" "assets/js/cloth.js")
check "unesco source on home" $(has "$H" "ich.unesco.org")
MK=$(get "$B/products.php?motif=parang")
check "motif filter title" $(has "$MK" "<title>Parang batik - Prambanan Batik</title>")
check "motif filter heading" $(has "$MK" "<h1>Parang batik</h1>")
check "motif link opens that motif" $(has "$MK" '/?motif=parang#motifs-title')
check "unknown motif ignored" $(has "$(get "$B/products.php?motif=nope")" "<title>Batik collection - Prambanan Batik</title>")
check "motif note on product" $(has "$PR" "The motif: Parang")
check "motif source on product" $(has "$PR" "kratonjogja.id/kagungan-dalem/12-motif-batik-larangan-keraton-yogyakarta/")
check "magnifier toggle on product" $(has "$PR" ' zoom-toggle" aria-pressed="false"')
check "no Google Fonts" $(hasnt "$H$C$PR$N4$TM$PV$(get "$B/admin/login.php")" "fonts.googleapis.com")
SM=$(get "$B/sitemap.php")
check "sitemap lists category pages" $(has "$SM" "/products.php?category=accessories</loc>")
check "sitemap lists motif pages with products" $(has "$SM" "/products.php?motif=parang</loc>")
check "sitemap skips motif pages with no products" $(hasnt "$SM" "/products.php?motif=kawung</loc>")
check "favicon colours" $(has "$(get "$B/assets/favicon/favicon.svg")" 'fill="#141414"')
check "favicon builder refuses the web" $(is "$(code "$B/assets/favicon/favicon-build.php")" 404)
check "social image builder refuses the web" $(is "$(code "$B/assets/images/og-image-build.php")" 404)

echo "== Headers"
HD=$(curl -sI "$B/")
check "public pages set no cookie" $(hasnt "$(printf '%s' "$HD" | tr A-Z a-z)" "set-cookie")
check "public pages can use the back/forward cache" $(hasnt "$HD" "no-store")
check "fonts are self-hosted" $(has "$HD" "font-src 'self'")
check "no inline scripts allowed" $(is "$(printf '%s' "$HD" | grep -i '^content-security-policy' | grep -oE "script-src [^;]*" | grep -c "unsafe-inline")" 0)
# The one inline script must match the hash in the policy, or browsers drop it.
INLINE=$(printf '%s' "$H" | sed -n 's/.*<script>\(.*\)<\/script>.*/\1/p' | head -1)
HASH=$(printf '%s' "$INLINE" | "$PHP_BIN" $PHP_ARGS -r 'echo base64_encode(hash("sha256", stream_get_contents(STDIN), true));')
check "the inline script matches its hash" $(has "$HD" "'sha256-$HASH'")
HL=$(curl -sI "$B/admin/login.php")
check "admin cookie is for the admin only" $(has "$HL" "path=/admin/")
check "admin cookie is HttpOnly and Lax" $(is "$(printf '%s' "$HL" | grep -i '^set-cookie' | grep -i httponly | grep -ic 'samesite=lax')" 1)
check "admin pages stay out of search engines" $(has "$HL" "noindex")

echo "== Search, sort and filters"
SR=$(get "$B/products.php?q=scarf")
check "search finds a name" $(has "$SR" "Yogyakarta Batik Scarf")
check "search leaves the rest out" $(is "$(printf '%s' "$SR" | grep -c 'class="product-card"')" 1)
check "search page heading" $(has "$SR" "<h1>Search results</h1>")
check "search pages stay out of search engines" $(has "$SR" 'content="noindex, follow"')
check "words in any order" $(has "$(get "$B/products.php?q=SCARF+yogya")" "Yogyakarta Batik Scarf")
check "% isn't a wildcard" $(has "$(get "$B/products.php?q=%25")" "Nothing matches that")
check "search text is escaped" $(hasnt "$(get "$B/products.php?q=%3Cscript%3Ealert(1)%3C/script%3E")" "<script>alert(1)")
check "quotes in a search" $(is "$(code "$B/products.php?q=%27%22%5C%7C")" 200)
check "broken characters in a search" $(is "$(code "$B/products.php?q=%FF%FE")" 200)
first_price() { printf '%s' "$1" | grep -o 'class="price">[^<]*' | head -1 | sed 's/.*Rp //'; }
low=$(SQL "SELECT REPLACE(FORMAT(MIN(price_display),0),',','.') FROM products")
high=$(SQL "SELECT REPLACE(FORMAT(MAX(price_display),0),',','.') FROM products")
check "lowest price first" $(is "$(first_price "$(get "$B/products.php?sort=price-low")")" "$low")
check "highest price first" $(is "$(first_price "$(get "$B/products.php?sort=price-high")")" "$high")
check "sorting keeps one canonical page" $(has "$(get "$B/products.php?sort=price-low")" "<link rel=\"canonical\" href=\"$B/products.php\">")

echo "== Preview mode (database down)"
D=$(curl -s "$N/")
check "preview banner text" $(has "$D" "Preview mode: we can't load our products right now, so these are sample items.")
D=$(curl -s "$N/product.php?id=4")
check "sample product" $(has "$D" "Long-Sleeve Batik Shirt")
check "sample review" $(has "$D" "Bought it as a gift for my mother")
check "samples have more batik too" $(has "$D" ">More batik</h2>")
check "no structured data on samples" $(hasnt "$D" "application/ld+json")
check "sample category" $(has "$(curl -s "$N/products.php?category=batik-tulis")" "Hand-Drawn Batik Tulis")
check "sample search" $(is "$(curl -s "$N/products.php?q=scarf" | grep -c 'class="product-card"')" 1)
for u in / "/product.php?id=4" "/product.php?id=57" /sitemap.php /admin/login.php /admin/index.php; do
  check "database down: $u is 503" $(is "$(code "$N$u")" 503)
done
check "database down: terms still 200" $(is "$(code "$N/terms.php")" 200)
check "database down: buy link goes back to the product" $(has "$(curl -s -o /dev/null -w '%{redirect_url}' "$N/go.php?id=1&platform=shopee")" "/product.php?id=1")

echo "== Buy links"
SQL "UPDATE products SET buy_link_shopee='https://shopee.example/p1?a=1&b=2', buy_link_tokopedia=NULL, buy_link_other=NULL WHERE id=1"
go() { curl -s -o /dev/null -w '%{redirect_url}' -A "$UA" "$@"; }
clicks() { SQL "SELECT COUNT(*) FROM outbound_clicks"; }
check "goes to the store" $(is "$(go -e "$B/product.php?id=1" "$B/go.php?id=1&platform=shopee")" "https://shopee.example/p1?a=1&b=2")
check "the click is counted, with the page it came from" $(is "$(SQL "SELECT CONCAT(platform,' ',referrer) FROM outbound_clicks")" "shopee $B/product.php?id=1")
go "$B/go.php?id=1&platform=shopee" >/dev/null
check "a double click counts once" $(is "$(clicks)" 1)
SQL "DELETE FROM outbound_clicks"
curl -s -o /dev/null -A "Googlebot/2.1" "$B/go.php?id=1&platform=shopee"
curl -s -o /dev/null -A "$UA" -H "Sec-Purpose: prefetch" "$B/go.php?id=1&platform=shopee"
curl -s -I -o /dev/null -A "$UA" "$B/go.php?id=1&platform=shopee"
check "crawlers, prefetches and HEAD aren't counted" $(is "$(clicks)" 0)
check "an unknown store falls back to a real one" $(has "$(go "$B/go.php?id=1&platform=nope")" "https://shopee.example/p1")
check "an array as platform" $(has "$(go -g "$B/go.php?id=1&platform[]=x")" "https://shopee.example/p1")
check "a broken referrer still goes to the store" $(has "$(go -e $'http://x/\xff' "$B/go.php?id=1&platform=shopee")" "https://shopee.example/p1")
check "no product goes to the collection" $(has "$(go "$B/go.php")" "/products.php")
check "buy buttons send the page they're on" $(is "$(get "$B/product.php?id=1" | grep 'go.php?id=1' | grep -c noreferrer)" 0)

echo "== Login"
check "admin pages ask you to log in" $(is "$(code "$B/admin/index.php")" 302)
for p in products product_edit product_images categories reviews review_edit admins import_products export_products; do
  check "$p.php asks you to log in" $(has "$(curl -s -o /dev/null -w '%{http_code} %{redirect_url}' "$B/admin/$p.php")" "302 $B/admin/login.php")
done
get "$B/admin/reviews.php?rating=5" >/dev/null
T=$(token "$B/admin/login.php" "$J")
R=$(post /admin/login.php "email=$AEMAIL" "password=wrong")
check "wrong password" $(has "$R" "That email address and password don&#039;t match.")
check "login button" $(has "$R" ">Log in<")
KEEP="$T"; T=bad
check "login with a bad token" $(has "$(post /admin/login.php "email=$AEMAIL" "password=x")" "Your session expired. Try logging in again.")
T="$KEEP"
R=$(curl -s -o /dev/null -w '%{redirect_url}' -b "$J" -c "$J" "$B/admin/login.php" --data-urlencode "email=$AEMAIL" --data-urlencode "password=$APW" --data-urlencode "csrf_token=$T")
check "login goes on to the page you wanted" $(is "$R" "$B/admin/reviews.php?rating=5")
T=$(token "$B/admin/index.php" "$J")
DSH=$(get "$B/admin/index.php")
check "dashboard" $(has "$DSH" "Buy-button clicks in the last 30 days")
check "dashboard: most clicked" $(has "$DSH" "Clicks to a store")
check "dashboard: needs attention" $(has "$DSH" "Needs attention")
check "log out button" $(has "$DSH" ">Log out</button>")
check "admin panel case" $(has "$DSH" ">Admin panel<")
get "$B/admin/logout.php" >/dev/null
check "a link can't log you out" $(is "$(code -b "$J" "$B/admin/index.php")" 200)

J3="$S/jar3.txt"
T3=$(token "$B/admin/login.php" "$J3")
for i in 1 2 3 4 5; do curl -s -o /dev/null -b "$J3" -c "$J3" "$B/admin/login.php" --data-urlencode "email=$AEMAIL" --data-urlencode "password=no$i" --data-urlencode "csrf_token=$T3"; done
R=$(curl -s -b "$J3" -c "$J3" "$B/admin/login.php" --data-urlencode "email=$AEMAIL" --data-urlencode "password=$APW" --data-urlencode "csrf_token=$T3")
check "five wrong passwords lock the login" $(has "$R" "Too many failed attempts.")
SQL "UPDATE login_attempts SET attempted_at = NOW() - INTERVAL 2 DAY"
curl -s -o /dev/null "$B/admin/login.php"
check "old failed logins are removed" $(is "$(SQL "SELECT COUNT(*) FROM login_attempts")" 0)

echo "== Products"
KEEP="$T"; T=bad
check "bad token message" $(has "$(post /admin/products.php action=delete id=1)" "Your session expired. Reload the page and try again.")
T="$KEEP"
PE=(action=create "name=Test Cloth" category_id=1)
R=$(post /admin/product_edit.php "${PE[@]}" sku=TST-1 price_display=abc)
check "price message" $(has "$R" "Enter the price in rupiah as digits only")
check "a failed form keeps what you typed" $(has "$R" 'value="Test Cloth"')
check "350.000 refused in the form" $(has "$(post /admin/product_edit.php "${PE[@]}" sku=TST-1 price_display=350.000)" "write 350000, not 350.000")
check "duplicate SKU message" $(has "$(post /admin/product_edit.php "${PE[@]}" sku=prmb-001 price_display=1000)" "Another product already uses this SKU.")
check "duplicate slug message" $(has "$(post /admin/product_edit.php "${PE[@]}" sku=TST-1 "slug=$(SQL "SELECT slug FROM products WHERE id=1")" price_display=1000)" "Another product already uses the slug")
check "javascript: buy link refused" $(has "$(post /admin/product_edit.php "${PE[@]}" sku=TST-1 price_display=1 "buy_link_other=javascript:alert(1)")" "Buy links must be full web addresses")
R=$(post /admin/product_edit.php "${PE[@]}" sku=TST-1 price_display=1000)
check "created, and on to its photos" $(has "$R" "Product created. Add its first photo here.")
PID=$(SQL "SELECT id FROM products WHERE sku='TST-1'")
R=$(post "/admin/product_edit.php?id=$PID" action=update "name=Test Cloth" sku=TST-1 category_id=1 price_display=2000)
check "saved message" $(has "$R" "Product saved.")
check "price shown without decimals" $(has "$R" 'value="2000"')
check "the message shows once" $(hasnt "$(get "$B/admin/product_edit.php?id=$PID")" "Product saved.")
check "saving answers with a redirect" $(is "$(curl -s -o /dev/null -w '%{http_code}' -b "$J" "$B/admin/product_edit.php?id=$PID" --data-urlencode "csrf_token=$T" -d "action=update&name=Test+Cloth&sku=TST-1&category_id=1&price_display=2000")" 303)
get "$B/admin/index.php" >/dev/null
check "unknown product goes back to the list" $(has "$(curl -s -L -b "$J" -c "$J" "$B/admin/product_edit.php?id=99999")" "find that product. It may already be deleted.")
PL=$(get "$B/admin/products.php?q=tst-1")
check "product search by SKU" $(is "$(printf '%s' "$PL" | grep -c 'class="product-cell"')" 1)
check "missing photo flag" $(has "$PL" '>No photo</span>')
check "missing photo filter" $(has "$(get "$B/admin/products.php?missing=photo")" "Test Cloth")
check "delete asks first, and says what goes" $(has "$PL" 'data-confirm="Delete Test Cloth? Its photos, reviews and click history go too.')
check "a new product has no reviews yet" $(has "$(get "$B/product.php?id=$PID")" "No reviews yet")

echo "== Photos"
IM="/admin/product_images.php?product_id=$PID"
check "photo address message" $(has "$(post "$IM" action=upload image_url=ftp://x)" "address must start with https://.")
check "http:// photo refused" $(has "$(post "$IM" action=upload image_url=http://x.test/a.jpg)" "address must start with https://.")
check "photo added" $(has "$(post "$IM" action=upload image_url=https://x.test/a.jpg "alt_text=First")" "Photo added.")
post "$IM" action=upload image_url=https://x.test/b.jpg >/dev/null
post "$IM" action=upload image_url=https://x.test/c.jpg >/dev/null
check "same photo twice refused" $(has "$(post "$IM" action=upload image_url=https://x.test/a.jpg)" "This product already has that photo.")
order() { SQL "SELECT GROUP_CONCAT(SUBSTRING(image_url, 16, 1) ORDER BY sort_order, id SEPARATOR '') FROM product_images WHERE product_id=$PID"; }
photo() { SQL "SELECT id FROM product_images WHERE product_id=$PID AND image_url LIKE '%/$1.jpg'"; }
check "new photos go last" $(is "$(order)" abc)
post "$IM" action=main "id=$(photo c)" >/dev/null
check "make main" $(is "$(order)" cab)
post "$IM" action=earlier "id=$(photo b)" >/dev/null
check "move earlier" $(is "$(order)" cba)
post "$IM" action=describe "id=$(photo b)" "alt_text=Folded cloth" >/dev/null
check "describe a photo" $(is "$(SQL "SELECT alt_text FROM product_images WHERE id=$(photo b)")" "Folded cloth")
check "delete a photo" $(has "$(post "$IM" action=delete "id=$(photo b)")" "Photo deleted.")
OTHER=$(SQL "SELECT id FROM product_images WHERE product_id<>$PID LIMIT 1")
check "another product's photo is safe" $(has "$(post "$IM" action=delete "id=$OTHER")" "find that photo.")
check "main photo loads first on the product page" $(has "$(get "$B/product.php?id=$PID")" 'src="https://x.test/c.jpg"')
check "photos without a product" $(has "$(curl -s -L -b "$J" -c "$J" "$B/admin/product_images.php")" "Pick a product first")

echo "== Categories"
R=$(post /admin/categories.php action=create "name=Test Category" "description=Cloth for testing.")
check "category created" $(has "$R" "Category created.")
CID=$(SQL "SELECT id FROM categories WHERE name='Test Category'")
SQL "UPDATE products SET category_id=$CID WHERE id=$PID"
R=$(get "$B/products.php?category=test-category")
check "the shop shows a category's description" $(has "$R" "Cloth for testing.</p>")
R=$(post "/admin/categories.php?edit=$CID" action=update "name=Test Category 2" "slug=test-category")
check "category saved" $(has "$R" "Category saved.")
check "the edit form closes after saving" $(has "$R" ">New category</h2>")
R=$(post /admin/categories.php action=create name=accessories "description=keep me")
check "duplicate category name" $(has "$R" "Another category already uses that name.")
check "failed category keeps the text" $(has "$R" "keep me</textarea>")
check "category delete message" $(has "$(post /admin/categories.php action=delete "id=$CID")" "Category deleted. 1 product now has no category.")
check "missing category" $(has "$(post /admin/categories.php action=delete id=99999)" "find that category. It may already be deleted.")

echo "== Reviews"
RE=(action=create "product_id=$PID")
check "review email message" $(has "$(post /admin/review_edit.php "${RE[@]}" rating=4 reviewer_email=nope)" "The reviewer&#039;s email address doesn&#039;t look right.")
check "review product/rating message" $(has "$(post /admin/review_edit.php action=create product_id=0 rating=4)" "Pick a product and a rating from 1 to 5.")
check "a date in the future refused" $(has "$(post /admin/review_edit.php "${RE[@]}" rating=4 review_date=2999-01-01)" "not later than today")
check "an impossible date refused" $(has "$(post /admin/review_edit.php "${RE[@]}" rating=4 review_date=2024-02-31)" "The date must be a real one")
check "long names say so" $(has "$(post /admin/review_edit.php "${RE[@]}" rating=4 "reviewer_name=$(printf 'x%.0s' $(seq 256))")" "255 characters or fewer")
check "review added" $(has "$(post /admin/review_edit.php "${RE[@]}" rating=4 reviewer_name=Sari review_date=2024-05-06)" "Review added.")
post /admin/review_edit.php "${RE[@]}" rating=1 >/dev/null
rating() { SQL "SELECT CONCAT(rating_avg,'/',rating_count) FROM products WHERE id=$PID"; }
check "rating recalculated" $(is "$(rating)" "2.50/2")
RID=$(SQL "SELECT id FROM reviews WHERE reviewer_name='Sari'")
check "review date kept" $(is "$(SQL "SELECT DATE(created_at) FROM reviews WHERE id=$RID")" 2024-05-06)
written=$(SQL "SELECT created_at FROM reviews WHERE id=$RID")
R=$(post "/admin/review_edit.php?id=$RID" action=update "product_id=$PID" rating=5 reviewer_name=Sari review_date=2024-05-06)
check "review saved" $(has "$R" "Review saved.")
check "saving keeps the date" $(is "$(SQL "SELECT created_at FROM reviews WHERE id=$RID")" "$written")
check "filter reviews by product and rating" $(is "$(get "$B/admin/reviews.php?product=$PID&rating=5" | grep -c 'class="review-card"')" 1)
check "review deleted" $(has "$(post /admin/reviews.php action=delete "id=$RID")" "Review deleted.")
check "rating recalculated after a delete" $(is "$(rating)" "1.00/1")
check "missing review" $(has "$(post /admin/reviews.php action=delete id=99999)" "find that review. It may already be deleted.")
SQL "INSERT INTO products (sku, slug, name, price_display, rating_count) VALUES ('TST-6','tst-6','Time Cloth',1000,2)"
TID=$(SQL "SELECT id FROM products WHERE sku='TST-6'")
SQL "INSERT INTO reviews (product_id, rating, reviewer_name, created_at) VALUES ($TID, 5, 'TST time', NOW() - INTERVAL 2 HOUR)"
SQL "UPDATE reviews SET reviewer_name='' WHERE product_id=$PID"
R=$(get "$B/product.php?id=$TID")
check "note when there are more reviews" $(has "$R" "These are the newest 1 of 2 reviews.")
post /admin/review_edit.php action=create "product_id=$TID" rating=5 >/dev/null
check "review age ignores the server's time zone" $(has "$(get "$B/product.php?id=$TID")" "just now")
check "a review without a name" $(has "$(get "$B/product.php?id=$PID")" "Anonymous")

echo "== CSV import and export"
printf 'SKU,Name,Price,Description,Category_ID,Image_URL\nTST-2,Good Row,100000,,1,\nTST-3,Bad Price,350.000,,1,\nTST-4,Too,Many,Cols,1,x,y\nTST-5,Bad Cat,1000,,999,\n,,,,,\n' > "$S/i.csv"
R=$(upload "$S/i.csv")
check "import partial message" $(has "$R" "Import finished, but we skipped some rows. The list below says why.")
check "import price row" $(has "$R" "isn&#039;t a plain number. Write it as digits only, like 350000.")
check "import column row" $(has "$R" "Row 4 has 7 columns, but the header row has 6.")
check "import category row" $(has "$R" "there&#039;s no category with ID &quot;999&quot;.")
check "import skipped heading" $(has "$R" "Skipped rows")
check "import counts" $(is "$(printf '%s' "$R" | grep -o 'report-number">[0-9]*' | grep -o '[0-9]*$' | tr '\n' ' ')" "1 0 3 ")
check "reloading doesn't import again" $(hasnt "$(get "$B/admin/import_products.php")" "Import summary")
printf 'foo,bar\n1,2\n' > "$S/b.csv"
R=$(upload "$S/b.csv")
check "import missing headers" $(has "$R" "The first row of the CSV is missing these columns: sku, name, price.")
printf 'sku;name;price;description\nTST-8;Caf\xe9 cloth;150000;"Soft; light"\nTST-9;Slash;1000;"Ends with \\"\nTST-10;After;1000;ok\n' > "$S/s.csv"
upload "$S/s.csv" >/dev/null
check "Excel CSV: semicolons, accents, backslash" $(is "$(SQL "SELECT GROUP_CONCAT(HEX(name) ORDER BY id) FROM products WHERE sku IN ('TST-8','TST-9','TST-10')")" "436166C3A920636C6F7468,536C617368,4166746572")
printf 'sku,name,price\rTST-11,Old Mac,1000\rTST-12,Old Mac too,1000\r' > "$S/m.csv"
upload "$S/m.csv" >/dev/null
check "CSV with old Mac line ends" $(is "$(SQL "SELECT COUNT(*) FROM products WHERE sku IN ('TST-11','TST-12')")" 2)
printf 'sku,name,price,category,shopee_link,tokopedia_link\nTST-13,Linked,1000,accessories,https://shopee.example/x,not a link\n' > "$S/l.csv"
R=$(upload "$S/l.csv")
check "import links and category names" $(is "$(SQL "SELECT CONCAT(p.buy_link_shopee,' ',c.name,' ',COALESCE(p.buy_link_tokopedia,'none')) FROM products p JOIN categories c ON c.id=p.category_id WHERE sku='TST-13'")" "https://shopee.example/x Accessories none")
check "import says which link it left out" $(has "$R" "we left out the tokopedia_link.")
SQL "UPDATE products SET name='=1+1', description='-5 degrees, \"quoted\"' WHERE sku='TST-13'"
dump() { SQL "SELECT MD5(GROUP_CONCAT(CONCAT_WS('|', p.sku, p.name, p.price_display, p.description, p.category_id, p.buy_link_shopee, p.buy_link_tokopedia, p.buy_link_other, (SELECT COUNT(*) FROM product_images i WHERE i.product_id=p.id)) ORDER BY p.id SEPARATOR '\n')) FROM products p"; }
before=$(dump)
curl -s -b "$J" "$B/admin/export_products.php" > "$S/e.csv"
check "export disarms formulas" $(is "$(grep -c "TST-13,'=1+1" "$S/e.csv")" 1)
R=$(upload "$S/e.csv")
check "the export imports back" $(has "$R" "Import finished. We saved every row.")
check "and changes nothing" $(is "$(dump)" "$before")

echo "== Admin accounts"
AD=/admin/admins.php
check "short password message" $(has "$(post $AD action=create email=x@y.test password=abc confirm=abc)" "Use a password of at least 8 characters.")
SELF=$(SQL "SELECT id FROM admin_users WHERE email='$AEMAIL'")
R=$(post $AD action=delete "id=$SELF")
check "delete self message" $(has "$R" "You can&#039;t delete your own account.")
check "add admin heading" $(has "$R" "Add an admin")
check "admin created" $(has "$(post $AD action=create email=tst@example.com password=oldpass123 confirm=oldpass123)" "Admin account created.")
J2="$S/jar2.txt"
T2=$(token "$B/admin/login.php" "$J2")
curl -s -o /dev/null -b "$J2" -c "$J2" "$B/admin/login.php" --data-urlencode "email=tst@example.com" --data-urlencode "password=oldpass123" --data-urlencode "csrf_token=$T2"
check "second admin signed in" $(is "$(code -b "$J2" "$B/admin/index.php")" 200)
AID=$(SQL "SELECT id FROM admin_users WHERE email='tst@example.com'")
post $AD action=change_password "id=$AID" new_password=newpass123 confirm_password=newpass123 >/dev/null
check "a password change signs out old sessions" $(is "$(code -b "$J2" "$B/admin/index.php")" 302)
check "changing your own password keeps you signed in" $(has "$(post $AD action=change_password "id=$SELF" "new_password=${APW}x" "confirm_password=${APW}x")" "Password changed.")
check "admin deleted" $(has "$(post $AD action=delete "id=$AID")" "Admin account deleted.")

AP=""
for p in index products product_edit "product_edit.php?id=1" "product_images.php?product_id=1" categories reviews review_edit admins import_products; do
  case "$p" in *.php*) u="$p" ;; *) u="$p.php" ;; esac
  A=$(get "$B/admin/$u"); AP="$AP$A"
  check "admin/$u is whole, with one h1" $(is "$(printf '%s' "$A" | grep -c '<h1')$(has "$A" '</html>')" 11)
done
check "no em dash in admin pages" $(hasnt "$AP" "—")
check "no inline scripts in admin pages" $(is "$(printf '%s' "$AP" | grep -cE '<script>| on(click|submit|change)=')" 0)

check "product deleted" $(has "$(post /admin/products.php action=delete "id=$PID")" "Product deleted.")
check "its photos and reviews went too" $(is "$(SQL "SELECT (SELECT COUNT(*) FROM product_images WHERE product_id=$PID)+(SELECT COUNT(*) FROM reviews WHERE product_id=$PID)")" 0)
check "deleting it again says so" $(has "$(post /admin/products.php action=delete "id=$PID")" "It may already be deleted.")
SQL "RENAME TABLE admin_users TO admin_users_away"
check "an account that can't be checked opens nothing" $(is "$(code -b "$J" "$B/admin/products.php")" 503)
SQL "RENAME TABLE admin_users_away TO admin_users"
check "and works again afterwards" $(is "$(code -b "$J" "$B/admin/products.php")" 200)
R=$(post /admin/logout.php)
check "the button logs you out" $(is "$(code -b "$J" "$B/admin/index.php")" 302)

echo "== An empty shop"
SQL "DELETE FROM products; DELETE FROM categories"
check "collection without products is 200" $(is "$(code "$B/products.php")" 200)
check "home without products is 200" $(is "$(code "$B/")" 200)

PHPLOG=$(grep -E "PHP (Warning|Notice|Deprecated|Fatal|Parse)" "$LOG")
check "no PHP warnings or errors" $(is "$PHPLOG" "") "$(printf '%s' "$PHPLOG" | head -5)"

echo "RESULT: $PASS passed, $FAIL failed"
[ "$FAIL" -eq 0 ]

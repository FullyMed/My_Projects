#!/usr/bin/env bash
# Prambanan Batik regression checks (104 checks). Lived outside the repo until 2026-12-07;
# it now sits in the project folder (it holds no secrets: it reads them from .env).
#
# How to run (Git Bash):
#   1. Start XAMPP MariaDB (port 3307). Apache isn't needed.
#   2. In two other terminals, from the project folder, start two PHP servers:
#        BASE_URL=http://localhost:8092 /c/XAMPP/php/php.exe -d error_reporting=-1 -d display_errors=0 -d log_errors=1 -d error_log="$TMP/strict.log" -S localhost:8092
#        BASE_URL=http://localhost:8093 DB_PORT=1 /c/XAMPP/php/php.exe -S localhost:8093     # DB-down server for preview mode
#   3. bash prambanan_batik_checks.sh   (from the project folder)   → expect "RESULT: 104 passed, 0 failed"
#      Then check that $TMP/strict.log has no PHP warnings. One line is expected: "Failed to create
#      category: ... Duplicate entry 'Accessories'", the app's own log of the duplicate-name check.
# It reads the DB password and the local test admin from the project's .env, creates test
# rows named TST-*, and deletes them again at the end. Some checks match exact page wording,
# so update them if the copy changes.
# Checks for the 2026-10-15 writing pass: every page still works, shows the new wording,
# and the admin messages appear where they should. Strict server :8092, DB-down server :8093.
B=http://localhost:8092
N=http://localhost:8093
S="$(cygpath -m "${TMP:-/tmp}")"
P="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
J="$S/jar.txt"; rm -f "$J"
DBPW=$(grep '^DB_PASSWORD=' "$P/.env" | cut -d= -f2)
AEMAIL=$(grep '^LOCAL_ADMIN_EMAIL=' "$P/.env" | cut -d= -f2)
APW=$(grep '^LOCAL_ADMIN_PASSWORD=' "$P/.env" | cut -d= -f2)
SQL() { /c/XAMPP/mysql/bin/mysql.exe -h 127.0.0.1 -P 3307 -u prambanan_dev -p"$DBPW" prambanan_batik -N -e "$1"; }
PASS=0; FAIL=0
check() { if [ "$2" = "1" ]; then PASS=$((PASS+1)); else FAIL=$((FAIL+1)); echo "  FAIL  $1 ${3:+-> $3}"; fi; }
has() { printf '%s' "$1" | grep -qF -- "$2" && echo 1 || echo 0; }
hasnt() { printf '%s' "$1" | grep -qF -- "$2" && echo 0 || echo 1; }
get() { curl -s -b "$J" -c "$J" "$1"; }
code() { curl -s -o /dev/null -w '%{http_code}' "$1"; }
tok() { get "$B$1" | grep -o 'name="csrf_token" value="[a-f0-9]*"' | head -1 | cut -d'"' -f4; }
post() { curl -s -b "$J" -c "$J" "$B$1" "${@:2}"; }

SQL "DELETE FROM login_attempts"

echo "== Public pages"
for u in / /products.php "/products.php?category=accessories" "/products.php?category=nope" /product.php?id=1 /terms.php /privacy.php /sitemap.php /robots.php; do
  check "200 $u" $(has "$(code "$B$u")" 200)
done
check "404 unknown product" $(has "$(code "$B/product.php?id=999")" 404)
H=$(get "$B/")
check "home hero" $(has "$H" "One line of wax")
check "home button" $(has "$H" "See the collection")
check "home section" $(has "$H" "Top-rated batik")
check "no handmade claim" $(hasnt "$H" "made by hand")
check "footer copy" $(has "$H" "check out on Shopee or Tokopedia")
check "nav sentence case" $(has "$H" ">Batik collection</a>")
check "no preview banner when DB up" $(hasnt "$H" "Preview mode")
check "home meta" $(has "$H" "See photos, prices and what other customers thought")
C=$(get "$B/products.php")
check "collection subtitle" $(has "$C" "Everything we sell, highest rated first")
check "all categories option" $(has "$C" ">All categories<")
check "renamed category in filter" $(has "$C" ">Batik Tulis<" || true)
E=$(get "$B/products.php?category=nope")
check "unknown category message" $(has "$E" "We don't have a category by that name." )
E=$(get "$B/products.php?category=accessories")
check "category meta" $(has "$E" "Accessories from Prambanan Batik")
PR=$(get "$B/product.php?id=1")
check "renamed sample product" $(has "$PR" "Parang Sogan Batik Cloth")
check "new description" $(has "$PR" "rows of slanting S-shapes")
check "seed review" $(has "$PR" "The parang lines are crisp")
check "breadcrumb" $(has "$PR" ">Batik collection</a>")
check "reviews heading" $(has "$PR" "Customer reviews")
check "back button" $(has "$PR" "Back to the collection")
N4=$(get "$B/product.php?id=999")
check "404 heading" $(has "$N4" "Page not found")
check "404 text" $(has "$N4" "The link may be old")
check "404 button" $(has "$N4" "Go to the home page")
T=$(get "$B/terms.php"); PV=$(get "$B/privacy.php")
check "terms updated date" $(has "$T" "Last updated: October 2026")
check "terms plain" $(has "$T" "We don't take orders or payments on this site")
check "privacy updated date" $(has "$PV" "Last updated: December 2026")
check "privacy retention" $(has "$PV" "more than a day old")
check "privacy no public form" $(has "$PV" "You can't post a review on the site yourself")
check "no em dash on public pages" $(hasnt "$H$C$PR$N4$T$PV" "—")
# v3.0.0 redesign (2026-12-22): motif picker, cloth, motif filter, motif notes, own font.
check "motif picker" $(has "$H" ">Four motifs<")
check "motif data for the cloth" $(has "$H" 'id="motif-data"')
check "cloth script on home" $(has "$H" "assets/js/cloth.js")
check "no cloth script on collection" $(hasnt "$C" "assets/js/cloth.js")
check "unesco source on home" $(has "$H" "ich.unesco.org")
MK=$(get "$B/products.php?motif=kawung")
check "motif filter title" $(has "$MK" "<title>Kawung batik - Prambanan Batik</title>")
check "motif filter heading" $(has "$MK" "<h1>Kawung batik</h1>")
check "unknown motif ignored" $(has "$(get "$B/products.php?motif=nope")" "<title>Batik collection - Prambanan Batik</title>")
check "motif note on product" $(has "$PR" "The motif: Parang")
check "motif source on product" $(has "$PR" "kratonjogja.id/kagungan-dalem/12-motif-batik-larangan-keraton-yogyakarta/")
check "magnifier toggle on product" $(has "$PR" ' zoom-toggle" aria-pressed="false"')
check "fonts are self-hosted (CSP)" $(curl -sI "$B/" | grep -i "content-security-policy" | grep -qF "font-src 'self'" && echo 1 || echo 0)
check "no Google Fonts on public pages" $(hasnt "$H$C$PR$N4$T$PV" "fonts.googleapis.com")
check "no Google Fonts on admin login" $(hasnt "$(get "$B/admin/login.php")" "fonts.googleapis.com")
# Finishing pass (2026-12-22): category and motif pages in the sitemap, icons in the new colours.
SM=$(get "$B/sitemap.php")
check "sitemap lists category pages" $(has "$SM" "/products.php?category=accessories</loc>")
check "sitemap lists motif pages with products" $(has "$SM" "/products.php?motif=parang</loc>")
check "sitemap skips motif pages with no products" $(hasnt "$SM" "/products.php?motif=kawung</loc>")
check "favicon in the new colours" $(has "$(get "$B/assets/favicon/favicon.svg")" 'fill="#141414"')
check "placeholder in the new colours" $(hasnt "$(get "$B/assets/images/product-placeholder.svg")" "#2a1a0e")
check "favicon builder refuses the web" $(has "$(code "$B/assets/favicon/favicon-build.php")" 404)

echo "== Preview mode (DB down)"
D=$(curl -s "$N/")
check "preview banner text" $(has "$D" "Preview mode: we can't load our products right now, so these are sample items.")
D=$(curl -s "$N/product.php?id=4")
check "preview sample renamed product" $(has "$D" "Long-Sleeve Batik Shirt")
check "preview sample review" $(has "$D" "Bought it as a gift for my mother")
D=$(curl -s "$N/products.php?category=batik-tulis")
check "preview filter on renamed category" $(has "$D" "Hand-Drawn Batik Tulis")
check "admin 503 page" $(has "$(curl -s -o /dev/null -w '%{http_code}' $N/admin/login.php)" 503)

echo "== Admin messages"
T=$(tok /admin/login.php)
R=$(post /admin/login.php --data-urlencode "email=$AEMAIL" --data-urlencode "password=wrong" --data-urlencode "csrf_token=$T")
check "wrong password" $(has "$R" "That email address and password don&#039;t match.")
R=$(post /admin/login.php --data-urlencode "email=$AEMAIL" --data-urlencode "password=x" --data-urlencode "csrf_token=bad")
check "login bad token" $(has "$R" "Your session expired. Try logging in again.")
check "login button" $(has "$R" ">Log in<")
T=$(tok /admin/login.php)
R=$(curl -s -o /dev/null -w '%{redirect_url}' -b "$J" -c "$J" "$B/admin/login.php" --data-urlencode "email=$AEMAIL" --data-urlencode "password=$APW" --data-urlencode "csrf_token=$T")
check "login works" $(has "$R" "/admin/index.php")
DSH=$(get "$B/admin/index.php")
check "dashboard label" $(has "$DSH" "Buy-button clicks")
check "sidebar log out" $(has "$DSH" ">Log out<")
check "admin panel case" $(has "$DSH" ">Admin panel<")

R=$(post /admin/products.php --data-urlencode "action=delete" --data-urlencode "id=1" --data-urlencode "csrf_token=bad")
check "bad token message" $(has "$R" "Your session expired. Reload the page and try again.")

T=$(tok /admin/product_edit.php)
R=$(post /admin/product_edit.php --data-urlencode "action=create" --data-urlencode "name=Test" --data-urlencode "sku=TST-1" --data-urlencode "category_id=1" --data-urlencode "price_display=abc" --data-urlencode "csrf_token=$T")
check "price message" $(has "$R" "Enter the price in rupiah as digits only")
R=$(post /admin/product_edit.php --data-urlencode "action=create" --data-urlencode "name=Test" --data-urlencode "sku=PRMB-001" --data-urlencode "category_id=1" --data-urlencode "price_display=1000" --data-urlencode "csrf_token=$T")
check "duplicate SKU message" $(has "$R" "Another product already uses this SKU.")
R=$(post /admin/product_edit.php --data-urlencode "action=create" --data-urlencode "name=Test Cloth" --data-urlencode "sku=TST-1" --data-urlencode "category_id=1" --data-urlencode "price_display=1000" --data-urlencode "csrf_token=$T" -L)
check "created message" $(has "$R" "Product created. To add photos, open the Products list and click Images.")
PID=$(SQL "SELECT id FROM products WHERE sku='TST-1'")
T=$(tok "/admin/product_edit.php?id=$PID")
R=$(post "/admin/product_edit.php?id=$PID" --data-urlencode "action=update" --data-urlencode "name=Test Cloth" --data-urlencode "sku=TST-1" --data-urlencode "category_id=1" --data-urlencode "price_display=2000" --data-urlencode "csrf_token=$T")
check "saved message" $(has "$R" "Product saved.")
check "save button" $(has "$R" "Save product")

T=$(tok "/admin/product_images.php?product_id=$PID")
R=$(post "/admin/product_images.php?product_id=$PID" --data-urlencode "action=upload" --data-urlencode "image_url=ftp://x" --data-urlencode "csrf_token=$T")
check "image url message" $(has "$R" "The image URL must start with https://.")
R=$(post "/admin/product_images.php?product_id=$PID" --data-urlencode "action=delete" --data-urlencode "id=1" --data-urlencode "csrf_token=$T")
check "image not found message" $(has "$R" "We couldn&#039;t find that image.")
R=$(get "$B/admin/product_images.php")
check "images without product" $(has "$R" "Pick a product first")

T=$(tok /admin/categories.php)
R=$(post /admin/categories.php --data-urlencode "action=create" --data-urlencode "name=Test Category" --data-urlencode "csrf_token=$T")
check "category created" $(has "$R" "Category created.")
CID=$(SQL "SELECT id FROM categories WHERE name='Test Category'")
SQL "UPDATE products SET category_id=$CID WHERE id=$PID"
R=$(post /admin/categories.php --data-urlencode "action=delete" --data-urlencode "id=$CID" --data-urlencode "csrf_token=$T")
check "category delete message" $(has "$R" "Category deleted. 1 product now has no category.")

T=$(tok /admin/review_edit.php)
R=$(post /admin/review_edit.php --data-urlencode "action=create" --data-urlencode "product_id=$PID" --data-urlencode "rating=4" --data-urlencode "reviewer_email=nope" --data-urlencode "csrf_token=$T")
check "review email message" $(has "$R" "The reviewer&#039;s email address doesn&#039;t look right.")
R=$(post /admin/review_edit.php --data-urlencode "action=create" --data-urlencode "product_id=0" --data-urlencode "rating=4" --data-urlencode "csrf_token=$T")
check "review product/rating message" $(has "$R" "Pick a product and a rating from 1 to 5.")

T=$(tok /admin/admins.php)
R=$(post /admin/admins.php --data-urlencode "action=create" --data-urlencode "email=x@y.test" --data-urlencode "password=abc" --data-urlencode "confirm=abc" --data-urlencode "csrf_token=$T")
check "short password message" $(has "$R" "Use a password of at least 8 characters.")
SELF=$(SQL "SELECT id FROM admin_users WHERE email='$AEMAIL'")
R=$(post /admin/admins.php --data-urlencode "action=delete" --data-urlencode "id=$SELF" --data-urlencode "csrf_token=$T")
check "delete self message" $(has "$R" "You can&#039;t delete your own account.")
check "add admin heading" $(has "$R" "Add an admin")

printf 'SKU,Name,Price,Description,Category_ID,Image_URL\nTST-2,Good Row,100000,,1,\nTST-3,Bad Price,350.000,,1,\nTST-4,Too,Many,Cols,1,x,y\nTST-5,Bad Cat,1000,,999,\n' > "$S/i.csv"
T=$(tok /admin/import_products.php)
R=$(post /admin/import_products.php -F "action=import" -F "csrf_token=$T" -F "csv_file=@$S/i.csv;type=text/csv")
check "import partial message" $(has "$R" "Import finished, but we skipped some rows. The list below says why.")
check "import price row" $(has "$R" "isn&#039;t a plain number. Write it as digits only, like 350000.")
check "import column row" $(has "$R" "Row 4 has 7 columns, but the header row has 6.")
check "import category row" $(has "$R" "there&#039;s no category with ID &quot;999&quot;.")
check "import skipped heading" $(has "$R" "Skipped rows")
printf 'foo,bar\n1,2\n' > "$S/b.csv"
T=$(tok /admin/import_products.php)
R=$(post /admin/import_products.php -F "action=import" -F "csrf_token=$T" -F "csv_file=@$S/b.csv;type=text/csv")
check "import missing headers" $(has "$R" "The first row of the CSV is missing these columns: sku, name, price.")
check "no em dash in admin pages" $(hasnt "$DSH$R" "—")

echo "== 2026-12-17 fixes"
check "DB down: home is 503" $(has "$(code $N/)" 503)
check "DB down: sample product is 503" $(has "$(code "$N/product.php?id=4")" 503)
check "DB down: other product is 503, not 404" $(has "$(code "$N/product.php?id=57")" 503)
check "DB down: sitemap is 503" $(has "$(code $N/sitemap.php)" 503)
check "DB down: terms still 200" $(has "$(code $N/terms.php)" 200)
check "structured data on a product" $(has "$PR" '"@type":"Product"')
check "no structured data on samples" $(hasnt "$(curl -s "$N/product.php?id=4")" "application/ld+json")
SQL "INSERT INTO products (sku, slug, name, price_display, rating_count) VALUES ('TST-6','tst-6','Time Cloth',1000,2)"
TID=$(SQL "SELECT id FROM products WHERE sku='TST-6'" | tr -d '\r')
SQL "INSERT INTO reviews (product_id, rating, reviewer_name, created_at) VALUES ($TID, 5, 'TST time', NOW() - INTERVAL 2 HOUR)"
R=$(get "$B/product.php?id=$TID")
check "review age ignores the DB time zone" $(has "$R" "2 hours ago")
check "note when there are more reviews" $(has "$R" "These are the newest 1 of 2 reviews.")
T=$(tok /admin/product_edit.php)
R=$(post /admin/product_edit.php --data-urlencode "action=create" --data-urlencode "name=Dots" --data-urlencode "sku=TST-7" --data-urlencode "category_id=1" --data-urlencode "price_display=350.000" --data-urlencode "csrf_token=$T")
check "350.000 refused in the form" $(has "$R" "write 350000, not 350.000")
printf 'sku;name;price;description\nTST-8;Caf\xe9 cloth;150000;"Soft; light"\nTST-9;Slash;1000;"Ends with \\"\nTST-10;After;1000;ok\n' > "$S/s.csv"
R=$(post /admin/import_products.php -F "action=import" -F "csrf_token=$T" -F "csv_file=@$S/s.csv;type=text/csv")
check "Excel CSV: semicolons, accents, backslash" $(has "$(SQL "SELECT GROUP_CONCAT(HEX(name) ORDER BY id) FROM products WHERE sku IN ('TST-8','TST-9','TST-10')")" "436166C3A920636C6F7468,536C617368,4166746572")
R=$(post /admin/categories.php --data-urlencode "action=delete" --data-urlencode "id=99999" --data-urlencode "csrf_token=$T")
check "missing category" $(has "$R" "find that category. It may already be deleted.")
R=$(post /admin/reviews.php --data-urlencode "action=delete" --data-urlencode "id=99999" --data-urlencode "csrf_token=$T")
check "missing review" $(has "$R" "find that review. It may already be deleted.")
R=$(post /admin/categories.php --data-urlencode "action=create" --data-urlencode "name=Accessories" --data-urlencode "description=keep me" --data-urlencode "csrf_token=$T")
check "failed category keeps the text" $(has "$R" "keep me</textarea>")
R=$(post /admin/admins.php --data-urlencode "action=create" --data-urlencode "email=tst@example.com" --data-urlencode "password=oldpass123" --data-urlencode "confirm=oldpass123" --data-urlencode "csrf_token=$T")
J2="$S/jar2.txt"; rm -f "$J2"
T2=$(curl -s -b "$J2" -c "$J2" "$B/admin/login.php" | grep -o 'name="csrf_token" value="[a-f0-9]*"' | cut -d'"' -f4)
curl -s -o /dev/null -b "$J2" -c "$J2" "$B/admin/login.php" --data-urlencode "email=tst@example.com" --data-urlencode "password=oldpass123" --data-urlencode "csrf_token=$T2"
check "second admin signed in" $(has "$(curl -s -o /dev/null -w '%{http_code}' -b "$J2" "$B/admin/index.php")" 200)
AID=$(SQL "SELECT id FROM admin_users WHERE email='tst@example.com'" | tr -d '\r')
R=$(post /admin/admins.php --data-urlencode "action=change_password" --data-urlencode "id=$AID" --data-urlencode "new_password=newpass123" --data-urlencode "confirm_password=newpass123" --data-urlencode "csrf_token=$T")
check "a password change signs out old sessions" $(has "$(curl -s -o /dev/null -w '%{http_code}' -b "$J2" "$B/admin/index.php")" 302)
SQL "DELETE FROM admin_users WHERE email='tst@example.com'"

echo "== Login lockout cleanup"
SQL "INSERT INTO login_attempts (ip_address, attempted_at) VALUES ('203.0.113.9', DATE_SUB(NOW(), INTERVAL 2 DAY))"
curl -s -o /dev/null "$B/admin/login.php"
check "old login_attempts pruned on login page view" $(has "$(SQL "SELECT COUNT(*) FROM login_attempts WHERE ip_address='203.0.113.9'")" 0)

SQL "DELETE FROM products WHERE sku LIKE 'TST-%'; DELETE FROM login_attempts; DELETE FROM outbound_clicks;"
echo "RESULT: $PASS passed, $FAIL failed"

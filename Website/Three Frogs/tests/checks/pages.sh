#!/bin/bash
# Pages and server config: headers, blocked files, what every page has to carry.
# Run by tests/run-tests.sh, which sets up the site and the database it needs.
source "$(dirname "$0")/helpers.sh"

PAGES="index Booking Collection Dashboard Login Signup About Forgot-password Terms-of-Use Privacy-Policy Staff Verify-email 404"
declare -A HTML
for page in $PAGES; do HTML[$page]=$(curl -s "$BASE/$page.html"); done

section "Server config"
H=$(curl -sI "$BASE/")
check     "CSP: scripts from self only"      "script-src 'self';"           "$H"
check_not "CSP: no other site allowed"       "https://"                     "$(grep -i '^content-security-policy' <<< "$H")"
check     "404 page under a nested path"     "Page Not Found"               "$(curl -s "$BASE/no/such/page")"
check_is  "404 status"                       404                            "$(status "$BASE/no/such/page")"
for file in Assets/PHP/db_config.php Assets/PHP/db_config.example.php Data/schema.sql Data/migrations/2026-10-15-verification-and-staff.sql \
            tests/run-tests.sh tests/checks/helpers.sh tools/build-release.py release/x.zip README.md CLAUDE.md .gitignore .htaccess db_config.hostinger.php; do
  check_is "$file blocked"                   403                            "$(status "$BASE/$file")"
done
check_is  "a folder of ours is blocked"      403                            "$(status "$BASE/tests/")"
check     "versioned CSS is kept for a year" "immutable"                    "$(curl -sI "$BASE/Assets/CSS/Boardgame.css?v=2026-12-23")"
check     "unversioned CSS is checked again" "Cache-Control: no-cache"      "$(curl -sI "$BASE/Assets/CSS/Boardgame.css")"
check     "pages are checked again"          "Cache-Control: no-cache"      "$(curl -sI "$BASE/index.html")"
check     "Three.js is kept for a year"      "immutable"                    "$(curl -sI "$BASE/Assets/JS/vendor/three-0.188.0.module.min.js")"
check     "session answers are never kept"   "no-store"                     "$(curl -sI -X POST "$BASE/Assets/PHP/check_session.php")"
check     "sitemap served"                   "<loc>https://threefrogsboardgame.com/</loc>" "$(curl -s "$BASE/sitemap.xml")"
check     "robots.txt names the sitemap"     "Sitemap: https://"            "$(curl -s "$BASE/robots.txt")"

section "Every page"
for page in $PAGES; do
  P=${HTML[$page]}
  check     "$page.html loads Notify.js"     "Assets/JS/Notify.js"          "$P"
  check     "$page.html footer legal links"  "footer-links"                 "$P"
  check     "$page.html logo links home"     'href="index.html" class="logo"' "$P"
  check     "$page.html back-to-top labelled" 'aria-label="Back to top"'    "$P"
  check     "$page.html has a main heading"  "<h1"                          "$P"
  check_is  "$page.html has one <main>"      1                              "$(grep -o '<main' <<< "$P" | wc -l | tr -d ' ')"
  check     "$page.html menu works without JS" '<a href="Booking.html"'     "$P"
  check_not "$page.html no Google Fonts"     "fonts.g"                      "$P"
  # Every CSS/JS link carries ?v=<date> so returning visitors fetch new files
  check_not "$page.html CSS link versioned"  '.css"'                        "$P"
  check_not "$page.html JS links versioned"  '.js"></script>'               "$P"
done
check_is "one asset version across pages"    1                              "$(echo "${HTML[@]}" | grep -o '?v=[0-9-]*' | sort -u | wc -l | tr -d ' ')"
for page in Login Signup Forgot-password; do
  check   "$page.html password toggle is a button" 'class="toggle-password" aria-label="Show password"' "${HTML[$page]}"
done
CSS=$(curl -s "$BASE/Assets/CSS/Boardgame.css")
check     "CSS: readable gold for links"     "--color-accent-text"          "$CSS"
check     "CSS: visible input borders"       "--color-input-border"         "$CSS"
check     "CSS: keyboard focus style"        ":focus-visible"               "$CSS"
check     "CSS: hidden attribute wins"       "[hidden] { display: none !important; }" "$CSS"
check_not "CSS: no Google Fonts import"      "fonts.googleapis"             "$CSS"
check     "font file served as woff2"        "font/woff2"                   "$(curl -sI "$BASE/Assets/Fonts/SchibstedGrotesk-latin.woff2")"
check_is  "font licence shipped"             200                            "$(status "$BASE/Assets/Fonts/OFL.txt")"

section "Home page"
P=${HTML[index]}
check     "home has structured data"         '"@type": "CafeOrCoffeeShop"'  "$P"
check     "home loads Games.js"              "Assets/JS/Games.js"           "$P"
check     "home loads Home.js"               "Assets/JS/Home.js"            "$P"
check     "home loads home.css"              "Assets/CSS/home.css"          "$P"
check_not "home doesn't load Boardgame.js"   "Assets/JS/Boardgame.js"       "$P"
check_not "Three.js not in the page's HTML"  "three-0.188.0"                "$P"
check     "home has the still table picture" "hero-table.webp"              "$P"
check     "home has the game picker"         'id="pickerForm"'              "$P"
check_is  "Three.js served from the site"    200                            "$(status "$BASE/Assets/JS/vendor/three-0.188.0.module.min.js")"
check_is  "Three.js licence shipped"         200                            "$(status "$BASE/Assets/JS/vendor/three-LICENSE.txt")"
check     "Hero3D.js imports the vendored Three.js" "vendor/three-0.188.0.module.min.js" "$(curl -s "$BASE/Assets/JS/Hero3D.js")"

section "Collection"
P=${HTML[Collection]}
check     "Collection players filter"        'id="playersFilter"'           "$P"
check     "Collection time filter"           'id="timeFilter"'              "$P"
check     "Collection loads Games.js before Boardgame.js" "Games.js Boardgame.js" "$(grep -oE '(Games|Boardgame)\.js' <<< "$P" | tr '\n' ' ')"
check     "Collection keeps page-collection" 'class="page-collection"'      "$P"

finish pages

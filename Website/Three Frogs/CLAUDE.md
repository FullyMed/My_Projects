# CLAUDE.md

Guidance for Claude Code (claude.ai/code) when working in this repository.

## Project overview

Three Frogs is a static HTML and PHP website for a boardgame café in Surabaya, Indonesia. Visitors browse the games, create accounts and book tables.

Live domain: `threefrogsboardgame.com`, hosted on Hostinger.

## Pending before deploy (as of 2026-12-23)

Nothing from 2026-09-29 onward is live. That covers the security hardening, 404 page, loading states, legal pages and image compression, plus the 2026-09-29 fix pass, the 2026-10-15 improvement pass (email verification, staff page, booking limits), the writing pass after it, the 2026-10-19 design pass, the 2026-10-22 asset version tags, the 2026-10-24 session_version fix (a password reset logs out every device), the [2026-12-17 fix pass](#2026-12-17-fix-pass), the [2026-12-22 redesign](#2026-12-22-redesign) and the [2026-12-23 check and improvement pass](#2026-12-23-check-and-improvement-pass). All of it passes `bash tests/run-tests.sh` (401 checks) and `bash tests/browser-tests.sh` (32 behaviour checks and 147 screens) on the local database.

Do the production steps in this order. Tick them off or delete them once they're done.

- [ ] 0. Register `threefrogsboardgame.com` again, or pick a new domain. On 2026-12-15 and 2026-12-17 it was not registered (no DNS, and the registry answers 404), so the live site and its email sender are down. Check that the Hostinger hosting and database still exist too. A new domain means changing it in `site_url()` and `send_site_email()` (`security.php`), every page's `canonical`/`og:` tags, the structured data in `index.html`, `sitemap.xml`, `robots.txt` and the legal pages.
- [ ] 1. Check that production `bookings` has an `id` column (`SHOW COLUMNS FROM bookings;` in phpMyAdmin). If not, run `ALTER TABLE bookings ADD COLUMN id INT AUTO_INCREMENT PRIMARY KEY FIRST;`.
- [ ] 2. Run `Data/schema.sql` on the production database (phpMyAdmin → SQL). It only creates missing tables, such as `rate_limits`, `password_reset_tokens` and `email_verification_tokens`. If `password_reset_tokens` is missing today, forgot-password is already broken on the live site.
- [ ] 3. Run `Data/migrations/2026-10-15-verification-and-staff.sql` exactly once. It adds `users.email_verified_at` and `users.is_staff` and marks every existing account as verified, so nobody suddenly loses the ability to book. Its `ADD COLUMN` lines fail if you run it twice.
- [ ] 3b. Run `Data/migrations/2026-10-24-session-version.sql` exactly once, right after step 3. It adds `users.session_version` (default 0). It logs nobody out; its `ADD COLUMN` fails if you run it twice.
- [ ] 4. Straight after step 3b, build the upload with `python tools/build-release.py` and unpack `release/three-frogs-<version>.zip` into the site's root folder on Hostinger. It holds every file the site needs (the new `Assets/Fonts/`, `Assets/JS/vendor/`, `Assets/Images/Covers/` and `.htaccess` included) and leaves out both `db_config` files, `tests/`, `tools/`, `Data/` and the docs. The new PHP reads `session_version` and `email_verified_at` on every logged-in request, so uploading before the migrations breaks logged-in pages (see the Deployment section of README.md). Production keeps its own `Assets/PHP/db_config.php` (a gitignored copy is `db_config.hostinger.php` in this folder).
- [ ] 5. Make staff accounts with `UPDATE users SET is_staff = 1 WHERE email = '...';`. The "Staff" navbar link appears after they log out and back in. `Staff.html` itself works for them immediately.
- [ ] 6. On the live site, check that all five email types arrive: sign up a test account (verification), book (confirmation), reset a password, change the password on the Dashboard (notice), and cancel a booking from the Staff page (cancellation notice). Check spam. If they land there, the `noreply@threefrogsboardgame.com` sender may need SPF/DKIM in Hostinger. New signups can't book until the verification email arrives, so this matters.
- [ ] 7. Have a lawyer review `Terms-of-Use.html` and `Privacy-Policy.html` before anyone treats them as final. They describe the site accurately but haven't been checked against Indonesia's UU PDP or any other law.

### Next steps (as of 2026-12-23)

The 2026-12-17 fix pass (`a535356`) and the [2026-12-22 redesign](#2026-12-22-redesign) (`f1bad23`) are committed and pushed. The [2026-12-23 pass](#2026-12-23-check-and-improvement-pass) isn't committed yet. Nothing is deployed. What's left, in order:

1. The owner commits and pushes. Then look at the first run of the new GitHub Actions workflow: it hasn't run on GitHub yet, only its steps have been tried here (see [Checks on GitHub](#checks-on-github)).
2. The owner sorts out the domain (step 0), then deploys, following the checklist above. None of the last three passes needs a database change.
3. After deploying, test on a real phone, especially the 3D table (lighter version on phones), the swipeable picker row and the hour buttons on the Booking page. So far only phone widths in a desktop browser have been tested.

For the owner to decide (nothing is broken): whether bookings need a minimum length (one minute is allowed today), whether people should be able to delete their own account (today they email the café), whether the About page's "Rent a game" and "Join our events and game nights" are still true, and whether to delete five pictures no page uses (`Address.webp`, `Email.avif`, `Instagram.jpg`, `Sheriff of Nottingham 2nd.jpg`, `Three Frogs Logo.jpeg`).

### 2026-12-23 check and improvement pass

The owner asked to read every file, find and fix every bug, then improve the workflow, the design and the system. 14 of the first 23 browser checks failed on the old code (three more failed because of the checks themselves); the rest of the list came from reading the code and from the look check. No database change, and the booking rules didn't change.

Bugs fixed:

- On a slow connection, a form sent before the session check came back did a plain page load, so Signup didn't work and the reset form put the email address in the URL. Handlers are attached straight away now and fetch their own token (`tokenFor()`).
- A login in the middle of a booking lost the number of people from the home page, and the picker's filters. `?next=` can carry a plain query now.
- After logging out and in again in one tab, booking in another open tab failed. If it's a different account now, the page says so instead of booking for them.
- Dates showed as 2026-12-25. They read "Friday, 25 December 2026" now.
- Escape could hide the cancel dialog while the cancellation was already being sent.
- A login that ended while the Dashboard was open left it stuck; it goes to Login now.
- After a cancellation, the keyboard's place on the page was lost (Dashboard and Staff).
- Staff and a customer cancelling at the same moment could delete the café's record and use up one of the customer's two cancellations.
- `logout.php` answered GET, so a link on another site could log someone out. It's POST only.
- If the graphics card drops the 3D table, the still picture takes over and stays, even when the card comes back.
- The avatar picker's hidden radio buttons sat far off the right edge and made Signup and the Dashboard wider than the screen (their labels had no `position: relative`).
- Collection filters were lost on reload. They're kept in the URL now, and the search survives logging in.
- With JavaScript off, pages stayed on a spinner for ever and the home page's text lay on top of the picture. They now say what to do.
- `site.webmanifest` pointed at icons that don't exist, and `robots.txt` blocked the very pages whose `noindex` search engines need to read.

New:

- **Free tables per hour** on the Booking page (`availability.php`): pick a date, tap the hour you arrive, then a later one to stay longer. The time fields still take any minute.
- **Change your name** and **change your password** on the Dashboard (`update_name.php`, `change_password.php`; see [Changing account details](#changing-account-details)). Section 3 and 5 of the Privacy Policy say so.
- **Lighter covers**: `Assets/Images/Covers/` has a WebP copy of all 218 covers, 7.9 MB instead of 22.9 MB (see [Image sizes](#image-sizes)).
- **Caching**: `.htaccess` lets browsers keep versioned CSS and JS for a year and always re-check pages, so a deploy shows up at once (see the `?v=` rule under [Behaviour to preserve](#behaviour-to-preserve)).
- **Basics on every page**: a `<main>`, nav links in the HTML, a message when JavaScript is off, better titles, `theme-color` and share tags.
- **Tests** split into six suites that run at the same time (401 checks in about 30 to 40 seconds), plus browser checks and a look check of 147 screens (see [Local development](#local-development)).
- **Tools**: `tools/build-release.py`, `tools/bump-version.sh`, `tools/make-covers.mjs`, and a GitHub Actions workflow.

Checked: all suites on MariaDB 10.4 and once on a throwaway MySQL 8.4.7 in strict mode with the workflow's own config; every page at 320, 375, 768, 1024, 1440 and 1920px with no sideways overflow, no console errors and no axe problems (WCAG 2.2 AA); no JavaScript at 320, 375 and 1280px; layout shift of 0.024 or less on a slowed phone. A review of the new endpoints, `?next=`, the CSP and `.htaccess` found no open problem.

### 2026-12-22 redesign

At the owner's request the whole site got a new look: futuristic and premium, but warm and playful like the café, with "Book a table" as the main action. The owner picked a mix of two ideas: a 3D game table with three frogs as the pieces, which opens as the café's frog statue (three frogs stacked) and then sets itself up as you scroll. The home page hero was approved on its own before the rest was built. Accounts, security, booking limits, emails, the staff page's behaviour and the database didn't change.

- **Home page** (`index.html`, `home.css`, `Home.js`, `Hero3D.js`): the café's name split to two corners, and a pinned three-panel story. Behind it a Three.js table: the frog stack hops to three seats, the board slides out and unfolds, cards are dealt and the dice roll as you scroll; it leans toward the mouse. Then the game picker, a shelf of 16 real covers, "Book your table ahead" on a yellow field with the real `ThreeFrogsPlace` photo, "Find us" on tangerine with the statue photo, and the name again at full width in the footer. See [Home page](#home-page).
- **Game picker**: choose how many of you (1 to 8) and how long (under half an hour, about an hour, a long evening). Three real games that fit are dealt as cards, the section's colour changes with the time (yellow, frog green, tangerine), and the button becomes "Book a table for N" (`Booking.html?people=N`, which fills in the people field). "Deal three more" shuffles again. Logged-in visitors get a link to the same filters on Collection (`Collection.html?players=N&time=T`); logged-out visitors get "Log in".
- **Collection**: new Players and Time filters next to search and category, a "N games fit" count with a "Clear filters" button, and cards with the cover, name, "players · time · category", the description and tags. It reads `?players=` and `?time=` from the URL.
- **Every other page** got the same look, calmer: the forest ground, one panel for each form, sun-yellow main buttons. About was rebuilt around the statue photo with plain text contact links (the old icon images aren't used any more), and 404 shows the frog logo instead of an emoji.
- **Fonts** are self-hosted now (`Assets/Fonts/`, Schibsted Grotesk, SIL Open Font License). Google Fonts is gone from every page, the CSS and the CSP, so section 6 of the Privacy Policy and section 7 of the Terms say no third party sees a visit through the Site itself (both "Last updated: December 2026").
- **`.htaccess`**: the CSP no longer allows `fonts.googleapis.com` / `fonts.gstatic.com`; `.woff2` gets `font/woff2`; HTML, CSS, JS, JSON and SVG are gzip-compressed where `mod_deflate` exists (Three.js is 760 KB uncompressed).
- **Fixed on the way**: the hidden shelf captions stretched the page about 2,000px sideways (hidden by the clip, but real), the picker's "Book a table for N" button had forest text on a forest fill, the booking time fields pushed the form past the right edge on phones, the date and time picker icons were invisible on the dark fields, and "Clear filters" showed even with no filter set.
- 34 new checks in `tests/api_test.sh` (319 in total; the file was split into `tests/checks/` the next day): no Google Fonts anywhere, the font, Three.js and their licences served, the home page loads Games.js/Home.js/home.css and not Boardgame.js, Three.js isn't linked from any page, Collection's new filters, Booking's `?people=`, and 218 games in `Games.js`.
- Checked in the browser on the dev server: every page at 320, 390, 768, 1440 and 1920px, logged in and logged out, with no sideways overflow and no console errors; picker → Collection filters → clear; booking with `?people=4`, the Dashboard cancel dialog (focus on "Keep it", Escape closes it) and its toast; keyboard order and focus rings; WCAG AA contrast on every page and all three picker colours; reduced motion (the still picture) and narrow, short screens (text only). The taste-skill lint passes; its inspector still lists a few items that are deliberate (the corner-split name, the pinned story over the 3D table, the swipeable picker row on phones, cream as the text colour, no video because there's no real footage of the café).

### 2026-12-17 fix pass

Every bug below was reproduced first, then fixed and checked again in the browser or through the API. 32 new checks.

Staff page:

- Quick clicks on Prev/Next could show one day's bookings under another day's date, so staff could have cancelled the wrong one. `Staff.js` now ignores every answer except the newest (`latestLoad`).
- If the login ended while the page was open, it showed "Loading bookings…" for ever. It now goes to Login and comes back.
- The hourly grid could show "8/4": it counted back-to-back bookings twice. It now uses `peak_tables_in_use()` in `booking_rules.php`, the same function `booking.php` uses to decide if a table is free.

Accounts:

- A double click on "Sign up" created the account, then said "There's already an account with that email". Buttons are now disabled before the first `await`. Two sign-ups at the same moment get a 409, not a 500.
- `signup.php` used to strip odd characters from the email, so `b ob(x)@example.com` registered `bobx@example.com`. It now refuses the address.
- bcrypt reads only 72 bytes, but 200 were allowed, so the rest of a long password didn't count. New passwords are capped at `MAX_PASSWORD_BYTES` (72); `login.php` still accepts longer ones from older accounts.
- After 5 wrong passwords, a password reset still left the owner locked out for 15 minutes. A reset, or a correct login, now clears the failed tries for that email.
- A reset link opened in a logged-in browser went to the Dashboard and never showed the form.
- Fields sent as arrays (`email[]=x`) crashed with a 500. Read text fields with `text_field()`.

Booking, Dashboard and Collection:

- The date limits, "already passed" checks and the Dashboard's upcoming/past split used the visitor's own timezone. They use `cafeNow()` (Surabaya) now.
- When the server couldn't be reached, Booking and Dashboard said "please log in". They now say what happened.
- Back after logging in or out could show a stuck button or the old Dashboard. `Loading.js` reloads a page restored by Back.
- The Booking login popup had no way out; it has a "Back to the home page" link. Tab stays inside open popups, and closing one returns the focus.
- Search needed exact punctuation and spacing ("catan ", "bang dice" and "memoir 44" found nothing) and ignored the category.
- The A to Z rail had dead links (V, X and Z always, most letters while searching).

Pages and SEO: the café's email was cut off on phones (About and the legal pages), 8 pages had no `<h1>`, the Collection search had no label, and the avatar pencil was a character many phones can't draw (now an SVG). Added `sitemap.xml`, canonical links, `og:image`, structured data on the home page, and `noindex` on Dashboard and Forgot-password.

## Working rules

- Never commit or push. The owner does that himself. Leave changes uncommitted and list the changed files.
- Update this file and `README.md` in the same turn as any code change, including the pending checklist above. If booking rules, emails, stored data or third-party scripts change, update section 4 of `Terms-of-Use.html` and `Privacy-Policy.html` too, so they stay true (see [Legal pages](#legal-pages)).
- Verify for real before calling anything done. Run `bash tests/run-tests.sh` and click through the change on `bash tests/dev-server.sh` (see [Local development](#local-development)). A syntax check isn't enough. Real runs caught a blank Booking page and a login crash on 2026-09-29, and a non-UTF-8 signup bug on 2026-10-15, after code review had missed all three.
- Never use `alert()`. Use `showToast()` from `Notify.js`, or `redirectWithMessage()` when navigating (see [Shared frontend helpers](#shared-frontend-helpers)).
- Follow [Writing style](#writing-style) for anything a visitor or a reader of these docs will see, and [Design rules](#design-rules) for anything that changes how the site looks or behaves.

## Writing style

On 2026-10-15 the owner had all visitor-facing text and both docs rewritten with the Humanizer and Stop Slop skills. Keep new text in the same style.

- Visitor-facing text (pages, error messages, toasts, emails) uses the friendly café voice: "we", plain words, short sentences. Error messages say what happened and what to do next ("That email address doesn't look right.", "Your session timed out. Refresh the page and try again.").
- Headings and buttons use sentence case ("Book a table", "Past bookings"). "Log in" and "Log out" are verbs; "login" is only a noun.
- No em dashes, in pages or in docs. Use a comma, a colon, parentheses or a new sentence.
- No hype words such as exciting, thrilling, vibrant, seamless, delve, embark, "in this ___ game". Game descriptions say what you do in the game, in one or two sentences, with straight quotes and apostrophes.
- Don't add facts you can't confirm. The owner confirmed the café is open every day, 12:00 to 22:00.
- The legal pages are plain English, but don't change what they promise without updating the code to match, or the code without updating them.
- The checks in `tests/checks/` look for some error-message wording. If you reword a message, update the matching check.

## Stack

- Frontend: plain HTML, CSS and JavaScript. No build step, no bundler. One library, Three.js, hosted here and used only by the home page's table. (jQuery used to load from a CDN but nothing used it; it was removed on 2026-09-29 along with its CSP allowance.)
- Backend: PHP with MySQLi, OOP style.
- Database: MySQL on Hostinger (`u181047418_threefrogs`).
- Deployment: `python tools/build-release.py` makes a zip, which the owner uploads to Hostinger by hand. GitHub Actions runs the checks but deploys nothing.

## Local development

Set up on this PC on 2026-09-29, with test tooling added on 2026-10-15. Everything runs from Git Bash, and XAMPP's MariaDB has to be running (XAMPP Control Panel → MySQL).

`bash tests/run-tests.sh` runs six suites at the same time (401 checks, 30 to 40 seconds):

| Suite (`tests/checks/`) | What it checks |
|---|---|
| `code.sh` + `code.mjs` | PHP, shell and JavaScript syntax, the game list, links between files. Needs no server. |
| `pages.sh` | Every page's boilerplate, blocked files, headers, caching, SEO |
| `accounts.sh` | Signup, login, verification, password reset, sessions |
| `profile.sh` | Changing name, avatar and password |
| `bookings.sh` | Booking rules, free tables, cancelling |
| `staff.sh` | The Staff page's endpoints |

- `bash tests/run-tests.sh bookings staff` runs only those. `VERBOSE=1` prints every check, not only failures.
- Each suite has its own throwaway database (`threefrogs_<suite>_test`, rebuilt from `Data/schema.sql`), port (8081 to 8084 and 8086) and mail folder, all served by one Apache with this folder as the document root. It never touches dev data. `fresh_database` refuses any name that doesn't end in `_test`.
- It fails if PHP logged any warning or notice, and shuts everything down at the end.
- Run it after every change, and add checks to the matching suite for anything new. Helpers are in `tests/checks/helpers.sh`.

`bash tests/browser-tests.sh` opens the site in Chrome (port 8085, its own database). Once per computer, run it with `--setup` first; that installs playwright-core and axe-core into the git-ignored `tests/.tmp/`.

- `behavior` (32 checks, `tests/browser/behavior.mjs`): slow connections, two tabs, Back, the keyboard, coming back after logging in, the hour buttons, account changes.
- `looks` (147 screens, `tests/browser/looks.mjs`): every page and state from 320 to 1920px. It fails on sideways overflow, text wider than its button, tap targets under 44px, console errors and axe problems, and saves a picture of each in `tests/.tmp/looks/`. Look through those after a design change: the checks can't judge how something looks. `looks staff` does only the views with "staff" in their name.
- Any other word runs only the behaviour checks with that word in their name.

`bash tests/dev-server.sh` serves the site at http://localhost:8080 against `threefrogs_local` for clicking around. It saves every email the site sends (verification, booking, reset, café cancellation) as `tests/.tmp/mail-dev/NNN.eml`, so you can open the links. Stop it with Ctrl+C. Both scripts record their process IDs in `tests/.tmp/*.pids` and kill anything a previous run left behind (for example when a window was closed instead of using Ctrl+C).

**New laptop (2026-12-07).** The project moved to `D:\My Projects` on a new laptop with a fresh XAMPP 8.2.12 (PHP 8.2.12, MariaDB 10.4.32) in `C:\xampp`, on port 3307 again. `threefrogs_local` was rebuilt empty from `Data/schema.sql` (it already has `session_version`, so neither migration is needed), and `threefrogs_dev` was re-created with the `db_config.php` password. The old laptop's dev accounts and bookings weren't carried over. The tests call `php` directly, so `C:\xampp\php` must be on PATH: without it `tok()` gets no CSRF token and about 120 checks fail with "Your session timed out". With it, `bash tests/run-tests.sh` passes 253 of 253. The production config, `db_config.hostinger.php`, was copied from the old laptop's `C:\CSIE\` into the project folder on 2026-12-08. It holds the real Hostinger password, so it's gitignored (`.gitignore`); never commit it.

**New laptop check (2026-12-11).** Nothing from the old laptop is missing. `Assets/PHP/db_config.php` and `db_config.hostinger.php` are in place and both gitignored; `threefrogs_dev` logs in and `CHECK TABLE mysql.db` is OK; `threefrogs_local` has all 6 tables with `session_version`; all 218 game images and the hero, logo and avatars are there. `bash tests/run-tests.sh` passed 253 of 253, and a browser run on `bash tests/dev-server.sh` (sign up, verify through the caught email, book, Dashboard, Collection with 218 cards) worked with no console errors. The throwaway account was deleted afterwards, so `threefrogs_local` is empty again. The check found `C:\xampp\php` missing from the Windows PATH, so with the owner's OK it was added to the **user** PATH the same day. Terminals, Git Bash windows and apps opened before that don't see it until they're restarted; in one of those, run `PATH="/c/xampp/php:$PATH" bash tests/run-tests.sh` (same for `dev-server.sh`). MariaDB doesn't start on its own: start it from the XAMPP Control Panel first.

The database is XAMPP's MariaDB on port 3307. On the old laptop `C:\xampp\mysql\bin\my.ini` was moved off 3306 because a separate `MySQL80` Windows service owned that port. The new laptop has no `MySQL80` service, but 3307 was kept so every config (both projects' `db_config.php`/`.env`, phpMyAdmin's `config.inc.php`) stays the same.

- The dev database is `threefrogs_local` and the user is `threefrogs_dev`; the password is only in the local `db_config.php`. Its schema is `Data/schema.sql`, which already includes the 2026-10-15 migration. The 2026-10-24 `session_version` migration was run on it on 2026-10-24.
- Ignore the older `threefrogs` database in that MariaDB. Its schema is obsolete.
- If the dev user suddenly gets "Access denied", run `CHECK TABLE mysql.db;`. On 2026-10-15 that system table turned out to be corrupt: MariaDB accepted grants but never saved them, so they vanished on every restart (Prambanan_Batik's dev user too). `REPAIR TABLE mysql.db;` fixed it, and the grants were re-created and confirmed to survive a restart.

The local `Assets/PHP/db_config.php` has three optional extras, all documented in `db_config.example.php`. Production leaves them out.

- `DB_PORT` is 3307.
- `SITE_URL` is `http://localhost:8080`, so emailed links point at the local site.
- `DB_NAME` reads `getenv("THREEFROGS_DB_NAME")` first. That's how the test Apache gives every suite its own database.

XAMPP's PHP can't deliver email, so outside those two scripts `mail()` fails. Requests still succeed, because `send_site_email()` only logs the failure, and you can read tokens straight from `email_verification_tokens` or `password_reset_tokens`.

### Checks on GitHub

`.github/workflows/three-frogs.yml` (at the root of the monorepo) runs both commands on every push to `main` and every pull request that touches this folder: one job for `run-tests.sh`, one for `browser-tests.sh`. It uses no secrets and deploys nothing. It writes a throwaway `db_config.php` for the runner's own MySQL, and keeps the pictures for a week if a look check fails. `tests/lib.sh` has a Linux half for it (apache2, `sendmail_path`). That half has never run: there's no Linux on this laptop, so expect to adjust something on the first run.

## File layout

| Path | Purpose |
|---|---|
| `*.html` | One file per page: index, Booking, Collection, Dashboard, Login, Signup, About, Forgot-password, Verify-email, Staff |
| `Verify-email.html` | Where the emailed verification link lands (see [Email verification](#email-verification)) |
| `Staff.html` | Staff-only booking overview and café cancellation (see [Staff page](#staff-page)) |
| `404.html` | Custom error page served by `.htaccess` through `ErrorDocument 404 /404.html` (see [404 page](#404-page)) |
| `Terms-of-Use.html`, `Privacy-Policy.html` | Legal pages, linked from every page's footer (see [Legal pages](#legal-pages)) |
| `.htaccess` | Root Apache/LiteSpeed config: HTTPS redirect, security headers and CSP, no directory listings, `ErrorDocument 404` |
| `robots.txt`, `sitemap.xml` | For search engines. Add a new public page to the sitemap; gated pages stay out. |
| `.gitignore`, `.gitattributes` | Ignores both `db_config` files, `tests/.tmp/` and `release/`. Keeps shell scripts on LF line endings. |
| `Assets/CSS/Boardgame.css` | The stylesheet every page shares: tokens, the self-hosted font, navbar, buttons, forms, panels, Collection, About, legal, 404, footer |
| `Assets/CSS/home.css` | Home page only: the pinned story, the picker, the shelf, the yellow and tangerine sections, the big footer name |
| `Assets/Fonts/` | Schibsted Grotesk (`latin` and `latin-ext` `.woff2`) and its licence `OFL.txt`. Boardgame.css declares it; every page preloads the `latin` file. |
| `Assets/JS/Notify.js` | `escapeHtml()`, `showToast()`, `redirectWithMessage()`, `safeNextPage()`, `fetchSession()`, `callServer()`, `tokenFor()`, `showResult()`, `prettyDate()`, `cafeNow()`, `openDialog()`/`closeDialog()`. Loads first on every page (see [Shared frontend helpers](#shared-frontend-helpers)). |
| `Assets/JS/Navbar.js` | Adds the account links to the navbar and the skip link, runs the hamburger menu and fills in the footer year, on every page |
| `Assets/JS/Verify.js` | `wireResendVerification()`, the "Resend email" button on Dashboard and Booking |
| `Assets/JS/Loading.js` | `setButtonLoading()` and `clearButtonLoading()`, on every page with a form that sends a request (see [Loading states](#loading-states)) |
| `Assets/JS/Games.js` | The 218 games (`BOARDGAMES`, frozen) and the helpers both pages use: `gameSearchText`, `gameMatchesSearch`, `gameFitsPlayers`, `gameMinutes`, `GAME_TIMES`. Loaded on index and Collection. |
| `Assets/JS/Boardgame.js` | Collection only: login gate, search, category/players/time filters, the A to Z groups and rail. `index.html` doesn't load it. |
| `Assets/JS/Home.js` | Home only, loaded in `<head>`: adds the `js` class, the letter-tile name, the pinned story, magnetic buttons, section reveals, the picker and the shelf, and decides whether to load the 3D table (see [Home page](#home-page)) |
| `Assets/JS/Hero3D.js` | ES module, imported by Home.js only when 3D is wanted: the Three.js table, frogs, board, cards and dice |
| `Assets/JS/vendor/three-0.188.0.module.min.js` | Three.js r188, hosted here (no CDN), with `three-LICENSE.txt` (MIT). Imported by Hero3D.js only; no page links it. |
| `Assets/JS/<Page>.js` | Page scripts for Booking, Dashboard, Login, Signup, Forgot-password, Verify-email and Staff |
| `Assets/PHP/db_config.php` | Git-ignored database credentials. Create it by copying `db_config.example.php`. |
| `Assets/PHP/db_config.example.php` | Template with placeholder credentials, safe to commit |
| `Assets/PHP/db_connect.php` | Shared connection. Loads `db_config.php`, sets PHP and MySQL to Surabaya time (`Asia/Jakarta` / `+07:00`), opens MySQLi and installs a JSON exception handler (see [PHP endpoint conventions](#php-endpoint-conventions)). |
| `Assets/PHP/booking_rules.php` | Booking constants: tables, people, hours, 30-day window, 3 upcoming, 2 cancellations a month. Every booking endpoint uses it. |
| `Assets/PHP/*.php` | JSON endpoints; they all answer with `Content-Type: application/json` |
| `Assets/Images/Covers/` | The WebP covers the site shows, one per game, made by `tools/make-covers.mjs` |
| `Assets/Images/` | The original cover images in jpg, png, webp and avif (kept as sources), plus `logo-mark.png` (the navbar logo), `hero-table.webp` (the still picture of the 3D table, 1000×737 with transparency) and `ThreeFrogsPlace-1000.webp` (the home page photo, made from `ThreeFrogsPlace.jpg`) |
| `Data/schema.sql` | Full schema for all 6 tables. Safe to re-run, and the single source of truth for table definitions. It only creates missing tables. |
| `Data/migrations/*.sql` | One-time column changes for older databases such as production, named by date. Run each once, in order. |
| `tests/` | `run-tests.sh`, `browser-tests.sh`, `dev-server.sh`, the suites in `checks/`, the browser checks in `browser/`, `smtp_sink.py` (mail catcher), `lib.sh`, `httpd.conf.template`. Blocked from the web. Generated files go to the git-ignored `tests/.tmp/`. |
| `tools/` | `build-release.py` (the zip to upload), `bump-version.sh` (the `?v=` tag), `make-covers.mjs` (covers). Blocked from the web. |
| `Data/Three Frogs.xlsx` | Offline spreadsheet of the game list |

## How it works

### Login state

Every page sends a POST to `Assets/PHP/check_session.php` before showing anything that depends on login. It returns `{ loggedIn, csrfToken, user: { name, email, avatar, emailVerified, isStaff } }`.

- For a logged-in session, `check_session.php` reads the user's row on every call through `session_user_is_current()` (see [Session versions](#session-versions)). That ends the session after a password reset or if the account is gone, and re-reads `emailVerified`, so verifying on another device shows up here.
- That call also refreshes the name, avatar and `isStaff`, so a change made on one device shows up on the others.
- `Navbar.js` adds the account part of the navbar after this call. The links everyone gets (Home, Booking, About) are in every page's HTML, so they work without JavaScript.
- `fetchSession()` keeps its answer, so a page asks once however many scripts need it. `fetchSession({ fresh: true })` asks again.

### Pages that need a login

- `index.html` works for everyone. The picker and the shelf show real games to all; logged-out visitors get "Log in" links where logged-in ones get links into Collection.
- `Collection.html` redirects logged-out visitors to `Login.html`.
- `Booking.html` hides the form and shows `#authPopup` to logged-out visitors.
- `Dashboard.html` redirects logged-out visitors to `Login.html`, and shows the verification banner to unverified users.
- `Staff.html` redirects logged-out visitors to `Login.html`, and shows "Staff only" unless `staff_bookings.php` (which checks the database) lets them in.
- Every redirect to Login carries `?msg=login_required&next=<page>`, so Login shows a message and sends the user back afterwards.

### Database tables

| Table | Main columns |
|---|---|
| `users` | id, name, email (lowercase), password (bcrypt), avatar, email_verified_at (NULL means unverified), is_staff (0 or 1), session_version (INT, default 0; a password reset adds 1) |
| `bookings` | id, name, email, date, start_time, end_time, people, status (`'active'` or `'cancelled_by_cafe'`; a customer's own cancellation deletes the row) |
| `cancellations` | email, date, start, end, cancel_time |
| `password_reset_tokens` | id, email, token (64-character hex, unique), expires_at (1 hour) |
| `email_verification_tokens` | id, email, token (64-character hex, unique), expires_at (24 hours); one live token per email |
| `rate_limits` | id, action, identifier (IP or email), created_at; used for brute-force and abuse limits |

`Data/schema.sql` has the full definitions. It's safe to run on any database and creates whatever tables are missing, but it can't add columns to existing tables; that's what `Data/migrations/` is for. Without `password_reset_tokens`, forgot-password answers with a clean JSON 500. Without `rate_limits`, rate limiting silently switches off (see [Security hardening](#security-hardening)).

### Booking rules

The numbers live in `Assets/PHP/booking_rules.php`: `TABLE_COUNT`, `MAX_PEOPLE`, `OPEN_TIME`, `CLOSE_TIME`, `MAX_DAYS_AHEAD`, `MAX_UPCOMING`, `CANCEL_LIMIT`. `Booking.js`, `Booking.html` and section 4 of `Terms-of-Use.html` repeat them, so change them all together.

- Bookings run from 12:00 to 22:00, any day. The date can't be in the past or more than 30 days ahead, and a booking for today can't start at a time that has already passed. Times are normalized to `HH:MM`.
- Only verified accounts can book. `booking.php` checks `users.email_verified_at` in the database and answers 403 with `code: "email_unverified"`, which `Booking.js` turns into the verify notice.
- There are 4 tables, one booking takes one table, and a booking can have up to 8 people. `booking.php` refuses a booking if the peak number of overlapping bookings anywhere in its window is already 4. Back-to-back bookings (one ends at 15:00, the next starts at 15:00) don't overlap.
- An account can hold 3 upcoming bookings (active and not yet ended).
- A user can't hold two overlapping bookings, which also stops exact duplicates.
- These checks and the insert run inside `booking_conflict()` under a MySQL `GET_LOCK('threefrogs_booking')`, so two simultaneous requests can't both take the last table or go over the per-account limit.
- The booking's email always comes from the session, never from the request body.
- After a successful booking, `send_site_email()` (in `security.php`) sends a plain-text confirmation. The response includes `emailSent`, and `Booking.js` only says an email went out when it's `true`.
- Customer cancellation (`cancel_booking.php`) goes by booking `id` plus the session email, so another user's id gets a 404. It only works before the booking starts, and is capped at 2 per calendar month with a per-user `GET_LOCK` so parallel requests can't go over. The row delete and the `cancellations` insert run in one transaction.
- Café cancellation (`staff_cancel_booking.php`, from `Staff.html`) sets `status = 'cancelled_by_cafe'` and keeps the row, so the customer still sees it. It emails the customer with an optional reason and doesn't count toward their 2 a month.
- `get_bookings.php` returns upcoming bookings plus the last 90 days, café cancellations included. `Dashboard.js` splits them into "Upcoming bookings" (end time in the future; the Cancel button only shows if the booking hasn't started) and "Past bookings". Café cancellations get a red "Cancelled by the café" badge.
- Everything runs on Surabaya time. `db_connect.php` sets PHP to `Asia/Jakarta` and the MySQL session to `+07:00`, so `date()`, `NOW()` and `CURDATE()` agree whatever the server's own timezone.

- `availability.php` returns the free tables for each opening hour of one date, with the visitor's own hours marked `yours`. It only gives counts, never who booked. It uses the same `peak_tables_in_use()` as `booking.php`, through `tables_in_use_by_hour()` (the Staff grid uses that too). It's a convenience: `booking.php` still decides, and the form works if it can't be loaded.

### Changing account details

On the Dashboard, in two `<details class="account-edit">` boxes:

- `update_name.php` uses the same `clean_name()` as signup. Bookings already made keep the name they were made under.
- `change_password.php` needs the current password and allows 5 wrong tries in 15 minutes. It bumps `session_version` (every other device is logged out, this one stays), deletes unused reset links and emails the owner a notice.
- `clean_name()`, `password_problem()` and `AVATARS` in `security.php` are the only copies of those rules on the server. `isGoodName()` and `NAME_RULE` in `Notify.js` repeat the name rule for the browser.

### Email verification

1. `signup.php` creates the user with `email_verified_at = NULL`, logs them in and calls `send_verification_email()` from `security.php`. That emails a `Verify-email.html?token=...` link that works for 24 hours and replaces any older one.
2. `Verify-email.js` sends the token to `verify_email.php`, which needs no login and is rate-limited per IP. It sets `email_verified_at` and deletes the email's tokens.
3. Until then the user can log in and browse everything but can't book. The Dashboard shows a banner, and the Booking page shows a notice instead of the form. Both have a "Resend email" button (`resend_verification.php`: login required, CSRF-checked, 3 per hour per email).
4. `forgot_password.php` also sets `email_verified_at`, because opening the emailed reset link proves the user owns the address. That lets the real owner reclaim an address someone else signed up with and never verified.
5. The 2026-10-15 migration marked every account that already existed as verified.

### Staff page

- Staff accounts have `users.is_staff = 1`, set by hand in phpMyAdmin (pending step 5). `staff_bookings.php` and `staff_cancel_booking.php` check that flag in the database on every request, so granting or removing it takes effect immediately. The navbar's "Staff" link follows on the next page load.
- `Staff.html` shows one date at a time, with prev, next, today and a date picker. For that date it shows the number of bookings and people, a "tables in use per hour" grid for 12:00 to 21:00 (red when all 4 are taken), and every booking: time, booking name (plus the account name if it differs) and email as a mailto link.
- Active bookings that haven't ended get a "Cancel booking" button. It opens a popup with an optional reason of up to 300 characters, which goes into the customer's email.
- The page is `noindex`. It isn't in `robots.txt`, because a search engine has to open a page to see its `noindex`.
- Only the newest `loadDate()` request may fill the page (`latestLoad`). Keep that check, or a slow answer can land under the wrong date.

### Shared frontend helpers

`Assets/JS/Notify.js` loads first on every page, before `Loading.js`, the page script and `Navbar.js`.

- `escapeHtml(value)`: use it for any server- or user-provided text that goes into `innerHTML`. Don't redeclare it in page scripts.
- `showToast(message, "success" | "error" | "info")`: an on-page message at the bottom of the screen (`.toast` CSS, clear of the phone's safe areas, `aria-live`). It replaced every `alert()`; the site has none left.
- `redirectWithMessage(page, msgKey, nextPage)` with the `?msg=` keys in `FLASH_MESSAGES`. The message shows as a toast on the next page and is then removed from the URL. Only those fixed keys work, never free text from the URL.
- `safeNextPage()`: after logging in, Login sends the user to `?next=<Page>.html`. It only accepts a bare `Name.html` with an optional plain query (`Booking.html?people=4`), so `?next=https://evil.example` is ignored (no open redirect). `currentPage()` gives the value to send.
- `callServer(endpoint, body)`: the one way to call an endpoint. It POSTs a form or JSON, gives up after 20 seconds and returns `{ ok, status, ...the JSON }`.
- `tokenFor(email)`: a fresh CSRF token right before sending, or an error if someone else has logged in from another tab.
- `showResult(box, message, type, field)`: a form's message. With a field, it marks it `aria-invalid` and moves the focus there.
- `prettyDate(iso)`: "Friday, 25 December 2026". `focusHeading(el)`: where the focus goes when its button disappears.
- `fetchSession()`: asks `check_session.php`. It throws when the server can't be reached, so "not logged in" and "no connection" get different messages.
- `cafeNow()` returns `{ date, time }` in Surabaya, and `addDays(iso, n)` shifts a date. Use them for anything about bookings, never `new Date()` in the visitor's timezone.
- `openDialog(el, focusEl)` and `closeDialog(el)`: every popup uses them. They keep Tab inside and put the focus back afterwards.
- Every page's footer copyright is `&copy; <span class="copyright-years">2025–2026</span> ...`, and `Navbar.js` fills in the current year.

### 404 page

`ErrorDocument 404 /404.html` in the root `.htaccess` serves `404.html`. That only works when the project itself is the server's document root. It is on Hostinger, and it is locally when you use the scripts in `tests/`, which point Apache straight at this folder rather than a subfolder of some other `htdocs`. If you ever see Apache's plain "Not Found" page instead of ours, or a 404 nested inside a 404, the site is being served from a subfolder. Fix the vhost or alias, not the app.

`404.html` needs `<base href="/" />` in its `<head>`. Apache's `ErrorDocument` serves the page at whatever wrong URL the visitor asked for, with no redirect. Without the `<base>` tag, every relative path on the page (the stylesheet, `Navbar.js`, and the `fetch()` calls inside it) would point at that wrong URL and fail without any error. Every other page uses relative paths with no leading `/` and no `<base>` tag, because they're always served from the root. Don't remove the tag from `404.html`, and don't add it to the other pages.

### Loading states

There are two kinds. Both use existing CSS in `Boardgame.css` (`.spinner`, `.spinner-sm`, `.loading-state`, `.btn-loading`, `.nav-loading`) and the existing design tokens.

1. Button loading. `Assets/JS/Loading.js` provides `setButtonLoading(button, loadingText)` and `clearButtonLoading(button)`. Call `setButtonLoading` before the first `await` in the handler (that's what stops a double click from sending twice), and `clearButtonLoading` in every branch afterwards (success, failure and `catch`), unless success navigates away straight after, as in `Login.js`. `Login.js`, `Signup.js`, `Booking.js`, `Dashboard.js` (avatar and cancel), `Forgot-password.js`, `Verify.js` and `Staff.js` use them. Any page with a new button like this needs a `<script>` tag for `Loading.js` before its own script.
2. Page gating. A `.loading-state` block (spinner and a short message) shows while the page's `check_session.php` call is pending, and the real content replaces it once the page knows who's there.
   - `Booking.html`: `#bookingLoadingState` shows by default and `.booking-form` ships with `class="hidden"`. `Booking.js` hides the loading state and reveals exactly one of the form, `#authPopup` or `#verifyNotice`.
   - `Dashboard.html`: `#dashboardLoadingState` shows by default and `.dashboard-container` ships with `class="hidden"`. `Dashboard.js` reveals the container only after `checkSession()` confirms a logged-in user. Logged-out visitors are redirected, so they never see it.
   - `Collection.html`: `Boardgame.js` puts a `.loading-state` in `#boardgame-list` first, and replaces it with the grouped view once `fetchSession()` confirms a login.
   - `Staff.html`: `#staffLoadingState` shows until `staff_bookings.php` answers. `Staff.js` then reveals either `#staffPanel` or `#staffDenied`.
   - Dashboard bookings: `fetchBookingsFromServer()` puts a `.loading-state` in `#upcomingBookings` before its `fetch`, and `renderBookings()` replaces it.
   - Navbar: `Navbar.js` adds one `<li class="nav-loading">` spinner after the static links until `check_session.php` answers.

Before this pattern, `Booking.html` and `Dashboard.html` briefly showed their real (empty) content, and `Collection.html` briefly showed all 218 games, before the login check hid them or redirected. A logged-out visitor could see that flash. Any new page gated by `check_session.php` should ship its content hidden and reveal it, not show it and hide it afterwards.

### Legal pages

`Terms-of-Use.html` and `Privacy-Policy.html` use the same page boilerplate as the rest of the site and the `.about-section` reading column (`.legal-updated` for the date line).

Every page's footer links to both, right after the `&copy;` line:

```html
<p class="footer-links"><a href="Terms-of-Use.html">Terms of Use</a> · <a href="Privacy-Policy.html">Privacy Policy</a></p>
```

The navbar script doesn't add this, so a new page needs it copied into its footer.

The content is a draft that no lawyer has reviewed, including against Indonesia's Personal Data Protection Law (UU PDP). It describes what the site does (the data it collects, the security measures in `security.php` and `.htaccess`, the booking rules) rather than generic boilerplate. If you edit either page, keep it true to the code at that moment. For example, don't claim a security measure, cookie behaviour or data-sharing practice the code doesn't have.

### Forgot-password flow

1. The user submits their email. `request_reset.php` creates a 64-character token that lasts 1 hour and emails a `Forgot-password.html?token=...` link.
2. The link opens the page, the script reads `?token=` from the URL and shows the new-password form, and `forgot_password.php` checks the token against the database, saves the password, deletes the token and bumps `users.session_version`, which logs the account out on every device (see [Session versions](#session-versions)).

### Session versions

Added 2026-10-24 so a password reset logs the account out everywhere, including anyone who got in with the old password.

- `users.session_version` starts at 0. `forgot_password.php` adds 1 on every reset and `change_password.php` on every change. Nothing else changes it.
- `login.php` copies it into `$_SESSION['user']['session_version']`; `signup.php` stores 0.
- `session_user_is_current($conn)` in `security.php` reads the row and compares. On a mismatch, or if the account no longer exists, it empties the session, regenerates the ID and returns false. On a match it also refreshes the session's `verified`, `name`, `avatar` and `is_staff`.
- `check_session.php` calls it on every logged-in call, so the next page load on an old device shows the visitor as logged out and gated pages send them to Login. Every endpoint that needs a login (`booking.php`, `cancel_booking.php`, `get_bookings.php`, `availability.php`, `update_avatar.php`, `update_name.php`, `change_password.php`, `resend_verification.php`, `staff_bookings.php`, `staff_cancel_booking.php`) adds `|| !session_user_is_current($conn)` to its login check and answers 401. A new endpoint that needs a login does the same, after `db_connect.php`.
- A session with no `session_version` key (one that existed before the deploy) counts as 0, so the deploy logs nobody out.
- The device doing the reset is logged out too. The "Password changed" message (`password_reset` in `Notify.js`) and section 5 of `Privacy-Policy.html` say so.

The whole flow is in `Forgot-password.html`, `Forgot-password.js`, `request_reset.php` and `forgot_password.php`.

### Game list

The games are a hard-coded JavaScript array, `BOARDGAMES` in `Assets/JS/Games.js` (218 of them), not database rows. To add a game, add an object with `{ name, category, players, duration, image, description, tags[] }` to the array, put the original image in `Assets/Images/`, run `node tools/make-covers.mjs` and use the `Assets/Images/Covers/<name>.webp` it makes. Keep `players` as `"2-4"`, `"3+"`, `"2 or 4"` or a single number and `duration` as `"30-60 min"` or `"90+ min"`: `gameFitsPlayers()` and `gameMinutes()` read those shapes for the picker and the Collection filters. The time groups (`GAME_TIMES`) are: quick when the longest time is 30 minutes or less, about an hour when it overlaps 40 to 75 minutes, a long evening when it can run 90 minutes or more. Every player count and time has at least 5 games. Write the description in the style of the others (see [Writing style](#writing-style)).

Every category used in the array needs an `<option>` in the filter dropdown in `Collection.html`, or nobody can filter to its games. The current categories are Party, Family, Abstract, Strategy, Dexterity, Thematic, Word Game, Cooperative, Card Game, Bluffing, Deduction, Social Deduction, Puzzle, Kids and Horror, plus the one-game categories Adventure, Casual, City Building, Classic, Duel, Memory, Negotiation and Storytelling. Collection search matches names, tags and the category: every typed word has to appear somewhere, and capitals, accents and punctuation don't matter (`gameMatchesSearch()` in `Games.js`).

Resize new cover images to about 900px on the longest side before committing them, to match the rest (see below). `make-covers.mjs` makes the smaller copy visitors get.

### Image sizes

The site shows the WebP copies in `Assets/Images/Covers/` (made with ffmpeg by `tools/make-covers.mjs`, which only does new covers; `--all` does every one). They're 7.9 MB together, against 22.9 MB for the originals, which stay in `Assets/Images/` as sources and are left out of the release zip if no page uses them.

Every file in `Assets/Images/` was resized to 900px on its longest side and re-encoded with Pillow (JPEG quality 82, PNG `optimize=True`, WebP quality 82). The exceptions are `Avatars/`, `favicon_io/` and the 5 `.avif` files, which were already small. File names and formats didn't change, so the `image:` paths in `Boardgame.js` didn't need edits. The folder went from about 96MB to about 24MB (75% smaller) with no visible loss at card-thumbnail sizes.

`ThreeFrogsPlace.jpg` (1920px) was the old hero background. Since the 2026-12-22 redesign no page uses it directly: the home page shows `ThreeFrogsPlace-1000.webp` (1000×1328, 186 KB), made from it with ffmpeg. Keep the original as the source. `hero-table.webp` is a cut-out render of the finished 3D table; if the table's look changes, render it again (a screenshot of the canvas at the end of the story, background removed) so the still picture matches.

The cover `<img>` templates in `Boardgame.js` and `Home.js` have `loading="lazy" decoding="async"`. That matters because `Collection.html` puts all 218 cards on the page at once; this way the browser only fetches the images you scroll to.

### PHP endpoint conventions

- Every endpoint sets `ini_set('display_errors', 0)` and `error_reporting(E_ALL)`, so errors go to the server log, never the browser.
- Every endpoint sets `Content-Type: application/json`.
- Endpoints that use the session call `secure_session_start()` from `Assets/PHP/security.php`, never plain `session_start()`. It sets the `HttpOnly`, `Secure` and `SameSite=Lax` cookie options first.
- They all use `require_once("db_connect.php")`.
- Read text fields with `text_field($_POST, 'email')` (or the decoded JSON body), not `$_POST[...]` directly. A field sent as an array then counts as empty instead of crashing `trim()`.
- Each has a local `respond($status, $data)` helper that prints JSON and calls `exit`.
- Booking and cancellation endpoints take a JSON body (`php://input`); login-type endpoints take a form POST.
- Passwords use `password_hash` and `password_verify` (bcrypt).
- `signup.php` and `update_avatar.php` both check avatars against `AVATARS` in `security.php`.
- Never put `$conn->error`, `$stmt->error` or any exception message in a JSON response. Log it with `error_log()` and return a general message.
- `db_connect.php` turns on `MYSQLI_REPORT_STRICT`, so every database error is thrown as a `mysqli_sql_exception`, and `if (!$stmt)` checks after `prepare()` never run. Catch exceptions where you need a fallback, as the rate-limit helpers in `security.php` do. Anything uncaught reaches the `set_exception_handler` in `db_connect.php`, which logs it and returns a general JSON 500 rather than an empty body the frontend can't read.
- Outgoing email goes through `send_site_email($to, $subject, $body)` in `security.php`: plain text, from `noreply@threefrogsboardgame.com`. Links in emails use `site_url()` (the optional `SITE_URL` from `db_config.php`, or `https://threefrogsboardgame.com`). Never build links from the `Host` header.
- In the frontend, any server- or user-provided text that goes into `innerHTML` passes through `escapeHtml()` from `Notify.js`.

### Security hardening

- CSRF protection. `Assets/PHP/security.php` provides `csrf_token()` and `verify_csrf_token()`. `check_session.php` gives every page a `csrfToken`, and the page scripts send it back as `csrf_token` (a form field, a JSON field or an `X-CSRF-Token` header) on every request that changes data. They fetch it with `tokenFor()` right before sending, never from page load: the session may have changed in another tab. `login.php`, `signup.php`, `booking.php`, `cancel_booking.php`, `update_avatar.php`, `update_name.php`, `change_password.php`, `resend_verification.php` and `staff_cancel_booking.php` reject requests without a valid token. Wire any new endpoint that changes data into the same pattern.
- Rate limiting. `rate_limit_exceeded()` and `record_attempt()` in `security.php` use the `rate_limits` table, keyed by action and identifier (IP and/or email). They cover `login.php` (per IP and per email), `signup.php` (per IP), `request_reset.php` (per IP and per email), `forgot_password.php` (per IP), `verify_email.php` (per IP) `change_password.php` (per email, 5 wrong tries in 15 minutes) and `resend_verification.php` (per email, 3 an hour). If the table doesn't exist, the limits switch off rather than block anyone, so a missed migration can't lock every user out. Create the table (`Data/schema.sql`) to enforce them. Before 2026-09-29 this wasn't true: strict mysqli mode threw on the missing table and crashed login, signup and reset. The helpers catch it now, which was verified locally by renaming the table.
- Session fixation. `login.php` and `signup.php` call `session_regenerate_id(true)` right after setting `$_SESSION['user']`.
- Log out everywhere on reset. A password reset bumps `users.session_version`, and every logged-in request checks it (see [Session versions](#session-versions)).
- Server hardening. The root `.htaccess` forces HTTPS in production, but skips the redirect when `HTTP_HOST` is `localhost` or `127.0.0.1` (with or without a port) so local development works on any port. It sets security headers (CSP, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS), turns off directory listings, serves `404.html` through `ErrorDocument`, and blocks web access to every `db_config*.php` and to `*.xlsx`, `*.sql`, `*.log`, `*.md`, `.git*` files and scripts (`.sh`, `.py`, `.mjs`), plus the `tests/`, `tools/`, `release/` and `Data/` folders. The CSP's `script-src` is only `'self'`, since the site loads no third-party scripts (Three.js is hosted in `Assets/JS/vendor/`), and `font-src` is only `'self'` (the font is in `Assets/Fonts/`). Keep it free of `unsafe-inline` and `unsafe-eval`. If you need an inline `<script>` or an `onclick=` attribute, attach an event listener from a script file instead (`Booking.js` shows how the old `authPopup` button `onclick`s were replaced).
- Links with `target="_blank"` must have `rel="noopener noreferrer"` to prevent reverse tabnabbing (see `About.html`).

## Home page

`index.html` is the one page with its own stylesheet (`home.css`) and scripts (`Games.js`, then `Home.js` in `<head>`; Hero3D.js and Three.js only on demand). `<body class="page-home">`.

- **The story** (`#story`, 300svh tall, its stage pinned): "Three" top left and "Frogs" bottom right, as letter tiles that drop in. The `<h1>` carries the name once for screen readers; the tile words are `aria-hidden`. Three `.story-panel`s sit in one grid cell and swap as you scroll (`is-active`; the others fade out and get `pointer-events: none`). Panel 1 has "Book a table" and "Find a game", panel 3 "Pick a game" (to `#picker`). If a keyboard user tabs into a panel that isn't showing, `focusin` scrolls the story to it. Without JavaScript the panels flow down the page, and on tall screens the picture sits above them (`html:not(.js)`).
- **The 3D table** (`Hero3D.js`, `startStory()`): loaded with a dynamic `import()` after the `load` event, never for reduced motion, Save-Data, or no WebGL. Phones and weak devices (coarse pointer, 4 GB or less memory, 4 cores or fewer) get the lite version: fewer pixels and no shadows. A frame-time watchdog drops quality if frames get slow, and a lost WebGL context hands over to the still picture. `freeArea()` keeps the table in the space the text doesn't use, and adds `is-cramped` (table hidden, text only) when that space is under 130px tall or 160px wide.
- **The still picture**: `hero-table.webp` sits in `.story-still` and shows whenever the 3D table doesn't (no JS, reduced motion, no WebGL, failure). It's hidden on short wide screens (`max-aspect-ratio: 11/10` and `max-height: 640px`) where it would cover the text.
- **The picker** (`#picker`, `setUpPicker()`): a plain form of radio buttons (`players` 1 to 8, `time` quick / hour / long), so arrow keys work. `data-time` on the section sets its colour. Each change deals three random games that fit (`gameFitsPlayers()` + `GAME_TIMES`) into `#pickerTable`, updates `#pickerBook` ("Book a table for N", `Booking.html?people=N`) and `#pickerCount` (`aria-live`). Without JavaScript `#pickerTable` keeps a sentence linking to Collection.
- **The shelf** (`setUpShelf()`): 16 random covers in `#shelfRow`, each a `figure` with a visually hidden name. The row clips at the right edge on purpose; each `.shelf-box` is `position: relative` so its hidden caption stays inside the clip (without that the page grew about 2,000px wide). Logged-in visitors get "See all 218 games"; others keep "Log in to see all 218" and "Sign up".
- **Magnetic buttons** (`.magnetic`): mouse and trackpad only, never with reduced motion; the button follows the pointer a little on a spring and settles back.
- **Reveals** (`.reveal`): each section's parts rise 24px and fade in, 80ms apart, once, when it enters the screen. Without IntersectionObserver or with reduced motion they're shown straight away.
- The `[data-game-count]` spans hold "218" in the HTML and get `BOARDGAMES.length` from the script.

## Design system

The 2026-12-22 redesign replaced the cream, gold, Righteous and Poppins look. The idea comes from the café itself: its frog statue and its game tables. One typeface, colour that fills whole sections, no ornaments.

### Tokens (CSS custom properties at the top of `Boardgame.css`)

| Token | Value | Usage |
|---|---|---|
| `--ground` | `#0c2418` | Deep forest: the background of every page |
| `--ground-2` | `#143424` | One tone step up: form panels, cards, booking rows, footer |
| `--ground-3` | `#1e4532` | One more: secondary buttons, read-only fields |
| `--ink` | `#f6eedb` | Cream text (15:1 on `--ground`) |
| `--ink-soft` | `#c4d0be` | Secondary text (8:1 on `--ground-2`) |
| `--sun` | `#f6c431` | The main action, links, focus rings (10:1 on `--ground`). `--sun-press` `#e9b41c` on hover. |
| `--frog`, `--tangerine` | `#5fbf45`, `#f27e2c` | Home page fields only (picker colours, "Find us") |
| `--on-colour` | `#0c2418` | Text on sun (10:1), frog (7:1) and tangerine (6:1); also the `.btn-ink` fill |
| `--paper` | `#ffffff` | The well behind game covers (the photos have white backgrounds) |
| `--color-accent-text` | `var(--sun)` | Kept name (the tests look for it): gold links and text |
| `--color-input-border` | `#8aa394` | Field edges, 5:1 on `--ground-2` |
| `--color-danger-text` / `--color-danger` / `--color-danger-well` | `#ffab9e` / `#c62828` / `#3b1f1c` | Red text on dark, filled red buttons, error boxes |
| `--color-success-text` / `--color-success-well` | `#b9eca5` / `#1c3d26` | Success text and boxes |
| `--ease-out` | `cubic-bezier(0.23, 1, 0.32, 1)` | All UI motion; `--transition-fast` 150ms, `--transition-base` 220ms |
| `--navbar-height` | `68px`, `60px` at 768px and below | Sticky offsets, `scroll-padding-top` |
| `--alphabet-nav-w` | `48px` | The A to Z rail on Collection |
| `--margin` | `clamp(16px, 2.2vw, 32px)` | Side margins everywhere (`--page-padding-x` points to it) |
| `--radius` | `14px` | Panels, cards, photos. Buttons are full pills. |

`:root` has `color-scheme: dark`, so native date and time pickers and scrollbars come out light-on-dark. Don't put a `filter: invert()` on the picker icons; that turns them dark again.

### Typography

One family: Schibsted Grotesk, self-hosted in `Assets/Fonts/` (variable weight, `latin` and `latin-ext` subsets, `font-display: swap`). Every page preloads the `latin` file. Headings are weight 800 with tight tracking. Five sizes: `--step-small`, `--step-body`, `--step-lead`, `--step-head`, `--step-display` (the big names, the 404 code). Inputs stay at 16px.

### Layout

- Collection cards: `.game-grid` is `repeat(auto-fill, minmax(15rem, 1fr))`, so it fills as many 15rem columns as fit. The cover sits in a 4:3 white box (`.game-cover`, the image absolutely placed with `object-fit: contain`, so tall covers can't stretch it).
- Collection filters: four in a row on wide screens; at 900px and below search goes full width over two pairs; at 420px and below category also goes full width with players and time side by side; under 360px everything stacks.
- Forms: one column in a `--ground-2` panel, 34rem wide at most (44rem for the Dashboard). `.field-row` puts two fields side by side (start and end time), one column at 380px and below.
- The hour buttons (`.hours`) are five in a row, and fewer when a time wouldn't fit in its button (3.5rem). A chosen hour is `aria-pressed="true"` and sun; a full or past one is disabled with a line through the time. Keep their visible text as their name (no `aria-label`).
- Account boxes on the Dashboard (`.account-edit`) are plain `<details>` with a chevron, on the panel tone.
- Home sections stack into one column at 860px and below; the picker's three cards become a swipeable row with snap points at 900px and below.

## Design rules

These came with the 2026-12-22 redesign (taste-skill, Emil Kowalski's design-engineering rules, Impeccable and UI/UX Pro Max). The accessibility and behaviour rules from the 2026-10-19 pass still hold. Keep new work inside them.

- No eyebrows (small labels above headings), no 01/02/03 numbering, no rows of icon cards, no gradients, no purple, no glass or blur, no emoji icons, no monospace, no tiny uppercase labels. Headlines stay at two lines or fewer.
- Surfaces separate by a tone step (`--ground` → `--ground-2` → `--ground-3`) or a field of colour, never by thin lines or shadows. Only things that really float cast a shadow: dialogs and toasts. The `box-shadow` rings on focus, avatars and outline buttons are zero-blur rings, tagged `taste-skill-ignore` for the lint.
- No coloured bar down one side of a card or box (a "side-tab"). Booking rows on Dashboard and Staff had one until the 2026-12-22 Impeccable check; a cancelled booking is told apart by its "Cancelled by the café" badge and muted text.
- Text that can wrap keeps a line height of at least 1.3 (body 1.5 to 1.6); only one-line display type goes tighter.
- `--sun` is for the main action and links. "Book a table" is always the sun pill, in the navbar too. A section on a sun, frog or tangerine field uses `--on-colour` text and `.btn-ink` buttons; check that a section-wide `a { color }` rule doesn't also hit its `.btn` (it did once: forest text on a forest button).
- Contrast is measured, not eyeballed: 4.5:1 for text, 3:1 for large text, field edges and focus. The token table above lists the pairs. Letters on the A to Z rail with no games are disabled links at 3.6:1, which WCAG allows for disabled controls.
- Everything interactive has a visible focus: a 3px sun outline (`--on-colour` on the coloured home sections). The first Tab reaches "Skip to content". Fields use the sun border plus a sun ring.
- Motion has a purpose, uses `--ease-out`, animates only `opacity` and `transform`, and stays under 300ms for UI (the story, the reveals and the dealt cards are longer because they're the page's own moments). Buttons press to `scale(0.97)`. `prefers-reduced-motion` keeps fades and drops all movement, the 3D table and the magnetic pull.
- The 3D table is a bonus, never the content: every word and link on the home page works without it, without JavaScript and without WebGL.
- Use only real content: real games from `Games.js`, the café's real photos, real hours and rules. No invented reviews, prices, events or numbers.
- Panels that sit straight in `<body>` need `width: calc(100% - 2 * var(--margin))` as well as `max-width` (the body is a flex column, and auto margins shrink a flex item to its content). The footer has `margin-top: auto`.
- Grid columns that hold form fields use `minmax(0, 1fr)`, and the fields `min-width: 0`; a plain `1fr` lets a time input push the form off the screen.
- A hidden element with `position: absolute` needs a positioned ancestor inside any `overflow: hidden` box, or it escapes the clip and widens the page. It has happened twice (the shelf captions, and the avatar picker's radio buttons).
- `[hidden]` is `display: none !important` in `Boardgame.css`, so a button's own `display` can't make a hidden one show.
- Nothing important is hover-only. Hover effects sit in `@media (hover: hover) and (pointer: fine)`.
- Hidden UI also leaves the tab order: the phone menu closes with `visibility: hidden` and animates only `opacity` and `transform`.
- Form messages use classes, not inline colours: `<p class="form-error">`, `.form-success`, and the result boxes tint themselves with `:has()`.
- Headings don't skip levels. Each page has one visible `h1` (Staff has two, but only one shows at a time).
- Dialogs (`#authPopup`, `#cancelPopup`, `#staffCancelPopup`) have `role="dialog"`, `aria-modal` and a label; opening one moves focus to the safe choice, Escape closes the cancel dialogs, and `openDialog()` keeps Tab inside.
- `select` draws its own chevron as a background image: set `background-color`, never the `background` shorthand.
- On the Collection page each `.letter-group` carries the padding and the rail offset, so letter headings line up with their cards.
- After changing CSS, check in a browser with the cache cleared, or bump the tag: a browser that loaded the same `?v=` before keeps the old files.

## Behaviour to preserve

- Every page has the three static links (Home, Booking, About) in `<ul class="nav-links" id="navLinks">`, with `aria-current="page"` on its own, and `<button class="nav-toggle" id="navToggle" ...>`. `Navbar.js` adds what depends on who's here: Log in and Sign up, or Staff, the account link and Log out. Log out is a button.
- Every page has one `<main>` around its content and, if it needs JavaScript, a `<noscript>` message.
- `Navbar.js` opens and closes the hamburger menu by toggling `.nav-open` on `#navLinks` and `aria-expanded` on `#navToggle`. Clicking outside the menu or pressing Escape closes it.
- `Boardgame.js` is the Collection page only, and `index.html` doesn't load it. The game list lives in `Games.js`, which both pages load before their own script. `BOARDGAMES` is frozen: copy it before sorting or shuffling (`[...BOARDGAMES]`).
- `Collection.html` needs `<body class="page-collection">` so the CSS can add `padding-left` to the grid and search bar to clear the fixed alphabet nav. No other page has this class.
- The alphabet nav only shows on screens 769px and wider (`display: none` below that). It's `position: fixed; left: 0; width: var(--alphabet-nav-w)`.
- Inputs and selects stay at `font-size: 1rem` (16px) so iOS doesn't zoom in on focus. The global reset in `Boardgame.css` sets this; don't override it with anything smaller.
- Anything interactive has `min-height: 44px` and `touch-action: manipulation`. Keep that for new controls.
- Card details are always visible; hover effects sit in `@media (hover: hover) and (pointer: fine)`, so only mouse and trackpad users get them. Do the same for new hover effects.
- The navbar, footer, popups, toasts and the scroll-to-top button use `env(safe-area-inset-*)` to clear phone notches and home bars. Keep that on new fixed or sticky elements.
- The edit-avatar pencil is 32px but has an invisible `::before` ring that makes its tap target 44px.
- Avatars are stored as relative paths such as `Assets/Images/Avatars/Clam.jpg`. `signup.php` and `update_avatar.php` both check them against the allowed list.
- The home page picker and shelf shuffle a copy with `shuffled()` (Fisher-Yates). The Collection page sorts a copy with `localeCompare`.
- `Booking.js` reads `?people=` and fills the people field only if it's empty and the number is 1 to `MAX_PEOPLE`. It's a convenience; the server checks the number as before.
- `Collection.html` keeps its filters in the URL: `?q=`, `?category=`, `?players=` (1 to 8) and `?time=` (`quick`, `hour`, `long`). "Clear filters" empties the fields and removes them from the URL with `history.replaceState`.
- `index.html` loads `Home.js` in `<head>` (it must add the `js` class before the first paint) and `Notify.js`, `Games.js`, `Navbar.js` at the end of `<body>`. No page links Three.js; Hero3D.js imports it.
- The Booking page fills the email field from the session and makes it `readOnly`. After a successful booking, `bookingForm.reset()` runs and the script fills the email and name in again, so back-to-back bookings work.
- `db_config.php` is git-ignored. Never commit real credentials. The file has to exist on the server and locally, but not in version control; use `db_config.example.php` as the template.
- `Booking.html`, `Dashboard.html` and `Staff.html` ship their real content with `class="hidden"` next to a visible `.loading-state`. The page script removes `hidden` only once it knows the right state (see [Loading states](#loading-states)). Don't go back to showing content first and hiding it after the fetch; that's the flash-of-content bug this replaced.
- Every page's footer has the `.footer-links` paragraph for `Terms-of-Use.html` and `Privacy-Policy.html` (see [Legal pages](#legal-pages)) and the `.copyright-years` span. Copy the whole footer from an existing page for a new one.
- A new page copies the head, navbar and footer from an existing page, loads `Notify.js` first and `Navbar.js` last, and goes into the page loop in `tests/checks/pages.sh` and the views in `tests/browser/looks.mjs`. Staff or utility pages also get `<meta name="robots" content="noindex, nofollow" />` and stay out of the sitemap.
- `404.html` keeps its `<base href="/" />` and the other pages don't get one (see [404 page](#404-page)).
- Every `Assets/CSS/*.css` and `Assets/JS/*.js` link on every page ends in the same `?v=YYYY-MM-DD` tag. Browsers now keep those files for a **year** (`.htaccess`), so a deploy that changes CSS or JS without a new tag leaves returning visitors on the old files. Whenever you change any CSS or JS file, run `bash tools/bump-version.sh` (it uses today's date; pass `2026-12-24-2` for a second deploy on one day). `tests/checks/pages.sh` fails if a link has no tag or the pages disagree. Images aren't tagged; browsers keep them for a week.

# CLAUDE.md

Guidance for Claude Code (claude.ai/code) when working in this repository.

## Project overview

Prambanan Batik is a PHP/MySQL catalog of Indonesian batik with customer reviews. Visitors buy through Shopee or Tokopedia links. There's no build step: plain PHP on Apache (XAMPP/WAMP locally, shared hosting in production).

## Working agreement

- **The owner commits and pushes himself.** Never run `git commit` or `git push`, and don't offer to. Leave changes in the working tree and list the changed files at the end. He often commits during a session, so check `git status` before calling anything "uncommitted".
- **Docs are part of every change.** In the same turn, update this file, `README.md` (features, setup, troubleshooting, and a Version history entry) and the Claude memory notes. When setup or run details change, also update the project summary in the root `D:\My Projects\.claude\CLAUDE.md`.
- **Test for real.** Run changes against the local database and look at them in the browser (see Local development). Reading the code isn't enough.

## Writing style

On 2026-10-15 the owner had all visitor-facing text, the admin messages and both docs rewritten with the Humanizer and Stop Slop skills. Keep new text in the same style.

- Visitor-facing text (pages, meta descriptions, banners, the social image) uses a plain, friendly shop voice: "we", everyday words, short sentences. No hype words such as authentic, premium, exquisite, vibrant, stunning, masterpiece, seamless or "trusted".
- Admin messages say what happened and what to do next, as full sentences with a full stop: "Your session expired. Reload the page and try again.", "We couldn't find that product.", "Category saved." Don't add "successfully".
- Headings, buttons and labels use sentence case ("Batik collection", "Save product", "Log out"). "Log in" and "Log out" are verbs; "login" is only a noun. "Terms of Use" and "Privacy Policy" keep capitals because they're document names.
- No em dashes anywhere: pages, admin, code comments or docs. Use a comma, a colon, parentheses or a new sentence.
- Don't make claims nobody has confirmed. The site doesn't know who makes the batik, how it's made or where it comes from, so sample text describes the style of each piece ("batik tulis is drawn with a canting") and never invents "master artisans", "limited edition" or "verified" reviews.
- The legal pages are plain English, but their promises are binding. Don't change what they promise without changing the code to match, and the other way round. When their wording changes, bump the hard-coded "Last updated" month.
- The sample products (`get_sample_batik_products()` in `functions.php` and `seed.sql`) are named and described to match their photos. If you swap a photo, check the name and description still fit.

## Design rules

On 2026-12-22 the owner had the site redesigned (README v3.0.0) with the Impeccable, taste-skill, Emil Kowalski and UI/UX Pro Max skills. This replaced the old espresso, copper-gold and cream look and the Cormorant Garamond and Inter fonts. The design system is written down in `DESIGN.md` (with its sidecar `.impeccable/design.json`), the product brief in `PRODUCT.md`, and the home page brief in `.impeccable/surfaces/index-php.md`. Read `DESIGN.md` before changing any visual detail. The rules below are the ones that are easy to break.

**The look ("The canting table").** Batik gets its pattern by keeping dye out: wax goes on with a canting, the cloth goes into the dye, and the waxed lines stay the colour of the cotton. The home page is one big cloth that a canting waxes as you scroll; then the dye rises, the wax lifts, and the finished cloth pulls back so you can pick a motif. Every other page borrows a piece of the same cloth.

- **Colours** are CSS variables in `styles.css`: `--cotton` `#efece4` (page and cloth), `--ink` `#141414` (text, primary buttons, focus rings on light), `--ink-soft` `#4f4b44` (secondary text, 7.4:1), `--wax` `#d9a441` and `--glow` `#ffd27a` (lines, rings and fills only, **never text on cotton**), and `--star` `#8a5212` (filled stars). Each motif has a dye and a deep shade (Parang indigo, Kawung soga brown, Truntum red, Mega Mendung blue). `html[data-motif]` sets `--dye` and `--deep` from the motif on show, so **a dark surface always uses `--deep` / `--dye`, never a fixed colour**.
- **One typeface**, Bricolage Grotesque, self-hosted in `assets/fonts/` (latin and latin-ext woff2). The CSP is `font-src 'self'`; don't load fonts or scripts from another host. Display text is at most 6rem and never tighter than -0.04em.
- **Square corners** (0px) on buttons, chips, cards, labels and photos. Admin text fields alone round to 2px. **No drop shadows**, except the magnifier lens; use a solid ground or a border instead.
- **No eyebrows.** Nothing small above a heading: no kickers, no 01/02/03 numbers, no rows of icon cards.
- **`.on-dark`** on any block with a dye background flips buttons to cotton, text to cotton and focus rings to glow. The motif picker, the collection head, the 404 page and the product's motif note all use it. Forgetting it gives an ink button on deep indigo with an invisible focus ring.

**Motifs and culture.**
- Every motif lives in `motifs.php`: name, search terms, dye colours, a short summary, its meaning and **a source link** (the Yogyakarta palace for Parang and Kawung, Indonesia's tourism ministry for Truntum and Mega Mendung). The page shows the source next to the meaning. Don't add a motif without a good source, and don't draw one motif under another's name.
- Each motif is drawn once, as SVG shapes on one tile. `render_motif_defs($scale)` prints them as `<pattern id="mp-{slug}-wax|cloth|mask">` for still pictures and swatches, and `motif_cloth_json()` hands the same shapes to `cloth.js`, so the 3D cloth and the stills always match.
- **No sacred images as decoration**: no Prambanan temple or its reliefs, deities, garuda wings (sawat, lar), meru, naga, huk or cemukiran. The comment at the top of `motifs.php` explains why.
- A product "has" a motif when its name or description contains one of the motif's `terms`. `products.php?motif=slug` filters on that (`motif_where_clause()`), and a product page whose text names a motif takes that motif's colours and shows a "The motif" note with its source. Unknown slugs are ignored.

**Page variables** (set before `include header.php`, next to `$page_title`): `$body_class` (`page-home` lays the header over the cloth; `header-dyed` puts it on the deep dye, used by the collection and 404), `$page_motif` (a slug from `motifs.php`, default `parang`, printed as `html[data-motif]`), `$load_cloth = true` (home only) so `footer.php` adds `cloth.js` as a module script, `$noindex = true` (searches and lists with nothing in them) and `$structured_data` (arrays that `header.php` prints as JSON-LD).

**The cloth (`assets/js/cloth.js`).** Plain WebGL1 with no library, so it stays light on phones (the brief allowed Three.js, but it wasn't needed). It reads `#motif-data` and the story blocks' `data-stage` (plain, wax, dye, done, pick) and draws the stage as you scroll. Weak devices (phones, 4 cores or less, 4 GB or less, Save-Data) get a lighter version: fewer segments, a smaller texture, about 30fps and no mouse ripple. Drawing stops while the story is off-screen or the tab is hidden, and a lost GPU context falls back to the still picture. **Reduced motion, no WebGL and no JavaScript show `.story-still` instead**, an SVG of the same cloth that switches stage with the text. Its default in the HTML is `data-stage="plain"`, so with JavaScript off the hero text sits on cotton, not on dye. Story text always sits on a cotton `.story-label`, never straight on the pattern. The flat cloth renders exactly `--cotton`, which is what keeps that text readable.

**Product magnifier** (`initMagnifier()` in `main.js`). A 200px lens at 2.5x follows a fine pointer. On touch, a tap zooms and a drag pans. A "Zoom in" toggle button (`aria-pressed`) works with the keyboard: arrow keys pan and Escape closes. It reads the full-size photo, so real photos should be at least 1600px wide.

**Kept from the 2026-10-20 design pass** (still binding):
- **Contrast (WCAG AA):** 4.5:1 for body text, 3:1 for large text. The 2026-12-22 audit measured every text element on every public and admin page against its real background.
- **One `<h1>` per page.** The site name in `header.php` is a `<p class="logo">`. Don't skip levels.
- **Keyboard:** a skip link to `<main id="main" tabindex="-1">` on every page, one 2px `:focus-visible` ring 3px out (ink on cotton, glow on dye and in the footer), `aria-current="page"` on navs. Never `outline: none` without a replacement. Product cards draw their ring on the title link's `::after`, which covers the whole card.
- **Touch:** buttons at least 48px tall (44px for `.btn-small` and quiet links), inputs and selects 16px on phones so iOS doesn't zoom.
- **Hover only under `(hover: hover) and (pointer: fine)`.**
- **Motion:** `--ease-out` (`cubic-bezier(0.23, 1, 0.32, 1)`), `--fast` 160ms for press, `--base` 200ms for hover fills. Buttons press to `scale(0.97)`. Name the transitioned properties; never `transition: all`. Under `prefers-reduced-motion` the cloth is replaced by the still picture, reveals are plain fades and smooth scrolling is off.
- **Star ratings** come from `get_star_rating()`; **screen-reader text** uses `.visually-hidden`; category tags are sentence case.
- **Admin on phones:** below 768px the sidebar is a sideways-scrolling bar (`admin.js` scrolls the current link into view), wide tables scroll inside `.table-section`, and `.nowrap` keeps SKUs and prices on one line. **Every box that scrolls sideways needs `position: relative`**: `.visually-hidden` text is absolutely positioned, and without it the hidden labels in the table's buttons stretch the whole page (found on 2026-12-23).
- **Admin styles live in `admin.css`**; a new admin page must not rely on classes that exist nowhere.

**The admin panel is the same material, turned down.** `admin.css` uses its own `--admin-*` variables: a cotton page, white-ish cards, ink buttons with cotton text, an indigo sidebar with the current page in wax and a 3px wax edge, sentence-case table heads, and brick (`#a8321f`) for deletes. Row actions in tables (`.action-buttons`, `.review-actions`, `.image-actions`) are **outlined**, not filled, so a long table isn't a wall of black and red. The login page (deep indigo, cotton box) is styled by `body.login-page` in the same file.

**Added on 2026-12-23.**
- **Filters:** `.filter-form` on the collection sends itself only when a menu is changed with a pointer. From the keyboard you press Show, because arrow keys change a `<select>` at every step.
- **Photo morph:** `@view-transition` plus the name `product-photo`, set by `initPhotoMorph()` on the one card you clicked, grows its photo into the product page. It only exists under `prefers-reduced-motion: no-preference`, and browsers without it just load the page.
- **Dye rise:** `.collection-cloth.is-dyeing` fills the collection's cloth from the bottom when a motif is chosen. Off with reduced motion.
- **Nothing is hidden unless the script runs.** Styles that start something invisible begin with `.js`. A small inline script in `header.php` (`JS_FLAG_SCRIPT` in `config.php`) adds that class and takes it off again if `main.js` hasn't set `window.pageReady` by the `load` event.
- `[hidden] { display: none !important; }` in `styles.css` keeps a `display` rule from showing something marked `hidden`.

## Still to do

Check here first when you start a session on this project.

- **`CONTACT_EMAIL` is still the placeholder** (`hello@prambananbatik.com`). The owner hasn't given a real address yet. Set it with the `CONTACT_EMAIL` env var or `.env` before production.
- **The products, photos and reviews are samples.** The owner said on 2026-12-22 that there are no real photos yet. What has to be replaced before launch:
  - the 8 Unsplash photos (in `seed.sql` and `get_sample_batik_products()`). They're free stock photos of real batik, chosen by eye on 2026-09-30, and only 600px wide. Real photos should be at least 1600px wide, because the magnifier zooms into the full-size file. If you ever pick other stock photos, avoid `plus.unsplash.com`, which needs a paid Unsplash+ licence;
  - the 8 sample products and the 10 seed reviews in `seed.sql`;
  - in preview mode only: the 3 made-up reviews in `product.php` (Siti Nurhaliza, Bambang, Dewi) and the made-up `rating_count` values (97 to 405) in `get_sample_batik_products()`.
- **The site says nothing about the business.** The owner chose this on 2026-12-22. Don't add who makes the batik, where it comes from or how old the shop is until the owner says so. The 2026-12-22 redesign removed the last "handmade" and "made by hand" claims (the tagline, the meta description, the social image).
- **Deploying.** Set `BASE_URL` to the real domain (it drives canonical and Open Graph URLs, `robots.txt` and the sitemap), and switch `.htaccess`'s `ErrorDocument 404` to `/404.php` at the domain root.
- **The regression script is `prambanan_batik_checks.sh`.** It was rewritten on 2026-12-23: 248 checks in about a minute, on a throwaway database it creates and drops itself (`prambanan_batik_test`; the name must end in `_test`), with its own limited database user, random admin and two PHP servers (one with the database "down"). It never opens the dev database. It needs the database server running and a root account (settings at the top of the file: `DB_PORT`, `TEST_DB_ROOT_PW`, `PHP_BIN`, `MYSQL_BIN` and so on), exits with 1 when something fails, and also fails on any PHP warning. Run it after any change. Some checks match exact page wording, so update them when the copy changes. `.github/workflows/prambanan-batik.yml` (repository root) runs it on GitHub with MySQL 8 and checks the syntax on PHP 7.4 and 8.4. **That workflow couldn't be run locally, so look at its first run after the push.**
- **Optional idea the owner was offered (not requested yet):** uploading product photos to the server instead of pasting URLs. It needs the owner's OK, server space and a `finfo` type check. The unused upload settings and helper were removed on 2026-12-23.
- **Not tried yet:** a real phone.

**2026-12-23 check and improvement pass (README v3.1.0), not deployed.** The owner asked for a full check with direct fixes, then improvements to the workflow, design and system. The fixed bugs and new parts are listed in the README's version history. The look, the schema, the prices and preview mode didn't change; what the admin panel does did grow (search, export, photo order). Checked with 248 checks on MariaDB 10.4 (PHP 8.2) and MySQL 8.4 (PHP 8.2 and 7.4), axe on every public and admin page at 375 and 1366px, a 320 to 1920px sweep, keyboard, reduced-motion, no-WebGL and no-JavaScript runs in Edge, an Apache run and a security read of the changed code. Things to keep:
- **Public pages have no session.** Don't call `session_start()` outside `admin/auth.php`: it brings back the cookie and `no-store`, and makes `privacy.php` wrong.
- **No inline scripts.** The CSP is `script-src 'self'` plus the hash of `JS_FLAG_SCRIPT`. No `onclick=`, no `<script>` blocks (JSON-LD and `application/json` data are fine, because they don't run).
- **Every admin form that worked ends in `flash()` + `admin_redirect()`**, so a reload can't send it twice.
- **`db_connect.php` turns on strict SQL mode for its own connection**, so a value that's too long fails locally as it would in production.
- **axe reports the logo and headline on the home page once you've scrolled past them.** That's a false alarm: they're off screen, and axe compares them with the page's dark background.

**2026-12-22 redesign (README v3.0.0), committed, not deployed.** A full new look, see Design rules. No database, login, security, preview-mode, price or admin-behaviour change. Checked with the check script (110 checks, in strict mode), a WCAG AA contrast audit of every public and admin page, a keyboard pass, reduced motion and no-WebGL runs, and a browser sweep from 320 to 1920px of 17 public and admin pages with no sideways scroll. The owner picked the "canting table" idea from three and asked to finish the whole site in one go, so the home hero wasn't shown for approval separately. He looked at the finished site and approved it the same day, then asked to finish it. That finishing pass redrew the favicon set and the photo placeholder in the new colours (with a builder, see Favicon set) and added category pages, and motif pages that have products, to `sitemap.php`.

**2026-12-17 fix pass (README v2.13.0), committed and pushed (`a535356`), not deployed.** Every bug was reproduced first, with MariaDB in strict mode. The 90-check script passes in strict and in XAMPP's default mode with no PHP warnings, and the public and admin pages pass a browser check at 375 and 1280px. The dev database was restored from a dump afterwards. No schema change and no new env var. Admins who are signed in during the deploy have to sign in again once. Things to keep:
- **Prices go through `is_valid_price()`** (form and import). `350.000` passes `is_numeric()` and `<input type="number">`, and means Rp 350 to PHP and MySQL.
- **The database connection uses PHP's time zone** (`SET time_zone` in `db_connect.php`). `TIMESTAMP` columns are read with `strtotime()`, so the two must agree.
- **Database down means 503** (`send_unavailable_status()`), an empty catalog stays 200. See Preview mode.
- **Don't intercept `#` links in JS.** `initSmoothScroll()` did, and broke the skip link: `preventDefault()` also cancels the focus move. The CSS `scroll-behavior` covers smooth scrolling.

History: the 2026-09-30 bug-fix pass (README v2.10.0) is committed. It was tested against a real local database with a 67-check scripted run of every admin and public flow, a database-down run, an empty-catalog run and browser checks. The 2026-10-15 writing pass (README v2.11.0) is committed too. The 2026-10-20 design pass (README v2.12.0, see Design rules) is committed too (`bfbef64`). It was checked with a contrast audit of every page, keyboard and phone-width runs in the browser, and the 74-check script from the writing pass. The 2026-10-24 small fixes (README v2.12.1: no false "Product deleted.", length checks on the product, category and review forms and the CSV import) are committed too (`9a71e2a`). They passed the 74-check script plus 28 targeted checks against the local database, with no PHP warnings on the strict server.

## Local development

1. Install XAMPP or WAMP and start Apache and MySQL.
2. Copy `.env.example` to `.env` and fill in the credentials, or set `SetEnv` lines in the Apache config. **Don't hard-code credentials in `config.php`.** `config.php` parses `.env` itself (no library) into `$_ENV`, and `config_env($key, $default)` looks for a real env var first, then `.env`, then the default. It deliberately doesn't use `putenv()`, which isn't thread-safe under XAMPP's threaded Apache. `DB_PORT` is supported and defaults to 3306.
3. Create the database and load the schema:
   ```sql
   CREATE DATABASE prambanan_batik CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
   ```bash
   mysql -u root prambanan_batik < schema.sql
   mysql -u root prambanan_batik < seed.sql  # optional sample data
   ```
4. Open `http://localhost/Prambanan_Batik/`.

**New laptop (2026-12-07).** The project moved to `D:\My Projects` on a new laptop. XAMPP 8.2.12 (PHP 8.2.12, MariaDB 10.4.32) is installed in `C:\xampp`, with `my.ini` and phpMyAdmin's `config.inc.php` moved to port 3307 as before. There's no `MySQL80` service on this laptop, but 3307 was kept so `.env` didn't change. The database was rebuilt from `schema.sql` + `seed.sql` (8 categories, 8 products, 10 reviews). Old local test data from the old laptop wasn't carried over. `prambanan_dev` was re-created with the `.env` password for `localhost` and `127.0.0.1`, and the grants survive a MariaDB restart (`CHECK TABLE mysql.db` is OK). The test admin was re-created from `LOCAL_ADMIN_EMAIL` / `LOCAL_ADMIN_PASSWORD`, and an admin login was checked with curl. The `htdocs` junction now points at `D:\My Projects\Website\Prambanan_Batik`. Every public page returns 200, and a missing page gives the 404 page. The owner copied the 74-check script into the project folder on 2026-12-08 (see "Still to do"). The 28 extra checks from 2026-10-24 were a one-off run, not a saved script.

**New laptop check (2026-12-11).** Nothing from the old laptop is missing. Git was clean, with everything committed (latest `b0cf3fb`). `.env` has every key the code and the check script read (`CONTACT_EMAIL` is unset, so the placeholder shows, as before). The `htdocs` junction, port 3307 in `my.ini` and phpMyAdmin, the `prambanan_dev` grants (`CHECK TABLE mysql.db` OK) and the seeded data (8 categories, 8 products, 10 reviews, 1 admin, no leftover `TST-*` rows) were all in place. The 74-check script passed 74 of 74 with an empty strict log, and in the browser through Apache the collection and product pages load with all 8 photos and no console errors. XAMPP doesn't start on its own here: start MariaDB and Apache from the XAMPP Control Panel first. `.env` also started with a stray `VITE_SUPABASE_ANON_KEY` line, apparently copied in from another project's env file. This site never read it, and it was removed the same day with the owner's OK.

**Old laptop's setup (as of 2026-10-15):**
- `C:\XAMPP\htdocs\Prambanan_Batik` is a directory junction to this project folder. It used to be a stale June 6 copy, which is why `http://localhost/Prambanan_Batik/` showed none of the September work. That copy is kept at `C:\XAMPP\htdocs\Prambanan_Batik.bak-2026-06-06`.
- The database is XAMPP MariaDB on **port 3307**. The `MySQL80` Windows service owns 3306 and rejects `root` without a password. The database is `prambanan_batik` and the user is `prambanan_dev`; the credentials are in the gitignored `.env` (`DB_HOST=127.0.0.1`, `DB_PORT=3307`).
- If `prambanan_dev` gets "Access denied", run `CHECK TABLE mysql.db;` first. That grants table was corrupt and lost grants on every MariaDB restart until it was repaired on 2026-10-15.
- A local-only test admin's login is in `.env` as `LOCAL_ADMIN_EMAIL` / `LOCAL_ADMIN_PASSWORD`.
- You may need to start XAMPP's MariaDB and Apache from the XAMPP Control Panel.
- XAMPP's `php.ini` hides `E_DEPRECATED`. For a strict check, run PHP's built-in server with `-d error_reporting=-1` and set `BASE_URL=http://localhost:<port>` as a real env var, so links resolve at the root (a real env var beats `.env`).
- `.claude/launch.json` attaches the preview to Apache on port 80. The old `php -S localhost:8091` setup was broken because every link pointed at `/Prambanan_Batik/...`.

To create the **first** admin (nobody can log in until one exists), run `php admin/create-admin.php you@example.com` in the project folder. It asks for the password, and answers 404 on the web.

After that, manage admins in **Admin panel → Admins** (`/admin/admins.php`).

Always use `password_hash()` / `password_verify()` (bcrypt, cost 12). Never SHA2.

The tests are `prambanan_batik_checks.sh` (see Still to do). There's no linter; `php -l` and `node --check` run in the GitHub workflow.

## Architecture

### Request flow

Every public page follows the same pattern:
```
require config.php → require functions.php → $db = require db_connect.php → query DB → include header.php → HTML output → include footer.php
```

`db_connect.php` returns `$pdo` via `require` (not `include`), so callers write `$db = require __DIR__ . '/db_connect.php'`. When the database is unreachable it returns `null`, and pages must handle `$db === null`.

`footer.php` includes `<script src="<?php echo asset_url('assets/js/main.js'); ?>"></script>`. It shows the `.reveal` and `.product-card` blocks, which start at `opacity: 0` under `.js`. Without JavaScript, or if the file doesn't load, they're simply visible (see Design rules, "Added on 2026-12-23").

**Static asset URLs.** Link the site's own CSS and JS with `asset_url('assets/...')` (`functions.php`), which returns `SITE_PATH` + path + `?v=<filemtime>`. `.htaccess` caches `.css` and `.js` for a year (`immutable`), so a link without the version would serve a stale file after a deploy. Admin pages link `admin/admin.css` and `main.js` the same way. Images and icons have no version and get 30 days.

### Preview mode

Pages fall back to the sample data in `get_sample_batik_products()` (`functions.php`) and set `$_ENV['PREVIEW_MODE'] = true` before including `header.php` **only** when:
- `$db` is null or a query throws, or
- the `products` table is empty (checked with `SELECT 1 FROM products LIMIT 1`).

`is_preview_mode()` checks the `PREVIEW_MODE` constant and `$_ENV['PREVIEW_MODE']`, so the banner in `header.php` ("Preview mode: we can't load our products right now, so these are sample items.") appears when the database goes down at runtime.

A category with no products is **not** preview mode: `products.php` shows an `.empty-state` block instead. A page number past the end isn't either: `get_pagination()` clamps it, so `?page=99` shows the last page (and the canonical URL points there). In preview mode, `products.php` applies the category, motif, search and sort to the sample data too (`slugify($sample['category'])` matches the database slugs).

`product.php` with an unknown `id` `require`s `404.php` and exits, so the status is a real 404. The exception is preview mode, where sample ids 1 to 8 resolve to sample products, because the preview cards link to them.

**Status codes.** When the database is down, `index.php`, `products.php`, `product.php` and `sitemap.php` call `send_unavailable_status()` (503 plus `Retry-After`), so search engines keep the real pages instead of indexing samples. `product.php` sets `$db_failed`, and for an id with no sample `404.php` shows "We can't load this page right now" with a 503. An empty catalog is a normal 200.

### Structured data

Pages put arrays in `$structured_data` before including `header.php`, which prints them as JSON-LD: `WebSite` on the home page, `Product` (name, description, photos, price in IDR, and the rating when there are reviews) and `BreadcrumbList` on product pages. It's skipped in preview mode, because sample prices and ratings aren't real. Keep the `JSON_HEX_TAG` flag in `header.php`: it stops a product name from closing the `<script>` tag.

### Titles and descriptions: `$page_title` and `$meta_description`

Every public page sets `$page_title` and `$meta_description` **before** `include header.php`, which prints them as `<title>{title} - Prambanan Batik</title>` and `<meta name="description">`. Without `$meta_description`, `header.php` falls back to `DEFAULT_META_DESCRIPTION` (`config.php`). Real content pages should always set their own.

- `index.php`: fixed text.
- `products.php`: follows the `category` query param, matched against `$categories_for_filter`, and the `motif` param ("Kawung batik", or "Kawung batik: Clothing" with both). It falls back to a general "Batik collection" description with no filter. Set these **after** `$categories_for_filter` is filled (order matters), just before the `header.php` include.
- `product.php`: `truncate_text($product['description'], 155)` when there's a description, otherwise a sentence built from the name and category.
- `404.php`: fixed text.

**Rule:** a new public page sets both `$page_title` and `$meta_description` before including `header.php`.

### Social previews: Open Graph, Twitter Card, canonical

`header.php` reuses the title and description for `og:title`, `og:description` and the `twitter:*` tags. It also reads three optional page variables, all set before `include header.php`:

- `$canonical_url`: an absolute URL built from `BASE_URL`. When it's set, `header.php` prints `<link rel="canonical">` and `og:url`. Every indexable page sets it: index, products (keeping only a recognised `category` and a `page` above 1), product, terms and privacy. `404.php` deliberately doesn't.
- `$og_image`: defaults to `SITE_PATH . '/assets/images/og-image.png'`. `product.php` sets it to the product's own photo when there is one. It goes through `absolute_url()` because crawlers need absolute URLs.
- `$og_type`: defaults to `website`; `product.php` sets `product`.

`assets/images/og-image.png` (1200×630) is a headless-Edge screenshot of `assets/images/og-image-source.html`, and since 2026-12-22 that HTML is generated by `assets/images/og-image-build.php` from the Parang shapes in `motifs.php`, so the card always shows the same checked motif as the site. Don't edit the HTML by hand: change the builder, run `php assets/images/og-image-build.php`, then the Edge command in the builder's header comment. The card shows the home headline ("One line of wax, then dye.") on cotton beside a Parang panel on indigo, in the self-hosted font, and makes no claim about the business. The PNG and the favicon PNGs carry an embedded note on how they were made (Impeccable `embed-prompt`); re-run it after a re-render if you use Impeccable.

**Rule:** a new public content page sets `$canonical_url = BASE_URL . '/page.php';` next to `$page_title` and `$meta_description`.

### Product images: placeholder and dead-link fallback

Render product images with `product_image_url($url)`, which returns the local `assets/images/product-placeholder.svg` when the URL is empty, and add `data-fallback="<?php echo SITE_PATH; ?>/assets/images/product-placeholder.svg"`. If the external URL fails to load, `initImageLoading()` in `main.js` swaps to `data-fallback` once, so a dead image host shows the placeholder instead of a broken-image icon.

The first image by `ORDER BY sort_order, id` is the product's main photo, and the detail page uses its `alt_text` when set. When there are more, all of them show as thumbnails (`.product-thumbs`). They're plain links to the photo, and `initProductThumbs()` swaps the main photo instead. Photo URLs must be `https://` (`is_valid_image_url()`), because the CSP's `img-src` blocks `http://`.

### Favicon set: `assets/favicon/`

The icon is the header logo's mark: four kawung petals in wax (`#d9a441`) on an ink square (`#141414`) with a cotton centre dot (`#efece4`), redrawn on 2026-12-22 (it was espresso and copper-gold before). **`assets/favicon/favicon.svg` is the hand-written source**, with the same shapes as the `<svg>` in `header.php`'s logo scaled to 100 units. It's plain SVG (four `<ellipse>`s and a `<circle>`), so any text or vector editor can change it. If you change one, change the other, and `assets/images/product-placeholder.svg`, which draws the same mark on cotton.

Every raster file in that folder (`favicon.ico` with 16, 32 and 48px PNGs inside, `favicon-16x16.png`, `favicon-32x32.png`, `apple-touch-icon.png`, `android-chrome-192x192.png`, `android-chrome-512x512.png`) is built from the SVG by **`assets/favicon/favicon-build.php`** (command line only; it answers 404 on the web). XAMPP's PHP has no GD, so it works in three steps written in its header: it writes a page to the temp folder, headless Edge draws the SVG on a canvas at each size and dumps the result, and a second run writes the files and copies `favicon.ico` to the project root. Each size is drawn from the vector, not shrunk from the big one. `safari-pinned-tab.svg` is a black-on-transparent copy of the same shapes for Safari's `mask-icon`. Safari recolours it from the `color` attribute on the `<link>` tag (ink, `#141414`), so its own fill doesn't matter. `site.webmanifest` uses cotton for `theme_color` and `background_color`, matching the `theme-color` meta tag.

`header.php` links the full set on every public page: SVG first, then ICO and PNG fallbacks, `apple-touch-icon`, `mask-icon`, `site.webmanifest` and a `theme-color` meta tag. The admin pages' `<head>` comes from `admin_head()` in `admin/layout.php` and links only the SVG, ICO and `apple-touch-icon`, because the admin panel needs no manifest or mask icon (and `robots.txt` blocks it anyway). A plain copy of `favicon.ico` sits in the project root for browsers that ignore `<link>` tags and ask for `/favicon.ico`. That only helps at the domain root, the same caveat as the `404.php` `ErrorDocument` path.

### Legal pages: `terms.php` and `privacy.php`

Static pages with the same `header.php`/`footer.php` flow as the other public pages (no `$db`, no preview mode). `footer.php` links them twice, in its "Links" list and in the `.footer-legal-links` row beside the copyright, and `sitemap.php` lists them.

The "What we collect" section of `privacy.php` describes what the code stores:
- Customer reviews (`reviews` table). **Staff enter these in the admin panel; there's no public review form**, and the policy says so.
- Buy-button clicks (`outbound_clicks`: product, platform, IP, user agent, referrer), written by `go.php`.
- The admin panel's session cookie. Public pages set no cookies, and the policy says so.
- Requests to outside image hosts (product photos) and the motif source pages it links to. Since 2026-12-22 the font is self-hosted, so the policy says pages don't contact Google Fonts or any other font service. Its "Last updated" is December 2026; `terms.php` didn't change and stays October 2026.

Its "How long we keep it" section promises that failed-login records are cleared once they're a day old. `isLoginRateLimited()` (every login page view) and `recordFailedLoginAttempt()` both delete `login_attempts` rows older than a day to keep that true.

**Rule:** if a change adds a new kind of personal data, a cookie or tracking, update `privacy.php` in the same change, so the policy never drifts from the code.

Both pages use the `CONTACT_EMAIL` constant (`config.php`, overridable like `BASE_URL`) for their contact links. Change the env var at deploy time rather than editing the pages.

### Loading feedback: `main.js` serves public and admin pages

`footer.php` loads `assets/js/main.js` on every public page, and `admin_footer()` loads it on every admin page, followed by `admin/admin.js`. Its public-only functions (`initScrollReveal`, `initFilterForm`, `initPhotoMorph`, `initProductThumbs`, `initMagnifier`) look for selectors that admin pages don't have, so they do nothing there.

Three loading behaviours live in `main.js`:
- `initImageLoading()` adds `is-img-loading` to `.product-image` and `.product-image-section` containers (shimmer CSS) until their `<img>` fires `load` or `error`, then adds `img-loaded` to fade it in. On `error` it first swaps to the img's `data-fallback` URL, once (see Product images). It works off selectors, so a new product image block needs no JS changes as long as it uses one of those container classes and carries `data-fallback`.
- `initFormLoadingStates()` disables a form's submit button and adds `is-loading` (a spinner via `::after`) on `submit`. It waits a tick (`setTimeout(fn, 0)`) so the browser has already captured the clicked button's value. Admin delete forms carry `data-confirm="question"`; `admin.js` asks in the capture phase and stops the event when you say no, so no spinner starts. When the page comes back from the back/forward cache (`pageshow` with `persisted`), `initNavProgressBar` re-enables any `.is-loading` buttons.
- `initNavProgressBar()` appends one fixed `.nav-progress-bar` div to `<body>` and grows it toward 100% (never to it) on same-tab link clicks and form submits. Every navigation is a full page reload, so the bar never has to finish.

**Rule:** the `.btn.is-loading` and `.nav-progress-bar` CSS exists **twice**: in `assets/css/styles.css` (public, `--color-*` variables) and in `admin/admin.css` (admin, `--admin-*` variables), because the two stylesheets don't share `:root` variables. When you restyle buttons or the progress bar, change both.

`admin/admin.js` handles the rest of the admin: `data-confirm`, moving the focus to a page's message, the phone menu's scroll position, the "leave without saving?" warning on `form[data-unsaved]`, a note under photos that don't load (`img[data-check]`) and the CSV drop zone.

### URLs: `SITE_PATH` and `BASE_URL`

Two constants build every URL:

| Constant | Use | Local example | Production (domain root) |
|----------|-----|---------------|--------------------------|
| `SITE_PATH` | HTML `href` and `src` | `/Prambanan_Batik` | `` (empty) |
| `BASE_URL` | PHP `header('Location: ...')` redirects | `http://localhost/Prambanan_Batik` | `https://yourdomain.com` |

`SITE_PATH` comes from `rtrim(parse_url(BASE_URL, PHP_URL_PATH) ?: '', '/')`. At the domain root it's empty, so `href="<?php echo SITE_PATH; ?>/page.php"` links work without code changes.

**Rule:** prefix every HTML `href`/`src` with `SITE_PATH` and use `BASE_URL` for every PHP redirect. Never hard-code `/admin/...` or `/assets/...`. Links from one admin page to another may be plain file names (`products.php`).

`.htaccess`'s `ErrorDocument 404 <path>` is the exception. Apache resolves it from the server's DocumentRoot, not this folder, and it can't read `SITE_PATH`, so keep it in step with `BASE_URL`'s path by hand: `/Prambanan_Batik/404.php` locally, `/404.php` at the domain root in production.

`robots.txt` isn't a static file. `.htaccess` rewrites `robots.txt` to `robots.php`, which builds the `Disallow` paths (`/admin/`, `/go.php`) from `SITE_PATH` and the `Sitemap:` line from `BASE_URL`. The old static file pointed at `example.com`. Crawlers only read it at the domain root. PHP's built-in server ignores `.htaccess`, so request `/robots.php` directly there.

When you need an absolute URL from a `SITE_PATH` one, use `absolute_url()` (`functions.php`), which adds `BASE_URL`'s origin.

### Admin authentication

Every admin page starts with the same block:

```php
require_once __DIR__ . '/../config.php';
require_once __DIR__ . '/../functions.php';
$pdo = require __DIR__ . '/../db_connect.php';
require_once __DIR__ . '/auth.php';

requireDatabase($pdo);
requireAdminLogin($pdo);
$admin = getAdminSession();
```

Then it handles its form, calls `admin_header($title, $active, $error)`, prints its content and ends with `admin_footer()`. `admin/layout.php` has these, plus `flash()`, `admin_redirect()`, `csrf_field()`, `admin_back_link()`, `admin_query()`, `admin_pagination()`, `admin_date()` and `recalculateProductRating()`.

- `requireDatabase($pdo)` shows a small 503 "can't reach the database" page and exits when `$pdo` is null. Admin pages call `$pdo->prepare()` unguarded, and on PHP 8 that throws an uncaught `Error`, not an `Exception`. `login.php` calls it too.
- `requireAdminLogin($pdo)` redirects to `BASE_URL . '/admin/login.php'` when the session isn't valid. Given `$pdo`, it also checks that `admin_users` still has the signed-in id and refreshes the email, so a deleted admin is signed out on their next request. It also compares the session's `admin_password_mark` (a hash of the stored password hash, set at login) with the account, so a password change ends every older session. `admins.php` updates the mark when you change your own password, so you stay signed in there. If that check itself fails, the page answers 503 instead of opening.

The session lives under the name `product_hub_session` with a **30-minute idle timeout**, refreshed on each signed-in request by `isAdminLoggedIn()`. Its cookie path is `SITE_PATH/admin/`. After a timeout the login page says why you were logged out, and `takeReturnUrl()` brings you back to the page you wanted (only paths inside the admin panel). On timeout, `isAdminLoggedIn()` unsets the admin keys and regenerates the session id instead of calling `session_destroy()`. Destroying the session dropped the CSRF token that `login.php` generates right afterwards, so the first login after a timeout always failed.

`auth.php` also sends `X-Robots-Tag: noindex, nofollow` on every admin response.

Read POST fields with `post_string($key, $trim = true)` (`functions.php`), not `trim($_POST[...])`. It returns `''` for a missing field and for a crafted array (`name[]=x`), which would otherwise make `trim()` or `strlen()` throw a `TypeError` on PHP 8. Pass `$trim = false` for passwords. Read GET ids with `get_query_param('id', 0, FILTER_VALIDATE_INT)` and other GET text with `get_string()`.

**Login lockout.** `admin/login.php` allows **5 failed attempts per IP per 15 minutes**, tracked in `login_attempts`. `recordFailedLoginAttempt()` records a failure, and a successful login clears that IP's rows with `clearLoginAttempts()`. `admin/auth.php` defines `LOGIN_MAX_ATTEMPTS` (5) and `LOGIN_LOCKOUT_MINUTES` (15).

### CSRF protection

Every admin POST form carries a hidden `csrf_token` field, including the Log out button and the **login form**, which answers a bad token with "Your session expired. Try logging in again." Every POST handler calls `validateCsrfToken($_POST['csrf_token'] ?? '')` before doing anything, and shows an error and stops if it fails. Both helpers live in `admin/auth.php`:
- `csrf_field()` (`admin/layout.php`) prints the hidden field, from `generateCsrfToken()`.
- `validateCsrfToken($token)` runs at the top of each POST handler and compares with `hash_equals()`.

### Stored rating fields

`products.rating_avg` and `products.rating_count` are stored copies, so they have to be recalculated whenever a review is **added, edited or deleted**. `recalculateProductRating($pdo, $productId)` in `admin/layout.php` runs this query, and `admin/review_edit.php` and `admin/reviews.php` call it inside the same transaction as the change:

```sql
UPDATE products SET
    rating_avg   = COALESCE((SELECT AVG(r.rating) FROM reviews r WHERE r.product_id = products.id), 0),
    rating_count = (SELECT COUNT(*) FROM reviews r WHERE r.product_id = products.id)
WHERE id = ?
```

For a delete, read the review's `product_id` **before** deleting it, then run the update.

When an edit **moves a review to another product**, recalculate both the new and the old product. `review_edit.php` does this. `seed.sql` ends with the same UPDATE, so the seeded ratings match the reviews it inserts (it used to hard-code made-up totals like 342 reviews).

### Key files

| File | Purpose |
|------|---------|
| `config.php` | Loads `.env` into `$_ENV`, defines `config_env()`, then every constant (`BASE_URL`, `SITE_PATH`, `DB_HOST`/`DB_PORT`/`DB_NAME`/`DB_USER`/`DB_PASSWORD`, `ITEMS_PER_PAGE`, `SESSION_TIMEOUT`, `SITE_TAGLINE`, `DEFAULT_META_DESCRIPTION`, `CONTACT_EMAIL` and so on), and sends the security headers. Order: real env var, then `.env`, then the default. `DB_PASSWORD` defaults to `''`. |
| `db_connect.php` | Creates and returns a PDO connection (the DSN includes `port=DB_PORT`), or `null` on failure. Sets PHP's time zone and strict SQL mode on the connection. |
| `functions.php` | Helpers: `escape()` (null-safe), `slugify()`, `format_currency()`, `get_pagination()`, `is_preview_mode()`, `truncate_text()` (multibyte-safe), `review_count_label()` ("1 review"/"2 reviews"), `get_star_rating()` (labelled star image, see Design rules), `asset_url()`, `absolute_url()`, `product_image_url()`, `post_string()`, `get_string()`, `search_where_clause()`, `fetch_page()`, `render_product_card()` (the one product card, used by home, collection and product pages), `is_valid_price()`, `is_valid_image_url()`, `is_valid_buy_link()`, `send_unavailable_status()`, `get_sample_batik_products()` and more. |
| `header.php` / `footer.php` | Shared page chrome. `header.php` prints the title, description, canonical, Open Graph and Twitter tags and the preview banner; `footer.php` loads `main.js`. |
| `robots.php` | Builds `robots.txt` (served through an `.htaccess` rewrite) from `SITE_PATH` and `BASE_URL`. |
| `motifs.php` | The four motifs (Parang, Kawung, Truntum, Mega Mendung): names, search terms, dye colours, meanings and source links, plus their SVG shapes. `render_motif_defs()`, `motif_where_clause()`, `motif_in_text()`, `count_products_by_motif()`, `motif_cloth_json()`. See Design rules. |
| `assets/js/cloth.js` | The home page's WebGL cloth (module script, home only through `$load_cloth`). See Design rules. |
| `assets/fonts/` | Self-hosted Bricolage Grotesque (latin and latin-ext woff2), used by the site, the admin panel and the social image. |
| `DESIGN.md`, `PRODUCT.md`, `.impeccable/` | The design system (and its sidecar `design.json`), the product brief, and the home page's surface brief. Docs only; nothing reads them at runtime. |
| `assets/images/` | `og-image.png`, `og-image-source.html` and its generator `og-image-build.php` (social preview, CLI only), `product-placeholder.svg` (missing or dead product photo). |
| `assets/js/main.js` | Shared JS: scroll reveal, the filter form, the photo morph, product thumbnails, the magnifier and the loading feedback (see Loading feedback). |
| `go.php` | Checks that the store URL starts with `http(s)://`, logs the click to `outbound_clicks`, then redirects. Bots, prefetches, HEAD requests and a second click within 5 seconds aren't counted. An unknown store falls back to one the product has. |
| `sitemap.php` | Builds the XML sitemap from the database: home, collection, every category with products, every motif with products (`count_products_by_motif()`), every product and the legal pages. Still works when `$pdo` is null. |
| `404.php` | Not-found page, styled like the rest of the site, sending a real 404 via `http_response_code(404)`. `.htaccess` uses it as `ErrorDocument 404`. |
| `terms.php` / `privacy.php` | Legal pages (see Legal pages). |
| `admin/auth.php` | Sessions (`loginAdmin`, `requireAdminLogin($pdo)`, `requireDatabase($pdo)`, `logoutAdmin`, `isAdminLoggedIn`), CSRF helpers (`generateCsrfToken`, `validateCsrfToken`) and the login lockout (`isLoginRateLimited`, `recordFailedLoginAttempt`, `clearLoginAttempts`). |
| `admin/layout.php` | The shared page shell and helpers (see Admin authentication). |
| `admin/admin.js` | Admin behaviour (see Loading feedback). |
| `admin/create-admin.php` | Makes an admin account, command line only. |
| `admin/export_products.php` | Every product as a CSV that the import reads back. A `'` goes in front of cells that start like a formula; the import takes it off. |
| `admin/index.php` | Dashboard: counts, what needs attention, most clicked in 30 days, newest reviews. |
| `admin/admins.php` | Add and delete admins and change passwords. You can't delete yourself or the last admin. Passwords must be 8 to 72 bytes (bcrypt ignores anything past 72). |
| `admin/import_products.php` | CSV import, matching on SKU, one transaction per row. `openCsv()` turns the file into clean UTF-8 (Excel's plain CSV is Windows-1252) and picks the separator from the header row (comma, semicolon or tab). `fgetcsv` gets an empty escape character, because the default backslash made a cell ending in `\` swallow the next row. It lower-cases headers, skips and reports rows whose column count doesn't match the header (`array_combine` used to crash), rejects `350.000`-style prices, unknown categories (by name or `category_id`), bad store links and SKUs or names over 255 characters, gives duplicate names unique slugs with `uniqueProductSlug()` (the base slug is cut to 240 characters so a `-2` suffix fits), and doesn't re-add an `image_url` the product already has. Rows count only after their commit, `\r` line ends work, and the report is shown after a redirect. |
| `admin/product_edit.php` | Add or edit a product. Submitted values live in `$form`, so the form keeps what you typed after an error. A blank slug becomes the slugified name. Price range, category, lengths (name, SKU and slug 255 characters, buy links 500) and duplicate SKU or slug are checked first, each with its own message. A new product goes on to its photos page. |
| `admin/products.php` | Product list with search, category and "missing" filters, 25 a page, and delete. A delete that removes no row says "We couldn't find that product. It may already be deleted." instead of a false success. |
| `admin/categories.php` | Add, edit (`?edit=<id>`) and delete categories. Slugs go through `slugify()` (blank means "from the name"). `categoryLengthError()` checks name and slug (255 characters) and description (`TEXT`, 65,535 bytes). A delete says how many products lost their category; the foreign key sets them to NULL, and public pages hide the empty category tag and breadcrumb. |
| `admin/review_edit.php` | Add or edit a review. Recalculates `rating_avg`/`rating_count` on save, for both products when a review moves. Checks the reviewer's email (255 characters at most) and that the product exists. |
| `admin/reviews.php` | Review list with filters, 20 a page, and delete; recalculates `rating_avg`/`rating_count` after a delete. |
| `admin/product_images.php` | A product's photo URLs (must start with `https://`, 500 characters at most): add (always last), describe, make main, move earlier, delete. Deletes are limited to `WHERE id = ? AND product_id = ?`. Updates `products.updated_at` so the sitemap's `lastmod` follows. |

### Database notes

- `products.rating_avg` and `products.rating_count` are stored copies, updated whenever a review changes rather than calculated per query. See the query above.
- The CSV import identifies products by `sku` (unique); `slug` is unique too.
- Every table uses `utf8mb4_unicode_ci`, so any Unicode text and emoji fit.
- Prices are stored and shown in **Indonesian rupiah**. Always use `format_currency()`, which prints `Rp X.XXX`. Never use a dollar sign.
- `login_attempts` drives the admin login lockout. Rows older than a day are deleted on every login page view and after every failed login.

### URL patterns

- `/products.php?motif=<slug>` filters by motif (`parang`, `kawung`, `truntum`, `mega-mendung`), matching the motif's terms in the product name or description, and can be combined with `category`. Other values are ignored.
- `/products.php?q=<words>` searches names, descriptions and categories, and `&sort=newest|price-low|price-high` sorts (default: highest rated). Both combine with the filters below, and searches are `noindex`.
- `/?motif=<slug>` opens the home page with that motif picked.
- `/products.php?category=<slug>` filters by category slug. Categories come from the database; the fixed list is used **only** in preview mode, not when the database just has no categories.
- `/product.php?id=<id>` is a product page with reviews. An unknown id gets a 404; a missing or non-numeric id redirects to `/products.php`.
- `/robots.txt` is generated by `robots.php`.
- `/go.php?id=<product_id>&platform=<shopee|tokopedia|other>` logs a click and redirects.
- `/terms.php` and `/privacy.php` are the legal pages.
- `/admin/admins.php` manages admin accounts.

### Security patterns to follow

- Use PDO prepared statements for every query. Never build SQL by string interpolation.
- Pass all output through `escape()` (`htmlspecialchars`, ENT_QUOTES, UTF-8).
- Every admin POST handler calls `validateCsrfToken()` first.
- Check any redirect target that comes from the database or user input (for example `preg_match('/^https?:\/\//')`) before sending a `Location:` header.
- Check image URLs that admins submit with `is_valid_image_url()` and buy links with `is_valid_buy_link()` before saving them.
- A new admin page:
  - starts with the standard include block (config, functions, db_connect, auth, then `requireDatabase($pdo); requireAdminLogin($pdo);`; see Admin authentication);
  - uses `admin_header()` / `admin_footer()` for the page, `csrf_field()` in every form, and `post_string()` for POST fields;
  - ends a form that worked with `flash()` and `admin_redirect()`;
  - gets added to `$pages` in `admin_header()` if it belongs in the sidebar;
  - puts its JavaScript in `admin/admin.js`, with `data-` attributes for values (inline handlers don't run).
- Check lengths against the column sizes (`VARCHAR(255)`, `VARCHAR(500)`, `TEXT` 65,535 bytes) before inserting, with `mb_strlen($v, 'UTF-8')` for `VARCHAR` (it counts characters, not bytes) and `strlen()` for `TEXT`. Add a matching `maxlength` to the input. The connection is always strict, so a value that's too long is an error, not a silent cut.
- Code that writes reviews must recalculate `rating_avg`/`rating_count` with `recalculateProductRating()`.

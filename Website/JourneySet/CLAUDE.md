# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev        # Start dev server (Vite, http://localhost:5173)
npm run typecheck  # tsc --noEmit on tsconfig.app.json + tsconfig.node.json (0 errors expected)
npm run build      # typecheck, then vite build; a type error fails the build (and the Vercel deploy)
npm run lint       # ESLint (0 errors, 0 warnings expected)
npm test           # Unit tests; `npm run test:browser` for the browser checks (see Tests)
npm run preview    # Serve the production build locally
npm run icons      # Regenerate favicons + public/og-image.png (scripts/generate-icons.mjs; `-- og` / `-- favicons` for one set)
```

`vite build` alone does **not** type-check (esbuild just strips types). Before 2026-09-30 `build` was plain `vite build` and 4 type errors had piled up unnoticed. Keep `typecheck` in the build.

**WSL / Linux note**: `node_modules` is installed on Windows. If Vite can't find its Linux files (`@rolldown/binding-linux-x64-gnu`), run `npm ci` inside WSL.

### Tests

```bash
npm test                              # 19 unit tests (node --test, about 5 s): dates, sorting, goals, saving, CSP and limits in step
npm run test:browser                  # everything below, about 2 minutes
npm run test:browser -- features      # one part: regressions, features or looks
npm run test:browser -- goals         # only the checks with "goals" in their name
```

- **Unit tests** (`tests/utils.test.mjs`) load the TypeScript through Vite (`tests/load.mjs`), so there's no test framework.
- **Browser checks** (`tests/browser/`) build the app with the made-up address `https://example.supabase.co` and answer every request from a made-up server in `harness.mjs`, so they can't reach the real database. `d.rule` makes that server slow, silent or broken. `looks.mjs` measures contrast, tap targets and sideways scrolling.
- They need Google Chrome and `playwright-core`, which isn't a dependency: `npm install --no-save playwright-core`, or set `PLAYWRIGHT_CORE` to a copy's folder.
- **Run one part at a time.** Three at once take just as long, and checks then fail for lack of speed. Wait with `until()`, not a fixed `sleep`.
- **CI**: `.github/workflows/journeyset.yml` at the monorepo root runs lint, the unit tests and the build on every push that touches the project. No secrets, no deploy. The browser checks aren't in it.

A new bug gets a check in `regressions.mjs`. See it fail before you fix the bug.

## Environment

Requires a `.env` file at the project root:
```
VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...
```

**Supabase project**: `JourneySet` (ref `awpkrppcpdgrvnmnanjp`, region `ap-south-1`, free tier). Free-tier projects are **paused after ~1 week without activity**. A paused project means nobody can sign in on the live site and every read falls back to the localStorage cache. If sign-in suddenly fails everywhere, check the project status first (Supabase dashboard, or the Supabase MCP `get_project`) and restore it. It was found paused and restored on 2026-09-30.

**Keep-alive ping** (written 2026-10-24): `.github/workflows/journeyset-keepalive.yml` at the **monorepo root** (GitHub only reads workflows from there). Every day at 03:17 UTC, plus a manual "Run workflow" button, it sends `GET /rest/v1/profiles?select=id&limit=1` with the anon key. RLS hides every row from `anon`, so the answer is `200 []`, but the query still reaches Postgres, which is what counts as activity. It reads two repository secrets, `JOURNEYSET_SUPABASE_URL` and `JOURNEYSET_SUPABASE_ANON_KEY` (same values as `.env`), and fails the run on anything but 200: 401 means a wrong secret; `000` (a paused project's hostname stops resolving, so curl gets no answer) or other codes mean the project is paused. GitHub emails failed scheduled runs to whoever last edited the `cron` line. Tested locally on 2026-10-24 by running the step's script against the live project: 200 `[]` with the real key, a clear error with no secrets, and 401 with a wrong key; on 2026-10-26, against the paused project, it printed the `000` error (before that fix, `set -e` ended the step on curl's DNS failure without the message). **Status 2026-10-26**: pushed in `85c8449`, but the scheduled runs on 10-25 and 10-26 failed with "Add the ... repository secrets", and the project had already paused (`get_project` → `INACTIVE`) despite being `ACTIVE_HEALTHY` on 10-24. Restored on 2026-10-26 with the owner's OK (Supabase MCP `restore_project`): `ACTIVE_HEALTHY` and the ping answered 200 about 4 minutes later. The owner then added both secrets and re-ran the two failed runs: both **succeeded** (attempt 2, 2026-10-26), and the 10-26 `|| true` fix is committed and pushed (`526dba2`). **The keep-alive is live.** To check it later without signing in (the repo is public): `curl https://api.github.com/repos/FullyMed/My_Projects/actions/runs` for each run's `conclusion`, and `.../check-runs/<job id>/annotations` for a failed run's error line. GitHub also turns off scheduled workflows after 60 days with no commits to a public repo; any push re-enables them.

**Paused again in December 2026, despite the ping.** The daily runs succeeded up to 2026-12-04, then every run from 2026-12-05 to 2026-12-10 failed with `HTTP 000` (the step took about 30s each time: three instant failures 10s apart, which is a hostname that doesn't resolve). The project logs are empty until 2026-12-11 01:00 UTC, and then every service boots at once: Supabase's management API restored the project at 01:16 UTC (a dashboard or MCP restore from before the 2026-12-11 check; Postgres start time `2026-12-11 01:15:26+00`). So the project was paused for about six days while the ping was running daily. Why is not known: the pings were answering 200 until 12-04, so the 7-day idle rule alone doesn't explain it. Supabase emails the owner when it pauses a project, so that email should give the reason. Also note GitHub runs this cron hours late (03:17 UTC scheduled, 12:00 to 18:22 UTC actual in December). If the next runs are green the ping still works; if the project pauses again with green runs, the ping isn't counted as activity any more and needs a different approach.

**Check and improvement pass (2026-12-23)**: finished, **not committed yet**. The owner asked for every file to be checked, every bug fixed, and then the workflow, design and system improved. `tests/browser/regressions.mjs` has 22 checks for what was found: 2 of them (midnight, the menu's logo link) already passed on the old build and guard behaviour that was only fixed by accident there, the other 20 failed on it. It adds one migration, **not applied to the live database yet** (see Database schema); the app works with or without it. No new dependency or env var.
- **Lost or doubled work**: a save the server never answered spun for ever; trying again after a lost answer made a second task; a task or goal added while the page was loading vanished from the screen; closing the event dialog while it saved closed the next one too, with its text; an event that couldn't be saved after closing said nothing; a double click on Duplicate made two copies.
- **Keyboard**: Escape and Tab stopped working in a dialog after a click on blank space; Enter while choosing Chinese or Japanese characters saved half a word; Enter did nothing in the goal form; the phone menu didn't keep the focus.
- **Out of date**: a change made on another device didn't show when you came back to the tab, and the other open tabs stayed signed in after signing out offline.
- **Today** moves on by itself at midnight (it used to wait until something else redrew the page).
- **Calendar**: "+2 more" and a tap on a busy day opened New event instead of showing the day. Today is selected first now.
- **New**: edit a goal, +10 for big goals, move a task to next week, one quote a day, Settings → Change name, Email me a link (password) and Download my data. A finished goal's beads do one small wave, new items fade in, and the page behind a dialog no longer scrolls.
- **Fonts come from our own site** (`src/fonts.css`), so visitors' addresses no longer go to Google Fonts and its CSP entries are gone.
- **Quotes**: Gandhi, Churchill, Roosevelt and Disney never said the lines credited to them, so those read "Unknown".
- **Tests and CI**: see "Tests" above.

Checked on the final build: typecheck, lint, 19 unit tests, 57 browser checks, 137 screens (five themes, desktop and phone, dialogs, eight widths) with no contrast, tap target, overflow or console problem, `npm audit` (0), and the migration on a throwaway Postgres (28 checks). **Not tried on a real phone.**

**Signed-in app redesign (2026-12-21)**: committed, pushed and live. The owner liked the public site and asked for the same inside. Everything under `/app` now uses the public site's colours, headline font and glass panes. It's a look-and-layout change: no migration, no new dependency, no new env var, no CSP change, and the data layer, auth and legal promises are untouched.
- **Planner**: seven panes side by side (rows on tablets, a list on phones). Today is lit, and the other days get lighter as their tasks get done. New: "x of y done" per day, a + in each day that picks the day and goes to the title field, and a "This week" button when you're elsewhere.
- **Goals**: each goal is a set of beads and +1 fills one (`GoalBeads`). A full goal lights up.
- **Calendar**: a month of small panes with a "This month" button; it fills a tall window.
- **Settings**: five theme panes in their own colours, then Layout, Account, Signing out and Your data. The "Danger zone" heading is gone; Delete account is under Your data.
- **Sidebar**: part of the page on wide screens. The daily quote moved into it from the header, so phones now have it in the menu.
- **Also fixed**: the logo sat against the top edge (`pt-safe` cancelled the padding), the print preview had no report styles on screen, a time field lost its focus ring when Tab reached its clock button, goal titles skipped a heading level, and quotes with no known author said "Unknown".

Checked in Chrome: contrast of all text, icons, fields, beads and dots on every app screen and dialog in all five themes; seven window sizes from 320 to 2560px, normal and compact; keyboard; reduced motion; the weekly task, event, sign-out, stale-file, analytics and public page checks; the production build under the real CSP. tsc, lint, the build and `npm audit` (0) pass. **Not tried on a real phone yet.**

**Public site redesign (2026-12-21)**: committed and pushed (`7de5ecd`). The owner asked for a futuristic landing page, picked "seven panes" combined with "fill the glass", and approved the hero before the rest was built. No migration, no new env var, no CSP change. It adds one dependency (`three`).
- **Landing page**: hero, weekly planner, goals, calendar, theme picker, good to know, last call to action and footer. One 3D scene runs behind all of it (see "Landing page and the 3D week" under Architecture).
- **Restyled to match**: the sign-in window, Terms, Privacy, the public 404, the reset-password page, the cookie banner, the loading screen on public pages, and the link-preview image. Their words and behaviour didn't change.
- The signed-in app was redesigned right after (above). Printed goal cards lost the coloured bar down their side.
- Bugs found and fixed on the way: the headline grew about 110px while its letters shuffled; Chrome sometimes drew the panes' words with a piece of a letter missing; words on a turned pane ran off its lit panel.

Checked in Chrome: 20 page checks (contrast in all five themes on every public page and the sign-in window, keyboard, the examples, reduced motion, no WebGL, six window sizes from 320 to 1920px), the hero checks, the analytics and cookie checks, the production build under the real CSP, and the sign-out, weekly task, event and stale-file checks. tsc, lint, the build and `npm audit` (0) pass. The full scene ran at 102 to 145 fps on the owner's laptop. **Not tried on a real phone yet.**

**Analytics and search tools (2026-12-18)**: Google Analytics with a cookie banner, plus the Google Search Console and Bing Webmaster tags. Committed, pushed and live (`1bd7b75`). Checked on the live site on 2026-12-19: Search Console and Bing both verified it, the sitemap is submitted in both (Google found its 3 pages, Bing was still processing), and a test visit showed up under Realtime in Google Analytics while opening the planner sent nothing to Google (see "Analytics and cookies" under Architecture).

**Improvements (2026-12-18)**: four things the owner asked for. Committed, pushed and live (`4b1e70c`). Migration `20261218090000_add_carry_weekly_tasks.sql` **was applied to the live project the same day** with the owner's OK, so pushing is safe. (Without the migration the planner still loads, but shows "We couldn't copy your weekly tasks into this week" and copies nothing.)
- **Weekly tasks are copied when a week is opened**, not only by Next week (see "Recurring tasks" under Key behaviours).
- **An event's date can be changed** in its dialog (see "Event date").
- **Sign out ends this browser's session only.** Settings has "Sign out on all devices" (see "Sign-out" under Auth).
- **Vite 8** (from 5) with `@vitejs/plugin-react` 6. `npm audit` finds 0 problems. `build.target` in `vite.config.ts` keeps Vite 5's browser list, because Vite 8's default drops iPhones before iOS 16.4. Needs Node 20.19+ or 22.12+ (Vercel uses 24.x).
- Also fixed: a 20px strip at the top of the screen wasn't dimmed behind the event and edit-task dialogs. They sit inside a `space-y-5` block, which adds a top margin, hence `!mt-0` on their backdrops.

Checked with the SQL on a throwaway Postgres (15 checks, including two devices at the same moment, RLS and a failed insert) and the production build in Chrome against a mocked Supabase (22 checks). Screenshots of the landing page, Terms, planner, goals, calendar and 404 match the live Vite 5 site in two themes at desktop and phone size.

**Fix pass (2026-12-17)**: committed, pushed and live (`a535356`). No migration, no new env var. Every bug was first reproduced in a browser against a mocked Supabase, then fixed and re-checked (`tsc`, lint and build pass too):
- **Signing out offline didn't sign you out.** The landing page showed, but the session stayed in the browser and the next reload opened the account again (see "Sign-out" under Auth initialisation pattern).
- **A tab left open over a deploy went blank** on the next page it opened (see "Stale page files" under Deployment).
- **Deleted or renamed weekly tasks came back** after going back a week and forward, and were doubled when next week couldn't be read (see "Recurring tasks" under Key behaviours).
- **A failed load looked like an empty account**, and an expired sign-in with the server unreachable sent you to the landing page (see Data layer and Auth).
- **Only the first 1000 events loaded**, oldest first, so the newest were missing.
- **Selecting text and letting go outside a dialog closed it** and lost what was typed.
- Smaller: labels for the planner and goal form fields, the sign-in error is announced, focus moves into the print view and back, the printed goal percentage matches the card, -1 takes off 1 on a goal that's past its target, the "Clear the offline copy?" button says "Clear", and a failed profile read no longer rewrites the name. `robots.txt`, `sitemap.xml`, canonical links and structured data were added, and `npm audit fix` cleared `semver`.

The three things left alone that day (weekly tasks only copied by Next week, no way to change an event's date, sign-out ending every session) were done on 2026-12-18.

To check signed-in pages without a real account, use the harness in `tests/browser/` (see Tests).

**New laptop check (2026-12-11)**: the project is at `D:\My Projects\Website\JourneySet` (it was `C:\CSIE\My Projects\...`). `.env` is present and points at the right project; its key is the newer `sb_publishable_...` format, which works with supabase-js and in the keep-alive `apikey`/`Authorization` headers (200 `[]` from here with both). `node_modules` is installed for Windows (Node 26.14, npm 11.21, Rollup's `win32-x64` binaries), and `sharp` + `png-to-ico` load, so `npm run icons` should work. `npm run typecheck`, `npm run lint` (0 problems) and `npm run build` pass, and before the audit fix below the build's main chunk (`index-CNHKSr_J.js`, 434 kB) was the same file the live site serves, so production matched the code. The dev server starts from `.claude/launch.json` (`journeyset-dev`, port 5173) with no console errors and reads Supabase. This laptop has no WSL, so the WSL note above only matters on another machine. Vercel deploys from GitHub on push, so the Vercel CLI isn't needed here. **Audit fix (2026-12-11, owner's OK)**: the check found 3 new production advisories (2 high) in `react-router` 7.18.3 (server-rendering and turbo-stream issues this client-only SPA doesn't use) and `ws` 8.21.3 (a Node-only dependency of `@supabase/realtime-js`). `npm audit fix` without `--force` moved them to `react-router`/`react-router-dom` 7.18.7 and `ws` 8.23.2, along with patch/minor bumps to dev tools (`typescript-eslint` 8.69 → 8.75, Tailwind's own dependencies, which dropped an old `glob` chain). Only `package-lock.json` changed; `package.json` ranges already allowed these versions. Afterwards `npm audit --omit=dev` is **clean**, and the full audit dropped from 16 to 2 (esbuild's dev-server issue via Vite 5, which needs the Vite major upgrade; see Known gaps). Typecheck, lint (0 problems) and build pass (main chunk `index-DGOOyENx.js`, 434.7 kB), and in the dev server `/terms`, `/privacy`, `/reset-password` (no session: "This reset link isn't valid"), `/app/planner` (signed out: redirects to `/`), the 404 page and the Sign in dialog all work with no console errors. The live site picks this up after the owner commits and pushes.

## Deployment (Vercel)

Live at https://journeyset.vercel.app/ (Vercel project `journeyset`, team `fullymeds-projects`). **Pushing to `main` auto-deploys to production.** Verified on 2026-09-30: commit `e5fe82d` went to production READY within minutes, and the deep-link fix was then live. The owner commits and pushes himself. `vercel.json` has two parts:
- **`rewrites`**: every path except `/assets/*` → `/index.html`, so deep links and refreshes (`/app/planner`, `/terms`, …) reach the SPA router. Vercel serves real static files (`/assets/*`, favicons, `robots.txt`) before applying rewrites. **Don't remove this.** Without it Vercel returns its own plain-text 404 for every route except `/`. That was the live behaviour until 2026-09-30. `/assets/` is left out (2026-12-17) so a missing file is a real 404 instead of the home page with a 200.
- **Stale page files**: every deploy renames the page chunks, so a tab opened before it asks for files that are gone. `utils/staleChunk.ts` reloads once on Vite's `vite:preloadError` (at most once a minute, never when the browser is offline), and `ErrorBoundary` (around the routes, and again inside `AppLayout`) shows "We couldn't open this page" if that doesn't help. Before 2026-12-17 the page went blank.
- **`headers`**: CSP + security headers. The CSP is **duplicated** as a `<meta http-equiv>` tag in `index.html` (the meta copy can't carry `frame-ancestors`). Allowing a new external host means editing **both** (`npm test` fails when they differ). `/assets/*` is cached for one day, not for ever: Vercel sends these headers with a 404 too, so a file missing for a moment could stay missing in a browser for a year.

## Stack

| Concern | Library / approach |
|---|---|
| UI framework | React 18 + TypeScript |
| Build tool | Vite 8 |
| Styling | Tailwind CSS 3, dark mode via `dark:` class on `<html>` |
| Icons | lucide-react only. Do **not** add other icon packages |
| Routing | react-router-dom v7 |
| Backend / auth | Supabase (`@supabase/supabase-js`) |
| Date utilities | date-fns |
| 3D (landing page only) | Three.js 0.187, lazy-loaded; keep `three` and `@types/three` on the same version |
| Font | Plus Jakarta Sans; Funnel Display 800 for headlines, page titles and the big day numbers (`font-display`). Both are our own files: `src/fonts.css`, `src/assets/fonts/` (with their licences), and two preloads in `index.html` |

## Routing

```
/           → LandingPage (redirects to /app/planner if authenticated)
/app/*      → ProtectedRoute → AppLayout (persistent sidebar)
  /app/planner   → PlannerPage  → WeeklyPlanner
  /app/goals     → GoalsPage    → GoalTracker
  /app/calendar  → CalendarPage → EventCalendar
  /app/settings  → SettingsPage
  /app/*         → NotFoundPage (fullPage={false}, rendered inside AppLayout)
/terms      → TermsPage (public, works whether authenticated or not)
/privacy    → PrivacyPage (public, works whether authenticated or not)
/reset-password → ResetPasswordPage (public; landing page for the password-reset email link)
*               → NotFoundPage (fullPage={true}, standalone with its own nav/footer)
```

**Code-splitting**: `App.tsx` loads every page except `LandingPage`/`NotFoundPage` with `React.lazy`. That covers the four app pages, Terms, Privacy and ResetPassword. Top-level routes fall back to `LoadingScreen`; in-app routes use a small `PageLoader` spinner inside `AppLayout`, so the sidebar stays put. `PrintView` is also lazy inside each page (`Suspense fallback={null}`). This took the main chunk from ~531 kB to ~432 kB (124 kB gzip) and cleared Vite's 500 kB warning. Add new routes the same way.

## Architecture

### Contexts (`src/contexts/`)

| Context | Exports | Persisted to |
|---|---|---|
| `AuthContext` | `user`, `login`, `register` (returns `needsConfirmation`), `logout`, `signingOut`, `logoutEverywhere`, `updateName`, `requestPasswordReset`, `updatePassword`, `passwordRecovery`, `deleteAccount`, `isLoading` | Supabase session |
| `ThemeContext` | `theme`, `setTheme`, `toggleTheme`, `isDark`, `themes` | `localStorage` (`journeyset:v1:theme`) |
| `CompactModeContext` | `isCompact`, `toggleCompact` | `localStorage` (`journeyset_compact_mode`) |

### Data layer (`src/api/`)

Each API file (`plannerApi`, `goalsApi`, `eventsApi`) follows the same pattern:
1. Reads from / writes to Supabase (primary source of truth). Each file has one row type (`PlannerTaskRow` / `GoalRow` / `EventRow`) and one mapper (`toTask` / `toGoal` / `toEvent`). All `snake_case` → `camelCase` conversion happens there, and DB `null`s become `undefined`.
2. On a successful fetch it writes a user-scoped localStorage cache. Successful create/update/delete calls also patch that cache, so the offline copy doesn't go stale after edits. All of this goes through `offlineCopy(feature)`, which refuses to write once that user has signed out.
3. On failure, reads fall back to the cache so the UI still renders. Every `get*` function returns `{ items, fromCache }` (`Loaded<T>` in `fetchRows.ts`); when `fromCache` is true the page shows `OfflineNotice` with a "Try again" button, so an old or empty list isn't taken for the real one. Writes return `null`/`false`, and the component shows an `ErrorBanner`.

**`fetchAllRows` (`src/api/fetchRows.ts`)** does every read. It pages with `.range()`, because Supabase cuts a response off at 1000 rows with no error (so the query needs an order that ends in `id`), and it gives up after 10 seconds. It calls `requireSession()` first, and so do the deletes: when the sign-in can't be renewed, supabase-js quietly uses the anon key, RLS answers with no rows, and that would empty the cache or make a delete look like it worked.

**`write` (`fetchRows.ts`)** sends every change: it checks the session first and gives up after 10 seconds, so a paused project shows an error instead of a spinner. A read waits for open writes and starts again if one was sent meanwhile; otherwise it could miss the new row and take it off the screen.

**New rows get their id in the browser** (`utils/newId.ts`) and are upserted, so trying again after a lost answer can't make a second one. Keep the id until the save works.

**`useItems(key, load)`** loads a list for a page: loading, offline copy, warning, reload, and ignoring slow answers for an old key. `useReload` inside it loads again on "Try again", when the browser is back online, and when the user comes back to the tab after a minute (quietly, without "Loading…"). **`useToday`** is today's date and moves on at midnight; don't use `new Date()` for "today" in a component.

**`accountApi.ts`**: `getAllMyData` (Settings → Download my data; reads the server, never the offline copy) and `saveProfileName`. A new column the user fills in belongs in that download too, because the legal pages promise "everything you've entered".

**Planner cache holds every fetched week**, not just the last one. `getPlannerTasks(userId, weekKey)` replaces only that week's slice of `journeyset:v1:planner:{userId}`, and the fallback filters by `weekKey`. Before 2026-09-30 the cache was overwritten per fetch, so offline you'd see the last-loaded week's tasks under whatever week you navigated to.

**Clearing optional fields**: `updatePlannerTask`, `updateGoal` and `updateEvent` treat `time` / `description` as "touch only if the key is present" (`'time' in updates`). Passing `time: undefined` or `''` writes `NULL`, which clears it. Omitting the key leaves it alone. Every other field uses `!== undefined`. Keep this: before, "clear the time" and "clear the description" silently did nothing, and changing a task's **day** in `EditTaskModal` wasn't persisted either (`day_key` wasn't in the update payload).

`plannerApi` also exports `recordSync` / `getLastSync` / `clearLastSync`, which `SettingsPage` uses to show the last-sync timestamp. `logout` clears it.

### Write failures & in-flight guards

- **`ErrorBanner`** (`src/components/ErrorBanner.tsx`) is a dismissible alert. `WeeklyPlanner`, `GoalTracker` and `EventCalendar` each hold an `error` string and render `<ErrorBanner>` above their content when a write fails (message: `SAVE_ERROR` in `src/constants/messages.ts`). The dialogs (`FormSheet`, `ConfirmDialog`) show their own error and **stay open** on failure, so the user's edits aren't lost. The banner goes away when the next save works.
- **Functional state updates**: after an `await`, always `setX(prev => ...)`, never `setX([...x, item])`. The captured array is stale if another write finished in the meantime.
- **Stale-response guard**: `useItems` ignores an answer for a key (user, or user and week) that isn't shown any more, so a slow week A can't overwrite week B.
- **Quick changes** (a tick, +1, "Stops at target") show at once and are saved through `createLatestSave` (`utils/latestSave.ts`): one request at a time per item, only the last value is sent, and a failure goes back to what the server has. Don't disable the control while it saves.
- **Double-submit guards**: `adding` on the add forms, `saving` in `FormSheet`, `busy` in `ConfirmDialog`, and one on Duplicate. **Next week** is disabled while the current week is loading, because weekly tasks move on from week to week and a skipped week would stay without them.

### Loading states

- **`LoadingScreen`** (`src/components/LoadingScreen.tsx`): the single full-viewport loading UI (logo + `Loader2` spinner) shown while auth is resolving. Used by both `App.tsx` (top-level `isLoading` from `useAuth`) and `ProtectedRoute`. Don't reintroduce a bespoke spinner in either place. Route any new "waiting on auth" case through this component so the loading UI stays visually consistent and on-theme.
- **Per-feature data fetches**: `WeeklyPlanner`, `GoalTracker`, and `EventCalendar` get `loading` from `useItems` and render a centered `Loader2` block (`h-8 w-8 animate-spin` + a caption) in place of the content while `true`. The planner keeps its seven panes on screen instead and shows "Loading…" next to the week. This matters because these lists start empty: without a loading flag, the "no data yet" empty state flashes before the real data arrives. `PrintView` already had this pattern (`isLoading` + `Loader2`); the other three follow the same convention. When adding a new data-fetching feature component, follow this pattern rather than leaving the empty state to double as a loading state.
- **`AuthModal`** shows a `Loader2` spin icon next to "Please wait…" on its submit button while `loading` is true, matching the same icon+text convention. The event modal, `EditTaskModal` and the add buttons follow the same icon convention while saving.

### Modals (`src/hooks/useModalFocus.ts`)

Every modal uses `useModalFocus(isOpen, onClose)`, and so do the phone menu and `PrintView`: Escape closes it, Tab is trapped, the page behind can't scroll (`dialog-open` on `<html>`), and focus is restored on close. One listener on the document serves a stack of open dialogs and only the top one gets the keys, so they work wherever the focus is, and also with a dialog on top of another. The dialog element gets `ref={modalRef}`, `role="dialog"`, `aria-modal` and `aria-labelledby`.

**Add and edit dialogs are `FormSheet`** (`EditTaskModal`, `EditGoalModal`, `EventModal`, `ChangeNameModal`): a real `<form>`, portalled, a bottom sheet on phones. `onSubmit` resolves to an error message or `null`; it can't be closed while it saves, and a click outside doesn't throw away changes. Use a real form everywhere, never a keydown listener for Enter: that also fires while someone is choosing Chinese or Japanese characters. Initial focus goes to an element marked **`data-autofocus`** if there is one (the event modal's Title input), else the first focusable element. Don't use React's `autoFocus` inside these, because the hook's focus call would override it. `onClose` is stored in a ref, so passing an inline arrow is fine. (Previously it was an effect dependency, so any parent re-render re-ran the effect and yanked focus back to the first field.)

**Backdrop clicks** go through `useBackdropClose(onClose)` (`{...backdrop}` on the backdrop element). It closes only when the press also started on the backdrop. Don't use a plain `onClick` with `e.target === e.currentTarget`: that also fires when text is selected inside the dialog and the mouse is let go outside it.

### Delete confirmations (`src/components/ConfirmDialog.tsx`)

Deleting a task, goal or event, resetting a goal and clearing the offline copy always go through `ConfirmDialog`. It is a small `alertdialog`, **portalled to `<body>`** at `z-[60]`, so it can open on top of the event dialog. Initial focus is on **Cancel** (`data-autofocus`). `onConfirm` resolves to an error message (shown in the dialog, which stays open) or `null` (it closes itself).

### Print / export (`src/components/PrintView.tsx`, `ExportButton.tsx`)

Each page has one **Export** menu (`ExportButton`): "Print or save as PDF" opens `PrintView`, and on the planner only, "Download as text (.txt)" calls `downloadWeekAsText()` (`src/utils/exportWeekText.ts`) with that week's tasks from `getPlannerTasks`. Before 2026-10-19 the text download was a separate white button inside `WeeklyPlanner`. The report's styles (`.print-*`, `.goal-item`, `.event-item` and so on) apply on screen too, so the preview looks like the paper. Their class names are shared with nothing else; the planner's own `.task-title` is written as `.task > .task-title` to stay out of the report. The menu is a real menu button: `aria-expanded`, `role="menu"`/`menuitem`, arrow keys, Escape returns focus to the button. Week-key helpers (`dateToWeekKey`, `weekKeyToMonday`) live in `src/utils/weekKey.ts` and are shared by `PrintView` and the text export.


`PrintView` is **portalled to `<body>`** and adds `print-view-open` to `<body>` while mounted. `index.css` has `@media print { body.print-view-open > #root { display: none } }`, so only the report prints, not the sidebar, header and page underneath it. Escape closes it. Props: `view`, `weekKey` (planner: `PlannerPage` tracks it via `WeeklyPlanner`'s `onWeekChange`), and `month` (calendar: `CalendarPage` tracks it via `EventCalendar`'s `onMonthChange`, so Export prints the month you're looking at, not always the current one). `weekKeyToMonday` uses `setISOWeek` + `startOfISOWeek`. Don't go back to adding `86400000` ms per day, which lands on Sunday 23:00 across a daylight-saving change.

### Favicon set (`public/`)

`favicon.svg` is the source of truth: a 32×32 vector redraw of the in-app logo badge (indigo-500→violet-600 gradient, `rounded-lg`-equivalent corners, white lucide `Compass` glyph at the exact same geometry used in `AppLayout`/`LandingPage`/etc.). `favicon.ico` (16/32/48 multi-res), `apple-touch-icon.png` (180×180), `icon-192.png`, and `icon-512.png` are all rasterized from it. Don't hand-edit the PNGs/ICO directly; regenerate them from `favicon.svg` if the mark ever changes. `site.webmanifest` references the two PNG icons, and its `theme_color` and `background_color` are the Light page colour (`#e6e8fc`). The logo badge stays indigo. All five files plus the manifest are linked from `index.html`'s `<head>`. Regenerate them with **`npm run icons -- favicons`** (`scripts/generate-icons.mjs`; `sharp` + `png-to-ico` are devDependencies since 2026-10-06). Run against the current `favicon.svg`, it reproduces the committed files visually; only the PNG compression differs, so the originals were kept to avoid binary churn.

### Link previews / Open Graph (`index.html`, `public/og-image.png`)

`index.html` has static `og:*` and `twitter:*` tags with **absolute** `https://journeyset.vercel.app/...` URLs. They're the same for every route: link-preview crawlers don't run JS, so `usePageMeta` can't change them. `og-image.png` (1200×630: the landing page's hero in Gold, as a flat drawing) is drawn from an inline SVG in `scripts/generate-icons.mjs` (`npm run icons -- og`). Its text uses system sans-serif fonts because librsvg can't load web fonts, so check it visually after regenerating. If the production domain changes, update the URLs in `index.html` and the URL text in the script.

### Legal pages (`src/pages/TermsPage.tsx`, `src/pages/PrivacyPage.tsx`)

Both are thin content components wrapped in `LegalPageLayout` (`src/components/LegalPageLayout.tsx`), which owns the shared nav (`PublicNav`, also used by the 404 and reset-password pages), the footer and the prose styling (descendant-selector classes for `h2`/`p`/`ul`/`a`/`strong`/`code`; write page content as plain semantic HTML inside a `<section>` per clause, don't add per-element classes). `LegalPageLayout` reads `useAuth()` itself to point its back link at `/app/planner` or `/`, same pattern as `NotFoundPage`. Routed at `/terms` and `/privacy`: public, top-level routes outside `/app/*`, so they render for both signed-in and signed-out users. Linked from the `LandingPage` footer, the register form in `AuthModal` (consent line, register mode only), `SettingsPage` (small legal-links row), and cross-linked in `LegalPageLayout`'s own footer. When editing the copy, keep the "Last updated" date in sync with actual content changes.

### Per-page meta (`src/hooks/usePageMeta.ts`)

This is a client-rendered SPA with no SSR, so there's no head-management library (react-helmet, etc.); `usePageMeta(title, description)` sets `document.title` and the `<meta name="description">` content directly in a `useEffect`, restoring the previous values on unmount. Every route-level component calls it once near the top of the component body: `LandingPage`, `NotFoundPage`, and each page in `src/pages/` (`PlannerPage`, `GoalsPage`, `CalendarPage`, `SettingsPage`). When adding a new route, add a `usePageMeta` call with a distinct title/description rather than leaving the previous page's meta in place.

Public pages (`/`, `/terms`, `/privacy`) also pass their path as the third argument, which adds a canonical link. A new public page needs that and a line in `public/sitemap.xml`. `public/robots.txt` keeps crawlers out of `/app/` and `/reset-password`. The structured data is in `index.html`; the CSP allows it because browsers don't run `application/ld+json`.

### Analytics and cookies (`src/utils/analytics.ts`, `CookieBanner.tsx`, `LegalLinks.tsx`)

Google Analytics 4 property "JourneySet" (`570878061`, measurement ID `G-9WHNTP402C`) in the owner's "Max" Analytics account. The owner chose what it counts: views of the public pages and new sign-ups, only after **Accept**.

- **Nothing from Google loads before Accept.** The choice is kept in `journeyset:v1:analytics_consent` (`granted` / `denied`). "Cookie settings" in the public footers (`LegalLinks`) opens the banner again. "No thanks" turns sending off and deletes the `_ga` cookies.
- **Only on `journeyset.vercel.app`.** On localhost and preview builds there's no banner, no "Cookie settings" link and no tag.
- **Public pages only.** `usePageMeta` calls `openPublicPage` when a page passes a `canonicalPath`. On every other page `window['ga-disable-G-9WHNTP402C']` is true, so the tag sends nothing from `/app/*`, `/reset-password` or the 404. **Never give a private page a `canonicalPath`.**
- **The tag counts the first page by itself.** Google serves new tags as a Tag Manager container (`GTM-PBNTKKM3`, made automatically) that ignores on-page settings such as `send_page_view: false`, and it reads the address bar. So `loadTag` first removes everything but `utm_*` from the address, and the code only sends `page_view` for later pages. Sending one for the first page too would count it twice.
- **`sign_up`** is sent from `register` in `AuthContext`, with no name, email or id. An email that already has an account isn't counted (Supabase returns no `identities` for it).
- **Settings in Google that must stay off**, because the Privacy Policy depends on them: enhanced measurement (it would record clicks, scrolls and forms) and "user-provided data" in the tag's settings (it looks for emails and phone numbers on the page). Google signals and ad personalisation are off in the code.
- **CSP**: `script-src` allows only `https://www.googletagmanager.com/gtag/`; `img-src` and `connect-src` allow that host and `*.google-analytics.com`. Don't add a tag to the container without checking the CSP, the banner text and the Privacy Policy.
- The banner is `sticky` after the page content, not `fixed`, so it never covers the footer.

To test it, serve `dist` under the live address in Playwright (`context.route('https://journeyset.vercel.app/**')` with the headers from `vercel.json`), let the real `gtag/js` load, and answer `*.google-analytics.com` yourself so no test visits are counted.

The `google-site-verification` and `msvalidate.01` tags in `index.html` prove ownership to Search Console and Bing. Removing them loses access to the reports.

### Landing page and the 3D week (`src/components/landing/`, `src/three/`)

- **One scene for the whole page.** `WeekScene` (`weekScene.ts`, helpers in `weekParts.ts`) is plain Three.js with no React. Its canvas is fixed behind the page (`.land-canvas`). Don't add a second canvas.
- **Chapters**: `week, day, goals, month, themes, end` (`CHAPTERS`), one per `<section data-chapter>` and in the same order. Each has a pose: where the panes stand and where the camera is. `WeekCanvas` turns the scroll position into `setView`, which blends two poses. A new 3D section needs both a `data-chapter` section and a pose in `buildPoses`.
- **Layout lives in CSS.** Every chapter keeps an empty `data-stage` box and the scene fits its picture into it. `.land-pin` holds a section still while you scroll, but only in windows at least 700px tall. `GoodToKnow` has a solid background and `data-cover`, which pauses the scene while it covers the window.
- **The examples are shared**: `LandingPage` holds the goals, weekly toggles and event times, and passes them to both the sections and the scene. They're made up (`exampleGoals.ts`), and so are the beads in the other panes and the dots in the month, so keep the word "example" next to them. The month uses today's real date.
- **Colours** are the `--land-*` variables in `index.css`, one set per theme, with matching `land-*` Tailwind classes. The scene reads the same variables; `--land-sky` places the disc (a moon in Dark). Tone mapping is off so the canvas matches the page exactly. The signed-in app uses them too (see Design system). `ThemeContext` also gives the browser's own bar the page colour.
- **Speed**: Three.js is its own chunk (about 144 kB gzip), loaded after the text and buttons. Touch devices, 4 GB / 4 cores or less, and data saver start with the `lite` scene; `watchSpeed` steps a slow device down further (pixel ratio, then no real glass).
- **Fallbacks**: reduced motion draws still frames; no WebGL shows `FlatWeek`, `FlatPanes` or `FlatMonth` in the same boxes.
- **CSP**: everything in the scene is drawn in code. No model, texture or HDR files, so nothing needs adding to the CSP.
- **Words on the glass** are small canvas pictures. Keep `willReadFrequently: true` (`drawOnCpu`): without it Chrome sometimes left out a piece of a letter.
- **`ScrambleText`** keeps the real headline underneath in one piece and lays the shuffled letters over it. Don't wrap the headline's own letters: that drops the kerning and the line runs off the page. `Headline Stand-in` in `index.css` is Arial at Funnel Display's width, for the moment before the fonts arrive. `Magnetic` moves a wrapper, for mice only.
- In the dev server `window.week.detail` shows which version is running. Headless Chrome needs `--use-angle=d3d11 --enable-gpu` to test the full one.

### Storage (`src/utils/storage.ts`)

Typed `localStorage` wrapper. Fixed keys are in the `StorageKey` union type (add new keys there, or `tsc` rejects them; `last_sync` was missing until 2026-09-30). User-scoped cache keys are generated by `storage.getUserKey(feature, userId)` (which returns `StorageKey` via a cast) and look like `journeyset:v1:planner:{userId}`. `storage.clearUserCache(userId)` removes the three data caches (Settings → Clear offline copy). `storage.clearUserData(userId)` removes those and `weekly_copies` (a list older versions kept; nothing writes it since 2026-12-18); sign-out and account deletion call it, so a shared device doesn't keep the previous user's data.

### DB ↔ TypeScript naming

Supabase columns are `snake_case`; TypeScript types are `camelCase`. The mapping is done entirely inside the API layer (e.g. `day_key` → `dayKey`, `created_at` → `createdAt`). Never pass raw DB column names into components.

### Database schema (`supabase/migrations/`)

All four tables have **Row Level Security** enabled. Every policy enforces `auth.uid() = user_id`. `20260930063000_add_updated_at_triggers.sql` adds `public.set_updated_at()` (with `search_path` pinned to `''`) and a `BEFORE UPDATE` trigger on all four tables. Before that, `updated_at` always equalled `created_at`. It is applied to the live project. The first four migrations were applied by hand (the live project's migration history is empty apart from this one), so `supabase db push` would try to re-run them. Apply new migrations individually.

`20261006090000_add_delete_my_account.sql` defines `public.delete_my_account()`, a `SECURITY DEFINER` function (`search_path=''`) that deletes `auth.users` where `id = auth.uid()`. All four tables `ON DELETE CASCADE` from `auth.users`, so it removes everything the user owns. EXECUTE is granted to `authenticated` only (revoked from `PUBLIC`/`anon`). Verified beforehand: the migration role `postgres` has DELETE on `auth.users`, and all four FKs are cascade (`confdeltype = 'c'`). **Applied to the live project on 2026-10-06** with the owner's OK, then verified: `prosecdef = true`, `search_path=""`, anon can't execute, authenticated can. The Supabase security advisor lists it under "Signed-In Users Can Execute SECURITY DEFINER Function" (lint 0029). That's intended here: the function can only ever delete the caller's own row.

`20261218090000_add_carry_weekly_tasks.sql` adds `planner_tasks.copied_to_week` and `public.carry_weekly_tasks(target_week)`, a `SECURITY INVOKER` function (RLS applies) that only `authenticated` can execute. See "Recurring tasks" under Key behaviours. **Applied to the live project on 2026-12-18** (listed there as version `20261218124908`), then verified: `SECURITY INVOKER`, `search_path=""`, anon gets 401/42501, a signed-in call works and changed no existing rows, and the security advisor shows nothing new.

`20261223090000_rls_speed_and_limits.sql` rewrites all 15 policies with `(SELECT auth.uid())` (same rules, worked out once per query instead of per row) and adds CHECK constraints for lengths, days, weeks, dates, times, categories and goal values, because a signed-in person can call the API without our forms. The limits match `src/constants/limits.ts`; `npm test` fails when they differ. The constraints are `NOT VALID`, so rows that are already there aren't checked. **Not applied to the live project yet**: it needs the owner's OK. It passed 28 checks on a throwaway Postgres, and on 2026-12-23 no live row broke a limit (counts only).

| Table | Key fields |
|---|---|
| `profiles` | `user_id` (FK → `auth.users`), `email`, `name` |
| `planner_tasks` | `day_key` (day name: `Monday`–`Sunday`), `week_key` (YYYY-Www), `recurring` (`'none'`\|`'weekly'`), `copied_to_week` (YYYY-Www, set once a weekly task has been copied) |
| `goals` | `target_value`, `current_value`, `unit`, `allow_exceed_target` |
| `events` | `date_iso` (YYYY-MM-DD), `time` (HH:MM, optional), `category` (`work`\|`personal`\|`health`\|`social`\|`other`) |

## Design system

Since 2026-12-21 the whole site shares one system. The page is one field of the theme's colour, and glass panes sit on it.

| Surface | Class | Used for |
|---|---|---|
| The page | `.app-shell`, `.landing` | `--land-bg` with `--land-ink` text |
| A pane | `.pane` | forms, days, goals, calendar cells |
| The lit pane | `.pane-lit` | today, and a finished goal |
| A sheet | `.sheet` | dialogs, menus, notices, event labels |

**Text takes its colour from the surface.** `.pane-lit` and `.sheet` reset `--fg` (text and solid buttons), `--on-fg` (text on a solid button) and `--bead`; `--danger` and the `--cat-*` category colours follow too. So use `text-fg`, `text-fg/80`, `bg-fg/10`, `bg-fg text-on-fg` and `text-danger`, and the same markup works on every surface. There are no `indigo`, `slate` or `dark:` colours in the app any more, and no `text-on-accent`.

Shared classes in `src/index.css`: `.btn` with `.btn-solid`, `.btn-soft` or `.btn-danger`; `.icon-btn` and `.icon-btn-sm`; `.field` and `.field-label`; `.check` (checkbox); `.bead` with `.is-full`; `.app-title` (page titles).

**The week's layout goes by the room next to the sidebar, not the window** (`.week-room` is a CSS container): a list, rows from 600px, seven columns from 940px, roomier columns from 1300px. `--done` on a `.day` sets how light it is.

### Themes

Five **fixed** themes: `light`, `dark`, `sky`, `gold`, `forest` (defined in `src/constants/themes.ts`).

- Each theme is one block of `--land-*` colours in `src/index.css`; `dark` and `forest` also set the `.dark` class.
- **Until someone picks a theme** (since 2026-12-21) the public pages are Gold and `/app/*` follows the system's light or dark mode. The rule is in `defaultTheme` (`ThemeContext`) and again in `public/theme-init.js`; change both. Only a real choice is saved.
- `ThemeContext` writes `data-theme="<name>"` on `<html>` and persists the theme **name** to `localStorage` (`journeyset:v1:theme`; the old `'light'`/`'dark'` values are still valid). A pre-paint script, **`public/theme-init.js`** (loaded by a `<script src>` in `index.html`'s `<head>`; it's external because the CSP's `script-src 'self'` forbids inline scripts), applies the saved theme before React mounts to avoid a flash.
- `tailwind.config.js` maps the variables to `land-*`, `fg`, `on-fg`, `bead` and `danger`. Values are R G B triplets, so `/80` modifiers work. **Never hardcode a colour.** After changing the config, restart the dev server if a new class doesn't show up.
- `data-theme` also works on a single element: that's how Settings draws each theme's pane in its own colours.
- Adding a theme: add an entry to `THEMES` (its swatch colours are used by the sidebar and the landing page), add a `[data-theme='…']` block in `index.css`, add its name to the allow-list in `public/theme-init.js`.
- The picker lives in `SettingsPage` (full) and the `AppLayout` sidebar (swatch row / cycle button when compact). The `PrintView` `@media print` CSS is intentionally still hardcoded indigo, because printouts are always light.

**Custom Tailwind additions** (see `tailwind.config.js`):
- Breakpoint `xs: 475px`: fills the gap between 320 px phones and the standard `sm: 640px`.
- `fontFamily.sans` set to Plus Jakarta Sans.
- `minHeight.dvh` / `height.dvh` = `100dvh`.

**Safe-area utilities** (see `src/index.css`): `.pt-safe`, `.pb-safe`, `.pl-safe`, `.pr-safe`: these wrap `env(safe-area-inset-*)` for notch / Dynamic Island / home indicator support. Apply to sidebar, sticky headers, modal backdrops, and footers.

## Responsive design

| Breakpoint | Target devices |
|---|---|
| base (< 475px) | Small Android / iPhone SE / iPhone 14 |
| `xs:` (475px+) | Large phones (iPhone 14 Pro Max, Pixel 8) |
| `sm:` (640px+) | Landscape phone / small tablet |
| `md:` (768px+) | iPad mini / iPad Air |
| `lg:` (1024px+) | iPad Pro / laptop |
| `xl:`+ | Desktop |

**Key responsive patterns**:
- `AuthModal` and every `FormSheet` dialog (`ConfirmDialog` and `DeleteAccountDialog` are centred cards at every size) render as **bottom sheets** on mobile (`items-end`, `rounded-t-2xl`, `sheet-enter`) and centred cards on `xs:+`. See Design rules for the motion.
- Below `lg` the sidebar is a drawer: the header shows the menu button (`aria-expanded`, Escape closes the drawer and refocuses the button) and the JourneySet name. The daily quote sits in the sidebar; it hides in compact mode and in windows up to 760px tall.
- Buttons have `min-h-[44px]` (Apple HIG minimum touch target); icon buttons follow the touch-target rule under Design rules.
- `min-h-dvh` replaces `min-h-screen` everywhere, because `100vh` on iOS Safari includes the retractable URL bar.
- `viewport-fit=cover` in `index.html` enables safe-area CSS on notched devices.

## Auth initialisation pattern

`AuthContext` uses **only** `onAuthStateChange` to determine the initial auth state. Do **not** re-introduce `supabase.auth.getSession()` inside a `useEffect`.

**Why**: `getSession()` silently attempts to refresh an expired token over the network. If that request hangs (Supabase project paused, flaky network, cold-start), the `await` never resolves, the `finally` block never runs, and `setLoading(false)` is never called, causing a permanent loading spinner.

`onAuthStateChange` fires `INITIAL_SESSION` synchronously from `localStorage` on mount (no network call), so `setLoading(false)` is called in the same JS tick. Any token refresh happens in the background via subsequent events (`TOKEN_REFRESHED`, `SIGNED_OUT`).

The profile name is fetched with a fire-and-forget `.then()` after setting the user from session data, so a slow or failing profile query never blocks the initial render. It is deferred with `setTimeout(..., 0)` because Supabase warns against calling other `supabase` methods inside the `onAuthStateChange` callback (the auth lock is held).

A **5 s safety timer** also ends the loading state if `INITIAL_SESSION` never arrives.

**Stable `user` identity**: the callback also fires on `TOKEN_REFRESHED` and on tab re-focus. It only calls `setUser` (and refetches the profile) when the user **id** changes. Otherwise every refresh would create a new `user` object and make every data effect refetch and flash its spinner.

**Sign-up**: `register` returns `needsConfirmation: true` when `signUp` succeeds without a session (email confirmation enabled). `AuthModal` then shows a "Check your email" panel instead of silently closing. `emailRedirectTo` is `window.location.origin`. Supabase only honours it if that origin is in the project's Auth → URL Configuration redirect allow-list (otherwise it falls back to the Site URL).

**Sign-in form**: the 8-character `minLength` applies to **register only**. On login it would block existing accounts created under Supabase's 6-character default.

**Sign-out**: `logout` calls `signOut({ scope: 'local' })`, which ends this browser's session and leaves other devices signed in (supabase-js's default is every session). It waits at most 4 seconds, and then always runs `endLocalSession()`, which removes the saved session from localStorage by hand and clears the user's data and the last-sync stamp. **Keep the removal by hand.** When the server can't be reached, `signOut()` returns an error and keeps the session, and so does `signOut({ scope: 'local' })`, because it calls the server first too. Until 2026-12-17 that meant the next reload signed the person back in. `logoutEverywhere` (Settings → Sign out on all devices) uses `scope: 'global'` and does the opposite when the server can't be reached: it keeps you signed in and says so, because pretending it worked would be a lie. It checks for a session first, since `signOut()` without one reports success and never calls the server. Other devices keep working until their access token runs out, up to an hour with Supabase's default.

**Offline with an expired sign-in**: supabase-js retries for up to 30 seconds and then reports no session, but keeps the saved one (it deletes it only when the server rejects it). So on the 5-second timer, or on an `INITIAL_SESSION` with no session, `AuthContext` shows the user from `getStoredAuthUser()` with their offline copy, and supabase-js renews the sign-in by itself later. `currentUserId` is a ref that `endLocalSession` resets; without that, signing in again as the same person would do nothing.

**Password reset**:
1. `AuthModal` login mode has a "Forgot password?" link, which opens an internal `forgot` sub-step (not a third `mode` prop) that calls `requestPasswordReset(email)` → `resetPasswordForEmail(email, { redirectTo: origin + '/reset-password' })`. The "check your email" message is deliberately neutral ("If an account exists…"), so it doesn't reveal which emails are registered.
2. The email link gives the user a short-lived recovery session, and Supabase fires `PASSWORD_RECOVERY`. `AuthContext` sets `passwordRecovery`, and `AppContent` redirects to `/reset-password` from **any** path. That covers the case where Supabase falls back to the Site URL because `/reset-password` isn't in the redirect allow-list.
3. `ResetPasswordPage` has the new-password + confirm fields (8+ characters) → `updatePassword` → `/app/planner`. With no session, it shows "This reset link isn't valid" plus Supabase's `error_description` from the URL hash. **`initialUrlHash`** (exported by `utils/supabaseClient.ts`) captures that hash at module load, before supabase-js parses and clears it.

Testing note: the error text only appears on a real page load. Changing just the `#hash` in an open tab doesn't reload the page.

**Account deletion**: Settings → Your data → **Delete account** opens `DeleteAccountDialog`. The user must type their email to enable the button. `deleteAccount()` calls `supabase.rpc('delete_my_account')`, then signs out locally, clears the cache and goes to `/`. The SQL function is in `20261006090000_add_delete_my_account.sql` (see Database schema; applied).

**Expected console noise on delete**: right after the RPC, `signOut({ scope: 'local' })` still POSTs `/auth/v1/logout`. The user is already gone, so Supabase answers **403 `user_not_found`** ("User from sub claim in JWT does not exist"). supabase-js deliberately ignores 401/403/404 there and removes the local session anyway. The browser still prints the failed request in red. Leave it; it is not a bug.

## Key behaviours to preserve

- **Recurring tasks**: `WeeklyPlanner`'s load effect calls `carryWeeklyTasks` (`carry_weekly_tasks` in Postgres) before it reads the week, for the current week and later ones, never for past weeks. The function copies every weekly task from an earlier week that hasn't been copied yet, and marks the original with `copied_to_week` in the same statement. Each task is copied once, ever; the copy carries the repeat on. So a copy that was deleted or renamed stays that way on every device, two devices can't double a task, and after a few weeks away the tasks land in the week you open. Keep the order (copy, then read), or the copies won't show. Until 2026-12-18 only Next week copied, and each browser kept its own list.
- **Calendar days**: a click on a day with events shows them in the side panel; an empty day opens New event.
- **Event date**: `EventModal` edits the date; the selected day stays put until the save works, then the calendar moves to the new date. Save is disabled for an empty date or one outside 1900 to 2100 (a half-typed year reads as "0002").
- **Event delete in the dialog**: Delete inside `EventModal` opens `ConfirmDialog` on top. Escape closes only the confirmation; a delete that works closes both.
- **Weekly tasks can't be moved to another week** in the edit dialog, because they copy themselves. Other tasks can.
- **No one-click deletes**: tasks, goals and events are deleted only through `ConfirmDialog`; the account only through `DeleteAccountDialog` (type-your-email). Keep new destructive actions behind a confirmation too.
- **Parsing `YYYY-MM-DD`**: use date-fns `parseISO(dateISO)` (local midnight), never `new Date(dateISO)` (UTC midnight, which is the previous day for anyone west of UTC). Or compare the strings directly, as `PrintView` does.
- **localStorage fallback**: API functions catch Supabase errors and return the cached value. Don't remove the catch blocks.
- **Dynamic Tailwind classes**: never build class strings by interpolation (e.g. `` `gap-${n}` ``). Tailwind's scanner can't detect them at build time; use full static class names in ternaries instead.
- **404 handling**: `NotFoundPage` (`src/components/NotFoundPage.tsx`) is used at both catch-alls in `App.tsx`: the top-level `*` route (`fullPage={true}`, renders its own nav/footer since there's no layout wrapping it) and the nested `/app/*` catch-all inside `AppLayout` (`fullPage={false}`, renders just the centered content since the sidebar/header are already provided). It reads `useAuth()` itself to point "back home" at `/app/planner` when signed in or `/` when signed out. Don't hardcode the home link.

## Design rules

**One look for the whole site (since 2026-12-21)**: theme colours over the whole page, Funnel Display headlines (two lines at most on public pages), glass panes, and pill buttons at least 44px tall. No labels above headings, numbered steps, thin dividing lines, rows of icon cards, coloured side bars or gradients. No panes inside panes. 3D and scroll effects are for the landing page only; the app is a daily tool.

On 2026-10-19 the owner had the UI reviewed and polished with the UI/UX Pro Max, taste (redesign-existing-projects), Frontend Design and Emil Kowalski design-engineering skills. The look changed on 2026-12-21, but these rules still hold.

- **Contrast (WCAG AA)**: body-size text needs 4.5:1, and icons, field borders, beads and category dots 3:1. The lightest text allowed is `text-fg/80`; anything fainter fails in Gold or Sky. Check a new colour in all five themes and on a plain pane, a lit pane and a sheet.
- **Touch targets**: `.icon-btn` is 44px. `.icon-btn-sm` (edit, duplicate, delete, reset) is 36px for a finger and 30px for a mouse. The planner's complete toggle is a 36px button around a 20px bead. Other buttons are at least 44px (the filter pills 40px).
- **Task buttons**: in the seven-column week they float over the task on hover, for mice only. `:has(:focus-visible)` shows them for keyboard users; don't use `:focus-within`, or they stay open after a click. Touch screens always show them.
- **Focus**: `index.css` gives every element a 2px `:focus-visible` outline in the text colour of its surface (keyboard only, never on mouse clicks); text fields keep their own ring, on `:focus-within` too, because the clock and date buttons inside them take the focus. Don't add `outline-none` without a replacement. Both layouts have a "Skip to content" link to `#main`.
- **Text fields** use `.field`: 16px on phones, because iOS zooms the page when you focus anything smaller.
- **Hover** only applies on devices that can hover (`future.hoverOnlyWhenSupported` in `tailwind.config.js`), so taps don't leave buttons stuck in their hover style.
- **Motion** (Emil Kowalski's rules): only `transform` and `opacity` animate, never `transition-all` (use `transition`). Tokens: `--ease-out: cubic-bezier(0.23,1,0.32,1)` and `--ease-drawer: cubic-bezier(0.32,0.72,0,1)`. Buttons scale to 0.97 while pressed (`button:active` in `index.css`). Dialogs slide up as sheets on phones (`.sheet-enter`, 280ms drawer curve) and fade/scale in from 0.96 on larger screens (180ms); centred dialogs use `.modal-pop`, backdrops `.backdrop-enter`, menus `.menu-enter` (grows from the top-right, where its button is). Keep UI animation under 300ms. `prefers-reduced-motion` turns off every movement but keeps colour and opacity fades.
- **Dark themes** set `color-scheme: dark` (`.dark` in `index.css`), so checkboxes, time pickers, select lists and scrollbars aren't bright white.
- **Icons**: lucide only, decorative ones get `aria-hidden="true"`, icon-only buttons need an `aria-label`. Edit is `Pencil` (it was a mis-imported `CreditCard` until 2026-10-19).
- **Semantics**: no interactive element inside another (calendar day cells are clickable `div`s whose date number is the real `<button>`; event labels are `<button>`s). Toggles use `aria-pressed` (planner filters, goal "Stops at target", compact mode), the current nav item `aria-current="page"`, today's date `aria-current="date"`, goal bars `role="progressbar"` with values.
- **Calendar layout**: the month's height comes from `--weeks` (rows in the month) and the window. The side panel sits under the grid until `xl` (it squeezed day cells to about 43px at 1024px). From `sm` up, cells show event titles; the time shows only at `2xl`, on hover and in the side panel. Phones show one coloured dot per event.

## Writing style

On 2026-10-16 the owner had all user-facing text, the legal pages and both docs rewritten with the Humanizer and Stop Slop skills. Keep new text in the same style.

- User-facing text (pages, buttons, messages, page titles and descriptions, the link-preview card) uses a plain, friendly voice: "you" and "we", everyday words, short sentences. British spelling, as the app already uses ("organised", "colour"). No hype words such as elegant, seamless, powerful, perfectly, effortless, "companion" or "journey" (other than in the name).
- Headings, buttons, labels, nav items and page titles use sentence case: "Weekly planner", "Add event", "Clear offline copy", "Page not found | JourneySet". "Terms of Use" and "Privacy Policy" keep their capitals because they're document names, and so do the theme names (Light, Dark, Sky, Gold, Forest) and event categories.
- "Sign in", "Sign up" and "Sign out" are the verbs; "sign-in" is only a noun.
- Messages say what happened and what to do next, as full sentences with a full stop: "We couldn't save that. Check your connection and try again." (`SAVE_ERROR`), "Your name needs at least 2 characters." Don't add "successfully". Supabase Auth errors go through `friendlyAuthError()` in `AuthContext`; add a case there rather than showing a raw message like "Invalid login credentials".
- Delete confirmations read `"<title>" will be deleted. You can't undo this.`, with straight quotes (`&quot;` in JSX).
- No em dashes anywhere: UI text, code comments, CSS, SQL or docs. Use a comma, a colon, parentheses or a new sentence.
- Don't claim things that aren't true. No user counts or invented stats (the landing page once said "Join thousands" and showed "10K+ / 95% / 5K+"). Feature text has to match what the app does: Export opens a print view you can print or save as a PDF, and weekly tasks are copied when you move to next week.
- The legal pages are plain English, but their promises are binding. Change the code and the pages together, and bump the "Last updated" date when the wording changes. Button names quoted in them (Settings → Clear offline copy, Settings → Delete account, the Export button) must match the real labels.
- The link-preview image's headline lives in `scripts/generate-icons.mjs`. Keep it in step with the landing page hero ("See your whole week"), then run `npm run icons -- og`.

## Known gaps / possible next steps

Not broken, not asked for yet. Flagged here so a future session (or a fresh chat) has the context without re-deriving it:

**Start here: the owner's open to-do list (as of 2026-12-23).** If sign-in ever fails everywhere, first look at the latest keep-alive run and `get_project` (see Environment → Paused again in December 2026; every daily run from 2026-12-11 to 2026-12-22 was green). Offer these steps, don't do them unasked, most important first.

1. **One password reset on the live site.** The reset flow is proven on `localhost:5173`, but the production redirect (`https://journeyset.vercel.app/reset-password`) hasn't been used yet. Needs the owner's inbox and a throwaway account (about 2 minutes).
2. **A real-phone check.** (Now also for the redesigned planner, goals and calendar.) All phone testing so far was in emulated phone windows. Scroll the new landing page (does the 3D week stay smooth?), then tap through bottom sheets, the drawer, icon buttons and the calendar dots on an actual phone.
3. **Longer term:** a human legal review of Terms/Privacy before real or paying users; move email off Gmail SMTP (to Resend or similar) if sign-ups grow.
4. **Apply migration `20261223090000`** (see Database schema), when the owner says yes.

The bullets below have the detail and history for each.

- **Both passes browser-verified end to end on 2026-10-06**, with a throwaway account on `localhost:5173`, each step checked against the live DB. Covered:
  - planner: add (timed + weekly), edit day / set time / clear time, complete + duplicate clicked back-to-back
  - delete confirmations: Escape cancels; confirm deletes; stacked on top of the event modal, Escape closes only the confirm
  - weekly task copied into the next week exactly once after forward → back → forward
  - goals: target 0 rejected, 2.5-hour target, same-tick +1 burst → 1, clamps at target, +1 disables
  - calendar: correct local date on edit, time/description cleared to NULL, search shows dates
  - `updated_at` trigger moves on edit only
  - print CSS hides `#root` and leaves only the report
  - sign-out clears the three per-user caches, `weekly_copies` and `last_sync`, and removes the saved session even offline
  - real password-reset email → `/reset-password` → new password
  - Delete account: button gated on exact email (case-insensitive); user + profile + tasks cascade-deleted (users 7 → 6)

  How it was run: Claude can't type passwords into the real Supabase sign-in, so the owner signed in, and set the new password, in Chrome; Claude drove the Claude in Chrome extension. That tab was in the background, which blocks real keystrokes and clicks, so most steps used in-page `.click()` and React-compatible value setters. Re-test on a real device before relying on touch details.

- **Email delivery**: the owner set up custom SMTP (Gmail) on 2026-10-06. Confirmation and reset emails both reached a non-team Gmail address that day. Gmail SMTP has its own daily sending limits, so a dedicated provider (Resend, etc.) is worth it if the user base grows. Supabase's built-in sender only reaches the Supabase team and is not an option for real users.
- **Per-route link previews**: the OG tags are site-wide (see Link previews above). Per-route cards would need prerendering/SSR; not worth it for this app.
- **Legal pages content review**: `TermsPage`/`PrivacyPage` (see above) were drafted by Claude, grounded in what the app actually does (Supabase, RLS, localStorage caching, Google Analytics after consent), but are not a substitute for actual legal review. Worth a human pass before treating them as binding, especially if the app ever gets real paying users or handles data from EU/UK users (GDPR) or California users (CCPA); neither is addressed explicitly.
- **Advisories**: `npm audit` finds 0 problems since the Vite 8 upgrade (2026-12-18). New ones can appear at any time, so run `npm audit --omit=dev` now and then; a plain `npm audit fix` (no `--force`) is the safe first step.
- **Supabase advisors (as of 2026-09-30)**: Security: *Leaked password protection disabled* (Auth → Password settings; may need a paid plan). Performance: all 15 RLS policies call `auth.uid()` directly instead of `(select auth.uid())`; migration `20261223090000` fixes that once it's applied. The remaining "unused index" infos just mean there's barely any traffic yet.
- **Auth URL configuration**: the owner set it on 2026-10-06 (Site URL `https://journeyset.vercel.app`; Redirect URLs `https://journeyset.vercel.app/**` and `http://localhost:5173/**`). The localhost redirect is proven, since the reset test landed on `localhost:5173/reset-password`. The production redirect will be proven by the first real reset after deploy. The Supabase MCP can't read these settings, so changes there must be checked by hand.

# JourneySet

A free weekly planner built with React, TypeScript and Supabase. You plan your week, count your way towards goals and keep your appointments on a monthly calendar.

**Live site**: [journeyset.vercel.app](https://journeyset.vercel.app/)

## What it does

- A landing page with a 3D week: seven glass panes, one per day. As you scroll, they turn into a day's tasks, three goals and this month's calendar, and you can try an example of each. It gets simpler on weak devices, holds still for reduced motion, and has a flat version for browsers without 3D.
- Weekly planner: seven glass panes, one per day. Today is lit, and the other days get lighter as you finish their tasks. Add tasks to any day, with an optional time. Tasks marked "weekly" are copied into the new week when you open it, even if you were away for a few weeks. If you delete or rename a copy, it stays that way on all your devices.
- Goal tracker: set a target in any unit and press +1 as you go. Each goal is a set of beads that fills up. A goal can stop at its target or be allowed to go past it, and you can edit it later.
- Event calendar: a monthly view with colour-coded categories. You can move an event by changing its date. It warns you when two events share a time. Pick a day to see its events.
- Export menu: print the week you're looking at, your goals or the month you're looking at, or save them as a PDF. Only the report prints, not the app around it. On the planner the same menu also downloads the week as a text file.
- Accessible on phones and keyboards: readable contrast in every theme, 16px text fields (so iPhones don't zoom), touch-sized buttons, visible keyboard focus, a skip link, and short animations that switch off when your system asks for reduced motion.
- Five themes (Light, Dark, Sky, Gold, Forest). The browser remembers the one you pick. Until then the public pages are Gold and the planner follows your system's light or dark mode.
- A compact mode that shrinks the sidebar to icons.
- Offline copy: if Supabase can't be reached, the app shows your last-loaded data from the browser (the planner keeps each week separately), says that it's the saved copy, and offers to try again. Failed saves show an error you can dismiss, and trying again never saves the same thing twice. Changes made on another device show up when you come back to the tab.
- Signing out removes your offline copy and your saved sign-in, even without a connection, so the next person on a shared computer can't see your data. It signs you out of that browser only; Settings also has "Sign out on all devices".
- If a page can't be opened (after an update, for example), the app reloads itself once, then shows a message instead of a blank screen.
- Password reset by email ("Forgot password?" in the sign-in window leads to `/reset-password`).
- Settings: change your name, get a link to change your password, or download everything you've entered as one JSON file.
- Self-serve account deletion in Settings. You confirm by typing your email, and every task, goal and event goes with the account.
- Deleting a task, goal or event asks you to confirm first.
- A 404 page for unknown addresses, both on the public site and inside the app.
- Each page sets its own title and meta description, and shared links show a preview card with the logo (Open Graph and Twitter tags plus a 1200×630 image). Search engines get a `robots.txt`, a sitemap, canonical links and structured data.
- Pages and the print view load on demand, which keeps the first download small.
- A full-page loader while sign-in resolves, plus a spinner per list, so an empty list never flashes before your data arrives.
- A cookie banner asks before Google Analytics loads. It counts visits to the public pages and new sign-ups, never anything inside the planner. Visitors can change their mind with "Cookie settings" in the footer.
- Terms of Use and Privacy Policy at `/terms` and `/privacy`, linked from the landing page footer, the sign-up form and Settings.
- A full favicon set (SVG, ICO, Apple touch icon, web manifest icons) drawn from the in-app logo. `npm run icons` regenerates them and the preview image.

## Tech stack

| Layer | Technology |
|---|---|
| Framework | React 18 + TypeScript |
| Build | Vite 8 |
| Styling | Tailwind CSS 3 (Plus Jakarta Sans, Funnel Display for headlines; CSS-variable colours for 5 themes) |
| Backend | Supabase (PostgreSQL + Auth + Row Level Security) |
| Routing | react-router-dom v7 |
| Icons | lucide-react |
| Dates | date-fns |
| 3D (landing page) | Three.js, loaded after the page |

## Getting started

### 1. Prerequisites

- Node.js 20.19+ or 22.12+
- A [Supabase](https://supabase.com) project

### 2. Clone and install

```bash
git clone https://github.com/FullyMed/My_Projects.git
cd My_Projects/Website/JourneySet
npm install
```

### 3. Configure environment

Create `.env` at the project root:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key
```

### 4. Apply database migrations

Run the SQL files in order against your Supabase project (via the Supabase Dashboard → SQL editor, or the Supabase CLI):

```
supabase/migrations/
  20260404061233_create_profiles_table.sql
  20260405053918_create_planner_tasks_table.sql
  20260405053928_create_goals_table.sql
  20260405053937_create_events_table.sql
  20260930063000_add_updated_at_triggers.sql   # keeps updated_at current on every UPDATE
  20261006090000_add_delete_my_account.sql     # lets a user delete their own account (Settings → Delete account)
  20261218090000_add_carry_weekly_tasks.sql    # copies weekly tasks into a new week when it's opened
  20261223090000_rls_speed_and_limits.sql      # faster access rules, and limits on lengths and values
```

> **Free-tier note**: Supabase pauses free projects after about a week without activity. While paused, nobody can sign in. Restore it from the Supabase dashboard.
>
> To stop that happening, a GitHub Actions job (`.github/workflows/journeyset-keepalive.yml` at the root of the monorepo) runs one small read query against the project every day. It ran green from 2026-10-26 to 2026-12-04, but the project was still paused from about 2026-12-05 until it was restored on 2026-12-11, and every run since then has been green (checked 2026-12-17). Check the latest run if sign-in fails. It needs two repository secrets, `JOURNEYSET_SUPABASE_URL` and `JOURNEYSET_SUPABASE_ANON_KEY` (the same values as in `.env`). If a run fails, GitHub emails you; the run log says whether a secret is wrong or the project is already paused.

All tables have Row Level Security enabled, so users can only read and write their own data.

### 5. Run locally

```bash
npm run dev        # http://localhost:5173
npm run typecheck  # TypeScript check (tsc --noEmit)
npm run build      # typecheck + production build (fails on type errors)
npm run preview    # preview production build
npm run lint       # ESLint
npm test           # unit tests
npm run test:browser  # browser checks (see Tests)
npm run icons      # regenerate favicons + og-image.png from SVG
```

> **WSL users**: if Vite can't find its Linux files (`@rolldown/binding-linux-x64-gnu`), `node_modules` was installed on Windows. Run `npm ci` inside WSL.

## Tests

`npm test` runs the unit tests: weeks and time zones, goal progress, sorting, saving, the text export, and whether the two copies of the security policy and the form limits still match.

`npm run test:browser` builds the app and drives it in Google Chrome against a made-up server, so it never touches a real database. It checks what every screen does (also when saving fails), the bugs fixed so far, and the contrast, tap targets and layout of 137 screens. It takes about two minutes and needs `playwright-core`, which isn't a dependency:

```bash
npm install --no-save playwright-core
npm run test:browser                  # everything
npm run test:browser -- features      # one part: regressions, features or looks
npm run test:browser -- goals         # only checks with "goals" in their name
```

GitHub Actions (`.github/workflows/journeyset.yml` at the root of the monorepo) runs lint, the unit tests and the build on every push that touches this project.

## Project structure

```
src/
├── api/              # Supabase CRUD + localStorage cache fallback
│   ├── fetchRows.ts          # Reads every row in pages, and sends changes, with a time limit
│   ├── offlineCopy.ts        # The copy kept in the browser
│   ├── accountApi.ts         # Download my data, change name
│   ├── plannerApi.ts
│   ├── goalsApi.ts
│   └── eventsApi.ts
├── components/       # Shared UI components
│   ├── AppLayout.tsx         # Sidebar + header shell
│   ├── WeeklyPlanner.tsx     # Planner feature
│   ├── GoalTracker.tsx       # Goals feature
│   ├── GoalBeads.tsx         # A goal's progress, as beads
│   ├── EventCalendar.tsx     # Calendar feature
│   ├── FormSheet.tsx         # The add/edit dialog that EditTaskModal, EditGoalModal, EventModal and ChangeNameModal use
│   ├── AuthModal.tsx         # Login / register (shows "check your email" when confirmation is required)
│   ├── ErrorBanner.tsx       # Dismissible error shown when a save fails
│   ├── ErrorBoundary.tsx     # Message shown when a page can't be opened
│   ├── OfflineNotice.tsx     # "This is the saved copy" notice with Try again
│   ├── ConfirmDialog.tsx     # "Delete …?" confirmation for tasks, goals, events
│   ├── DeleteAccountDialog.tsx # Type-your-email confirmation for account deletion
│   ├── LandingPage.tsx       # Public home page
│   ├── landing/              # Its sections, and the canvas that follows the scroll
│   ├── PublicNav.tsx         # Top bar of the legal, 404 and reset-password pages
│   ├── NotFoundPage.tsx      # Custom 404 (standalone or embedded in AppLayout)
│   ├── LoadingScreen.tsx     # Full-page loading state (auth resolving)
│   ├── CookieBanner.tsx      # Asks before Google Analytics loads
│   ├── LegalLinks.tsx        # Footer links: Terms, Privacy, Cookie settings
│   ├── LegalPageLayout.tsx   # Shared nav/footer + prose chrome for Terms/Privacy
│   └── PrintView.tsx         # Print view (portalled to <body>)
├── three/            # The 3D week (plain Three.js, no React)
├── contexts/         # React contexts (Auth, Theme, CompactMode)
├── pages/            # Route-level wrappers (thin, delegate to components), incl. ResetPasswordPage
├── hooks/            # useItems (loads a list), useToday, useModalFocus (trap + Escape), useBackdropClose, useReload, usePageMeta (title, description, canonical)
├── constants/        # EVENT_CATEGORIES, THEMES (the 5 theme definitions), shared messages
├── data/             # Static quotes array
├── types/            # Shared TypeScript interfaces
└── utils/            # storage.ts (localStorage), analytics.ts (consent + Google Analytics), supabaseClient.ts, weekKey.ts, staleChunk.ts, exportWeekText.ts, latestSave.ts (quick changes), goalProgress.ts, sorting.ts
├── assets/fonts/     # The two fonts and their licences (loaded by fonts.css)
tests/                # Unit tests, and the browser checks in browser/
scripts/
└── generate-icons.mjs  # favicons + Open Graph image (sharp + png-to-ico)
supabase/
└── migrations/       # SQL schema files
```

## Themes

Five fixed themes, chosen in **Settings** or from the sidebar swatch row:

| Theme | Base | Page colour |
|---|---|---|
| Light | light | pale lavender |
| Dark | dark | midnight blue |
| Sky | light | sky blue |
| Gold | light | golden yellow |
| Forest | dark | deep green |

The whole page takes the theme's colour, with glass panes on top. Each theme is one block
of CSS variables (`--land-*`) in `src/index.css`, and `tailwind.config.js` gives them class
names. Text and buttons use `fg` and `on-fg`, which change with the surface they sit on.
`ThemeContext` writes `data-theme` on `<html>` and stores the theme name in `localStorage`;
a tiny script, `public/theme-init.js` (external because the Content Security Policy forbids
inline scripts), applies it before first paint to avoid a flash. The list of themes is in
`src/constants/themes.ts`.

## Responsive design

The layout changes at these widths:

| Breakpoint | Target |
|---|---|
| < 475px | Small Android phones, iPhone SE |
| 475px (`xs`) | iPhone 14 / Pixel 8 |
| 640px (`sm`) | Landscape phone, small tablet |
| 768px (`md`) | iPad mini / iPad Air |
| 1024px (`lg`) | iPad Pro / laptop |
| 1280px+ | Desktop |

On phones, pop-up windows slide up from the bottom of the screen as sheets. Main buttons are at least 44px tall and the small edit and delete icons are 36px. The week is a list on phones, rows on tablets and seven columns on wide screens. `viewport-fit=cover` and `env(safe-area-inset-*)` utilities handle notch / Dynamic Island / home indicator on iOS and modern Android devices.

## Database schema overview

```
profiles          user display name, linked to auth.users
planner_tasks     day_key (weekday name: Monday–Sunday), week_key (YYYY-Www), recurring, copied_to_week
goals             target_value, current_value, unit, allow_exceed_target
events            date_iso (YYYY-MM-DD), time (HH:MM), category, title
```

Every table enforces `auth.uid() = user_id` through RLS policies, and a shared trigger keeps `updated_at` current.

## Deployment

Hosted on Vercel; every push to `main` auto-deploys to production. `vercel.json` rewrites every route except `/assets/` to `index.html`, so deep links and page refreshes (`/app/planner`, `/terms`, ...) load the app instead of Vercel's 404. It also sets the security headers (CSP, HSTS, etc.). The CSP is mirrored in a `<meta>` tag in `index.html`, so change both together.

## Roadmap / possible next steps

Nothing here is broken. These are known gaps, written down so they don't get lost. The first two are the next steps, most important first:

- Try one password reset on the live site (it's proven on localhost only).
- Check the app on a real phone (all phone testing so far was in an emulated screen).

- Email provider: emails have gone out through custom SMTP (Gmail) since 2026-10-06. That's fine at this scale. Switch to a dedicated provider (e.g. Resend) if sign-ups grow past Gmail's daily sending limit.
- Supabase hardening: leaked-password protection is off (it needs a paid plan).
- Legal review: the Terms of Use and Privacy Policy (`/terms`, `/privacy`) were drafted, not written by a lawyer. Have someone check them before the app has paying users, and add GDPR or CCPA wording if those laws start to apply.
- Tooling upgrades: Vite 8 is in since 2026-12-18 and `npm audit` finds nothing. React 19 and Tailwind 4 are out, but nothing here needs them yet.

## License

MIT

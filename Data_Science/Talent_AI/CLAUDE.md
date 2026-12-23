# CLAUDE.md

Guidance for Claude Code (and future you) working in this repository. The
README explains what the product is and why; this file is about not breaking
things while you change the code. Keep both up to date: this file whenever a
convention or gotcha changes, the README whenever a feature or phase changes.
Live-service notes (backend URL, Supabase project, pause/restore steps) live
in `docs/OPERATIONS.md` since 2026-12-11, not in the README.

## Next steps (as of 2026-12-24)

**The website was redesigned on 2026-12-23 at the owner's request and isn't
committed yet.** Only `apps/web` and the docs changed: no API, database or env
change, no new package. The look is in `DESIGN.md`, the audience and the claims
we can make in `PRODUCT.md`, the practical rules under "Design rules" below.
`tsc`, lint and `next build` pass, and so did 42 browser checks against a mock
API and a look at 12 pages in 5 widths (320 to 1920px), light and dark (WCAG AA
contrast, sideways scroll, one `<h1>`). It hasn't been tried on a real phone.

**A 2026-12-23 fix and improvement pass is committed, pushed and live on
Vercel** (240 tests, `tsc`, lint, `next build`, a browser check against a mock
API and a run of all 16 migrations on a throwaway Postgres pass; the first
GitHub Actions run passed too). What it changed is under "2026-12-23 fix pass"
below. The owner added the reset page to Supabase's Redirect URLs the same day,
and decided that the billing upgrade, the API redeploy and the legal review
wait until the project is ready to publish. Two things are left:

- **Migration `0016` isn't applied to the live database yet.** It adds two
  indexes and the 10 MB, PDF-only limits on the `resumes` bucket. The code
  works without it.
- **Six resume PDFs from deleted test tenants are still in Storage**
  (uploaded 2026-08-07 to 08-28). Deleting a tenant's rows doesn't delete its
  files. Remove them only with the owner's OK.

**A 2026-12-17 fix pass is committed and pushed (`a535356`)** (175
tests, `tsc`, `next build` and a browser check against a mock API pass; no
migration, no new env var). It upgrades Next.js from 16.3.0 to 16.5.2, because
16.0.0 to 16.4.4 have critical advisories, including remote code execution.
**The live Vercel site runs 16.5.2 (checked 2026-12-17). The API part waits
for the Cloud Run redeploy, like everything else in item 0.** What else it fixed is under "2026-12-17
fix pass" below. Everything before it is committed and pushed, including the
2026-12-15 fixes (keyword ranking past 1000 candidates, migration `0015`), the
service notice, and the 2026-10-24 fix pass
(routes off the event loop, AI usage counted past 1000 rows,
`.env.local.example` tracked, the candidate page no longer blanking on a
failed button; committed in `b64c378`). The frontend is live on Vercel.
Open items, most urgent first. Check the live state before assuming any of
these is still open, and delete an item here once it's done.

0. **The live API is down (found 2026-12-11).** Every request to
   `https://talent-ai-api-427358561754.us-central1.run.app` (`/jobs`,
   `/health`, `/openapi.json`) returns Google's own HTML "503 Service
   Unavailable ... not available yet" within 0.25s, over several minutes, so
   it isn't a cold start. The live site's bundle calls this URL, so the
   dashboard can't load data and the Stripe webhook can't land. **Cause
   (confirmed the same day with `gcloud`): the project's only billing account,
   "My Billing Account" (`01DAD9-B51C17-1FF3E6`), is closed**, and the Cloud
   Run logs say "The request failed because billing is disabled for this
   project." The first failure logged is a Stripe webhook on 2026-12-07. The
   service itself is fine (Ready, revision `talent-ai-api-00018-c72` from
   2026-10-12, 100% traffic). It was a **Free Trial account that ended**, so
   it can't be reopened directly: the only fix is **Upgrade** to a paid
   billing account (a card on file, charged for use above Google's free
   tier). On 2026-12-11 the owner decided to **wait until an investor can
   pay**, so the live API stays down until then. Google keeps an ended
   trial's resources for a 30-day grace period and then deletes them for
   good. The account closed by 2026-12-07 at the latest, so deletion could
   come around **2027-01-06** (earlier if it closed before the 7th).
   Upgrading inside the grace period brings everything back as it was.
   After that, rebuild: run the deploy command under "Deployment", then set
   the env vars from the local `apps/api/.env` (checked 2026-12-11: every
   Cloud Run value matches it) except the two production overrides,
   `CORS_ORIGINS=http://localhost:3000,https://my-projects-zeta-three.vercel.app`
   and `FRONTEND_URL=https://my-projects-zeta-three.vercel.app`. If the
   whole project is gone and the service gets a new URL, also update
   Vercel's `NEXT_PUBLIC_API_URL` (then Redeploy) and the Stripe webhook
   endpoint. The same billing account also covers the owner's `fullymed`
   and `sodium-petal-498614-c4` (My Maps Project) projects. While it's down,
   every page shows a notice above the content
   (`apps/web/components/ServiceNotice.tsx`, rendered in `app/layout.tsx`,
   added 2026-12-11). Once `/jobs`
   answers again, set `SERVICE_NOTICE` to `null` in that file and push. The
   notice adds its own height above pages that use `min-h-screen`, so those
   scroll a little while it's up; that's accepted for a temporary notice.
   Vercel (200)
   and Supabase (`ACTIVE_HEALTHY`) are fine. Supabase's migration history
   lists 12 of the 15 files; 0009, 0010 and 0014 were applied by hand, and
   their objects (`match_candidates*` with `hnsw.iterative_scan`,
   `candidate_insights`) are there. Once billing is back, do the redeploy in
   item 1. `gcloud billing projects describe` kept failing with a 429 on the
   shared gcloud client quota; `gcloud billing accounts list` worked.
1. **Redeploy Cloud Run (owner).** The new pages need it too: "Delete job"
   answers 405 until the API has the 2026-12-23 code. The 2026-10-16 writing pass
   changed the API's error messages and the weekly email, but on 2026-10-24
   the live API still returned the old "Missing bearer token". The frontend
   shows server messages word for word, so users see the old developer-style
   ones until this is done. The same redeploy ships the 2026-10-24 backend
   fixes, the 2026-12-15 keyword ranking fix and the 2026-12-17 API fixes. Command under "Deployment"; in his cmd terminal, with no
   leading `&`. Check it worked: call `/jobs` with a `Basic x` auth header
   and expect "You need to log in first.".
2. **Finish rotating the OpenAI API key (owner).** The new key is in the local
   `apps/api/.env`, and a real AI review with it worked on 2026-12-23. Still to
   do: delete the old key in OpenAI (it was pasted into an earlier chat), and
   at the redeploy give Cloud Run the new one with
   `--update-env-vars OPENAI_API_KEY=...` (that key only).
3. **Switch on the weekly email (owner, with help).** It has to wait for the
   API and Cloud Scheduler, which both need Google Cloud billing. The `SMTP_*`
   values and `REPORT_TRIGGER_SECRET` are already in the local `apps/api/.env`,
   and signing in to Gmail with them worked on 2026-12-23. Set `SMTP_HOST`,
   `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM` and
   `REPORT_TRIGGER_SECRET` on Cloud Run with a small YAML holding only those
   keys (see "Environment"), then create a weekly Cloud Scheduler job that
   POSTs to `/internal/run-weekly-reports` with the `X-Report-Token` header.
   Then remove the "Weekly emails aren't being sent yet" note in
   `dashboard/jobs/[id]/page.tsx` and update the README roadmap.
4. **Keep the database awake.** The Supabase free tier pauses after about a
   week without use, which breaks login on the live site. Either upgrade, or
   add a weekly keep-alive ping (it could share the Cloud Scheduler setup).
5. **Before paying customers.** Fill in the `[PLACEHOLDER]` legal entity and
   jurisdiction in `terms/page.tsx` and `privacy/page.tsx` and get a lawyer's
   review; then move Stripe from test mode to real pricing and live keys.
6. **Offered, not started.** Error alerting; in-app delete for the account
   (the Privacy Policy says "email us" today, so update it in the same change;
   it has to remove the tenant's Storage files and cancel the Stripe
   subscription too); a check on a real phone.

### 2026-12-23 fix pass

Fixed, each with a test:

- **Ranking read only the first half page of a resume.** The embedding model
  stops at 256 tokens without saying so. See "Embeddings read the whole text".
- **The anonymizer took tools for people** (Kotlin, Docker, Redis, Jira ...),
  so neither the ranking nor the AI review saw those skills. See
  "Anonymization is best effort".
- **A candidate whose PDF was already gone couldn't be deleted**, and View
  resume gave a 500: Storage answers a missing file with HTTP 400 and puts the
  404 in the body (`candidate_service._file_is_missing`).
- **Skills with no space between them** ("Java|Python", "C#/.NET") weren't
  found.
- **Billing**: an old subscription ending took Pro away from a customer with a
  newer active one.
- **Two re-ranks at once** saved every candidate twice; only the newest
  ranking is read now (`ranking_service._saved_matches`).
- **The first requests after a cold start** each loaded their own copy of the
  models. Loading is behind a lock, and at most two resumes are processed at a
  time (two of the largest allowed peak at about 1.4 GB of the 2 GB).
- PDFs with a few bytes before `%PDF-` are accepted, a failed weekly email is
  logged, and the AI prompt treats resume text as claims, not instructions.
- **Pages**: a list that failed to load said "No candidates yet"; signing up
  with a taken email said "Check your email"; Compare could go blank after a
  Re-rank; Back from Stripe left the button loading; the billing page now
  updates by itself after a checkout; logging out in one tab logs out the rest.

Added: delete a job, forgot and reset password pages, per-user rate limits,
exact package pins, GitHub Actions, a Content-Security-Policy, page titles,
`robots.txt`, a sitemap, canonical links, structured data and a link preview
image.

**Candidates and jobs saved before this keep their old vector, text and
skills.** Their scores aren't comparable with new ones for long resumes, so
upload a resume again (or create the job again) to refresh it. The live
database had 2 candidates and 5 jobs on 2026-12-23.

### 2026-12-17 fix pass

- **Uploads**: a damaged or password-protected PDF gives a clear message (it
  was a 500), a name like `cv.final版` no longer breaks Storage, NUL
  characters no longer break the insert, a PDF with over 100,000 characters of
  text is refused, OCR stops after 10 pages, and a failed insert takes the
  file back out of Storage. One bad file no longer fails a whole bulk upload.
- **Privacy**: phone numbers outside the US format (0912-345-678, +62 …,
  (04) 2339-1234) are now removed before OpenAI sees the text. "Production
  line supervisor" and "Skype for Business" are no longer taken for handles.
- **Extraction**: skills that wrap over two lines are found, a line like
  "Experienced sales manager" isn't a heading, and sections stop at the next
  heading. Candidates stored before this keep their old text and skills until
  they're uploaded again.
- **Ranking**: required skills typed by hand that aren't in the skill list
  ("kotlin") counted as missing for everyone; see "Typed skills" below.
- **Jobs**: title, description and skills are checked and tidied
  (`routers/jobs.py::_clean_job`).
- **Billing**: a tenant with an open subscription is sent to the billing portal
  instead of a second checkout, and an old or late webhook can't set the wrong
  plan (both under "Stripe" below).
- **Errors**: any unexpected error is now a readable JSON 500 inside CORS, a
  Supabase Auth outage is a 503 instead of "Your session has expired", and
  OpenAI calls time out after 60 seconds.
- **Pages**: a failed first ranking no longer leads to a duplicate job, a
  failed `/usage` no longer shows a Pro customer "Trial" and "Upgrade", an AI
  review can't appear under another job, big bulk uploads go up in batches,
  "Next" no longer opens an empty page, and View resume works in Safari.

Found and left alone: a failed renewal puts a tenant back on Trial at once,
with no grace period.

## Commands

```bash
# Backend (apps/api)
cd apps/api
python -m venv .venv && .venv\Scripts\activate      # Windows
pip install -r requirements-dev.txt
uvicorn app.main:app --reload --port 8010
pytest tests/                                         # full suite, 240 tests, no network

# Frontend (apps/web)
cd apps/web
npm install
npm run dev                                            # http://localhost:3000
npm run build                                           # tsc + production build
npm run lint                                            # clean since 2026-12-23; keep it that way
```

The tests need the embedding model on this computer (it downloads once). They
never read the real `.env`: `tests/conftest.py` sets fake values first.

`.github/workflows/talent-ai.yml` (repo root) runs the same checks on every
push that touches this project: pytest on the pinned packages, then
`next build`, `tsc` and lint. It has no secrets and deploys nothing.

**Every Python package is pinned in `apps/api/constraints.txt`**, which
`requirements.txt` pulls in. Before 2026-12-23 nothing was pinned, so the next
Docker build would have installed major versions nobody had tried. To update,
change `.venv`, run the tests, and write the new list as the file's header
says. The pins need Python 3.12 or newer; the Dockerfile and CI use 3.13, the
same as `.venv`. One known advisory is left: Pillow 13.0.0's `ImageMath`
(GHSA-rr9w-vmjp-9cg9), which has no fix yet and which this app never uses.

The owner commits and pushes himself. Leave changes in the working tree and
list the changed files.

## Environment

There are two `.env` files: `apps/api/.env` (`.env.example` lists every key:
Supabase, OpenAI, Stripe, service_role, SMTP and the report secret) and
`apps/web/.env.local` (`.env.local.example`: the Supabase publishable config
and `NEXT_PUBLIC_API_URL`). Both example files are tracked in Git and hold
placeholders only. `apps/web/.gitignore` ignores `.env*` with an exception
for `.env.local.example`; until 2026-10-24 that exception was missing, so a
fresh clone had no template to copy.

**`CORS_ORIGINS` and `FRONTEND_URL` are production overrides that only ever
get set directly on Cloud Run. Never copy them from the local `.env`.** The
local `.env` points both at `http://localhost:3000`; Cloud Run's copies
include the live Vercel URL (`https://my-projects-zeta-three.vercel.app`).
This broke production once (2026-09-25): a deploy that replaced every env var
with the local `.env` set both back to localhost only, which broke the live
site's CORS and Stripe's checkout redirect until someone noticed. **Never
deploy this service with a full env replacement (`--env-vars-file` built from
the local `.env`, or `--set-env-vars` with the complete set). Use
`gcloud run services update --update-env-vars` (or `deploy
--update-env-vars`) with only the keys that changed.** If a value contains
spaces (a Gmail app password, say), skip the shell-quoting fight: write a
small YAML with only the new or changed keys and deploy with
`--env-vars-file=that-file.yaml`. Never build that file from the whole
`.env`.

## Deployment

Only the Vercel frontend deploys on push, and even Vercel needs a manual
**Redeploy** click when only an env var changed (see the Vercel gotcha at the
end). The backend needs this command after every `apps/api` change:

```bash
cd apps/api
gcloud run deploy talent-ai-api --source . --region us-central1 \
  --project talent-ai-saas-app --memory 2Gi --cpu 2 --timeout 300 \
  --allow-unauthenticated
```

New laptop (2026-12-07): the project moved to `D:\My Projects`. `apps/api/.venv` was rebuilt on Python 3.13.17 (`py -3.13`) with the old venv's exact package versions (torch 2.13.0+cpu); 86 tests pass, and `next build` passes in `apps/web` with the copied `node_modules`. On 2026-12-11 the Google Cloud SDK (595.0.0) was installed with winget at `C:\Users\User\AppData\Local\Google\Cloud SDK\google-cloud-sdk\bin` and the owner ran `gcloud auth login` (no default project is set, so pass `--project talent-ai-saas-app`). The path in the next paragraph is the old laptop's; use this one. Through Git Bash, `gcloud.cmd` mangles arguments with spaces or parentheses (a `logging read` filter, say); run those from PowerShell. Re-checked 2026-12-11: both `.env` files are here with every key their examples list, the spaCy model `en_core_web_sm` is installed, 86 tests pass, and `tsc` and `next build` pass.

`gcloud` isn't on PATH by default. Prepend
`C:\Users\felix\AppData\Local\Google\Cloud SDK\google-cloud-sdk\bin` each
session, or call `gcloud.cmd` by its full path if PowerShell's execution
policy blocks `gcloud.ps1`. The owner's VS Code terminal is cmd, not
PowerShell, so a command for him to paste must not start with PowerShell's
`&`.

Adding or removing database objects needs a new numbered file in
`supabase/migrations/`, applied with the Supabase `apply_migration` MCP tool
to project `ljtjlvyezkyakayetlod` (`TalentAI`). Migrations only add; never
rewrite an old one. Claude Code's auto-mode check can refuse
`apply_migration` as a production deploy (it did for `0014`). If that
happens, the owner applies it, either by pasting the file into the Supabase
SQL editor or by approving the tool call.

**Before you blame the code for a database failure, check whether the
Supabase project paused itself** (free tier, after about a week without use):
run `list_projects` and look for `status: "INACTIVE"`. Only the owner can
click Restore in the dashboard. Claude Code's safety check blocks the
`restore_project` MCP tool, reading it as an "irreversible deletion" when
restoring only un-pauses the project.

## Stack

| Concern | Approach |
|---|---|
| Backend | FastAPI (`apps/api`), in a container on Cloud Run |
| DB, auth, storage | Supabase: Postgres with `pgvector`, Auth, Storage |
| Frontend | Next.js App Router (`apps/web`) on Vercel |
| AI | OpenAI (`gpt-4o-mini` by default), for candidate reviews only |
| Billing | Stripe Checkout, the billing portal and a webhook |
| Email | stdlib `smtplib` (no email SDK) |

## Architecture

### Postgres RLS isolates tenants, not app code

Every request carries the caller's own Supabase JWT through to PostgREST and
Storage (`apps/api/app/deps.py::get_scoped_client`). A bug in a service
function can't leak another tenant's rows, because the database refuses them
whatever the query asks for. **When you add a table, add its RLS policy in
the same migration.** Nothing is tenant-scoped by default; each table opts
in.

**Any signed-in user can also call PostgREST directly** with the publishable
key and their own JWT, skipping FastAPI entirely. So an RLS policy is the
whole rule, and the API's checks don't back it up. Two policies got this
wrong until `0013` (2026-09-28). Users could update their own `profiles` row
with no `WITH CHECK`, so a user could change their `tenant_id` and land
inside another tenant, since every isolation policy looks up the caller's
tenant through that column. And `usage_events` was `for all`, so a tenant
could delete its own ledger rows to reset its OpenAI budget. Now `profiles`
is read-only for users (only the signup trigger writes it) and `usage_events`
allows only SELECT and INSERT. INSERT alone still left a way around the
budget: a row with negative token counts lowered the total. `0015`
(2026-12-15, applied to the live database the same day) adds a check
constraint that refuses them. Before you write a
`for all` or `for update`
policy, work out what a user could do by writing that row by hand. Known,
accepted gap: the trial candidate and job caps are checked in app code only,
so a direct insert can go past them. That costs nothing, unlike the token
budget.

### Single-row reads: `fetch_one`, never `.single()`

supabase-py's `.single()` **raises** when no row matches (PostgREST answers
406) instead of returning empty data. The `if not result.data: 404` that
usually follows it never runs, and a missing ID (or another tenant's, which
RLS makes look the same) becomes an unhandled 500. Use
`services/db_utils.fetch_one(query)`, which wraps `.maybe_single()` and
returns the row dict or `None`. In tests, mock
`...maybe_single.return_value.execute` and return `None` (not `_resp(None)`)
for "no row", because that's what the real client does. `main.py` also turns
any `postgrest.APIError` into a JSON response (Postgres `22P02`, a path ID
that isn't a UUID, becomes a 404; anything else a 500), so it's answered
inside `CORSMiddleware`. Starlette answers an unhandled exception outside it,
and then the browser only sees "Failed to fetch". So since 2026-12-17
`unexpected_error_handler` in `main.py`, an HTTP middleware, catches everything
else and answers with `SERVER_ERROR`. It has to stay above the
`add_middleware(CORSMiddleware, ...)` call, which wraps around it.

### Routes are plain `def`, not `async def`

Everything a route calls blocks: supabase-py, PyMuPDF, spaCy, the embedding
model, OpenAI and Stripe. FastAPI runs a plain `def` route or dependency in
its thread pool, but runs an `async def` on the event loop itself, where
blocking code stalls every other request on the Cloud Run instance until it
finishes. Until 2026-10-24 every route (and `get_current_user`) was
`async def`, so one resume upload or AI review froze the API for everyone.
Keep new routes and dependencies plain `def`. Read an upload with
`file.file.read()`, not `await file.read()`. The one exception is
`/billing/webhook`, which has to `await request.body()` for Stripe's
signature check and hands the blocking part to `run_in_threadpool`.
`tests/test_threadpool.py` fails if an `async def` route appears anywhere
else, and checks that upload and webhook work runs off the event loop.

### Counting, summing or reading every row: one select stops at 1000

PostgREST cuts every response off at the project's max-rows setting (1000 on
Supabase), with no error. So `len(query.execute().data)` or a Python `sum()`
over one select is wrong once a table passes 1000 rows. Count with
`select("id", count="exact", head=True)` and read `.count`, which Postgres
computes without sending rows. To sum a column or read a whole table, use
`db_utils.iter_pages(lambda: ...)`, which pages with `.range()` until it has
every row; give it a query with `count="exact"` and an `.order()`
(PostgREST's aggregate functions are switched off on Supabase by default).
`usage_service._tokens_used_this_month` and
`ranking_service.rank_candidates_tfidf` both use it. Keyword ranking read
candidates with one plain select until 2026-12-15, so a tenant with more than
1000 got a ranking that left the rest out. Before 2026-10-24 the AI usage
total stopped at row 1000, so a Pro tenant making more than 1000 AI reviews a
month was under-counted. In tests, mock that chain as
`...gte.return_value.order.return_value.range` (no `gte` for candidates) and
give the response a real `count`.

### Error messages reach the user as written

The frontend shows an error response's `detail` to the user word for word:
`apiFetch` (`apps/web/lib/api.ts`) throws an `ApiError` carrying the status
and `detail`, and every page's `catch` calls `errorMessage(err)`. So every
`HTTPException` detail, and every `ValueError` / `PermissionError` /
`RuntimeError` message a router passes on as a detail, is a sentence for a
recruiter, written to the rules under "Writing style". Messages raised from
more than one place live in `apps/api/app/messages.py`. If a response has no
string `detail` (a 422 validation list, an HTML error page) or the server
can't be reached, the page shows a generic sentence instead of raw JSON. Code
that needs a specific status checks `err.status`, never the message text.
A page keeps two kinds of error apart: one that stops it loading (shown in
place of the page) and one from a button (shown inline, with the page still
there). The candidate page shared one state for both until 2026-10-24, so a
failed View resume or Delete blanked the whole page.
Supabase Auth errors on the login and signup pages go through
`friendlyAuthError()` (`apps/web/lib/authErrors.ts`); add a case there
instead of showing `error.message`.

### The `service_role` key stays rare

`apps/api/app/services/admin_client.py::get_admin_client()` is the **only**
way to get one, and it has exactly two callers, both started by a server
with no user session to scope a normal client with:
`billing_service.handle_stripe_event` (trusted because of Stripe's HMAC
signature) and `report_service.run_weekly_reports` (trusted because of the
`X-Report-Token` shared-secret header on `/internal/run-weekly-reports`). If
you're reaching for `get_admin_client()` anywhere else, you almost certainly
want `get_scoped_client(user.token)`. That's the real security boundary in
this codebase, and every extra service_role caller puts us back to "app code
has to get it right", which is what RLS exists to avoid.

### Plan limits (`apps/api/app/services/usage_service.py`)

Everything that depends on the plan reads `tenants.plan` (`'trial'` or
`'pro'`, a Phase A hook from `supabase/migrations/0002`) through one shared
`get_tenant_plan()`. There are three separate limits, each a plan-to-value
dict in this file: `PLAN_TOKEN_LIMITS` (OpenAI tokens a month, counted from
the append-only `usage_events` table, kept apart from `candidate_insights`
because that table upserts and so can't say how much was spent),
`PLAN_CANDIDATE_LIMITS` and `PLAN_JOB_LIMITS` (row counts, `None` meaning
unlimited). Stripe's webhook only ever changes `tenants.plan`, so a real paid
tier later means editing these three dicts, not the billing code. All three
raise `PermissionError`, which every router turns into a **402**. The
messages tell the user what to do next, which depends on the plan (only the
Trial message suggests upgrading).

### Rate limits (`apps/api/app/rate_limit.py`)

Per user, a minute: 300 resumes (`UPLOADS`) and 40 other expensive requests
(`HEAVY`: new jobs, rankings, AI reviews). Past that the answer is a 429 with
`TOO_MANY`. A new route that runs a model or calls OpenAI should start with
`HEAVY.check(user.user_id)`. The counts are in memory, so each Cloud Run
instance counts for itself; the token budget in the database is what protects
the OpenAI bill.

### Stripe: never a second subscription, never an old status

A failed renewal sets `tenants.plan` back to `trial`, so the billing page shows
"Upgrade to Pro" while the old subscription still exists and can still charge.
`create_checkout_session` therefore asks Stripe first, and returns a billing
portal URL if the customer has a subscription in `OPEN_SUBSCRIPTION_STATUSES`.

A webhook event only says what was true when Stripe created it. Deliveries can
come out of order and get retried for days, so the handler asks Stripe for all
of the customer's subscriptions as they are now (`_plan_now`) instead of
trusting the event: Pro if any of them is active. Never call that list without
a customer ID, because then Stripe returns everybody's subscriptions. If that
call fails, the webhook answers 500 and Stripe tries again.

### Typed skills (`apps/api/app/services/skill_match.py`)

`candidates.skills` only holds names from `skills_taxonomy.py`. A recruiter can
type any skill into the job form, so a skill outside that list is searched for
in `raw_text` when a ranking is read, and added to the `skills` the API
returns. (`raw_text`, because the anonymizer can remove a tool named like a
person, such as Jenkins. The text itself never leaves the server.) Every place
that compares candidate skills with a job's `required_skills` has to go through
`add_typed_skills`, or such a skill looks missing for everyone.

### Embeddings read the whole text

`all-MiniLM-L6-v2` reads 256 tokens and ignores the rest without an error, so
until 2026-12-23 a resume was ranked on its first half page. `embed_text` now
cuts the text into 254-token chunks and averages their vectors, weighted by
length. Text that fits in one chunk gets the same vector as before. Measured on
made-up resumes (12 roles, 48 resumes per layout), the share of the top 4 that
fit the job:

| Where the relevant experience is | First 256 tokens | Whole text |
|---|---|---|
| At the top | 0.94 | 0.90 |
| Below a long intro | 0.08 | 0.90 |
| Spread out | 0.92 | 0.96 |
| After an older, different job | 0.02 | 0.71 |

That's synthetic data, not a benchmark on real hiring.

### Ranking pipeline

`apps/api/talent_ai_core/` is the pipeline (parse, anonymize, extract,
embed, rank) copied from the original single-user capstone; it doesn't care
where data is stored. The parser, extractor and anonymizer were changed on
2026-12-17, and each file's docstring says how. Semantic ranking runs as a
single indexed Postgres query (the `match_candidates` RPC,
`supabase/migrations/0009`, using `<=>` and the `candidates_embedding_idx`
HNSW index) instead of loading candidates into the API process. The weekly
email needs a twin that takes the tenant explicitly,
`match_candidates_for_tenant` (`0012`), because it runs under
`get_admin_client()`, which bypasses RLS, so RLS can't limit its search the
way it does on the normal request path.

The HNSW index covers every tenant, and the tenant filter (RLS, or the
explicit `tenant_id` condition) applies to whatever the index scan returns.
Without pgvector's iterative scan, that's at most `hnsw.ef_search` (40) rows
across all tenants, so once there are many tenants a tenant could get fewer
than `top_k` results, or none. `0014` sets `hnsw.iterative_scan =
strict_order` on both functions, and any new vector-search function over a
shared index needs the same `SET` clause. That `SET` clause fails with
`42501: permission denied to set parameter` unless pgvector's library is
already loaded in the session (the `postgres` role isn't a superuser), so
start such a migration with a throwaway `select '[1]'::extensions.vector;`,
as `0014` does.

### Anonymization is best effort

`talent_ai_core/extraction/anonymize.py` removes emails and phone numbers
reliably with regexes, and names with a resume-header heuristic plus spaCy
NER. spaCy often takes a tool for a person, so a match made only of known
skills, tools and job-title words is kept (`_NOT_A_NAME`). Words that are also
names (Jenkins, Cassandra, Bi, Deep) stay off that list on purpose: losing a
skill is better than leaking a name. It is **not** a guaranteed PII scrubber, especially for non-Western
names or unusual layouts. Its own docstring says so, and a live test once
caught a real name reaching OpenAI before the header heuristic existed. Only
`anonymized_text`, never `raw_text`, goes to OpenAI. Don't change any comment
or page to claim names are *never* sent; that was once claimed and was
wrong. The candidate page and the Privacy Policy both say the removal can
miss things.

### Resume upload guardrails

A 10 MB size cap and a check for `%PDF-` in the first 1024 bytes
(`routers/candidates.py`).
`Content-Type` comes from the client and is easy to fake, so it's checked but
not trusted on its own. The single (`/candidates/upload`) and bulk
(`/candidates/upload/bulk`) routes both go through `process_and_store_resume`,
which starts with `ensure_can_add_candidate` so a blocked upload fails before
the expensive parse and embed work. Storage keys always end in `.pdf`, never in
the uploaded name's own ending.

Cloud Run refuses a request over 32 MB or past 300 seconds, so the candidates
page sends a big pick in batches of at most 10 files and 25 MB
(`toBatches`), and checks the 10 MB limit before sending. Keep those limits
under Cloud Run's if you change either.

Responses never include `raw_text` or `embedding`.

### Security headers and search engines (`apps/web/next.config.ts`)

The Content-Security-Policy lets pages talk only to this site, the API and
Supabase (both read from the `NEXT_PUBLIC_*` variables at build time). **A new
outside service, script or font has to be added there, or the browser blocks
it.** `/dashboard` and the password pages carry `X-Robots-Tag: noindex`;
`robots.ts` leaves them open on purpose, because a crawler has to load a page to
see that header. The site's address is in `lib/site.ts`, for canonical links,
the sitemap and link previews. Page titles use the root layout's
`%s | Talent AI` template, so set only the page's own part. Client pages can't
export metadata, so a small `layout.tsx` next to them does.

### Password reset (`app/(auth)/forgot-password`, `reset-password`)

Supabase emails a link to `/reset-password?code=...`, and the browser client
trades the code for a session by itself. It only works in the browser that asked
for it. Saving the new password logs out every other session.

### Favicon and app icons (`apps/web/app/`)

All generated in code with `next/og`'s `ImageResponse`, sharing one drawing
(`app/_lib/icon-badge.tsx::IconBadge`: an ink square with a white T whose
crossbar is a yellow highlighter stroke) so the mark can't drift between sizes.
`Logo` in `components/ui.tsx` has the same paths; change both together:

| File | Purpose | Size |
|---|---|---|
| `icon.tsx` | Browser tab favicon (Next's special `icon` convention) | 32×32 |
| `apple-icon.tsx` | iOS "Add to Home Screen" (special `apple-icon` convention) | 180×180 |
| `icon-192/route.tsx`, `icon-512/route.tsx` | Plain route handlers, **not** the special convention (it allows one size per file); they give `manifest.ts` fixed-size PNGs to point at | 192×192, 512×512 |
| `manifest.ts` | PWA manifest. Its `theme_color` and `background_color` must match `globals.css`'s `--surface` and `--background` if either changes | |

There's no static `favicon.ico`, on purpose. `icon.tsx` already covers the
tab favicon through Next's generated `<link rel="icon">`, and the special
`favicon.ico` convention can't be generated in code anyway (Next's docs: "You
cannot generate a `favicon` icon"). If the mark changes, edit `IconBadge`
once and every size picks it up.

### Custom 404 (`apps/web/app/not-found.tsx`)

One root-level `not-found.tsx`. Since v13.3.0, Next.js also uses the root one
for any unmatched URL, not only an explicit `notFound()` call, so one file is
enough (this app has a single root layout and doesn't need the experimental
`global-not-found.js`). It renders inside `app/layout.tsx`, so it gets
`globals.css`'s light and dark theming for free. It uses `AuthShell`, like the
login pages, and a plain `<a>` with `buttonClass()`. This app
doesn't use `next/link` anywhere, and matching that here is deliberate, not a
missed lint fix. "Back to home" always points at `/`, not the dashboard: a
signed-out visitor can hit a 404, and `/` is right either way.

### Loading states

There are two layers; don't mix them up.

- **Route-level `loading.tsx`** (`app/loading.tsx`, `app/dashboard/loading.tsx`):
  Next.js's Suspense-boundary convention, shown while the server renders a
  route segment (this matters most for `candidates/[id]` and `jobs/[id]`,
  which render per request) and before the page's client JS mounts. Both use
  exactly the same markup as `dashboard/layout.tsx`'s `!ready` auth-check
  spinner (`<main class="flex min-h-screen items-center
  justify-center"><Spinner .../></main>`), so nothing jumps between "route
  loading" and "layout mounted, checking auth". Keep them in step if that
  markup changes.
- **Per-page data loading**: every page that fetches its own data in the
  browser (`useEffect` plus `apiFetch`) tracks its own `loading` boolean and
  shows a centered `<Spinner className="h-6 w-6 text-muted" />` (list pages:
  `h-6 w-6` in a `py-8` or `py-12` block; full pages: centered in a
  `min-h-screen` or `py-16` block). **Always use `Spinner` from
  `components/ui.tsx`. Don't reach for `animate-pulse` or a custom dot.** Two
  list pages did until 2026-09-25, and it looked like a second loading style
  next to every other page's Spinner.

### Terms of Use and Privacy Policy (`apps/web/app/terms/`, `apps/web/app/privacy/`)

Public pages that share their layout and prose styling through
`components/LegalPageLayout.tsx`, the same idea as the icon and 404 sections
above: one file owns the look, and the page files are only content. The
content matches the product: the multi-tenant model, the
anonymize-then-send-to-OpenAI flow, Stripe billing, the list of
sub-processors and, importantly, that an uploaded candidate isn't a user of
the Service and the uploading company is the data controller for that
candidate's data. **Claude drafted them; a lawyer hasn't reviewed them.**
Both files have a `[PLACEHOLDER]` comment at the top for the legal entity name
and governing jurisdiction. Fill those in, and get a real legal review before
relying on them with paying customers whose candidate data might fall under
GDPR or CCPA.

They're plain English, but what they promise is binding, so change the code
and the pages together and bump `lastUpdated` when the wording changes. Keep
them true to the app. On 2026-10-16 they said you could delete "your data at
any time" from "the Candidates page", which wasn't true. Candidates and (since
2026-12-23) jobs are deleted from their own pages; deleting an account still
needs an email. Button names
quoted in them (Manage billing, Delete) must match the real labels. If you
add a sub-processor (a different email provider, a second AI vendor), update
Privacy section 5 in the same change.

They're linked from the landing-page footer and, more importantly, from a
consent line on the signup form ("By signing up, you agree to our Terms of
Use and Privacy Policy"). That consent line is the link that matters for
enforceability, so don't remove it in a redesign without an equivalent.

## Writing style

On 2026-10-16 the owner had all user-facing text, the API's error messages,
the weekly email, the legal pages and both docs rewritten with the Humanizer
and Stop Slop skills. Keep new text in the same style.

- User-facing text (pages, buttons, messages, page titles, the weekly email)
  uses a plain, friendly voice for recruiters: "you" and "we", everyday
  words, short sentences. American spelling ("organization", "anonymized"),
  as the app already uses. Explain jargon or leave it out: the job page says
  what semantic and keyword ranking do instead of saying "TF-IDF". No hype
  words such as powerful, seamless, effortless, "AI-powered" or
  "intelligence".
- Headings, buttons, labels, nav items and page titles use sentence case:
  "Your jobs", "Show top", "Choose resume PDFs". Page titles read
  "Page not found | Talent AI". Document names (Terms of Use, Privacy
  Policy) and plan names (Trial, Pro) keep their capitals.
- "Log in", "Log out" and "Sign up" are the verbs; "login" is only a noun.
- Messages say what happened and what to do next, as full sentences ending
  with a full stop: "That file is over the 10 MB limit.", "We couldn't find
  that job.", "Your session has expired. Log in again." Don't add
  "successfully". Plan-limit messages name the limit and the way out.
- Delete confirmations read "<thing> will be deleted. You can't undo this."
- No em dashes anywhere: UI text, comments, docstrings, SQL or docs. Use a
  comma, a colon, parentheses or a new sentence. Code comments that already
  use `--` as a dash can stay.
- Don't claim what isn't true. The landing page's example says "led a team"
  *can count toward* management, not that it will rank first. The candidate
  page and the AI review panel say anonymization and AI reviews can be wrong.
  The weekly email checkbox says emails aren't being sent yet; remove that
  note (`dashboard/jobs/[id]/page.tsx`) once SMTP and Cloud Scheduler are
  live.
- The sample job descriptions (`apps/web/lib/sampleJds.ts`) are realistic job
  ads used as test input, so they keep a job-ad voice. Changing their wording
  changes which skills `extract_skills` finds.

## Design rules

The 2026-12-23 redesign ("the marked-up pile", made with the Impeccable,
taste-skill and Emil Kowalski skills) replaced the look from 2026-10-19 and
kept its accessibility rules. **`DESIGN.md` says what the colors, type and
motion mean; read it before you change how something looks.** This is the part
that breaks when you don't know it.

- **Theme tokens live in `app/globals.css`.** Use the Tailwind names
  (`bg-surface`, `text-muted`, `bg-primary`, `text-accent`, `bg-field`,
  `text-danger`), never raw hex. `accent` is the blue pen for links and focus;
  the main button is `primary`. `color-scheme: light dark` makes native
  controls follow dark mode. If you change a token, check contrast (4.5:1) in
  light and dark again, on `--background`, `--surface` and `--surface-hover`.
- **One highlighter color per required skill** (`lib/marks.tsx`): `pensFor()`
  gives each skill its color, `markUp()` highlights them in a text and turns
  `[NAME]`, `[EMAIL]`, `[PHONE]` and `[HANDLE]` into black bars. The colors go
  by the order of `required_skills`, so pass that list as it came. From the
  sixth skill on, colors repeat.
- **Color is never the only signal.** Matching skills add "(matches the job)"
  and missing ones "(not found)" as `sr-only` text.
- **Shared parts** (`components/ui.tsx`): `PageHeader` for a page's title, way
  back and buttons; `buttonClass()` for a link that looks like a button;
  `Meter` for any bar (it's hidden from screen readers, so the number has to
  stand next to it); `Badge pen={...}` for a skill. `AuthShell` is the login
  pages' frame.
- **Deleting** asks through `ConfirmDialog`, not `window.confirm`. "Keep it"
  has the focus, Escape closes it, and focus goes back to the button.
- **`?job=<id>` on a candidate's page** chooses that job: its skills are
  highlighted and the way back leads to the ranking. Links from a ranking add
  it.
- **The home page's example** (`lib/example.ts`) has made-up people and real
  scores. If you change a word in a resume or job there, score it again in
  `apps/api` with `.venv`: `embed_text` on each text (job: `text`; resume: role,
  past and lines), then cosine similarity times 100. Don't type in a number.
  The highlighting is by hand, and the page says so. `opengraph-image.tsx`
  reads the same file.
- **Focus**: `globals.css` gives every interactive element one visible
  `:focus-visible` ring (2px accent outline). Don't add `outline-none` to
  inputs or buttons. The dashboard layout and the home page have a "Skip to
  main content" link to `#main`.
- **Forms**: use `Field` for a visible label with optional hint text. A
  placeholder is only an example value, never the label. Inputs are 16px on
  phones (`text-base sm:text-sm`) so iOS doesn't zoom the page on focus. Login
  and signup set `autoComplete` so password managers work.
- **File upload**: the input is `sr-only`, never `display:none` or `hidden`,
  so keyboard users can reach it; the label around it shows the focus ring and
  accepts drag-and-drop. Dropped files skip the `accept` filter, so
  `pickFiles` checks for PDFs itself. Clear `fileInputRef` after an upload, or
  picking the same file again fires no change event.
- **Header** (`dashboard/layout.tsx`): two rows below `lg`, one row above it.
  Tabs are active by prefix (`/dashboard/jobs/<id>` still highlights Jobs) and
  set `aria-current`; `data-active` draws the highlighter.
- **Phones**: nothing may scroll sideways at 320px. A dashboard grid needs
  `grid-cols-1` as its base, or its content can push it wider than the screen.
  The candidates table scrolls inside its card and drops the date column.
  Buttons are at least 40px tall (`min-h-10`).
- **Motion**: name the properties in a transition, never `transition: all`.
  Press feedback sits behind `motion-safe:`. A `.mark` that starts undrawn has
  to start in the page's text color (see `@keyframes draw-mark`), because ink
  on a dark sheet can't be read.
- **Screen readers**: a standalone `Spinner` announces "Loading"; pass
  `decorative` when the text beside it already says what's happening.
  `ErrorText` is `role="alert"`.
- **Numbers**: scores, dates and usage figures use `tabular-nums`. Match
  scores go through `percent()` on the job page, which floors at 0 (a
  slightly negative cosine score used to read "-1.2% match").
- **Lists** fetch one row more than a page to know whether there's a next one.
  A full page isn't proof: with exactly 20 rows, "Next" opened an empty page.
- **Opening a tab after a request**: call `window.open` before the first
  `await` and set its address later, or Safari blocks it (`handleViewResume`).
- **"Show top" input** keeps the typed text and clamps (5 to 25) only when
  used. Clamping on every keystroke turned the "2" of "20" into 5.
- **Plain `<a>` links** are this app's convention (no `next/link` anywhere).

To review the dashboard locally without a real login, run a throwaway mock
API on port 8010 (where `.env.local` points `NEXT_PUBLIC_API_URL`) that
returns sample JSON with CORS headers, and set a fake
`sb-ljtjlvyezkyakayetlod-auth-token` cookie (`base64-` plus a base64url
session whose `expires_at` is in the future) from a page on
`localhost:3000`. The dashboard only reads that cookie locally. Delete the
cookie and stop the mock afterwards. Don't use a real account for this.

## Known platform gotchas (not this project's bugs, but worth knowing)

- **Vercel env var type**: `NEXT_PUBLIC_*` vars must be the **Config** type,
  not **Secret**. `next build` can't see Secret vars, so editing one does
  nothing and the old value stays baked into the bundle. Vercel won't convert
  one in place; delete it and create it again.
- **Next.js 16**: `middleware.ts` to `proxy.ts` is more than a rename. The
  old convention runs on the Edge runtime (where the Supabase SSR bundle
  crashes with `__dirname is not defined`), and the new one defaults to
  Node.js.
- **Windows temp paths**: a natively run Python process doesn't resolve
  `/tmp` the way you'd expect from the Bash tool. Use a real Windows temp
  path for scratch files (PDF generation and so on), not `/tmp`.
- **PowerShell bulk replace**: in a `foreach` over a list of
  `@(old, new)` pairs, a list holding a single pair gets flattened, and the
  loop then replaces characters instead of strings. On 2026-10-16 that turned
  every "d" into "e" in two files, which had to be restored from Git. Write
  each pair as `,@(old, new)`, or use the Edit tool.

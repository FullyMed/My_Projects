# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Recruiters and hiring managers at small and mid-size companies, at a desk with a pile of resume PDFs and one job to fill. Their job: decide who to call first, and be able to say why.

A second audience judges the project: investors, portfolio reviewers and university evaluators. They mostly see the home page, and may never sign up.

## Product Purpose
Upload resumes, paste a job description, get the candidates ranked by how well they fit. Each rank shows which of the job's skills were found and which weren't, and an AI review is there when asked for. Success: a recruiter trusts the order enough to start calling, and can check it against the resume in one click.

## Positioning
Ranks by meaning, so "Led a team of five" can count toward "Manage a team". Names and contact details are removed before ranking, as far as the software can find them. It says where it can be wrong.

## Operating Context
- Mostly a laptop in an office; the home page also gets opened on phones.
- Several companies share the system; each sees only its own data.
- Next.js on Vercel, FastAPI on Cloud Run, Supabase, OpenAI for reviews, Stripe for billing.
- The API has been paused since December 2026 (see `CLAUDE.md`), so a notice stands above every page.

## Capabilities and Constraints
- Trial plan: 10 candidates, 3 jobs, a monthly AI allowance.
- Semantic ranking, keyword ranking to compare against, both side by side.
- The model handles clear cases well and close calls less well. Don't present a small difference in score as a verdict.
- Skills are found by name. A resume that spells a skill another way isn't marked, so "not found" isn't "doesn't have it".
- The address of every page, SEO data, login, billing and the legal pages' promises must keep working through any redesign.

## Brand Commitments
- Voice: plain and friendly, "you" and "we", American spelling, sentence case, no hype and no em dashes (rules in `CLAUDE.md`, "Writing style").
- Never claim that names are always removed, or that a review is right.

## Evidence on Hand
- `apps/web/lib/example.ts`: made-up resumes and jobs with real scores from the app's own ranking, and part of a real AI review of a made-up person.
- There are no customers, quotes, logos or hiring results yet. Don't invent them.

## Product Principles
1. Show the evidence next to the rank.
2. The person decides; the software sorts.
3. Say what it can't do where it matters.
4. The work counts, not the name.

## Accessibility & Inclusion
WCAG AA in light and dark, full keyboard use, visible focus, reduced motion, 320px and up. Color is never the only signal: the skill's name is always there, and screen readers hear "matches the job" or "not found".

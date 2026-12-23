# Talent AI: operations notes

Practical notes for running the live service. Moved here from the README so
the README can focus on the product.

## Live services

- App: https://my-projects-zeta-three.vercel.app
- Backend API: https://talent-ai-api-427358561754.us-central1.run.app
- Supabase project: `TalentAI` (`ljtjlvyezkyakayetlod`)

**The backend API is paused as of 2026-12-11.** The Google Cloud Free Trial
ended, so billing is off and Cloud Run turns every request away. It stays
off until the billing account is upgraded to a paid one. Google deletes an
ended trial's resources after 30 days, so the service could be gone from around
2027-01-06; `CLAUDE.md` ("Next steps", item 0) says how to rebuild it. Meanwhile every page
shows a short notice saying the dashboard can't load or save anything
(`apps/web/components/ServiceNotice.tsx`). When the API is back, set
`SERVICE_NOTICE` in that file to `null` and push.

**Deleting a company by hand leaves its resume files behind.** Removing a row
from `tenants` deletes its candidates, jobs and reviews, but not the PDFs in the
`resumes` bucket, which are in a folder named after the tenant's ID. Delete that
folder in the Supabase dashboard (Storage) as well.

**Password reset emails** need `/reset-password` on the Redirect URLs list in
Supabase (Authentication, URL Configuration), for the live site and for
`http://localhost:3000`.

**Supabase's free tier pauses a project after about a week without use.** If
signup or login on the live app starts failing with "Failed to fetch", check
the project in the Supabase dashboard and click **Restore**. It takes a few
minutes to come back. (Claude Code's safety check blocks the
`restore_project` MCP tool, so this has to be a manual click.) A paid
Supabase plan removes the pause.

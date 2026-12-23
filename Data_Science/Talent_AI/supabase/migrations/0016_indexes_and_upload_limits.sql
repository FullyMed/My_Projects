-- 2026-12-23. Only adds; the API works with or without it.

-- Deleting a job or a candidate cascades into these two tables. Without an
-- index on the column that points at the deleted row, Postgres reads the whole
-- table each time (Supabase's performance advisor flags both).
create index if not exists candidate_insights_job_idx
  on public.candidate_insights (job_description_id);
create index if not exists match_results_candidate_idx
  on public.match_results (candidate_id);

-- The API only accepts PDFs up to 10 MB, but a signed-in user can also send
-- files straight to Storage with their own token. Make Storage hold them to
-- the same limits.
update storage.buckets
set file_size_limit = 10485760, -- 10 MB
    allowed_mime_types = array['application/pdf']
where id = 'resumes';

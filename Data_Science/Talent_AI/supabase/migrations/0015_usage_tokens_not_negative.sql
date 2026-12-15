-- Stop a tenant from lowering its own AI usage total with negative token counts.
--
-- 0013 left users SELECT and INSERT on usage_events, because the API records
-- each OpenAI call with the caller's own JWT (usage_service.record_usage). That
-- same INSERT is open to a direct PostgREST call, and the columns are plain
-- ints with no lower bound. So a user could insert a row with
-- input_tokens = -1000000 for their own tenant, and
-- usage_service.ensure_within_budget, which sums this table, would let them
-- keep spending past the monthly limit.
--
-- With this check every row can only raise the total. Real calls never record
-- a negative count, and zero stays allowed.

alter table public.usage_events
  add constraint usage_events_tokens_not_negative
  check (input_tokens >= 0 and output_tokens >= 0);

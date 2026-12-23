/*
  # Faster access rules, and limits on what a row can hold

  1. Row Level Security: the same rules as before. `(SELECT auth.uid())` is
     worked out once per query, a bare `auth.uid()` once per row (Supabase
     linter: auth_rls_initplan).
  2. CHECK constraints: the app's forms already stop at these limits
     (src/constants/limits.ts). Now the database does too, because anyone who's
     signed in can call the API without the forms.

  The constraints are NOT VALID: they apply to every new and changed row, and
  rows that are already there aren't checked. A row that breaks a limit can't be
  changed or carried to a new week any more, so look for those before applying.

  The app works with or without this migration.
*/

BEGIN;

ALTER POLICY "Users can read own profile" ON public.profiles
  USING ((SELECT auth.uid()) = user_id);
ALTER POLICY "Users can update own profile" ON public.profiles
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
ALTER POLICY "Users can insert own profile" ON public.profiles
  WITH CHECK ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users can read own tasks" ON public.planner_tasks
  USING ((SELECT auth.uid()) = user_id);
ALTER POLICY "Users can insert own tasks" ON public.planner_tasks
  WITH CHECK ((SELECT auth.uid()) = user_id);
ALTER POLICY "Users can update own tasks" ON public.planner_tasks
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
ALTER POLICY "Users can delete own tasks" ON public.planner_tasks
  USING ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users can read own goals" ON public.goals
  USING ((SELECT auth.uid()) = user_id);
ALTER POLICY "Users can insert own goals" ON public.goals
  WITH CHECK ((SELECT auth.uid()) = user_id);
ALTER POLICY "Users can update own goals" ON public.goals
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
ALTER POLICY "Users can delete own goals" ON public.goals
  USING ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users can read own events" ON public.events
  USING ((SELECT auth.uid()) = user_id);
ALTER POLICY "Users can insert own events" ON public.events
  WITH CHECK ((SELECT auth.uid()) = user_id);
ALTER POLICY "Users can update own events" ON public.events
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);
ALTER POLICY "Users can delete own events" ON public.events
  USING ((SELECT auth.uid()) = user_id);

ALTER TABLE public.profiles
  ADD CONSTRAINT profiles_name_length CHECK (char_length(name) <= 80) NOT VALID,
  ADD CONSTRAINT profiles_email_length CHECK (char_length(email) <= 320) NOT VALID;

ALTER TABLE public.planner_tasks
  ADD CONSTRAINT planner_tasks_title_length CHECK (char_length(title) BETWEEN 1 AND 200) NOT VALID,
  ADD CONSTRAINT planner_tasks_day_key CHECK (
    day_key IN ('Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday')
  ) NOT VALID,
  ADD CONSTRAINT planner_tasks_week_key CHECK (week_key ~ '^[0-9]{4}-W[0-9]{2}$') NOT VALID,
  ADD CONSTRAINT planner_tasks_time CHECK ("time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') NOT VALID,
  ADD CONSTRAINT planner_tasks_recurring CHECK (recurring IN ('none', 'weekly')) NOT VALID;

ALTER TABLE public.goals
  ADD CONSTRAINT goals_title_length CHECK (char_length(title) BETWEEN 1 AND 200) NOT VALID,
  ADD CONSTRAINT goals_description_length CHECK (char_length(description) <= 2000) NOT VALID,
  ADD CONSTRAINT goals_unit_length CHECK (char_length(unit) BETWEEN 1 AND 40) NOT VALID,
  -- In Postgres NaN is larger than every number, so these keep it out too.
  ADD CONSTRAINT goals_target_value CHECK (target_value > 0 AND target_value <= 1000000000) NOT VALID,
  ADD CONSTRAINT goals_current_value CHECK (current_value >= 0 AND current_value <= 1000000000) NOT VALID;

ALTER TABLE public.events
  ADD CONSTRAINT events_title_length CHECK (char_length(title) BETWEEN 1 AND 200) NOT VALID,
  ADD CONSTRAINT events_description_length CHECK (char_length(description) <= 2000) NOT VALID,
  ADD CONSTRAINT events_date_iso CHECK (date_iso ~ '^[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$') NOT VALID,
  ADD CONSTRAINT events_time CHECK ("time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') NOT VALID,
  ADD CONSTRAINT events_category CHECK (category IN ('work', 'personal', 'health', 'social', 'other')) NOT VALID;

COMMIT;

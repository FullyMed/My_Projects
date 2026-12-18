/*
  # Copy weekly tasks into a week automatically

  `carry_weekly_tasks(target_week)` copies the signed-in user's weekly tasks
  from earlier weeks into `target_week` (YYYY-Www) and returns how many it made.
  The planner calls it whenever the current week or a later one is opened.

  `planner_tasks.copied_to_week` records where a weekly task was copied. Each
  task is copied once, ever: the copy then carries the repeat forward. So a copy
  that was deleted or renamed isn't made again, on any device.

  - Marking the originals and making the copies is one statement, so they
    succeed or fail together. Two devices opening the week at the same moment
    can't double a task: the second waits for the row lock, then finds the task
    already marked.
  - If the app wasn't opened for a few weeks, the tasks go straight into
    `target_week`. The weeks in between stay empty.
  - A task isn't copied when the same one (day, time, title) is already there.
  - SECURITY INVOKER: the RLS policies on planner_tasks still apply.
  - search_path pinned to '' (Supabase linter: function_search_path_mutable).

  Called from the client as `supabase.rpc('carry_weekly_tasks', { target_week })`
  (plannerApi.carryWeeklyTasks). Apply this before deploying the app version
  that calls it.
*/

ALTER TABLE public.planner_tasks ADD COLUMN IF NOT EXISTS copied_to_week text;

-- Until now moving to the next week did the copying, so a weekly task with
-- anything in a later week was already handled. Don't copy it again.
UPDATE public.planner_tasks AS t
SET copied_to_week = later.week_key
FROM (
  SELECT user_id, max(week_key) AS week_key
  FROM public.planner_tasks
  GROUP BY user_id
) AS later
WHERE t.recurring = 'weekly'
  AND t.copied_to_week IS NULL
  AND later.user_id = t.user_id
  AND later.week_key > t.week_key;

CREATE OR REPLACE FUNCTION public.carry_weekly_tasks(target_week text)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  made integer;
BEGIN
  IF target_week IS NULL OR target_week !~ '^\d{4}-W\d{2}$' THEN
    RAISE EXCEPTION 'target_week must look like 2026-W51' USING ERRCODE = '22023';
  END IF;

  WITH claimed AS (
    UPDATE public.planner_tasks
    SET copied_to_week = target_week
    WHERE user_id = (SELECT auth.uid())
      AND recurring = 'weekly'
      AND copied_to_week IS NULL
      AND week_key < target_week
    RETURNING id, user_id, title, day_key, week_key, "time", created_at
  ),
  -- The same task can be waiting in two earlier weeks; the later week wins.
  ranked AS (
    SELECT *, rank() OVER (
      PARTITION BY day_key, coalesce("time", ''), title ORDER BY week_key DESC
    ) AS place
    FROM claimed
  )
  INSERT INTO public.planner_tasks
    (user_id, title, day_key, week_key, "time", completed, recurring, created_at)
  SELECT
    r.user_id, r.title, r.day_key, target_week, r."time", false, 'weekly',
    -- The planner lists tasks by created_at, so this keeps their order.
    now() + row_number() OVER (ORDER BY r.created_at, r.id) * interval '1 microsecond'
  FROM ranked AS r
  WHERE r.place = 1
    AND NOT EXISTS (
      SELECT 1 FROM public.planner_tasks AS p
      WHERE p.user_id = r.user_id
        AND p.week_key = target_week
        AND p.day_key = r.day_key
        AND coalesce(p."time", '') = coalesce(r."time", '')
        AND p.title = r.title
    );

  GET DIAGNOSTICS made = ROW_COUNT;
  RETURN made;
END;
$$;

REVOKE ALL ON FUNCTION public.carry_weekly_tasks(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.carry_weekly_tasks(text) FROM anon;
GRANT EXECUTE ON FUNCTION public.carry_weekly_tasks(text) TO authenticated;

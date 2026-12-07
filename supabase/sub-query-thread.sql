-- sub-query-thread.sql — the messages back and forth about a subcontractor's timesheet that the office has queried.
-- One new column on the timesheet: a list of {from: 'office' | 'sub', text, at, change}. No new table, so no new access rules: the office reads its own rows as before,
-- and a subcontractor only ever reads or writes theirs through the app's server. Safe to run more than once.

ALTER TABLE public.sub_time_entries ADD COLUMN IF NOT EXISTS query_thread JSONB NOT NULL DEFAULT '[]'::jsonb;

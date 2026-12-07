-- Undoes sub-query-thread.sql. The messages are lost; the timesheets stay.
ALTER TABLE public.sub_time_entries DROP COLUMN IF EXISTS query_thread;

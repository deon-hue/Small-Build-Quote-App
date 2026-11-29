-- roof-cut-lists.sql — the Roof cutting list on a job: the sizes measured on site once the wall plates (and usually the ridge) are in, saved so the carpenter's
-- cutting list, framing plan and timber order can be opened and printed again. One row per roof (a job can have several: main roof, a lean-to).
--
--   roof_cut_lists   user_id is the builder (the company owner), job_id the job, form the measured sizes exactly as typed (JSON; the list itself is worked out
--                    from it each time, never stored), updated_by the name of whoever last saved it.
--
-- Builders and their team read and change these directly, protected by row security like everything else of theirs. Nothing here is priced and nothing touches a quote.
-- Subcontractors have NO access yet (their portal page and the per-subcontractor switch come in a later file).
--
-- Needs the jobs table and get_effective_owner_id() (already there). Safe to run more than once. Staging first, then live.
-- (Until this has been run, the Roof cutting list window still works and prints, and says it cannot save.)

CREATE TABLE IF NOT EXISTS public.roof_cut_lists (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL DEFAULT get_effective_owner_id() REFERENCES auth.users(id) ON DELETE CASCADE,
  job_id      UUID NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  name        TEXT NOT NULL DEFAULT '',
  form        JSONB NOT NULL DEFAULT '{}'::jsonb,
  updated_by  TEXT NOT NULL DEFAULT '',
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_roof_cut_lists_job  ON public.roof_cut_lists (job_id);
CREATE INDEX IF NOT EXISTS idx_roof_cut_lists_user ON public.roof_cut_lists (user_id);

ALTER TABLE public.roof_cut_lists ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Own roof cut lists" ON public.roof_cut_lists;
-- (A list can only be written against a job that belongs to the same builder.)
CREATE POLICY "Own roof cut lists" ON public.roof_cut_lists
  FOR ALL TO authenticated
  USING (user_id = get_effective_owner_id())
  WITH CHECK (user_id = get_effective_owner_id() AND EXISTS (SELECT 1 FROM public.jobs j WHERE j.id = job_id AND j.user_id = roof_cut_lists.user_id));

-- New tables no longer get Data API access by themselves: grant it to signed-in users and the server, and nothing to signed-out visitors.
GRANT SELECT, INSERT, UPDATE, DELETE ON public.roof_cut_lists TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.roof_cut_lists TO service_role;
REVOKE ALL ON public.roof_cut_lists FROM anon;

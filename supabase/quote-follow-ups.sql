-- quote-follow-ups.sql — a record of each follow-up email sent about a quote, so Saved Quotes can show that a client has been chased and when.
--
--   quote_follow_ups   one row per follow-up email that really went. user_id is the company owner (filled in by the database). Deleting a quote for good deletes its rows.
--
-- Written by the app's email route after the email has gone, with the sender's own sign-in, so row security applies. Clients and signed-out visitors have no access.
-- Needs the quotes table and get_effective_owner_id() (already there). Safe to run more than once.

CREATE TABLE IF NOT EXISTS public.quote_follow_ups (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID NOT NULL DEFAULT get_effective_owner_id() REFERENCES auth.users(id) ON DELETE CASCADE,
  quote_id    UUID NOT NULL REFERENCES public.quotes(id) ON DELETE CASCADE,
  to_email    TEXT NOT NULL DEFAULT '',
  message     TEXT NOT NULL DEFAULT '',
  with_quote  BOOLEAN NOT NULL DEFAULT false,
  sent_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_quote_follow_ups_user ON public.quote_follow_ups (user_id, sent_at DESC);

ALTER TABLE public.quote_follow_ups ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Own quote follow ups" ON public.quote_follow_ups;
-- (A row can only be written against a quote that belongs to the same company.)
CREATE POLICY "Own quote follow ups" ON public.quote_follow_ups
  FOR ALL TO authenticated
  USING (user_id = get_effective_owner_id())
  WITH CHECK (
    user_id = get_effective_owner_id()
    AND EXISTS (SELECT 1 FROM public.quotes q WHERE q.id = quote_id AND q.user_id = quote_follow_ups.user_id)
  );

-- New tables need explicit grants; this project also grants new tables to anon automatically, so take that away.
REVOKE ALL ON public.quote_follow_ups FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.quote_follow_ups TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.quote_follow_ups TO service_role;

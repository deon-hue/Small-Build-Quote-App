-- invoice-numbers.sql — invoice numbers run in order (INV-0001, INV-0002 …) instead of being picked at random.
-- One counter per company remembers the last number given, so a number is never given twice: not after an invoice is deleted, and not when two devices save at once.
-- It carries on from the highest INV-number the company already has. Existing invoices keep their numbers.
--
-- Needs the invoices table and get_effective_owner_id() (already there). Safe to run more than once. Staging first, then live.
-- (Until this has been run the app still numbers in order, from the highest invoice there is, but the number of a deleted newest invoice would be used again.)
-- To undo: DROP FUNCTION public.next_invoice_number(); DROP TABLE public.invoice_counters;

CREATE TABLE IF NOT EXISTS public.invoice_counters (
  user_id  UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  last_no  BIGINT NOT NULL DEFAULT 0
);

ALTER TABLE public.invoice_counters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Own invoice counter" ON public.invoice_counters;
CREATE POLICY "Own invoice counter" ON public.invoice_counters
  FOR ALL TO authenticated
  USING (user_id = get_effective_owner_id())
  WITH CHECK (user_id = get_effective_owner_id());

REVOKE ALL ON public.invoice_counters FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.invoice_counters TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.invoice_counters TO service_role;

-- Takes the next number for the signed-in company (a team member takes it from the owner's counter).
CREATE OR REPLACE FUNCTION public.next_invoice_number()
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  me      UUID := get_effective_owner_id();
  highest BIGINT;
  n       BIGINT;
BEGIN
  SELECT COALESCE(MAX(substring(ref FROM '^INV-([0-9]{1,12})$')::BIGINT), 0) INTO highest FROM invoices WHERE user_id = me;
  INSERT INTO invoice_counters AS c (user_id, last_no) VALUES (me, highest + 1)
  ON CONFLICT (user_id) DO UPDATE SET last_no = GREATEST(c.last_no, highest) + 1
  RETURNING c.last_no INTO n;
  RETURN n;
END
$$;

REVOKE ALL ON FUNCTION public.next_invoice_number() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.next_invoice_number() TO authenticated;

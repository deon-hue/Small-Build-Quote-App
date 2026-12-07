-- sub-referrals.sql — which subcontractor brought a lead in, and the bonus for it.
--
-- Three columns on the leads table (quote_requests), so its existing row security covers them:
--   referred_by       the subcontractor's contact (set when their QR code is scanned, or chosen by you on the lead)
--   referral_bonus    the bonus you type for it
--   referral_paid_on  the day you ticked it paid
-- Nothing is paid by the app: this is only the record. The subcontractor sees a first name, the date, how far it has got and their bonus, through the server.
--
-- Safe to run more than once. Undo: supabase/sub-referrals-undo.sql.

ALTER TABLE public.quote_requests ADD COLUMN IF NOT EXISTS referred_by      UUID REFERENCES public.clients(id) ON DELETE SET NULL;
ALTER TABLE public.quote_requests ADD COLUMN IF NOT EXISTS referral_bonus   NUMERIC(10,2);
ALTER TABLE public.quote_requests ADD COLUMN IF NOT EXISTS referral_paid_on DATE;

CREATE INDEX IF NOT EXISTS quote_requests_referred_idx ON public.quote_requests (user_id, referred_by) WHERE referred_by IS NOT NULL;

-- Undo of sub-referrals.sql. This DELETES the record of who brought each lead in and any bonuses typed.
DROP INDEX IF EXISTS public.quote_requests_referred_idx;
ALTER TABLE public.quote_requests DROP COLUMN IF EXISTS referral_paid_on;
ALTER TABLE public.quote_requests DROP COLUMN IF EXISTS referral_bonus;
ALTER TABLE public.quote_requests DROP COLUMN IF EXISTS referred_by;

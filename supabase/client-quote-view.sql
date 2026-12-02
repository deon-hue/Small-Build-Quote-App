-- Two small things the client's quote view needs. Run on staging, then live. Safe to run more than once. Undo: client-quote-view-undo.sql.

-- 1. The choice made when a quote is sent (which view of it the client gets). Empty = the contact's own Quote Display setting.
--    An added column on an existing table: its grants and row security already cover it.
alter table public.quotes add column if not exists client_view text;

-- 2. The builder's payment terms, for the signed-in CUSTOMER of that builder only, so the portal can show the terms a client is approving.
create or replace function public.get_portal_quote_terms()
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object('terms', s.terms, 'extra', s.extra)
  from profiles p
  join settings s on s.user_id = p.admin_user_id
  where p.id = auth.uid() and p.role = 'customer'
$$;

revoke all on function public.get_portal_quote_terms() from public, anon;
grant execute on function public.get_portal_quote_terms() to authenticated;

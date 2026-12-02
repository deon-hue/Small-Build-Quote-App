-- Takes back client-quote-view.sql
drop function if exists public.get_portal_quote_terms();
alter table public.quotes drop column if exists client_view;

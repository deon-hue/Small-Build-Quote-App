-- The client portal must not be handed the builder's costs and margins.
--
-- RUN ONLY AFTER THE APP THAT USES IT IS LIVE (the one with app/api/portal/data). Run before that, and clients would see no quotes or variations until it is.
-- Run on staging, then live. Safe to run more than once. Undo: portal-safe-data-undo.sql.
--
-- Until now get_portal_data() gave a signed-in customer the whole quote and variation rows. This keeps that function's work exactly as it is, under a new name that
-- only the app's server can reach, and leaves the customer's own login a copy with the quotes and variations left empty. The server takes the costs out and passes
-- the selling prices on (lib/client-safe-quote.ts).
--
-- FROM NOW ON: to change what the portal is given, change portal_data_raw(), never get_portal_data(). Re-running an older file that says
-- "CREATE OR REPLACE FUNCTION get_portal_data()" would hand the costs out again.

-- 1. Keep the existing function, body and all, as the server's own
do $$
begin
  if to_regprocedure('public.portal_data_raw()') is null then
    alter function public.get_portal_data() rename to portal_data_raw;
  end if;
end $$;

revoke all on function public.portal_data_raw() from public, anon, authenticated;

-- 2. What the customer's login gets: the same, without quotes or variations
create or replace function public.get_portal_data()
returns json
language sql
security definer
set search_path = public
as $$
  select case
    when (d.data ->> 'error') is not null then d.data
    else (d.data::jsonb || '{"quotes": [], "variations": []}'::jsonb)::json
  end
  from (select public.portal_data_raw() as data) d
$$;

revoke all on function public.get_portal_data() from public, anon;
grant execute on function public.get_portal_data() to authenticated;

-- 3. The server's way in, for one signed-in customer. It stands in as that user so the function above answers for them. NEVER grant this to anon or authenticated.
create or replace function public.portal_data_for(p_user uuid)
returns json
language plpgsql
security definer
set search_path = public
as $$
begin
  perform set_config('request.jwt.claim.sub', p_user::text, true);
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  return public.portal_data_raw();
end $$;

revoke all on function public.portal_data_for(uuid) from public, anon, authenticated;
grant execute on function public.portal_data_for(uuid) to service_role;

notify pgrst, 'reload schema';

-- 4. The check: this should show one row saying OK
select case
  when has_function_privilege('anon', 'public.portal_data_for(uuid)', 'execute')
    or has_function_privilege('authenticated', 'public.portal_data_for(uuid)', 'execute')
    or has_function_privilege('anon', 'public.portal_data_raw()', 'execute')
    or has_function_privilege('authenticated', 'public.portal_data_raw()', 'execute')
    or not has_function_privilege('service_role', 'public.portal_data_for(uuid)', 'execute')
    or not has_function_privilege('authenticated', 'public.get_portal_data()', 'execute')
  then 'PROBLEM: tell Claude' else 'OK' end as result;

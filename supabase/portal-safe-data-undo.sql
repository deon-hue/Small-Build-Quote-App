-- Takes back portal-safe-data.sql: the portal is given the whole rows again.
do $$
begin
  if to_regprocedure('public.portal_data_raw()') is not null then
    drop function if exists public.portal_data_for(uuid);
    drop function public.get_portal_data();
    alter function public.portal_data_raw() rename to get_portal_data;
    grant execute on function public.get_portal_data() to authenticated;
  end if;
end $$;

notify pgrst, 'reload schema';

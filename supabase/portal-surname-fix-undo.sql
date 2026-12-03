-- Takes back portal-surname-fix.sql: puts each function back as it was (this brings the surname matching back).
do $$
declare r record;
begin
  if to_regclass('public.portal_surname_fix_backup') is null then return; end if;
  for r in select fn, definition from public.portal_surname_fix_backup loop
    -- if portal-safe-data.sql has since renamed the portal function, put the old body back under its NEW name: under the old one it would hand costs out again
    if r.fn like '%get_portal_data()' and to_regprocedure('public.portal_data_raw()') is not null then
      execute replace(r.definition, 'FUNCTION public.get_portal_data()', 'FUNCTION public.portal_data_raw()');
    else
      execute r.definition;
    end if;
  end loop;
  delete from public.portal_surname_fix_backup;
end $$;

drop function if exists public.job_quote_email_is(uuid, text);
notify pgrst, 'reload schema';

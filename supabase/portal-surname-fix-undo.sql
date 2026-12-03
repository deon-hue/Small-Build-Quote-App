-- Takes back portal-surname-fix.sql: puts each function back as it was (this brings the surname matching back).
do $$
declare r record;
begin
  if to_regclass('public.portal_surname_fix_backup') is null then return; end if;
  for r in select definition from public.portal_surname_fix_backup loop
    execute r.definition;
  end loop;
  delete from public.portal_surname_fix_backup;
end $$;

drop function if exists public.job_quote_email_is(uuid, text);
notify pgrst, 'reload schema';

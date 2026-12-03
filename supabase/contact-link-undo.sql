-- Takes back contact-link.sql: the portal functions as they were, matching without the link. The client_id columns and the links in them are LEFT (they do no harm).
do $$
declare r record;
begin
  if to_regclass('public.portal_contact_link_backup') is null then return; end if;
  for r in select fn, definition from public.portal_contact_link_backup loop
    -- if portal-safe-data.sql has since renamed the portal function, put the old body back under its NEW name
    if r.fn like '%get_portal_data()' and to_regprocedure('public.portal_data_raw()') is not null then
      execute replace(r.definition, 'FUNCTION public.get_portal_data()', 'FUNCTION public.portal_data_raw()');
    else
      execute r.definition;
    end if;
  end loop;
  delete from public.portal_contact_link_backup;
end $$;

create or replace function public.job_quote_email_is(p_job_id uuid, p_email text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from jobs j
    join quotes q on q.id::text = j.quote_id::text and q.user_id = j.user_id
    where j.id = p_job_id
      and coalesce(trim(p_email), '') <> ''
      and lower(trim(q.customer->>'email')) = lower(trim(p_email))
  )
$$;

notify pgrst, 'reload schema';

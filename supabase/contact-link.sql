-- Quotes and jobs linked to the contact itself, not only to a typed name.
-- Run portal-surname-fix.sql first (already done on live). Safe to run more than once. Undo: contact-link-undo.sql.
-- Nothing existing is linked by this file: the app links records as they are created or their customer is changed.

-- 1. The link. Deleting a contact just clears it.
alter table public.quotes add column if not exists client_id uuid references public.clients(id) on delete set null;
alter table public.jobs   add column if not exists client_id uuid references public.clients(id) on delete set null;
create index if not exists idx_quotes_client on public.quotes(client_id);
create index if not exists idx_jobs_client   on public.jobs(client_id);

-- 2. "Is this job this email's?" A linked job goes by its contact's email and nothing else; an unlinked one by the quote it came from.
create or replace function public.job_quote_email_is(p_job_id uuid, p_email text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from jobs j
    where j.id = p_job_id
      and coalesce(trim(p_email), '') <> ''
      and case when j.client_id is not null
        then exists (select 1 from clients c where c.id = j.client_id and c.user_id = j.user_id and lower(trim(c.email)) = lower(trim(p_email)))
        else exists (select 1 from quotes q where q.id::text = j.quote_id::text and q.user_id = j.user_id and lower(trim(q.customer->>'email')) = lower(trim(p_email)))
      end
  )
$$;
revoke all on function public.job_quote_email_is(uuid, text) from public, anon, authenticated;

-- 3. Originals kept for the undo
create table if not exists public.portal_contact_link_backup (
  fn         text primary key,
  definition text not null,
  saved_at   timestamptz not null default now()
);
alter table public.portal_contact_link_backup enable row level security;
revoke all on public.portal_contact_link_backup from public, anon, authenticated;
grant select, insert, update, delete on public.portal_contact_link_backup to service_role;

-- 4. The portal functions: the link is checked whether or not the contact has a surname, and a linked job is no longer matched by name
do $$
declare
  r record;
  was text;
  fixed text;
begin
  for r in
    select p.oid, p.oid::regprocedure::text as fn
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and p.proname <> 'job_quote_email_is'
      and p.prosrc ~ 'job_quote_email_is\('
  loop
    was := pg_get_functiondef(r.oid);
    fixed := regexp_replace(was, '\(\s*\w+\.last_name\s+is\s+not\s+null\s+and\s+\w+\.last_name\s*<>\s*''''\s+and\s+(public\.job_quote_email_is\([^()]*\))\s*\)', '\1', 'gi');
    fixed := regexp_replace(fixed, '\(\s*v_last\s*<>\s*''''\s+and\s+(public\.job_quote_email_is\([^()]*\))\s*\)', '\1', 'gi');
    fixed := regexp_replace(fixed, 'lower\(\s*(\w+)\.client\s*\)', 'lower(case when \1.client_id is null then \1.client end)', 'gi');
    if fixed <> was then
      insert into public.portal_contact_link_backup (fn, definition) values (r.fn, was) on conflict (fn) do nothing;
      execute fixed;
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';

-- 5. The check: the result should start with OK
with using_it as (
  select p.oid::regprocedure::text as fn, p.prosrc
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prokind = 'f' and p.proname <> 'job_quote_email_is' and p.prosrc ~ 'job_quote_email_is\('
)
select case
  when (select count(*) from using_it) = 0 then 'PROBLEM, tell Claude: the surname fix has not been run'
  when exists (select 1 from using_it where prosrc ~* 'lower\(\s*\w+\.client\s*\)')
    then 'PROBLEM, tell Claude. Still matching a linked job by name: ' || (select string_agg(fn, ', ') from using_it where prosrc ~* 'lower\(\s*\w+\.client\s*\)')
  else 'OK: ' || (select count(*) from using_it) || ' functions follow the link'
end as result;

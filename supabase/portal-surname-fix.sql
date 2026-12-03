-- A client portal must not match jobs by SURNAME: two customers called Smith could see each other's job, variations, payments, build plan, contracts and files.
-- Run portal-surname-check.sql first. Run on staging, then live. Safe to run more than once. Undo: portal-surname-fix-undo.sql.
--
-- It corrects the functions your database is actually running, whichever older file each came from. Everywhere one says "the job's name contains the surname",
-- it now says "the job came from a quote sent to this person's email". Exact name matches work as before. The original of each function is kept for the undo.
--
-- FROM NOW ON: never run an older SQL file that matches with LIKE on last_name; it brings the fault back. The last line of this file will show it if it has.

-- 1. The safe link between a job and a person: the quote it came from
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
revoke all on function public.job_quote_email_is(uuid, text) from public, anon, authenticated;

-- 2. Somewhere to keep the originals (only the database owner and the server can read it)
create table if not exists public.portal_surname_fix_backup (
  fn         text primary key,
  definition text not null,
  saved_at   timestamptz not null default now()
);
alter table public.portal_surname_fix_backup enable row level security;
revoke all on public.portal_surname_fix_backup from public, anon, authenticated;
grant select, insert, update, delete on public.portal_surname_fix_backup to service_role;

-- 3. Rewrite each function that matches by surname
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
    where n.nspname = 'public' and p.prokind = 'f'
      and p.prosrc ~* 'i?like\s+''%''\s*\|\|\s*(lower\(\s*)?(\w+\.last_name|v_last)'
  loop
    was := pg_get_functiondef(r.oid);
    -- a job, matched with the contact's own row
    fixed := regexp_replace(was, 'lower\(\s*(\w+)\.client\s*\)\s+i?like\s+''%''\s*\|\|\s*lower\(\s*(\w+)\.last_name\s*\)\s*\|\|\s*''%''', 'public.job_quote_email_is(\1.id, \2.email)', 'gi');
    -- a job, in the builder's "view portal" preview
    fixed := regexp_replace(fixed, 'lower\(\s*(\w+)\.client\s*\)\s+i?like\s+''%''\s*\|\|\s*v_last\s*\|\|\s*''%''', 'public.job_quote_email_is(\1.id, v_email)', 'gi');
    -- quotes and invoices by surname, in the preview: the email and exact name matches beside them are enough
    fixed := regexp_replace(fixed, 'lower\(\s*\w+\.\w+(\s*->>\s*''name'')?\s*\)\s+i?like\s+''%''\s*\|\|\s*v_last\s*\|\|\s*''%''', 'false', 'gi');
    if fixed <> was then
      insert into public.portal_surname_fix_backup (fn, definition) values (r.fn, was) on conflict (fn) do nothing;
      execute fixed;
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';

-- 4. The check: the result should start with OK
with left_over as (
  select p.oid::regprocedure::text as what
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prokind = 'f'
    and p.prosrc ~* 'i?like\s+''%''\s*\|\|\s*(lower\(\s*)?(\w+\.last_name|v_last)'
  union all
  select 'policy "' || policyname || '" on ' || tablename
  from pg_policies
  where (coalesce(qual, '') || ' ' || coalesce(with_check, '')) ~* '~~\*?[^~]{0,80}last_name'
)
select case
  when count(*) = 0 then 'OK: ' || (select count(*) from public.portal_surname_fix_backup) || ' functions corrected'
  else 'PROBLEM, tell Claude. Still matching by surname: ' || string_agg(what, ', ')
end as result
from left_over;

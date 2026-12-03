-- READ ONLY: changes nothing. Run BEFORE portal-surname-fix.sql.
-- Lists every job a contact can see in their portal ONLY because the job's name contains their surname, and what the fix will do with it.
--   "stays"          the job came from a quote sent to their email, so it is really theirs
--   "WILL STOP"      nothing else connects them. If it IS theirs, change the name on the job to match the contact exactly.
--                    If it is NOT theirs, they have been able to see it.
select
  c.name    as contact,
  c.email   as contact_email,
  j.client  as job_name,
  j.address as job_address,
  case when exists (
    select 1 from quotes q
    where q.id::text = j.quote_id::text and q.user_id = j.user_id
      and lower(trim(q.customer->>'email')) = lower(trim(c.email))
  ) then 'stays' else 'WILL STOP' end as after_the_fix
from clients c
join jobs j on j.user_id = c.user_id
where coalesce(trim(c.last_name), '') <> ''
  and coalesce(trim(c.email), '') <> ''
  and lower(j.client) like '%' || lower(c.last_name) || '%'
  and lower(j.client) <> lower(c.name)
  and lower(j.client) <> lower(trim(coalesce(c.first_name, '') || ' ' || coalesce(c.last_name, '')))
order by after_the_fix desc, contact, job_name;

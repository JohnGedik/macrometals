drop index if exists public.newsletter_subscribers_email_lower_idx;

with normalized as (
  select ctid,
         row_number() over (
           partition by lower(btrim(email)), preferred_language
           order by (unsubscribed_at is null) desc, created_at desc, ctid desc
         ) as row_number
  from public.newsletter_subscribers
)
delete from public.newsletter_subscribers as subscribers
using normalized
where subscribers.ctid = normalized.ctid
  and normalized.row_number > 1;

update public.newsletter_subscribers
set email = lower(btrim(email));

alter table public.newsletter_subscribers
  add primary key (email, preferred_language);

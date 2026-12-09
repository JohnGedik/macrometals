alter table public.newsletter_subscribers
  add column unsubscribe_token uuid not null default gen_random_uuid(),
  add column unsubscribed_at timestamptz;

create unique index newsletter_subscribers_unsubscribe_token_idx
  on public.newsletter_subscribers (unsubscribe_token);

grant insert (email) on public.newsletter_subscribers to anon, authenticated;

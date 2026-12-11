alter table public.newsletter_subscribers
  add column preferred_language text not null default 'en'
  check (preferred_language in ('en', 'tr'));

grant insert (email, preferred_language)
  on public.newsletter_subscribers to anon, authenticated;

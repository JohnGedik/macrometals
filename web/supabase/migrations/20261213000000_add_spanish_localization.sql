alter table public.article_translations
  drop constraint article_translations_language_check;

alter table public.article_translations
  add constraint article_translations_language_check
  check (language in ('en', 'tr', 'es'));

alter table public.newsletter_subscribers
  drop constraint newsletter_subscribers_preferred_language_check;

alter table public.newsletter_subscribers
  add constraint newsletter_subscribers_preferred_language_check
  check (preferred_language in ('en', 'tr', 'es'));

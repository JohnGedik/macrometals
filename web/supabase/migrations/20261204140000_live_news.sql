create table public.live_news (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 140),
  content_markdown text not null check (char_length(btrim(content_markdown)) between 1 and 12000),
  surfaces text[] not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint live_news_surfaces_not_empty check (cardinality(surfaces) > 0),
  constraint live_news_surfaces_valid check (
    surfaces <@ array['home', 'gold', 'silver', 'copper', 'oil', 'geopolitics']::text[]
  )
);

create index live_news_surfaces_idx on public.live_news using gin (surfaces);
create index live_news_sort_idx on public.live_news (sort_order, created_at desc);

alter table public.live_news enable row level security;

create policy "Live news is public"
on public.live_news for select
to anon, authenticated
using (true);

create policy "Admins create live news"
on public.live_news for insert
to authenticated
with check (public.is_site_admin());

create policy "Admins update live news"
on public.live_news for update
to authenticated
using (public.is_site_admin())
with check (public.is_site_admin());

create policy "Admins delete live news"
on public.live_news for delete
to authenticated
using (public.is_site_admin());

grant select on public.live_news to anon, authenticated;
grant insert, update, delete on public.live_news to authenticated;

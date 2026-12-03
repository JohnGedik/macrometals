create or replace function public.is_site_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = 'john.gedik@gmail.com';
$$;

revoke all on function public.is_site_admin() from public;
grant execute on function public.is_site_admin() to authenticated;

alter table public.community_reports
  add column resolution text not null default 'pending'
    check (resolution in ('pending', 'dismissed', 'content_removed')),
  add column resolved_at timestamptz,
  add column resolved_by uuid references public.profiles (id) on delete set null;

create index community_reports_pending_idx
  on public.community_reports (created_at asc)
  where resolution = 'pending';

create policy "Admins read content reports"
on public.community_reports for select to authenticated
using (public.is_site_admin());

create policy "Admins resolve content reports"
on public.community_reports for update to authenticated
using (public.is_site_admin())
with check (public.is_site_admin());

grant select, update (resolution, resolved_at, resolved_by)
  on public.community_reports to authenticated;

create policy "Admins read all articles"
on public.articles for select to authenticated
using (public.is_site_admin());

create policy "Admins remove articles"
on public.articles for delete to authenticated
using (public.is_site_admin());

create policy "Admins remove discussions"
on public.discussion_posts for delete to authenticated
using (public.is_site_admin());

create policy "Admins remove discussion replies"
on public.discussion_replies for delete to authenticated
using (public.is_site_admin());

grant delete on public.articles, public.discussion_posts, public.discussion_replies
  to authenticated;

create or replace function public.enforce_daily_article_publish_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  publication_day date := (now() at time zone 'UTC')::date;
  counted boolean;
  next_count integer;
begin
  if new.published is not true
     or new.author_id is null
     or (tg_op = 'UPDATE' and old.published is true) then
    return new;
  end if;

  insert into public.article_publish_events (article_id, author_id, published_on)
  values (new.id, new.author_id, publication_day)
  on conflict (article_id, published_on) do nothing
  returning true into counted;

  if counted is not true then
    return new;
  end if;

  insert into public.article_publish_daily_counts (author_id, published_on, article_count)
  values (new.author_id, publication_day, 1)
  on conflict (author_id, published_on)
  do update set article_count = public.article_publish_daily_counts.article_count + 1
  where public.article_publish_daily_counts.article_count < 3
  returning article_count into next_count;

  if next_count is null then
    raise exception using
      errcode = 'P0001',
      message = 'DAILY_ARTICLE_PUBLISH_LIMIT';
  end if;

  return new;
end;
$$;

create table public.article_publish_daily_counts (
  author_id uuid not null references public.profiles (id) on delete cascade,
  published_on date not null,
  article_count integer not null check (article_count between 1 and 3),
  primary key (author_id, published_on)
);

create table public.article_publish_events (
  article_id uuid not null references public.articles (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  published_on date not null,
  primary key (article_id, published_on)
);

alter table public.article_publish_daily_counts enable row level security;
alter table public.article_publish_events enable row level security;

revoke all on public.article_publish_daily_counts, public.article_publish_events
  from anon, authenticated;

insert into public.article_publish_events (article_id, author_id, published_on)
select id, author_id, (published_at at time zone 'UTC')::date
from public.articles
where published is true
  and author_id is not null
  and (published_at at time zone 'UTC')::date = (now() at time zone 'UTC')::date
on conflict (article_id, published_on) do nothing;

insert into public.article_publish_daily_counts (author_id, published_on, article_count)
select author_id, published_on, least(count(*), 3)::integer
from public.article_publish_events
group by author_id, published_on
on conflict (author_id, published_on)
do update set article_count = excluded.article_count;

create trigger articles_daily_publish_limit
after insert or update of published on public.articles
for each row execute function public.enforce_daily_article_publish_limit();

create table public.commodity_quiz_results (
  user_id uuid not null references public.profiles (id) on delete cascade,
  quiz_date date not null,
  score smallint not null check (score between 0 and 3),
  completed_at timestamptz not null default now(),
  primary key (user_id, quiz_date)
);

create index commodity_quiz_results_date_score_idx
  on public.commodity_quiz_results (quiz_date desc, score desc);

alter table public.commodity_quiz_results enable row level security;

create policy "Users manage their own quiz results" on public.commodity_quiz_results
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create function public.get_commodity_quiz_leaderboard()
returns table (
  username text,
  display_name text,
  avatar_url text,
  points bigint,
  perfect_days bigint,
  active_streak bigint
)
language sql stable security definer set search_path = '' as $$
  with ranked as (
    select
      profile.id,
      profile.username,
      profile.display_name,
      profile.avatar_url,
      coalesce(sum(result.score), 0)::bigint as points,
      count(*) filter (where result.score = 3)::bigint as perfect_days
    from public.profiles profile
    join public.commodity_quiz_results result on result.user_id = profile.id
    where result.quiz_date >= current_date - 6
    group by profile.id
  ),
  streaks as (
    select
      ranked.id,
      coalesce((
        select count(*)
        from generate_series(0, 364) as day(day_offset)
        where exists (
          select 1
          from public.commodity_quiz_results result
          where result.user_id = ranked.id
            and result.quiz_date = current_date - day.day_offset
        )
        and (day.day_offset = 0 or not exists (
          select 1
          from generate_series(0, day.day_offset - 1) as gap(day_offset)
          where not exists (
            select 1
            from public.commodity_quiz_results result
            where result.user_id = ranked.id
              and result.quiz_date = current_date - gap.day_offset
          )
        ))
      ), 0)::bigint as active_streak
    from ranked
  )
  select ranked.username, ranked.display_name, ranked.avatar_url, ranked.points,
    ranked.perfect_days, streaks.active_streak
  from ranked
  join streaks using (id)
  order by ranked.points desc, ranked.perfect_days desc, streaks.active_streak desc, ranked.username
  limit 5;
$$;

revoke all on public.commodity_quiz_results from public, anon, authenticated;
grant select, insert, update, delete on public.commodity_quiz_results to authenticated;
revoke all on function public.get_commodity_quiz_leaderboard() from public;
grant execute on function public.get_commodity_quiz_leaderboard() to anon, authenticated;

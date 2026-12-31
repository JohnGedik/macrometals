create table public.usd_context_refresh_claims (
  job text not null check (job in ('fred', 'cftc')),
  release_day date not null,
  token uuid not null,
  status text not null check (status in ('running', 'completed', 'failed')),
  started_at timestamptz not null default clock_timestamp(),
  primary key (job, release_day)
);

alter table public.usd_context_refresh_claims enable row level security;
revoke all on public.usd_context_refresh_claims from public, anon, authenticated;

create function public.claim_usd_context_refresh(p_job text, p_day date, p_token uuid)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
begin
  if p_job not in ('fred', 'cftc') or p_day is null or p_token is null then
    raise exception 'Invalid USD refresh claim';
  end if;
  insert into public.usd_context_refresh_claims(job, release_day, token, status)
  values (p_job, p_day, p_token, 'running')
  on conflict (job, release_day) do update
    set token = excluded.token, status = 'running', started_at = clock_timestamp()
    where usd_context_refresh_claims.status = 'failed'
       or (usd_context_refresh_claims.status = 'running'
           and usd_context_refresh_claims.started_at < clock_timestamp() - interval '15 minutes');
  return found;
end;
$$;

create function public.finish_usd_context_refresh(p_job text, p_day date, p_token uuid, p_success boolean)
returns boolean language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
begin
  update public.usd_context_refresh_claims
     set status = case when p_success then 'completed' else 'failed' end
   where job = p_job and release_day = p_day and token = p_token and status = 'running';
  return found;
end;
$$;

create function public.prune_usd_context_data()
returns integer language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
declare
  cutoff timestamptz := clock_timestamp() - interval '5 years' + interval '7 days';
  removed integer;
begin
  delete from public.market_data_observations
   where series_id in ('usd-context:IRLTLT01USM156N', 'usd-context:IRLTLT01DEM156N',
                       'usd-context:CFTC-GPE5-46IF-098662-LEVERAGED-MONEY-NET')
     and observed_at < cutoff;
  get diagnostics removed = row_count;

  with retained as (
    select s.series_id, coalesce(
      jsonb_agg(item.value order by item.position) filter (
        where jsonb_typeof(item.value -> 'time') = 'number'
          and to_timestamp((item.value ->> 'time')::double precision) >= cutoff
      ), '[]'::jsonb
    ) as points
    from public.market_data_series s
    left join lateral jsonb_array_elements(s.state -> 'points') with ordinality item(value, position) on true
    where s.series_id in ('usd-context:IRLTLT01USM156N', 'usd-context:IRLTLT01DEM156N',
                          'usd-context:CFTC-GPE5-46IF-098662-LEVERAGED-MONEY-NET')
    group by s.series_id
  )
  update public.market_data_series s
     set state = (s.state - 'points' - 'current' - 'currentTime')
       || jsonb_build_object('points', retained.points)
       || case when jsonb_array_length(retained.points) > 0 then
         jsonb_build_object('current', retained.points -> -1 -> 'value',
                            'currentTime', retained.points -> -1 -> 'time')
         else '{}'::jsonb end,
         checksum = repeat('0', 64)
    from retained
   where s.series_id = retained.series_id
     and s.state -> 'points' is distinct from retained.points;

  delete from public.usd_context_refresh_claims
   where release_day < current_date - 30;
  return removed;
end;
$$;

revoke all on function public.claim_usd_context_refresh(text, date, uuid) from public, anon, authenticated;
revoke all on function public.finish_usd_context_refresh(text, date, uuid, boolean) from public, anon, authenticated;
revoke all on function public.prune_usd_context_data() from public, anon, authenticated;
grant execute on function public.claim_usd_context_refresh(text, date, uuid) to service_role;
grant execute on function public.finish_usd_context_refresh(text, date, uuid, boolean) to service_role;
grant execute on function public.prune_usd_context_data() to service_role;

create extension if not exists pg_cron;
select cron.schedule('prune-usd-context-data', '0 20 * * *', 'select public.prune_usd_context_data()');

notify pgrst, 'reload schema';

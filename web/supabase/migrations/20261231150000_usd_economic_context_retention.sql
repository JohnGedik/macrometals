create or replace function public.prune_usd_context_data()
returns integer language plpgsql security definer
set search_path = pg_catalog, public, pg_temp as $$
declare
  cutoff timestamptz := clock_timestamp() - interval '5 years' + interval '7 days';
  removed integer;
begin
  delete from public.market_data_observations
   where series_id like 'usd-context:%'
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
    where s.series_id like 'usd-context:%'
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

revoke all on function public.prune_usd_context_data() from public, anon, authenticated;
grant execute on function public.prune_usd_context_data() to service_role;
notify pgrst, 'reload schema';

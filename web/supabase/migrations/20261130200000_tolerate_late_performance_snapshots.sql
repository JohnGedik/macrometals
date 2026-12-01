create or replace function public.evaluate_model_performance(p_as_of date default (now() at time zone 'utc')::date)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  framework record;
  evaluated_count integer;
begin
  select version, neutral_band_percent into framework
  from public.performance_frameworks
  where active
  order by version desc
  limit 1;
  if framework.version is null then
    raise exception 'No active performance framework';
  end if;

  with candidates as (
    select
      snapshot.snapshot_id,
      snapshot.asset_price,
      snapshot.signal,
      (select future.asset_price
        from public.model_snapshots future
        join public.models future_model on future_model.model_id = future.model_id
        where future_model.metal = model.metal
          and future.snapshot_date between snapshot.snapshot_date + 7 and snapshot.snapshot_date + 10
          and future.snapshot_date <= p_as_of
          and future.asset_price is not null
        order by future.snapshot_date, future.snapshot_id
        limit 1) as price_7d,
      (select future.asset_price
        from public.model_snapshots future
        join public.models future_model on future_model.model_id = future.model_id
        where future_model.metal = model.metal
          and future.snapshot_date between snapshot.snapshot_date + 30 and snapshot.snapshot_date + 33
          and future.snapshot_date <= p_as_of
          and future.asset_price is not null
        order by future.snapshot_date, future.snapshot_id
        limit 1) as price_30d,
      (select future.asset_price
        from public.model_snapshots future
        join public.models future_model on future_model.model_id = future.model_id
        where future_model.metal = model.metal
          and future.snapshot_date between snapshot.snapshot_date + 90 and snapshot.snapshot_date + 93
          and future.snapshot_date <= p_as_of
          and future.asset_price is not null
        order by future.snapshot_date, future.snapshot_id
        limit 1) as price_90d,
      (select future.asset_price
        from public.model_snapshots future
        join public.models future_model on future_model.model_id = future.model_id
        where future_model.metal = model.metal
          and future.snapshot_date between snapshot.snapshot_date + 180 and snapshot.snapshot_date + 183
          and future.snapshot_date <= p_as_of
          and future.asset_price is not null
        order by future.snapshot_date, future.snapshot_id
        limit 1) as price_180d
    from public.model_snapshots snapshot
    join public.models model on model.model_id = snapshot.model_id
    where snapshot.snapshot_date <= p_as_of - 7
      and snapshot.asset_price is not null
      and snapshot.signal is not null
  ), returns as (
    select *,
      (price_7d / asset_price - 1) * 100 as return_7d,
      (price_30d / asset_price - 1) * 100 as return_30d,
      (price_90d / asset_price - 1) * 100 as return_90d,
      (price_180d / asset_price - 1) * 100 as return_180d
    from candidates
  ), accuracy as (
    select *,
      case when return_7d is null then null
        when signal in ('strong_bullish', 'bullish') then return_7d > 0
        when signal in ('strong_bearish', 'bearish') then return_7d < 0
        else return_7d between -framework.neutral_band_percent and framework.neutral_band_percent
      end as correct_7d,
      case when return_30d is null then null
        when signal in ('strong_bullish', 'bullish') then return_30d > 0
        when signal in ('strong_bearish', 'bearish') then return_30d < 0
        else return_30d between -framework.neutral_band_percent and framework.neutral_band_percent
      end as correct_30d,
      case when return_90d is null then null
        when signal in ('strong_bullish', 'bullish') then return_90d > 0
        when signal in ('strong_bearish', 'bearish') then return_90d < 0
        else return_90d between -framework.neutral_band_percent and framework.neutral_band_percent
      end as correct_90d,
      case when return_180d is null then null
        when signal in ('strong_bullish', 'bullish') then return_180d > 0
        when signal in ('strong_bearish', 'bearish') then return_180d < 0
        else return_180d between -framework.neutral_band_percent and framework.neutral_band_percent
      end as correct_180d
    from returns
  )
  insert into public.model_performance (
    snapshot_id,
    return_7d, return_30d, return_90d, return_180d,
    prediction_correct_7d, prediction_correct_30d, prediction_correct_90d, prediction_correct_180d,
    accuracy_framework_version, neutral_band_percent, calculated_at
  )
  select
    calculation.snapshot_id,
    calculation.return_7d, calculation.return_30d, calculation.return_90d, calculation.return_180d,
    calculation.correct_7d, calculation.correct_30d, calculation.correct_90d, calculation.correct_180d,
    framework.version, framework.neutral_band_percent, now()
  from accuracy calculation
  left join public.model_performance existing on existing.snapshot_id = calculation.snapshot_id
  where (
      calculation.return_7d is not null
      or calculation.return_30d is not null
      or calculation.return_90d is not null
      or calculation.return_180d is not null
    ) and (
      calculation.return_7d is not null and existing.return_7d is null
      or calculation.return_30d is not null and existing.return_30d is null
      or calculation.return_90d is not null and existing.return_90d is null
      or calculation.return_180d is not null and existing.return_180d is null
    )
  on conflict (snapshot_id) do update set
    return_7d = coalesce(model_performance.return_7d, excluded.return_7d),
    return_30d = coalesce(model_performance.return_30d, excluded.return_30d),
    return_90d = coalesce(model_performance.return_90d, excluded.return_90d),
    return_180d = coalesce(model_performance.return_180d, excluded.return_180d),
    prediction_correct_7d = coalesce(model_performance.prediction_correct_7d, excluded.prediction_correct_7d),
    prediction_correct_30d = coalesce(model_performance.prediction_correct_30d, excluded.prediction_correct_30d),
    prediction_correct_90d = coalesce(model_performance.prediction_correct_90d, excluded.prediction_correct_90d),
    prediction_correct_180d = coalesce(model_performance.prediction_correct_180d, excluded.prediction_correct_180d),
    calculated_at = now();
  get diagnostics evaluated_count = row_count;
  return evaluated_count;
end;
$$;

revoke all on function public.evaluate_model_performance(date) from public, anon, authenticated;
grant execute on function public.evaluate_model_performance(date) to service_role;

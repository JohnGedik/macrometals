create or replace function public.valid_metal_model_weights(commodity text, version integer, weights jsonb)
returns boolean language plpgsql immutable set search_path = '' as $$
declare
  indicators text[];
  item jsonb;
  weight numeric;
  total integer := 0;
  count_keys integer := 0;
begin
  if version <> 1 or jsonb_typeof(weights) is distinct from 'object' then return false; end if;
  indicators := case commodity
    when 'gold' then array['real-rates', 'gold-seasonality', 'dxy', 'central-bank-purchases', 'etf-holdings', 'breakeven', 'm2', 'geopolitical-risk', 'cot-positioning']
    when 'silver' then array['real-rates', 'dxy', 'industrial-demand', 'solar-demand', 'etf-holdings', 'mine-supply', 'breakeven', 'cot-positioning', 'silver-seasonality']
    when 'copper' then array['industrial-demand', 'china-pmi', 'exchange-inventories', 'mine-supply', 'dxy', 'real-rates', 'cot-positioning']
    when 'oil' then array['global-demand', 'global-supply', 'commercial-inventories', 'spare-capacity', 'refinery-runs', 'dxy', 'geopolitical-risk', 'cot-positioning']
  end;
  if indicators is null or not weights ?& indicators then return false; end if;
  for item in select value from jsonb_each(weights) loop
    if jsonb_typeof(item) <> 'number' then return false; end if;
    weight := (item #>> '{}')::numeric;
    if weight < 0 or weight > 100 or weight <> trunc(weight) then return false; end if;
    total := total + weight::integer;
    count_keys := count_keys + 1;
    if total > 100 or count_keys > cardinality(indicators) then return false; end if;
  end loop;
  return total = 100 and count_keys = cardinality(indicators);
end;
$$;

update public.metal_models
set weights = weights || '{"silver-seasonality":0}'::jsonb
where commodity = 'silver' and not (weights ? 'silver-seasonality');

update public.metal_models
set weights = jsonb_set(weights - 'energy-transition-demand', '{industrial-demand}',
  to_jsonb((weights ->> 'industrial-demand')::integer + (weights ->> 'energy-transition-demand')::integer))
where commodity = 'copper' and weights ? 'energy-transition-demand';

do $$
begin
  if exists (select 1 from public.metal_models
    where not public.valid_metal_model_weights(commodity, definition_version, weights)) then
    raise exception 'Existing personal models do not match the current indicator definitions';
  end if;
end;
$$;

create function public.sync_system_performance_model(p_model_id uuid, p_weights jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_version integer;
begin
  if jsonb_typeof(p_weights) <> 'object' or p_weights = '{}'::jsonb then
    raise exception 'Invalid system model weights';
  end if;
  update public.models
  set indicator_weights = p_weights,
      model_version = model_version + 1,
      updated_at = now()
  where model_id = p_model_id and user_id is null and active
    and model_id = case metal
      when 'gold' then '00000000-0000-4000-8000-000000000001'::uuid
      when 'silver' then '00000000-0000-4000-8000-000000000002'::uuid
      when 'copper' then '00000000-0000-4000-8000-000000000003'::uuid
      when 'oil' then '00000000-0000-4000-8000-000000000004'::uuid
    end
    and indicator_weights is distinct from p_weights
  returning model_version into current_version;
  if current_version is null then
    select model_version into current_version from public.models
    where model_id = p_model_id and user_id is null and active
      and model_id = case metal
        when 'gold' then '00000000-0000-4000-8000-000000000001'::uuid
        when 'silver' then '00000000-0000-4000-8000-000000000002'::uuid
        when 'copper' then '00000000-0000-4000-8000-000000000003'::uuid
        when 'oil' then '00000000-0000-4000-8000-000000000004'::uuid
      end;
  end if;
  if current_version is null then
    raise exception 'Active system model not found';
  end if;
  return current_version;
end;
$$;

revoke all on function public.sync_system_performance_model(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.sync_system_performance_model(uuid, jsonb) to service_role;

create table public.model_performance_job_runs (
  id uuid primary key default gen_random_uuid(),
  snapshot_date date not null,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  status text not null default 'running' check (status in ('running', 'succeeded', 'failed')),
  system_results jsonb not null default '[]'::jsonb,
  snapshot_failures integer,
  evaluations_updated integer
);
create index model_performance_job_runs_started_idx on public.model_performance_job_runs (started_at desc);
alter table public.model_performance_job_runs enable row level security;
revoke all on public.model_performance_job_runs from public, anon, authenticated;
grant select, insert, update on public.model_performance_job_runs to service_role;

create view public.model_performance_details
with (security_barrier = true, security_invoker = true) as
with evaluations as (
  select s.model_id, s.snapshot_date, h.horizon_days, h.forward_return, p.neutral_band_percent
  from public.model_snapshots s
  join public.model_performance p on p.snapshot_id = s.snapshot_id
  cross join lateral (values
    (7, p.return_7d), (30, p.return_30d), (90, p.return_90d), (180, p.return_180d)
  ) h(horizon_days, forward_return)
  where h.forward_return is not null
)
select model_id, horizon_days,
  min(snapshot_date) as first_prediction_date,
  max(snapshot_date) as last_prediction_date,
  100.0 * count(*) filter (
    where forward_return between -neutral_band_percent and neutral_band_percent
  ) / count(*) as neutral_accuracy_percentage
from evaluations
group by model_id, horizon_days;

create view public.model_performance_progress
with (security_barrier = true, security_invoker = true) as
select model_id,
  min(snapshot_date) filter (where signal is not null and asset_price is not null) as first_valid_snapshot,
  max(snapshot_date) filter (where signal is not null and asset_price is not null) as last_valid_snapshot
from public.model_snapshots
group by model_id;

create view public.model_performance_pending_7d
with (security_barrier = true, security_invoker = true) as
select s.model_id, s.snapshot_date
from public.model_snapshots s
join public.models m on m.model_id = s.model_id and m.active and m.user_id is null
  and m.model_id = case m.metal
    when 'gold' then '00000000-0000-4000-8000-000000000001'::uuid
    when 'silver' then '00000000-0000-4000-8000-000000000002'::uuid
    when 'copper' then '00000000-0000-4000-8000-000000000003'::uuid
    when 'oil' then '00000000-0000-4000-8000-000000000004'::uuid
  end
left join public.model_performance p on p.snapshot_id = s.snapshot_id
where s.asset_price is not null and s.signal is not null and p.return_7d is null
  and s.snapshot_date between (now() at time zone 'utc')::date - 14 and (now() at time zone 'utc')::date - 7
  and (
    s.snapshot_date < (now() at time zone 'utc')::date - 10
    or exists (
      select 1 from public.model_snapshots future
      join public.models fm on fm.model_id = future.model_id and fm.metal = m.metal
      where future.snapshot_date between s.snapshot_date + 7 and s.snapshot_date + 10
        and future.snapshot_date <= (now() at time zone 'utc')::date
        and future.asset_price is not null
    )
  );

revoke all on public.model_performance_details, public.model_performance_progress,
  public.model_performance_pending_7d from public, anon, authenticated;
grant select on public.model_performance_details, public.model_performance_progress,
  public.model_performance_pending_7d to service_role;

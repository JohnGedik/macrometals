create table public.market_data_series (
  series_id text primary key,
  provider text not null,
  frequency text not null,
  unit text not null,
  source_url text,
  state jsonb not null check (jsonb_typeof(state) = 'object'),
  checksum text not null check (checksum ~ '^[0-9a-f]{64}$'),
  refreshed_at timestamptz not null default clock_timestamp(),
  created_at timestamptz not null default clock_timestamp()
);

create table public.market_data_observations (
  series_id text not null references public.market_data_series(series_id) on delete restrict,
  observed_at timestamptz not null,
  value double precision not null,
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  retrieved_at timestamptz,
  updated_at timestamptz not null default clock_timestamp(),
  primary key (series_id, observed_at)
);

create index market_data_series_refreshed_idx
  on public.market_data_series(refreshed_at desc);
create index market_data_observations_time_idx
  on public.market_data_observations(series_id, observed_at desc);

alter table public.market_data_series enable row level security;
alter table public.market_data_observations enable row level security;
revoke all on public.market_data_series, public.market_data_observations from public, anon, authenticated;
grant select, insert, update on public.market_data_series, public.market_data_observations to service_role;

create function public.capture_market_data_series(
  p_series_id text,
  p_provider text,
  p_frequency text,
  p_unit text,
  p_source_url text,
  p_state jsonb,
  p_checksum text,
  p_observations jsonb
) returns integer
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  observation_count integer;
begin
  if p_series_id is null or btrim(p_series_id) = ''
      or p_provider is null or btrim(p_provider) = ''
      or p_frequency not in ('daily', 'weekly', 'monthly', 'annual', 'derived')
      or p_unit is null
      or jsonb_typeof(p_state) <> 'object'
      or p_checksum !~ '^[0-9a-f]{64}$'
      or jsonb_typeof(p_observations) <> 'array' then
    raise exception 'Invalid market data series';
  end if;

  insert into public.market_data_series (
    series_id, provider, frequency, unit, source_url, state, checksum, refreshed_at
  ) values (
    p_series_id, p_provider, p_frequency, p_unit, p_source_url, p_state, p_checksum, clock_timestamp()
  )
  on conflict (series_id) do update set
    provider = excluded.provider,
    frequency = excluded.frequency,
    unit = excluded.unit,
    source_url = excluded.source_url,
    state = case
      when market_data_series.checksum = excluded.checksum then market_data_series.state
      else excluded.state
    end,
    checksum = excluded.checksum,
    refreshed_at = case
      when market_data_series.checksum = excluded.checksum
        then market_data_series.refreshed_at
      else excluded.refreshed_at
    end;

  insert into public.market_data_observations (
    series_id, observed_at, value, payload, retrieved_at, updated_at
  )
  select
    p_series_id,
    to_timestamp((item.value ->> 'time')::double precision),
    (item.value ->> 'value')::double precision,
    item.value,
    case
      when item.value #>> '{provenance,retrievedAt}' ~ '^[0-9]+([.][0-9]+)?$'
        then to_timestamp((item.value #>> '{provenance,retrievedAt}')::double precision)
      else null
    end,
    clock_timestamp()
  from jsonb_array_elements(p_observations) with ordinality item(value, position)
  where item.value ? 'time'
    and item.value ? 'value'
    and jsonb_typeof(item.value) = 'object'
  on conflict (series_id, observed_at) do update set
    value = excluded.value,
    payload = excluded.payload,
    retrieved_at = excluded.retrieved_at,
    updated_at = excluded.updated_at
  where market_data_observations.value is distinct from excluded.value
    or (market_data_observations.payload - 'provenance')
      is distinct from (excluded.payload - 'provenance')
    or ((market_data_observations.payload -> 'provenance') - 'retrievedAt')
      is distinct from ((excluded.payload -> 'provenance') - 'retrievedAt');

  get diagnostics observation_count = row_count;
  return observation_count;
end;
$$;

revoke all on function public.capture_market_data_series(text, text, text, text, text, jsonb, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.capture_market_data_series(text, text, text, text, text, jsonb, text, jsonb)
  to service_role;

notify pgrst, 'reload schema';

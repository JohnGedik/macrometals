create or replace function public.capture_model_snapshot(
  p_model_id uuid,
  p_snapshot_date date,
  p_model_version integer,
  p_scoring_engine_version text,
  p_score numeric,
  p_signal text,
  p_asset_price numeric,
  p_weights_used jsonb,
  p_contributions jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  snapshot uuid;
  contribution_count integer;
begin
  if not exists (select 1 from public.models where model_id = p_model_id and active) then
    raise exception 'Model is not active';
  end if;
  if p_snapshot_date > (now() at time zone 'utc')::date or jsonb_typeof(p_weights_used) <> 'object'
      or jsonb_typeof(p_contributions) <> 'array' then
    raise exception 'Invalid model snapshot';
  end if;
  if p_signal is not null and p_signal not in ('strong_bullish', 'bullish', 'neutral', 'bearish', 'strong_bearish') then
    raise exception 'Invalid model signal';
  end if;

  insert into public.model_snapshots (
    model_id, snapshot_date, model_version, scoring_engine_version, score, signal, asset_price, weights_used
  ) values (
    p_model_id, p_snapshot_date, p_model_version, p_scoring_engine_version, p_score, p_signal, p_asset_price, p_weights_used
  )
  on conflict (model_id, snapshot_date) do nothing
  returning snapshot_id into snapshot;

  if snapshot is null then
    select snapshot_id into snapshot
    from public.model_snapshots
    where model_id = p_model_id and snapshot_date = p_snapshot_date;
    return jsonb_build_object('snapshot_id', snapshot, 'created', false);
  end if;

  insert into public.snapshot_indicator_contributions (
    snapshot_id, indicator_name, indicator_weight, indicator_value,
    normalized_indicator_score, contribution_to_model_score
  )
  select
    snapshot,
    contribution.indicator_name,
    contribution.indicator_weight,
    contribution.indicator_value,
    contribution.normalized_indicator_score,
    contribution.contribution_to_model_score
  from jsonb_to_recordset(p_contributions) as contribution(
    indicator_name text,
    indicator_weight numeric,
    indicator_value numeric,
    normalized_indicator_score numeric,
    contribution_to_model_score numeric
  );
  get diagnostics contribution_count = row_count;

  if contribution_count = 0 or contribution_count <> jsonb_array_length(p_contributions)
      or contribution_count <> (select count(*) from jsonb_object_keys(p_weights_used)) then
    raise exception 'Snapshot contributions do not match the indicator weights';
  end if;

  return jsonb_build_object('snapshot_id', snapshot, 'created', true);
end;
$$;

revoke all on function public.capture_model_snapshot(uuid, date, integer, text, numeric, text, numeric, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.capture_model_snapshot(uuid, date, integer, text, numeric, text, numeric, jsonb, jsonb)
  to service_role;

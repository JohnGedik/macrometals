-- Run against an isolated Supabase database after applying migrations.
begin;

grant delete on public.snapshot_indicator_contributions to service_role;
set local role service_role;

do $$
declare
  model uuid := '00000000-0000-4000-8000-000000000001';
  past_date date := (now() at time zone 'utc')::date - 7;
  today date := (now() at time zone 'utc')::date;
  late_past_date date := (now() at time zone 'utc')::date - 10;
  late_future_date date := (now() at time zone 'utc')::date - 1;
  first_result jsonb;
  retry_result jsonb;
  contribution jsonb := '[{
    "indicator_name":"real-rates",
    "indicator_weight":100,
    "indicator_value":1.5,
    "normalized_indicator_score":50,
    "contribution_to_model_score":0
  }]';
  past_snapshot uuid;
  original_version integer;
begin
  first_result := public.capture_model_snapshot(
    model, past_date, 1, '1.0.0', 50, 'neutral', 100, '{"real-rates":100}', contribution
  );
  retry_result := public.capture_model_snapshot(
    model, past_date, 2, 'different-version', 100, 'strong_bullish', 200,
    '{"real-rates":100}', contribution
  );
  if not (first_result ->> 'created')::boolean or (retry_result ->> 'created')::boolean then
    raise exception 'Snapshot retry changed or replaced the daily observation';
  end if;
  past_snapshot := (first_result ->> 'snapshot_id')::uuid;
  if not exists (
    select 1 from public.model_snapshots
    where snapshot_id = past_snapshot and score = 50 and asset_price = 100 and model_version = 1
  ) or (select count(*) from public.model_snapshots where model_id = model and snapshot_date = past_date) <> 1 then
    raise exception 'Snapshot is not append-only and idempotent';
  end if;

  perform public.capture_model_snapshot(
    model, today, 1, '1.0.0', 50, 'neutral', 101, '{"real-rates":100}', contribution
  );
  if not exists (select 1 from public.model_performance_pending_7d where model_id = model and snapshot_date = past_date) then
    raise exception 'An evaluable 7-day snapshot should be reported as pending';
  end if;
  if public.evaluate_model_performance(today) <> 1 then
    raise exception 'Expected one newly evaluated snapshot';
  end if;
  if public.evaluate_model_performance(today) <> 0 then
    raise exception 'Idempotent evaluation changed an existing performance row';
  end if;
  if exists (select 1 from public.model_performance_pending_7d where model_id = model and snapshot_date = past_date) then
    raise exception 'An evaluated snapshot should no longer be pending';
  end if;
  if not exists (
    select 1 from public.model_performance
    where snapshot_id = past_snapshot
      and return_7d = 1
      and prediction_correct_7d = true
      and return_30d is null
  ) then
    raise exception 'Neutral 7-day performance did not use the configured band';
  end if;
  if not exists (
    select 1 from public.model_performance_metrics
    where model_id = model and horizon_days = 7
      and total_predictions = 1 and correct_predictions = 1 and accuracy_percentage = 100
      and average_forward_return = 1
  ) then
    raise exception 'Performance metrics did not aggregate evaluated observations';
  end if;
  if not exists (
    select 1 from public.model_performance_details
    where model_id = model and horizon_days = 7 and neutral_accuracy_percentage = 100
      and first_prediction_date = past_date and last_prediction_date = past_date
  ) then
    raise exception 'Neutral benchmark or evaluated date range is incorrect';
  end if;

  first_result := public.capture_model_snapshot(
    '00000000-0000-4000-8000-000000000002', late_past_date, 1, '1.0.0', 50,
    'neutral', 100, '{"real-rates":100}', contribution
  );
  perform public.capture_model_snapshot(
    '00000000-0000-4000-8000-000000000002', late_future_date, 1, '1.0.0', 50,
    'neutral', 101, '{"real-rates":100}', contribution
  );
  if public.evaluate_model_performance(today) <> 1 then
    raise exception 'Expected a late 7-day observation to be evaluated';
  end if;
  if not exists (
    select 1 from public.model_performance
    where snapshot_id = (first_result ->> 'snapshot_id')::uuid
      and return_7d = 1
      and prediction_correct_7d = true
  ) then
    raise exception 'Late 7-day observation was not used for performance';
  end if;

  first_result := public.capture_model_snapshot(
    '00000000-0000-4000-8000-000000000003', past_date, 1, '1.0.0', 65,
    'bullish', 100, '{"real-rates":100}', contribution
  );
  perform public.capture_model_snapshot(
    '00000000-0000-4000-8000-000000000003', today, 1, '1.0.0', 65,
    'bullish', 103, '{"real-rates":100}', contribution
  );
  if public.evaluate_model_performance(today) <> 1 then
    raise exception 'Expected the bullish prediction to be evaluated';
  end if;
  if not exists (
    select 1 from public.model_performance_details
    where model_id = '00000000-0000-4000-8000-000000000003' and horizon_days = 7
      and neutral_accuracy_percentage = 0
  ) then
    raise exception 'Neutral benchmark should not count a return outside its band';
  end if;

  perform public.capture_model_snapshot(
    model, today - 8, 1, '1.0.0', 65, 'bullish', 100, '{"real-rates":100}', contribution
  );
  perform public.capture_model_snapshot(
    model, today - 1, 1, '1.0.0', 65, 'bullish', 103, '{"real-rates":100}', contribution
  );
  if public.evaluate_model_performance(today) <> 1 then
    raise exception 'Expected the second gold prediction to be evaluated';
  end if;
  if not exists (
    select 1 from public.model_performance_details d
    join public.model_performance_metrics m on m.model_id = d.model_id and m.horizon_days = d.horizon_days
    where d.model_id = model and d.horizon_days = 7 and m.total_predictions = 2
      and m.accuracy_percentage = 100 and d.neutral_accuracy_percentage = 50
      and d.first_prediction_date = today - 8 and d.last_prediction_date = today - 7
  ) then
    raise exception 'Neutral benchmark must use the same evaluated predictions as model accuracy';
  end if;

  select model_version into original_version from public.models where model_id = model;
  if public.sync_system_performance_model(model, '{"real-rates":100}') <> original_version + 1
      or public.sync_system_performance_model(model, '{"real-rates":100}') <> original_version + 1 then
    raise exception 'System model synchronization is not versioned and idempotent';
  end if;
  perform public.capture_model_snapshot(
    '00000000-0000-4000-8000-000000000004', today - 11, 1, '1.0.0', 50,
    'neutral', 100, '{"real-rates":100}', contribution
  );
  if not exists (select 1 from public.model_performance_pending_7d
    where model_id = '00000000-0000-4000-8000-000000000004' and snapshot_date = today - 11) then
    raise exception 'An expired 7-day observation with no outcome should be reported';
  end if;

  begin
    update public.model_snapshots set score = 51 where snapshot_id = past_snapshot;
    raise exception 'Updated append-only model snapshot';
  exception when raise_exception then
    if sqlerrm = 'Updated append-only model snapshot' then raise; end if;
  end;

  begin
    delete from public.snapshot_indicator_contributions where snapshot_id = past_snapshot;
    raise exception 'Deleted append-only indicator contribution';
  exception when raise_exception then
    if sqlerrm = 'Deleted append-only indicator contribution' then raise; end if;
  end;
end;
$$;

rollback;

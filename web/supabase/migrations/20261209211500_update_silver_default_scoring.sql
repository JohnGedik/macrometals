update public.models
set
  indicator_weights = jsonb_build_object(
    'real-rates', 20,
    'dxy', 15,
    'industrial-demand', 30,
    'solar-demand', 0,
    'etf-holdings', 10,
    'mine-supply', 10,
    'breakeven', 5,
    'cot-positioning', 10
  ),
  model_version = model_version + 1,
  updated_at = now()
where model_id = '00000000-0000-4000-8000-000000000002'
  and user_id is null;

comment on column public.model_snapshots.scoring_engine_version is
  'Version of the immutable scoring rules used to capture the snapshot; 2.0.0 adds annual age decay and capped signed COT level inputs.';

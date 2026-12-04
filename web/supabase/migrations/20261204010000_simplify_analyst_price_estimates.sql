alter table public.analyst_price_estimates
  drop column if exists source_url,
  drop column if exists published_at,
  drop constraint if exists analyst_price_estimates_analyst_check,
  drop constraint if exists analyst_price_estimates_price_estimate_check,
  drop constraint if exists analyst_price_estimates_time_frame_check,
  drop constraint if exists analyst_price_estimates_sort_order_check;

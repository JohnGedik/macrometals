create table public.analyst_price_estimates (
  id uuid primary key default gen_random_uuid(),
  commodity text not null check (commodity in ('gold', 'silver', 'copper', 'oil')),
  analyst text not null,
  price_estimate text not null,
  time_frame text not null,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create index analyst_price_estimates_commodity_idx
  on public.analyst_price_estimates (commodity, sort_order, analyst);

alter table public.analyst_price_estimates enable row level security;

create policy "Analyst estimates are public"
on public.analyst_price_estimates for select
to anon, authenticated
using (true);

create policy "Admins create analyst estimates"
on public.analyst_price_estimates for insert
to authenticated
with check (public.is_site_admin());

create policy "Admins update analyst estimates"
on public.analyst_price_estimates for update
to authenticated
using (public.is_site_admin())
with check (public.is_site_admin());

create policy "Admins delete analyst estimates"
on public.analyst_price_estimates for delete
to authenticated
using (public.is_site_admin());

grant select on public.analyst_price_estimates to anon, authenticated;
grant insert, update, delete on public.analyst_price_estimates to authenticated;

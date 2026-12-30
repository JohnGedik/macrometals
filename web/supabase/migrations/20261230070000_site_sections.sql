create table public.site_sections (
  key text primary key,
  content_markdown text not null default '',
  content_markdown_tr text not null default '',
  content_markdown_es text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.site_sections enable row level security;

create policy "Site sections are public"
on public.site_sections for select
to anon, authenticated
using (true);

create policy "Admins create site sections"
on public.site_sections for insert
to authenticated
with check (public.is_site_admin());

create policy "Admins update site sections"
on public.site_sections for update
to authenticated
using (public.is_site_admin())
with check (public.is_site_admin());

grant select on public.site_sections to anon, authenticated;
grant insert, update, delete on public.site_sections to authenticated;

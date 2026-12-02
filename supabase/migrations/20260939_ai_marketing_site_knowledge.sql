-- AI Marketing Agent site knowledge: cached crawl summary of the public site, written by the
-- ai-marketing-agent Edge Function (service role). Service-role only; no public access.
create table if not exists public.marketing_site_knowledge (
  id boolean primary key default true check (id),
  summary text not null,
  pages jsonb not null default '[]'::jsonb,
  page_count integer not null default 0,
  source_url text,
  model text,
  screenshots jsonb not null default '{}'::jsonb,
  generated_at timestamptz not null default now()
);

alter table public.marketing_site_knowledge add column if not exists screenshots jsonb not null default '{}'::jsonb;

alter table public.marketing_site_knowledge enable row level security;

drop policy if exists "service role manages site knowledge" on public.marketing_site_knowledge;
create policy "service role manages site knowledge"
  on public.marketing_site_knowledge
  for all
  using (auth.role() = 'service_role')
  with check (auth.role() = 'service_role');

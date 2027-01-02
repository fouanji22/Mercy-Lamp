-- Chapters fetched from API.Bible, kept so each one is not fetched again for every reader.
-- Only the "bibles" Edge Function can read or write this table. It refreshes rows after 14 days.
create table if not exists public.bible_cache (
  key text primary key,
  value jsonb not null,
  saved_at timestamptz not null default now()
);
alter table public.bible_cache enable row level security;
revoke all on public.bible_cache from anon, authenticated;
grant select, insert, update, delete on public.bible_cache to service_role;

-- SermonForge: accounts, saved sermons, highlights and notes.
-- Run once in the Supabase dashboard: SQL Editor > New query > paste > Run.
-- Row Level Security makes every row private to the person who owns it.

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '',
  role text not null default 'Pastor',
  church text not null default '',
  favourite_version text not null default 'kjv',
  created_at timestamptz not null default now()
);

create table if not exists public.sermons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  topic text not null,
  title text not null,
  version text not null default 'kjv',
  body jsonb not null,               -- the full outline as returned by the sermon builder
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists sermons_user_created on public.sermons (user_id, created_at desc);

create table if not exists public.highlights (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  version text not null,
  book smallint not null check (book between 0 and 65),
  chapter smallint not null check (chapter > 0),
  verse smallint not null check (verse > 0),
  color text not null default 'yellow',
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, version, book, chapter, verse)
);

-- Counts sermons per person per day, so the server can enforce the daily limit.
create table if not exists public.sermon_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null default current_date,
  count integer not null default 0,
  primary key (user_id, day)
);

alter table public.profiles enable row level security;
alter table public.sermons enable row level security;
alter table public.highlights enable row level security;
alter table public.sermon_usage enable row level security;

create policy "own profile" on public.profiles for all
  using (auth.uid() = id) with check (auth.uid() = id);
create policy "own sermons" on public.sermons for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own highlights" on public.highlights for all
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
-- People may read their own usage; only the server (service role) writes it.
create policy "read own usage" on public.sermon_usage for select
  using (auth.uid() = user_id);

-- Create an empty profile whenever someone signs up.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

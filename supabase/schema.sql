-- LIFE RPG cloud schema. Run in a new Supabase project's SQL Editor.
-- Client applications must use only the project's anon/publishable key.
-- Never put the service_role key in browser code.

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default 'Игрок',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_data (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  collection text not null check (collection in (
    'profile', 'quests', 'transactions', 'entries', 'goals',
    'activity', 'achievements', 'calendar_events', 'activity_ledger',
    'quest_history', 'settings'
  )),
  record_id text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  unique (user_id, collection, record_id)
);

create index if not exists user_data_owner_collection_idx
  on public.user_data (user_id, collection);

alter table public.profiles enable row level security;
alter table public.user_data enable row level security;

drop policy if exists "Users can read own profile" on public.profiles;
create policy "Users can read own profile" on public.profiles
  for select using (auth.uid() = id);
drop policy if exists "Users can insert own profile" on public.profiles;
create policy "Users can insert own profile" on public.profiles
  for insert with check (auth.uid() = id);
drop policy if exists "Users can update own profile" on public.profiles;
create policy "Users can update own profile" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

drop policy if exists "Users can read own data" on public.user_data;
create policy "Users can read own data" on public.user_data
  for select using (auth.uid() = user_id);
drop policy if exists "Users can insert own data" on public.user_data;
create policy "Users can insert own data" on public.user_data
  for insert with check (auth.uid() = user_id);
drop policy if exists "Users can update own data" on public.user_data;
create policy "Users can update own data" on public.user_data
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "Users can delete own data" on public.user_data;
create policy "Users can delete own data" on public.user_data
  for delete using (auth.uid() = user_id);

create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();
drop trigger if exists user_data_set_updated_at on public.user_data;
create trigger user_data_set_updated_at before update on public.user_data
for each row execute function public.set_updated_at();

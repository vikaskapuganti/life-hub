-- Life Hub - run this once in Supabase > SQL Editor
-- One private row per user. Only the logged-in owner can read or write it.

create table if not exists public.life_hub (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.life_hub enable row level security;

drop policy if exists "Owner can read" on public.life_hub;
drop policy if exists "Owner can insert" on public.life_hub;
drop policy if exists "Owner can update" on public.life_hub;

create policy "Owner can read" on public.life_hub
  for select using (auth.uid() = user_id);

create policy "Owner can insert" on public.life_hub
  for insert with check (auth.uid() = user_id);

create policy "Owner can update" on public.life_hub
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);

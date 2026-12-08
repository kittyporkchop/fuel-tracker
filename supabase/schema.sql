-- Fuel: database schema for Supabase (run once in the SQL editor).
-- Every table uses row-level security: each person sees only their own data,
-- plus the data of anyone who has shared with them (for partner accountability).

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  display_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.goals (
  user_id uuid primary key references auth.users on delete cascade,
  calories integer not null default 1800,
  protein integer not null default 120,
  carbs integer not null default 180,
  fat integer not null default 60,
  fiber integer not null default 28,
  updated_at timestamptz not null default now()
);

create table if not exists public.entries (
  id uuid primary key,
  user_id uuid not null references auth.users on delete cascade,
  date date not null,
  meal text not null check (meal in ('breakfast', 'lunch', 'dinner', 'snack')),
  title text,
  items jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index if not exists entries_user_date on public.entries (user_id, date);

-- owner_id lets viewer_id see their log and goals (read-only).
create table if not exists public.shares (
  owner_id uuid not null references auth.users on delete cascade,
  viewer_id uuid not null references auth.users on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, viewer_id)
);

alter table public.profiles enable row level security;
alter table public.goals enable row level security;
alter table public.entries enable row level security;
alter table public.shares enable row level security;

create or replace function public.can_view(owner uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select owner = auth.uid()
      or exists (select 1 from public.shares s where s.owner_id = owner and s.viewer_id = auth.uid());
$$;

-- profiles
drop policy if exists "profiles read" on public.profiles;
create policy "profiles read" on public.profiles for select using (public.can_view(id));
drop policy if exists "profiles write own" on public.profiles;
create policy "profiles write own" on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());

-- goals
drop policy if exists "goals read" on public.goals;
create policy "goals read" on public.goals for select using (public.can_view(user_id));
drop policy if exists "goals write own" on public.goals;
create policy "goals write own" on public.goals for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- entries
drop policy if exists "entries read" on public.entries;
create policy "entries read" on public.entries for select using (public.can_view(user_id));
drop policy if exists "entries write own" on public.entries;
create policy "entries write own" on public.entries for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- shares: you manage who can see your data; you can see shares that involve you.
drop policy if exists "shares read" on public.shares;
create policy "shares read" on public.shares for select using (owner_id = auth.uid() or viewer_id = auth.uid());
drop policy if exists "shares write own" on public.shares;
create policy "shares write own" on public.shares for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Nest : table INDEPENDANTE de Bloom. Aucune modification des tables Bloom.
-- À exécuter une seule fois dans l'éditeur SQL du projet Supabase déjà utilisé par Bloom.
create table if not exists public.nest_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  revision bigint not null default 1 check (revision >= 1),
  data jsonb not null check (jsonb_typeof(data) = 'object'),
  updated_at timestamptz not null default now()
);
alter table public.nest_data enable row level security;
alter table public.nest_data force row level security;
revoke all on table public.nest_data from anon, public;
grant select, insert, update on table public.nest_data to authenticated;
drop policy if exists nest_read_own on public.nest_data;
drop policy if exists nest_insert_own on public.nest_data;
drop policy if exists nest_update_own on public.nest_data;
create policy nest_read_own on public.nest_data for select to authenticated
  using (auth.uid() = user_id);
create policy nest_insert_own on public.nest_data for insert to authenticated
  with check (auth.uid() = user_id);
create policy nest_update_own on public.nest_data for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

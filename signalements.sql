-- QROCrine : signalements d'erreurs, favoris et notes personnelles
-- À coller dans Supabase → SQL Editor → Run. On peut le relancer sans risque.

-- 1. Favoris et notes personnelles (chacun ne voit que les siens)
create table if not exists public.notes (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_id    text not null,
  fav        boolean not null default false,
  body       text not null default '',
  updated_at timestamptz not null default now(),
  primary key (user_id, item_id)
);
alter table public.notes enable row level security;
drop policy if exists "lire ses notes"      on public.notes;
drop policy if exists "ajouter ses notes"   on public.notes;
drop policy if exists "modifier ses notes"  on public.notes;
drop policy if exists "effacer ses notes"   on public.notes;
create policy "lire ses notes"      on public.notes for select using (auth.uid() = user_id);
create policy "ajouter ses notes"   on public.notes for insert with check (auth.uid() = user_id);
create policy "modifier ses notes"  on public.notes for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "effacer ses notes"   on public.notes for delete using (auth.uid() = user_id);
grant select, insert, update, delete on public.notes to authenticated;

-- 2. Administratrice du site (seule à lire les signalements)
create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.admins enable row level security;
drop policy if exists "se reconnaître administratrice" on public.admins;
create policy "se reconnaître administratrice" on public.admins for select using (auth.uid() = user_id);
grant select on public.admins to authenticated;

create or replace function public.is_admin() returns boolean
  language sql stable security definer set search_path = public
  as $$ select exists (select 1 from public.admins where user_id = auth.uid()) $$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- 3. Signalements : tout utilisateur connecté peut envoyer, seule l'administratrice lit et traite
create table if not exists public.reports (
  id         bigint generated always as identity primary key,
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_id    text not null check (char_length(item_id) <= 200),
  motif      text not null check (char_length(motif) <= 80),
  body       text check (char_length(body) <= 1500),
  done       boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.reports enable row level security;
drop policy if exists "envoyer un signalement"  on public.reports;
drop policy if exists "lire les signalements"   on public.reports;
drop policy if exists "traiter un signalement"  on public.reports;
drop policy if exists "effacer un signalement"  on public.reports;
create policy "envoyer un signalement" on public.reports for insert with check (auth.uid() = user_id);
create policy "lire les signalements"  on public.reports for select using (public.is_admin());
create policy "traiter un signalement" on public.reports for update using (public.is_admin()) with check (public.is_admin());
create policy "effacer un signalement" on public.reports for delete using (public.is_admin());
grant select, insert, update, delete on public.reports to authenticated;

-- 4. Une seule fois : désigner l'administratrice (remplacer par l'adresse de son compte QROCrine)
-- insert into public.admins (user_id) select id from auth.users where email = 'ADRESSE-DU-COMPTE' on conflict do nothing;

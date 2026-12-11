-- QROCrine : progression partagée entre appareils
-- (objectif du jour, série de jours, révision espacée, tableau de bord, examens blancs)
-- À coller dans Supabase → SQL Editor → Run. On peut le relancer sans risque.
create table if not exists public.user_state (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  k          text not null,
  v          jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, k)
);

alter table public.user_state enable row level security;

-- Chaque personne ne voit et ne modifie que ses propres données
drop policy if exists "lire son état"      on public.user_state;
drop policy if exists "ajouter son état"   on public.user_state;
drop policy if exists "modifier son état"  on public.user_state;
drop policy if exists "effacer son état"   on public.user_state;
create policy "lire son état"      on public.user_state for select using (auth.uid() = user_id);
create policy "ajouter son état"   on public.user_state for insert with check (auth.uid() = user_id);
create policy "modifier son état"  on public.user_state for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "effacer son état"   on public.user_state for delete using (auth.uid() = user_id);

-- Droits d'accès pour les utilisateurs connectés (nécessaire sur les projets récents)
grant select, insert, update, delete on public.user_state to authenticated;

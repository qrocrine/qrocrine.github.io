-- QROCrine : table de progression (à coller dans Supabase → SQL Editor → Run)
create table if not exists public.progress (
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  item_id    text not null,
  status     text not null check (status in ('ok','ko')),
  updated_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

alter table public.progress enable row level security;

-- Chaque personne ne voit et ne modifie que sa propre progression
create policy "lire sa progression"      on public.progress for select using (auth.uid() = user_id);
create policy "ajouter sa progression"   on public.progress for insert with check (auth.uid() = user_id);
create policy "modifier sa progression"  on public.progress for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "effacer sa progression"   on public.progress for delete using (auth.uid() = user_id);

-- Droits d'accès pour les utilisateurs connectés (nécessaire sur les projets récents)
grant select, insert, update, delete on public.progress to authenticated;

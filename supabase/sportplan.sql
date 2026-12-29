-- Persönlicher Sportplan (in Supabase bereits ausgeführt, hier zum Nachlesen)
-- Eine Zeile je Konto. Jeder kommt nur an den eigenen Plan, und nur mit der Freigabe 'sportplan'
-- in der Tabelle app_access (angelegt im Projekt Syper-Learning, supabase/app_access.sql).

create table if not exists public.sport_plan (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data    jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 100000)
);
alter table public.sport_plan enable row level security;
revoke all on public.sport_plan from anon, authenticated;
grant select, insert, update on public.sport_plan to authenticated;
create policy "sportplan nur der eigene" on public.sport_plan for all to authenticated
  using ((select auth.uid()) = user_id
    and exists (select 1 from public.app_access a where a.user_id = (select auth.uid()) and a.app = 'sportplan'))
  with check ((select auth.uid()) = user_id
    and exists (select 1 from public.app_access a where a.user_id = (select auth.uid()) and a.app = 'sportplan'));

-- Freigabe erteilen:
--   insert into public.app_access (user_id, app)
--   select id, 'sportplan' from auth.users where email = 'ich@beispiel.de' on conflict do nothing;

-- Persönlicher Gewichtsverlauf (in Supabase bereits ausgeführt, hier zum Nachlesen)
-- Eine Zeile je Konto. Jeder kommt nur an den eigenen Verlauf, und nur mit der Freigabe 'gewicht'
-- in der Tabelle app_access (angelegt im Projekt Syper-Learning, supabase/app_access.sql).

create table if not exists public.weight_log (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data    jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 200000)
);
alter table public.weight_log enable row level security;
revoke all on public.weight_log from anon, authenticated;
grant select, insert, update on public.weight_log to authenticated;
create policy "gewicht nur der eigene" on public.weight_log for all to authenticated
  using ((select auth.uid()) = user_id
    and exists (select 1 from public.app_access a where a.user_id = (select auth.uid()) and a.app = 'gewicht'))
  with check ((select auth.uid()) = user_id
    and exists (select 1 from public.app_access a where a.user_id = (select auth.uid()) and a.app = 'gewicht'));

-- Freigabe erteilen:
--   insert into public.app_access (user_id, app)
--   select id, 'gewicht' from auth.users where email = 'ich@beispiel.de' on conflict do nothing;

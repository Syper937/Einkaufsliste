-- Gemeinsame Rezepte und gemeinsamer Essensplan (in Supabase bereits ausgeführt, hier zum Nachlesen)
-- Voraussetzung: supabase/einkaufsliste.sql (Tabelle household_members)
--
--   recipes      ein Rezept je Zeile; "rev" ist eine Versionsnummer, die sich bei jeder Änderung erneuert
--   meal_plan    ein Wochentag je Zeile
--   rezeptfotos  geschützter Dateispeicher, ein Ordner je Haushalt

create table if not exists public.recipes (
  household_id uuid not null,
  id           text not null check (char_length(id) <= 60),
  data         jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 200000),
  rev          uuid not null default gen_random_uuid(),
  primary key (household_id, id)
);
create table if not exists public.meal_plan (
  household_id uuid not null,
  day          text not null check (day in ('montag','dienstag','mittwoch','donnerstag','freitag','samstag','sonntag')),
  data         jsonb not null check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 50000),
  primary key (household_id, day)
);

create or replace function public.set_new_rev() returns trigger language plpgsql set search_path = '' as $$
begin
  new.rev := pg_catalog.gen_random_uuid();
  return new;
end $$;
revoke all on function public.set_new_rev() from public, anon, authenticated;
drop trigger if exists recipes_rev on public.recipes;
create trigger recipes_rev before insert or update on public.recipes for each row execute function public.set_new_rev();

alter table public.recipes   enable row level security;
alter table public.meal_plan enable row level security;
revoke all on public.recipes, public.meal_plan from anon, authenticated;
grant select, insert, update, delete on public.recipes to authenticated;
grant select, insert, update on public.meal_plan to authenticated;

create policy "rezepte nur im eigenen haushalt" on public.recipes for all to authenticated
  using (household_id in (select m.household_id from public.household_members m where m.user_id = (select auth.uid())))
  with check (household_id in (select m.household_id from public.household_members m where m.user_id = (select auth.uid())));
create policy "essensplan nur im eigenen haushalt" on public.meal_plan for all to authenticated
  using (household_id in (select m.household_id from public.household_members m where m.user_id = (select auth.uid())))
  with check (household_id in (select m.household_id from public.household_members m where m.user_id = (select auth.uid())));

-- Fotos: nicht öffentlich, nur JPEG, höchstens 5 MB je Datei
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('rezeptfotos', 'rezeptfotos', false, 5242880, array['image/jpeg']) on conflict (id) do nothing;
create policy "rezeptfotos nur im eigenen haushalt" on storage.objects for all to authenticated
  using (bucket_id = 'rezeptfotos' and (storage.foldername(name))[1] in (select m.household_id::text from public.household_members m where m.user_id = (select auth.uid())))
  with check (bucket_id = 'rezeptfotos' and (storage.foldername(name))[1] in (select m.household_id::text from public.household_members m where m.user_id = (select auth.uid())));

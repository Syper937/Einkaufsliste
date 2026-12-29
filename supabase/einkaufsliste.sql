-- Gemeinsame Einkaufsliste (in Supabase bereits ausgeführt, hier zum Nachlesen)
--
--   household_members    wer gehört zu welchem Haushalt (Vergabe nur im Supabase-Dashboard)
--   shopping_items       die Artikel eines Haushalts
--   shopping_categories  Reihenfolge der Kategorien eines Haushalts
--
-- Zugriffsregeln: Jeder kommt nur an die Liste des eigenen Haushalts.

create table if not exists public.household_members (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  household_id uuid not null
);
create table if not exists public.shopping_items (
  household_id uuid not null,
  id           text not null check (char_length(id) <= 60),
  name         text not null check (char_length(name) <= 500),
  qty          text not null default '' check (char_length(qty) <= 200),
  cat          text not null default 'Sonstiges' check (char_length(cat) <= 200),
  done         boolean not null default false,
  pos          double precision not null default 0,   -- Reihenfolge in der Liste
  primary key (household_id, id)
);
create table if not exists public.shopping_categories (
  household_id uuid primary key,
  names        jsonb not null default '[]'::jsonb check (jsonb_typeof(names) = 'array')
);

alter table public.household_members   enable row level security;
alter table public.shopping_items      enable row level security;
alter table public.shopping_categories enable row level security;

revoke all on public.household_members, public.shopping_items, public.shopping_categories from anon, authenticated;
grant select on public.household_members to authenticated;
grant select, insert, update, delete on public.shopping_items to authenticated;
grant select, insert, update on public.shopping_categories to authenticated;

create policy "haushalt lesen" on public.household_members for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "artikel nur im eigenen haushalt" on public.shopping_items for all to authenticated
  using (household_id in (select m.household_id from public.household_members m where m.user_id = (select auth.uid())))
  with check (household_id in (select m.household_id from public.household_members m where m.user_id = (select auth.uid())));
create policy "kategorien nur im eigenen haushalt" on public.shopping_categories for all to authenticated
  using (household_id in (select m.household_id from public.household_members m where m.user_id = (select auth.uid())))
  with check (household_id in (select m.household_id from public.household_members m where m.user_id = (select auth.uid())));

-- Erste Person: neuen Haushalt anlegen
--   insert into public.household_members (user_id, household_id)
--   select id, gen_random_uuid() from auth.users where email = 'ich@beispiel.de';
--
-- Zweite Person: in denselben Haushalt aufnehmen (Konto vorher unter Authentication anlegen)
--   insert into public.household_members (user_id, household_id)
--   select neu.id, m.household_id
--   from auth.users neu, public.household_members m join auth.users ich on ich.id = m.user_id
--   where neu.email = 'du@beispiel.de' and ich.email = 'ich@beispiel.de';

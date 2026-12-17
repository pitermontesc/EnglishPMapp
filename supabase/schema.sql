-- Daily English: the tables and rules for learners' accounts.
-- Paste this whole file into the Supabase SQL editor once (it is safe to run again).

-- Each record the app keeps (a story, a day's session, a missed word, a saved word), one row
-- per record and account. `doc` is the record as the app stores it; `stamp` is when it was
-- last written on a device (ms); `updated_at` is when the server last saved it, which the app
-- uses to ask only for what changed since its last sync.
create table if not exists public.records (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  collection text        not null check (collection in ('lessons', 'sessions', 'words', 'vocab')),
  id         text        not null check (length(id) between 1 and 200),
  doc        jsonb       not null,
  stamp      bigint      not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, collection, id)
);
create index if not exists records_user_updated on public.records (user_id, updated_at);

-- updated_at always comes from the server clock, never from a device.
create or replace function public.records_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;
drop trigger if exists records_touch on public.records;
create trigger records_touch before insert or update on public.records
  for each row execute function public.records_touch();

-- Row-level security: an account reads and writes only its own rows.
alter table public.records enable row level security;
drop policy if exists "own rows: read" on public.records;
drop policy if exists "own rows: insert" on public.records;
drop policy if exists "own rows: update" on public.records;
drop policy if exists "own rows: delete" on public.records;
create policy "own rows: read"   on public.records for select to authenticated using ((select auth.uid()) = user_id);
create policy "own rows: insert" on public.records for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own rows: update" on public.records for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows: delete" on public.records for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.records from anon;

-- "Delete my account" in the app: removes the signed-in account and, through the foreign key,
-- all of its rows.
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

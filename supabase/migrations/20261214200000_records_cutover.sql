-- Cutover: the app now saves per record (backstage_records).
-- Run at the same moment the matching app version is published.

-- 1. Take the very latest shared data across.
select public.backstage_import_state_to_records('regency-events');
select public.backstage_rebuild_state_mirror('regency-events');

-- 2. regency_state becomes a read-only mirror. Phones still running the old
--    app version get a clear message instead of overwriting the mirror.
create or replace function public.backstage_save_regency_state_v1(
  p_org_id text, p_state jsonb, p_expected_updated_at timestamptz default null)
returns timestamptz language plpgsql
set search_path = public
as $$
begin
  raise exception 'Backstage has been updated. Please close the app completely and open it again. Your recent change was not saved.'
    using errcode = 'P0001';
end;
$$;
drop policy if exists "Regency members update" on public.regency_state;
drop policy if exists "Regency directors insert" on public.regency_state;

-- 3. Live updates now come from the records table.
do $$ begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'backstage_records') then
    alter publication supabase_realtime add table public.backstage_records;
  end if;
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'regency_state') then
    alter publication supabase_realtime drop table public.regency_state;
  end if;
end $$;

-- Split the shared regency_state record into one row per record.
--
-- backstage_records holds every list entry (job, item, timesheet line, ...)
-- as its own row with a version number, so saves send only what changed and
-- two people editing different things never overwrite each other.
--   collection = the list name in the app's data (e.g. 'hours')
--   collection '_doc'  = a value kept whole (settings, history, ...), record_id = its key
--   collection '_meta' = bookkeeping; record 'kinds' says which keys are lists of records
--
-- regency_state stays as a read-only mirror rebuilt after every save, so the
-- crew-request functions and the daily briefing keep reading it unchanged.
-- This file is additive: the app keeps using regency_state until the cutover
-- migration (20261214200000_records_cutover.sql).

create table if not exists public.backstage_records (
  org_id         text        not null,
  collection     text        not null,
  record_id      text        not null,
  data           jsonb,
  pos            double precision not null default 0,
  version        bigint      not null default 1,
  deleted        boolean     not null default false,
  updated_at     timestamptz not null default clock_timestamp(),
  updated_by     uuid,
  updated_client text,
  primary key (org_id, collection, record_id)
);
alter table public.backstage_records enable row level security;
alter table public.backstage_records replica identity full;

-- Members read. All writes go through backstage_save_records().
drop policy if exists "Backstage records read" on public.backstage_records;
create policy "Backstage records read" on public.backstage_records
  for select to authenticated using (public.backstage_is_member());
revoke insert, update, delete, truncate on public.backstage_records from anon, authenticated;
grant select on public.backstage_records to authenticated;

-- A list is stored as records only if every entry is an object with a
-- unique, non-empty text id. Anything else is stored whole as a '_doc'.
create or replace function public.backstage_value_is_record_list(v jsonb)
returns boolean language sql immutable
set search_path = pg_catalog, public, pg_temp
as $$
  select jsonb_typeof(v) = 'array'
     and not exists (select 1 from jsonb_array_elements(v) e
                      where jsonb_typeof(e) <> 'object'
                         or jsonb_typeof(e->'id') is distinct from 'string'
                         or e->>'id' = '')
     and (select count(*) from jsonb_array_elements(v)) =
         (select count(distinct e->>'id') from jsonb_array_elements(v) e);
$$;

-- Assemble the app's data object from the records.
create or replace function public.backstage_assemble_state(p_org text)
returns jsonb language sql stable security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select coalesce((select jsonb_object_agg(k.key, '[]'::jsonb)
                     from public.backstage_records m, jsonb_each_text(m.data) k
                    where m.org_id = p_org and m.collection = '_meta' and m.record_id = 'kinds'
                      and not m.deleted and k.value = 'records'), '{}'::jsonb)
      || coalesce((select jsonb_object_agg(collection, arr) from (
                     select collection, jsonb_agg(data order by pos, record_id) arr
                       from public.backstage_records
                      where org_id = p_org and collection not in ('_doc', '_meta') and not deleted
                      group by collection) r), '{}'::jsonb)
      || coalesce((select jsonb_object_agg(record_id, data)
                     from public.backstage_records
                    where org_id = p_org and collection = '_doc' and not deleted), '{}'::jsonb);
$$;
revoke all on function public.backstage_assemble_state(text) from public, anon, authenticated;

-- Rebuild the regency_state mirror from the records.
create or replace function public.backstage_rebuild_state_mirror(p_org text)
returns void language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_state jsonb := public.backstage_assemble_state(p_org)
  || jsonb_build_object('_cloudInitialized', true, '_cloudSavedAt', to_jsonb(clock_timestamp()));
begin
  insert into public.regency_state (org_id, state, updated_at, updated_by)
  values (p_org, v_state, clock_timestamp(), auth.uid())
  on conflict (org_id) do update
    set state = excluded.state, updated_at = excluded.updated_at, updated_by = excluded.updated_by;
end;
$$;
revoke all on function public.backstage_rebuild_state_mirror(text) from public, anon, authenticated;

-- One-off copy of regency_state into records (replaces any existing rows).
create or replace function public.backstage_import_state_to_records(p_org text)
returns integer language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare v_state jsonb; v_kinds jsonb := '{}'; k record; n integer := 0;
begin
  select state into v_state from public.regency_state where org_id = p_org;
  if v_state is null then raise exception 'No regency_state row for %', p_org; end if;
  delete from public.backstage_records where org_id = p_org;
  for k in select key, value from jsonb_each(v_state)
            where key not in ('_cloudInitialized', '_cloudSavedAt') loop
    if public.backstage_value_is_record_list(k.value) then
      v_kinds := v_kinds || jsonb_build_object(k.key, 'records');
      insert into public.backstage_records (org_id, collection, record_id, data, pos)
      select p_org, k.key, e.value->>'id', e.value, e.ord
        from jsonb_array_elements(k.value) with ordinality e(value, ord);
      get diagnostics n = row_count;
    else
      v_kinds := v_kinds || jsonb_build_object(k.key, 'doc');
      insert into public.backstage_records (org_id, collection, record_id, data, pos)
      values (p_org, '_doc', k.key, k.value, 0);
    end if;
  end loop;
  insert into public.backstage_records (org_id, collection, record_id, data, pos)
  values (p_org, '_meta', 'kinds', v_kinds, 0);
  return (select count(*) from public.backstage_records where org_id = p_org);
end;
$$;
revoke all on function public.backstage_import_state_to_records(text) from public, anon, authenticated;

-- Save changed records. p_changes is an array of
--   {"c": collection, "id": record_id, "v": expected version (0 = new),
--    "data": record value, "pos": number, "del": true to delete}
-- A change is applied only if the stored version still matches "v";
-- otherwise the current stored row is returned under "conflicts".
create or replace function public.backstage_save_records(p_org text, p_client text, p_changes jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  ch jsonb; v_c text; v_id text; v_ev bigint; v_del boolean; v_pos double precision;
  cur public.backstage_records%rowtype; v_new bigint;
  v_saved jsonb := '[]'; v_conflicts jsonb := '[]';
begin
  if not public.backstage_is_member() then
    raise exception 'Your login has not been approved yet.' using errcode = '42501';
  end if;
  if p_org is distinct from 'regency-events' then
    raise exception 'Unknown organisation.' using errcode = '42501';
  end if;
  if jsonb_typeof(p_changes) is distinct from 'array' then
    raise exception 'Invalid changes.' using errcode = '22023';
  end if;

  for ch in select value from jsonb_array_elements(p_changes) loop
    v_c := ch->>'c'; v_id := ch->>'id';
    v_ev := coalesce((ch->>'v')::bigint, 0);
    v_del := coalesce((ch->>'del')::boolean, false);
    v_pos := nullif(ch->>'pos', '')::double precision;
    if coalesce(v_c, '') = '' or coalesce(v_id, '') = '' then
      raise exception 'Invalid change entry.' using errcode = '22023';
    end if;

    select * into cur from public.backstage_records
     where org_id = p_org and collection = v_c and record_id = v_id for update;

    if not found then
      if v_del then
        v_saved := v_saved || jsonb_build_array(jsonb_build_object('c', v_c, 'id', v_id, 'v', 0, 'del', true));
        continue;
      end if;
      insert into public.backstage_records
        (org_id, collection, record_id, data, pos, version, deleted, updated_at, updated_by, updated_client)
      values (p_org, v_c, v_id, ch->'data', coalesce(v_pos, 0), 1, false, clock_timestamp(), auth.uid(), p_client);
      v_saved := v_saved || jsonb_build_array(jsonb_build_object('c', v_c, 'id', v_id, 'v', 1));
    elsif cur.version = v_ev or (v_ev = 0 and cur.deleted) then
      v_new := cur.version + 1;
      update public.backstage_records
         set data = case when v_del then cur.data else ch->'data' end,
             deleted = v_del,
             pos = coalesce(v_pos, cur.pos),
             version = v_new,
             updated_at = clock_timestamp(),
             updated_by = auth.uid(),
             updated_client = p_client
       where org_id = p_org and collection = v_c and record_id = v_id;
      v_saved := v_saved || jsonb_build_array(jsonb_build_object('c', v_c, 'id', v_id, 'v', v_new, 'del', v_del));
    else
      v_conflicts := v_conflicts || jsonb_build_array(jsonb_build_object(
        'c', cur.collection, 'id', cur.record_id, 'v', cur.version, 'data', cur.data,
        'pos', cur.pos, 'del', cur.deleted, 'updated_at', cur.updated_at));
    end if;
  end loop;

  if jsonb_array_length(v_saved) > 0 then
    perform public.backstage_rebuild_state_mirror(p_org);
  end if;
  return jsonb_build_object('saved', v_saved, 'conflicts', v_conflicts,
                            'at', to_jsonb(clock_timestamp()));
end;
$$;
revoke all on function public.backstage_save_records(text, text, jsonb) from public, anon;
grant execute on function public.backstage_save_records(text, text, jsonb) to authenticated;

-- Initial copy (refreshed again at cutover).
select public.backstage_import_state_to_records('regency-events');

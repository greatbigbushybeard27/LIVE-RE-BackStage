-- Per-record permissions for saves made by crew (anyone who is not a
-- registered director). Directors are not restricted by these rules.
--
--   hours          crew may add, change and delete only their own entries,
--                  only while the entry is not yet submitted, and only at
--                  the pay rates a director set on their profile.
--   users          crew may change only their own profile, and never its
--                  pay rates, role, admin flag, crew type, holiday allowance,
--                  login settings, roles, qualifications or personnel details.
--                  Crew cannot add or remove profiles.
--   expenseClaims  crew may submit claims only for themselves, as Pending;
--                  only directors review, approve or mark them paid.
--
-- A refused change is returned to the app under "conflicts" with
-- "denied": true and the stored version, so the device puts the stored
-- version back instead of retrying.

-- The crew profile linked to the signed-in login (null unless exactly one).
create or replace function public.backstage_my_crew_profile()
returns text language sql stable security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select case when count(*) = 1 then min(crew_profile_id) end
    from public.backstage_crew_identity_links
   where org_id = 'regency-events' and auth_user_id = auth.uid() and is_active;
$$;
revoke all on function public.backstage_my_crew_profile() from public, anon, authenticated;

-- A JSON number (or numeric text) as numeric; null for anything else.
create or replace function public.backstage_json_num(v jsonb)
returns numeric language sql immutable
set search_path = pg_catalog, public, pg_temp
as $$
  select case
    when jsonb_typeof(v) = 'number' then (v #>> '{}')::numeric
    when jsonb_typeof(v) = 'string' and (v #>> '{}') ~ '^\s*-?[0-9]+(\.[0-9]+)?\s*$' then trim(v #>> '{}')::numeric
  end;
$$;

-- Every pay-rate value in an hours entry (top level and each segment).
-- Missing or null rates are skipped; any other non-number gives a null entry.
create or replace function public.backstage_hours_rates(h jsonb)
returns numeric[] language sql immutable
set search_path = pg_catalog, public, pg_temp
as $$
  select coalesce(array_agg(public.backstage_json_num(r)), '{}')
    from (
      select h->'rateSnapshot' r
      union all
      select s->'rateSnapshot'
        from jsonb_array_elements(case when jsonb_typeof(h->'segments') = 'array' then h->'segments' else '[]' end) s
    ) x
   where r is not null and r <> 'null'::jsonb;
$$;

-- The rates a director has set on a crew profile.
create or replace function public.backstage_profile_rates(u jsonb)
returns numeric[] language sql immutable
set search_path = pg_catalog, public, pg_temp
as $$
  select coalesce(array_agg(n) filter (where n is not null), '{}')
    from (
      select public.backstage_json_num(u->'wageSettings'->'standardRate') n
      union all select public.backstage_json_num(u->'wageSettings'->'enhanced1Rate')
      union all select public.backstage_json_num(u->'wageSettings'->'enhanced2Rate')
      union all
      select public.backstage_json_num(e->'rate')
        from jsonb_array_elements(case when jsonb_typeof(u->'wageSettings'->'enhancedRates') = 'array'
                                       then u->'wageSettings'->'enhancedRates' else '[]' end) e
    ) x;
$$;

-- May a crew member (not a director) make this change?
--   p_old: the stored record (null if new or deleted)
--   p_new: the new record (null for a delete)
create or replace function public.backstage_crew_change_allowed(
  p_org text, p_c text, p_id text, p_old jsonb, p_new jsonb, p_me text)
returns boolean language plpgsql stable security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  k text;
  v_rates numeric[];
  v_new_rates numeric[];
  v_protected text[] := array['role','systemAdmin','wageSettings','crewType','employmentType',
    'employmentCategory','staffType','holidayAllowance','holidayAllowanceYear','authUserId',
    'loginEnabled','cloudOnly','crewRoles','crewQualifications','personnel','id'];
  v_review text[] := array['reviewedAt','reviewedBy','reviewNote','paidAt','paidBy'];
begin
  if p_c = 'hours' then
    if p_me is null then return false; end if;
    if p_old is not null then
      if p_old->>'userId' is distinct from p_me then return false; end if;
      if p_old->>'status' = 'Submitted' then return false; end if;
    end if;
    if p_new is null then return true; end if;
    if p_new->>'userId' is distinct from p_me then return false; end if;
    if coalesce(p_new->>'status', 'Draft') not in ('Draft', 'Submitted') then return false; end if;
    select public.backstage_profile_rates(data) into v_rates
      from public.backstage_records
     where org_id = p_org and collection = 'users' and record_id = p_me and not deleted;
    v_rates := coalesce(v_rates, '{}') || coalesce(public.backstage_hours_rates(p_old), '{}');
    v_new_rates := public.backstage_hours_rates(p_new);
    if array_position(v_new_rates, null) is not null then return false; end if;
    return v_new_rates <@ v_rates;
  end if;

  if p_c = 'users' then
    if p_me is null or p_id is distinct from p_me then return false; end if;
    if p_old is null or p_new is null then return false; end if;
    foreach k in array v_protected loop
      if coalesce(p_old->k, 'null'::jsonb) is distinct from coalesce(p_new->k, 'null'::jsonb) then
        return false;
      end if;
    end loop;
    return true;
  end if;

  if p_c = 'expenseClaims' then
    if p_me is null then return false; end if;
    if p_old is not null then
      if p_old->>'ownerId' is distinct from p_me then return false; end if;
      if p_old->>'status' is distinct from 'Pending' then return false; end if;
    end if;
    if p_new is null then return true; end if;
    if p_new->>'ownerId' is distinct from p_me then return false; end if;
    if p_new->>'status' is distinct from 'Pending' then return false; end if;
    foreach k in array v_review loop
      if coalesce(p_new->k, 'null'::jsonb) not in ('null'::jsonb, '""'::jsonb)
         and coalesce(p_old->k, 'null'::jsonb) is distinct from p_new->k then
        return false;
      end if;
    end loop;
    return true;
  end if;

  return true;
end;
$$;
revoke all on function public.backstage_crew_change_allowed(text, text, text, jsonb, jsonb, text) from public, anon, authenticated;

create or replace function public.backstage_save_records(p_org text, p_client text, p_changes jsonb)
returns jsonb language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  ch jsonb; v_c text; v_id text; v_ev bigint; v_del boolean; v_pos double precision;
  cur public.backstage_records%rowtype; v_found boolean; v_new bigint;
  v_saved jsonb := '[]'; v_conflicts jsonb := '[]';
  v_director boolean; v_me text;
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
  v_director := public.backstage_is_registered_director();
  v_me := public.backstage_my_crew_profile();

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
    v_found := found;

    if not v_found and v_del then
      v_saved := v_saved || jsonb_build_array(jsonb_build_object('c', v_c, 'id', v_id, 'v', 0, 'del', true));
      continue;
    end if;

    -- Someone else saved this record first: theirs wins.
    if v_found and not (cur.version = v_ev or (v_ev = 0 and cur.deleted)) then
      v_conflicts := v_conflicts || jsonb_build_array(jsonb_build_object(
        'c', cur.collection, 'id', cur.record_id, 'v', cur.version, 'data', cur.data,
        'pos', cur.pos, 'del', cur.deleted, 'updated_at', cur.updated_at));
      continue;
    end if;

    -- Crew permission check: a refused change gets the stored version back.
    if not v_director and not public.backstage_crew_change_allowed(
         p_org, v_c, v_id,
         case when v_found and not cur.deleted then cur.data end,
         case when v_del then null else ch->'data' end,
         v_me) then
      if v_found then
        v_conflicts := v_conflicts || jsonb_build_array(jsonb_build_object(
          'c', cur.collection, 'id', cur.record_id, 'v', cur.version, 'data', cur.data,
          'pos', cur.pos, 'del', cur.deleted, 'updated_at', cur.updated_at, 'denied', true));
      else
        v_conflicts := v_conflicts || jsonb_build_array(jsonb_build_object(
          'c', v_c, 'id', v_id, 'v', 0, 'data', null, 'pos', 0, 'del', true,
          'updated_at', null, 'denied', true));
      end if;
      continue;
    end if;

    if not v_found then
      insert into public.backstage_records
        (org_id, collection, record_id, data, pos, version, deleted, updated_at, updated_by, updated_client)
      values (p_org, v_c, v_id, ch->'data', coalesce(v_pos, 0), 1, false, clock_timestamp(), auth.uid(), p_client);
      v_saved := v_saved || jsonb_build_array(jsonb_build_object('c', v_c, 'id', v_id, 'v', 1));
    else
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

-- Director checks no longer trust the "role" stored inside the shared
-- regency_state record, which any approved member can edit. A director is
-- now someone in regency_casual_hs_directors, which the app cannot change.

-- Used by the crew request/offer/allocation and identity-link policies.
create or replace function public.backstage_is_current_director()
returns boolean
language sql stable security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select public.backstage_is_registered_director();
$$;

-- Used by the crew request RPCs (create/update/close/reopen pass true).
create or replace function public.backstage_current_crew_profile(p_require_director boolean default false)
returns text
language plpgsql stable security definer
set search_path = pg_catalog, public, auth, pg_temp
as $function$
declare
    v_profile_id text;
    v_count integer;
begin
    if auth.uid() is null then
        raise exception 'You must be signed in.' using errcode = '42501';
    end if;

    select count(*), min(l.crew_profile_id)
      into v_count, v_profile_id
    from public.backstage_crew_identity_links l
    join public.regency_state s on s.org_id = l.org_id
    cross join lateral jsonb_array_elements(
        case when jsonb_typeof(s.state->'users') = 'array'
             then s.state->'users' else '[]'::jsonb end
    ) as u(profile)
    where l.org_id = 'regency-events'
      and l.auth_user_id = auth.uid()
      and l.is_active = true
      and u.profile->>'id' = l.crew_profile_id;

    if v_count <> 1 or v_profile_id is null then
        raise exception 'Your login is not linked to exactly one active Backstage crew profile.'
            using errcode = '42501';
    end if;

    if p_require_director and not public.backstage_is_registered_director() then
        raise exception 'Director access required.' using errcode = '42501';
    end if;

    return v_profile_id;
end;
$function$;

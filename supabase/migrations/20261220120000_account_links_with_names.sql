-- Show the name a person typed when they signed up, so a director can recognise them.
drop function if exists public.backstage_list_account_links();
create or replace function public.backstage_list_account_links()
returns table(auth_user_id uuid, email text, signed_up timestamptz, last_sign_in timestamptz, crew_profile_id text, is_active boolean, display_name text)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
begin
  if not public.backstage_is_registered_director() then
    raise exception 'Director access required.' using errcode = '42501';
  end if;
  return query
    select u.id, u.email::text, u.created_at, u.last_sign_in_at, l.crew_profile_id, coalesce(l.is_active, false),
           nullif(btrim(coalesce(u.raw_user_meta_data->>'display_name', '')), '')
      from auth.users u
      left join public.backstage_crew_identity_links l on l.auth_user_id = u.id and l.org_id = 'regency-events'
     order by (coalesce(l.is_active, false) = false) desc, u.created_at desc;
end;
$$;
revoke all on function public.backstage_list_account_links() from public, anon;
grant execute on function public.backstage_list_account_links() to authenticated;

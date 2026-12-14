-- Lock the shared company record and H&S storage to approved accounts only.
-- An "approved member" is a login linked to an active crew profile, or a
-- registered director. New sign-ups see nothing until a director links them.

create or replace function public.backstage_is_member()
returns boolean
language sql stable security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select auth.uid() is not null and (
    exists (select 1 from public.backstage_crew_identity_links l
             where l.org_id = 'regency-events' and l.auth_user_id = auth.uid() and l.is_active)
    or exists (select 1 from public.regency_casual_hs_directors d where d.user_id = auth.uid())
  );
$$;

-- Directors here means the regency_casual_hs_directors table, which app users
-- cannot edit (unlike roles stored inside the shared JSON record).
create or replace function public.backstage_is_registered_director()
returns boolean
language sql stable security definer
set search_path = pg_catalog, public, pg_temp
as $$
  select auth.uid() is not null
     and exists (select 1 from public.regency_casual_hs_directors d where d.user_id = auth.uid());
$$;

-- regency_state: members only (was: any signed-in account)
drop policy if exists "Regency authenticated read"   on public.regency_state;
drop policy if exists "Regency authenticated update" on public.regency_state;
drop policy if exists "Regency authenticated insert" on public.regency_state;
create policy "Regency members read"   on public.regency_state for select to authenticated using (public.backstage_is_member());
create policy "Regency members update" on public.regency_state for update to authenticated using (public.backstage_is_member()) with check (public.backstage_is_member());
create policy "Regency directors insert" on public.regency_state for insert to authenticated with check (public.backstage_is_registered_director());

-- H&S storage bucket: members only
drop policy if exists "Regency H&S read"   on storage.objects;
drop policy if exists "Regency H&S insert" on storage.objects;
drop policy if exists "Regency H&S update" on storage.objects;
drop policy if exists "Regency H&S delete" on storage.objects;
create policy "Regency H&S read"   on storage.objects for select to authenticated using (bucket_id = 'regency-hs' and public.backstage_is_member());
create policy "Regency H&S insert" on storage.objects for insert to authenticated with check (bucket_id = 'regency-hs' and public.backstage_is_member());
create policy "Regency H&S update" on storage.objects for update to authenticated using (bucket_id = 'regency-hs' and public.backstage_is_member()) with check (bucket_id = 'regency-hs' and public.backstage_is_member());
create policy "Regency H&S delete" on storage.objects for delete to authenticated using (bucket_id = 'regency-hs' and public.backstage_is_member());

-- Director tools: see accounts waiting for approval, and approve / remove them.
create or replace function public.backstage_list_account_links()
returns table(auth_user_id uuid, email text, signed_up timestamptz, last_sign_in timestamptz, crew_profile_id text, is_active boolean)
language plpgsql stable security definer
set search_path = pg_catalog, public, auth, pg_temp
as $$
begin
  if not public.backstage_is_registered_director() then
    raise exception 'Director access required.' using errcode = '42501';
  end if;
  return query
    select u.id, u.email::text, u.created_at, u.last_sign_in_at, l.crew_profile_id, coalesce(l.is_active, false)
      from auth.users u
      left join public.backstage_crew_identity_links l on l.auth_user_id = u.id and l.org_id = 'regency-events'
     order by (l.auth_user_id is null) desc, u.created_at desc;
end;
$$;

create or replace function public.backstage_link_account(p_auth_user_id uuid, p_crew_profile_id text)
returns void
language plpgsql security definer
set search_path = pg_catalog, public, pg_temp
as $$
begin
  if not public.backstage_is_registered_director() then
    raise exception 'Director access required.' using errcode = '42501';
  end if;
  if p_crew_profile_id is null or p_crew_profile_id = '' then
    update public.backstage_crew_identity_links set is_active = false, updated_at = now()
     where org_id = 'regency-events' and auth_user_id = p_auth_user_id;
    return;
  end if;
  update public.backstage_crew_identity_links
     set crew_profile_id = p_crew_profile_id, is_active = true, updated_at = now()
   where org_id = 'regency-events' and auth_user_id = p_auth_user_id;
  if not found then
    insert into public.backstage_crew_identity_links(org_id, crew_profile_id, auth_user_id, is_active)
    values ('regency-events', p_crew_profile_id, p_auth_user_id, true);
  end if;
end;
$$;

revoke all on function public.backstage_is_member() from public, anon;
revoke all on function public.backstage_is_registered_director() from public, anon;
revoke all on function public.backstage_list_account_links() from public, anon;
revoke all on function public.backstage_link_account(uuid, text) from public, anon;
grant execute on function public.backstage_is_member() to authenticated;
grant execute on function public.backstage_is_registered_director() to authenticated;
grant execute on function public.backstage_list_account_links() to authenticated;
grant execute on function public.backstage_link_account(uuid, text) to authenticated;

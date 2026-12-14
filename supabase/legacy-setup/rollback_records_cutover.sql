-- Emergency rollback of 20261214200000_records_cutover.sql.
-- Only together with reverting the app to the version before cloud-records.js.
-- regency_state is kept up to date by every per-record save, so nothing is lost.
create or replace function public.backstage_save_regency_state_v1(
  p_org_id text, p_state jsonb, p_expected_updated_at timestamptz default null)
returns timestamptz language plpgsql set search_path to 'public' as $function$
declare v_saved_at timestamptz;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if p_expected_updated_at is null then
    insert into public.regency_state (org_id, state, updated_at, updated_by)
    values (p_org_id, p_state, clock_timestamp(), auth.uid())
    on conflict (org_id) do nothing returning updated_at into v_saved_at;
  else
    update public.regency_state set state = p_state, updated_at = clock_timestamp(), updated_by = auth.uid()
     where org_id = p_org_id and updated_at = p_expected_updated_at returning updated_at into v_saved_at;
  end if;
  return v_saved_at;
end; $function$;
create policy "Regency members update" on public.regency_state for update to authenticated
  using (public.backstage_is_member()) with check (public.backstage_is_member());
create policy "Regency directors insert" on public.regency_state for insert to authenticated
  with check (public.backstage_is_registered_director());
alter publication supabase_realtime add table public.regency_state;
alter publication supabase_realtime drop table public.backstage_records;

-- Show a short, harmless ID of the active Gmail setup code (first 6 characters of its hash)
-- so a director can see that the script in Google matches the one the app expects.
create or replace function public.backstage_inbox_status()
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare s record; last_at timestamptz; waiting int;
begin
  if not public.backstage_is_registered_director() then raise exception 'Director access required.' using errcode = '42501'; end if;
  select * into s from public.backstage_inbox_settings where org_id = 'regency-events';
  select max(received_at) into last_at from public.backstage_quote_inbox where org_id = 'regency-events';
  select count(*) into waiting from public.backstage_quote_inbox where org_id = 'regency-events' and status = 'new';
  return jsonb_build_object('has_token', coalesce(s.token_hash is not null, false), 'code_id', left(s.token_hash, 6), 'senders', coalesce(to_jsonb(s.allowed_senders), '[]'::jsonb), 'last_received', last_at, 'waiting', waiting);
end $$;
revoke all on function public.backstage_inbox_status() from public, anon;
grant execute on function public.backstage_inbox_status() to authenticated;

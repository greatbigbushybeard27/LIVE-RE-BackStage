-- Quotes inbox: PDF quotes that arrive by email (via a dedicated Gmail account) wait here for a director.
-- Everything is director-only. The server function (service role) is the only thing that inserts.

create table if not exists public.backstage_inbox_settings (
  org_id text primary key default 'regency-events',
  token_hash text,
  allowed_senders text[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.backstage_inbox_settings enable row level security;
revoke all on public.backstage_inbox_settings from public, anon, authenticated;

create table if not exists public.backstage_quote_inbox (
  id uuid primary key default gen_random_uuid(),
  org_id text not null default 'regency-events',
  received_at timestamptz not null default now(),
  from_email text not null,
  subject text not null default '',
  filename text not null default 'quote.pdf',
  storage_path text not null,
  message_id text not null,
  status text not null default 'new' check (status in ('new','created','dismissed')),
  created_event_id text,
  handled_at timestamptz,
  unique (message_id, filename)
);
alter table public.backstage_quote_inbox enable row level security;
revoke all on public.backstage_quote_inbox from public, anon;
grant select, update on public.backstage_quote_inbox to authenticated;
drop policy if exists "Directors read quote inbox" on public.backstage_quote_inbox;
drop policy if exists "Directors update quote inbox" on public.backstage_quote_inbox;
create policy "Directors read quote inbox" on public.backstage_quote_inbox for select to authenticated using (public.backstage_is_registered_director());
create policy "Directors update quote inbox" on public.backstage_quote_inbox for update to authenticated using (public.backstage_is_registered_director()) with check (public.backstage_is_registered_director());

-- Private storage for the PDFs: directors only (the function uploads with the service role).
insert into storage.buckets (id, name, public) values ('quote-inbox', 'quote-inbox', false) on conflict (id) do nothing;
drop policy if exists "Directors read quote PDFs" on storage.objects;
drop policy if exists "Directors delete quote PDFs" on storage.objects;
create policy "Directors read quote PDFs" on storage.objects for select to authenticated using (bucket_id = 'quote-inbox' and public.backstage_is_registered_director());
create policy "Directors delete quote PDFs" on storage.objects for delete to authenticated using (bucket_id = 'quote-inbox' and public.backstage_is_registered_director());

-- Director tools: set the secret (stored only as a hash), set the allowed senders, read the status.
create or replace function public.backstage_inbox_set_token(p_hash text)
returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
begin
  if not public.backstage_is_registered_director() then raise exception 'Director access required.' using errcode = '42501'; end if;
  if p_hash is null or p_hash !~ '^[0-9a-f]{64}$' then raise exception 'Invalid token hash.'; end if;
  insert into public.backstage_inbox_settings(org_id, token_hash) values ('regency-events', p_hash)
  on conflict (org_id) do update set token_hash = excluded.token_hash, updated_at = now();
end $$;

create or replace function public.backstage_inbox_set_senders(p_senders text[])
returns void language plpgsql security definer set search_path = pg_catalog, public, pg_temp as $$
declare clean text[];
begin
  if not public.backstage_is_registered_director() then raise exception 'Director access required.' using errcode = '42501'; end if;
  select coalesce(array_agg(distinct lower(btrim(x))), '{}') into clean
    from unnest(coalesce(p_senders, '{}')) x where btrim(x) ~ '^@?[^@\s]+(@[^@\s]+)?\.[^@\s]+$' and length(btrim(x)) <= 120;
  insert into public.backstage_inbox_settings(org_id, allowed_senders) values ('regency-events', clean)
  on conflict (org_id) do update set allowed_senders = excluded.allowed_senders, updated_at = now();
end $$;

create or replace function public.backstage_inbox_status()
returns jsonb language plpgsql stable security definer set search_path = pg_catalog, public, pg_temp as $$
declare s record; last_at timestamptz; waiting int;
begin
  if not public.backstage_is_registered_director() then raise exception 'Director access required.' using errcode = '42501'; end if;
  select * into s from public.backstage_inbox_settings where org_id = 'regency-events';
  select max(received_at) into last_at from public.backstage_quote_inbox where org_id = 'regency-events';
  select count(*) into waiting from public.backstage_quote_inbox where org_id = 'regency-events' and status = 'new';
  return jsonb_build_object('has_token', coalesce(s.token_hash is not null, false), 'senders', coalesce(to_jsonb(s.allowed_senders), '[]'::jsonb), 'last_received', last_at, 'waiting', waiting);
end $$;

revoke all on function public.backstage_inbox_set_token(text) from public, anon;
revoke all on function public.backstage_inbox_set_senders(text[]) from public, anon;
revoke all on function public.backstage_inbox_status() from public, anon;
grant execute on function public.backstage_inbox_set_token(text) to authenticated;
grant execute on function public.backstage_inbox_set_senders(text[]) to authenticated;
grant execute on function public.backstage_inbox_status() to authenticated;

-- Photos move out of the shared regency_state record into a private bucket.
-- The record keeps short "sbphoto:photos/<sha256>.<ext>" references instead
-- of ~70 KB of base64 text per photo. Files are named by their content hash,
-- so they never change once written: members may read and add, not overwrite.

-- One-off safety copy of the shared record before photos are moved.
-- Server-only: RLS on and no policies, so the app cannot read it.
create table if not exists public.regency_state_backup_20261214 as
  select * from public.regency_state;
alter table public.regency_state_backup_20261214 enable row level security;
revoke all on public.regency_state_backup_20261214 from anon, authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('regency-photos', 'regency-photos', false, 5242880,
        array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do nothing;

drop policy if exists "Regency photos read" on storage.objects;
create policy "Regency photos read" on storage.objects
  for select to authenticated
  using (bucket_id = 'regency-photos' and public.backstage_is_member());

drop policy if exists "Regency photos add" on storage.objects;
create policy "Regency photos add" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'regency-photos'
              and public.backstage_is_member()
              and name like 'photos/%');

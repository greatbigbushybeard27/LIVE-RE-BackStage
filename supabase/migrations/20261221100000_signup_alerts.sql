-- One row per new login that has already triggered a "someone is waiting" phone alert,
-- so a person can only alert the directors once. Only the server (service role) touches it.
create table if not exists public.backstage_signup_alerts (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  notified_at timestamptz not null default now()
);
alter table public.backstage_signup_alerts enable row level security;
revoke all on public.backstage_signup_alerts from public, anon, authenticated;

-- Quote number, organisation and event date for each quote in the inbox.
-- Read on a director's phone the first time the inbox is opened, then saved here for everyone.
alter table public.backstage_quote_inbox
  add column if not exists quote_no text,
  add column if not exists customer text,
  add column if not exists event_date date,
  add column if not exists details_read boolean not null default false;

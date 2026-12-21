-- The quote-inbox edge function runs as service_role and needs these tables.
grant select, insert, update, delete on public.backstage_inbox_settings to service_role;
grant select, insert, update, delete on public.backstage_quote_inbox to service_role;

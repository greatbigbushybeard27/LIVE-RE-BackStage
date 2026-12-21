-- Directors can clear old handled quotes (the app keeps them 60 days so they can be found again).
grant delete on public.backstage_quote_inbox to authenticated;
drop policy if exists "Directors delete quote inbox" on public.backstage_quote_inbox;
create policy "Directors delete quote inbox" on public.backstage_quote_inbox for delete to authenticated using (public.backstage_is_registered_director());

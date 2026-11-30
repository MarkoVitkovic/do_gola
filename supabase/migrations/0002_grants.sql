-- Explicit table privileges.
--
-- Newer Supabase projects no longer auto-grant privileges on new tables in the
-- public schema to anon / authenticated / service_role. 0001 relied on those
-- default grants, so even the server (service_role) got "permission denied".

-- Server: all game and league logic runs through the secret key (service_role).
grant usage on schema public to service_role;
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

alter default privileges in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public
  grant usage, select on sequences to service_role;

-- Signed-in users: read-only, and only tables that have RLS policies.
-- categories and category_answers are intentionally excluded: answers must
-- never be reachable with a user or anon key, independent of RLS.
grant usage on schema public to authenticated;
grant select on
  public.profiles,
  public.matches,
  public.moves,
  public.leagues,
  public.league_members,
  public.fixtures
to authenticated;

revoke all on public.categories, public.category_answers from anon, authenticated;

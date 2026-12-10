-- Unread league activity: chat messages and reactions on the player's duels since they last opened
-- the league. Drives the red dot in the nav and the badge on league cards.

alter table public.league_members add column if not exists seen_at timestamptz not null default now();

create or replace function public.league_unread(p_user uuid)
returns table (league_id uuid, messages integer, reactions integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    lm.league_id,
    (
      select count(*)
      from public.league_messages m
      where m.league_id = lm.league_id and m.user_id <> p_user and m.created_at > lm.seen_at
    )::integer,
    (
      select count(*)
      from public.fixture_reactions r
      join public.fixtures f on f.id = r.fixture_id
      where f.league_id = lm.league_id
        and (f.home_id = p_user or f.away_id = p_user)
        and r.user_id <> p_user
        and r.created_at > lm.seen_at
    )::integer
  from public.league_members lm
  where lm.user_id = p_user
$$;

revoke execute on function public.league_unread(uuid) from public, anon, authenticated;
grant execute on function public.league_unread(uuid) to service_role;

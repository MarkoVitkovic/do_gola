-- Admin overview of every league in one query: owner, size, season and recent activity.
-- Activity = the latest finished match of a current member (from the day they joined) and the
-- latest chat message. p_from skips the reserve-set days parked in 1900.

create or replace function public.admin_league_overview(p_today date, p_from date)
returns table (
  id uuid,
  name text,
  code text,
  owner_name text,
  status text,
  absence_rule text,
  season_start date,
  season_end date,
  created_at timestamptz,
  members integer,
  played_today integer,
  last_match_day date,
  last_message_at timestamptz,
  messages integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    l.id,
    l.name,
    l.code,
    owner.display_name,
    l.status::text,
    l.absence_rule::text,
    l.season_start,
    l.season_end,
    l.created_at,
    (select count(*) from public.league_members lm where lm.league_id = l.id)::integer,
    (
      select count(distinct m.user_id)
      from public.league_members lm
      join public.matches m on m.user_id = lm.user_id
      where lm.league_id = l.id and m.day = p_today and m.status = 'finished'
    )::integer,
    (
      select max(m.day)
      from public.league_members lm
      join public.matches m on m.user_id = lm.user_id
      where lm.league_id = l.id
        and m.status = 'finished'
        and m.day > p_from
        and m.day >= (lm.joined_at at time zone 'Europe/Zagreb')::date
    ),
    (select max(msg.created_at) from public.league_messages msg where msg.league_id = l.id),
    (select count(*) from public.league_messages msg where msg.league_id = l.id)::integer
  from public.leagues l
  join public.profiles owner on owner.id = l.owner_id
$$;

revoke execute on function public.admin_league_overview(date, date) from public, anon, authenticated;
grant execute on function public.admin_league_overview(date, date) to service_role;

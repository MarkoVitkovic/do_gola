-- Public daily leaderboard: finished matches of a day, best first.
-- Order: goal difference, goals scored, metres gained, then total answer time (faster wins).
-- Returns the top p_limit rows plus the viewer's own row, with the shared place on ties.
-- Deleted accounts ("Obrisani igrač", a reserved name) keep their matches but are not listed.

create or replace function public.day_leaderboard(p_day date, p_user uuid, p_limit integer default 10)
returns table (
  place integer,
  user_id uuid,
  display_name text,
  avatar_url text,
  goals_for integer,
  goals_against integer,
  meters integer,
  time_ms bigint,
  players integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with totals as (
    select
      m.user_id,
      p.display_name,
      p.avatar_url,
      m.goals_for::integer as goals_for,
      m.goals_against::integer as goals_against,
      coalesce(sum(mv.meters), 0)::integer as meters,
      coalesce(sum(extract(epoch from (mv.answered_at - mv.served_at)) * 1000), 0)::bigint as time_ms
    from public.matches m
    join public.profiles p on p.id = m.user_id
    left join public.moves mv on mv.match_id = m.id and mv.answered_at is not null
    where m.day = p_day
      and m.status = 'finished'
      and p.display_name <> 'Obrisani igrač'
    group by m.id, p.id
  ),
  ranked as (
    select
      t.*,
      rank() over w as place,
      row_number() over (
        order by t.goals_for - t.goals_against desc, t.goals_for desc, t.meters desc, t.time_ms asc, t.user_id
      ) as position,
      count(*) over () as players
    from totals t
    window w as (order by t.goals_for - t.goals_against desc, t.goals_for desc, t.meters desc, t.time_ms asc)
  )
  select
    r.place::integer,
    r.user_id,
    r.display_name,
    r.avatar_url,
    r.goals_for,
    r.goals_against,
    r.meters,
    r.time_ms,
    r.players::integer
  from ranked r
  where r.position <= p_limit or r.user_id = p_user
  order by r.position
$$;

revoke execute on function public.day_leaderboard(date, uuid, integer) from public, anon, authenticated;
grant execute on function public.day_leaderboard(date, uuid, integer) to service_role;

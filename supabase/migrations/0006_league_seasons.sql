-- League seasons: a league runs forever in 30-day seasons. Each season has its own table
-- (points reset), and its champion is recorded once the season is over.
-- Players can join at any time: the rest of the current season is rescheduled from tomorrow
-- with everyone in it, and the newcomer starts on 0 points.

create table if not exists public.league_seasons (
  league_id uuid not null references public.leagues (id) on delete cascade,
  number integer not null check (number >= 1),
  start_day date not null,
  end_day date not null,
  -- Null when nobody played a single fixture that season.
  champion_id uuid references public.profiles (id) on delete set null,
  champion_points smallint,
  created_at timestamptz not null default now(),
  primary key (league_id, number)
);

alter table public.league_seasons enable row level security;

drop policy if exists "seasons visible to league members" on public.league_seasons;
create policy "seasons visible to league members"
  on public.league_seasons for select to authenticated
  using (public.is_league_member(league_id));

grant select on public.league_seasons to authenticated;
grant select, insert, update, delete on public.league_seasons to service_role;

-- Replaces the schedule from p_from onwards all-or-nothing, so a league can never be left
-- without fixtures halfway through. season_end here means "schedule generated through".
--   p_fixtures: [{ "day": "2027-01-05", "round": 12, "home_id": "…", "away_id": "…"|null }, …]

create or replace function public.reschedule_league(
  p_league_id uuid,
  p_from date,
  p_fixtures jsonb,
  p_season_end date
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.leagues where id = p_league_id for update;
  if not found then
    raise exception 'league_not_found';
  end if;

  delete from public.fixtures where league_id = p_league_id and day >= p_from;

  insert into public.fixtures (league_id, day, round, home_id, away_id)
  select p_league_id,
         (f ->> 'day')::date,
         (f ->> 'round')::smallint,
         (f ->> 'home_id')::uuid,
         nullif(f ->> 'away_id', '')::uuid
    from jsonb_array_elements(p_fixtures) as f;

  update public.leagues
     set status = 'active',
         season_start = coalesce(season_start, p_from),
         season_end = p_season_end
   where id = p_league_id;
end;
$$;

revoke execute on function public.reschedule_league(uuid, date, jsonb, date) from public, anon, authenticated;
grant execute on function public.reschedule_league(uuid, date, jsonb, date) to service_role;

notify pgrst, 'reload schema';

-- Do gola? – početna shema
-- Sve upise radi server (secret key). Klijent smije samo čitati vlastite podatke.

create type public.match_status as enum ('in_progress', 'finished');
create type public.match_phase as enum ('attack', 'defend');
create type public.move_outcome as enum ('gain', 'goal', 'miss', 'counter_stopped', 'conceded');
create type public.league_status as enum ('forming', 'active', 'finished');
create type public.absence_rule as enum ('strict', 'lenient');

-- ---------------------------------------------------------------------------
-- Igrači
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 24),
  created_at timestamptz not null default now()
);

create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    split_part(new.email, '@', 1)
  );
  v_name := left(v_name, 24);
  if char_length(v_name) < 2 then
    v_name := 'Igrač ' || left(new.id::text, 6);
  end if;

  insert into public.profiles (id, display_name) values (new.id, v_name);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Dnevni setovi
-- Slotovi 1–4 = 1. poluvrijeme, 5–8 = 2. poluvrijeme,
-- 9 i 10 = nadoknada (igra se samo ako je zadnja kategorija poluvremena promašena).
-- ---------------------------------------------------------------------------
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  slot smallint not null check (slot between 1 and 10),
  prompt text not null check (char_length(prompt) between 3 and 140),
  created_at timestamptz not null default now(),
  unique (day, slot)
);

create table public.category_answers (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories (id) on delete cascade,
  label text not null,
  -- Normalizirani oblici (naziv + aliasi) za usporedbu s unosom igrača.
  keys text[] not null check (cardinality(keys) > 0),
  -- Procjena popularnosti prije nego se skupe stvarni podaci. NULL = 1 / broj odgovora.
  prior_share real check (prior_share is null or (prior_share > 0 and prior_share <= 1)),
  unique (category_id, label)
);

create index category_answers_category_idx on public.category_answers (category_id);

-- ---------------------------------------------------------------------------
-- Utakmice i potezi
-- ---------------------------------------------------------------------------
create table public.matches (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  status public.match_status not null default 'in_progress',
  half smallint not null default 1 check (half in (1, 2)),
  slot smallint not null default 1 check (slot between 1 and 10),
  ball smallint not null default 0 check (ball between 0 and 49),
  phase public.match_phase not null default 'attack',
  goals_for smallint not null default 0 check (goals_for >= 0),
  goals_against smallint not null default 0 check (goals_against >= 0),
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  unique (user_id, day)
);

create index matches_day_status_idx on public.matches (day, status);

create table public.moves (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete restrict,
  slot smallint not null check (slot between 1 and 10),
  served_at timestamptz not null default now(),
  answered_at timestamptz,
  raw_answer text check (raw_answer is null or char_length(raw_answer) <= 80),
  answer_id uuid references public.category_answers (id) on delete restrict,
  share real,
  meters smallint not null default 0,
  outcome public.move_outcome,
  unique (match_id, slot)
);

-- Brojanje rijetkosti: koliko je igrača dalo isti točan odgovor.
create index moves_rarity_idx on public.moves (category_id, answer_id) where answer_id is not null;

-- ---------------------------------------------------------------------------
-- Lige
-- ---------------------------------------------------------------------------
create table public.leagues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 3 and 40),
  code text not null unique check (code ~ '^[A-Z0-9]{6}$'),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  absence_rule public.absence_rule not null default 'strict',
  status public.league_status not null default 'forming',
  season_start date,
  season_end date,
  created_at timestamptz not null default now(),
  check ((status = 'forming') = (season_start is null))
);

create table public.league_members (
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (league_id, user_id)
);

create index league_members_user_idx on public.league_members (user_id);

-- away_id NULL = protivnik je "prosječni igrač dana" (neparan broj igrača).
create table public.fixtures (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues (id) on delete cascade,
  day date not null,
  round smallint not null check (round >= 1),
  home_id uuid not null references public.profiles (id) on delete cascade,
  away_id uuid references public.profiles (id) on delete cascade,
  unique (league_id, day, home_id)
);

create index fixtures_league_day_idx on public.fixtures (league_id, day);

-- ---------------------------------------------------------------------------
-- Funkcije (izvršava ih samo server)
-- ---------------------------------------------------------------------------

-- "Prosječni igrač dana": medijan zabijenih i primljenih golova završenih utakmica.
create function public.day_benchmarks(p_from date, p_to date)
returns table (day date, goals_for integer, goals_against integer, sample integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    m.day,
    (percentile_disc(0.5) within group (order by m.goals_for))::integer,
    (percentile_disc(0.5) within group (order by m.goals_against))::integer,
    count(*)::integer
  from public.matches m
  where m.status = 'finished' and m.day between p_from and p_to
  group by m.day
$$;

-- Atomarno: zapiše potez i prebaci utakmicu u novo stanje.
-- Vraća false ako je potez već odigran (dvostruki submit).
create function public.record_move(
  p_match_id uuid,
  p_slot smallint,
  p_raw_answer text,
  p_answer_id uuid,
  p_share real,
  p_meters smallint,
  p_outcome public.move_outcome,
  p_half smallint,
  p_next_slot smallint,
  p_ball smallint,
  p_phase public.match_phase,
  p_goals_for smallint,
  p_goals_against smallint,
  p_finished boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows integer;
begin
  update public.moves
     set answered_at = now(),
         raw_answer = p_raw_answer,
         answer_id = p_answer_id,
         share = p_share,
         meters = p_meters,
         outcome = p_outcome
   where match_id = p_match_id and slot = p_slot and answered_at is null;

  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    return false;
  end if;

  update public.matches
     set half = p_half,
         slot = p_next_slot,
         ball = p_ball,
         phase = p_phase,
         goals_for = p_goals_for,
         goals_against = p_goals_against,
         status = case when p_finished then 'finished'::public.match_status else 'in_progress'::public.match_status end,
         finished_at = case when p_finished then now() else null end
   where id = p_match_id and slot = p_slot and status = 'in_progress';

  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'match_state_conflict';
  end if;

  return true;
end;
$$;

revoke execute on function public.day_benchmarks(date, date) from public, anon, authenticated;
revoke execute on function public.record_move(uuid, smallint, text, uuid, real, smallint, public.move_outcome, smallint, smallint, smallint, public.match_phase, smallint, smallint, boolean) from public, anon, authenticated;
grant execute on function public.day_benchmarks(date, date) to service_role;
grant execute on function public.record_move(uuid, smallint, text, uuid, real, smallint, public.move_outcome, smallint, smallint, smallint, public.match_phase, smallint, smallint, boolean) to service_role;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- categories i category_answers nemaju politike: klijent ih nikad ne vidi.
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.category_answers enable row level security;
alter table public.matches enable row level security;
alter table public.moves enable row level security;
alter table public.leagues enable row level security;
alter table public.league_members enable row level security;
alter table public.fixtures enable row level security;

create function public.is_league_member(p_league_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.league_members
    where league_id = p_league_id and user_id = (select auth.uid())
  )
$$;

create policy "profiles are readable by signed-in users"
  on public.profiles for select to authenticated using (true);

create policy "own matches"
  on public.matches for select to authenticated using (user_id = (select auth.uid()));

create policy "own moves"
  on public.moves for select to authenticated using (
    exists (select 1 from public.matches m where m.id = match_id and m.user_id = (select auth.uid()))
  );

create policy "leagues visible to members"
  on public.leagues for select to authenticated using (public.is_league_member(id));

create policy "memberships visible to league members"
  on public.league_members for select to authenticated using (public.is_league_member(league_id));

create policy "fixtures visible to league members"
  on public.fixtures for select to authenticated using (public.is_league_member(league_id));

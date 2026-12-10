-- League chat ("svlačionica") and emoji reactions on duel results.
-- Only the server (secret key) reads or writes them: RLS on, no policies, no grants to anon/authenticated.

create table public.league_messages (
  id uuid primary key default gen_random_uuid(),
  league_id uuid not null references public.leagues (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  -- Blurred until clicked, so today's answers don't spoil the match for those who haven't played.
  spoiler boolean not null default false,
  created_at timestamptz not null default now()
);

create index league_messages_league_idx on public.league_messages (league_id, created_at desc);
create index league_messages_user_idx on public.league_messages (user_id);

create table public.fixture_reactions (
  fixture_id uuid not null references public.fixtures (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null check (emoji in ('👏', '😂', '🔥', '😬', '😮')),
  created_at timestamptz not null default now(),
  primary key (fixture_id, user_id, emoji)
);

create index fixture_reactions_user_idx on public.fixture_reactions (user_id);

alter table public.league_messages enable row level security;
alter table public.fixture_reactions enable row level security;
revoke all on public.league_messages, public.fixture_reactions from anon, authenticated;
grant select, insert, update, delete on public.league_messages, public.fixture_reactions to service_role;

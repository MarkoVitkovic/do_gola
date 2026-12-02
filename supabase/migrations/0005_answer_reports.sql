-- Answer reports: a player who is sure a rejected answer is correct can report it once per
-- category; an admin approves (as a new answer or an alias of an existing one) or rejects it.
-- Approval rescores every finished match that gave the same answer.

-- ---------------------------------------------------------------------------
-- Admin flag. Set by hand:
--   update public.profiles set is_admin = true
--    where id = (select id from auth.users where email = '<email>');
-- Signed-in users can read profiles but have no update policy, so they can't set it themselves.
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists is_admin boolean not null default false;

create type public.report_status as enum ('pending', 'approved', 'rejected');

create table public.answer_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  match_id uuid not null references public.matches (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  slot smallint not null check (slot between 1 and 10),
  raw_answer text not null check (char_length(raw_answer) between 1 and 80),
  -- normalizeAnswer(raw_answer): groups identical reports from different players.
  normalized text not null check (char_length(normalized) between 1 and 80),
  note text check (note is null or char_length(note) <= 300),
  status public.report_status not null default 'pending',
  -- The answer the report was resolved into (new or existing); null while pending or rejected.
  answer_id uuid references public.category_answers (id) on delete set null,
  reviewer_note text check (reviewer_note is null or char_length(reviewer_note) <= 300),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  -- One answer per category per match, so one report per move.
  unique (match_id, slot)
);

create index answer_reports_pending_idx on public.answer_reports (category_id, normalized) where status = 'pending';
create index answer_reports_user_idx on public.answer_reports (user_id, created_at desc);

alter table public.answer_reports enable row level security;

create policy "own reports"
  on public.answer_reports for select to authenticated
  using (user_id = (select auth.uid()));

grant select on public.answer_reports to authenticated;
grant select, insert, update, delete on public.answer_reports to service_role;

-- ---------------------------------------------------------------------------
-- Atomic rescore of one finished match. The new move values come from the pure engine on the
-- server (lib/game/rescore.ts); this function only writes them all-or-nothing.
--   p_moves: [{ "slot": 3, "answer_id": "…"|null, "share": 0.01|null, "meters": 28, "outcome": "gain" }, …]
--   p_drop_slots: stoppage slots that the replay no longer reaches.
-- ---------------------------------------------------------------------------
create function public.apply_rescore(
  p_match_id uuid,
  p_moves jsonb,
  p_drop_slots smallint[],
  p_goals_for smallint,
  p_goals_against smallint
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_move jsonb;
begin
  perform 1 from public.matches where id = p_match_id and status = 'finished' for update;
  if not found then
    raise exception 'match_not_finished';
  end if;

  for v_move in select * from jsonb_array_elements(p_moves) loop
    update public.moves
       set answer_id = nullif(v_move ->> 'answer_id', '')::uuid,
           share = (v_move ->> 'share')::real,
           meters = (v_move ->> 'meters')::smallint,
           outcome = (v_move ->> 'outcome')::public.move_outcome
     where match_id = p_match_id and slot = (v_move ->> 'slot')::smallint;
  end loop;

  if coalesce(array_length(p_drop_slots, 1), 0) > 0 then
    delete from public.moves where match_id = p_match_id and slot = any (p_drop_slots);
  end if;

  update public.matches
     set goals_for = p_goals_for,
         goals_against = p_goals_against
   where id = p_match_id;
end;
$$;

revoke execute on function public.apply_rescore(uuid, jsonb, smallint[], smallint, smallint) from public, anon, authenticated;
grant execute on function public.apply_rescore(uuid, jsonb, smallint[], smallint, smallint) to service_role;

notify pgrst, 'reload schema';

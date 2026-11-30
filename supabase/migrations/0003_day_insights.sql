-- Aggregates for the end-of-day screen. Server only (service_role); the server
-- calls them only for players whose own match for that day is finished.

-- Distribution of goal difference among finished matches of a day.
create function public.day_goal_diffs(p_day date)
returns table (goal_diff integer, players integer)
language sql
stable
security definer
set search_path = ''
as $$
  select (m.goals_for - m.goals_against)::integer, count(*)::integer
  from public.matches m
  where m.status = 'finished' and m.day = p_day
  group by 1
$$;

-- How many players gave each correct answer, per category of a day.
create function public.day_answer_counts(p_day date)
returns table (category_id uuid, answer_id uuid, players integer)
language sql
stable
security definer
set search_path = ''
as $$
  select mv.category_id, mv.answer_id, count(*)::integer
  from public.moves mv
  join public.categories c on c.id = mv.category_id
  where c.day = p_day and mv.answer_id is not null
  group by 1, 2
$$;

revoke execute on function public.day_goal_diffs(date) from public, anon, authenticated;
revoke execute on function public.day_answer_counts(date) from public, anon, authenticated;
grant execute on function public.day_goal_diffs(date) to service_role;
grant execute on function public.day_answer_counts(date) to service_role;

-- Make the Data API see the new functions immediately.
notify pgrst, 'reload schema';

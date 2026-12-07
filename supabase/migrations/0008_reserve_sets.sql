-- Reserve sets. A reserve is an ordinary set parked on a day in 1900 (1900-01-01 .. 1900-12-31),
-- imported with `npm run import-day -- <json> rezerva`. The app never lists days before 1901.
-- When today's set is missing, the first request of the day moves the oldest complete reserve
-- onto today: one UPDATE of categories.day, so answers, ids and constraints stay intact.

create or replace function public.promote_reserve_set(p_day date)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_reserve date;
begin
  if p_day < date '1901-01-01' then
    raise exception 'invalid_day';
  end if;

  -- One promotion at a time, so two first requests can't both move a reserve.
  perform pg_advisory_xact_lock(hashtext('promote_reserve_set'));

  -- Any category already on that day (complete or partial) means someone imported it: leave it.
  if exists (select 1 from public.categories where day = p_day) then
    return false;
  end if;

  select c.day into v_reserve
    from public.categories c
   where c.day between date '1900-01-01' and date '1900-12-31'
   group by c.day
  having count(*) = 10
   order by c.day
   limit 1;

  if v_reserve is null then
    return false;
  end if;

  update public.categories set day = p_day where day = v_reserve;
  return true;
end;
$$;

revoke execute on function public.promote_reserve_set(date) from public, anon, authenticated;
grant execute on function public.promote_reserve_set(date) to service_role;

notify pgrst, 'reload schema';

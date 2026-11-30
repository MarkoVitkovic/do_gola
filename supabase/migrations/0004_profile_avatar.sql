-- Profile picture. Filled from the OAuth provider (Google sends avatar_url / picture);
-- email sign-ups have none and the app falls back to coloured initials.

alter table public.profiles
  add column avatar_url text check (avatar_url is null or (avatar_url ~ '^https://' and char_length(avatar_url) <= 1024));

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_avatar text;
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

  v_avatar := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'avatar_url'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'picture'), '')
  );
  if v_avatar is not null and (v_avatar !~ '^https://' or char_length(v_avatar) > 1024) then
    v_avatar := null;
  end if;

  insert into public.profiles (id, display_name, avatar_url) values (new.id, v_name, v_avatar);
  return new;
end;
$$;

-- Backfill existing users.
update public.profiles p
   set avatar_url = src.url
  from (
    select u.id,
           coalesce(
             nullif(trim(u.raw_user_meta_data ->> 'avatar_url'), ''),
             nullif(trim(u.raw_user_meta_data ->> 'picture'), '')
           ) as url
      from auth.users u
  ) src
 where src.id = p.id
   and p.avatar_url is null
   and src.url ~ '^https://'
   and char_length(src.url) <= 1024;

notify pgrst, 'reload schema';

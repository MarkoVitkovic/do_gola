-- Uploaded profile pictures. Public bucket: anyone can read a picture by URL, which is
-- what <img> needs. There are no storage.objects policies, so only the server (secret
-- key) can write: it re-encodes every upload to a 256x256 WebP before storing it.
-- Path: <user id>/<random>.webp; a new upload removes the player's older files.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 262144, array['image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

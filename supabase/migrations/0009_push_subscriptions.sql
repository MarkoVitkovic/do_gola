-- Web push subscriptions for the daily "you haven't played yet" reminder.
-- One row per browser/device; a player can have several. Only the server (secret key)
-- reads or writes them: RLS on, no policies, no grants to anon/authenticated.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1024),
  p256dh text not null check (char_length(p256dh) <= 256),
  auth text not null check (char_length(auth) <= 128),
  created_at timestamptz not null default now(),
  last_sent_on date
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to service_role;

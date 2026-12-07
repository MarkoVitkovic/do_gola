-- Morning "your streak survived a missed day" notification, deduplicated per device and day
-- separately from the evening reminder (last_sent_on).

alter table public.push_subscriptions add column if not exists last_rescue_on date;

-- Email notifications (added 2026-12-30). Run in the Supabase SQL editor, then deploy supabase/functions/notify
-- and set the secret BREVO_API_KEY (Edge Functions -> Secrets). office@ucistanbul.org must be a verified sender in Brevo.

create table if not exists public.notification_prefs (
  user_id uuid primary key references auth.users(id) on delete cascade,
  name text not null,
  email text not null,
  on_assigned boolean not null default true,
  on_due boolean not null default true,
  on_comment boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.notification_prefs enable row level security;
create policy "prefs read" on public.notification_prefs for select to authenticated using (true);
create policy "prefs insert own" on public.notification_prefs for insert to authenticated with check (user_id = (select auth.uid()));
create policy "prefs update own" on public.notification_prefs for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "prefs delete own" on public.notification_prefs for delete to authenticated using (user_id = (select auth.uid()));

create table if not exists public.notification_log (
  kind text not null, ref text not null, recipient text not null, sent_at timestamptz not null default now(),
  primary key (kind, ref, recipient)
);
alter table public.notification_log enable row level security;   -- no policies: only the server-side function reads/writes it

create table if not exists public.notification_state (key text primary key, value text not null);
alter table public.notification_state enable row level security;
insert into public.notification_state(key, value) values ('started_at', now()::text) on conflict (key) do nothing;

-- Check for things to send every 5 minutes.
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.schedule('basecamp-notify', '*/5 * * * *', $$ select net.http_post(
  url := 'https://jhkyptpidnoxhsyvxeev.supabase.co/functions/v1/notify',
  headers := '{"Content-Type":"application/json"}'::jsonb, body := '{}'::jsonb, timeout_milliseconds := 25000) $$);

-- Basecamp Jr. — schema v2
-- Adds: projects, todo lists, topics/chat, Gantt-style date ranges on todos.
-- If you already ran the old schema, this DROPS the old todos/notes tables
-- and rebuilds everything fresh. Fine for testing; if you have real data you
-- want to keep, back it up first (Table Editor → export CSV) before running.

create extension if not exists "pgcrypto";

drop table if exists messages cascade;
drop table if exists topics cascade;
drop table if exists todos cascade;
drop table if exists todo_lists cascade;
drop table if exists notes cascade;
drop table if exists projects cascade;

-- ---------- Projects ----------
-- One project for now ("General"). The schema supports more later without
-- another migration — just insert more rows and add a switcher to the UI.
create table projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz default now()
);
insert into projects (name) values ('General');

-- ---------- Todo lists (grouping within a project) ----------
create table todo_lists (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects(id) on delete cascade,
  name text not null,
  position int default 0,
  created_at timestamptz default now()
);

-- ---------- Todos ----------
-- start_date/end_date power the Gantt-style schedule view.
-- If a task has no end date, the app treats end_date = start_date.
create table todos (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects(id) on delete cascade,
  list_id uuid references todo_lists(id) on delete set null,
  text text not null,
  assignee text,
  start_date date,
  end_date date,
  priority text default 'normal',
  done boolean default false,
  position int default 0,
  created_at timestamptz default now()
);

-- ---------- Topics (message board) ----------
create table topics (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects(id) on delete cascade,
  title text not null,
  created_by text,
  created_at timestamptz default now()
);

-- ---------- Messages (chat within a topic) ----------
create table messages (
  id uuid primary key default gen_random_uuid(),
  topic_id uuid references topics(id) on delete cascade,
  body text not null,
  created_by text,
  created_at timestamptz default now()
);

-- ---------- Notes (markdown, live-edited) ----------
create table notes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects(id) on delete cascade,
  title text default '',
  body text default '',
  updated_by text,
  updated_at timestamptz default now()
);

-- ---------- Row Level Security ----------
-- Signed-in users only, same model as before.
alter table projects enable row level security;
alter table todo_lists enable row level security;
alter table todos enable row level security;
alter table topics enable row level security;
alter table messages enable row level security;
alter table notes enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['projects','todo_lists','todos','topics','messages','notes']
  loop
    execute format('create policy "auth read %1$s" on %1$s for select using (auth.role() = ''authenticated'')', t);
    execute format('create policy "auth insert %1$s" on %1$s for insert with check (auth.role() = ''authenticated'')', t);
    execute format('create policy "auth update %1$s" on %1$s for update using (auth.role() = ''authenticated'')', t);
    execute format('create policy "auth delete %1$s" on %1$s for delete using (auth.role() = ''authenticated'')', t);
  end loop;
end $$;

-- ---------- Realtime ----------
alter publication supabase_realtime add table projects;
alter publication supabase_realtime add table todo_lists;
alter publication supabase_realtime add table todos;
alter publication supabase_realtime add table topics;
alter publication supabase_realtime add table messages;
alter publication supabase_realtime add table notes;

-- ---------- Migration: add created_at to notes (non-destructive) ----------
-- Run this alone in the SQL Editor if you already have real data —
-- it does NOT drop or touch any existing rows.
alter table notes add column if not exists created_at timestamptz default now();
update notes set created_at = updated_at where created_at is null;

-- ---------- Migration: optional start/end time on tasks (non-destructive) ----------
-- Run this alone in the SQL Editor. Does not touch existing rows/data.
alter table todos add column if not exists start_time time;
alter table todos add column if not exists end_time time;

-- ---------- Migration: task comments (non-destructive, new table only) ----------
create table if not exists task_comments (
  id uuid primary key default gen_random_uuid(),
  task_id uuid references todos(id) on delete cascade,
  body text not null,
  created_by text,
  created_at timestamptz default now()
);
alter table task_comments enable row level security;
create policy "auth read task_comments" on task_comments for select using (auth.role() = 'authenticated');
create policy "auth insert task_comments" on task_comments for insert with check (auth.role() = 'authenticated');
create policy "auth update task_comments" on task_comments for update using (auth.role() = 'authenticated');
create policy "auth delete task_comments" on task_comments for delete using (auth.role() = 'authenticated');
alter publication supabase_realtime add table task_comments;

-- ---------- Migration: unify Topics + Notes into Pages ----------
-- Non-destructive: creates new tables and migrates existing topics/notes/messages
-- into them. Old tables (topics, messages, notes) are left in place untouched
-- as a backup — safe to drop later once you've confirmed everything looks right.

create table if not exists pages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references projects(id) on delete cascade,
  title text default '',
  body text default '',
  created_by text,
  created_at timestamptz default now(),
  updated_by text,
  updated_at timestamptz default now()
);

create table if not exists page_comments (
  id uuid primary key default gen_random_uuid(),
  page_id uuid references pages(id) on delete cascade,
  body text not null,
  created_by text,
  created_at timestamptz default now()
);

alter table todos add column if not exists page_id uuid references pages(id) on delete set null;

alter table pages enable row level security;
alter table page_comments enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where tablename='pages' and policyname='auth read pages') then
    create policy "auth read pages" on pages for select using (auth.role() = 'authenticated');
    create policy "auth insert pages" on pages for insert with check (auth.role() = 'authenticated');
    create policy "auth update pages" on pages for update using (auth.role() = 'authenticated');
    create policy "auth delete pages" on pages for delete using (auth.role() = 'authenticated');
  end if;
  if not exists (select 1 from pg_policies where tablename='page_comments' and policyname='auth read page_comments') then
    create policy "auth read page_comments" on page_comments for select using (auth.role() = 'authenticated');
    create policy "auth insert page_comments" on page_comments for insert with check (auth.role() = 'authenticated');
    create policy "auth update page_comments" on page_comments for update using (auth.role() = 'authenticated');
    create policy "auth delete page_comments" on page_comments for delete using (auth.role() = 'authenticated');
  end if;
end $$;

alter publication supabase_realtime add table pages;
alter publication supabase_realtime add table page_comments;

-- Migrate existing notes -> pages (reuses the same id, so links stay valid)
insert into pages (id, project_id, title, body, created_by, created_at, updated_by, updated_at)
select id, project_id, title, body, updated_by, coalesce(created_at, updated_at), updated_by, updated_at
from notes
where not exists (select 1 from pages p where p.id = notes.id);

-- Migrate existing topics -> pages (empty body, becomes a comment-only page)
insert into pages (id, project_id, title, body, created_by, created_at, updated_by, updated_at)
select id, project_id, title, '', created_by, created_at, created_by, created_at
from topics
where not exists (select 1 from pages p where p.id = topics.id);

-- Migrate existing messages -> page_comments (topic_id maps directly since ids were reused above)
insert into page_comments (id, page_id, body, created_by, created_at)
select id, topic_id, body, created_by, created_at
from messages
where not exists (select 1 from page_comments pc where pc.id = messages.id);

-- ---------- Notes for the ics-feed Edge Function ----------
-- No schema change needed here — the function reads the existing todos table
-- directly using the service role key. See supabase/functions/ics-feed/index.ts
-- and the deployment steps in chat for the full setup.

-- ---------- Migration: comment edit tracking + page activity history (non-destructive) ----------
alter table page_comments add column if not exists updated_at timestamptz;
alter table task_comments add column if not exists updated_at timestamptz;

create table if not exists page_activity (
  id uuid primary key default gen_random_uuid(),
  page_id uuid references pages(id) on delete cascade,
  actor text,
  action text not null,
  created_at timestamptz default now()
);
alter table page_activity enable row level security;
do $$
begin
  if not exists (select 1 from pg_policies where tablename='page_activity' and policyname='auth read page_activity') then
    create policy "auth read page_activity" on page_activity for select using (auth.role() = 'authenticated');
    create policy "auth insert page_activity" on page_activity for insert with check (auth.role() = 'authenticated');
  end if;
end $$;
alter publication supabase_realtime add table page_activity;

-- ---------- Migration: recurring tasks (non-destructive) ----------
alter table todos add column if not exists recurrence_group_id uuid;

-- ---------- Migration: live collaboration / merge-based editing (non-destructive, safe to re-run) ----------
-- (Also available standalone as supabase-collab.sql)
create table if not exists page_updates (
  id          bigint generated always as identity primary key,   -- increasing order = replay order
  page_id     uuid not null references pages(id) on delete cascade,
  update_b64  text not null,                                      -- one batch of edits, base64
  client_id   text,                                               -- which open editor wrote it
  is_seed     boolean not null default false,                     -- the one-time conversion of the page's old saved text
  legacy_html text,                                               -- on the seed row only: untouched copy of the page as it was before conversion
  created_at  timestamptz not null default now()
);

create index if not exists page_updates_page_id_id_idx on page_updates (page_id, id);

-- Only ONE conversion row per page, ever. If two people open an old page at the
-- same instant, the database lets the first conversion in and rejects the second,
-- so the page's text can never be duplicated.
create unique index if not exists page_updates_one_seed_per_page on page_updates (page_id) where is_seed;

alter table page_updates enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where tablename='page_updates' and policyname='auth read page_updates') then
    create policy "auth read page_updates"   on page_updates for select using (auth.role() = 'authenticated');
    create policy "auth insert page_updates" on page_updates for insert with check (auth.role() = 'authenticated');
    create policy "auth delete page_updates" on page_updates for delete using (auth.role() = 'authenticated');
  end if;
end $$;

do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='page_updates') then
    alter publication supabase_realtime add table page_updates;
  end if;
end $$;


-- ---------- Migration: "Recently deleted" (soft delete), added 2026-12-30 ----------
-- Deleting a page or task now sets deleted_at instead of removing the row. The app hides those
-- rows, lists them under Settings > Recently deleted, and removes them for good after 30 days.
alter table pages add column if not exists deleted_at timestamptz;
alter table todos add column if not exists deleted_at timestamptz;
create index if not exists pages_deleted_at_idx on pages (deleted_at) where deleted_at is not null;
create index if not exists todos_deleted_at_idx on todos (deleted_at) where deleted_at is not null;

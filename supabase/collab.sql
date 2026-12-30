-- =====================================================================
-- Basecamp.  —  live collaboration (merge-based editing)
-- Run this ONCE in Supabase → SQL Editor, BEFORE deploying the new index.html.
-- It is safe to run more than once, and it does not touch any existing data.
--
-- How it works: instead of every save replacing the whole page (where the
-- last person to save wins), each edit is stored as a tiny "change" row.
-- Everyone's changes combine, so two people can type in the same page at the
-- same time and nothing gets overwritten. pages.body is still kept up to date
-- as a readable copy (used for the page list previews), but it is no longer
-- the source of truth once a page has been opened under the new editor.
-- =====================================================================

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

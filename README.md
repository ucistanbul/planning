# Basecamp.

A small team workspace for a church elders / ministry team: pages, tasks, a schedule, comments and a live calendar feed.
Live at https://ucistanbul.github.io/planning/

## How it is built
- **`index.html`**: the whole app in one file (plain JavaScript, TipTap editor, Yjs for live co-editing). GitHub Pages serves it as is.
- **`config.js`**: your Supabase URL and *publishable* key. Never put a secret key here.
- **Supabase** (project "UCIstanbul"): Postgres + Auth + Realtime. Row-level security allows signed-in users only.
- **`supabase/schema.sql`, `supabase/collab.sql`, `supabase/notifications.sql`**: database setup, run in the SQL editor. Includes the `deleted_at` trash columns and the notification tables.
- **`vendor/`**: self-hosted libraries (editor, Supabase). `vendor-build/` explains how they are rebuilt.
- **`supabase/functions/`**
  - `ics-feed`: the live calendar subscription (Settings → Subscribe).
  - `admin-magic-link`: the "Get a login link for a teammate" tool (deployed under the name `dynamic-handler`).
  - `backup-export`: token-protected read-only JSON dump used by the weekly backup.
  - `notify`: sends the notification emails through Brevo (runs every 5 minutes via pg_cron; needs secret `BREVO_API_KEY`).
- **`docs/SETUP.md`**: setup and admin notes (sign-in, adding teammates, login links).
- **`CHANGELOG.md`**: what changed, by version.

## Updating the app
Replace `index.html` on `main`; Pages redeploys within a minute. Check the version in the footer (hard refresh: Cmd+Shift+R).

## Backups
- In the app: Settings → Export everything.
- Automatic: a weekly GitHub Action in the **private** repo `planning-backups` calls `backup-export` and commits the JSON there. Never commit backups to this public repo.

## Security checklist (Supabase dashboard)
- Authentication → Sign In / Providers: **turn off new signups**; add teammates by invitation.
- Authentication → Password security: turn on leaked-password protection.

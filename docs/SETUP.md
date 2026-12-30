# Basecamp Jr. — setup

## One-time only: connect your project
1. Open `config.js` and fill in `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from Supabase → **Settings → API Keys**. Use the **publishable** key only — never the secret key.
2. Upload **both** `config.js` and `index.html` to your site (Netlify, GitHub Pages, wherever). They need to sit next to each other in the same folder.

## From now on
Every time you get an updated `index.html` from Claude, you only need to re-upload that one file. **Leave `config.js` alone** — it's intentionally kept separate so your keys never get overwritten or need re-pasting again.

## Live collaboration (two people can edit the same page at once) — setup, IN THIS ORDER
Before this, every save replaced the whole page with whatever was in the saver's editor, so the last person to save silently wiped out the other person's text. Now every edit is merged, so nothing is overwritten.

1. **Back up first (2 minutes, optional but recommended).** Supabase → SQL Editor → run `SELECT id, title, body FROM pages ORDER BY title;` → download the result.
2. **Run the database step.** Supabase → **SQL Editor** → New query → paste the whole of `supabase-collab.sql` → **Run**. It's safe to run more than once and doesn't touch any existing data. **Do this BEFORE step 3.**
3. **Deploy the new `index.html`** (leave `config.js` alone, as always).
4. **Both of you must reload.** Close any other open copies of the app, then hard-refresh: **Cmd+Shift+R** (Mac) / Ctrl+Shift+R. Someone still running an old tab can overwrite merged pages, because the old version saves the old way.

What to expect:
- The first time each page is opened, its saved text is converted automatically (about a second). The original text is kept untouched in the database as a safety copy (see below).
- A small **● Live** appears under the page title. **⚠ Offline** means your changes are being kept on your screen and will send themselves when the connection returns. Nothing is lost.
- A **yellow notice** saying live collaboration isn't switched on means step 2 hasn't been run yet. Pages still work, the old way.
- A tab that fell asleep (Safari does this) catches up on whatever it missed as soon as you come back to it.
- Pages with an older-style table stay view-only, exactly as before.

**Getting a page's original pre-conversion text back** (it's never modified or deleted): in the SQL Editor run
`select legacy_html from page_updates where is_seed and page_id = '<the page id>';`
(Find ids with `select id, title from pages;`.)

**History now actually records everything.** While building this I found that several background saves (history entries like "edited this page" / "completed the task", and deleting a task when you delete its link) were never really being sent to the database. That is fixed, which is why History will now show much more than "Task added".

## Everything else
See the earlier setup notes for: database schema (`supabase-schema.sql`) and the optional subscribable calendar feed (`supabase/functions/ics-feed`). Those don't change with this update.

## Login now uses email + password (not magic links)
This changed because magic links were unreliable — email delivery kept breaking, and every single login depended on it. A password only needs email to work once (or not at all, using the method below), and every login after that is instant and works on any device.

### Adding a brand-new teammate
1. Supabase dashboard → **Authentication → Users → Add user**
2. Enter their email and make up a password (anything — they can change it later)
3. Check **Auto Confirm User** so they don't need to click any confirmation email at all
4. Tell them the email + password directly — text, Slack, in person, whatever. They can sign in immediately, and change their password anytime from **Settings → Change your password** once they're in.

### Moving an existing teammate over (someone who used the old magic-link system)
They don't have a password yet, so pick whichever is easiest:
- **They do it themselves:** on the sign-in screen, click **"Forgot password?"** — sends a one-time reset link. Only needs to work once, ever, per person.
- **You do it for them:** Supabase dashboard → Authentication → Users → find them → there's a way to reset/set their password directly from there.
- **Email still isn't cooperating:** use the "Get a login link for a teammate" tool in Settings (see below) to get them in once via a manually-delivered link, then have them set a password from **Settings → Change your password** while already signed in. This fully avoids email for the whole handoff.

## Optional: get a login link for a teammate (fallback, for when someone's locked out)
Lives in Settings → "Get a login link for a teammate". Needs one-time setup: deploy `supabase/functions/admin-magic-link` as an Edge Function via the Supabase dashboard (Edge Functions → Deploy a new function → paste in the code), and set a secret for it (Project Settings → Edge Functions → Secrets → add `ADMIN_LINK_SECRET` with any long random string as the value).

**Important:** the app calls the function by whatever name it's deployed under in Supabase — currently set to `dynamic-handler` in this codebase, matching how it was actually deployed. If you ever redeploy this function under a different name, tell Claude the new name so the app can be updated to match, or it'll fail with "Failed to send a request to the Edge Function."

Once set up: in the app, enter the teammate's email and that same secret string, and it hands you back a working sign-in link with no email involved — copy it and send it however you like. The teammate must already be an invited Supabase user; it won't create new accounts. The secret only needs to be typed once per device if you check "Remember."

## Security note
There's no login barrier beyond Supabase auth — anyone with the deployed URL, an invited email, and the right password can sign in. Don't post the URL publicly. `config.js` contains your publishable key, which is safe to expose (it's designed to be public) — never put your secret key in any file that gets deployed. The `ADMIN_LINK_SECRET` above is different from your Supabase secret key and never leaves Supabase's servers, but still treat it like a password — anyone who has it can generate a sign-in link for any already-invited teammate.

## Recently deleted + backups (added 2026-12-30)

- Run the "Recently deleted" migration at the bottom of `supabase-schema.sql` once (already applied to the live project).
- Deleting a page or task now moves it to **Settings (the gear) > Recently deleted**, where it can be restored for 30 days. A small "Undo" bar also appears right after a delete.
- **Settings > Export everything** downloads one JSON file with every page, task, comment and the edit history.
- A weekly copy is also saved to Google Drive in the "Basecamp backups" folder by a scheduled task.
- If you use the subscribable calendar (`ics-feed`), redeploy it from `supabase/functions/ics-feed/index.ts` so deleted tasks stay out of your calendar.

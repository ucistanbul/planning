# Changelog

Newest first. The version string is shown in the app footer (`APP_VERSION` in `index.html`).

## 2026-12-30.6-notifications
- Settings -> Email notifications: emails (via Brevo, from office@ucistanbul.org) when a task is assigned to you, when your tasks are due today/tomorrow, and when someone comments on your task or page. Includes "Send me a test email".
- People who turn it on appear in the Assignee suggestions.

## 2026-12-30.5-presence
- Pages show who else has the page open, whether they are typing, and which heading they are under (click to jump there).
- A task link whose task was deleted is shown struck through; clicking it offers Restore.

## 2026-12-30.4-selfhost
- The editor, Supabase and date-parsing libraries are served from this repo (`vendor/`), not from jsDelivr.

## 2026-12-30.3-day-panel
- Schedule → Month: clicking a day now shows that day's tasks beside the calendar, with an "add a task on this day" box.

## 2026-12-30.2-schedule-trash
- Schedule redesigned: Upcoming list (default), Month, Timeline. Header stays pinned while scrolling.
- Quick-add bar understands dates and times ("Feb 13 10am to 1pm"); click a day or "+ Add" to add on that day.
- Recently deleted: pages and tasks go to a 30-day trash with Undo / Restore.
- Settings → Export everything downloads a full JSON backup.
- `ics-feed` leaves out deleted tasks.

## 2026-12-30.1-endtime
- Task text such as "10am to 1pm" now fills in the end time; dates already past roll to next year.

## 2026-12-08.2-list-levels
- Numbered lists in pages switch 1. → A. → i. → a. as you indent.

## 2026-12-08.1-outline
- Page outline: headings can be clicked repeatedly; numbered 1. / A. / B.

## 2026-10-08.1-live-collab
- Live collaboration: several people can type on the same page at once (Yjs merge).

Earlier work: email + password login, tables, rich paste, page history, TipTap editor, task links, links/timestamps/indent shortcuts, sticky toolbar + clickable outline.

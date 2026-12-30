# Changelog

Newest first. The version string is shown in the app footer (`APP_VERSION` in `index.html`).

## 2026-12-31.1-ui-refresh
- New **Today** home screen (replaces "Latest"): Overdue, Today and Coming up this week (your own tasks first, "Just mine" toggle), one-line add box, recently edited pages, recent activity tucked away.
- Cleaner top bar: one Search box (press `/`), the bell, and a single menu under your name (Settings, Change my name, Export, Sign out). The full-width date banner is gone; the version number moved to Settings.
- Tasks page opens grouped by date (Overdue / Today / This Week / Later / No Date), with "By list" as the alternative; filters for Mine, a person, and Hide done; one-line add box (`@Name` assigns, dates and times are picked up from the text).
- Calmer task rows: only assignee, High and date are shown; the comment count only appears when there are comments; Edit / Comment / Open source page / Delete are in a ... menu (Delete still has Undo).
- Editor: one-row toolbar with a "+ Insert" menu (Link, Task, Date & time, Table); empty "Tasks in this page" box is hidden.
- Fixed: Cmd+Option+1 now makes a Heading and Cmd+Option+2 a Subheading (matching the dropdown and outline); the dropdown shows "Title (H1)" / "Heading 4" for older content instead of "Normal".
- Phone: compact header, larger tap targets. Consistent line icons, larger and darker small text.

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

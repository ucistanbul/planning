// notify: sends Basecamp emails through Brevo. Called every 5 minutes by pg_cron (see supabase/notifications.sql)
// and by the "Send me a test email" button in Settings.
//
// Sends:  1) "assigned to you"  2) comments on your task / your page  3) a once-only "due soon" reminder
// Never sends the same thing twice (notification_log), and never emails anyone who has not switched it on.
// Needs the secret BREVO_API_KEY. The sender office@ucistanbul.org must be a verified sender in Brevo.
import { createClient } from 'npm:@supabase/supabase-js@2';

const APP_URL = 'https://ucistanbul.github.io/planning/';
const SENDER = { name: 'Basecamp', email: 'office@ucistanbul.org' };
const TZ = 'Europe/Istanbul';
const DUE_FROM_HOUR = 8, DUE_UNTIL_HOUR = 21; // local hours in which due-soon reminders go out

// Browsers refuse to call this from the app unless these headers are sent (and the OPTIONS "preflight" is answered).
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));
const key = (s: unknown) => String(s ?? '').trim().toLowerCase();

function nowInIstanbul() {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' }).formatToParts(new Date());
  const g = (t: string) => parts.find((p) => p.type === t)!.value;
  return { date: `${g('year')}-${g('month')}-${g('day')}`, hour: Number(g('hour')) };
}
function addDays(d: string, n: number) { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
function fmtWhen(date: string | null, time: string | null) {
  if (!date) return 'no date';
  const d = new Date(date + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  if (!time) return d;
  const [h, m] = time.split(':').map(Number);
  return `${d}, ${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`;
}

function layout(heading: string, bodyHtml: string) {
  return `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:560px;margin:0 auto;color:#1D2420">
  <div style="font-size:18px;font-weight:700;margin:0 0 14px">${esc(heading)}</div>${bodyHtml}
  <p style="margin:22px 0 0"><a href="${APP_URL}" style="background:#2E5C53;color:#fff;text-decoration:none;padding:9px 16px;border-radius:8px;display:inline-block">Open Basecamp</a></p>
  <p style="color:#6E6A5F;font-size:12px;margin:22px 0 0">You get this because email notifications are on for you. Change that in Basecamp → Settings → Email notifications.</p></div>`;
}

async function send(to: { email: string; name: string }, subject: string, html: string) {
  const apiKey = Deno.env.get('BREVO_API_KEY');
  if (!apiKey) throw new Error('BREVO_API_KEY is not set');
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({ sender: SENDER, to: [{ email: to.email, name: to.name || undefined }], subject, htmlContent: html }),
    signal: AbortSignal.timeout(20000),
  });
  if (!r.ok) throw new Error(`Brevo ${r.status}: ${(await r.text()).slice(0, 200)}`);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
  let body: any = {};
  try { body = await req.json(); } catch (_) { /* cron sends {} */ }

  // ---- "Send me a test email" (needs the caller's sign-in token) ----
  if (body.test) {
    const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: u } = await sb.auth.getUser(token);
    if (!u?.user) return json({ error: 'Please sign in again.' }, 401);
    const { data: pref } = await sb.from('notification_prefs').select('name,email').eq('user_id', u.user.id).maybeSingle();
    const email = pref?.email || u.user.email!;
    try {
      await send({ email, name: pref?.name || '' }, 'Basecamp test email', layout('It works', '<p>This is a test from Basecamp. If you can read this, notification emails will reach you here.</p>'));
      return json({ ok: true, sent_to: email });
    } catch (e) { return json({ error: String((e as Error).message || e) }, 502); }
  }

  const dry = !!body.dry;
  const result = { sent: 0, skipped_off: 0, errors: [] as string[], dry };

  const { data: prefRows } = await sb.from('notification_prefs').select('*');
  const prefs = new Map<string, any>();
  (prefRows || []).forEach((p) => prefs.set(key(p.name), p));
  if (prefs.size === 0) return json(result);

  // Claim an item before sending (the primary key makes this safe even if two runs overlap). Put it back if sending fails.
  async function claim(kind: string, ref: string, who: string) {
    if (dry) { const { data } = await sb.from('notification_log').select('ref').match({ kind, ref, recipient: who }).maybeSingle(); return !data; } // dry run: look, never write
    const { error } = await sb.from('notification_log').insert({ kind, ref, recipient: who });
    return !error;
  }
  async function release(kind: string, ref: string, who: string) { await sb.from('notification_log').delete().match({ kind, ref, recipient: who }); }
  async function deliver(kind: string, ref: string, who: string, flag: boolean, mail: () => { to: any; subject: string; html: string }) {
    if (!(await claim(kind, ref, who))) return;             // already handled
    if (!flag) { result.skipped_off++; return; }             // person has this switched off: mark as seen, send nothing
    if (dry) { result.sent++; return; }
    const m = mail();
    try { await send(m.to, m.subject, m.html); result.sent++; }
    catch (e) { result.errors.push(String((e as Error).message || e)); await release(kind, ref, who); }
  }

  // ---- First time we see a person: treat everything already assigned to them as "seen" so they are not flooded ----
  const { data: logSeeds } = await sb.from('notification_log').select('recipient').eq('kind', 'seeded');
  const seeded = new Set((logSeeds || []).map((r) => r.recipient));
  const { data: assignedTasks } = await sb.from('todos').select('id,text,assignee,start_date,start_time,end_time,done,deleted_at').not('assignee', 'is', null).is('deleted_at', null);
  for (const [who] of prefs) {
    if (seeded.has(who) || dry) continue;
    const mine = (assignedTasks || []).filter((t) => key(t.assignee) === who);
    if (mine.length) await sb.from('notification_log').upsert(mine.map((t) => ({ kind: 'assigned', ref: t.id, recipient: who })), { ignoreDuplicates: true });
    await sb.from('notification_log').insert({ kind: 'seeded', ref: '-', recipient: who });
    seeded.add(who);
  }

  // ---- 1. Assigned to you ----
  for (const t of assignedTasks || []) {
    if (t.done) continue;
    const who = key(t.assignee), p = prefs.get(who);
    if (!p || !seeded.has(who)) continue;
    await deliver('assigned', t.id, who, p.on_assigned, () => ({
      to: { email: p.email, name: p.name },
      subject: `Assigned to you: ${t.text}`,
      html: layout('A task was assigned to you', `<p style="margin:0 0 6px;font-size:16px"><b>${esc(t.text)}</b></p><p style="margin:0;color:#6E6A5F">${esc(fmtWhen(t.start_date, t.start_time))}</p>`),
    }));
  }

  // ---- 2. Comments (only ones written after notifications were switched on) ----
  const { data: st } = await sb.from('notification_state').select('value').eq('key', 'started_at').maybeSingle();
  const since = st?.value ? new Date(st.value).toISOString() : new Date().toISOString();
  const { data: tcs } = await sb.from('task_comments').select('id,task_id,body,created_by,created_at').gt('created_at', since);
  if (tcs?.length) {
    const { data: tasks } = await sb.from('todos').select('id,text,assignee').in('id', [...new Set(tcs.map((c) => c.task_id))]);
    const byId = new Map((tasks || []).map((t) => [t.id, t]));
    for (const c of tcs) {
      const t = byId.get(c.task_id); if (!t?.assignee) continue;
      const who = key(t.assignee), p = prefs.get(who);
      if (!p || who === key(c.created_by)) continue;
      await deliver('task_comment', c.id, who, p.on_comment, () => ({
        to: { email: p.email, name: p.name },
        subject: `${c.created_by || 'Someone'} commented on "${t.text}"`,
        html: layout(`New comment on your task`, `<p style="margin:0 0 8px"><b>${esc(t.text)}</b></p><div style="border-left:3px solid #DCEAE6;padding:4px 12px;margin:0"><b>${esc(c.created_by || 'Someone')}</b><br>${esc(c.body).replace(/\n/g, '<br>')}</div>`),
      }));
    }
  }
  const { data: pcs } = await sb.from('page_comments').select('id,page_id,body,created_by,created_at').gt('created_at', since);
  if (pcs?.length) {
    const { data: pgs } = await sb.from('pages').select('id,title,created_by,deleted_at').in('id', [...new Set(pcs.map((c) => c.page_id))]);
    const byId = new Map((pgs || []).map((g) => [g.id, g]));
    for (const c of pcs) {
      const g = byId.get(c.page_id); if (!g || g.deleted_at || !g.created_by) continue;
      const who = key(g.created_by), p = prefs.get(who);
      if (!p || who === key(c.created_by)) continue;
      await deliver('page_comment', c.id, who, p.on_comment, () => ({
        to: { email: p.email, name: p.name },
        subject: `${c.created_by || 'Someone'} commented on your page "${g.title || 'Untitled page'}"`,
        html: layout('New comment on your page', `<p style="margin:0 0 8px"><b>${esc(g.title || 'Untitled page')}</b></p><div style="border-left:3px solid #F0E1D3;padding:4px 12px;margin:0"><b>${esc(c.created_by || 'Someone')}</b><br>${esc(c.body).replace(/\n/g, '<br>')}</div>`),
      }));
    }
  }

  // ---- 3. Due soon: today and tomorrow, one email per person, each task mentioned once ----
  const now = nowInIstanbul();
  if (now.hour >= DUE_FROM_HOUR && now.hour < DUE_UNTIL_HOUR) {
    const tomorrow = addDays(now.date, 1);
    const perPerson = new Map<string, any[]>();
    for (const t of assignedTasks || []) {
      if (t.done || !t.start_date || t.start_date < now.date || t.start_date > tomorrow) continue;
      const who = key(t.assignee), p = prefs.get(who);
      if (!p || !seeded.has(who)) continue;
      if (!(await claim('due', t.id, who))) continue;
      if (!p.on_due) { result.skipped_off++; continue; }
      (perPerson.get(who) || perPerson.set(who, []).get(who)!).push(t);
    }
    for (const [who, list] of perPerson) {
      const p = prefs.get(who);
      list.sort((a, b) => (a.start_date + (a.start_time || '')).localeCompare(b.start_date + (b.start_time || '')));
      const rows = list.map((t) => `<tr><td style="padding:6px 14px 6px 0;color:#6E6A5F;white-space:nowrap;vertical-align:top">${esc(t.start_date === now.date ? 'Today' : 'Tomorrow')}${t.start_time ? ', ' + esc(fmtWhen(t.start_date, t.start_time).split(', ').pop()) : ''}</td><td style="padding:6px 0"><b>${esc(t.text)}</b></td></tr>`).join('');
      if (dry) { result.sent++; continue; }
      try {
        await send({ email: p.email, name: p.name }, list.length === 1 ? `Coming up: ${list[0].text}` : `Coming up: ${list.length} tasks`, layout('Coming up for you', `<table style="border-collapse:collapse">${rows}</table>`));
        result.sent++;
      } catch (e) { result.errors.push(String((e as Error).message || e)); for (const t of list) await release('due', t.id, who); }
    }
  }

  return json(result);
});

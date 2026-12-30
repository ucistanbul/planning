// backup-export: read-only JSON dump of every Basecamp table.
// Protected by a shared secret (BACKUP_TOKEN) sent in the x-backup-token header.
// Fails closed: if BACKUP_TOKEN is not set, every request is refused.
// Called weekly by the private planning-backups repo (GitHub Action).
const TABLES = [
  'projects', 'todo_lists', 'todos', 'topics', 'messages', 'notes',
  'task_comments', 'pages', 'page_comments', 'page_activity', 'page_updates',
];

function safeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a), y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

Deno.serve(async (req: Request) => {
  const expected = Deno.env.get('BACKUP_TOKEN') ?? '';
  const given = req.headers.get('x-backup-token') ?? '';
  if (req.method !== 'GET' || expected.length < 20 || !safeEqual(given, expected)) {
    return json({ error: 'forbidden' }, 403);
  }
  const base = Deno.env.get('SUPABASE_URL')!;
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const out: Record<string, unknown> = { exported_at: new Date().toISOString() };
  const errors: string[] = [];
  for (const t of TABLES) {
    const rows: unknown[] = [];
    for (let offset = 0; ; offset += 1000) {
      const r = await fetch(`${base}/rest/v1/${t}?select=*&order=id.asc&limit=1000&offset=${offset}`, {
        headers: { apikey: key, Authorization: `Bearer ${key}` },
      });
      if (!r.ok) { errors.push(`${t}: HTTP ${r.status}`); break; }
      const page = await r.json();
      rows.push(...page);
      if (page.length < 1000) break;
    }
    out[t] = rows;
  }
  if (errors.length) out._errors = errors;
  return json(out);
});

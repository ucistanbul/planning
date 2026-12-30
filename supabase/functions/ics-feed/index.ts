// Edge Function: generates a live .ics calendar feed of all dated tasks.
// Deploy with: supabase functions deploy ics-feed --no-verify-jwt
// (--no-verify-jwt is required because calendar apps can't send a Supabase
// auth header — this function uses its own `key` query param instead.)

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const FEED_SECRET = Deno.env.get('FEED_SECRET')!
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

function pad(n: number) { return n < 10 ? '0' + n : '' + n }

Deno.serve(async (req) => {
  const url = new URL(req.url)
  const key = url.searchParams.get('key')
  if (key !== FEED_SECRET) {
    // TEMPORARY debug info — doesn't leak the actual secret, just presence/length,
    // so we can tell whether FEED_SECRET is unset vs. just mismatched.
    // Remove this before sharing the URL widely.
    return new Response(
      `Unauthorized.\nReceived key: ${key ? `present, length ${key.length}` : 'MISSING — did you include ?key=... in the URL?'}\nFEED_SECRET configured: ${FEED_SECRET ? `yes, length ${FEED_SECRET.length}` : 'NO — FEED_SECRET is not set on this function!'}`,
      { status: 401 }
    )
  }

  const sb = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)
  const { data: todos, error } = await sb
    .from('todos')
    .select('*')
    .not('start_date', 'is', null)
    .is('deleted_at', null) // tasks in "Recently deleted" stay out of the calendar

  if (error) {
    return new Response('Error: ' + error.message, { status: 500 })
  }

  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Basecamp Jr//EN', 'CALSCALE:GREGORIAN']

  for (const t of todos ?? []) {
    lines.push('BEGIN:VEVENT')
    lines.push(`UID:${t.id}@basecampjr`)
    if (t.start_time) {
      const startDt = t.start_date.replace(/-/g, '') + 'T' + t.start_time.replace(/:/g, '').padEnd(6, '0')
      const endDateStr = t.end_date || t.start_date
      const endTimeStr = t.end_time || t.start_time
      const endDt = endDateStr.replace(/-/g, '') + 'T' + endTimeStr.replace(/:/g, '').padEnd(6, '0')
      lines.push(`DTSTAMP:${startDt}`)
      lines.push(`DTSTART:${startDt}`)
      lines.push(`DTEND:${endDt}`)
    } else {
      const start = t.start_date.replace(/-/g, '')
      const endD = new Date((t.end_date || t.start_date) + 'T00:00:00')
      endD.setDate(endD.getDate() + 1)
      const end = `${endD.getFullYear()}${pad(endD.getMonth() + 1)}${pad(endD.getDate())}`
      lines.push(`DTSTAMP:${start}T090000Z`)
      lines.push(`DTSTART;VALUE=DATE:${start}`)
      lines.push(`DTEND;VALUE=DATE:${end}`)
    }
    lines.push(`SUMMARY:${(t.text || 'Task').replace(/\n/g, ' ')}`)
    lines.push(`DESCRIPTION:Assigned to ${t.assignee || 'Unassigned'}${t.done ? ' (done)' : ''}`)
    lines.push('END:VEVENT')
  }

  lines.push('END:VCALENDAR')

  return new Response(lines.join('\r\n'), {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8' }
  })
})

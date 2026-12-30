// Edge Function: generates a sign-in link for a teammate WITHOUT sending an
// email — for when Postmark delivery to someone isn't working and you need
// to hand them a working link some other way (text, Slack, in person).
//
// Deploy with: supabase functions deploy admin-magic-link
// (JWT verification stays ON here, unlike ics-feed — this one needs to check
// the caller is a real signed-in teammate before minting anything.)
//
// Also set a secret so this can't be spammed by anyone who finds the URL:
//   supabase secrets set ADMIN_LINK_SECRET=some-long-random-string
// You'll enter that same string in the app when you use this feature.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const ADMIN_LINK_SECRET = Deno.env.get('ADMIN_LINK_SECRET')!
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  try {
    // 1. Caller must be a real signed-in teammate (JWT verification is on
    //    for this function, so req just needs a valid Supabase auth header —
    //    Supabase's own gateway already checked that before we got here).

    // 2. AND must know the shared secret, as a second layer.
    const { email, redirectTo, secret } = await req.json()
    if (!ADMIN_LINK_SECRET || secret !== ADMIN_LINK_SECRET) {
      return new Response(JSON.stringify({ error: 'Wrong secret.' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
    if (!email || typeof email !== 'string') {
      return new Response(JSON.stringify({ error: 'Missing email.' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)

    // 3. Critical guard: generateLink() can silently CREATE a new user for
    //    an email that doesn't exist yet, which would punch a hole in the
    //    invite-only setup. Confirm the email is already an invited user
    //    before generating anything.
    let found = false
    let page = 1
    while (!found) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 })
      if (error) throw error
      if (data.users.some(u => u.email?.toLowerCase() === email.toLowerCase())) { found = true; break }
      if (data.users.length < 200) break // no more pages
      page++
    }
    if (!found) {
      return new Response(JSON.stringify({
        error: `${email} hasn't been invited yet. Invite them first in the Supabase dashboard (Authentication → Users → Add user → Send invite), then try again.`
      }), { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })
    }

    const { data, error } = await admin.auth.admin.generateLink({
      type: 'magiclink',
      email,
      options: { redirectTo: redirectTo || undefined },
    })
    if (error) throw error

    return new Response(JSON.stringify({ link: data.properties.action_link }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e?.message || e) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})

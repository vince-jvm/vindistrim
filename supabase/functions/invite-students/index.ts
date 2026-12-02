// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const supabase = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '');

  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '');
    if (!token) return new Response(JSON.stringify({ error: 'Missing auth token' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const { data: userData } = await supabase.auth.getUser(token);
    const user = userData?.user ?? null;
    if (!user) return new Response(JSON.stringify({ error: 'Invalid token' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    // Check caller role
    const { data: profile } = await supabase.from('users').select('id,role').eq('id', user.id).maybeSingle();
    if (!profile || (profile.role !== 'teacher' && profile.role !== 'admin')) {
      return new Response(JSON.stringify({ error: 'Forbidden: requires teacher or admin role' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const body = await req.json();
    const emails = (body.emails || []).map((e: string) => e.trim()).filter(Boolean);
    const classId = body.class_id;
    if (!emails.length || !classId) return new Response(JSON.stringify({ error: 'emails and class_id required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    // Insert invite rows
    const rows = emails.map((email: string) => ({ email, class_id: classId, invited_by: user.id }));
    const { error: insertError } = await supabase.from('class_invites').insert(rows);
    if (insertError) throw insertError;

    // Send email via SendGrid if configured
    const SENDGRID_API_KEY = Deno.env.get('SENDGRID_API_KEY');
    if (SENDGRID_API_KEY) {
      const sendPromises = emails.map((email: string) => {
        const payload = {
          personalizations: [{ to: [{ email }], subject: `You are invited to join a class` }],
          from: { email: Deno.env.get('INVITE_FROM_EMAIL') || 'no-reply@example.com', name: Deno.env.get('INVITE_FROM_NAME') || 'Education' },
          content: [{ type: 'text/plain', value: `You have been invited to join a class. Visit ${Deno.env.get('APP_URL') || 'https://app.example.com'} to accept the invitation. Class ID: ${classId}` }],
        };
        return fetch('https://api.sendgrid.com/v3/mail/send', {
          method: 'POST',
          headers: { Authorization: `Bearer ${SENDGRID_API_KEY}`, 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
      });
      await Promise.all(sendPromises);
    }

    return new Response(JSON.stringify({ success: true, invited: emails.length }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (error) {
    return new Response(JSON.stringify({ error: String(error) }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});

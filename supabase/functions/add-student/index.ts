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
    const caller = userData?.user ?? null;
    if (!caller) return new Response(JSON.stringify({ error: 'Invalid token' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    // Check caller role
    const { data: callerProfile } = await supabase.from('users').select('role').eq('id', caller.id).maybeSingle();
    if (!callerProfile || (callerProfile.role !== 'teacher' && callerProfile.role !== 'admin')) {
      return new Response(JSON.stringify({ error: 'Forbidden: requires teacher or admin role' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const body = await req.json();
    const email = (body.email || '').trim();
    const classId = body.class_id;
    if (!email || !classId) return new Response(JSON.stringify({ error: 'email and class_id required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    // Look for existing user by email
    const { data: existing } = await supabase.from('users').select('id').eq('email', email).maybeSingle();
    if (existing && existing.id) {
      // Enroll existing user
      const { error } = await supabase.from('class_enrollments').upsert({ class_id: classId, user_id: existing.id });
      if (error) throw error;
      return new Response(JSON.stringify({ success: true, enrolled: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // If user not found, create an invite
    const { error: insertError } = await supabase.from('class_invites').insert({ email, class_id: classId, invited_by: caller.id });
    if (insertError) throw insertError;

    return new Response(JSON.stringify({ success: true, invited: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (error) {
    return new Response(JSON.stringify({ error: String(error) }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});

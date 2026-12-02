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

    // Role assignment rules:
    // - Admin can assign any role
    // - Teacher can only assign the 'student' role
    const { data: callerProfile } = await supabase.from('users').select('role').eq('id', caller.id).maybeSingle();
    const callerRole = callerProfile?.role || null;
    if (!callerProfile || (callerRole !== 'admin' && callerRole !== 'teacher')) {
      return new Response(JSON.stringify({ error: 'Forbidden: admin or teacher only' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const body = await req.json();
    const targetUserId = body.user_id;
    const role = body.role;
    if (!targetUserId || !role) return new Response(JSON.stringify({ error: 'user_id and role required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    // Enforce teacher limitations: teachers may only assign 'student' role
    if (callerRole === 'teacher' && role !== 'student') {
      return new Response(JSON.stringify({ error: 'Forbidden: teachers can only assign student role' }), { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const { error } = await supabase.from('users').update({ role }).eq('id', targetUserId);
    if (error) throw error;

    return new Response(JSON.stringify({ success: true }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (error) {
    return new Response(JSON.stringify({ error: String(error) }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});

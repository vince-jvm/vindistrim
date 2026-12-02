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

    const form = await req.formData();
    const fileField = form.get('file');
    const bucket = String(form.get('bucket') || 'assignments');

    if (!fileField || !(fileField instanceof Blob)) {
      return new Response(JSON.stringify({ error: 'file is required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const filename = String(form.get('filename') || `upload_${Date.now()}`);
    const arrayBuffer = await fileField.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const path = `${Date.now()}_${filename}`;

    const { data: uploadData, error: uploadError } = await supabase.storage.from(bucket).upload(path, buffer, { upsert: false });
    if (uploadError) throw uploadError;

    // Return a signed download URL valid for 24 hours
    const expires = 60 * 60 * 24;
    const { data: urlData, error: urlErr } = await supabase.storage.from(bucket).createSignedUrl(path, expires);
    if (urlErr) throw urlErr;

    return new Response(JSON.stringify({ success: true, path, signedUrl: urlData.signedUrl }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (error) {
    return new Response(JSON.stringify({ error: String(error) }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});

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

    // Require authenticated user
    const { data: userData } = token ? await supabase.auth.getUser(token) : { data: { user: null } };
    const user = userData?.user ?? null;
    if (!user) return new Response(JSON.stringify({ error: 'Authentication required' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const body = await req.json();
    const prompt = body.prompt;
    if (!prompt) return new Response(JSON.stringify({ error: 'prompt required' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

    const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY');
    const MODEL = Deno.env.get('OPENAI_MODEL') || 'gpt-4o-mini';
    if (!OPENAI_API_KEY) return new Response(JSON.stringify({ error: 'OpenAI key not configured' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    // Rate limiting: max requests per minute
    const windowMs = 60 * 1000; // 1 minute
    const maxPerWindow = Number(Deno.env.get('AI_MAX_PER_MIN') || '15');
    const since = new Date(Date.now() - windowMs).toISOString();
    const { count } = await supabase.from('ai_usage').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', since);
    if (typeof count === 'number' && count >= maxPerWindow) {
      return new Response(JSON.stringify({ error: 'Rate limit exceeded' }), { status: 429, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    // Monthly quota enforcement for student plan
    try {
      const { data: sub } = await supabase.from('app_subscriptions').select('plan, current_period_start').eq('user_id', user.id).eq('status', 'active').order('updated_at', { ascending: false }).limit(1).maybeSingle();
      const plan = sub?.plan;
      if (plan === 'student') {
        // Count ai_usage in current period (30 days) or since current_period_start if present
        const periodStart = sub?.current_period_start ? new Date(sub.current_period_start) : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
        const { count: monthCount } = await supabase.from('ai_usage').select('id', { count: 'exact', head: true }).eq('user_id', user.id).gte('created_at', periodStart.toISOString());
        const monthlyLimit = Number(Deno.env.get('STUDENT_MONTHLY_LIMIT') || '25');
        if (typeof monthCount === 'number' && monthCount >= monthlyLimit) {
          return new Response(JSON.stringify({ error: 'Monthly quota exceeded' }), { status: 402, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
        }
      }
    } catch (err) {
      // ignore subscription check errors
      console.error('Subscription check failed', err);
    }

    const messages = [
      { role: 'system', content: body.system || 'You are a helpful assistant that writes clear, structured academic content for students.' },
      { role: 'user', content: prompt },
    ];

    const openaiResp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({ model: MODEL, messages, temperature: body.temperature ?? 0.7, max_tokens: body.max_tokens ?? 800 }),
    });

    const json = await openaiResp.json();
    const text = json?.choices?.[0]?.message?.content ?? json?.choices?.[0]?.text ?? JSON.stringify(json);

    // If a file_url param was provided, try to fetch and extract text from supported formats
    if (body.file_url) {
      try {
        const fileResp = await fetch(body.file_url);
        const contentType = fileResp.headers.get('content-type') || '';
        const buffer = await fileResp.arrayBuffer();
        let extracted = '';

        if (contentType.includes('pdf') || body.file_url.endsWith('.pdf')) {
          // pdf-parse
          try {
            const pdf = await import('npm:pdf-parse');
            const data = await pdf.default(Buffer.from(buffer));
            extracted = data.text || '';
          } catch (pdfErr) {
            console.error('PDF parse failed', pdfErr);
          }
        } else if (contentType.includes('officedocument') || body.file_url.endsWith('.docx') || contentType.includes('msword')) {
          try {
            const mammoth = await import('npm:mammoth');
            const arrayBuffer = Buffer.from(buffer);
            const result = await mammoth.extractRawText({ buffer: arrayBuffer });
            extracted = result.value || '';
          } catch (docErr) {
            console.error('DOCX parse failed', docErr);
          }
        } else {
          // fallback: decode as text
          try {
            extracted = new TextDecoder().decode(new Uint8Array(buffer));
          } catch {}
        }

        // Build prompt that instructs model to read file and follow instructions
        const userInstr = body.user_instructions || '';
        const mode = body.mode || 'detailed';
        const followUpContext = body.prev_text ? `Previous response: ${body.prev_text}\n\n` : '';
        const finalPrompt = `${followUpContext}Read the following document extracted text and follow the instructions below.\n\nDOCUMENT:\n${extracted}\n\nINSTRUCTIONS:\n${userInstr}\n\nRESPONSE FORMAT: Provide both a ${mode === 'short' ? 'short' : 'detailed'} answer and a concise short answer labeled 'Short Answer'. For math, include step-by-step solutions where appropriate.`;

        // Call OpenAI again with constructed prompt
        const followResp = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${OPENAI_API_KEY}` },
          body: JSON.stringify({ model: MODEL, messages: [{ role: 'system', content: 'You are an academic assistant.' }, { role: 'user', content: finalPrompt }], temperature: body.temperature ?? 0.2, max_tokens: body.max_tokens ?? 1200 }),
        });
        const followJson = await followResp.json();
        const followText = followJson?.choices?.[0]?.message?.content ?? followJson?.choices?.[0]?.text ?? JSON.stringify(followJson);

        // Log usage if available
        try {
          const usage = followJson?.usage ?? null;
          const promptSummary = (userInstr || '').slice(0, 300);
          await supabase.from('ai_usage').insert([{ user_id: user.id, model: MODEL, prompt_summary: promptSummary, prompt_tokens: usage?.prompt_tokens ?? null, completion_tokens: usage?.completion_tokens ?? null, total_tokens: usage?.total_tokens ?? null }]);
        } catch (logErr) { console.error('Failed to log follow-up usage', logErr); }

        return new Response(JSON.stringify({ text: followText }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      } catch (fileErr) {
        console.error('File processing failed', fileErr);
      }
    }

    // Log usage (if available) and create a simple usage row
    try {
      const usage = json?.usage ?? null;
      const promptSummary = prompt.slice(0, 300);
      const promptTokens = usage?.prompt_tokens ?? null;
      const completionTokens = usage?.completion_tokens ?? null;
      const totalTokens = usage?.total_tokens ?? null;

      await supabase.from('ai_usage').insert([{ user_id: user.id, model: MODEL, prompt_summary: promptSummary, prompt_tokens: promptTokens, completion_tokens: completionTokens, total_tokens: totalTokens }]);
    } catch (logErr) {
      // swallow logging errors
      console.error('Failed to log AI usage', logErr);
    }

    return new Response(JSON.stringify({ text }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (error) {
    return new Response(JSON.stringify({ error: String(error) }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});

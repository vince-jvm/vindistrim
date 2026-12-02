// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );

  try {
    // Authenticate user
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '');
    const { data: userData } = token ? await supabase.auth.getUser(token) : { data: { user: null } };
    const user = userData?.user ?? null;

    if (!user) {
      return new Response(
        JSON.stringify({ error: 'Authentication required' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const body = await req.json();
    const { documentId, expansionPrompt } = body;

    if (!documentId || !expansionPrompt) {
      return new Response(
        JSON.stringify({ error: 'documentId and expansionPrompt required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Verify document belongs to user
    const { data: document } = await supabase
      .from('ai_assignment_documents')
      .select('id, generated_content, title')
      .eq('id', documentId)
      .eq('user_id', user.id)
      .single();

    if (!document) {
      return new Response(
        JSON.stringify({ error: 'Document not found' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Check subscription for paid users (expansions count as requests)
    const { data: subscription } = await supabase
      .from('app_subscriptions')
      .select('plan_name, status')
      .eq('user_id', user.id)
      .eq('status', 'active')
      .single();

    const canExpand = !!subscription && ['student', 'scholar', 'enterprise'].includes(subscription.plan_name);

    if (!canExpand) {
      return new Response(
        JSON.stringify({ error: 'Subscription required for content expansion. Please upgrade your plan.' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const OPENAI_API_KEY = Deno.env.get('OPENAI_API_KEY');
    const MODEL = Deno.env.get('OPENAI_MODEL') || 'gpt-4o-mini';

    if (!OPENAI_API_KEY) {
      return new Response(
        JSON.stringify({ error: 'OpenAI key not configured' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Get the latest version from expansion history
    const { data: history } = await supabase
      .from('ai_expansion_history')
      .select('version, content')
      .eq('document_id', documentId)
      .order('version', { ascending: false })
      .limit(1)
      .single();

    const currentVersion = history?.version || 1;
    const currentContent = history?.content || document.generated_content;

    // Call OpenAI to expand content
    const prompt = `You are an expert academic writing assistant. A student wants you to expand and improve their assignment content.

Current Assignment Title: "${document.title}"

Current Content (${currentContent.length} characters):
${currentContent}

Student's Expansion Request:
"${expansionPrompt}"

Please:
1. Expand the content based on their request
2. Maintain all previously generated content
3. Add new sections or deepen existing ones as requested
4. Keep academic tone and structure
5. Ensure logical flow and coherence
6. Return the COMPLETE expanded assignment (not just the new parts)

Please provide the complete expanded assignment:`;

    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${OPENAI_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          {
            role: 'system',
            content: 'You are an expert academic writing assistant helping tertiary students expand and improve their assignments while preserving previous content.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.7,
        max_tokens: 3500,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`OpenAI API error: ${error.error?.message || 'Unknown error'}`);
    }

    const data = await response.json();
    const expandedContent = data.choices?.[0]?.message?.content || '';

    // Update document with expanded content
    const { error: updateError } = await supabase
      .from('ai_assignment_documents')
      .update({
        generated_content: expandedContent,
        updated_at: new Date().toISOString(),
      })
      .eq('id', documentId)
      .eq('user_id', user.id);

    if (updateError) throw updateError;

    // Record expansion in history
    const { error: historyError } = await supabase
      .from('ai_expansion_history')
      .insert({
        document_id: documentId,
        version: currentVersion + 1,
        content: expandedContent,
        expansion_prompt: expansionPrompt,
      });

    if (historyError) throw historyError;

    return new Response(
      JSON.stringify({
        success: true,
        expandedContent,
        newVersion: currentVersion + 1,
        message: 'Content expanded successfully. Your previous content is preserved in version history.',
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('Expansion Error:', error);
    return new Response(
      JSON.stringify({
        error: error.message || 'Failed to expand assignment',
        details: error.toString(),
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

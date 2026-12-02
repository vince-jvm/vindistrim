// @ts-nocheck
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import * as pdfParse from "https://esm.sh/pdf-parse";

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
    const { documentId, documentTitle, extractedText, fileType } = body;

    if (!documentId || !extractedText) {
      return new Response(
        JSON.stringify({ error: 'documentId and extractedText required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Check if user has free generation left
    const { data: generations } = await supabase
      .from('ai_generations')
      .select('id')
      .eq('user_id', user.id)
      .eq('free_generation', true);

    const freeGenerationsUsed = generations?.length || 0;
    const hasFreeGenerationLeft = freeGenerationsUsed === 0;

    // Check subscription status if no free generations left
    let canGenerate = hasFreeGenerationLeft;
    if (!canGenerate) {
      const { data: subscription } = await supabase
        .from('app_subscriptions')
        .select('plan_name, status')
        .eq('user_id', user.id)
        .eq('status', 'active')
        .single();

      canGenerate = !!subscription && ['student', 'scholar', 'enterprise'].includes(subscription.plan_name);
    }

    if (!canGenerate) {
      return new Response(
        JSON.stringify({ error: 'Free generation used. Please upgrade to generate more assignments.' }),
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

    // Generate assignment using OpenAI
    const prompt = `You are an academic writing assistant for tertiary students. A student has uploaded a document for an assignment: "${documentTitle}".

Here is the content from their uploaded document:
${extractedText.substring(0, 3000)} ${extractedText.length > 3000 ? '...[content truncated]' : ''}

Based on this content and your knowledge, please:
1. Generate a comprehensive, well-structured full assignment/project paper
2. Include proper formatting with sections, headings, and paragraphs
3. Expand on the key concepts and ideas from the source material
4. Add relevant analysis and insights
5. Ensure academic tone and proper citation references

Please generate the complete assignment now:`;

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
            content: 'You are an expert academic writing assistant helping tertiary students develop comprehensive assignments and research projects.',
          },
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.7,
        max_tokens: 3000,
      }),
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(`OpenAI API error: ${error.error?.message || 'Unknown error'}`);
    }

    const data = await response.json();
    const generatedContent = data.choices?.[0]?.message?.content || '';

    // Update document with generated content
    const { error: updateError } = await supabase
      .from('ai_assignment_documents')
      .update({
        generated_content: generatedContent,
        status: 'ready',
        updated_at: new Date().toISOString(),
      })
      .eq('id', documentId)
      .eq('user_id', user.id);

    if (updateError) throw updateError;

    // Record generation (free or paid)
    const { error: recordError } = await supabase
      .from('ai_generations')
      .insert({
        user_id: user.id,
        document_id: documentId,
        free_generation: hasFreeGenerationLeft,
      });

    if (recordError) throw recordError;

    // Create initial expansion history entry
    const { error: historyError } = await supabase
      .from('ai_expansion_history')
      .insert({
        document_id: documentId,
        version: 1,
        content: generatedContent,
        expansion_prompt: null,
      });

    if (historyError) throw historyError;

    return new Response(
      JSON.stringify({
        success: true,
        generatedContent,
        isFreeGeneration: hasFreeGenerationLeft,
        message: hasFreeGenerationLeft
          ? 'Assignment generated using your free generation'
          : 'Assignment generated with your paid subscription',
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  } catch (error) {
    console.error('AI Generation Error:', error);
    return new Response(
      JSON.stringify({
        error: error.message || 'Failed to generate assignment',
        details: error.toString(),
      }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    );
  }
});

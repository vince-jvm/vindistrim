type MarketingModelProvider = 'ollama' | 'openai';

const provider = (): MarketingModelProvider =>
  Deno.env.get('AI_MARKETING_MODEL_PROVIDER')?.toLowerCase() === 'ollama' ? 'ollama' : 'openai';

export function marketingModelStatus() {
  const selectedProvider = provider();
  const model = selectedProvider === 'ollama'
    ? Deno.env.get('OLLAMA_MODEL') || 'qwen3:4b'
    : Deno.env.get('OPENAI_MARKETING_MODEL') || 'gpt-6-luna';
  const configured = selectedProvider === 'ollama'
    ? !!(Deno.env.get('OLLAMA_BASE_URL') && Deno.env.get('OLLAMA_API_KEY'))
    : !!Deno.env.get('OPENAI_API_KEY');
  return { provider: selectedProvider, model, configured };
}

export async function requestMarketingJson(
  openAiApiKey: string | undefined,
  instructions: string,
  input: string,
  maxOutputTokens: number,
  timeoutMs = 120_000,
): Promise<string> {
  if (provider() === 'ollama') {
    const baseUrl = Deno.env.get('OLLAMA_BASE_URL');
    const apiKey = Deno.env.get('OLLAMA_API_KEY');
    if (!baseUrl || !apiKey) throw new Error('Configure the private Ollama URL and backend API token in Supabase Edge Function secrets.');

    let endpoint: URL;
    try {
      endpoint = new URL(baseUrl);
    } catch {
      throw new Error('OLLAMA_BASE_URL must be a valid HTTPS URL.');
    }
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password) {
      throw new Error('OLLAMA_BASE_URL must use HTTPS and must not contain credentials.');
    }

    const basePath = endpoint.pathname.replace(/\/+$/, '');
    const response = await fetch(new URL(`${basePath}/api/chat`, endpoint.origin), {
      method: 'POST',
      signal: AbortSignal.timeout(timeoutMs),
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: Deno.env.get('OLLAMA_MODEL') || 'qwen3:4b',
        stream: false,
        think: false,
        format: 'json',
        messages: [
          { role: 'system', content: `${instructions}\nReturn valid JSON only.` },
          { role: 'user', content: input },
        ],
        options: { num_predict: maxOutputTokens, temperature: 0.4 },
      }),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`Private Ollama inference failed (${response.status}).`);
    const output = payload.message?.content;
    if (typeof output !== 'string' || !output.trim()) throw new Error('Ollama returned no text output.');
    return output;
  }

  if (!openAiApiKey) throw new Error('Configure OPENAI_API_KEY or select the private Ollama provider.');
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${openAiApiKey}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
    body: JSON.stringify({
      model: Deno.env.get('OPENAI_MARKETING_MODEL') || 'gpt-6-luna',
      instructions: `${instructions}\nReturn valid JSON only.`,
      input,
      max_output_tokens: maxOutputTokens,
      text: { format: { type: 'json_object' } },
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error?.message || `OpenAI Responses API request failed (${response.status})`);
  if (payload.status === 'incomplete') throw new Error(`OpenAI response was incomplete (${payload.incomplete_details?.reason || 'unknown reason'}).`);

  const content = (payload.output ?? [])
    .filter((item: any) => item.type === 'message')
    .flatMap((item: any) => item.content ?? []);
  const refusal = content.find((item: any) => item.type === 'refusal');
  if (refusal) throw new Error(refusal.refusal || 'OpenAI declined the request.');
  const output = content.filter((item: any) => item.type === 'output_text').map((item: any) => item.text).join('');
  if (!output) throw new Error('OpenAI returned no text output.');
  return output;
}

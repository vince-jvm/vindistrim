// @ts-nocheck
import { Image } from 'https://deno.land/x/imagescript@1.3.0/mod.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

async function requestOpenAiJson(apiKey, instructions, input, maxOutputTokens) {
  const response = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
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
  const content = (payload.output ?? []).filter((item) => item.type === 'message').flatMap((item) => item.content ?? []);
  const refusal = content.find((item) => item.type === 'refusal');
  if (refusal) throw new Error(refusal.refusal || 'OpenAI declined the request.');
  const output = content.filter((item) => item.type === 'output_text').map((item) => item.text).join('');
  if (!output) throw new Error('OpenAI returned no text output.');
  return output;
}

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const GRAPH = 'https://graph.facebook.com';
const TIKTOK_API = 'https://open.tiktokapis.com/v2';
const ADS_BUCKET = 'marketing-ads';
const LOGO_BUCKET = 'store-logo';
const LOGO_PATH = 'branding/logo';
const BRAND_FONT_URL = 'https://raw.githubusercontent.com/google/fonts/main/ofl/lato/Lato-Bold.ttf';
const BRAND_LABEL = 'Designed by Vindistream';
const MAX_VIDEO_BYTES = 64 * 1024 * 1024;

const json = (payload, status = 200) => new Response(JSON.stringify(payload), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

async function openAi(path, apiKey, init) {
  const res = await fetch(`https://api.openai.com/v1/${path}`, { ...init, headers: { Authorization: `Bearer ${apiKey}`, ...(init.headers ?? {}) } });
  if (!res.ok) {
    const payload = await res.json().catch(() => ({}));
    const detail = payload.error?.message || payload.error?.code || '';
    throw new Error(`OpenAI ${path} request failed (${res.status}${detail ? `: ${detail}` : ''})`);
  }
  return res;
}

// Fails closed: a creative is never returned without the Vindistream logo and label.
async function brandImage(db, raw) {
  const { data: logoBlob, error: logoError } = await db.storage.from(LOGO_BUCKET).download(LOGO_PATH);
  if (logoError || !logoBlob) throw new Error('Upload the Vindistream logo in Admin > Branding before generating ad visuals.');
  const fontResponse = await fetch(BRAND_FONT_URL);
  if (!fontResponse.ok) throw new Error('Brand font could not be downloaded.');
  const image = await Image.decode(raw);
  let logo;
  try { logo = await Image.decode(new Uint8Array(await logoBlob.arrayBuffer())); }
  catch { throw new Error('The branding logo must be a PNG or JPEG file.'); }
  const barHeight = Math.round(image.height * 0.12);
  const barTop = image.height - barHeight;
  image.drawBox(1, barTop + 1, image.width, barHeight, Image.rgbaToColor(10, 14, 26, 235));
  logo.resize(Image.RESIZE_AUTO, Math.round(barHeight * 0.7));
  image.composite(logo, Math.round(barHeight * 0.3), barTop + Math.round((barHeight - logo.height) / 2));
  const label = await Image.renderText(new Uint8Array(await fontResponse.arrayBuffer()), Math.round(barHeight * 0.34), BRAND_LABEL, Image.rgbaToColor(255, 255, 255, 255));
  image.composite(label, image.width - label.width - Math.round(barHeight * 0.3), barTop + Math.round((barHeight - label.height) / 2));
  return image;
}

async function upload(db, path, bytes, contentType) {
  const { error } = await db.storage.from(ADS_BUCKET).upload(path, bytes, { contentType, upsert: false });
  if (error) throw new Error(`Could not store ad asset: ${error.message}`);
  return db.storage.from(ADS_BUCKET).getPublicUrl(path).data.publicUrl;
}

async function createBrandedImage(db, openAiKey, visualPrompt) {
  const prompt = `Professional, polished e-commerce advertising photograph for an online marketplace product. ${visualPrompt.slice(0, 800)}. Modern, clean composition, realistic lighting. Do not include any text, letters, watermarks, or logos. Keep the bottom 12% of the frame visually simple.`;
  const res = await openAi('images/generations', openAiKey, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'gpt-image-2.6-sunburst', prompt, size: '1536x1024', n: 1 }),
  });
  const payload = await res.json();
  const b64 = payload.data?.[0]?.b64_json;
  if (typeof b64 !== 'string') throw new Error('OpenAI returned no image.');
  const branded = await brandImage(db, Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
  const png = await branded.encode();
  const url = await upload(db, `images/${crypto.randomUUID()}.png`, png, 'image/png');
  const frame = await branded.clone().cover(1280, 720).encode();
  return { url, videoFrame: frame };
}

// Replicate image-to-video renders the branded seed frame.
async function createReplicateVideo(db, frame, prompt, maxWaitMs) {
  const token = Deno.env.get('REPLICATE_API_TOKEN') || '';
  if (!token) throw new Error('Set the REPLICATE_API_TOKEN Supabase secret to render videos.');
  const model = Deno.env.get('REPLICATE_VIDEO_MODEL') || 'wan-video/wan-2.2-i2v-fast';
  if (!/^[\w.-]+\/[\w.-]+$/.test(model)) throw new Error('REPLICATE_VIDEO_MODEL must look like owner/model.');
  const frameUrl = await upload(db, `frames/${crypto.randomUUID()}.png`, frame, 'image/png');
  const create = await fetch(`https://api.replicate.com/v1/models/${model}/predictions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ input: { image: frameUrl, prompt: prompt.slice(0, 1500) } }),
  });
  const prediction = await create.json();
  if (!create.ok || typeof prediction.urls?.get !== 'string') throw new Error(`Replicate video job was rejected: ${prediction.error || prediction.detail || `HTTP ${create.status}`}`);
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    const res = await fetch(prediction.urls.get, { headers: { Authorization: `Bearer ${token}` } });
    const current = await res.json();
    if (!res.ok) throw new Error('Replicate video status check failed.');
    if (current.status === 'failed' || current.status === 'canceled') throw new Error(current.error || 'Replicate video generation failed.');
    if (current.status === 'succeeded') {
      const output = Array.isArray(current.output) ? current.output[0] : (typeof current.output === 'string' ? current.output : current.output?.video);
      if (typeof output !== 'string' || !/^https:\/\//i.test(output)) throw new Error('Replicate returned no video file.');
      const videoResponse = await fetch(output);
      if (!videoResponse.ok) throw new Error('Replicate video could not be downloaded.');
      const bytes = new Uint8Array(await videoResponse.arrayBuffer());
      return { url: await upload(db, `videos/${crypto.randomUUID()}.mp4`, bytes, 'video/mp4'), bytes };
    }
  }
  throw new Error('Replicate video generation did not finish in time.');
}

async function createAdVideo(db, brandedFrame, videoPrompt, maxWaitMs = 170000) {
  const prompt = `${videoPrompt.slice(0, 800)}. Keep the Vindistream brand bar at the bottom of the frame visible for the whole clip. No additional text.`;
  return await createReplicateVideo(db, brandedFrame, prompt, maxWaitMs);
}

function graphVersion() {
  const version = Deno.env.get('META_GRAPH_API_VERSION') || '';
  if (!/^v\d+\.\d+$/.test(version)) throw new Error('Set META_GRAPH_API_VERSION (for example v21.0).');
  return version;
}

async function graphPost(path, body, token) {
  const res = await fetch(`${GRAPH}/${graphVersion()}/${path}`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const payload = await res.json();
  if (!res.ok) throw new Error(payload.error?.message || 'Meta publishing request failed');
  return payload;
}

async function publishCreative(body) {
  try {
    const platform = typeof body.platform === 'string' ? body.platform : '';
    const copy = typeof body.text === 'string' && body.text.trim() ? body.text.trim().slice(0, 2200) : '';
    const imageUrl = typeof body.image_url === 'string' && /^https:\/\//i.test(body.image_url) ? body.image_url : null;
    const videoUrl = typeof body.video_url === 'string' && /^https:\/\//i.test(body.video_url) ? body.video_url : null;
    if (!copy) return json({ error: 'Generate the campaign content before publishing.' }, 400);
    const caption = `${copy}\n\nDesigned by Vindistream`;
    if (platform === 'facebook') {
      const token = Deno.env.get('META_PAGE_ACCESS_TOKEN') || '';
      const pageId = Deno.env.get('META_PAGE_ID') || '';
      if (!token || !pageId) return json({ error: 'Connect META_PAGE_ACCESS_TOKEN and META_PAGE_ID to publish Facebook posts.' }, 503);
      const result = imageUrl
        ? await graphPost(`${encodeURIComponent(pageId)}/photos`, { url: imageUrl, caption }, token)
        : await graphPost(`${encodeURIComponent(pageId)}/feed`, { message: caption }, token);
      return json({ published: true, channel: 'facebook', post_id: result.post_id ?? result.id });
    }
    if (platform === 'instagram') {
      const token = Deno.env.get('META_PAGE_ACCESS_TOKEN') || '';
      const igId = Deno.env.get('META_IG_USER_ID') || '';
      if (!token || !igId) return json({ error: 'Connect META_PAGE_ACCESS_TOKEN and META_IG_USER_ID to publish Instagram posts.' }, 503);
      if (!imageUrl) return json({ error: 'Instagram posts need the generated image.' }, 400);
      const container = await graphPost(`${encodeURIComponent(igId)}/media`, { image_url: imageUrl, caption }, token);
      const published = await graphPost(`${encodeURIComponent(igId)}/media_publish`, { creation_id: container.id }, token);
      return json({ published: true, channel: 'instagram', post_id: published.id });
    }
    if (platform === 'tiktok') {
      const token = Deno.env.get('TIKTOK_ACCESS_TOKEN') || '';
      if (!token) return json({ error: 'Configure TIKTOK_ACCESS_TOKEN.' }, 503);
      if (!videoUrl) return json({ error: 'Generate the video creative before publishing to TikTok.' }, 400);
      const videoResponse = await fetch(videoUrl);
      if (!videoResponse.ok) return json({ error: 'TikTok video creative could not be loaded.' }, 502);
      const video = new Uint8Array(await videoResponse.arrayBuffer());
      if (!video.byteLength || video.byteLength > MAX_VIDEO_BYTES) return json({ error: 'Video must be between 1 byte and 64 MB.' }, 400);
      const privacy = Deno.env.get('TIKTOK_PRIVACY_LEVEL') || 'PUBLIC_TO_EVERYONE';
      const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8' };
      const creatorResponse = await fetch(`${TIKTOK_API}/post/publish/creator_info/query/`, { method: 'POST', headers, body: '{}' });
      const creator = await creatorResponse.json();
      if (!creatorResponse.ok || creator.error?.code !== 'ok') return json({ error: creator.error?.message || 'TikTok creator authorization failed.' }, 502);
      if (!(creator.data?.privacy_level_options ?? []).includes(privacy)) return json({ error: 'TIKTOK_PRIVACY_LEVEL must match a privacy option of the creator account.' }, 400);
      const initResponse = await fetch(`${TIKTOK_API}/post/publish/video/init/`, {
        method: 'POST', headers,
        body: JSON.stringify({
          post_info: { title: caption.slice(0, 2200), privacy_level: privacy, brand_organic_toggle: true, is_aigc: true },
          source_info: { source: 'FILE_UPLOAD', video_size: video.byteLength, chunk_size: video.byteLength, total_chunk_count: 1 },
        }),
      });
      const init = await initResponse.json();
      if (!initResponse.ok || init.error?.code !== 'ok' || typeof init.data?.publish_id !== 'string' || typeof init.data?.upload_url !== 'string') return json({ error: init.error?.message || 'TikTok did not accept the post.' }, 502);
      const uploadResponse = await fetch(init.data.upload_url, { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'Content-Range': `bytes 0-${video.byteLength - 1}/${video.byteLength}` }, body: video });
      if (!uploadResponse.ok) return json({ error: 'TikTok video upload failed.' }, 502);
      return json({ published: true, channel: 'tiktok', publish_id: init.data.publish_id, status: 'processing' });
    }
    if (platform === 'whatsapp') return json({ error: 'WhatsApp Business API is not connected. Copy the WhatsApp message and send it from your WhatsApp Business app.' }, 400);
    if (platform === 'email') return json({ error: 'Email campaigns are delivered from the AI Marketing Agent dashboard to the opted-in SendGrid list.' }, 400);
    return json({ error: 'Unsupported platform.' }, 400);
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Publish failed' }, 500);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  const supabase = createClient(
    Deno.env.get('SUPABASE_URL') ?? '',
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
  );

  try {
    const authHeader = req.headers.get('authorization') || '';
    const token = authHeader.replace(/^Bearer\s+/i, '');
    const { data: userData } = token ? await supabase.auth.getUser(token) : { data: { user: null } };
    const user = userData?.user ?? null;

    if (!user) {
      return new Response(JSON.stringify({ error: 'Authentication required' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const body = await req.json();
    if (body.action === 'publish') return await publishCreative(body);
    const openaiApiKey = Deno.env.get('OPENAI_API_KEY');

    if (!openaiApiKey) {
      return new Response(JSON.stringify({ error: 'OpenAI key not configured' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    const platform = ['facebook', 'instagram', 'tiktok', 'whatsapp', 'email'].includes(body.platform) ? body.platform : 'facebook';
    const adType = ['paid_ad', 'social_post', 'email', 'whatsapp', 'video_script'].includes(body.adType) ? body.adType : 'paid_ad';
    const format = body.format === 'video' ? 'video' : 'image';
    const prompt = `You are an expert e-commerce marketing assistant for VindiStream marketplace stores.
Create marketing content for the product below, prioritising a ${adType.replace(/_/g, ' ')} for ${platform}.
Product name: ${body.productName || 'Untitled product'}
Description: ${body.productDescription || 'No description provided'}
Price: ${body.price || 'Not specified'}
Goal: ${body.goal || 'Promote sales'}
Tone: ${body.tone || 'friendly and persuasive'}
Audience: ${body.audience || 'existing customers'}
Extra notes: ${body.notes || 'Keep it concise and conversion-focused'}

Return a JSON object with this exact shape:
{
  "emailSubject": "...",
  "emailBody": "...",
  "socialPost": "...",
  "instagramCaption": "...",
  "whatsappMessage": "...",
  "hashtags": ["tag1", "tag2"],
  "adCopy": "..."
}

Make the text compelling for email campaigns, social media posts, WhatsApp messages, and paid ads.`;

    const content = await requestOpenAiJson(openaiApiKey, 'You are a senior e-commerce marketing copywriter for an online marketplace.', prompt, 1800);

    const cleaned = content
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    let parsed = {};
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      parsed = { content };
    }

    // Branded creative assets: an image is always attempted; a video clip is rendered for the
    // video format, video scripts, and TikTok creatives.
    let imageUrl = null;
    let videoUrl = null;
    let visualError;
    let videoError;
    const visualPrompt = `${body.productName || 'Product'}: ${body.productDescription || ''}. Campaign goal: ${body.goal || 'promote sales'}.`;
    try {
      const creative = await createBrandedImage(supabase, openaiApiKey, visualPrompt);
      imageUrl = creative.url;
      if (format === 'video' || platform === 'tiktok' || adType === 'video_script') {
        try {
          videoUrl = (await createAdVideo(supabase, creative.videoFrame, visualPrompt)).url;
        } catch (error) {
          videoError = error instanceof Error ? error.message : 'Video generation failed';
        }
      }
    } catch (error) {
      visualError = error instanceof Error ? error.message : 'Branded visual failed';
    }

    return new Response(JSON.stringify({
      ...parsed, platform, ad_type: adType, format,
      image_url: imageUrl, video_url: videoUrl,
      visual_error: visualError, video_error: videoError,
    }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message || 'Failed to generate marketing content' }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

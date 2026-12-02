import { Image } from 'https://deno.land/x/imagescript@1.3.0/mod.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { marketingModelStatus, requestMarketingJson } from '../_shared/marketingModel.ts';

// ---- inlined from sendgridEmail.ts ----
async function executeSendGridEmail(db: any, actionId: string, content: any, audienceSize: number) {
  const apiKey = Deno.env.get('SENDGRID_API_KEY') || '';
  const listId = Deno.env.get('SENDGRID_OPTED_IN_LIST_ID') || '';
  const senderId = Number(Deno.env.get('SENDGRID_SENDER_ID'));
  const suppressionGroupId = Number(Deno.env.get('SENDGRID_SUPPRESSION_GROUP_ID'));
  let reserved = false;
  let scheduleAttempted = false;
  try {
    if (!apiKey || !listId || !Number.isInteger(senderId) || !Number.isInteger(suppressionGroupId)) throw new Error('SendGrid API key, opted-in list, sender ID, and suppression group ID are required.');
    const { error: claimError } = await db.rpc('reserve_marketing_delivery', { p_action_id: actionId, p_provider: 'sendgrid', p_channel: 'email', p_spend_bwp: 0, p_recipients: audienceSize });
    if (claimError) throw new Error(claimError.message || 'Email recipient cap rejected this send.');
    reserved = true;
    const escape = (line: string) => line.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    const image = typeof content.image_url === 'string' && /^https:\/\//i.test(content.image_url) ? `<p><img src="${escape(content.image_url).replaceAll('"', '&quot;')}" alt="Vindistream" style="max-width:100%" /></p>` : '';
    const html = `<html><body>${image}${String(content.body).split(/\r?\n/).map((line: string) => `<p>${escape(line)}</p>`).join('')}<p><small>Designed by Vindistream</small></p></body></html>`;
    const draftResponse = await fetch('https://api.sendgrid.com/v3/marketing/singlesends', {
      method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: `VindiStream ${content.title}`.slice(0, 100), send_to: { list_ids: [listId] }, email_config: { subject: content.title, html_content: html, plain_content: content.body, sender_id: senderId, suppression_group_id: suppressionGroupId } }),
    });
    const draft = await draftResponse.json();
    if (!draftResponse.ok || typeof draft.id !== 'string') throw new Error('SendGrid could not create the email send. Check sender, suppression, and audience configuration.');
    scheduleAttempted = true;
    const sendResponse = await fetch(`https://api.sendgrid.com/v3/marketing/singlesends/${encodeURIComponent(draft.id)}/schedule`, {
      method: 'PUT', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ send_at: 'now' }),
    });
    if (!sendResponse.ok) throw new Error('SendGrid email draft was created but could not be scheduled. Review it in SendGrid before retrying.');
    await db.from('marketing_delivery_usage').update({ status: 'sent', external_id: draft.id, completed_at: new Date().toISOString() }).eq('action_id', actionId).eq('status', 'reserved');
    const { data, error } = await db.from('ai_agent_actions').update({ status: 'completed', completed_at: new Date().toISOString(), result: { provider: 'sendgrid', single_send_id: draft.id, recipients: audienceSize, scope: 'configured opted-in list' } }).eq('id', actionId).eq('status', 'processing').select().single();
    if (error) throw error;
    return data;
  } catch (error) {
    // Keep the cap reservation if the provider schedule call was attempted: a timeout may
    // leave delivery outcome unknown, so releasing capacity could permit duplicate sends.
    if (reserved && !scheduleAttempted) await db.from('marketing_delivery_usage').update({ status: 'failed', completed_at: new Date().toISOString() }).eq('action_id', actionId).eq('status', 'reserved');
    await db.from('ai_agent_actions').update({ status: 'failed', completed_at: new Date().toISOString(), result: { provider: 'sendgrid', error: error instanceof Error ? error.message : 'Send failed' } }).eq('id', actionId).eq('status', 'processing');
    throw error;
  }
}
// ---- inlined from tiktok.ts ----
const API = 'https://open.tiktokapis.com/v2';
const MAX_SINGLE_CHUNK_BYTES = 64 * 1024 * 1024;

const tiktokConfigured = () => !!Deno.env.get('TIKTOK_ACCESS_TOKEN');

async function publishTikTokVideo(caption: string, video: Uint8Array) {
  const token = Deno.env.get('TIKTOK_ACCESS_TOKEN') || '';
  const requestedPrivacy = Deno.env.get('TIKTOK_PRIVACY_LEVEL') || 'PUBLIC_TO_EVERYONE';
  if (!token) throw new Error('Set TIKTOK_ACCESS_TOKEN.');
  if (!video.byteLength || video.byteLength > MAX_SINGLE_CHUNK_BYTES) throw new Error('Video must be between 1 byte and 64 MB.');
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json; charset=UTF-8' };

  const creatorResponse = await fetch(`${API}/post/publish/creator_info/query/`, { method: 'POST', headers, body: '{}' });
  const creator = await creatorResponse.json();
  if (!creatorResponse.ok || creator.error?.code !== 'ok') throw new Error(creator.error?.message || 'TikTok creator authorization failed.');
  if (!(creator.data?.privacy_level_options ?? []).includes(requestedPrivacy)) throw new Error('TIKTOK_PRIVACY_LEVEL must match a privacy option returned by the authorized creator account.');

  const init = await fetch(`${API}/post/publish/video/init/`, {
    method: 'POST', headers,
    // Platform-level AI disclosure stays on: the video is generated by OpenAI.
    body: JSON.stringify({
      post_info: { title: caption.slice(0, 2200), privacy_level: requestedPrivacy, brand_organic_toggle: true, is_aigc: true },
      source_info: { source: 'FILE_UPLOAD', video_size: video.byteLength, chunk_size: video.byteLength, total_chunk_count: 1 },
    }),
  });
  const result = await init.json();
  if (!init.ok || result.error?.code !== 'ok' || typeof result.data?.publish_id !== 'string' || typeof result.data?.upload_url !== 'string') {
    throw new Error(result.error?.message || 'TikTok did not accept the scheduled post.');
  }
  const upload = await fetch(result.data.upload_url, {
    method: 'PUT',
    headers: { 'Content-Type': 'video/mp4', 'Content-Range': `bytes 0-${video.byteLength - 1}/${video.byteLength}` },
    body: video,
  });
  if (!upload.ok) throw new Error('TikTok video upload failed.');
  return { publish_id: result.data.publish_id, status: 'processing', privacy_level: requestedPrivacy };
}
// ---- inlined from metaSocial.ts ----
const GRAPH = 'https://graph.facebook.com';
const MAX_SOCIAL_POSTS_PER_DAY = 5;
const SOCIAL_CHANNELS = ['facebook', 'instagram', 'tiktok'] as const;
type SocialChannel = typeof SOCIAL_CHANNELS[number];
type MetaSocialChannel = Exclude<SocialChannel, 'tiktok'>;

interface SocialTargeting {
  age_min: number; age_max: number; genders: number[]; countries: string[]; interests: string[];
}

const graphVersion = () => {
  const version = Deno.env.get('META_GRAPH_API_VERSION') || '';
  if (!/^v\d+\.\d+$/.test(version)) throw new Error('Set META_GRAPH_API_VERSION (for example v21.0).');
  return version;
};

const socialConfigured = () => !!(Deno.env.get('META_PAGE_ACCESS_TOKEN') && (Deno.env.get('META_PAGE_ID') || Deno.env.get('META_IG_USER_ID')));
const socialChannelConfigured = (channel: MetaSocialChannel) => !!(Deno.env.get('META_PAGE_ACCESS_TOKEN') && (channel === 'facebook' ? Deno.env.get('META_PAGE_ID') : Deno.env.get('META_IG_USER_ID')));

async function suggestTargeting(modelApiKey: string | undefined, input: { audience: string; objective?: string | null; copy: string }): Promise<SocialTargeting> {
  const output = await requestMarketingJson(modelApiKey, 'Choose Facebook audience targeting for a VindiStream live streaming post. Use only broad, non-sensitive attributes. Return JSON with age_min (18-65), age_max (18-65), genders (array of 1 and/or 2, empty for all), countries (ISO 3166-1 alpha-2 codes), and interests (up to 5 generic interest keywords such as "Live streaming"). Never use health, religion, politics, ethnicity, or sexual-orientation interests.', JSON.stringify(input), 400);
  const raw = JSON.parse(output);
  const ageMin = Math.min(65, Math.max(18, Math.round(Number(raw.age_min) || 18)));
  const ageMax = Math.min(65, Math.max(ageMin, Math.round(Number(raw.age_max) || 65)));
  return {
    age_min: ageMin, age_max: ageMax,
    genders: Array.isArray(raw.genders) ? raw.genders.filter((g: unknown) => g === 1 || g === 2) : [],
    countries: Array.isArray(raw.countries) ? raw.countries.filter((c: unknown): c is string => typeof c === 'string' && /^[A-Za-z]{2}$/.test(c)).map((c: string) => c.toUpperCase()).slice(0, 10) : [],
    interests: Array.isArray(raw.interests) ? raw.interests.filter((i: unknown): i is string => typeof i === 'string').map((i: string) => i.slice(0, 60)).slice(0, 5) : [],
  };
}

async function resolveInterests(names: string[], token: string) {
  const version = graphVersion();
  const found: Array<{ id: string; name: string }> = [];
  for (const name of names) {
    const params = new URLSearchParams({ type: 'adinterest', q: name, limit: '1' });
    const res = await fetch(`${GRAPH}/${version}/search?${params}`, { headers: { Authorization: `Bearer ${token}` } });
    const body = await res.json();
    const hit = res.ok ? body.data?.[0] : null;
    if (hit?.id && hit?.name) found.push({ id: String(hit.id), name: String(hit.name) });
  }
  return found;
}

async function graphPost(path: string, body: Record<string, unknown>, token: string) {
  const res = await fetch(`${GRAPH}/${graphVersion()}/${path}`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const payload = await res.json();
  if (!res.ok) throw new Error(payload.error?.message || 'Meta publishing request failed');
  return payload;
}

async function publishSocialPost(channel: MetaSocialChannel, content: { title: string; body: string }, targeting: SocialTargeting, imageUrl?: string | null) {
  const token = Deno.env.get('META_PAGE_ACCESS_TOKEN') || '';
  if (!token) throw new Error('META_PAGE_ACCESS_TOKEN is not configured.');
  const text = `${content.body}`.slice(0, 1900) + '\n\nDesigned by Vindistream';
  if (channel === 'facebook') {
    const pageId = Deno.env.get('META_PAGE_ID');
    if (!pageId) throw new Error('META_PAGE_ID is not configured.');
    const interests = await resolveInterests(targeting.interests, token);
    const feedTargeting: Record<string, unknown> = { age_min: targeting.age_min, age_max: targeting.age_max };
    if (targeting.genders.length) feedTargeting.genders = targeting.genders;
    if (targeting.countries.length) feedTargeting.geo_locations = { countries: targeting.countries };
    if (interests.length) feedTargeting.interests = interests;
    const result = imageUrl && /^https:\/\//i.test(imageUrl)
      ? await graphPost(`${encodeURIComponent(pageId)}/photos`, { url: imageUrl, caption: text, feed_targeting: feedTargeting }, token)
      : await graphPost(`${encodeURIComponent(pageId)}/feed`, { message: text, feed_targeting: feedTargeting }, token);
    return { channel, post_id: result.post_id ?? result.id, applied_targeting: feedTargeting };
  }
  const igId = Deno.env.get('META_IG_USER_ID');
  if (!igId) throw new Error('META_IG_USER_ID is not configured.');
  if (!imageUrl || !/^https:\/\//i.test(imageUrl)) throw new Error('Instagram posts need a public https image URL.');
  const container = await graphPost(`${encodeURIComponent(igId)}/media`, { image_url: imageUrl, caption: text.slice(0, 2200) }, token);
  const published = await graphPost(`${encodeURIComponent(igId)}/media_publish`, { creation_id: container.id }, token);
  // Instagram organic posts cannot be audience-restricted by the API; targeting is advisory there.
  return { channel, post_id: published.id, applied_targeting: null };
}
// ---- inlined from adCreative.ts ----

const BRAND_LABEL = 'Designed by Vindistream';
const ADS_BUCKET = 'marketing-ads';
const LOGO_BUCKET = 'store-logo';
const LOGO_PATH = 'branding/logo';
const BRAND_FONT_URL = 'https://raw.githubusercontent.com/google/fonts/main/ofl/lato/Lato-Bold.ttf';

async function openAi(path: string, apiKey: string, init: RequestInit) {
  const res = await fetch(`https://api.openai.com/v1/${path}`, { ...init, headers: { Authorization: `Bearer ${apiKey}`, ...(init.headers ?? {}) } });
  if (!res.ok) {
    const payload = await res.json().catch(() => ({}));
    throw new Error(payload.error?.message || `OpenAI ${path} request failed`);
  }
  return res;
}

// Fails closed: an ad is never returned without the Vindistream logo and label.
async function brandImage(db: any, raw: Uint8Array) {
  const { data: logoBlob, error: logoError } = await db.storage.from(LOGO_BUCKET).download(LOGO_PATH);
  if (logoError || !logoBlob) throw new Error('Upload the Vindistream logo in Admin > Branding before generating ads.');
  const fontResponse = await fetch(BRAND_FONT_URL);
  if (!fontResponse.ok) throw new Error('Brand font could not be downloaded.');

  const image = await Image.decode(raw);
  let logo: Image;
  try { logo = (await Image.decode(new Uint8Array(await logoBlob.arrayBuffer()))) as Image; }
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

async function upload(db: any, path: string, bytes: Uint8Array, contentType: string) {
  const { error } = await db.storage.from(ADS_BUCKET).upload(path, bytes, { contentType, upsert: false });
  if (error) throw new Error(`Could not store ad asset: ${error.message}`);
  return db.storage.from(ADS_BUCKET).getPublicUrl(path).data.publicUrl as string;
}

interface BrandedImage { url: string; videoFrame: Uint8Array }

async function createBrandedImage(db: any, openAiKey: string, visualPrompt: string): Promise<BrandedImage> {
  const prompt = `Professional, polished advertising photograph or illustration for a live-streaming platform. ${visualPrompt.slice(0, 800)}. Modern, clean composition, realistic lighting. Do not include any text, letters, watermarks, or logos. Keep the bottom 12% of the frame visually simple.`;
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
  const frame = await (branded.clone() as Image).cover(1280, 720).encode();
  return { url, videoFrame: frame };
}

async function createAdVideo(db: any, brandedFrame: Uint8Array, videoPrompt: string, maxWaitMs = 110_000) {
  const token = Deno.env.get('REPLICATE_API_TOKEN') || '';
  if (!token) throw new Error('Set the REPLICATE_API_TOKEN Supabase secret to render videos.');
  const model = Deno.env.get('REPLICATE_VIDEO_MODEL') || 'wan-video/wan-2.2-i2v-fast';
  if (!/^[\w.-]+\/[\w.-]+$/.test(model)) throw new Error('REPLICATE_VIDEO_MODEL must look like owner/model.');
  const frameUrl = await upload(db, `frames/${crypto.randomUUID()}.png`, brandedFrame, 'image/png');
  const create = await fetch(`https://api.replicate.com/v1/models/${model}/predictions`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ input: { image: frameUrl, prompt: `${videoPrompt.slice(0, 800)}. Keep the Vindistream brand bar at the bottom of the frame visible for the whole clip. No additional text.` } }),
  });
  const prediction = await create.json();
  if (!create.ok || typeof prediction.urls?.get !== 'string') throw new Error(`Replicate video job was rejected: ${prediction.error || prediction.detail || `HTTP ${create.status}`}`);
  const deadline = Date.now() + maxWaitMs;
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 5000));
    const statusResponse = await fetch(prediction.urls.get, { headers: { Authorization: `Bearer ${token}` } });
    const status = await statusResponse.json();
    if (!statusResponse.ok) throw new Error('Replicate video status check failed.');
    if (status.status === 'failed' || status.status === 'canceled') throw new Error(status.error || 'Replicate video generation failed.');
    if (status.status === 'succeeded') {
      const output = Array.isArray(status.output) ? status.output[0] : (typeof status.output === 'string' ? status.output : status.output?.video);
      if (typeof output !== 'string' || !/^https:\/\//i.test(output)) throw new Error('Replicate returned no video file.');
      const videoResponse = await fetch(output);
      if (!videoResponse.ok) throw new Error('Replicate video could not be downloaded.');
      const bytes = new Uint8Array(await videoResponse.arrayBuffer());
      return { url: await upload(db, `videos/${crypto.randomUUID()}.mp4`, bytes, 'video/mp4'), bytes };
    }
  }
  throw new Error('Replicate video generation did not finish in time.');
}


const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  const secret = Deno.env.get('AI_MARKETING_CRON_SECRET');
  if (!secret || req.headers.get('x-cron-secret') !== secret) return json({ error: 'Unauthorized' }, 401);
  if (Deno.env.get('AI_MARKETING_AGENT_PAUSED') === 'true') return json({ paused: true }, 423);
  const url = Deno.env.get('SUPABASE_URL') ?? '';
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!url || !key) return json({ error: 'Server configuration is incomplete' }, 500);
  const db = createClient(url, key);
  const { data: settings, error: settingsError } = await db.from('ai_agent_settings').select('mode,status').eq('singleton', true).maybeSingle();
  if (settingsError) return json({ error: settingsError.message }, 500);
  if (settings?.status === 'paused') return json({ paused: true });
  const mode = settings?.mode ?? 'copilot';
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const [goals, campaigns, campaignMetrics, users, channels, streams, registrations, adminUser] = await Promise.all([
    db.from('marketing_goals').select('id,name,target_metric,target_value').eq('status', 'active').limit(20),
    db.from('marketing_campaigns').select('id,name,status').eq('status', 'active').limit(50),
    db.from('marketing_metrics').select('campaign_id,metric_name,metric_value,measured_at').not('campaign_id', 'is', null).gte('measured_at', since).order('measured_at', { ascending: false }).limit(500),
    db.from('users').select('id', { count: 'exact', head: true }),
    db.from('tv_channels').select('id', { count: 'exact', head: true }),
    db.from('streams').select('id', { count: 'exact', head: true }),
    db.from('users').select('id', { count: 'exact', head: true }).not('created_at', 'is', null),
    db.from('users').select('id').or('is_admin.eq.true,role.eq.admin').limit(1).maybeSingle(),
  ]);
  const queryError = [goals, campaigns, campaignMetrics, users, channels, streams, registrations, adminUser].find((result) => result.error)?.error;
  if (queryError) return json({ error: queryError.message }, 500);
  const business = { users: users.count ?? 0, channels: channels.count ?? 0, streams: streams.count ?? 0, registrations: registrations.count ?? 0 };
  const [visitors, recentRegistrations] = await Promise.all([
    db.from('site_visitor_events').select('visitor_session_id').eq('event_type', 'session_start').gte('created_at', since).limit(10000),
    db.from('users').select('id', { count: 'exact', head: true }).gte('created_at', since),
  ]);
  const visitorError = visitors.error ?? recentRegistrations.error;
  if (visitorError) return json({ error: visitorError.message }, 500);
  const sessions30d = new Set((visitors.data ?? []).map((item) => item.visitor_session_id)).size;
  const conversions30d = recentRegistrations.count ?? 0;
  const conversionRate30d = sessions30d ? Math.round((conversions30d / sessions30d) * 10000) / 100 : 0;
  const results: Array<{ step: string; status: string }> = [];
  const audit = async (action_type: string, action_name: string, reason: string, result: Record<string, unknown>, status = 'completed') => {
    const { error } = await db.from('ai_agent_actions').insert({ action_type, action_name, reason, result, status, mode, actor_id: null });
    return error;
  };

  const analyzeError = await audit('analyze', 'scheduled_analyze', 'Analyzed platform activity using aggregate counters and active marketing goals.', { active_goals: goals.data?.length ?? 0, business });
  results.push({ step: 'Analyze', status: analyzeError ? 'failed' : 'completed' });

  const planResult = { goals: (goals.data ?? []).map(({ id, name, target_metric }) => ({ id, name, target_metric })), note: 'Review campaign alignment and conversion performance.' };
  const planError = await audit('plan', 'scheduled_plan', 'Prepared recommendations for current goals from aggregate business signals.', planResult);
  results.push({ step: 'Plan', status: planError ? 'failed' : 'completed' });

  const socialDayStart = new Date();
  socialDayStart.setUTCHours(0, 0, 0, 0);
  const { data: existingSocialRun, error: socialRunLookupError } = await db.from('ai_agent_actions').select('id')
    .in('action_name', ['scheduled_social_publish', 'scheduled_social_publish_skipped'])
    .gte('created_at', socialDayStart.toISOString()).limit(1).maybeSingle();
  const createSocialContentToday = mode === 'autonomous' && !socialRunLookupError && !existingSocialRun;
  if (socialRunLookupError) results.push({ step: 'Social publishing', status: 'failed (could not check daily schedule)' });

  let createdContentId: string | null = null;
  let createdBody = '';
  let createdTitle = '';
  let socialContentId: string | null = null;
  let socialCaption = '';
  let adImageUrl = '';
  let adVideo: Uint8Array | null = null;
  let creativeNote = '';
  let createFailure = '';
  let autonomousCampaignAlreadyRan = false;
  let autonomousCampaignClaimed = false;
  if (mode === 'autonomous') {
    if (!adminUser.data?.id) {
      createFailure = 'No administrator account is available for campaign attribution.';
    } else {
      const { data: claim, error: claimError } = await db.rpc('claim_ai_marketing_scheduled_campaign_run');
      if (claimError) createFailure = `Could not reserve today’s autonomous campaign run: ${claimError.message}`;
      else if (claim === true) autonomousCampaignClaimed = true;
      else autonomousCampaignAlreadyRan = true;
    }
  }
  if (mode === 'autonomous' && autonomousCampaignClaimed) {
    const openAiKey = Deno.env.get('OPENAI_API_KEY');
    if (!marketingModelStatus().configured) {
      createFailure = 'The selected backend text model is not configured.';
    } else {
      try {
        const generated = await requestMarketingJson(openAiKey, 'Create accurate VindiStream campaign content. Do not invent features, offers, discounts, results, or customer facts. Return JSON with subject (max 80 chars), body (email under 150 words ending with a clear call to action), social_caption (platform-neutral caption under 100 words with a clear call to action and no unsupported claims), image_prompt (one sentence describing a professional advertising visual, no text or logos), and video_prompt (one sentence describing a professional ad scene for a video-generation provider, with no on-screen text).', JSON.stringify({ active_goals: (goals.data ?? []).map((goal) => ({ name: goal.name, metric: goal.target_metric })), aggregate_context: business, conversion_rate_30d_percent: conversionRate30d }), 1000);
        const parsed = JSON.parse(generated);
        createdTitle = typeof parsed.subject === 'string' ? parsed.subject.trim().slice(0, 240) : '';
        createdBody = typeof parsed.body === 'string' ? parsed.body.trim().slice(0, 10000) : '';
        socialCaption = typeof parsed.social_caption === 'string' ? parsed.social_caption.trim().slice(0, 2000) : '';
        if (!createdTitle || !createdBody || !socialCaption) throw new Error('OpenAI returned incomplete campaign content');
        // Branding failures abort visual delivery: no generated image goes out without the Vindistream logo.
        const visual = openAiKey
          ? await createBrandedImage(db, openAiKey, typeof parsed.image_prompt === 'string' && parsed.image_prompt ? parsed.image_prompt : `Promotional scene for ${createdTitle}`)
          : null;
        adImageUrl = visual?.url || '';
        if (!visual) creativeNote = 'OpenAI image generation is not configured; generated copy is retained, and image-dependent channels are skipped.';
        if (visual && createSocialContentToday && tiktokConfigured()) {
          try {
            adVideo = (await createAdVideo(db, visual.videoFrame, typeof parsed.video_prompt === 'string' && parsed.video_prompt ? parsed.video_prompt : `Short promotional scene for ${createdTitle}`)).bytes;
          } catch (videoError) {
            creativeNote = videoError instanceof Error ? videoError.message : 'Video generation failed';
          }
        }
        const { data: draft, error } = await db.from('marketing_content').insert({
          title: createdTitle, content_type: 'email', status: 'approved', body: createdBody, metadata: { image_url: adImageUrl }, created_by: adminUser.data.id,
        }).select('id').maybeSingle();
        if (error) throw error;
        createdContentId = draft?.id ?? null;
        if (createSocialContentToday) {
          const { data: socialDraft, error: socialError } = await db.from('marketing_content').insert({
            title: createdTitle, content_type: 'post', status: 'approved', body: socialCaption, metadata: { image_url: adImageUrl, video_generated: !!adVideo }, created_by: adminUser.data.id,
          }).select('id').maybeSingle();
          if (socialError) throw socialError;
          socialContentId = socialDraft?.id ?? null;
        }
      } catch (error) {
        createFailure = error instanceof Error ? error.message : 'Ad generation failed';
      }
    }
  }
  const createError = autonomousCampaignAlreadyRan
    ? null
    : await audit(
      'create',
      'scheduled_create',
      mode === 'autonomous' ? 'Generated one daily email and social campaign in autonomous mode.' : 'Scheduled campaign generation is disabled outside Autonomous mode.',
      { content_id: createdContentId, social_content_id: socialContentId, created: !!createdContentId, social_content_created: !!socialContentId, image_url: adImageUrl || undefined, video_generated: !!adVideo, video_note: creativeNote || undefined, mode, error: createFailure || undefined },
      createFailure ? 'failed' : 'completed',
    );
  results.push({
    step: 'Create',
    status: autonomousCampaignAlreadyRan ? 'already generated today' : createError || createFailure ? 'failed' : mode === 'autonomous' && !createdContentId ? 'failed' : 'completed',
  });

  let advertSent = false;
  if (createdContentId) {
    // Autonomous delivery is limited to the opted-in list and the atomic daily recipient cap.
    const apiKey = Deno.env.get('SENDGRID_API_KEY');
    const listId = Deno.env.get('SENDGRID_OPTED_IN_LIST_ID');
    let sendNote = '';
    try {
      if (!apiKey || !listId) throw new Error('SendGrid is not configured.');
      const { data: caps } = await db.from('ai_agent_settings').select('daily_email_recipient_cap').eq('singleton', true).maybeSingle();
      const cap = caps?.daily_email_recipient_cap ?? 1000;
      const countResponse = await fetch(`https://api.sendgrid.com/v3/marketing/lists/${encodeURIComponent(listId)}/contacts/count`, { headers: { Authorization: `Bearer ${apiKey}` } });
      const countData = await countResponse.json();
      const recipients = Number(countData.contact_count);
      if (!countResponse.ok || !Number.isInteger(recipients)) throw new Error('Could not verify audience size.');
      if (recipients < 1 || recipients > cap) throw new Error('Audience is empty or exceeds the daily email cap.');
      const { data: log, error: logError } = await db.from('ai_agent_actions').insert({ action_type: 'execute', action_name: 'sendgrid_email_send', status: 'processing', mode, reason: `Autonomous scheduled send of OpenAI-generated advert to the opted-in list (${recipients} recipients).`, result: { content_id: createdContentId, recipient_count: recipients }, actor_id: null }).select('id').single();
      if (logError) throw logError;
      await executeSendGridEmail(db, log.id, { title: createdTitle, body: createdBody, image_url: adImageUrl }, recipients);
      advertSent = true;
    } catch (error) {
      sendNote = error instanceof Error ? error.message : 'Send failed';
    }
    await audit('execute', 'scheduled_advert_delivery', advertSent ? 'Autonomous advert delivered within caps.' : 'Autonomous advert was not delivered.', { content_id: createdContentId, sent: advertSent, error: sendNote || undefined }, advertSent ? 'completed' : 'failed');
  }

  let socialBatchSent = false;
  if (socialContentId && socialCaption && mode === 'autonomous') {
    const metaToken = Deno.env.get('META_PAGE_ACCESS_TOKEN');
    const pageId = Deno.env.get('META_PAGE_ID');
    const instagramId = Deno.env.get('META_IG_USER_ID');
    const imageUrl = adImageUrl;
    const socialChannels: Array<'facebook' | 'instagram' | 'tiktok'> = [];
    if (metaToken && pageId) socialChannels.push('facebook');
    if (metaToken && instagramId && imageUrl) socialChannels.push('instagram');
    if (tiktokConfigured() && adVideo) socialChannels.push('tiktok');

    if (!socialChannels.length) {
      const setup = {
        facebook: !!(metaToken && pageId),
        instagram: !!(metaToken && instagramId && imageUrl),
        tiktok: tiktokConfigured() && !!adVideo,
      };
      await audit('execute', 'scheduled_social_publish_skipped', 'No social provider has all credentials and required media configured.', { skipped: true, setup }, 'completed');
      results.push({ step: 'Social publishing', status: 'skipped (provider setup required)' });
    } else {
      const { data: priorRun, error: priorRunError } = await db.from('ai_agent_actions').select('id').eq('action_name', 'scheduled_social_publish').gte('created_at', socialDayStart.toISOString()).limit(1).maybeSingle();
      if (priorRunError) {
        results.push({ step: 'Social publishing', status: 'failed (could not check daily schedule)' });
      } else if (priorRun) {
        results.push({ step: 'Social publishing', status: 'already attempted today' });
      } else {
        const { data: socialRun, error: runError } = await db.from('ai_agent_actions').insert({
          action_type: 'execute', action_name: 'scheduled_social_publish', status: 'processing', mode,
          reason: 'One daily social campaign using generated content and configured platform accounts.',
          result: { content_id: socialContentId, channels: socialChannels }, actor_id: null,
        }).select('id').single();
        if (runError) {
          results.push({ step: 'Social publishing', status: 'failed (could not reserve daily run)' });
        } else {
          const channelResults: Record<string, unknown>[] = [];
          let targeting: SocialTargeting = { age_min: 18, age_max: 65, genders: [], countries: [], interests: [] };
          try {
            if (socialChannels.includes('facebook')) {
              targeting = await suggestTargeting(Deno.env.get('OPENAI_API_KEY') || '', {
                audience: `Adults interested in VindiStream and online streaming. Campaign goals: ${(goals.data ?? []).map((goal) => goal.name).join(', ') || 'grow awareness and registrations'}.`,
                copy: socialCaption,
              });
            }
          } catch (error) {
            channelResults.push({ channel: 'facebook', status: 'failed', error: error instanceof Error ? error.message : 'Audience targeting failed' });
            socialChannels.splice(socialChannels.indexOf('facebook'), 1);
          }

          for (const channel of socialChannels) {
            try {
              if (channel === 'tiktok') {
                const result = await publishTikTokVideo(`${socialCaption}\n\nDesigned by Vindistream #VindiStream`, adVideo!);
                channelResults.push({ channel, status: result.status, publish_id: result.publish_id, privacy_level: result.privacy_level });
              } else {
                const result = await publishSocialPost(channel, { title: createdTitle, body: socialCaption }, targeting, imageUrl);
                channelResults.push({ ...result, status: 'published' });
              }
            } catch (error) {
              channelResults.push({ channel, status: 'failed', error: error instanceof Error ? error.message : 'Provider publish failed' });
            }
          }
          socialBatchSent = channelResults.some((item) => item.status === 'published' || item.status === 'processing');
          const { error: updateError } = await db.from('ai_agent_actions').update({
            status: socialBatchSent ? 'completed' : 'failed', completed_at: new Date().toISOString(),
            result: { content_id: socialContentId, channels: channelResults, targeting },
          }).eq('id', socialRun.id).eq('status', 'processing');
          results.push({ step: 'Social publishing', status: updateError ? 'failed (audit update failed)' : socialBatchSent ? 'submitted' : 'failed' });
        }
      }
    }
  }

  let executed = 0;
  if (mode !== 'copilot') {
    const { data: approvedActions } = await db.from('ai_agent_actions').select('id,result').eq('action_name', 'calendar_update').eq('status', 'approved').limit(10);
    for (const action of approvedActions ?? []) {
      const calendarId = action.result?.calendar_id;
      if (typeof calendarId !== 'string') continue;
      const { data: calendar } = await db.from('marketing_calendar').update({ status: 'approved' }).eq('id', calendarId).eq('status', 'planned').select('id').maybeSingle();
      if (!calendar) continue;
      const { error } = await db.from('ai_agent_actions').update({ status: 'completed', completed_at: new Date().toISOString(), result: { ...action.result, executed: true, scope: 'internal' } }).eq('id', action.id);
      if (!error) executed++;
    }
  }
  const executeError = await audit('execute', 'scheduled_execute', 'Executed previously approved internal calendar items.', { executed_internal_items: executed, advert_sent: advertSent, social_batch_submitted: socialBatchSent, mode });
  results.push({ step: 'Execute', status: executeError ? 'failed' : 'completed' });

  const { error: metricError } = await db.from('marketing_metrics').insert([
    { metric_name: 'registered_users', metric_value: business.registrations, metadata: { source: 'scheduled_aggregate' } },
    { metric_name: 'channels', metric_value: business.channels, metadata: { source: 'scheduled_aggregate' } },
    { metric_name: 'streams', metric_value: business.streams, metadata: { source: 'scheduled_aggregate' } },
    { metric_name: 'visitor_sessions_30d', metric_value: sessions30d, metadata: { source: 'site_visitor_events' } },
    { metric_name: 'registrations_30d', metric_value: conversions30d, metadata: { source: 'users.created_at' } },
    { metric_name: 'registration_conversion_rate_30d', metric_value: conversionRate30d, metadata: { unit: 'percent', source: 'aggregate_estimate' } },
  ]);
  const measureError = metricError ?? await audit('measure', 'scheduled_measure', 'Stored aggregate website, registration, and streaming activity metrics.', { ...business, sessions30d, conversions30d, conversionRate30d });
  results.push({ step: 'Measure', status: measureError ? 'failed' : 'completed' });

  const metricHistory = new Map<string, Array<{ metric: string; value: number }>>();
  for (const metric of campaignMetrics.data ?? []) {
    if (!metric.campaign_id) continue;
    const history = metricHistory.get(metric.campaign_id) ?? [];
    history.push({ metric: metric.metric_name, value: Number(metric.metric_value) });
    metricHistory.set(metric.campaign_id, history);
  }
  const recommendations = (campaigns.data ?? []).map((campaign) => {
    const history = metricHistory.get(campaign.id) ?? [];
    const latest = history[0];
    const previous = history.find((item) => item.metric === latest?.metric && item !== latest);
    if (!latest) return { campaign_id: campaign.id, campaign: campaign.name, recommendation: 'Collect campaign-scoped performance metrics before changing the plan.' };
    if (!previous) return { campaign_id: campaign.id, campaign: campaign.name, metric: latest.metric, latest_value: latest.value, recommendation: 'Record another measurement to establish a trend before optimizing.' };
    const change = latest.value - previous.value;
    return {
      campaign_id: campaign.id, campaign: campaign.name, metric: latest.metric, latest_value: latest.value, change,
      recommendation: change < 0 ? 'Review the audience and content; this metric has declined since the prior measurement.' : change > 0 ? 'Keep the current approach and test a small variation to confirm the improvement.' : 'Monitor performance; the latest measurement is unchanged.',
    };
  });
  const { data: optimization, error: optimizationError } = await db.from('ai_agent_actions').insert({
    action_type: 'optimize', action_name: 'scheduled_optimization_recommendation', status: 'pending', mode,
    reason: 'Scheduled optimization recommendation is queued for admin review.',
    result: { recommendations, fallback: goals.data?.length ? null : 'Add a measurable marketing goal before optimizing campaigns.', business },
  }).select('id').single();
  let approvalError = optimizationError;
  if (!approvalError && optimization) {
    const { error } = await db.from('ai_agent_approvals').insert({ action_id: optimization.id });
    approvalError = error;
  }
  results.push({ step: 'Optimize', status: approvalError ? 'failed' : 'pending approval' });
  return json({ ok: results.every((step) => step.status !== 'failed'), mode, active_goals: goals.data?.length ?? 0, steps: results });
});

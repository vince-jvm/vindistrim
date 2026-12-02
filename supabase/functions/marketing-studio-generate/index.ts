import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const limitText = (value: unknown, size: number) => typeof value === 'string' ? value.trim().slice(0, size) : '';
const defaultImageModel = 'gpt-image-2.6-sunburst';
const legacyImageModels = new Set(['gpt-image-1', 'gpt-image-2.6', 'gpt-image-2.5']);
const getImageModel = () => {
  const configuredModel = Deno.env.get('OPENAI_IMAGE_MODEL')?.trim();
  return configuredModel && !legacyImageModels.has(configuredModel) ? configuredModel : defaultImageModel;
};
const voiceoverVoices = new Set(['coral', 'sage', 'nova', 'echo', 'onyx', 'shimmer', 'fable']);
const voiceoverLanguages: Record<string, string> = {
  en: 'English',
  ny: 'Nyanja / Chichewa',
  bem: 'Bemba',
  toi: 'Tonga',
  loz: 'Lozi',
};
const voiceoverStyles: Record<string, string> = {
  warm: 'warm and confident',
  professional: 'professional and clear',
  energetic: 'upbeat and energetic',
  calm: 'calm and reassuring',
  storytelling: 'expressive storytelling',
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);

  const url = Deno.env.get('SUPABASE_URL') || '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!url || !serviceKey) return json({ error: 'Marketing Studio server configuration is incomplete.' }, 503);
  const db = createClient(url, serviceKey);

  try {
    const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const { data: authData, error: authError } = token ? await db.auth.getUser(token) : { data: { user: null }, error: null };
    const user = authData?.user;
    if (authError || !user) return json({ error: 'Authentication required.' }, 401);
    const body = await request.json();
    const action = limitText(body.action, 30);

    if (action === 'status') {
      const { data: settings, error } = await db.from('marketing_studio_settings').select('*').eq('singleton', true).single();
      if (error || !settings) return json({ configured: false, copy_credits: 0, image_credits: 0, video_credits: 0 });
      const { data: accountLimits, error: accountLimitsError } = await db.from('marketing_studio_account_limits')
        .select('daily_copy_limit, daily_image_limit, monthly_video_limit').eq('user_id', user.id).maybeSingle();
      if (accountLimitsError) throw accountLimitsError;
      const { data: subscription } = await db.from('app_subscriptions').select('plan, current_period_end')
        .eq('user_id', user.id).eq('status', 'active').order('updated_at', { ascending: false }).limit(1).maybeSingle();
      const activePlan = subscription?.current_period_end && Date.parse(subscription.current_period_end) <= Date.now()
        ? 'free'
        : subscription?.plan || 'free';
      const planLimits: Record<string, { copy: number; image: number; video: number }> = {
        starter: { copy: 100, image: 30, video: 20 },
        pro: { copy: 1000, image: 300, video: 100 },
        premium: { copy: 1000, image: 500, video: 300 },
        enterprise: { copy: 2147483647, image: 2147483647, video: 2147483647 },
      };
      const limitsForPlan = planLimits[activePlan];
      const copyLimit = accountLimits?.daily_copy_limit ?? limitsForPlan?.copy ?? settings.daily_copy_limit;
      const imageLimit = accountLimits?.daily_image_limit ?? limitsForPlan?.image ?? settings.daily_image_limit;
      const videoLimit = accountLimits?.monthly_video_limit ?? limitsForPlan?.video ?? settings.monthly_video_limit;
      const month = new Date(); month.setUTCDate(1); month.setUTCHours(0, 0, 0, 0);
      const [copy, image, video] = await Promise.all([
        countUsage(db, user.id, 'copy', month.toISOString()),
        countUsage(db, user.id, 'image', month.toISOString()),
        countUsage(db, user.id, 'video', month.toISOString()),
      ]);
      return json({
        plan: activePlan,
        configured: true,
        copy_unlimited: activePlan === 'enterprise' && accountLimits?.daily_copy_limit == null,
        image_unlimited: activePlan === 'enterprise' && accountLimits?.daily_image_limit == null,
        video_unlimited: activePlan === 'enterprise' && accountLimits?.monthly_video_limit == null,
        copy_credits: Math.max(0, copyLimit - copy),
        image_credits: Math.max(0, imageLimit - image),
        video_credits: Math.max(0, videoLimit - video),
      });
    }

    const projectId = limitText(body.project_id, 64);
    if (!/^[0-9a-f-]{36}$/i.test(projectId)) return json({ error: 'A valid project is required.' }, 400);
    const { data: project, error: projectError } = await db.from('marketing_studio_projects').select('id, config').eq('id', projectId).eq('user_id', user.id).maybeSingle();
    if (projectError || !project) return json({ error: 'Project not found.' }, 404);

    if (action === 'copy') {
      const apiKey = Deno.env.get('OPENAI_API_KEY');
      if (!apiKey) return json({ available: false, reason: 'OpenAI is not configured.' });
      const reservation = await reserve(db, user.id, projectId, 'copy');
      if (!reservation.allowed) return json({ error: reservation.message || 'Daily copy limit reached.' }, 429);
      try {
        const prompt = [
          `Business: ${limitText(body.business_name, 100)}`,
          `Product: ${limitText(body.product_name, 120)}`,
          `Description: ${limitText(body.description, 600)}`,
          `Price: ${limitText(body.price, 60)}`,
          `Contact: ${limitText(body.contact, 40)}`,
          `Platform: ${limitText(body.platform, 40)}`,
          `Brief: ${limitText(body.brief, 1200)}`,
        ].join('\n');
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST', signal: AbortSignal.timeout(45000),
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model: Deno.env.get('OPENAI_MARKETING_MODEL') || 'gpt-4o-mini', temperature: 0.7, max_tokens: 500,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: 'Write honest, concise marketing copy for an African small business. Do not invent product claims, discounts, stock, or guarantees. Return JSON with headline, slogan, product_description, caption, whatsapp.' },
              { role: 'user', content: prompt },
            ],
          }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error?.message || `OpenAI request failed (${response.status}).`);
        const copy = JSON.parse(result.choices?.[0]?.message?.content || '{}');
        await finishUsage(db, reservation.usageId, 'completed', 'openai', result.usage || {});
        return json({ available: true, copy, remaining: reservation.remaining });
      } catch (error) {
        await finishUsage(db, reservation.usageId, 'failed', 'openai', { error: safeError(error) });
        throw error;
      }
    }

    if (action === 'image') {
      const apiKey = Deno.env.get('OPENAI_API_KEY');
      if (!apiKey) return json({ available: false, reason: 'OpenAI image generation is not configured.' });
      const reservation = await reserve(db, user.id, projectId, 'image');
      if (!reservation.allowed) return json({ error: reservation.message || 'Daily image limit reached.' }, 429);
      try {
        const model = getImageModel();
        const format = body.format === 'landscape' ? 'landscape' : body.format === 'square' ? 'square' : 'portrait';
        const size = format === 'landscape' ? '1536x1024' : format === 'square' ? '1024x1024' : '1024x1536';
        const response = await fetch('https://api.openai.com/v1/images/generations', {
          method: 'POST', signal: AbortSignal.timeout(90000),
          headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ model, prompt: limitText(body.prompt, 3000), size, quality: 'high' }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(result.error?.message || `OpenAI image request failed (${response.status}).`);
        const base64 = result.data?.[0]?.b64_json;
        if (!base64) throw new Error('Image provider returned no image data.');
        const path = `${user.id}/${projectId}/${crypto.randomUUID()}.png`;
        const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
        const { error: uploadError } = await db.storage.from('marketing-studio').upload(path, bytes, { contentType: 'image/png', upsert: false });
        if (uploadError) throw uploadError;
        const { error: assetError } = await db.from('marketing_studio_assets').insert({ project_id: projectId, user_id: user.id, asset_kind: 'generated_image', storage_path: path, metadata: { provider: 'openai', model, format, size } });
        if (assetError) throw assetError;
        const { data: signed, error: signedError } = await db.storage.from('marketing-studio').createSignedUrl(path, 3600);
        if (signedError) throw signedError;
        await finishUsage(db, reservation.usageId, 'completed', 'openai', { image_count: 1, model, format, size });
        return json({ available: true, path, signed_url: signed.signedUrl, remaining: reservation.remaining });
      } catch (error) {
        await finishUsage(db, reservation.usageId, 'failed', 'openai', { error: safeError(error) });
        throw error;
      }
    }

    if (action === 'video') {
      const rendererBase = (Deno.env.get('MARKETING_RENDERER_URL') || '').replace(/\/+$/, '');
      if (!rendererBase || !rendererBase.startsWith('https://')) return json({ available: false, reason: 'The secure FFmpeg renderer is not configured.' });
      const simpleExport = body.simple_export === true;
      const voiceoverScript = simpleExport ? '' : limitText(body.voiceover, 500);
      const requestedVoice = limitText(body.voiceover_voice, 20);
      const voiceoverVoice = requestedVoice || 'coral';
      const requestedLanguage = limitText(body.voiceover_language, 12) || 'en';
      const requestedStyle = limitText(body.voiceover_style, 20) || 'warm';
      let duration = body.duration === undefined ? 15 : Number(body.duration);
      const clipInput = Array.isArray(body.video_clips) ? body.video_clips : [];
      const imageInputCount = Array.isArray(body.video_image_urls) ? body.video_image_urls.length : 0;
      if (simpleExport && [Boolean(body.source_video_url), clipInput.length > 0, imageInputCount > 0].filter(Boolean).length !== 1) {
        return json({ error: 'Choose video clips or photos, not both.' }, 400);
      }
      if (simpleExport && clipInput.length > 5) return json({ error: 'A joined video can contain up to five clips.' }, 400);
      if (simpleExport && imageInputCount > 5) return json({ error: 'A slideshow can contain up to five photos.' }, 400);
      if (simpleExport && !body.music_url) return json({ error: 'Upload background music before exporting.' }, 400);
      if (!voiceoverVoices.has(voiceoverVoice)) return json({ error: 'Choose a supported narration voice.' }, 400);
      if (!Object.prototype.hasOwnProperty.call(voiceoverLanguages, requestedLanguage)) return json({ error: 'Choose a supported narration language.' }, 400);
      if (!Object.prototype.hasOwnProperty.call(voiceoverStyles, requestedStyle)) return json({ error: 'Choose a supported narration delivery.' }, 400);
      if (!Number.isFinite(duration) || (!simpleExport || !clipInput.length) && ![15, 30, 45, 60].includes(duration)) return json({ error: 'Video length must be 15, 30, 45, or 60 seconds.' }, 400);
      if (voiceoverScript && voiceoverScript.split(/\s+/).length > Math.floor(duration * 2)) {
        return json({ error: `Shorten the narration to about ${Math.floor(duration * 2)} words or choose a longer video.` }, 400);
      }
      const reservation = await reserve(db, user.id, projectId, 'video');
      if (!reservation.allowed) return json({ error: reservation.message || 'Monthly video limit reached.' }, 429);
      const renderId = crypto.randomUUID();
      const outputPath = `${user.id}/${projectId}/${renderId}.mp4`;
      try {
        const imageUrl = await getOwnedProductImageUrl(db, body.image_url, body.product_id, user.id, projectId, url);
        const extraImageUrls = Array.isArray(body.video_image_urls)
          ? body.video_image_urls.slice(0, 5).map((value: unknown) => getPrivateStudioAssetUrl(value, user.id, projectId, url))
          : [];
        const imageUrls = [...(imageUrl ? [imageUrl] : []), ...extraImageUrls];
        const sceneCaptions = Array.isArray(body.scene_captions)
          ? body.scene_captions.slice(0, imageUrls.length).map((value: unknown) => limitText(value, 140))
          : [];
        const videoOrientation = ['portrait', 'landscape', 'square'].includes(body.video_orientation) ? body.video_orientation : 'portrait';
        const musicVolume = typeof body.music_volume === 'number' && Number.isFinite(body.music_volume) ? Math.min(1, Math.max(0, body.music_volume)) : 0.18;
        const voiceoverVolume = typeof body.voiceover_volume === 'number' && Number.isFinite(body.voiceover_volume) ? Math.min(1, Math.max(0, body.voiceover_volume)) : 1;
        const musicUrl = getPrivateStudioAssetUrl(body.music_url, user.id, projectId, url);
        const sourceVideoUrl = getPrivateStudioAssetUrl(body.source_video_url, user.id, projectId, url);
        const videoClips = simpleExport ? clipInput.map((clip: unknown) => {
          if (!clip || typeof clip !== 'object' || Array.isArray(clip)) throw new Error('Invalid video clip.');
          const item = clip as Record<string, unknown>;
          const trimStart = Number(item.trim_start);
          const trimEnd = Number(item.trim_end);
          if (!Number.isFinite(trimStart) || !Number.isFinite(trimEnd) || trimStart < 0 || trimEnd <= trimStart) {
            throw new Error('Each clip needs a valid start and end trim point.');
          }
          const clipUrl = getPrivateStudioAssetUrl(item.url, user.id, projectId, url);
          if (!clipUrl) throw new Error('A selected video clip is missing its private upload.');
          return { url: clipUrl, trim_start: trimStart, trim_end: trimEnd };
        }) : [];
        if (simpleExport && [Boolean(sourceVideoUrl), imageUrls.length > 0, videoClips.length > 0].filter(Boolean).length !== 1) {
          throw new Error('Choose video clips or photos, not both.');
        }
        if (simpleExport && !musicUrl) throw new Error('Upload background music before exporting.');
        if (simpleExport && videoClips.length) {
          duration = Math.round(videoClips.reduce((total: number, clip: { trim_start: number; trim_end: number }) => total + clip.trim_end - clip.trim_start, 0) * 100) / 100;
          if (duration < 1 || duration > 60) throw new Error('Joined clips must be between 1 and 60 seconds after trimming.');
        } else if (!Number.isFinite(duration) || ![15, 30, 45, 60].includes(duration)) {
          throw new Error('Video length must be 15, 30, 45, or 60 seconds.');
        }
        let voiceoverUrl = '';
        if (voiceoverScript) {
          const apiKey = Deno.env.get('OPENAI_API_KEY');
          if (!apiKey) throw new Error('OpenAI voiceover is not configured.');
          const speechResponse = await fetch('https://api.openai.com/v1/audio/speech', {
            method: 'POST',
            signal: AbortSignal.timeout(60000),
            headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: 'gpt-4o-mini-tts',
              voice: voiceoverVoice,
              input: voiceoverScript,
              instructions: `Speak the supplied words in ${voiceoverLanguages[requestedLanguage]}; do not translate or add claims. Use a ${voiceoverStyles[requestedStyle]} professional advertising delivery, conversational pacing, and clear pronunciation of product names and prices.`,
              response_format: 'mp3',
            }),
          });
          if (!speechResponse.ok) {
            const error = await speechResponse.json().catch(() => ({}));
            throw new Error(error.error?.message || `Voice generation failed (${speechResponse.status}).`);
          }
          const voiceoverPath = `${user.id}/${projectId}/${renderId}-voiceover.mp3`;
          const voiceoverBytes = new Uint8Array(await speechResponse.arrayBuffer());
          const { error: voiceUploadError } = await db.storage.from('marketing-studio').upload(voiceoverPath, voiceoverBytes, { contentType: 'audio/mpeg', upsert: false });
          if (voiceUploadError) throw voiceUploadError;
          const { error: voiceAssetError } = await db.from('marketing_studio_assets').insert({
            project_id: projectId, user_id: user.id, asset_kind: 'music_track', storage_path: voiceoverPath,
              metadata: { provider: 'openai', model: 'gpt-4o-mini-tts', voice: voiceoverVoice, language: requestedLanguage, style: requestedStyle, render_id: renderId },
          });
          if (voiceAssetError) {
            await db.storage.from('marketing-studio').remove([voiceoverPath]);
            throw voiceAssetError;
          }
          const { data: signedVoiceover, error: voiceSignError } = await db.storage.from('marketing-studio').createSignedUrl(voiceoverPath, 3600);
          if (voiceSignError || !signedVoiceover) throw voiceSignError || new Error('Could not sign the generated voiceover.');
          voiceoverUrl = signedVoiceover.signedUrl;
        }
        const { data: signedUpload, error: signedUploadError } = await db.storage.from('marketing-studio').createSignedUploadUrl(outputPath);
        if (signedUploadError || !signedUpload) throw new Error(signedUploadError?.message || 'Could not prepare a private video upload.');
        const nextConfig = { ...project.config, renderId, usageId: reservation.usageId, videoPath: outputPath, videoStatus: 'queued', videoUrl: '' };
        const { error: projectUpdateError } = await db.from('marketing_studio_projects').update({ config: nextConfig, status: 'generating', updated_at: new Date().toISOString() }).eq('id', projectId).eq('user_id', user.id);
        if (projectUpdateError) throw projectUpdateError;
        const response = await fetch(`${rendererBase}/api/v1/renders`, {
          method: 'POST', signal: AbortSignal.timeout(20000),
          headers: {
            Authorization: `Bearer ${token}`,
            apikey: request.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY') || '',
            'X-Supabase-Url': url,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            render_id: renderId, project_id: projectId, usage_id: reservation.usageId, remaining: reservation.remaining,
            duration,
            business_name: limitText(body.business_name, 100), product_name: limitText(body.product_name, 120),
            headline: limitText(body.headline, 90), caption: limitText(body.caption, 500), price: limitText(body.price, 60),
            contact: limitText(body.contact, 40), primary: /^#[0-9a-f]{6}$/i.test(String(project.config.primary || '')) ? project.config.primary : '#176b53',
            accent: /^#[0-9a-f]{6}$/i.test(String(project.config.accent || '')) ? project.config.accent : '#f0bd4f',
            transition: limitText(body.transition, 20), video_orientation: videoOrientation, scene_captions: sceneCaptions,
            music_volume: musicVolume, voiceover_volume: voiceoverVolume,
            simple_export: simpleExport,
            auto_balance_music: body.auto_balance_music !== false,
            subtitles_enabled: body.subtitles_enabled !== false,
            voiceover_script: voiceoverScript, voiceover_language: requestedLanguage, voiceover_style: requestedStyle, voiceover_url: voiceoverUrl,
            image_url: imageUrl, image_urls: imageUrls, source_video_url: sourceVideoUrl, video_clips: videoClips,
            logo_url: await getOwnedStoreLogoUrl(db, body.logo_url, user.id, projectId, url), music_url: musicUrl,
            upload_url: signedUpload.signedUrl, supabase_url: url, supabase_api_key: request.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY') || '',
          }),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || result.render_id !== renderId) throw new Error(result.error || `FFmpeg renderer request failed (${response.status}).`);
        return json({ available: true, render_id: renderId, status: result.status || 'queued', path: outputPath, usage_id: reservation.usageId, remaining: reservation.remaining });
      } catch (error) {
        await finishUsage(db, reservation.usageId, 'failed', 'ffmpeg', { error: safeError(error) });
        await db.from('marketing_studio_projects').update({ status: 'failed', config: { ...project.config, renderId, usageId: reservation.usageId, videoPath: outputPath, videoStatus: 'failed' }, updated_at: new Date().toISOString() }).eq('id', projectId).eq('user_id', user.id);
        throw error;
      }
    }

    if (action === 'video_status') {
      const renderId = limitText(body.render_id, 100);
      const rendererBase = (Deno.env.get('MARKETING_RENDERER_URL') || '').replace(/\/+$/, '');
      if (!rendererBase.startsWith('https://') || !renderId) return json({ error: 'Secure FFmpeg render status is unavailable.' }, 400);
      const expectedVideoPath = `${user.id}/${projectId}/${renderId}.mp4`;
      if (project.config?.renderId !== renderId || (project.config?.videoPath && project.config.videoPath !== expectedVideoPath)) return json({ error: 'Video render not found for this project.' }, 404);
      const videoPath = project.config.videoPath || expectedVideoPath;
      const usageId = String(project.config?.usageId || '');
      const response = await fetch(`${rendererBase}/api/v1/renders/${encodeURIComponent(renderId)}?project_id=${encodeURIComponent(projectId)}`, {
        headers: { Authorization: `Bearer ${token}`, apikey: request.headers.get('apikey') || Deno.env.get('SUPABASE_ANON_KEY') || '', 'X-Supabase-Url': url },
        signal: AbortSignal.timeout(20000),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) return json({ error: result.error || 'Could not check video render status.' }, 502);
      const status = result.status || 'unknown';
      if (status === 'completed') {
        const folder = videoPath.slice(0, videoPath.lastIndexOf('/'));
        const filename = videoPath.slice(videoPath.lastIndexOf('/') + 1);
        const { data: objects, error: objectError } = await db.storage.from('marketing-studio').list(folder, { search: filename, limit: 20 });
        if (objectError || !objects?.some((object) => object.name === filename)) return json({ error: 'Rendered MP4 is not yet available in private storage.' }, 503);
        const { data: signed, error: signError } = await db.storage.from('marketing-studio').createSignedUrl(videoPath, 3600, { download: true });
        if (signError || !signed) return json({ error: 'Could not create a private video download link.' }, 503);
        await db.from('marketing_studio_assets').upsert({ project_id: projectId, user_id: user.id, asset_kind: 'video', storage_path: videoPath, metadata: { provider: 'ffmpeg', render_id: renderId } }, { onConflict: 'storage_path', ignoreDuplicates: true });
        await finishUsage(db, usageId, 'completed', 'ffmpeg', { render_id: renderId, duration_seconds: project.config.duration || null });
        await db.from('marketing_studio_projects').update({ status: 'completed', config: { ...project.config, videoPath, videoStatus: status, videoUrl: signed.signedUrl }, updated_at: new Date().toISOString() }).eq('id', projectId).eq('user_id', user.id);
        return json({ status, path: videoPath, url: signed.signedUrl });
      }
      if (status === 'failed') {
        await finishUsage(db, usageId, 'failed', 'ffmpeg', { render_id: renderId, error: result.error || 'Render failed.' });
        await db.from('marketing_studio_projects').update({ status: 'failed', config: { ...project.config, videoPath, videoStatus: status, videoError: result.error || '' }, updated_at: new Date().toISOString() }).eq('id', projectId).eq('user_id', user.id);
      }
      return json({ status, path: videoPath, error: result.error || undefined });
    }

    return json({ error: 'Unsupported Studio action.' }, 400);
  } catch (error) {
    console.error('Marketing Studio generation failed:', safeError(error));
    return json({ error: safeError(error) }, 502);
  }
});

async function countUsage(db: SupabaseClient, userId: string, kind: string, since: string): Promise<number> {
  const { count, error } = await db.from('marketing_studio_usage').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('usage_kind', kind).gte('created_at', since);
  if (error) throw error;
  return count || 0;
}


function getPrivateStudioAssetUrl(value: unknown, userId: string, projectId: string, supabaseUrl: string): string {
  if (!value) return '';
  if (typeof value !== 'string' || value.length > 4096) throw new Error('Invalid Studio media URL.');
  const media = new URL(value);
  const base = new URL(supabaseUrl);
  const prefix = `/storage/v1/object/sign/marketing-studio/${userId}/${projectId}/`;
  if (media.protocol !== 'https:' || media.origin !== base.origin || !media.pathname.startsWith(prefix) || !media.searchParams.has('token')) {
    throw new Error('Studio media must be a private asset owned by this project.');
  }
  return media.toString();
}

async function copyPublicAssetToStudio(db: SupabaseClient, value: string, bucket: string, bucketPath: string, kind: 'product_image' | 'business_logo', userId: string, projectId: string, supabaseUrl: string): Promise<string> {
  if (!bucketPath || bucketPath.split('/').some((part) => part === '.' || part === '..')) throw new Error('Invalid Marketplace media path.');
  const { data: file, error: downloadError } = await db.storage.from(bucket).download(bucketPath);
  if (downloadError || !file) throw new Error('Could not read the selected Marketplace media.');
  const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
  if (!allowedTypes.includes(file.type) || file.size > 10 * 1024 * 1024) throw new Error('Marketplace images must be JPG, PNG or WebP up to 10 MB.');
  const extension = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1].replace('svg+xml', 'svg');
  const path = `${userId}/${projectId}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await db.storage.from('marketing-studio').upload(path, new Uint8Array(await file.arrayBuffer()), { contentType: file.type, upsert: false });
  if (uploadError) throw uploadError;
  const { error: assetError } = await db.from('marketing_studio_assets').insert({ project_id: projectId, user_id: userId, asset_kind: kind, storage_path: path, metadata: { source_bucket: bucket, type: file.type, size: file.size } });
  if (assetError) throw assetError;
  const { data: signed, error: signError } = await db.storage.from('marketing-studio').createSignedUrl(path, 3600);
  if (signError || !signed) throw new Error('Could not sign the private Studio image.');
  return signed.signedUrl;
}

async function getOwnedProductImageUrl(db: SupabaseClient, value: unknown, productId: unknown, userId: string, projectId: string, supabaseUrl: string): Promise<string> {
  if (!value) return '';
  if (typeof value !== 'string' || value.length > 4096) throw new Error('Invalid product image URL.');
  const image = new URL(value);
  const base = new URL(supabaseUrl);
  const privatePrefix = `/storage/v1/object/sign/marketing-studio/${userId}/${projectId}/`;
  if (image.protocol !== 'https:' || image.origin !== base.origin) throw new Error('Product images must be stored in VindiStream storage.');
  if (image.pathname.startsWith(privatePrefix) && image.searchParams.has('token')) return image.toString();
  const publicPrefix = '/storage/v1/object/public/products/';
  if (!image.pathname.startsWith(publicPrefix) || typeof productId !== 'string' || !/^[0-9a-f-]{36}$/i.test(productId)) {
    throw new Error('Select an owned Marketplace product or upload a product image.');
  }
  const { data: product, error } = await db.from('ecom_products').select('id, images').eq('id', productId).eq('owner_id', userId).maybeSingle();
  if (error || !product) throw new Error('Marketplace product not found.');
  const images = Array.isArray(product.images) ? product.images : product.images && typeof product.images === 'object' ? Object.values(product.images) : [];
  const ownedImage = images.some((item: unknown) => item === value || (item && typeof item === 'object' && ((item as Record<string, unknown>).url === value || (item as Record<string, unknown>).src === value)));
  if (!ownedImage) throw new Error('Product image does not belong to the selected Marketplace product.');
  return copyPublicAssetToStudio(db, value, 'products', decodeURIComponent(image.pathname.slice(publicPrefix.length)), 'product_image', userId, projectId, supabaseUrl);
}

async function getOwnedStoreLogoUrl(db: SupabaseClient, value: unknown, userId: string, projectId: string, supabaseUrl: string): Promise<string> {
  if (!value) return '';
  if (typeof value !== 'string' || value.length > 4096) throw new Error('Invalid business logo URL.');
  try { return getPrivateStudioAssetUrl(value, userId, projectId, supabaseUrl); }
  catch (error) { if (!(error instanceof Error)) throw error; }
  const logo = new URL(value);
  const base = new URL(supabaseUrl);
  const allowedBuckets = ['store-logo', 'store-logos', 'assets'];
  const match = logo.pathname.match(/^\/storage\/v1\/object\/public\/([^/]+)\/(.+)$/);
  if (logo.protocol !== 'https:' || logo.origin !== base.origin || !match || !allowedBuckets.includes(match[1])) throw new Error('Business logo must belong to your saved store or be uploaded to this design.');
  const { data: store, error } = await db.from('stores').select('logo_url').eq('user_id', userId).eq('logo_url', value).limit(1).maybeSingle();
  if (error || !store) throw new Error('Business logo does not belong to your store.');
  return copyPublicAssetToStudio(db, value, match[1], decodeURIComponent(match[2]), 'business_logo', userId, projectId, supabaseUrl);
}
async function reserve(db: SupabaseClient, userId: string, projectId: string, kind: string) {
  const { data, error } = await db.rpc('reserve_marketing_studio_usage', { p_user_id: userId, p_project_id: projectId, p_usage_kind: kind });
  if (error) throw new Error(error.message || 'Could not reserve generation usage.');
  const row = Array.isArray(data) ? data[0] : data;
  return { allowed: !!row?.allowed, usageId: row?.usage_id as string | undefined, remaining: Number(row?.remaining || 0), message: row?.message as string | undefined };
}

async function finishUsage(db: SupabaseClient, usageId: string | undefined, status: 'completed' | 'failed', provider: string, providerUsage: Record<string, unknown>) {
  if (!usageId) return;
  await db.from('marketing_studio_usage').update({ status, provider, provider_usage: providerUsage, completed_at: new Date().toISOString() }).eq('id', usageId);
}

function safeError(error: unknown) {
  const message = error instanceof Error ? error.message : 'Generation request failed.';
  return message.replace(/sk-[A-Za-z0-9_-]+/g, '[redacted]').slice(0, 500);
}
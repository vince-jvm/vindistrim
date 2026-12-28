import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { Image } from 'https://deno.land/x/imagescript@1.3.0/mod.ts';
const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
const GRAPH = 'https://graph.facebook.com';
const GRAPH_VIDEO = 'https://graph-video.facebook.com';
const text = (value: unknown, max = 2200) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const safeError = (error: unknown) => error instanceof Error ? error.message.slice(0, 800) : 'Social publishing failed.';
const requiresMetaReconnect = (error: unknown) => {
  const providerError = error as { providerStatus?: unknown; providerCode?: unknown };
  return Number(providerError?.providerStatus) === 401
    || [10, 190, 200].includes(Number(providerError?.providerCode));
};
const buildMetaBusinessLoginUrl = ({
  appId,
  configurationId,
  graphVersion,
  redirectUri,
  state,
}: {
  appId: string;
  configurationId: string;
  graphVersion: string;
  redirectUri: string;
  state: string;
}) => {
  if (!appId || !configurationId || !state) {
    throw new Error('Facebook Login for Business requires an App ID, configuration ID, and state.');
  }
  if (!/^\d+$/.test(configurationId)) {
    throw new Error('Meta configuration IDs must be numeric.');
  }
  if (!/^v\d+\.\d+$/.test(graphVersion)) {
    throw new Error('Set META_GRAPH_API_VERSION to a supported Graph API version.');
  }
  const authorizationUrl = new URL(`https://www.facebook.com/${graphVersion}/dialog/oauth`);
  authorizationUrl.search = new URLSearchParams({
    client_id: appId,
    config_id: configurationId,
    redirect_uri: redirectUri,
    response_type: 'code',
    override_default_response_type: 'true',
    state,
  }).toString();
  return authorizationUrl.toString();
};
const diagnoseMetaBusinessLogin = ({
  appId,
  appSecret,
  configurationId,
  graphVersion,
  redirectUri,
}: {
  appId: string;
  appSecret: string;
  configurationId: string;
  graphVersion: string;
  redirectUri: string;
}) => ({
  implementation: 'facebook_login_for_business',
  authorization_hostname: 'www.facebook.com',
  redirect_hostname: new URL(redirectUri).hostname,
  redirect_uri: redirectUri,
  graph_version: graphVersion,
  app_id_configured: Boolean(appId),
  app_secret_configured: Boolean(appSecret),
  configuration_id_configured: Boolean(configurationId),
  scope_requested: false,
  config_id_present: true,
});
const marketingModelStatus = () => {
  const selectedProvider = Deno.env.get('AI_MARKETING_MODEL_PROVIDER')?.toLowerCase() === 'ollama' ? 'ollama' : 'openai';
  const model = selectedProvider === 'ollama'
    ? Deno.env.get('OLLAMA_MODEL') || 'qwen3:4b'
    : Deno.env.get('OPENAI_MARKETING_MODEL') || 'gpt-6-luna';
  const configured = selectedProvider === 'ollama'
    ? Boolean(Deno.env.get('OLLAMA_BASE_URL') && Deno.env.get('OLLAMA_API_KEY'))
    : Boolean(Deno.env.get('OPENAI_API_KEY'));
  return { provider: selectedProvider, model, configured };
};
const requestMarketingJson = async (
  openAiApiKey: string | undefined,
  instructions: string,
  input: string,
  maxOutputTokens: number,
) => {
  if (Deno.env.get('AI_MARKETING_MODEL_PROVIDER')?.toLowerCase() === 'ollama') {
    const baseUrl = Deno.env.get('OLLAMA_BASE_URL');
    const apiKey = Deno.env.get('OLLAMA_API_KEY');
    if (!baseUrl || !apiKey) throw new Error('Configure the private Ollama URL and backend API token in Supabase Edge Function secrets.');
    const endpoint = new URL(baseUrl);
    if (endpoint.protocol !== 'https:' || endpoint.username || endpoint.password) {
      throw new Error('OLLAMA_BASE_URL must use HTTPS and must not contain credentials.');
    }
    const basePath = endpoint.pathname.replace(/\/+$/, '');
    const response = await fetch(new URL(`${basePath}/api/chat`, endpoint.origin), {
      method: 'POST',
      signal: AbortSignal.timeout(120_000),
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
    signal: AbortSignal.timeout(120_000),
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
    .filter((item: Record<string, unknown>) => item.type === 'message')
    .flatMap((item: Record<string, unknown>) => Array.isArray(item.content) ? item.content as Record<string, unknown>[] : []);
  const refusal = content.find((item) => item.type === 'refusal');
  if (refusal) throw new Error(typeof refusal.refusal === 'string' ? refusal.refusal : 'OpenAI declined the request.');
  const output = content.filter((item) => item.type === 'output_text')
    .map((item) => typeof item.text === 'string' ? item.text : '')
    .join('');
  if (!output) throw new Error('OpenAI returned no text output.');
  return output;
};
const authorizationError = (message: string, status: number) => Object.assign(new Error(message), { httpStatus: status });
const facebookChannelActions = new Set([
  'facebook_channel_oauth_start', 'facebook_channel_oauth_complete', 'facebook_channel_connect',
  'facebook_channel_oauth_finish', 'facebook_channel_list', 'facebook_channel_disconnect',
  'facebook_channel_publish', 'facebook_channel_set_live_announcements',
]);
const isFacebookChannelSchemaError = (error: unknown) => {
  const detail = error as { code?: unknown; message?: unknown; details?: unknown };
  const code = String(detail?.code || '');
  const message = `${String(detail?.message || '')} ${String(detail?.details || '')}`.toLowerCase();
  return ['42P01', '42703', 'PGRST204', 'PGRST205'].includes(code)
    || message.includes('facebook_notification_channels')
    || message.includes('facebook_notification_posts')
    || message.includes('column marketing_social_oauth_states.purpose');
};

type DiscoveredAccount = {
  platform: 'facebook' | 'instagram';
  external_account_id: string;
  display_name: string;
  page_id: string;
  token: string;
  user_access_token?: string;
  picture_url?: string | null;
  page_tasks?: string[];
  expires_at: string | null;
  permissions: string[];
};

const hasPageTask = (tasks: unknown, task: string) =>
  Array.isArray(tasks) && (tasks.includes(task) || tasks.includes(`PROFILE_PLUS_${task}`) || tasks.includes('PROFILE_PLUS_FULL_CONTROL'));

const base64ToBytes = (value: string) => Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
const encryptionKeyBytes = (configuredKey: string) => {
  const secret = configuredKey.replace(/\s+/g, '');
  if (!secret) throw new Error('SOCIAL_TOKEN_ENCRYPTION_KEY is missing. Configure a random 32-byte key as Base64, Base64URL, or 64-character hex.');

  let bytes: Uint8Array;
  if (/^[0-9a-f]{64}$/i.test(secret)) {
    bytes = Uint8Array.from(secret.match(/.{2}/g) || [], (pair) => Number.parseInt(pair, 16));
  } else {
    const base64 = secret.replace(/-/g, '+').replace(/_/g, '/');
    const unpadded = base64.replace(/=+$/, '');
    const suppliedPadding = base64.length - unpadded.length;
    if (!/^[A-Za-z0-9+/]*$/.test(unpadded)
      || unpadded.length % 4 === 1
      || suppliedPadding > 2
      || (suppliedPadding > 0 && base64.length % 4 !== 0)) {
      throw new Error('SOCIAL_TOKEN_ENCRYPTION_KEY must be valid Base64, Base64URL, or 64-character hex.');
    }
    try {
      const padded = unpadded + '='.repeat((4 - unpadded.length % 4) % 4);
      bytes = base64ToBytes(padded);
    } catch {
      throw new Error('SOCIAL_TOKEN_ENCRYPTION_KEY must be valid Base64, Base64URL, or 64-character hex.');
    }
  }
  if (bytes.byteLength !== 32) {
    throw new Error(`SOCIAL_TOKEN_ENCRYPTION_KEY decodes to ${bytes.byteLength} bytes; exactly 32 bytes are required. No key material was logged.`);
  }
  return bytes;
};
const bytesToBase64 = (value: Uint8Array) => btoa(String.fromCharCode(...value));
const key = async () => {
  const bytes = encryptionKeyBytes(Deno.env.get('SOCIAL_TOKEN_ENCRYPTION_KEY') || '');
  return crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']);
};
const encrypt = async (value: unknown, context: string) => {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(context) },
    await key(),
    new TextEncoder().encode(JSON.stringify(value)),
  );
  return `${bytesToBase64(iv)}.${bytesToBase64(new Uint8Array(ciphertext))}`;
};
const decrypt = async <T>(value: string, context: string): Promise<T> => {
  const [iv, ciphertext] = value.split('.');
  if (!iv || !ciphertext) throw new Error('Encrypted social credential is invalid.');
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(iv), additionalData: new TextEncoder().encode(context) },
    await key(),
    base64ToBytes(ciphertext),
  );
  return JSON.parse(new TextDecoder().decode(plaintext)) as T;
};
const hashState = async (value: string) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
};
const graphVersion = () => {
  const version = Deno.env.get('META_GRAPH_API_VERSION') || '';
  if (!/^v\d+\.\d+$/.test(version)) throw new Error('Set META_GRAPH_API_VERSION to a supported Graph API version.');
  return version;
};
const businessLoginConfigurationId = (purpose: 'facebook_channel' | 'marketing') => {
  const secretName = purpose === 'facebook_channel'
    ? 'META_FACEBOOK_PAGE_CONFIG_ID'
    : 'META_MARKETING_SOCIAL_CONFIG_ID';
  const configurationId = Deno.env.get(secretName)?.trim() || '';
  if (!configurationId) throw new Error(`Configure ${secretName} for Facebook Login for Business.`);
  return configurationId;
};
const oauthConfig = () => {
  const appId = Deno.env.get('META_APP_ID') || '';
  const appSecret = Deno.env.get('META_APP_SECRET') || '';
  const redirectUri = Deno.env.get('META_OAUTH_REDIRECT_URI') || '';
  if (!appId || !appSecret || !redirectUri) throw new Error('Configure META_APP_ID, META_APP_SECRET, and META_OAUTH_REDIRECT_URI.');
  const redirect = new URL(redirectUri);
  if (redirect.protocol !== 'https:' && !(redirect.protocol === 'http:' && redirect.hostname === 'localhost')) {
    throw new Error('META_OAUTH_REDIRECT_URI must use HTTPS, except for local HTTP development.');
  }
  const normalizedRedirect = redirect.toString();
  const expectedRedirect = 'https://www.vindistream.com/meta-oauth-callback.html';
  if (normalizedRedirect !== expectedRedirect) {
    throw new Error(`META_OAUTH_REDIRECT_URI must exactly match ${expectedRedirect}.`);
  }
  return { appId, appSecret, redirectUri: normalizedRedirect };
};
const exchangeMetaCode = async (code: string, includeInstagram: boolean): Promise<DiscoveredAccount[]> => {
  const { appId, appSecret, redirectUri } = oauthConfig();
  const shortParams = new URLSearchParams({ client_id: appId, client_secret: appSecret, redirect_uri: redirectUri, code });
  const shortResponse = await fetch(`${GRAPH}/${graphVersion()}/oauth/access_token`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: shortParams,
    signal: AbortSignal.timeout(20000),
  });
  const shortToken = await shortResponse.json().catch(() => ({}));
  if (!shortResponse.ok || typeof shortToken.access_token !== 'string') throw new Error(text(shortToken.error?.message, 500) || 'Meta OAuth code exchange failed.');
  const longParams = new URLSearchParams({ grant_type: 'fb_exchange_token', client_id: appId, client_secret: appSecret, fb_exchange_token: shortToken.access_token });
  const longResponse = await fetch(`${GRAPH}/${graphVersion()}/oauth/access_token`, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: longParams,
    signal: AbortSignal.timeout(20000),
  });
  const longToken = await longResponse.json().catch(() => ({}));
  if (!longResponse.ok || typeof longToken.access_token !== 'string') throw new Error(text(longToken.error?.message, 500) || 'Meta long-lived token exchange failed.');
  const permissionData = await graphRequest('me/permissions', longToken.access_token);
  const permissions = (permissionData.data || [])
    .filter((entry: Record<string, unknown>) => entry.status === 'granted')
    .map((entry: Record<string, unknown>) => String(entry.permission));
  const pageFields = includeInstagram
    ? 'id,name,access_token,tasks,picture{url},instagram_business_account{id,username}'
    : 'id,name,access_token,tasks,picture{url}';
  const pageData = await graphRequest(`me/accounts?fields=${pageFields}`, longToken.access_token);
  const expiry = Number(longToken.expires_in || shortToken.expires_in) || 60 * 24 * 60 * 60;
  const expiresAt = new Date(Date.now() + expiry * 1000).toISOString();
  const discovered: DiscoveredAccount[] = [];
  for (const page of pageData.data || []) {
    if (!page.id || !page.access_token || !hasPageTask(page.tasks, 'CREATE_CONTENT')) continue;
    const pageId = String(page.id);
    const pageToken = String(page.access_token);
    discovered.push({
      platform: 'facebook', external_account_id: pageId, display_name: String(page.name || 'Facebook Page'),
      page_id: pageId, token: pageToken, user_access_token: longToken.access_token,
      picture_url: typeof page.picture?.data?.url === 'string' ? page.picture.data.url : null,
      page_tasks: page.tasks,
      expires_at: expiresAt, permissions,
    });
    if (includeInstagram && page.instagram_business_account?.id) {
      discovered.push({
        platform: 'instagram', external_account_id: String(page.instagram_business_account.id),
        display_name: String(page.instagram_business_account.username || page.name || 'Instagram professional account'),
        page_id: pageId, token: pageToken, user_access_token: longToken.access_token,
        picture_url: null, page_tasks: page.tasks, expires_at: expiresAt, permissions,
      });
    }
  }
  return discovered;
};
const graphRequestAt = async (baseUrl: string, path: string, token: string, init?: RequestInit) => {
  const url = new URL(`${baseUrl}/${graphVersion()}/${path.replace(/^\/+/, '')}`);
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, ...(init?.headers || {}) },
      signal: init?.signal || AbortSignal.timeout(25000),
    });
  } catch (error) {
    const failure = new Error(safeError(error));
    Object.assign(failure, { providerStatus: 0 });
    throw failure;
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = body.error || {};
    const result = new Error(text(error.message, 500) || `Meta request failed (${response.status}).`);
    Object.assign(result, { providerStatus: response.status, providerCode: Number(error.code) || 0 });
    throw result;
  }
  return body;
};
const graphRequest = (path: string, token: string, init?: RequestInit) =>
  graphRequestAt(GRAPH, path, token, init);
const uploadFacebookVideoHandle = async (
  db: ReturnType<typeof createClient>,
  assetPath: string,
  userAccessToken: string,
) => {
  const appId = Deno.env.get('META_APP_ID') || '';
  if (!appId || !userAccessToken) throw new Error('Facebook video upload requires the configured Meta App ID and an active User access token.');
  const { data: file, error: downloadError } = await db.storage.from('marketing-studio').download(assetPath);
  if (downloadError || !file) throw downloadError || new Error('Could not read the private video asset.');
  if (file.type !== 'video/mp4' || file.size > 25 * 1024 * 1024) {
    throw new Error('Facebook video upload requires an MP4 no larger than the Marketing Studio 25 MB storage limit.');
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const sessionUrl = new URL(`${GRAPH}/${graphVersion()}/${encodeURIComponent(appId)}/uploads`);
  sessionUrl.search = new URLSearchParams({
    file_name: assetPath.split('/').pop() || 'video.mp4',
    file_length: String(bytes.byteLength),
    file_type: 'video/mp4',
    access_token: userAccessToken,
  }).toString();
  let sessionResponse: Response;
  try {
    sessionResponse = await fetch(sessionUrl, { method: 'POST', signal: AbortSignal.timeout(30000) });
  } catch (error) {
    const failure = new Error(safeError(error));
    Object.assign(failure, { providerStatus: 0 });
    throw failure;
  }
  const session = await sessionResponse.json().catch(() => ({}));
  if (!sessionResponse.ok || typeof session.id !== 'string') {
    const failure = new Error(text(session.error?.message, 500) || `Meta video upload session failed (${sessionResponse.status}).`);
    Object.assign(failure, { providerStatus: sessionResponse.status, providerCode: Number(session.error?.code) || 0 });
    throw failure;
  }

  let uploadResponse: Response;
  try {
    uploadResponse = await fetch(`${GRAPH}/${graphVersion()}/${session.id}`, {
      method: 'POST',
      headers: {
        Authorization: `OAuth ${userAccessToken}`,
        'Content-Type': 'application/octet-stream',
        file_offset: '0',
      },
      body: bytes,
      signal: AbortSignal.timeout(90000),
    });
  } catch (error) {
    const failure = new Error(safeError(error));
    Object.assign(failure, { providerStatus: 0 });
    throw failure;
  }
  const uploaded = await uploadResponse.json().catch(() => ({}));
  if (!uploadResponse.ok || typeof uploaded.h !== 'string') {
    const failure = new Error(text(uploaded.error?.message, 500) || `Meta video upload failed (${uploadResponse.status}).`);
    Object.assign(failure, { providerStatus: uploadResponse.status, providerCode: Number(uploaded.error?.code) || 0 });
    throw failure;
  }
  return uploaded.h as string;
};
const assertAuthenticated = async (db: ReturnType<typeof createClient>, token: string) => {
  if (!token) throw authorizationError('Authentication required.', 401);
  const { data: auth, error: authError } = await db.auth.getUser(token);
  if (authError || !auth.user) throw authorizationError('Authentication required.', 401);
  return auth.user;
};

const assertAdmin = async (db: ReturnType<typeof createClient>, token: string) => {
  const user = await assertAuthenticated(db, token);
  const { data: profile, error } = await db.from('users').select('role,is_admin').eq('id', user.id).maybeSingle();
  if (error) throw error;
  if (!(profile?.is_admin || ['admin', 'super_admin', 'super'].includes(profile?.role))) throw authorizationError('Admin role required.', 403);
  return user;
};

const assertFacebookTarget = async (
  db: ReturnType<typeof createClient>,
  userId: string,
  targetType: string,
  targetId: string,
) => {
  if (targetType === 'profile' && targetId === userId) return;
  if (targetType === 'store') {
    const { data: store, error } = await db.from('stores').select('id').eq('id', targetId).eq('user_id', userId).maybeSingle();
    if (error) throw error;
    if (store) return;
  }
  throw authorizationError('Choose your own profile or a store you own.', 403);
};

const auditSocialAction = async (
  db: ReturnType<typeof createClient>,
  actorId: string,
  actionName: string,
  reason: string,
  result: Record<string, unknown>,
) => {
  const { error } = await db.from('ai_agent_actions').insert({
    action_type: 'execute', action_name: actionName, status: 'completed', mode: 'copilot',
    reason, result, actor_id: actorId,
  });
  if (error) throw error;
};

const isOwnedStudioPath = (path: string, userId: string, projectId: string) =>
  path.startsWith(`${userId}/${projectId}/`) && !path.split('/').some((segment) => segment === '.' || segment === '..');

const validateSocialAsset = async (
  db: ReturnType<typeof createClient>,
  assetPath: string,
  mediaType: 'image' | 'video',
) => {
  const { data: media, error } = await db.storage.from('marketing-studio').download(assetPath);
  if (error || !media) throw error || new Error('The Studio media asset is unavailable.');
  if (mediaType === 'image') {
    if (!['image/jpeg', 'image/png'].includes(media.type) || media.size > 8 * 1024 * 1024) {
      throw new Error('Social image must be a JPG or PNG no larger than 8 MB.');
    }
    const image = await Image.decode(new Uint8Array(await media.arrayBuffer()));
    const ratio = image.width / image.height;
    if (image.width < 320 || image.height < 320 || ratio < 0.8 || ratio > 1.91) {
      throw new Error('Image dimensions are outside the supported feed range. Use at least 320 x 320 pixels and an aspect ratio between 4:5 and 1.91:1.');
    }
  } else if (!assetPath.toLowerCase().endsWith('.mp4') || media.size > 25 * 1024 * 1024 || media.type !== 'video/mp4') {
    throw new Error('Social video must be an MP4 no larger than the Marketing Studio 25 MB storage limit.');
  }
};

const listStudioProjects = async (db: ReturnType<typeof createClient>) => {
  const { data, error } = await db.from('marketing_studio_projects')
    .select('id,title,project_type,status,config,user_id,updated_at')
    .eq('status', 'completed')
    .order('updated_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  const projectIds = (data || []).map((project: Record<string, unknown>) => String(project.id));
  const { data: imageAssets, error: assetError } = projectIds.length
    ? await db.from('marketing_studio_assets').select('project_id,storage_path')
      .in('project_id', projectIds).eq('asset_kind', 'generated_image')
      .order('created_at', { ascending: false }).limit(500)
    : { data: [], error: null };
  if (assetError) throw assetError;
  const imagePathsByProject = new Map<string, string[]>();
  for (const asset of imageAssets || []) {
    const projectId = String(asset.project_id);
    const paths = imagePathsByProject.get(projectId) || [];
    if (paths.length < 10 && !paths.includes(String(asset.storage_path))) {
      paths.push(String(asset.storage_path));
      imagePathsByProject.set(projectId, paths);
    }
  }
  const projects = await Promise.all((data || []).map(async (project: Record<string, unknown>) => {
    const config = project.config && typeof project.config === 'object' ? project.config as Record<string, unknown> : {};
    const videoPath = typeof config.videoPath === 'string' ? config.videoPath : '';
    const configuredImagePath = typeof config.generatedImagePath === 'string' ? config.generatedImagePath : '';
    const imagePath = configuredImagePath || imagePathsByProject.get(String(project.id))?.[0] || '';
    const assetPath = videoPath || imagePath;
    const imagePaths = imagePath
      ? [...new Set([imagePath, ...(imagePathsByProject.get(String(project.id)) || [])])].slice(0, 10)
      : imagePathsByProject.get(String(project.id)) || [];
    const imagePreviews: Array<{ path: string; preview_url: string | null }> = [];
    let previewUrl: string | null = null;
    if (assetPath) {
      if (!isOwnedStudioPath(assetPath, String(project.user_id), String(project.id))) throw new Error('Studio project contains an invalid private asset path.');
      const { data: signed, error: signError } = await db.storage.from('marketing-studio').createSignedUrl(assetPath, 600);
      if (signError) throw signError;
      previewUrl = signed?.signedUrl || null;
    }
    return {
      id: project.id, title: project.title, project_type: project.project_type, updated_at: project.updated_at,
      media_type: videoPath ? 'video' : imagePath ? 'image' : 'text',
      asset_path: assetPath || null,
      asset_paths: imagePaths,
      asset_previews: imagePreviews,
      preview_url: previewUrl,
      caption: [config.headline, config.caption].filter((part) => typeof part === 'string' && part.trim()).join('\n\n'),
    };
  }));
  return projects;
};

const validateVideoCompatibility = (config: Record<string, unknown>, platform: string) => {
  const orientation = config.videoOrientation;
  if (!['portrait', 'landscape', 'square'].includes(String(orientation))) {
    throw new Error('Video format metadata is missing or unsupported. Reopen the Studio project and render the video again.');
  }
  if (platform === 'instagram' && orientation !== 'portrait') {
    throw new Error('Instagram Reels require a portrait 9:16 Studio video. Choose Portrait and render a new video.');
  }
  if (![15, 30, 45, 60].includes(Number(config.duration))) {
    throw new Error('The Studio video duration is outside the supported 15-60 second publishing range.');
  }
};

const publishJob = async (db: ReturnType<typeof createClient>, job: Record<string, unknown>) => {
  const { data: account, error: accountError } = await db.from('marketing_social_accounts')
    .select('id,platform,external_account_id,display_name,token_ciphertext,token_expires_at,status')
    .eq('id', job.account_id).maybeSingle();
  if (accountError) throw accountError;
  if (!account || account.status !== 'connected') throw new Error('The selected social account is disconnected. Reconnect it before publishing.');
  if (job.media_type === 'video') {
    const { data: project, error: projectError } = await db.from('marketing_studio_projects').select('config,title').eq('id', job.project_id).maybeSingle();
    if (projectError) throw projectError;
    if (!project?.config || typeof project.config !== 'object') throw new Error('The Studio project configuration is unavailable.');
    validateVideoCompatibility(project.config as Record<string, unknown>, account.platform);
  }
  if (account.token_expires_at && Date.parse(account.token_expires_at) <= Date.now()) {
    const { error: expiryError } = await db.from('marketing_social_accounts')
      .update({ status: 'reconnect_required', last_error: 'Access token expired.', updated_at: new Date().toISOString() }).eq('id', account.id);
    if (expiryError) throw expiryError;
    throw new Error('Social account authorization expired. Reconnect the account before publishing.');
  }
  const credentials = await decrypt<{ access_token: string; user_access_token?: string }>(
    account.token_ciphertext, `${account.platform}:${account.external_account_id}`,
  );
  const token = credentials.access_token;
  const assetPaths = Array.isArray(job.asset_paths) && job.asset_paths.length
    ? job.asset_paths.map((path) => {
      if (typeof path !== 'string') throw new Error('The saved post contains an invalid media path.');
      return path;
    })
    : typeof job.asset_path === 'string' && job.asset_path ? [job.asset_path] : [];
  const mediaUrls: string[] = [];
  for (const assetPath of assetPaths) {
    if (job.media_type === 'image' || job.media_type === 'video') await validateSocialAsset(db, assetPath, job.media_type);
    if (account.platform === 'facebook' && job.media_type === 'video') {
      mediaUrls.push('');
      continue;
    }
    const { data: signed, error: signError } = await db.storage.from('marketing-studio').createSignedUrl(assetPath, 3600);
    if (signError || !signed) throw signError || new Error('Could not create a secure media link.');
    mediaUrls.push(signed.signedUrl);
  }
  const mediaUrl = mediaUrls[0] || null;
  const linkUrl = typeof job.link_url === 'string' ? job.link_url : '';
  if (linkUrl) {
    const parsedLink = new URL(linkUrl);
    if (!['https:', 'http:'].includes(parsedLink.protocol) || parsedLink.username || parsedLink.password) {
      throw new Error('The saved post link is not a valid public web URL.');
    }
  }
  if (account.platform === 'facebook') {
    let result: Record<string, string>;
    if (job.media_type === 'image' && mediaUrls.length > 1) {
      if (mediaUrls.length > 10) throw new Error('Facebook multi-image posts support at most 10 images.');
      const photoIds: string[] = [];
      for (const url of mediaUrls) {
        const photo = await graphRequest(`${encodeURIComponent(account.external_account_id)}/photos`, token, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url, published: false }),
        });
        if (typeof photo.id !== 'string') throw new Error('Meta did not return an image identifier for the multi-image post.');
        photoIds.push(photo.id);
      }
      const postBody = new URLSearchParams({ message: [job.caption, linkUrl].filter(Boolean).join('\n\n') });
      photoIds.forEach((media_fbid, index) => {
        postBody.set(`attached_media[${index}]`, JSON.stringify({ media_fbid }));
      });
      result = await graphRequest(`${encodeURIComponent(account.external_account_id)}/feed`, token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: postBody,
      });
    } else if (job.media_type === 'image' && mediaUrl) {
      result = await graphRequest(`${encodeURIComponent(account.external_account_id)}/photos`, token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: mediaUrl, caption: [job.caption, linkUrl].filter(Boolean).join('\n\n'), published: true }),
      });
    } else if (job.media_type === 'video' && assetPaths.length) {
      const videoAssetPath = assetPaths[0];
      if (!videoAssetPath) throw new Error('The Facebook video asset is missing.');
      const videoHandle = await uploadFacebookVideoHandle(db, videoAssetPath, credentials.user_access_token || '');
      const { data: project, error: projectError } = await db.from('marketing_studio_projects')
        .select('title').eq('id', job.project_id).maybeSingle();
      if (projectError) throw projectError;
      const videoBody = new URLSearchParams({
        title: text(project?.title, 200) || 'VindiStream video',
        description: [job.caption, linkUrl].filter(Boolean).join('\n\n'),
        fbuploader_video_file_chunk: videoHandle,
      });
      result = await graphRequestAt(GRAPH_VIDEO, `${encodeURIComponent(account.external_account_id)}/videos`, token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: videoBody.toString(),
      });
    } else {
      result = await graphRequest(`${encodeURIComponent(account.external_account_id)}/feed`, token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: job.caption,
          ...(linkUrl ? { link: linkUrl } : {}),
        }),
      });
    }
    const postId = result.post_id || result.id;
    if (!postId) throw new Error('Meta accepted no post identifier; publication was not confirmed.');
    let publishedUrl: string | null = null;
    try {
      const details = await graphRequest(`${encodeURIComponent(postId)}?fields=permalink_url`, token);
      publishedUrl = typeof details.permalink_url === 'string' ? details.permalink_url : null;
    } catch (error) {
      console.error('Facebook post was confirmed, but permalink lookup failed:', safeError(error));
    }
    return {
      external_post_id: postId,
      published_url: publishedUrl,
      provider_state: {},
    };
  }

  if (job.media_type === 'text' || !mediaUrl) throw new Error('Instagram professional accounts require an image or video creative.');
  const isVideo = job.media_type === 'video';
  if (isVideo && !mediaUrl.match(/\.(mp4)(\?|$)/i)) throw new Error('Instagram video publishing currently accepts MP4 assets only.');
  let creation: Record<string, unknown>;
  if (!isVideo && mediaUrls.length > 1) {
    if (mediaUrls.length > 10) throw new Error('Instagram carousel posts support at most 10 images.');
    const children: string[] = [];
    for (const imageUrl of mediaUrls) {
      const child = await graphRequest(`${encodeURIComponent(account.external_account_id)}/media`, token, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image_url: imageUrl, is_carousel_item: true }),
      });
      if (typeof child.id !== 'string') throw new Error('Instagram returned no carousel image identifier.');
      children.push(child.id);
    }
    creation = await graphRequest(`${encodeURIComponent(account.external_account_id)}/media`, token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ media_type: 'CAROUSEL', children: children.join(','), caption: job.caption }),
    });
  } else {
    creation = await graphRequest(`${encodeURIComponent(account.external_account_id)}/media`, token, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(isVideo
        ? { media_type: 'REELS', video_url: mediaUrl, caption: job.caption, share_to_feed: true }
        : { image_url: mediaUrl, caption: job.caption }),
    });
  }
  if (!creation.id) throw new Error('Instagram returned no media container identifier.');
  const { error: containerUpdateError } = await db.from('marketing_social_publish_jobs').update({
    status: 'processing', provider_state: { instagram_container_id: creation.id, waiting_for_media: true },
    updated_at: new Date().toISOString(),
  }).eq('id', job.id).eq('status', 'processing');
  if (containerUpdateError) throw containerUpdateError;
  return { waiting_for_media: true, provider_state: { instagram_container_id: creation.id } };
};

const processDueJobs = async (db: ReturnType<typeof createClient>) => {
  if (Deno.env.get('SOCIAL_PUBLISHING_PAUSED') === 'true') return { processed: 0, paused: true };
  const { error: cleanupError } = await db.from('marketing_social_oauth_states').delete().lt('expires_at', new Date().toISOString());
  if (cleanupError) throw cleanupError;
  const { data: due, error } = await db.from('marketing_social_publish_jobs')
    .select('id,project_id,account_id,campaign_id,media_type,asset_path,asset_paths,link_url,caption,status,approval_status,scheduled_at,attempts,provider_state,claimed_at')
    .in('status', ['pending', 'scheduled', 'processing'])
    .in('approval_status', ['approved', 'not_required'])
    .lte('scheduled_at', new Date().toISOString())
    .order('scheduled_at', { ascending: true })
    .limit(20);
  if (error) throw error;
  let processed = 0;
  for (const job of due || []) {
    if (job.status === 'processing' && job.provider_state?.instagram_container_id) {
      let publicationStarted = false;
      try {
        const { data: pollClaimed, error: pollClaimError } = await db.rpc('claim_marketing_instagram_poll', { p_job_id: job.id });
        if (pollClaimError) throw pollClaimError;
        if (!pollClaimed) continue;
        if (job.provider_state.publishing === true) {
          const { error: unknownError } = await db.from('marketing_social_publish_jobs').update({
            status: 'failed', provider_state: { ...job.provider_state, publication_outcome: 'unknown' },
            error_message: 'Instagram publication may have completed, but confirmation was interrupted. Verify the account before retrying.',
            updated_at: new Date().toISOString(),
          }).eq('id', job.id).eq('status', 'processing');
          if (unknownError) throw unknownError;
          continue;
        }
        const { data: account, error: accountError } = await db.from('marketing_social_accounts')
          .select('id,external_account_id,platform,token_ciphertext,status').eq('id', job.account_id).maybeSingle();
        if (accountError) throw accountError;
        if (!account || account.status !== 'connected') throw new Error('The Instagram account is no longer connected.');
        const token = (await decrypt<{ access_token: string }>(account.token_ciphertext, `${account.platform}:${account.external_account_id}`)).access_token;
        const containerId = String(job.provider_state.instagram_container_id);
        const status = await graphRequest(`${encodeURIComponent(containerId)}?fields=status_code`, token);
        if (status.status_code === 'ERROR' || status.status_code === 'EXPIRED') throw new Error(`Instagram media processing returned ${status.status_code}.`);
        if (status.status_code !== 'FINISHED') continue;
        const { error: startPublishError } = await db.from('marketing_social_publish_jobs').update({
          provider_state: { instagram_container_id: containerId, publishing: true }, updated_at: new Date().toISOString(),
        }).eq('id', job.id).eq('status', 'processing');
        if (startPublishError) throw startPublishError;
        publicationStarted = true;
        const published = await graphRequest(`${encodeURIComponent(account.external_account_id)}/media_publish`, token, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ creation_id: containerId }),
        });
        if (!published.id) throw new Error('Instagram did not confirm a published post identifier.');
        let publishedUrl: string | null = null;
        let permalinkError: string | null = null;
        try {
          const details = await graphRequest(`${encodeURIComponent(published.id)}?fields=permalink`, token);
          publishedUrl = typeof details.permalink === 'string' ? details.permalink : null;
        } catch (error) {
          permalinkError = safeError(error);
          console.error('Instagram post was confirmed, but permalink lookup failed:', permalinkError);
        }
        const { error: publishUpdateError } = await db.from('marketing_social_publish_jobs').update({
          status: 'published', external_post_id: published.id, published_url: publishedUrl, published_at: new Date().toISOString(),
          provider_state: { instagram_container_id: containerId, publishing: false, ...(permalinkError ? { permalink_error: permalinkError } : {}) }, updated_at: new Date().toISOString(),
        }).eq('id', job.id).eq('status', 'processing');
        if (publishUpdateError) throw publishUpdateError;
        const { error: syncError } = await db.from('marketing_social_accounts').update({ last_synced_at: new Date().toISOString(), last_error: null }).eq('id', account.id);
        if (syncError) throw syncError;
        processed++;
      } catch (error) {
        const { error: updateError } = await db.from('marketing_social_publish_jobs').update({
          status: 'failed', error_message: safeError(error),
          provider_state: publicationStarted || job.provider_state?.publishing
            ? { ...job.provider_state, publishing: true, publication_outcome: 'unknown' }
            : job.provider_state,
          updated_at: new Date().toISOString(),
        }).eq('id', job.id).eq('status', 'processing');
        if (updateError) throw updateError;
      }
      continue;
    }
    if (job.status === 'processing') {
      if (job.claimed_at && Date.parse(job.claimed_at) > Date.now() - 45_000) continue;
      const { error: unknownError } = await db.from('marketing_social_publish_jobs').update({
        status: 'failed', provider_state: { publication_outcome: 'unknown' },
        error_message: 'The publishing worker stopped before confirming the result. Verify the account before retrying.',
        updated_at: new Date().toISOString(),
      }).eq('id', job.id).eq('status', 'processing');
      if (unknownError) throw unknownError;
      continue;
    }
    const { data: claim, error: claimError } = await db.rpc('claim_marketing_social_job', { p_job_id: job.id });
    if (claimError) throw claimError;
    if (!claim?.[0]?.claimed) continue;
    let publicationResult: Record<string, unknown> | null = null;
    try {
      const result = await publishJob(db, job);
      if (result.waiting_for_media) { processed++; continue; }
      publicationResult = result;
      const { error: updateError } = await db.from('marketing_social_publish_jobs').update({
        status: 'published', external_post_id: result.external_post_id,
        published_url: result.published_url, provider_state: result.provider_state,
        published_at: new Date().toISOString(), error_message: null, updated_at: new Date().toISOString(),
      }).eq('id', job.id).eq('status', 'processing');
      if (updateError) throw updateError;
      const { error: syncError } = await db.from('marketing_social_accounts').update({ last_synced_at: new Date().toISOString(), last_error: null }).eq('id', job.account_id);
      if (syncError) throw syncError;
      processed++;
    } catch (error) {
      const status = Number((error as { providerStatus?: number })?.providerStatus);
      const retryable = status === 429;
      const attempts = Number(job.attempts) + 1;
      const outcomeUnknown = Boolean(publicationResult) || status >= 500 || status === 0;
      const nextStatus = retryable && attempts < 3 && !outcomeUnknown ? 'scheduled' : 'failed';
      const { error: jobUpdateError } = await db.from('marketing_social_publish_jobs').update({
        status: nextStatus, error_message: safeError(error),
        ...(outcomeUnknown ? {
          provider_state: {
            ...(job.provider_state || {}),
            publication_outcome: 'unknown',
            ...(publicationResult?.external_post_id ? { confirmed_external_post_id: publicationResult.external_post_id } : {}),
          },
        } : {}),
        scheduled_at: nextStatus === 'scheduled' ? new Date(Date.now() + attempts * 60_000).toISOString() : job.scheduled_at,
        updated_at: new Date().toISOString(),
      }).eq('id', job.id).eq('status', 'processing');
      if (jobUpdateError) throw jobUpdateError;
      const { error: accountUpdateError } = await db.from('marketing_social_accounts').update({
        ...(requiresMetaReconnect(error)
          ? { status: 'reconnect_required', last_error: 'Meta authorization expired, was revoked, or no longer grants required permissions.' }
          : { last_error: safeError(error) }),
        updated_at: new Date().toISOString(),
      }).eq('id', job.account_id);
      if (accountUpdateError) throw accountUpdateError;
    }
  }
  return { processed, paused: false };
};

const processDueFacebookLiveAnnouncements = async (db: ReturnType<typeof createClient>) => {
  const staleBefore = new Date(Date.now() - 10 * 60_000).toISOString();
  const { error: staleError } = await db.from('facebook_live_announcement_jobs')
    .update({
      status: 'unknown',
      last_error: 'Worker stopped before confirming publication. Verify the Facebook Page before retrying.',
      updated_at: new Date().toISOString(),
    })
    .eq('status', 'processing').lt('processing_started_at', staleBefore);
  if (staleError) throw staleError;
  const { data: jobs, error: claimError } = await db.rpc('claim_facebook_live_announcement_jobs', { p_limit: 20 });
  if (claimError) throw claimError;
  let published = 0;
  let failed = 0;
  for (const job of jobs || []) {
    let publicationConfirmed = false;
    try {
      const { data: channel, error: channelError } = await db.from('facebook_notification_channels')
        .select('id,user_id,target_type,target_id,page_id,token_ciphertext,token_expires_at,permissions,status,auto_announce_live')
        .eq('id', job.channel_id).eq('user_id', job.user_id).maybeSingle();
      if (channelError) throw channelError;
      if (!channel || channel.status !== 'connected' || !channel.auto_announce_live
        || !channel.permissions?.includes('pages_manage_posts')) {
        const { error: cancelError } = await db.from('facebook_live_announcement_jobs')
          .update({ status: 'cancelled', last_error: 'The Page is disconnected or live announcements are disabled.', updated_at: new Date().toISOString() })
          .eq('id', job.id).eq('status', 'processing');
        if (cancelError) throw cancelError;
        continue;
      }
      if (channel.token_expires_at && Date.parse(channel.token_expires_at) <= Date.now()) {
        const { error: expireError } = await db.from('facebook_notification_channels')
          .update({ status: 'reconnect_required', last_error: 'Access token expired.', updated_at: new Date().toISOString() })
          .eq('id', channel.id);
        if (expireError) throw expireError;
        throw new Error('Facebook Page authorization expired. Reconnect the Page before publishing live announcements.');
      }
      const context = `facebook-notification:${channel.user_id}:${channel.target_type}:${channel.target_id}:${channel.page_id}`;
      const token = (await decrypt<{ access_token: string }>(channel.token_ciphertext, context)).access_token;
      const { data: profile, error: profileError } = await db.from('profiles')
        .select('full_name,name').eq('id', job.user_id).maybeSingle();
      if (profileError) throw profileError;
      const hostName = text(profile?.full_name || profile?.name, 120) || 'A VindiStream host';
      const streamTitle = text(job.stream_title, 300) || 'Live now';
      const watchUrl = new URL('https://www.vindistream.com/');
      watchUrl.searchParams.set('view', 'viewer');
      watchUrl.searchParams.set('stream', String(job.stream_id));
      const caption = `${hostName} is live on VindiStream: ${streamTitle}\nWatch here: ${watchUrl.toString()}`;
      let result: Record<string, string>;
      if (typeof job.thumbnail_url === 'string' && job.thumbnail_url) {
        const thumbnailUrl = new URL(job.thumbnail_url);
        if (thumbnailUrl.protocol !== 'https:' || thumbnailUrl.username || thumbnailUrl.password) {
          throw new Error('The saved stream thumbnail is not a valid public HTTPS image URL.');
        }
        result = await graphRequest(`${encodeURIComponent(channel.page_id)}/photos`, token, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: thumbnailUrl.toString(), caption, published: true }),
        });
      } else {
        result = await graphRequest(`${encodeURIComponent(channel.page_id)}/feed`, token, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message: caption, link: watchUrl.toString() }),
        });
      }
      const postId = result.post_id || result.id;
      if (!postId) throw new Error('Meta returned no Facebook post identifier; publication was not confirmed.');
      publicationConfirmed = true;
      let publishedUrl: string | null = null;
      try {
        const post = await graphRequest(`${encodeURIComponent(postId)}?fields=permalink_url`, token);
        publishedUrl = typeof post.permalink_url === 'string' ? post.permalink_url : null;
      } catch (error) {
        console.warn('Facebook live announcement was published, but permalink lookup failed:', safeError(error));
      }
      const { error: updateError } = await db.from('facebook_live_announcement_jobs')
        .update({
          status: 'published', external_post_id: postId, published_url: publishedUrl,
          last_error: null, updated_at: new Date().toISOString(),
        })
        .eq('id', job.id).eq('status', 'processing');
      if (updateError) throw updateError;
      const { error: channelUpdateError } = await db.from('facebook_notification_channels')
        .update({ last_published_at: new Date().toISOString(), last_error: null, updated_at: new Date().toISOString() })
        .eq('id', channel.id);
      if (channelUpdateError) throw channelUpdateError;
      published++;
    } catch (error) {
      const status = Number((error as { providerStatus?: number })?.providerStatus);
      const attempts = Number(job.attempts);
      const outcomeUnknown = publicationConfirmed || status >= 500 || status === 0;
      const nextStatus = status === 429 && attempts < 3 && !outcomeUnknown ? 'pending' : outcomeUnknown ? 'unknown' : 'failed';
      const errorMessage = safeError(error);
      const { error: jobError } = await db.from('facebook_live_announcement_jobs')
        .update({
          status: nextStatus,
          last_error: errorMessage,
          ...(nextStatus === 'pending' ? { next_attempt_at: new Date(Date.now() + attempts * 60_000).toISOString() } : {}),
          updated_at: new Date().toISOString(),
        })
        .eq('id', job.id).eq('status', 'processing');
      if (jobError) throw jobError;
      const { error: channelUpdateError } = await db.from('facebook_notification_channels')
        .update({
          ...(requiresMetaReconnect(error)
            ? { status: 'reconnect_required', last_error: 'Meta authorization expired, was revoked, or no longer grants required permissions.' }
            : { last_error: errorMessage }),
          updated_at: new Date().toISOString(),
        })
        .eq('id', job.channel_id);
      if (channelUpdateError) throw channelUpdateError;
      failed++;
    }
  }
  return { processed: (jobs || []).length, published, failed };
};

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (request.method !== 'POST') return json({ error: 'POST required.' }, 405);
  const url = Deno.env.get('SUPABASE_URL') || '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
  if (!url || !serviceKey) return json({ error: 'Social publishing server configuration is incomplete.' }, 503);
  const db = createClient(url, serviceKey);
  let body: Record<string, unknown>;
  try { body = await request.json(); }
  catch { return json({ error: 'Expected a JSON request body.' }, 400); }
  const action = text(body.action, 40);

  try {
    if (action === 'run_due') {
      const cronSecret = Deno.env.get('AI_MARKETING_CRON_SECRET');
      if (!cronSecret || request.headers.get('x-cron-secret') !== cronSecret) return json({ error: 'Scheduled publishing authentication failed.' }, 401);
      const social = await processDueJobs(db);
      const facebookLive = await processDueFacebookLiveAnnouncements(db);
      return json({ ...social, facebook_live_announcements: facebookLive });
    }
    const authorization = request.headers.get('authorization') || '';
    const bearerToken = authorization.replace(/^Bearer\s+/i, '');
    let user: Awaited<ReturnType<typeof assertAuthenticated>>;
    try {
      user = facebookChannelActions.has(action)
        ? await assertAuthenticated(db, bearerToken)
        : await assertAdmin(db, bearerToken);
    } catch (error) {
      const status = Number((error as { httpStatus?: number })?.httpStatus);
      if (status === 401 || status === 403) return json({ error: safeError(error) }, status);
      throw error;
    }
    if (action === 'facebook_channel_oauth_start') {
      const { appId, appSecret, redirectUri } = oauthConfig();
      const configurationId = businessLoginConfigurationId('facebook_channel');
      const stateBytes = crypto.getRandomValues(new Uint8Array(32));
      const state = bytesToBase64(stateBytes).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
      const stateHash = await hashState(state);
      const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
      const { error } = await db.from('marketing_social_oauth_states').insert({
        user_id: user.id, state_hash: stateHash, expires_at: expiresAt, purpose: 'facebook_channel',
      });
      if (error) throw error;
      return json({
        authorization_url: buildMetaBusinessLoginUrl({
          appId, configurationId, graphVersion: graphVersion(), redirectUri, state,
        }),
        diagnostics: diagnoseMetaBusinessLogin({
          appId, appSecret, configurationId, graphVersion: graphVersion(), redirectUri,
        }),
      });
    }
    if (action === 'facebook_channel_oauth_complete') {
      const code = text(body.code, 4096);
      const state = text(body.state, 256);
      if (!code || !state) return json({ error: 'OAuth code and state are required.' }, 400);
      const { data: oauthState, error } = await db.from('marketing_social_oauth_states')
        .select('id,user_id,status,expires_at')
        .eq('state_hash', await hashState(state)).eq('user_id', user.id).eq('purpose', 'facebook_channel').maybeSingle();
      if (error) throw error;
      if (!oauthState || oauthState.status !== 'pending' || Date.parse(oauthState.expires_at) <= Date.now()) {
        return json({ error: 'Facebook authorization expired or was already used. Start the connection again.' }, 409);
      }
      const discovered = await exchangeMetaCode(code, false);
      const facebookPages = discovered.filter((account) => account.platform === 'facebook');
      if (!facebookPages.length) {
        return json({ error: 'No Facebook Pages with content-creation access were found. Grant Page access and approve the requested permissions, then reconnect.' }, 409);
      }
      const ciphertext = await encrypt(facebookPages, oauthState.id);
      const { data: updated, error: updateError } = await db.from('marketing_social_oauth_states')
        .update({ status: 'exchanged', discovered_accounts_ciphertext: ciphertext })
        .eq('id', oauthState.id).eq('status', 'pending').select('id').maybeSingle();
      if (updateError) throw updateError;
      if (!updated) return json({ error: 'Facebook authorization was already consumed. Start the connection again.' }, 409);
      return json({
        oauth_session_id: oauthState.id,
        accounts: facebookPages.map(({ external_account_id, display_name, permissions, expires_at, picture_url }) => ({
          external_account_id, display_name, permissions, expires_at, picture_url,
        })),
      });
    }
    if (action === 'facebook_channel_connect') {
      const sessionId = text(body.oauth_session_id, 64);
      const pageId = text(body.external_account_id, 128);
      const targetType = text(body.target_type, 20);
      const targetId = text(body.target_id, 64);
      if (!sessionId || !pageId || !/^[0-9a-f-]{36}$/i.test(targetId)) {
        return json({ error: 'Choose a Facebook Page and a valid profile or store target.' }, 400);
      }
      await assertFacebookTarget(db, user.id, targetType, targetId);
      const { data: oauthState, error } = await db.from('marketing_social_oauth_states')
        .select('id,status,expires_at,discovered_accounts_ciphertext')
        .eq('id', sessionId).eq('user_id', user.id).eq('purpose', 'facebook_channel').eq('status', 'exchanged').maybeSingle();
      if (error) throw error;
      if (!oauthState || Date.parse(oauthState.expires_at) <= Date.now() || !oauthState.discovered_accounts_ciphertext) {
        return json({ error: 'Facebook Page selection expired. Connect Facebook again.' }, 409);
      }
      const candidates = await decrypt<DiscoveredAccount[]>(oauthState.discovered_accounts_ciphertext, oauthState.id);
      const candidate = candidates.find((account) => account.platform === 'facebook' && account.external_account_id === pageId);
      if (!candidate) return json({ error: 'The selected Page was not found in this Facebook authorization.' }, 403);
      if (!candidate.permissions.includes('pages_manage_posts')) {
        return json({ error: 'Meta did not grant pages_manage_posts. Reconnect and approve Page publishing access.' }, 403);
      }
      const { data: channel, error: upsertError } = await db.from('facebook_notification_channels').upsert({
        user_id: user.id, target_type: targetType, target_id: targetId,
        page_id: candidate.external_account_id, page_name: candidate.display_name,
        page_picture_url: candidate.picture_url || null,
        token_ciphertext: await encrypt(
          { access_token: candidate.token },
          `facebook-notification:${user.id}:${targetType}:${targetId}:${candidate.external_account_id}`,
        ),
        token_expires_at: candidate.expires_at, permissions: candidate.permissions,
        status: 'connected', last_error: null, updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id,target_type,target_id,page_id' })
        .select('id,page_id,page_name,page_picture_url,auto_announce_live,token_expires_at,permissions,status,last_published_at,last_error')
        .single();
      if (upsertError) throw upsertError;
      return json({ channel });
    }
    if (action === 'facebook_channel_oauth_finish') {
      const sessionId = text(body.oauth_session_id, 64);
      const { error } = await db.from('marketing_social_oauth_states')
        .delete().eq('id', sessionId).eq('user_id', user.id).eq('purpose', 'facebook_channel');
      if (error) throw error;
      return json({ completed: true });
    }
    if (action === 'facebook_channel_list') {
      const targetType = text(body.target_type, 20);
      const targetId = text(body.target_id, 64);
      if (!/^[0-9a-f-]{36}$/i.test(targetId)) return json({ error: 'A valid profile or store target is required.' }, 400);
      await assertFacebookTarget(db, user.id, targetType, targetId);
      const { data, error } = await db.from('facebook_notification_channels')
        .select('id,page_id,page_name,page_picture_url,auto_announce_live,status,token_expires_at,permissions,last_published_at,last_error')
        .eq('user_id', user.id).eq('target_type', targetType).eq('target_id', targetId)
        .neq('status', 'disconnected').order('created_at', { ascending: false });
      if (error) throw error;
      return json({ channels: data || [] });
    }
    if (action === 'facebook_channel_disconnect') {
      const channelId = text(body.channel_id, 64);
      const { data, error } = await db.from('facebook_notification_channels')
        .update({ status: 'disconnected', token_ciphertext: '', auto_announce_live: false, last_error: null, updated_at: new Date().toISOString() })
        .eq('id', channelId).eq('user_id', user.id).neq('status', 'disconnected')
        .select('id,page_name').maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: 'Facebook Page connection was not found.' }, 404);
      return json({ disconnected: true, page_name: data.page_name });
    }
    if (action === 'facebook_channel_set_live_announcements') {
      const channelId = text(body.channel_id, 64);
      const enabled = body.enabled === true;
      if (!/^[0-9a-f-]{36}$/i.test(channelId)) return json({ error: 'A valid Facebook Page connection is required.' }, 400);
      const { data: current, error: currentError } = await db.from('facebook_notification_channels')
        .select('id,status,permissions').eq('id', channelId).eq('user_id', user.id).maybeSingle();
      if (currentError) throw currentError;
      if (!current) return json({ error: 'Facebook Page connection was not found.' }, 404);
      if (enabled && (current.status !== 'connected' || !current.permissions?.includes('pages_manage_posts'))) {
        return json({ error: 'Reconnect the Page and grant pages_manage_posts before enabling live announcements.' }, 409);
      }
      const { data: channel, error: updateError } = await db.from('facebook_notification_channels')
        .update({ auto_announce_live: enabled, updated_at: new Date().toISOString() })
        .eq('id', channelId).eq('user_id', user.id)
        .select('id,page_id,page_name,page_picture_url,auto_announce_live,status,token_expires_at,permissions,last_published_at,last_error')
        .maybeSingle();
      if (updateError) throw updateError;
      if (!channel) return json({ error: 'Facebook Page connection was not found.' }, 404);
      return json({ channel });
    }
    if (action === 'facebook_channel_publish') {
      const channelId = text(body.channel_id, 64);
      const idempotencyKey = text(body.idempotency_key, 64);
      const message = typeof body.message === 'string' ? body.message.trim() : '';
      if (!channelId || !/^[0-9a-f-]{36}$/i.test(idempotencyKey)) {
        return json({ error: 'Choose a Facebook Page and provide a valid request ID.' }, 400);
      }
      if (!message || message.length > 2200) return json({ error: 'Facebook Page updates must contain 1 to 2,200 characters.' }, 400);
      const { data: channel, error: channelError } = await db.from('facebook_notification_channels')
        .select('id,user_id,target_type,target_id,page_id,page_name,token_ciphertext,token_expires_at,permissions,status')
        .eq('id', channelId).eq('user_id', user.id).maybeSingle();
      if (channelError) throw channelError;
      if (!channel || channel.status !== 'connected' || !channel.token_ciphertext) {
        return json({ error: 'This Facebook Page is disconnected. Reconnect it before publishing.' }, 409);
      }
      await assertFacebookTarget(db, user.id, channel.target_type, channel.target_id);
      if (channel.token_expires_at && Date.parse(channel.token_expires_at) <= Date.now()) {
        const { error: expiryError } = await db.from('facebook_notification_channels')
          .update({ status: 'reconnect_required', last_error: 'Facebook authorization expired.', updated_at: new Date().toISOString() })
          .eq('id', channel.id);
        if (expiryError) throw expiryError;
        return json({ error: 'Facebook authorization expired. Reconnect the Page before publishing.' }, 409);
      }
      if (!channel.permissions.includes('pages_manage_posts')) {
        return json({ error: 'This connection does not have Facebook Page publishing permission. Reconnect and approve pages_manage_posts.' }, 403);
      }
      const tokenContext = `facebook-notification:${user.id}:${channel.target_type}:${channel.target_id}:${channel.page_id}`;
      const pageToken = (await decrypt<{ access_token: string }>(channel.token_ciphertext, tokenContext)).access_token;
      const { data: post, error: postInsertError } = await db.from('facebook_notification_posts')
        .insert({ channel_id: channel.id, user_id: user.id, idempotency_key: idempotencyKey, message })
        .select('id').single();
      if (postInsertError) {
        if (postInsertError.code !== '23505') throw postInsertError;
        const { data: previousPost, error: previousPostError } = await db.from('facebook_notification_posts')
          .select('status,external_post_id,published_url,error_message')
          .eq('user_id', user.id).eq('idempotency_key', idempotencyKey).maybeSingle();
        if (previousPostError) throw previousPostError;
        if (previousPost?.status === 'published') {
          return json({ published: true, post_id: previousPost.external_post_id, published_url: previousPost.published_url, duplicate_request: true });
        }
        return json({
          error: previousPost?.status === 'failed'
            ? `This request already failed: ${previousPost.error_message || 'check the Page and retry with a new request.'}`
            : 'The result for this request is not confirmed. Check the Facebook Page before retrying to avoid duplicate posts.',
          result_unknown: previousPost?.status !== 'failed',
        }, 409);
      }
      let result: Record<string, string>;
      try {
        const postParameters = new URLSearchParams({ message });
        result = await graphRequest(`${encodeURIComponent(channel.page_id)}/feed`, pageToken, {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: postParameters,
        });
      } catch (error) {
        const providerStatus = Number((error as { providerStatus?: number })?.providerStatus);
        const unknown = !providerStatus || providerStatus >= 500;
        const errorMessage = safeError(error);
        const { error: postUpdateError } = await db.from('facebook_notification_posts')
          .update({ status: unknown ? 'unknown' : 'failed', error_message: errorMessage, updated_at: new Date().toISOString() })
          .eq('id', post.id);
        if (postUpdateError) throw postUpdateError;
        if (requiresMetaReconnect(error)) {
          const { error: channelUpdateError } = await db.from('facebook_notification_channels')
            .update({
              status: 'reconnect_required',
              last_error: 'Meta authorization expired, was revoked, or no longer grants required permissions.',
              updated_at: new Date().toISOString(),
            })
            .eq('id', channel.id);
          if (channelUpdateError) throw channelUpdateError;
        }
        return json({
          error: unknown
            ? 'Facebook did not confirm whether the Page update was published. Check the Page before trying again.'
            : errorMessage,
          result_unknown: unknown,
        }, unknown ? 502 : 400);
      }
      const postId = result.id;
      if (!postId) {
        const { error: unknownError } = await db.from('facebook_notification_posts')
          .update({ status: 'unknown', error_message: 'Facebook returned no post ID.', updated_at: new Date().toISOString() })
          .eq('id', post.id);
        if (unknownError) throw unknownError;
        return json({ error: 'Facebook returned no post ID. Check the Page before retrying.', result_unknown: true }, 502);
      }
      let publishedUrl: string | null = null;
      try {
        const details = await graphRequest(`${encodeURIComponent(postId)}?fields=permalink_url`, pageToken);
        publishedUrl = typeof details.permalink_url === 'string' ? details.permalink_url : null;
      } catch (error) {
        console.error('Facebook Page post was confirmed, but permalink lookup failed:', safeError(error));
      }
      const { error: postUpdateError } = await db.from('facebook_notification_posts')
        .update({
          status: 'published', external_post_id: postId, published_url: publishedUrl,
          error_message: null, updated_at: new Date().toISOString(),
        }).eq('id', post.id);
      if (postUpdateError) {
        console.error('Facebook Page post succeeded, but its history could not be updated:', safeError(postUpdateError));
      }
      const { error: channelUpdateError } = await db.from('facebook_notification_channels')
        .update({ last_published_at: new Date().toISOString(), last_error: null, updated_at: new Date().toISOString() })
        .eq('id', channel.id);
      if (channelUpdateError) console.error('Facebook Page post succeeded, but channel status could not be updated:', safeError(channelUpdateError));
      return json({ published: true, post_id: postId, published_url: publishedUrl });
    }
    if (action === 'oauth_start') {
      const { appId, appSecret, redirectUri } = oauthConfig();
      const configurationId = businessLoginConfigurationId('marketing');
      const stateBytes = crypto.getRandomValues(new Uint8Array(32));
      const state = bytesToBase64(stateBytes).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
      const stateHash = await hashState(state);
      const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
      const { error } = await db.from('marketing_social_oauth_states').insert({ user_id: user.id, state_hash: stateHash, expires_at: expiresAt, purpose: 'marketing' });
      if (error) throw error;
      return json({
        authorization_url: buildMetaBusinessLoginUrl({
          appId, configurationId, graphVersion: graphVersion(), redirectUri, state,
        }),
        diagnostics: diagnoseMetaBusinessLogin({
          appId, appSecret, configurationId, graphVersion: graphVersion(), redirectUri,
        }),
      });
    }
    if (action === 'oauth_complete') {
      const code = text(body.code, 4096);
      const state = text(body.state, 256);
      if (!code || !state) return json({ error: 'OAuth code and state are required.' }, 400);
      const { data: oauthState, error } = await db.from('marketing_social_oauth_states')
        .select('id,user_id,status,expires_at').eq('state_hash', await hashState(state)).eq('user_id', user.id).eq('purpose', 'marketing').maybeSingle();
      if (error) throw error;
      if (!oauthState || oauthState.status !== 'pending' || Date.parse(oauthState.expires_at) <= Date.now()) return json({ error: 'OAuth state is expired or already used. Start account connection again.' }, 409);
      const discovered = await exchangeMetaCode(code, true);
      if (!discovered.length) return json({ error: 'No manageable Facebook Pages or linked Instagram professional accounts were found. Grant page access and the requested publishing permissions, then reconnect.' }, 409);
      const ciphertext = await encrypt(discovered, oauthState.id);
      const { data: updated, error: updateError } = await db.from('marketing_social_oauth_states')
        .update({ status: 'exchanged', discovered_accounts_ciphertext: ciphertext })
        .eq('id', oauthState.id).eq('status', 'pending').select('id').maybeSingle();
      if (updateError) throw updateError;
      if (!updated) return json({ error: 'OAuth state was already consumed. Start account connection again.' }, 409);
      return json({
        oauth_session_id: oauthState.id,
        accounts: discovered.map(({ platform, external_account_id, display_name, permissions, expires_at, picture_url }) => ({
          platform, external_account_id, display_name, permissions, expires_at, picture_url,
        })),
      });
    }
    if (action === 'list_accounts') {
      const { data, error } = await db.from('marketing_social_accounts')
        .select('id,platform,external_account_id,display_name,profile_picture_url,page_tasks,token_expires_at,permissions,status,last_synced_at,last_error,updated_at')
        .neq('status', 'disconnected').order('created_at', { ascending: false });
      if (error) throw error;
      return json({ accounts: data || [] });
    }
    if (action === 'set_daily_limit') {
      const limit = Number(body.limit);
      if (!Number.isInteger(limit) || limit < 0 || limit > 100) return json({ error: 'Daily post limit must be a whole number from 0 to 100.' }, 400);
      const { error } = await db.from('ai_agent_settings')
        .update({ daily_social_post_limit: limit, updated_at: new Date().toISOString() }).eq('singleton', true);
      if (error) throw error;
      const { error: auditError } = await db.from('ai_agent_actions').insert({
        action_type: 'execute', action_name: 'social_daily_limit_updated', status: 'completed', mode: 'copilot',
        reason: 'Administrator updated the daily social publishing limit.',
        result: { daily_social_post_limit: limit }, actor_id: user.id,
      });
      if (auditError) throw auditError;
      return json({ limit });
    }
    if (action === 'get_settings') {
      const { data, error } = await db.from('ai_agent_settings')
        .select('daily_social_post_limit,mode,status').eq('singleton', true).single();
      if (error) throw error;
      return json({ settings: data });
    }
    if (action === 'connect_account') {
      const sessionId = text(body.oauth_session_id, 64);
      const accountId = text(body.external_account_id, 128);
      const { data: oauthState, error } = await db.from('marketing_social_oauth_states')
        .select('id,user_id,status,expires_at,discovered_accounts_ciphertext,connected_external_account_ids')
        .eq('id', sessionId).eq('user_id', user.id).eq('purpose', 'marketing').eq('status', 'exchanged').maybeSingle();
      if (error) throw error;
      if (!oauthState || Date.parse(oauthState.expires_at) <= Date.now() || !oauthState.discovered_accounts_ciphertext) return json({ error: 'Account selection expired. Connect the account again.' }, 409);
      const candidates = await decrypt<DiscoveredAccount[]>(oauthState.discovered_accounts_ciphertext, oauthState.id);
      const platform = text(body.platform, 20);
      const candidate = candidates.find((item) => item.external_account_id === accountId && item.platform === platform);
      if (!candidate) return json({ error: 'The selected account was not in this OAuth session.' }, 403);
      const requiredPermissions = candidate.platform === 'facebook'
        ? ['pages_manage_posts']
        : ['instagram_basic', 'instagram_content_publish'];
      const missingPermissions = requiredPermissions.filter((permission) => !candidate.permissions.includes(permission));
      if (missingPermissions.length) return json({ error: `Meta did not grant required ${candidate.platform} permissions: ${missingPermissions.join(', ')}. Reconnect and approve the requested permissions.` }, 403);
      if ((oauthState.connected_external_account_ids || []).includes(`${candidate.platform}:${candidate.external_account_id}`)) {
        return json({ already_connected: true });
      }
      const { data: account, error: upsertError } = await db.from('marketing_social_accounts').upsert({
        platform: candidate.platform, external_account_id: candidate.external_account_id,
        display_name: candidate.display_name,
        token_ciphertext: await encrypt({
          access_token: candidate.token,
          user_access_token: candidate.user_access_token,
        }, `${candidate.platform}:${candidate.external_account_id}`),
        token_expires_at: candidate.expires_at, permissions: candidate.permissions, status: 'connected',
        connected_by: user.id, profile_picture_url: candidate.picture_url || null,
        page_tasks: candidate.page_tasks || [],
        last_synced_at: new Date().toISOString(), last_error: null, updated_at: new Date().toISOString(),
      }, { onConflict: 'platform,external_account_id' })
        .select('id,platform,external_account_id,display_name,profile_picture_url,page_tasks,token_expires_at,permissions,status,last_synced_at,updated_at').single();
      if (upsertError) throw upsertError;
      const connectedIds = [...new Set([...(oauthState.connected_external_account_ids || []), `${candidate.platform}:${candidate.external_account_id}`])];
      const { error: selectionError } = await db.from('marketing_social_oauth_states')
        .update({ connected_external_account_ids: connectedIds }).eq('id', oauthState.id);
      if (selectionError) throw selectionError;
      const { error: auditError } = await db.from('ai_agent_actions').insert({
        action_type: 'execute', action_name: 'social_account_connected', status: 'completed', mode: 'copilot',
        reason: `Administrator connected an authorized ${candidate.platform} publishing account.`,
        result: { social_account_id: account.id, platform: account.platform }, actor_id: user.id,
      });
      if (auditError) throw auditError;
      return json({ account });
    }
    if (action === 'oauth_finish') {
      const sessionId = text(body.oauth_session_id, 64);
      const { error } = await db.from('marketing_social_oauth_states')
        .delete().eq('id', sessionId).eq('user_id', user.id).eq('purpose', 'marketing').eq('status', 'exchanged');
      if (error) throw error;
      return json({ completed: true });
    }
    if (action === 'disconnect_account') {
      const accountId = text(body.account_id, 64);
      const { data: account, error } = await db.from('marketing_social_accounts')
        .update({ status: 'disconnected', token_ciphertext: '', last_error: null, updated_at: new Date().toISOString() })
        .eq('id', accountId).neq('status', 'disconnected')
        .select('id,platform,external_account_id').maybeSingle();
      if (error) throw error;
      if (!account) return json({ error: 'Connected account not found.' }, 404);
      const { error: jobsError } = await db.from('marketing_social_publish_jobs')
        .update({ status: 'cancelled', error_message: 'The connected social account was disconnected.', updated_at: new Date().toISOString() })
        .eq('account_id', account.id).in('status', ['pending', 'scheduled']);
      if (jobsError) throw jobsError;
      const { error: auditError } = await db.from('ai_agent_actions').insert({
        action_type: 'execute', action_name: 'social_account_disconnected', status: 'completed', mode: 'copilot',
        reason: `Administrator disconnected a ${account.platform} publishing account.`,
        result: { social_account_id: account.id, platform: account.platform }, actor_id: user.id,
      });
      if (auditError) throw auditError;
      return json({ disconnected: true });
    }
    if (action === 'list_projects') return json({ projects: await listStudioProjects(db) });
    if (action === 'list_project_assets') {
      const projectId = text(body.project_id, 64);
      if (!/^[0-9a-f-]{36}$/i.test(projectId)) return json({ error: 'A valid Studio project is required.' }, 400);
      const { data: project, error: projectError } = await db.from('marketing_studio_projects')
        .select('id,user_id,config,status').eq('id', projectId).eq('status', 'completed').maybeSingle();
      if (projectError) throw projectError;
      if (!project) return json({ error: 'The completed Studio project was not found.' }, 404);
      const { data: assets, error: assetsError } = await db.from('marketing_studio_assets')
        .select('storage_path').eq('project_id', projectId).eq('asset_kind', 'generated_image')
        .order('created_at', { ascending: false }).limit(10);
      if (assetsError) throw assetsError;
      const config = project.config && typeof project.config === 'object' ? project.config as Record<string, unknown> : {};
      const configuredPath = typeof config.generatedImagePath === 'string' ? config.generatedImagePath : '';
      const paths = [...new Set([configuredPath, ...(assets || []).map((asset: Record<string, unknown>) => String(asset.storage_path))].filter(Boolean))].slice(0, 10);
      const previews = await Promise.all(paths.map(async (path) => {
        if (!isOwnedStudioPath(path, String(project.user_id), String(project.id))) throw new Error('Studio project contains an invalid private image path.');
        const { data: signed, error: signError } = await db.storage.from('marketing-studio').createSignedUrl(path, 600);
        if (signError) throw signError;
        return { path, preview_url: signed?.signedUrl || null };
      }));
      return json({ assets: previews });
    }
    if (action === 'list_jobs') {
      const { data, error } = await db.from('marketing_social_publish_jobs')
        .select('id,project_id,account_id,campaign_id,media_type,asset_path,asset_paths,link_url,caption,status,approval_status,scheduled_at,external_post_id,published_url,error_message,attempts,created_at,published_at,provider_state,marketing_social_accounts(platform,display_name,external_account_id),marketing_studio_projects(title)')
        .order('scheduled_at', { ascending: false }).limit(100);
      if (error) throw error;
      return json({ jobs: data || [] });
    }
    if (action === 'list_metrics') {
      const { data, error } = await db.from('marketing_social_post_metrics')
        .select('job_id,platform,reach,impressions,engagement,clicks,raw_metrics,synced_at,error_message')
        .order('synced_at', { ascending: false }).limit(100);
      if (error) throw error;
      return json({ metrics: data || [] });
    }
    if (action === 'list_insight_history') {
      const { data, error } = await db.from('marketing_social_insight_history')
        .select('id,account_id,job_id,external_object_id,object_kind,metric_name,period_start,period_end,metric_value,captured_at,marketing_social_accounts(display_name)')
        .order('period_end', { ascending: false }).limit(1500);
      if (error) throw error;
      return json({ snapshots: data || [] });
    }
    if (action === 'sync_metrics') {
      const { data: publishedJobs, error: jobsError } = await db.from('marketing_social_publish_jobs')
        .select('id,account_id,external_post_id,account:marketing_social_accounts(id,platform,external_account_id,token_ciphertext)')
        .eq('status', 'published').not('external_post_id', 'is', null)
        .order('published_at', { ascending: false }).limit(25);
      if (jobsError) throw jobsError;
      let synced = 0;
      let failed = 0;
      const capturedOn = new Date().toISOString().slice(0, 10);
      for (const job of publishedJobs || []) {
        const account = Array.isArray(job.account) ? job.account[0] : job.account;
        if (!account) continue;
        try {
          const token = (await decrypt<{ access_token: string }>(account.token_ciphertext, `${account.platform}:${account.external_account_id}`)).access_token;
          const metricsResponse = account.platform === 'facebook'
            ? await graphRequest(`${encodeURIComponent(job.external_post_id)}/insights?metric=post_media_view,post_total_media_view_unique,post_clicks`, token)
            : await graphRequest(`${encodeURIComponent(job.external_post_id)}/insights?metric=reach,likes,comments,saved,shares`, token);
          const values: Record<string, number> = {};
          const snapshots: Array<Record<string, unknown>> = [];
          let interactionsAvailable = account.platform !== 'facebook';
          for (const metric of metricsResponse.data || metricsResponse.insights?.data || []) {
            const metricValues = Array.isArray(metric.values) ? metric.values : [{ value: metric.value }];
            for (const point of metricValues) {
              const value = Number(point?.value);
              if (!Number.isFinite(value) || value < 0) continue;
              values[String(metric.name)] = value;
              const pointDate = typeof point?.end_time === 'string' && !Number.isNaN(Date.parse(point.end_time))
                ? new Date(point.end_time).toISOString().slice(0, 10)
                : capturedOn;
              snapshots.push({
                account_id: account.id, job_id: job.id, external_object_id: String(job.external_post_id),
                object_kind: 'post', metric_name: String(metric.name), period_start: pointDate,
                period_end: pointDate, metric_value: value,
              });
            }
          }
          if (account.platform === 'facebook') {
            try {
              const post = await graphRequest(
                `${encodeURIComponent(job.external_post_id)}?fields=comments.summary(true),shares,reactions.summary(true)`,
                token,
              );
              const interactionValues: Record<string, number> = {
                post_reactions: Number(post.reactions?.summary?.total_count) || 0,
                post_comments: Number(post.comments?.summary?.total_count) || 0,
                post_shares: Number(post.shares?.count) || 0,
              };
              Object.assign(values, interactionValues);
              interactionsAvailable = true;
              for (const [metricName, metricValue] of Object.entries(interactionValues)) {
                snapshots.push({
                  account_id: account.id, job_id: job.id, external_object_id: String(job.external_post_id),
                  object_kind: 'post', metric_name: metricName, period_start: capturedOn,
                  period_end: capturedOn, metric_value: metricValue,
                });
              }
            } catch (error) {
              console.warn('Facebook reactions/comments/shares could not be retrieved:', safeError(error));
            }
          }
          const reach = values.post_total_media_view_unique ?? values.reach ?? null;
          const impressions = values.post_media_view ?? values.impressions ?? null;
          const engagement = account.platform === 'facebook'
            ? interactionsAvailable ? ['post_reactions', 'post_comments', 'post_shares'].reduce((total, key) => total + (values[key] || 0), 0) : null
            : ['likes', 'comments', 'saved', 'shares'].reduce((total, key) => total + (values[key] || 0), 0);
          const clicks = values.post_clicks ?? values.clicks ?? null;
          if (!Object.keys(values).length) throw new Error('Meta did not return any supported post metrics.');
          if (snapshots.length) {
            const { error: historyError } = await db.from('marketing_social_insight_history').upsert(snapshots, {
              onConflict: 'account_id,external_object_id,object_kind,metric_name,period_start,period_end',
            });
            if (historyError) throw historyError;
          }
          const { error: metricError } = await db.from('marketing_social_post_metrics').upsert({
            job_id: job.id, platform: account.platform, reach, impressions, engagement, clicks,
            raw_metrics: values, synced_at: new Date().toISOString(), error_message: null,
          });
          if (metricError) throw metricError;
          synced++;
        } catch (error) {
          const message = safeError(error);
          const { error: metricError } = await db.from('marketing_social_post_metrics').upsert({
            job_id: job.id, platform: account.platform, raw_metrics: {}, synced_at: new Date().toISOString(), error_message: message,
          });
          if (metricError) throw metricError;
          if (requiresMetaReconnect(error)) {
            const { error: accountError } = await db.from('marketing_social_accounts')
              .update({
                status: 'reconnect_required',
                last_error: 'Meta authorization expired, was revoked, or no longer grants required permissions.',
                updated_at: new Date().toISOString(),
              })
              .eq('id', account.id);
            if (accountError) throw accountError;
          }
          failed++;
        }
      }
      const { data: facebookAccounts, error: facebookAccountsError } = await db.from('marketing_social_accounts')
        .select('id,external_account_id,token_ciphertext,permissions,page_tasks,status')
        .eq('platform', 'facebook').eq('status', 'connected').limit(30);
      if (facebookAccountsError) throw facebookAccountsError;
      let pageSnapshots = 0;
      let pageFailed = 0;
      const pageErrors: string[] = [];
      for (const account of facebookAccounts || []) {
        try {
          if (!account.permissions?.includes('read_insights') || !account.permissions?.includes('pages_read_engagement')) {
            throw new Error('Page insights require granted read_insights and pages_read_engagement permissions.');
          }
          if (!hasPageTask(account.page_tasks, 'ANALYZE')) {
            throw new Error('The Facebook Page connection does not have the ANALYZE task required for Insights.');
          }
          const token = (await decrypt<{ access_token: string }>(account.token_ciphertext, `facebook:${account.external_account_id}`)).access_token;
          const pageResponse = await graphRequest(
            `${encodeURIComponent(account.external_account_id)}/insights?metric=page_media_view,page_total_media_view_unique,page_post_engagements&period=day&date_preset=last_28d`,
            token,
          );
          const rows: Array<Record<string, unknown>> = [];
          for (const metric of pageResponse.data || []) {
            for (const point of Array.isArray(metric.values) ? metric.values : []) {
              const value = Number(point?.value);
              if (!Number.isFinite(value) || value < 0) continue;
              const pointDate = typeof point?.end_time === 'string' && !Number.isNaN(Date.parse(point.end_time))
                ? new Date(point.end_time).toISOString().slice(0, 10)
                : capturedOn;
              rows.push({
                account_id: account.id, external_object_id: account.external_account_id, object_kind: 'page',
                metric_name: String(metric.name), period_start: pointDate, period_end: pointDate, metric_value: value,
              });
            }
          }
          if (rows.length) {
            const { error: historyError } = await db.from('marketing_social_insight_history').upsert(rows, {
              onConflict: 'account_id,external_object_id,object_kind,metric_name,period_start,period_end',
            });
            if (historyError) throw historyError;
            pageSnapshots += rows.length;
          }
        } catch (error) {
          pageFailed++;
          pageErrors.push(`${account.external_account_id}: ${safeError(error)}`);
          if (requiresMetaReconnect(error)) {
            const { error: accountError } = await db.from('marketing_social_accounts')
              .update({
                status: 'reconnect_required',
                last_error: 'Meta authorization expired, was revoked, or no longer grants required permissions.',
                updated_at: new Date().toISOString(),
              })
              .eq('id', account.id);
            if (accountError) throw accountError;
          }
        }
      }
      return json({ attempted: (publishedJobs || []).length, synced, failed, page_snapshots: pageSnapshots, page_failed: pageFailed, page_errors: pageErrors });
    }
    if (action === 'generate_captions') {
      const brief = text(body.brief, 1200);
      const projectTitle = text(body.project_title, 160);
      if (!brief || !projectTitle) return json({ error: 'A project and campaign brief are required.' }, 400);
      if (!marketingModelStatus().configured) return json({ error: 'Configure the selected server-side text model before generating platform captions.' }, 503);
      const result = await requestMarketingJson(Deno.env.get('OPENAI_API_KEY'),
        'Generate honest Facebook and Instagram organic post captions for the supplied business campaign. Do not invent claims, offers, testimonials, or results. Return JSON with facebook and instagram strings, each with a concise hook, useful description, clear call to action, and relevant hashtags. Keep each under 2000 characters.',
        JSON.stringify({ project_title: projectTitle, brief }), 900);
      let captions: Record<string, unknown>;
      try { captions = JSON.parse(result); }
      catch { return json({ error: 'The AI returned malformed platform captions. Retry the request.' }, 502); }
      return json({ captions: { facebook: text(captions.facebook), instagram: text(captions.instagram) } });
    }
    if (action === 'create_jobs') {
      const projectId = text(body.project_id, 64);
      const accountIds = Array.isArray(body.account_ids) ? [...new Set(body.account_ids.filter((value): value is string => typeof value === 'string'))].slice(0, 10) : [];
      const captions = body.captions && typeof body.captions === 'object' ? body.captions as Record<string, unknown> : {};
      const scheduledAt = typeof body.scheduled_at === 'string' ? Date.parse(body.scheduled_at) : Number.NaN;
      const clientRequestId = text(body.idempotency_key, 64);
      const requestedCampaignId = text(body.campaign_id, 64);
      const rawAssetPaths = Array.isArray(body.asset_paths) ? body.asset_paths : [];
      if (rawAssetPaths.length > 10 || rawAssetPaths.some((value) => typeof value !== 'string')) {
        return json({ error: 'Select between 1 and 10 valid generated image paths.' }, 400);
      }
      const requestedAssetPaths = [...new Set(rawAssetPaths as string[])];
      const linkUrl = text(body.link_url, 2048);
      if (!/^[0-9a-f-]{36}$/i.test(projectId) || !accountIds.length || !/^[0-9a-f-]{36}$/i.test(clientRequestId)) return json({ error: 'Choose a saved Studio project and connected accounts. Retry requests need a valid idempotency key.' }, 400);
      if (requestedCampaignId && !/^[0-9a-f-]{36}$/i.test(requestedCampaignId)) return json({ error: 'The selected campaign identifier is invalid.' }, 400);
      if (linkUrl) {
        try {
          const parsed = new URL(linkUrl);
          if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password) throw new Error();
        } catch {
          return json({ error: 'Enter a valid public web URL for the Facebook link post.' }, 400);
        }
      }
      if (!Number.isFinite(scheduledAt) || scheduledAt < Date.now() - 60_000 || scheduledAt > Date.now() + 365 * 24 * 60 * 60_000) return json({ error: 'Choose a valid publication time within the next year.' }, 400);
      const { data: project, error: projectError } = await db.from('marketing_studio_projects')
        .select('id,title,project_type,status,config,user_id').eq('id', projectId).eq('status', 'completed').maybeSingle();
      if (projectError) throw projectError;
      if (!project) return json({ error: 'The selected completed Studio project was not found.' }, 404);
      const config = project.config && typeof project.config === 'object' ? project.config as Record<string, unknown> : {};
      const videoPath = typeof config.videoPath === 'string' ? config.videoPath : '';
      const imagePath = typeof config.generatedImagePath === 'string' ? config.generatedImagePath : '';
      const mediaType = videoPath ? 'video' : requestedAssetPaths.length || imagePath ? 'image' : 'text';
      const assetPaths = mediaType === 'video'
        ? [videoPath]
        : mediaType === 'image'
          ? requestedAssetPaths.length ? requestedAssetPaths : imagePath ? [imagePath] : []
          : [];
      if (mediaType === 'image' && !assetPaths.length) return json({ error: 'Select at least one generated image for this Studio project.' }, 400);
      if (mediaType === 'video' && requestedAssetPaths.length) return json({ error: 'A video post cannot include image assets.' }, 400);
      if (assetPaths.some((path) => !isOwnedStudioPath(path, String(project.user_id), String(project.id)))) {
        return json({ error: 'The selected media is not a private asset belonging to this Studio project.' }, 403);
      }
      let verifiedAssets: Array<{
        asset_kind: string;
        metadata: Record<string, unknown> | null;
        storage_path: string;
      }> = [];
      if (assetPaths.length) {
        const { data: assets, error: assetError } = await db.from('marketing_studio_assets')
          .select('id,asset_kind,storage_path,metadata').eq('project_id', projectId).in('storage_path', assetPaths);
        if (assetError) throw assetError;
        verifiedAssets = assets || [];
        if (verifiedAssets.length !== assetPaths.length) return json({ error: 'One or more selected assets are not registered to this Studio project.' }, 409);
        const expectedKind = mediaType === 'video' ? 'video' : 'generated_image';
        for (const asset of verifiedAssets) {
          if (asset.asset_kind !== expectedKind) return json({ error: 'The project media is not a verified generated Studio asset.' }, 409);
          if (mediaType === 'video' && asset.metadata?.provider !== 'ffmpeg') return json({ error: 'Only videos rendered by the VindiStream Studio renderer can be published.' }, 409);
          const maxBytes = mediaType === 'video' ? 25 * 1024 * 1024 : 8 * 1024 * 1024;
          if (Number(asset.metadata?.size) > maxBytes) return json({ error: `Media exceeds the ${mediaType === 'video' ? '25 MB' : '8 MB'} publishing limit.` }, 413);
          if (mediaType === 'video' && !String(asset.storage_path).toLowerCase().endsWith('.mp4')) return json({ error: 'Only MP4 video assets can be queued.' }, 400);
          try {
            await validateSocialAsset(db, String(asset.storage_path), mediaType);
          } catch (error) {
            return json({ error: safeError(error) }, 400);
          }
        }
      }
      const assetPath = assetPaths[0] || null;
      const { data: accounts, error: accountsError } = await db.from('marketing_social_accounts')
        .select('id,platform,status,token_expires_at').in('id', accountIds);
      if (accountsError) throw accountsError;
      if (accounts?.length !== accountIds.length || accounts.some((account: Record<string, unknown>) => account.status !== 'connected' || (account.token_expires_at && Date.parse(String(account.token_expires_at)) <= Date.now()))) {
        return json({ error: 'One or more selected accounts are disconnected or need reconnection.' }, 409);
      }
      if (mediaType === 'video') {
        try {
          for (const account of accounts) validateVideoCompatibility(config, String(account.platform));
        } catch (error) {
          return json({ error: safeError(error) }, 400);
        }
      }
      if (accounts.some((account: Record<string, unknown>) => account.platform === 'instagram' && mediaType === 'text')) return json({ error: 'Instagram accounts require a poster or video asset.' }, 400);
      if (mediaType === 'image' && assetPaths.length > 10) return json({ error: 'Facebook and Instagram multi-image posts support at most 10 images.' }, 400);
      const { data: settings, error: settingsError } = await db.from('ai_agent_settings').select('mode,status,daily_social_post_limit').eq('singleton', true).single();
      if (settingsError) throw settingsError;
      if (settings.status !== 'active' || Deno.env.get('SOCIAL_PUBLISHING_PAUSED') === 'true') return json({ error: 'Social publishing is paused. Resume it before scheduling posts.' }, 423);
      const needsApproval = settings.mode !== 'autonomous';
      const jobs = [];
      for (const account of accounts) {
        const caption = text(captions[account.platform]);
        if (!caption) return json({ error: `A ${account.platform} caption is required.` }, 400);
        if (account.platform === 'facebook' && mediaType !== 'text' && linkUrl && caption.length + linkUrl.length + 2 > 2200) {
          return json({ error: 'Shorten the Facebook caption or link so the combined media caption is at most 2,200 characters.' }, 400);
        }
        jobs.push({
          project_id: projectId, account_id: account.id, media_type: mediaType, asset_path: assetPath,
          asset_paths: assetPaths, link_url: account.platform === 'facebook' ? linkUrl || null : null,
          caption, status: needsApproval ? 'pending' : scheduledAt > Date.now() ? 'scheduled' : 'pending',
          approval_status: needsApproval ? 'pending' : 'not_required',
          scheduled_at: new Date(scheduledAt).toISOString(), created_by: user.id,
          campaign_id: requestedCampaignId || null,
          idempotency_key: `${user.id}:${clientRequestId}:${account.id}`,
        });
      }
      const requestKeys = jobs.map((job: Record<string, unknown>) => job.idempotency_key as string);
      const { data: previousJobs, error: previousError } = await db.from('marketing_social_publish_jobs')
        .select('id,account_id,status,approval_status,scheduled_at,idempotency_key').in('idempotency_key', requestKeys);
      if (previousError) throw previousError;
      const existingKeys = new Set((previousJobs || []).map((job: Record<string, unknown>) => job.idempotency_key));
      const toInsert = jobs.filter((job: Record<string, unknown>) => !existingKeys.has(job.idempotency_key));
      const { data: insertedJobs, error: insertError } = toInsert.length
        ? await db.from('marketing_social_publish_jobs').insert(toInsert).select('id,account_id,status,approval_status,scheduled_at,idempotency_key')
        : { data: [], error: null };
      if (insertError) throw insertError;
      const data = [...(previousJobs || []), ...(insertedJobs || [])];
      const { error: auditError } = await db.from('ai_agent_actions').insert({
        action_type: needsApproval ? 'plan' : 'execute', action_name: 'social_publish_jobs_created',
        status: needsApproval ? 'pending' : 'completed', mode: settings.mode,
        reason: needsApproval ? 'Social publishing jobs await administrator approval.' : 'Administrator queued social posts within the configured daily post limit.',
        result: { project_id: projectId, job_ids: (data || []).map((job: Record<string, unknown>) => job.id), account_count: accountIds.length },
        actor_id: user.id,
      });
      if (auditError) throw auditError;
      return json({ jobs: data || [], approval_required: needsApproval });
    }
    if (action === 'approve_job') {
      const jobId = text(body.job_id, 64);
      const { data, error } = await db.from('marketing_social_publish_jobs').update({
        approval_status: 'approved', status: 'scheduled',
        updated_at: new Date().toISOString(),
      }).eq('id', jobId).eq('status', 'pending').eq('approval_status', 'pending')
        .select('id,status,scheduled_at,account_id').maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: 'This job is not awaiting approval.' }, 409);
      await auditSocialAction(db, user.id, 'social_publish_job_approved', 'Administrator approved a queued social post.', { job_id: data.id, scheduled_at: data.scheduled_at });
      return json({ job: data });
    }
    if (action === 'edit_job') {
      const jobId = text(body.job_id, 64);
      const caption = text(body.caption, 2200);
      const scheduledAt = typeof body.scheduled_at === 'string' ? Date.parse(body.scheduled_at) : Number.NaN;
      if (!caption || !Number.isFinite(scheduledAt) || scheduledAt < Date.now() - 60_000 || scheduledAt > Date.now() + 365 * 24 * 60 * 60_000) {
        return json({ error: 'Provide a caption and a valid publication time within the next year.' }, 400);
      }
      const { data, error } = await db.from('marketing_social_publish_jobs').update({
        caption, scheduled_at: new Date(scheduledAt).toISOString(), updated_at: new Date().toISOString(),
      }).eq('id', jobId).in('status', ['pending', 'scheduled'])
        .select('id,status,scheduled_at,caption,approval_status').maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: 'Only pending or scheduled posts can be edited.' }, 409);
      await auditSocialAction(db, user.id, 'social_publish_job_edited', 'Administrator edited a queued social post.', { job_id: data.id, scheduled_at: data.scheduled_at });
      return json({ job: data });
    }
    if (action === 'cancel_job') {
      const jobId = text(body.job_id, 64);
      const { data, error } = await db.from('marketing_social_publish_jobs').update({ status: 'cancelled', updated_at: new Date().toISOString() })
        .eq('id', jobId).in('status', ['pending', 'scheduled']).select('id,status').maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: 'Only pending or scheduled posts can be cancelled.' }, 409);
      await auditSocialAction(db, user.id, 'social_publish_job_cancelled', 'Administrator cancelled a queued social post.', { job_id: data.id });
      return json({ job: data });
    }
    if (action === 'retry_job') {
      const jobId = text(body.job_id, 64);
      const { data: failedJob, error: failedJobError } = await db.from('marketing_social_publish_jobs')
        .select('id,provider_state,status,approval_status,attempts').eq('id', jobId).maybeSingle();
      if (failedJobError) throw failedJobError;
      if (failedJob?.provider_state?.publication_outcome === 'unknown') {
        return json({ error: 'The platform response was ambiguous. Verify the account for an existing post before retrying to avoid publishing a duplicate.' }, 409);
      }
      const { data, error } = await db.from('marketing_social_publish_jobs').update({
        status: 'pending', scheduled_at: new Date().toISOString(), error_message: null, provider_state: {},
        updated_at: new Date().toISOString(),
      }).eq('id', jobId).eq('status', 'failed').lt('attempts', 3).eq('approval_status', 'approved')
        .select('id,status').maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: 'This failed post cannot be retried. Check its status, approval, and attempt limit.' }, 409);
      await auditSocialAction(db, user.id, 'social_publish_job_retried', 'Administrator requested a retry for a confirmed failed social post.', { job_id: data.id });
      return json({ job: data });
    }
    return json({ error: 'Unsupported social publishing action.' }, 400);
  } catch (error) {
    const status = Number((error as { httpStatus?: number })?.httpStatus);
    if (facebookChannelActions.has(action) && isFacebookChannelSchemaError(error)) {
      console.error('Facebook channel database schema is missing:', safeError(error));
      return json({
        error: 'Facebook Page channels are not installed on this Supabase project yet. Apply migration 20261209090000_facebook_notification_channels.sql, then redeploy marketing-social.',
      }, 503);
    }
    console.error('Social publishing request failed:', safeError(error));
    return json({ error: safeError(error) }, status >= 400 && status < 500 ? status : 500);
  }
});

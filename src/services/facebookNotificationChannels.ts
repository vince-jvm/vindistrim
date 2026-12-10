import { ensureFreshSession, invokeSupabaseFunction } from '@/lib/supabase';

export type FacebookChannelTarget = {
  target_type: 'profile' | 'store';
  target_id: string;
};

export type FacebookPageCandidate = {
  external_account_id: string;
  display_name: string;
  permissions: string[];
  expires_at: string | null;
  picture_url: string | null;
};

export type FacebookNotificationChannel = {
  id: string;
  page_id: string;
  page_name: string;
  page_picture_url: string | null;
  auto_announce_live: boolean;
  status: 'connected' | 'reconnect_required' | 'disconnected';
  token_expires_at: string | null;
  permissions: string[];
  last_published_at: string | null;
  last_error: string | null;
};

export type MetaOAuthDiagnostics = {
  implementation: 'facebook_login_for_business';
  authorization_hostname: 'www.facebook.com';
  redirect_hostname: string;
  redirect_uri: string;
  graph_version: string;
  app_id_configured: boolean;
  app_secret_configured: boolean;
  configuration_id_configured: boolean;
  scope_requested: false;
  config_id_present: true;
};

async function call<T>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const session = await ensureFreshSession();
  if (!session) throw new Error('Sign in to connect a Facebook Page.');
  return invokeSupabaseFunction<T>('marketing-social', { action, ...payload }, session.access_token);
}

export const facebookNotificationChannels = {
  startOAuth: () => call<{ authorization_url: string; diagnostics: MetaOAuthDiagnostics }>('facebook_channel_oauth_start'),
  completeOAuth: (code: string, state: string) =>
    call<{ oauth_session_id: string; accounts: FacebookPageCandidate[] }>('facebook_channel_oauth_complete', { code, state }),
  connectPage: (oauth_session_id: string, external_account_id: string, target: FacebookChannelTarget) =>
    call<{ channel: FacebookNotificationChannel }>('facebook_channel_connect', {
      oauth_session_id, external_account_id, ...target,
    }),
  finishOAuth: (oauth_session_id: string) =>
    call<{ completed: boolean }>('facebook_channel_oauth_finish', { oauth_session_id }),
  list: (target: FacebookChannelTarget) =>
    call<{ channels: FacebookNotificationChannel[] }>('facebook_channel_list', target),
  disconnect: (channel_id: string) =>
    call<{ disconnected: boolean; page_name: string }>('facebook_channel_disconnect', { channel_id }),
  setLiveAnnouncement: (channel_id: string, enabled: boolean) =>
    call<{ channel: FacebookNotificationChannel }>('facebook_channel_set_live_announcements', { channel_id, enabled }),
  publish: (channel_id: string, message: string, idempotency_key: string) =>
    call<{ published: boolean; post_id: string; published_url: string | null }>(
      'facebook_channel_publish',
      { channel_id, message, idempotency_key },
    ),
};

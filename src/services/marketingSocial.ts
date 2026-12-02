import { ensureFreshSession, invokeSupabaseFunction } from '@/lib/supabase';

export type SocialPlatform = 'facebook' | 'instagram';
export type SocialAccount = {
  id: string;
  platform: SocialPlatform;
  external_account_id: string;
  display_name: string;
  token_expires_at: string | null;
  permissions: string[];
  status: 'connected' | 'reconnect_required' | 'disconnected';
  last_synced_at: string | null;
  last_error: string | null;
};
export type SocialProject = {
  id: string;
  title: string;
  project_type: string;
  updated_at: string;
  media_type: 'text' | 'image' | 'video';
  preview_url: string | null;
  caption: string;
};
export type SocialJob = {
  id: string;
  project_id: string;
  account_id: string;
  campaign_id: string | null;
  media_type: 'text' | 'image' | 'video';
  caption: string;
  status: 'pending' | 'scheduled' | 'processing' | 'published' | 'failed' | 'cancelled';
  approval_status: 'pending' | 'approved' | 'not_required';
  scheduled_at: string;
  external_post_id: string | null;
  published_url: string | null;
  error_message: string | null;
  attempts: number;
  published_at: string | null;
  provider_state: Record<string, unknown>;
  marketing_social_accounts: { platform: SocialPlatform; display_name: string } | null;
  marketing_studio_projects: { title: string } | null;
};
export type SocialPostMetric = {
  job_id: string;
  platform: SocialPlatform;
  reach: number | null;
  impressions: number | null;
  engagement: number | null;
  clicks: number | null;
  synced_at: string | null;
  error_message: string | null;
};

type SocialResponse<T extends Record<string, unknown>> = T;

async function call<T extends Record<string, unknown>>(action: string, payload: Record<string, unknown> = {}): Promise<SocialResponse<T>> {
  const session = await ensureFreshSession();
  if (!session) throw new Error('Sign in with an administrator account to manage social publishing.');
  return invokeSupabaseFunction<SocialResponse<T>>('marketing-social', { action, ...payload }, session.access_token);
}

export const marketingSocial = {
  startOAuth: () => call<{ authorization_url: string }>('oauth_start'),
  completeOAuth: (code: string, state: string) => call<{ oauth_session_id: string; accounts: Array<{ platform: SocialPlatform; external_account_id: string; display_name: string; permissions: string[]; expires_at: string | null }> }>('oauth_complete', { code, state }),
  connectAccount: (oauth_session_id: string, account: { platform: SocialPlatform; external_account_id: string }) =>
    call<{ account?: SocialAccount; already_connected?: boolean }>('connect_account', { oauth_session_id, ...account }),
  finishOAuth: (oauth_session_id: string) => call<{ completed: boolean }>('oauth_finish', { oauth_session_id }),
  listAccounts: () => call<{ accounts: SocialAccount[] }>('list_accounts'),
  disconnectAccount: (account_id: string) => call<{ disconnected: boolean }>('disconnect_account', { account_id }),
  setDailyLimit: (limit: number) => call<{ limit: number }>('set_daily_limit', { limit }),
  getSettings: () => call<{ settings: { daily_social_post_limit: number; mode: string; status: string } }>('get_settings'),
  listProjects: () => call<{ projects: SocialProject[] }>('list_projects'),
  listJobs: () => call<{ jobs: SocialJob[] }>('list_jobs'),
  listMetrics: () => call<{ metrics: SocialPostMetric[] }>('list_metrics'),
  syncMetrics: () => call<{ attempted: number; synced: number; failed: number }>('sync_metrics'),
  generateCaptions: (project_title: string, brief: string) =>
    call<{ captions: Record<SocialPlatform, string> }>('generate_captions', { project_title, brief }),
  createJobs: (input: {
    project_id: string;
    account_ids: string[];
    captions: Record<SocialPlatform, string>;
    scheduled_at: string;
    idempotency_key: string;
    campaign_id?: string;
  }) => call<{ jobs: Array<{ id: string; status: string; approval_status: string }>; approval_required: boolean }>('create_jobs', input),
  approveJob: (job_id: string) => call<{ job: SocialJob }>('approve_job', { job_id }),
  editJob: (job_id: string, caption: string, scheduled_at: string) =>
    call<{ job: SocialJob }>('edit_job', { job_id, caption, scheduled_at }),
  cancelJob: (job_id: string) => call<{ job: SocialJob }>('cancel_job', { job_id }),
  retryJob: (job_id: string) => call<{ job: SocialJob }>('retry_job', { job_id }),
};

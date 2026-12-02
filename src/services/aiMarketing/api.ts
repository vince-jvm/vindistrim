import { ensureFreshSession, invokeSupabaseFunction } from '@/lib/supabase';
import type { MarketingAgentMode, MarketingDashboardData } from '@/types/aiMarketing';

const invokeAsAdmin = async <T = any>(payload: Record<string, unknown>): Promise<T> => {
  const session = await ensureFreshSession();
  if (!session) throw new Error('Authentication required.');
  return invokeSupabaseFunction<T>('ai-marketing-agent', payload, session.access_token);
};

export const aiMarketingAPI = {
  getDashboard: () => invokeAsAdmin<MarketingDashboardData>({ action: 'dashboard' }),
  run: (action: string, input: Record<string, unknown> = {}) => invokeAsAdmin({ action, ...input }),
  setMode: (mode: MarketingAgentMode) => invokeAsAdmin({ action: 'set_mode', mode }),
  setStatus: (status: 'active' | 'paused') => invokeAsAdmin({ action: 'set_status', status }),
};
export default aiMarketingAPI;

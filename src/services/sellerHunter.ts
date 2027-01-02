import { invokeSupabaseFunction, supabase } from '@/lib/supabase';

export type ProspectStatus =
  | 'DISCOVERED' | 'QUALIFIED' | 'CONTACT_READY' | 'CONTACTED' | 'INTERESTED'
  | 'REGISTERED' | 'STORE_ACTIVATED' | 'PRODUCTS_UPLOADED' | 'FIRST_SALE'
  | 'NOT_INTERESTED' | 'OPTED_OUT';

export interface SellerProspect {
  id: string;
  business_name: string;
  category: string | null;
  country: string;
  location: string | null;
  address: string | null;
  description: string | null;
  website_url: string | null;
  social_urls: string[];
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  status: ProspectStatus;
  opportunity_score: number;
  score_reasons: string[];
  score_overridden: boolean;
  referral_token: string | null;
  campaign_id: string | null;
  assigned_to: string | null;
  next_follow_up_at: string | null;
  created_at: string;
  prospect_sources?: Array<{
    source_url: string | null;
    source_name: string | null;
    verified: boolean;
  }>;
}

export interface SellerDiscoveryBusiness {
  business_name: string;
  category: string | null;
  location: string | null;
  website_url: string | null;
  social_urls: string[];
  email: string | null;
  phone: string | null;
  whatsapp: string | null;
  evidence_urls: string[];
}

export interface SellerDiscoveryResult {
  success: boolean;
  candidate_count?: number;
  saved_count?: number;
  duplicate_count?: number;
  businesses?: SellerDiscoveryBusiness[];
}

export interface SellerOutreachMessage {
  id: string;
  prospect_id: string;
  campaign_id: string | null;
  channel: string;
  subject: string | null;
  body: string;
  status: string;
  created_at: string;
}

export const getSellerProspects = async () => {
  const { data, error } = await supabase
    .from('seller_prospects')
    .select('*, prospect_sources(source_url,source_name,verified)')
    .order('created_at', { ascending: false })
    .limit(500);
  if (error) throw error;
  return (data || []) as SellerProspect[];
};

export const createSellerProspect = async (prospect: Partial<SellerProspect>) => {
  const { data, error } = await supabase
    .from('seller_prospects')
    .insert({
      business_name: prospect.business_name,
      category: prospect.category || null,
      country: prospect.country || 'Zambia',
      location: prospect.location || null,
      address: prospect.address || null,
      phone: prospect.phone || null,
      email: prospect.email || null,
      website_url: prospect.website_url || null,
      description: prospect.description || null,
      status: prospect.status || 'DISCOVERED',
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as SellerProspect;
};

export const updateSellerProspect = async (id: string, patch: Partial<SellerProspect>) => {
  const { data, error } = await supabase
    .from('seller_prospects')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw error;
  return data as SellerProspect;
};

export const discoverSellerBusinesses = async (payload: Record<string, unknown>) => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in is required');
  return invokeSupabaseFunction<SellerDiscoveryResult>('seller-discover', {
    ...payload,
    idempotency_key: crypto.randomUUID(),
  }, session.access_token);
};

export const researchSellerProspect = async (prospectId: string) => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in is required');
  return invokeSupabaseFunction('seller-research', { action: 'research', prospect_id: prospectId }, session.access_token);
};

export const generateSellerMessage = async (prospectId: string, channel = 'whatsapp') => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in is required');
  return invokeSupabaseFunction<{ success: boolean; message: SellerOutreachMessage }>(
    'seller-research',
    { action: 'generate_message', prospect_id: prospectId, channel },
    session.access_token,
  );
};

export const getDiscoveryJobs = async () => {
  const { data, error } = await supabase
    .from('discovery_jobs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw error;
  return data || [];
};

export interface SellerCampaign {
  id: string;
  name: string;
  description: string | null;
  location: string | null;
  category: string | null;
  target_audience: string | null;
  communication_channel: string;
  message_template: string | null;
  status: string;
  follow_up_days: number[];
  assigned_team: string[];
  created_at: string;
}

export const getSellerCampaigns = async () => {
  const { data, error } = await supabase
    .from('seller_campaigns')
    .select('*')
    .order('created_at', { ascending: false });
  if (error) throw error;
  return (data || []) as SellerCampaign[];
};

export const createSellerCampaign = async (campaign: Partial<SellerCampaign>) => {
  const { data, error } = await supabase
    .from('seller_campaigns')
    .insert({
      name: campaign.name,
      description: campaign.description || null,
      location: campaign.location || null,
      category: campaign.category || null,
      target_audience: campaign.target_audience || null,
      communication_channel: campaign.communication_channel || 'whatsapp',
      message_template: campaign.message_template || null,
      status: campaign.status || 'draft',
      follow_up_days: [0, 3, 7, 14],
      assigned_team: campaign.assigned_team || [],
    })
    .select('*')
    .single();
  if (error) throw error;
  return data as SellerCampaign;
};

export const getOutreachMessages = async () => {
  const { data, error } = await supabase
    .from('outreach_messages')
    .select('*, seller_prospects(business_name, location)')
    .order('created_at', { ascending: false })
    .limit(300);
  if (error) throw error;
  return data || [];
};

export const approveOutreachMessage = async (messageId: string, body?: string, scheduledAt?: string) => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in is required');
  return invokeSupabaseFunction('seller-approve-message', { message_id: messageId, body, scheduled_at: scheduledAt }, session.access_token);
};

export const sendOutreachMessage = async (messageId: string) => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in is required');
  return invokeSupabaseFunction('seller-send-outreach', { message_id: messageId }, session.access_token);
};

export const recordOutreachConsent = async (
  prospectId: string,
  channel: string,
  consented: boolean,
  evidence: string,
) => {
  const { data, error } = await supabase
    .from('outreach_consents')
    .insert({
      prospect_id: prospectId,
      channel,
      lawful_basis: consented ? 'documented_consent' : 'opt_out',
      consented,
      evidence,
    })
    .select('*')
    .single();
  if (error) throw error;
  if (!consented) {
    await supabase.from('seller_prospects').update({ status: 'OPTED_OUT' }).eq('id', prospectId);
  }
  return data;
};

export const getAcquisitionTasks = async () => {
  const { data, error } = await supabase
    .from('seller_acquisition_tasks')
    .select('*, seller_prospects(business_name, location)')
    .order('due_at', { ascending: true })
    .limit(300);
  if (error) throw error;
  return data || [];
};

export const createAcquisitionTask = async (task: Record<string, unknown>) => {
  const { data, error } = await supabase
    .from('seller_acquisition_tasks')
    .insert(task)
    .select('*')
    .single();
  if (error) throw error;
  return data;
};

export const completeAcquisitionTask = async (taskId: string) => {
  const { data, error } = await supabase
    .from('seller_acquisition_tasks')
    .update({ status: 'completed', completed_at: new Date().toISOString() })
    .eq('id', taskId)
    .select('*')
    .single();
  if (error) throw error;
  return data;
};

export const getCampaignAnalytics = async (campaignId?: string) => {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in is required');
  return invokeSupabaseFunction('seller-campaign-analytics', campaignId ? { campaign_id: campaignId } : {}, session.access_token) as Promise<{ success: boolean; reports: any[] }>;
};

export const getSellerOverview = async () => {
  const [prospects, jobs, stores, products, orders] = await Promise.all([
    supabase.from('seller_prospects').select('id,status,store_id'),
    supabase.from('discovery_jobs').select('id'),
    supabase.from('stores').select('id'),
    supabase.from('ecom_products').select('id'),
    supabase.from('ecom_orders').select('id,status'),
  ]);
  const rows = prospects.data || [];
  const count = (status: string) => rows.filter((row) => row.status === status).length;
  return {
    businessesDiscovered: jobs.data?.length ? rows.length : 0,
    qualified: count('QUALIFIED') + count('CONTACT_READY'),
    contactReady: count('CONTACT_READY'),
    contacted: count('CONTACTED') + count('INTERESTED') + count('REGISTERED') + count('STORE_ACTIVATED') + count('PRODUCTS_UPLOADED') + count('FIRST_SALE'),
    responses: count('INTERESTED'),
    interested: count('INTERESTED'),
    registered: count('REGISTERED') + count('STORE_ACTIVATED') + count('PRODUCTS_UPLOADED') + count('FIRST_SALE'),
    activatedStores: rows.filter((row) => Boolean(row.store_id)).length,
    productsUploaded: (products.data || []).length,
    firstSales: (orders.data || []).filter((row) => row.status === 'delivered').length,
    conversionRate: rows.length ? Math.round(((count('REGISTERED') + count('STORE_ACTIVATED') + count('PRODUCTS_UPLOADED') + count('FIRST_SALE')) / rows.length) * 100) : 0,
  };
};

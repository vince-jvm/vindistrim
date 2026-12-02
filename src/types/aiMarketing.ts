export type MarketingAgentMode = 'copilot' | 'semi_autonomous' | 'autonomous';
export type MarketingAgentStatus = 'active' | 'paused';
export type MarketingActionType = 'analyze' | 'plan' | 'create' | 'execute' | 'measure' | 'optimize';
export type MarketingActionStatus = 'pending' | 'approved' | 'processing' | 'rejected' | 'completed' | 'failed';
export type MarketingContentType = 'post' | 'email' | 'article' | 'video_script' | 'ad_copy' | 'other';

export interface MarketingGoal {
  id: string; name: string; description: string | null; target_metric: string;
  target_value: number | null; status: 'active' | 'paused' | 'completed' | 'archived'; created_at: string;
}
export interface MarketingCampaign {
  id: string; goal_id: string | null; name: string; objective: string | null;
  status: 'draft' | 'active' | 'paused' | 'completed' | 'archived'; start_at: string | null; end_at: string | null; created_at: string;
}
export interface MarketingContent {
  id: string; campaign_id: string | null; title: string; content_type: MarketingContentType;
  body: string; status: 'draft' | 'review' | 'approved' | 'published' | 'archived'; created_at: string;
  metadata?: { platform?: 'facebook' | 'instagram' | 'tiktok'; format?: 'image' | 'video'; image_url?: string | null; video_url?: string | null; visual_error?: string; video_error?: string; reference_images?: string[]; competitor_id?: string | null; product_id?: string | null; product_name?: string | null; product_price?: string | null } | null;
}
export interface MarketingCalendarItem {
  id: string; campaign_id: string | null; content_id: string | null; scheduled_for: string;
  channel: string; status: 'planned' | 'approved' | 'completed' | 'cancelled'; notes: string | null; created_at: string;
}
export interface AgentAction {
  id: string; action_type: MarketingActionType; action_name: string; status: MarketingActionStatus;
  mode: MarketingAgentMode; reason: string; result: Record<string, unknown> | null;
  campaign_id: string | null; created_at: string; completed_at?: string | null;
}
export interface AgentApproval {
  id: string; action_id: string; status: 'pending' | 'approved' | 'rejected';
  decision_reason: string | null; created_at: string; decided_at?: string | null;
}
export interface MarketingLeadSegment {
  id: string; segment: string; source: string | null; lifecycle_stage: string; consent_status: string;
  metadata: Record<string, unknown>; updated_at: string;
}
export interface MarketingCompetitor {
  id: string;
  name: string;
  website_url: string;
  is_active: boolean;
  last_researched_at: string | null;
  latest_research: { analysis?: Record<string, unknown>; evidence?: Record<string, unknown> };
  created_at: string;
}
export interface MarketingAttributionSummary {
  campaign: string;
  source: string;
  registrations: number;
  paidOrders: number;
  revenueByCurrency: Record<string, number>;
}
export interface MarketingDashboardData {
  goals: MarketingGoal[]; campaigns: MarketingCampaign[]; content: MarketingContent[];
  calendar: MarketingCalendarItem[]; actions: AgentAction[]; approvals: AgentApproval[];
  leads: MarketingLeadSegment[]; leadsCount: number; competitors: MarketingCompetitor[];
  metrics: Array<{ id: string; metric_name: string; metric_value: number; measured_at: string; campaign_id: string | null; metadata?: Record<string, unknown> }>;
  agent: { status: MarketingAgentStatus; mode: MarketingAgentMode };
  siteKnowledge?: {
    summary: Record<string, any>;
    generatedAt: string | null;
    pageCount: number;
    sourceUrl: string | null;
    targets: string[];
    assets: Array<{ url: string; kind: string; label: string; source_url?: string }>;
  };
  business: {
    users: number; channels: number; streams: number; registrations: number; sessions30d: number;
    conversions30d: number; conversionRate30d: number; sales30d: number;
    salesRevenue30dByCurrency: Record<string, number>; attribution30d: MarketingAttributionSummary[];
  };
  integrations: Array<{ id: string; name: string; configured: boolean }>;
  deliveryCaps: { daily_ad_spend_cap_bwp: number; monthly_ad_spend_cap_bwp: number; daily_email_recipient_cap: number };
}

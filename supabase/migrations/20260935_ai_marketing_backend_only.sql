-- Marketing data mutations and reads go through the authenticated Edge Function,
-- which exposes fixed allowlisted tools and returns only bounded dashboard data.
revoke all privileges on public.marketing_goals, public.marketing_campaigns, public.marketing_content,
  public.marketing_calendar, public.marketing_leads, public.marketing_metrics,
  public.ai_agent_actions, public.ai_agent_approvals, public.ai_agent_settings
  from anon, authenticated;

grant all privileges on public.marketing_goals, public.marketing_campaigns, public.marketing_content,
  public.marketing_calendar, public.marketing_leads, public.marketing_metrics,
  public.ai_agent_actions, public.ai_agent_approvals, public.ai_agent_settings to service_role;

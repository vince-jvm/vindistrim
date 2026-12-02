import React, { useCallback, useEffect, useState } from 'react';
import { Activity, ArrowDown, ArrowUp, BarChart3, Bot, CalendarDays, CheckCircle2, Coins, Download, Eye, FileText, Globe, Image as ImageIcon, Loader2, MousePointerClick, Pause, Play, Plus, Presentation, RefreshCw, ShoppingCart, Sparkles, Target, Trash2, Users, X } from 'lucide-react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import jsPDF from 'jspdf';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import aiMarketingAPI from '@/services/aiMarketing/api';
import MarketingSocialPublishing from '@/components/mas/MarketingSocialPublishing';
import type { AgentAction, MarketingAgentMode, MarketingDashboardData } from '@/types/aiMarketing';

const emptyData: MarketingDashboardData = {
  goals: [], campaigns: [], content: [], calendar: [], actions: [], approvals: [], leads: [], leadsCount: 0, competitors: [],
  metrics: [], agent: { status: 'active', mode: 'copilot' }, business: { users: 0, channels: 0, streams: 0, registrations: 0, sessions30d: 0, conversions30d: 0, conversionRate30d: 0, sales30d: 0, salesRevenue30dByCurrency: {}, attribution30d: [] }, integrations: [], deliveryCaps: { daily_ad_spend_cap_bwp: 10, monthly_ad_spend_cap_bwp: 1000, daily_email_recipient_cap: 1000 }, siteKnowledge: { summary: {}, generatedAt: null, pageCount: 0, sourceUrl: null, targets: [], assets: [] },
};
const modeLabels: Record<MarketingAgentMode, string> = { copilot: 'Copilot', semi_autonomous: 'Semi-Autonomous', autonomous: 'Autonomous' };
const inputClass = 'w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none';
const formatDate = (value: string) => new Date(value).toLocaleString();
const formatRevenue = (revenue?: Record<string, number> | null) =>
  Object.entries(revenue ?? {}).map(([currency, amount]) => `${currency} ${(Number(amount) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`).join(' · ') || '—';

const normalizeDashboardData = (dashboard: Partial<MarketingDashboardData> | null | undefined): MarketingDashboardData => {
  const business = dashboard?.business;
  const siteKnowledge = dashboard?.siteKnowledge;
  return {
    ...emptyData,
    ...dashboard,
    goals: dashboard?.goals ?? [],
    campaigns: dashboard?.campaigns ?? [],
    content: dashboard?.content ?? [],
    calendar: dashboard?.calendar ?? [],
    actions: dashboard?.actions ?? [],
    approvals: dashboard?.approvals ?? [],
    leads: dashboard?.leads ?? [],
    competitors: dashboard?.competitors ?? [],
    metrics: dashboard?.metrics ?? [],
    integrations: dashboard?.integrations ?? [],
    agent: { ...emptyData.agent, ...dashboard?.agent },
    deliveryCaps: { ...emptyData.deliveryCaps, ...dashboard?.deliveryCaps },
    business: {
      ...emptyData.business,
      ...business,
      salesRevenue30dByCurrency: business?.salesRevenue30dByCurrency ?? {},
      attribution30d: (business?.attribution30d ?? []).map((row) => ({
        ...row,
        revenueByCurrency: row.revenueByCurrency ?? {},
      })),
    },
    siteKnowledge: {
      ...emptyData.siteKnowledge!,
      ...siteKnowledge,
      summary: siteKnowledge?.summary ?? {},
      targets: siteKnowledge?.targets ?? [],
      assets: siteKnowledge?.assets ?? [],
    },
  };
};

const AIMarketingDashboard: React.FC = () => {
  const [data, setData] = useState<MarketingDashboardData>(emptyData);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [message, setMessage] = useState('');
  const [targetPages, setTargetPages] = useState('');
  const [campaignLinkSources, setCampaignLinkSources] = useState<Record<string, string>>({});
  const [audiences, setAudiences] = useState<Array<{ id: string; name: string; contact_count: number }>>([]);
  const [metaCampaigns, setMetaCampaigns] = useState<Array<{ id: string; name: string; status: string; objective?: string }>>([]);
  const [metaInsights, setMetaInsights] = useState<Array<{ campaign_id?: string; campaign_name?: string; spend?: string; impressions?: string; clicks?: string }>>([]);
  const [performanceAnalysis, setPerformanceAnalysis] = useState<{ overview?: string; recommendations?: Array<{ recommendation: string; evidence: string; proposed_test?: string }>; limitations?: string[] } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const dashboard = await aiMarketingAPI.getDashboard();
      setData(normalizeDashboardData(dashboard));
      setTargetPages((dashboard.siteKnowledge?.targets ?? []).join('\n'));
      setMessage('');
    }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to load marketing data.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const perform = async (fn: () => Promise<unknown>, success: string): Promise<boolean> => {
    setWorking(true); setMessage('');
    try { await fn(); setMessage(success); await load(); return true; }
    catch (error) { setMessage(error instanceof Error ? error.message : 'The request failed.'); return false; }
    finally { setWorking(false); }
  };
  const run = (action: string, input: Record<string, unknown>, success: string) =>
    perform(() => aiMarketingAPI.run(action, input), success);
  const trackedCampaignUrl = (campaignName: string, source: string) => {
    const url = new URL('/', window.location.origin);
    url.searchParams.set('utm_source', source);
    const medium = source === 'email' ? 'email' : source === 'whatsapp' ? 'messaging' : ['website', 'other'].includes(source) ? 'referral' : 'social';
    url.searchParams.set('utm_medium', medium);
    url.searchParams.set('utm_campaign', campaignName);
    return url.toString();
  };
  const copyTrackedCampaignUrl = async (campaignName: string, source: string) => {
    const url = trackedCampaignUrl(campaignName, source);
    try {
      await navigator.clipboard.writeText(url);
      setMessage('Tracked campaign link copied. Use it in this campaign’s email or social post.');
    } catch (error) {
      setMessage(`Copy this tracked link manually: ${url}${error instanceof Error ? ` (${error.message})` : ''}`);
    }
  };
  const indexSite = async () => {
    setWorking(true); setMessage('');
    try {
      const targets = targetPages.split(/\r?\n/).map((target) => target.trim()).filter(Boolean);
      const result = (await aiMarketingAPI.run('index_site', { targets })) as { pages?: Array<{ path: string; title: string }>; knowledge?: Record<string, unknown>; screenshots?: number; assets?: Array<{ url: string; kind: string; label: string; source_url?: string }>; targets?: string[]; skipped?: string[]; source_url?: string; model_warning?: string | null; error?: string } | null;
      if (!result) throw new Error('The agent returned an empty response. Redeploy the ai-marketing-agent function, then retry.');
      if (result.error) throw new Error(result.error);
      const pages = result.pages ?? [];
      setData((current) => ({
        ...current,
        siteKnowledge: { summary: result.knowledge ?? {}, generatedAt: new Date().toISOString(), pageCount: pages.length, sourceUrl: result.source_url ?? current.siteKnowledge?.sourceUrl ?? null, targets: result.targets ?? targets, assets: result.assets ?? [] },
      }));
      setTargetPages((result.targets ?? targets).join('\n'));
      const detail = [result.assets?.length ? `${result.assets.length} brand/site assets saved` : 'no site images captured', result.screenshots ? `${result.screenshots} screenshots captured` : '', result.skipped?.length ? `skipped: ${result.skipped.slice(0, 3).join(', ')}` : ''].filter(Boolean).join(' · ');
      setMessage(`Site indexed — ${pages.length} pages${detail ? ` (${detail})` : ''}.${result.model_warning ? ` AI summary unavailable: ${result.model_warning}` : ''} The Presentation tab is now enabled.`);
      await load();
    } catch (error) {
      const raw = error instanceof Error ? error.message : 'Site indexing failed.';
      setMessage(/allowlist|not allowlisted|Unsupported action/i.test(raw)
        ? `${raw} — the deployed ai-marketing-agent function is outdated. Run: supabase functions deploy ai-marketing-agent`
        : raw);
    }
    finally { setWorking(false); }
  };
  const discover = async (action: 'discover_email_audiences' | 'analyze_meta_campaigns') => {
    setWorking(true); setMessage('');
    try {
      const result = await aiMarketingAPI.run(action) as { audiences?: typeof audiences; campaigns?: typeof metaCampaigns; insights?: typeof metaInsights };
      if (action === 'discover_email_audiences') setAudiences(result.audiences ?? []);
      else { setMetaCampaigns(result.campaigns ?? []); setMetaInsights(result.insights ?? []); }
      setMessage('Authorized provider account data loaded.');
      await load();
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Provider data could not be loaded.'); }
    finally { setWorking(false); }
  };
  const analyzeCampaignPerformance = async () => {
    setWorking(true); setMessage('');
    try {
      const result = await aiMarketingAPI.run('analyze_campaign_performance') as { analysis?: typeof performanceAnalysis; message?: string };
      setPerformanceAnalysis(result.analysis ?? null);
      await load();
      setMessage(result.message || 'Performance recommendations updated from recorded campaign metrics.');
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Campaign analysis failed.'); }
    finally { setWorking(false); }
  };

  const stats = [
    { label: 'Active goals', value: data.goals.filter((goal) => goal.status === 'active').length, icon: Target },
    { label: 'Active campaigns', value: data.campaigns.filter((item) => item.status === 'active').length, icon: Sparkles },
    { label: 'Content drafts', value: data.content.filter((item) => ['draft', 'review'].includes(item.status)).length, icon: FileText },
    { label: 'Lead segments', value: data.leadsCount, icon: Users },
  ];
  const pending = data.approvals.filter((item) => item.status === 'pending');
  const brandIdentity = data.siteKnowledge?.summary.brand_identity as { visual_style?: string; palette?: string[]; observed_page_signals?: Array<{ sampled_colors?: string[] }> } | undefined;
  const modelPalette = Array.isArray(brandIdentity?.palette) ? brandIdentity.palette : [];
  const observedColors = Array.isArray(brandIdentity?.observed_page_signals)
    ? brandIdentity.observed_page_signals.flatMap((signal) => Array.isArray(signal.sampled_colors) ? signal.sampled_colors : [])
    : [];
  const indexedColors = [...new Set([
    ...modelPalette,
    ...observedColors,
  ].filter((color): color is string => typeof color === 'string' && /^#[0-9a-f]{3,8}$/i.test(color)))].slice(0, 8);
  const performanceRows = React.useMemo(() => {
    const rows = new Map<string, { name: string; impressions?: number; clicks?: number; conversions?: number; spend?: number; measuredAt: string }>();
    const fields: Record<string, 'impressions' | 'clicks' | 'conversions' | 'spend'> = {
      ad_impressions: 'impressions', ad_clicks: 'clicks', ad_conversions: 'conversions', ad_spend_bwp: 'spend',
    };
    for (const metric of data.metrics) {
      const field = fields[metric.metric_name];
      if (!field) continue;
      const campaignId = String(metric.metadata?.provider_campaign_id ?? metric.campaign_id ?? 'meta-account');
      let row = rows.get(campaignId);
      if (!row) {
        row = { name: String(metric.metadata?.campaign_name ?? 'Meta Ads account'), measuredAt: metric.measured_at };
        rows.set(campaignId, row);
      }
      if (row[field] === undefined) row[field] = Number(metric.metric_value) || 0;
      if (metric.measured_at > row.measuredAt) row.measuredAt = metric.measured_at;
    }
    return [...rows.values()].sort((a, b) => b.measuredAt.localeCompare(a.measuredAt));
  }, [data.metrics]);
  const performanceTotals = performanceRows.reduce((totals, row) => ({
    impressions: totals.impressions + (row.impressions ?? 0), clicks: totals.clicks + (row.clicks ?? 0),
    conversions: totals.conversions + (row.conversions ?? 0), spend: totals.spend + (row.spend ?? 0),
  }), { impressions: 0, clicks: 0, conversions: 0, spend: 0 });
  const performanceSeries = React.useMemo<PerformancePoint[]>(() => {
    const fields: Record<string, 'impressions' | 'clicks' | 'conversions' | 'spend'> = { ad_impressions: 'impressions', ad_clicks: 'clicks', ad_conversions: 'conversions', ad_spend_bwp: 'spend' };
    const byDate = new Map<string, PerformancePoint>();
    for (const metric of data.metrics) {
      const field = fields[metric.metric_name];
      if (!field) continue;
      const date = metric.measured_at.slice(0, 10);
      const row = byDate.get(date) ?? { date, impressions: 0, clicks: 0, conversions: 0, spend: 0 };
      row[field] += Number(metric.metric_value) || 0;
      byDate.set(date, row);
    }
    return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  }, [data.metrics]);
  const performanceHistory = React.useMemo<PerformanceHistoryRow[]>(() => {
    const fields: Record<string, 'impressions' | 'clicks' | 'conversions' | 'spend'> = { ad_impressions: 'impressions', ad_clicks: 'clicks', ad_conversions: 'conversions', ad_spend_bwp: 'spend' };
    const rows = new Map<string, PerformanceHistoryRow>();
    for (const metric of data.metrics) {
      const field = fields[metric.metric_name];
      if (!field) continue;
      const campaignId = String(metric.metadata?.provider_campaign_id ?? metric.campaign_id ?? 'meta-account');
      const date = metric.measured_at.slice(0, 10);
      const key = `${campaignId}:${date}`;
      const row = rows.get(key) ?? { name: String(metric.metadata?.campaign_name ?? 'Meta Ads account'), date, impressions: 0, clicks: 0, conversions: 0, spend: 0 };
      row[field] += Number(metric.metric_value) || 0;
      rows.set(key, row);
    }
    return [...rows.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 90);
  }, [data.metrics]);

  return <main className="min-h-screen bg-slate-950 px-4 pb-12 pt-24 text-slate-100 sm:px-8">
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-col justify-between gap-4 border-b border-white/10 pb-6 md:flex-row md:items-end">
        <div><p className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-cyan-300"><Bot className="h-4 w-4" /> Admin workspace</p><h1 className="text-3xl font-bold">AI Marketing Agent</h1><p className="mt-2 max-w-2xl text-sm text-slate-400">Plan campaigns to grow registrations and sales, publish reviewable content, and measure results with an auditable agent.</p></div>
        <div className="flex items-center gap-3 rounded-lg border border-white/10 bg-white/5 p-2 text-sm">
          <span className={`h-2.5 w-2.5 rounded-full ${data.agent.status === 'active' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
          {data.agent.status === 'active' ? 'Active' : 'Paused'}
          <Button variant="ghost" size="sm" disabled={working} title={data.agent.status === 'active' ? 'Pause agent' : 'Resume agent'} onClick={() => void perform(() => aiMarketingAPI.setStatus(data.agent.status === 'active' ? 'paused' : 'active'), data.agent.status === 'active' ? 'Agent paused.' : 'Agent resumed.')}>
            {data.agent.status === 'active' ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </Button>
          <Button variant="ghost" size="sm" disabled={loading || working} title="Refresh dashboard" onClick={() => void load()}><RefreshCw className="h-4 w-4" /></Button>
        </div>
      </header>

      {message && <p role="status" className="rounded-md border border-white/10 bg-white/5 px-4 py-3 text-sm text-slate-300">{message}</p>}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{stats.map(({ label, value, icon: Icon }) => <Card key={label} className="border-white/10 bg-white/[0.04] text-slate-100"><CardContent className="flex items-center justify-between p-5"><div><p className="text-xs text-slate-400">{label}</p><p className="mt-1 text-2xl font-semibold">{loading ? '—' : value}</p></div><Icon className="h-5 w-5 text-cyan-300" /></CardContent></Card>)}</section>

      <Card className="border-cyan-400/20 bg-cyan-400/[0.06] text-slate-100"><CardHeader className="pb-3"><CardTitle className="text-base">Agent operating mode</CardTitle></CardHeader><CardContent className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap gap-2">{(Object.keys(modeLabels) as MarketingAgentMode[]).map((option) => <button key={option} disabled={working} onClick={() => void perform(() => aiMarketingAPI.setMode(option), `Agent mode set to ${modeLabels[option]}.`)} className={`rounded-md border px-3 py-2 text-sm transition disabled:opacity-50 ${data.agent.mode === option ? 'border-cyan-300 bg-cyan-300/15 text-cyan-100' : 'border-white/10 text-slate-400 hover:border-white/30'}`}>{modeLabels[option]}</button>)}</div>
        <p className="max-w-xl text-xs text-slate-400">Copilot recommends only. Semi-Autonomous acts on approved routine tasks. Autonomous scheduled runs generate at most one campaign per UTC day, send one email within the recipient cap, and attempt one daily social post on each configured platform. Configure the Supabase cron job in AI_MARKETING_AGENT_SETUP.md; selecting a mode alone does not schedule runs. Instagram needs an image; TikTok needs a verified video URL. TikTok acceptance is asynchronous. Paid Meta ad launches are not enabled.</p>
      </CardContent></Card>

      <Card className="border-white/10 bg-white/[0.04] text-slate-100"><CardHeader><CardTitle className="text-base">Outbound delivery caps</CardTitle></CardHeader><CardContent className="space-y-4"><div className="grid grid-cols-3 gap-3 text-sm"><Metric label="Meta ads / day" value={data.deliveryCaps.daily_ad_spend_cap_bwp} suffix=" BWP" /><Metric label="Meta ads / month" value={data.deliveryCaps.monthly_ad_spend_cap_bwp} suffix=" BWP" /><Metric label="Opted-in email recipients / day" value={data.deliveryCaps.daily_email_recipient_cap} /></div><form className="grid gap-3 sm:grid-cols-3" onSubmit={(event) => { event.preventDefault(); const values = new FormData(event.currentTarget); void run('set_caps', { daily_ad_spend_cap_bwp: values.get('daily_ad_spend_cap_bwp'), monthly_ad_spend_cap_bwp: values.get('monthly_ad_spend_cap_bwp'), daily_email_recipient_cap: values.get('daily_email_recipient_cap') }, 'Delivery caps updated.'); }}><label className="text-xs text-slate-400">Daily ad spend cap (BWP)<input className={inputClass} name="daily_ad_spend_cap_bwp" type="number" min="0" step="0.01" required defaultValue={data.deliveryCaps.daily_ad_spend_cap_bwp} /></label><label className="text-xs text-slate-400">Monthly ad spend cap (BWP)<input className={inputClass} name="monthly_ad_spend_cap_bwp" type="number" min="0" step="0.01" required defaultValue={data.deliveryCaps.monthly_ad_spend_cap_bwp} /></label><label className="text-xs text-slate-400">Opted-in email recipients / day<input className={inputClass} name="daily_email_recipient_cap" type="number" min="0" step="1" required defaultValue={data.deliveryCaps.daily_email_recipient_cap} /></label><div className="sm:col-span-3"><Button size="sm" type="submit" disabled={working}>Save limits</Button><span className="ml-3 text-xs text-slate-400">Email sends reserve capacity atomically. Meta ad limits are set, but ad launches are not enabled in this version.</span></div></form></CardContent></Card>

      <Tabs defaultValue="overview"><TabsList className="flex h-auto flex-wrap justify-start bg-white/5"><TabsTrigger value="overview">Overview</TabsTrigger><TabsTrigger value="campaigns">Goals & campaigns</TabsTrigger><TabsTrigger value="competitors">Competitors</TabsTrigger><TabsTrigger value="content">Ad studio</TabsTrigger><TabsTrigger value="social-publishing">Social publishing</TabsTrigger><TabsTrigger value="presentation">Presentation</TabsTrigger><TabsTrigger value="performance">Performance</TabsTrigger><TabsTrigger value="approvals">Approvals & activity</TabsTrigger></TabsList>
        <TabsContent value="overview" className="space-y-4 pt-4">
          <Card className="border-white/10 bg-white/[0.04] text-slate-100">
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div><CardTitle className="flex items-center gap-2 text-base"><Globe className="h-4 w-4 text-cyan-300" />Site knowledge</CardTitle><p className="mt-1 text-xs text-slate-400">The agent indexes the live site and reasons only from verified features and functions.</p></div>
              <Button size="sm" variant="outline" disabled={working} onClick={() => void indexSite()}>{working ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}{data.siteKnowledge?.pageCount ? 'Re-index site' : 'Index the site'}</Button>
            </CardHeader>
            <CardContent>
              <label className="mb-4 block space-y-1.5 text-xs text-slate-400">Target site or social media pages, one public HTTPS URL per line
                <textarea className={`${inputClass} min-h-24 resize-y`} value={targetPages} onChange={(event) => setTargetPages(event.target.value)} maxLength={6000} placeholder={'https://vindistream.com/features\nhttps://www.facebook.com/your-page'} />
                <span className="block text-[11px] text-slate-500">Up to 12 targets. Public pages only; robots policies and access restrictions are respected. The configured text model (including Linode Ollama when selected) analyzes site features and visual style.</span>
              </label>
              {data.siteKnowledge?.pageCount ? <div className="space-y-2 text-sm">
                <p className="text-slate-300">{String(data.siteKnowledge.summary?.product_summary || 'Site knowledge is ready.')}</p>
                <p className="text-xs text-slate-500">{data.siteKnowledge.pageCount} pages from {data.siteKnowledge.sourceUrl} · {data.siteKnowledge.targets.length} custom targets · {data.siteKnowledge.assets.length} indexed assets · indexed {data.siteKnowledge.generatedAt ? formatDate(data.siteKnowledge.generatedAt) : 'unknown'}</p>
                {(brandIdentity?.visual_style || indexedColors.length > 0) && <div className="flex flex-wrap items-center gap-2 pt-1">
                  {brandIdentity?.visual_style && <span className="text-xs text-slate-400">{brandIdentity.visual_style}</span>}
                  {indexedColors.map((color) => <span key={color} title={color} className="h-5 w-5 rounded border border-white/20" style={{ backgroundColor: color }} />)}
                </div>}
                {Array.isArray(data.siteKnowledge.summary?.features) && <div className="flex flex-wrap gap-1.5 pt-1">{(data.siteKnowledge.summary.features as Array<{ name?: string }>).slice(0, 10).map((feature, index) => <span key={index} className="rounded-full border border-white/10 bg-white/[0.05] px-2.5 py-1 text-xs text-slate-300">{feature.name || 'Feature'}</span>)}</div>}
              </div> : <p className="text-sm text-slate-400">Not indexed yet. Index the site once so generated content and presentations stay accurate to what VindiStream actually offers.</p>}
            </CardContent>
          </Card>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="border-white/10 bg-white/[0.04] text-slate-100"><CardHeader><CardTitle className="text-base">Current marketing goals</CardTitle></CardHeader><CardContent>{data.goals.length ? data.goals.map((goal) => <div key={goal.id} className="border-b border-white/10 py-3 last:border-0"><div className="flex justify-between gap-3"><p className="font-medium">{goal.name}</p><span className="text-xs capitalize text-cyan-200">{goal.status}</span></div><p className="text-xs text-slate-400">Target: {goal.target_metric}{goal.target_value != null ? ` · ${goal.target_value}` : ''}</p>{goal.description && <p className="mt-1 text-sm text-slate-300">{goal.description}</p>}</div>) : <p className="text-sm text-slate-400">Create a goal to give campaigns a measurable target.</p>}</CardContent></Card>
            <Card className="border-white/10 bg-white/[0.04] text-slate-100"><CardHeader><CardTitle className="text-base">Growth outcomes (last 30 days)</CardTitle></CardHeader><CardContent className="grid grid-cols-2 gap-4"><Metric label="Visitor sessions" value={data.business.sessions30d} /><Metric label="New registrations" value={data.business.conversions30d} /><Metric label="Session-to-registration rate" value={data.business.conversionRate30d} suffix="%" /><Metric label="Confirmed paid orders" value={data.business.sales30d} /><div className="col-span-2"><p className="text-xs capitalize text-slate-400">Sales revenue by currency</p><p className="mt-1 text-lg font-semibold">{formatRevenue(data.business.salesRevenue30dByCurrency)}</p></div><Metric label="Lead segments" value={data.leadsCount} />{data.metrics.slice(0, 4).map((metric) => <Metric key={metric.id} label={metric.metric_name.replace(/_/g, ' ')} value={metric.metric_value} />)}</CardContent></Card>
          </div>
          <Card className="border-white/10 bg-white/[0.04] text-slate-100"><CardHeader><CardTitle className="text-base">Campaign attribution (last 30 days)</CardTitle></CardHeader><CardContent>{data.business.attribution30d.length ? <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr><th className="py-2 pr-4 font-medium">Campaign / source</th><th className="py-2 pr-4 font-medium">Registrations</th><th className="py-2 pr-4 font-medium">Paid orders</th><th className="py-2 font-medium">Sales revenue</th></tr></thead><tbody>{data.business.attribution30d.map((row) => <tr key={`${row.campaign}:${row.source}`} className="border-t border-white/5"><td className="py-3 pr-4"><span className="font-medium">{row.campaign}</span><span className="ml-2 text-xs text-slate-400">{row.source}</span></td><td className="py-3 pr-4 tabular-nums">{row.registrations.toLocaleString()}</td><td className="py-3 pr-4 tabular-nums">{row.paidOrders.toLocaleString()}</td><td className="py-3 tabular-nums">{formatRevenue(row.revenueByCurrency)}</td></tr>)}</tbody></table></div> : <p className="text-sm text-slate-400">No campaign-attributed registrations or paid orders yet. Add UTM tags to campaign links to measure which channels drive sign-ups and sales.</p>}</CardContent></Card>
          <div className="grid gap-4 lg:grid-cols-2"><Card className="border-white/10 bg-white/[0.04] text-slate-100"><CardHeader><CardTitle className="text-base">Recent AI actions</CardTitle></CardHeader><CardContent><ActivityList actions={data.actions.slice(0, 6)} campaigns={data.campaigns} /></CardContent></Card>
            <Card className="border-white/10 bg-white/[0.04] text-slate-100"><CardHeader><CardTitle className="flex items-center justify-between text-base">Needs admin approval <span className="rounded-full bg-amber-400/15 px-2 py-1 text-xs text-amber-200">{pending.length}</span></CardTitle></CardHeader><CardContent>{pending.length ? pending.slice(0, 5).map((approval) => <ApprovalRow key={approval.id} approval={approval} action={data.actions.find((item) => item.id === approval.action_id)} onDecide={(decision) => void run(decision, { action_id: approval.action_id }, decision === 'approve' ? 'Action approved. Execute it from the activity list.' : 'Action rejected.')} working={working} />) : <p className="text-sm text-slate-400">No tasks are waiting for approval.</p>}</CardContent></Card>
          </div>
          <Card className="border-white/10 bg-white/[0.04] text-slate-100"><CardHeader><CardTitle className="text-base">Business data available to the agent</CardTitle></CardHeader><CardContent className="grid grid-cols-2 gap-4 sm:grid-cols-4"><Metric label="Users" value={data.business.users} /><Metric label="Channels" value={data.business.channels} /><Metric label="Streams" value={data.business.streams} /><Metric label="Registrations" value={data.business.registrations} /></CardContent></Card>
          <Card className="border-white/10 bg-white/[0.04] text-slate-100"><CardHeader><CardTitle className="flex flex-wrap items-center justify-between gap-3 text-base"><span>Customer & lead segments</span><Button size="sm" disabled={working || data.agent.status !== 'active'} onClick={() => void run('identify_segments', {}, 'Customer segment analysis completed using aggregate role counts only.')}><Users className="mr-2 h-4 w-4" />Analyze segments</Button></CardTitle></CardHeader><CardContent>{data.leads.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{data.leads.map((segment) => <div key={segment.id} className="rounded-lg border border-white/10 bg-white/[0.03] p-3"><p className="font-medium capitalize">{segment.segment.replace(/[_-]/g, ' ')}</p><p className="mt-1 text-xs text-slate-400">{String(segment.metadata.member_count ?? '—')} accounts · consent {segment.consent_status}</p></div>)}</div> : <p className="text-sm text-slate-400">No segments analyzed yet. Analysis stores aggregate counts and does not expose personal details.</p>}</CardContent></Card>
          <Card className="border-white/10 bg-white/[0.04] text-slate-100"><CardHeader><CardTitle className="text-base">Provider connections</CardTitle></CardHeader><CardContent><div className="grid gap-3 sm:grid-cols-2">{data.integrations.map((provider) => <div key={provider.id} className="flex flex-col gap-3 rounded-lg border border-white/10 bg-white/[0.03] p-3"><div className="flex items-center justify-between gap-3"><span className="text-sm">{provider.name}</span><span className={`rounded-full px-2 py-1 text-xs ${provider.configured ? 'bg-emerald-400/10 text-emerald-200' : 'bg-white/10 text-slate-400'}`}>{provider.configured ? 'Credentials detected' : 'Not connected'}</span></div>{provider.id === 'sendgrid' && <Button size="sm" variant="outline" disabled={working || !provider.configured} onClick={() => void discover('discover_email_audiences')}>Check opted-in audience size</Button>}{provider.id === 'meta' && <Button size="sm" variant="outline" disabled={working || !provider.configured} onClick={() => void discover('analyze_meta_campaigns')}>Analyze connected ad account</Button>}</div>)}</div><p className="mt-3 text-xs text-slate-400">Only the server-configured SendGrid opted-in list and Meta ad account are accessible. Credentials remain in Supabase Edge Function secrets; customer records are not scraped from unrelated sites or apps.</p>{audiences.map((audience) => <p key={audience.id} className="mt-3 text-sm">SendGrid audience: {audience.name} · {audience.contact_count.toLocaleString()} contacts</p>)}{metaCampaigns.length > 0 && <div className="mt-3 space-y-2"><p className="text-xs font-semibold text-slate-400">Meta campaigns</p>{metaCampaigns.map((campaign) => <p key={campaign.id} className="text-sm">{campaign.name} · {campaign.status}{campaign.objective ? ` · ${campaign.objective}` : ''}</p>)}</div>}{metaInsights.length > 0 && <div className="mt-3 space-y-2"><p className="text-xs font-semibold text-slate-400">Meta last 30 days</p>{metaInsights.map((insight) => <p key={insight.campaign_id} className="text-sm">{insight.campaign_name}: {insight.spend ?? '0'} account-currency spend · {Number(insight.impressions || 0).toLocaleString()} impressions · {Number(insight.clicks || 0).toLocaleString()} clicks</p>)}</div>}</CardContent></Card>
        </TabsContent>

        <TabsContent value="competitors" className="space-y-4 pt-4">
          <p className="max-w-3xl text-sm text-slate-400">Research is limited to admin-selected public HTTPS webpages. Robots policies are respected; private profiles and personal data are not collected. Engagement metrics appear only when published in page structured data.</p>
          <div className="grid gap-4 lg:grid-cols-[minmax(280px,.7fr)_minmax(0,1.3fr)]">
            <FormCard title="Add competitor website" icon={<Globe className="h-4 w-4" />} submitLabel="Add to watchlist" onSubmit={(form) => run('competitor_add', { name: form.get('name'), website_url: form.get('website_url') }, 'Competitor added to the watchlist.') }>
              <input className={inputClass} name="name" placeholder="Competitor name" required maxLength={120} />
              <input className={inputClass} name="website_url" type="url" placeholder="https://competitor.example" required />
              <p className="text-xs text-slate-500">One page is reviewed per research run. Add the exact public page you’re authorized to analyze.</p>
            </FormCard>
            <Card className="border-white/10 bg-white/[0.04] text-slate-100"><CardHeader><CardTitle className="text-base">Competitor watchlist</CardTitle></CardHeader><CardContent className="space-y-4">
              {data.competitors.length ? data.competitors.map((competitor) => {
                const analysis = competitor.latest_research?.analysis ?? {};
                const evidence = competitor.latest_research?.evidence ?? {};
                const list = (value: unknown) => Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
                return <div key={competitor.id} className="border-b border-white/10 pb-4 last:border-0 last:pb-0">
                  <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="font-medium">{competitor.name}</p><a href={competitor.website_url} target="_blank" rel="noreferrer" className="break-all text-xs text-cyan-300 hover:text-cyan-100">{competitor.website_url}</a>{competitor.last_researched_at && <p className="mt-1 text-xs text-slate-500">Researched {formatDate(competitor.last_researched_at)}</p>}</div><div className="flex gap-2"><Button size="sm" variant="outline" disabled={working || data.agent.status !== 'active'} onClick={() => void run('competitor_research', { competitor_id: competitor.id }, 'Public competitor research completed.')}>{working ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}<span className="ml-2">Research</span></Button><Button size="sm" variant="ghost" disabled={working} title="Remove from watchlist" onClick={() => void run('competitor_deactivate', { competitor_id: competitor.id }, 'Competitor removed from watchlist.')}><Trash2 className="h-4 w-4" /></Button></div></div>
                  {typeof analysis.overview === 'string' && <p className="mt-3 text-sm text-slate-300">{analysis.overview}</p>}
                  {!!list(analysis.messaging_pillars).length && <p className="mt-2 text-xs text-slate-400"><span className="text-slate-300">Messaging:</span> {list(analysis.messaging_pillars).join(' · ')}</p>}
                  {!!list(analysis.public_offers).length && <p className="mt-2 text-xs text-slate-400"><span className="text-slate-300">Public offers:</span> {list(analysis.public_offers).join(' · ')}</p>}
                  {!!list(analysis.recommendations).length && <div className="mt-3 rounded-md border border-emerald-300/15 bg-emerald-300/[0.04] p-3"><p className="text-xs font-semibold text-emerald-200">Differentiation opportunities</p><ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-slate-300">{list(analysis.recommendations).slice(0, 4).map((item, index) => <li key={index}>{item}</li>)}</ul></div>}
                  {competitor.last_researched_at && <p className="mt-2 text-[11px] text-slate-500">Source evidence: {String(evidence.source_url || competitor.website_url)} · public engagement metrics: {list((evidence.available_engagement_metrics as unknown[]) || []).length ? 'available in structured page data' : 'not available'}</p>}
                </div>;
              }) : <p className="text-sm text-slate-400">No competitor websites in the watchlist yet.</p>}
            </CardContent></Card>
          </div>
        </TabsContent>

        <TabsContent value="campaigns" className="space-y-4 pt-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <FormCard title="Add marketing goal" icon={<Target className="h-4 w-4" />} onSubmit={(form) => run('create_goal', { name: form.get('name'), description: form.get('description'), target_metric: form.get('target_metric'), target_value: form.get('target_value') }, 'Goal created.')}>
              <input className={inputClass} name="name" placeholder="Goal name" required maxLength={160} /><input className={inputClass} name="description" placeholder="What should the agent achieve?" maxLength={2000} />
              <div className="grid grid-cols-2 gap-2"><select className={inputClass} name="target_metric"><option value="conversion">Conversion</option><option value="reach">Reach</option><option value="engagement">Engagement</option><option value="revenue">Revenue</option><option value="retention">Retention</option><option value="custom">Custom</option></select><input className={inputClass} name="target_value" type="number" placeholder="Target value" /></div>
            </FormCard>
            <FormCard title="Plan a campaign" icon={<Sparkles className="h-4 w-4" />} onSubmit={(form) => run('create_campaign', { name: form.get('name'), objective: form.get('objective'), goal_id: form.get('goal_id') || null }, 'Campaign plan created as a draft.')}>
              <input className={inputClass} name="name" placeholder="Campaign name" required maxLength={160} /><input className={inputClass} name="objective" placeholder="Objective and audience" maxLength={2000} />
              <select className={inputClass} name="goal_id"><option value="">Link to a goal (optional)</option>{data.goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.name}</option>)}</select>
            </FormCard>
          </div>
          <FormCard title="Generate an AI campaign strategy" icon={<Bot className="h-4 w-4" />} submitLabel="Generate campaign plan" onSubmit={(form) => run('generate_strategy', { brief: form.get('brief'), goal_id: form.get('goal_id') || null }, 'AI campaign strategy saved as a draft.')}>
            <textarea className={inputClass} name="brief" placeholder="Describe the audience, objective, and message for the strategy" rows={3} maxLength={2000} required />
            <select className={inputClass} name="goal_id"><option value="">Link to a goal (optional)</option>{data.goals.map((goal) => <option key={goal.id} value={goal.id}>{goal.name}</option>)}</select>
          </FormCard>
          <div className="grid gap-4 lg:grid-cols-2"><RecordList title="Campaigns" empty="No campaigns yet." items={data.campaigns.map((item) => ({ title: item.name, detail: item.objective || 'No objective provided', status: item.status }))} />
            <RecordList title="Goals" empty="No goals yet." items={data.goals.map((item) => ({ title: item.name, detail: `${item.target_metric}${item.target_value != null ? ` · ${item.target_value}` : ''}`, status: item.status }))} /></div>
          <Card className="border-white/10 bg-white/[0.04] text-slate-100"><CardHeader><CardTitle className="text-base">Tracked campaign links</CardTitle></CardHeader><CardContent className="space-y-3"><p className="text-sm text-slate-400">Choose a channel and copy its tagged link into campaign content to measure registrations and confirmed orders.</p>{data.campaigns.length ? data.campaigns.map((campaign) => { const source = campaignLinkSources[campaign.id] || 'facebook'; return <div key={campaign.id} className="flex flex-col gap-2 rounded-lg border border-white/10 p-3 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{campaign.name}</p><div className="mt-2 flex flex-col gap-2 sm:flex-row"><select className={inputClass} aria-label={`Campaign channel for ${campaign.name}`} value={source} onChange={(event) => setCampaignLinkSources((current) => ({ ...current, [campaign.id]: event.target.value }))}><option value="facebook">Facebook</option><option value="instagram">Instagram</option><option value="tiktok">TikTok</option><option value="email">Email</option><option value="whatsapp">WhatsApp</option><option value="website">Website</option><option value="other">Other</option></select><input className={inputClass} readOnly aria-label={`Tracked URL for ${campaign.name}`} value={trackedCampaignUrl(campaign.name, source)} /></div></div><Button size="sm" variant="outline" onClick={() => void copyTrackedCampaignUrl(campaign.name, source)}>Copy link</Button></div>; }) : <p className="text-sm text-slate-400">Create a campaign first to generate its tracked link.</p>}</CardContent></Card>
        </TabsContent>

        <TabsContent value="presentation" className="space-y-4 pt-4">
          <PresentationBuilder indexed={!!data.siteKnowledge?.pageCount} pageCount={data.siteKnowledge?.pageCount ?? 0} working={working} onGenerate={() => Promise.resolve(true)} />
        </TabsContent>

        <TabsContent value="performance" className="space-y-4 pt-4">
          <Card className="border-white/10 bg-white/[0.04] text-slate-100">
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div><CardTitle className="flex items-center gap-2 text-base"><BarChart3 className="h-4 w-4 text-cyan-300" />Meta Ads performance</CardTitle><p className="mt-1 text-xs text-slate-400">Daily records from the connected Meta ad account · last 30 days</p></div>
              <div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" disabled={working || !data.integrations.find((provider) => provider.id === 'meta')?.configured} onClick={() => void discover('analyze_meta_campaigns')}><RefreshCw className="mr-2 h-4 w-4" />Refresh metrics</Button><Button size="sm" disabled={working || !data.metrics.length} onClick={() => void analyzeCampaignPerformance()}><Sparkles className="mr-2 h-4 w-4" />Recommend improvements</Button></div>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="grid grid-cols-2 gap-4 border-y border-white/10 py-4 md:grid-cols-4">
                <Metric label="Impressions / views" value={performanceTotals.impressions} />
                <Metric label="Clicks" value={performanceTotals.clicks} />
                <Metric label="Tracked conversions" value={performanceTotals.conversions} />
                <Metric label="Spend" value={performanceTotals.spend} />
              </div>
              <PerformanceCharts series={performanceSeries} />
              <PerformanceHistory rows={performanceHistory} />
              {performanceRows.length ? <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm"><thead className="text-xs uppercase text-slate-500"><tr><th className="py-2 pr-4 font-medium">Campaign</th><th className="py-2 pr-4 font-medium"><span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" />Impressions</span></th><th className="py-2 pr-4 font-medium"><span className="inline-flex items-center gap-1"><MousePointerClick className="h-3.5 w-3.5" />Clicks</span></th><th className="py-2 pr-4 font-medium"><span className="inline-flex items-center gap-1"><ShoppingCart className="h-3.5 w-3.5" />Conversions</span></th><th className="py-2 pr-4 font-medium"><span className="inline-flex items-center gap-1"><Coins className="h-3.5 w-3.5" />Spend</span></th><th className="py-2 font-medium">Updated</th></tr></thead><tbody>{performanceRows.map((row) => <tr key={`${row.name}:${row.measuredAt}`} className="border-t border-white/5"><td className="py-3 pr-4 font-medium text-slate-200">{row.name}</td><td className="py-3 pr-4 tabular-nums">{(row.impressions ?? 0).toLocaleString()}</td><td className="py-3 pr-4 tabular-nums">{(row.clicks ?? 0).toLocaleString()}</td><td className="py-3 pr-4 tabular-nums">{(row.conversions ?? 0).toLocaleString()}</td><td className="py-3 pr-4 tabular-nums">{(row.spend ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}</td><td className="py-3 text-xs text-slate-400">{formatDate(row.measuredAt)}</td></tr>)}</tbody></table></div> : <div className="rounded-lg border border-dashed border-white/10 px-4 py-8 text-center"><p className="text-sm font-medium text-slate-300">No Meta Ads metrics recorded yet</p><p className="mt-1 text-xs text-slate-500">Connect the Meta Ads account, then refresh metrics. Views are reported as impressions; conversions reflect Meta-attributed actions.</p></div>}
            </CardContent>
          </Card>
          {performanceAnalysis && <Card className="border-emerald-300/20 bg-emerald-300/[0.04] text-slate-100"><CardHeader><CardTitle className="text-base">Evidence-based recommendations</CardTitle></CardHeader><CardContent className="space-y-3">{performanceAnalysis.overview && <p className="text-sm text-slate-300">{performanceAnalysis.overview}</p>}{performanceAnalysis.recommendations?.map((item, index) => <div key={index} className="border-t border-white/10 pt-3"><p className="text-sm font-medium text-emerald-100">{item.recommendation}</p><p className="mt-1 text-xs text-slate-400">Evidence: {item.evidence}</p>{item.proposed_test && <p className="mt-1 text-xs text-slate-500">Test: {item.proposed_test}</p>}</div>)}{performanceAnalysis.limitations?.length ? <p className="border-t border-white/10 pt-3 text-xs text-slate-500">Limitations: {performanceAnalysis.limitations.join(' · ')}</p> : null}</CardContent></Card>}
        </TabsContent>

        <TabsContent value="content" className="space-y-4 pt-4">
          <div className="grid gap-4 lg:grid-cols-2">
            <FormCard title="Design an ad or creative" icon={<FileText className="h-4 w-4" />} submitLabel="Generate creative" onSubmit={(form) => run('generate_content', { content_type: form.get('content_type'), platform: form.get('platform'), format: form.get('format'), brief: form.get('brief'), campaign_id: form.get('campaign_id') || null, competitor_id: form.get('competitor_id') || null, reference_images: form.getAll('reference_images'), product_id: form.get('product_id') || null }, 'Draft generated. Video creatives can take up to three minutes to render.') }>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1 text-xs text-slate-400">Ad type<select className={inputClass} name="content_type" required defaultValue="ad_copy"><option value="ad_copy">Paid ad creative</option><option value="post">Social post</option><option value="email">Email campaign</option><option value="video_script">Video script</option></select></label>
                <label className="block space-y-1 text-xs text-slate-400">Platform<select className={inputClass} name="platform" required defaultValue="facebook"><option value="facebook">Facebook</option><option value="instagram">Instagram</option><option value="tiktok">TikTok</option></select></label>
              </div>
              <label className="block space-y-1 text-xs text-slate-400">Visual format<select className={inputClass} name="format" required defaultValue="image"><option value="image">Branded image</option><option value="video">Branded image + 8s video</option></select></label>
              <ProductPicker />
              <select className={inputClass} name="campaign_id"><option value="">No campaign (optional)</option>{data.campaigns.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
              <select className={inputClass} name="competitor_id"><option value="">No competitor research (optional)</option>{data.competitors.filter((item) => item.latest_research?.analysis).map((item) => <option key={item.id} value={item.id}>{item.name} · researched</option>)}</select>
              <textarea className={inputClass} name="brief" placeholder="Describe the offer, intended audience, message, and tone for this platform" rows={4} maxLength={2000} required />
              <SiteMediaPicker />
              <p className="text-xs text-slate-500">A branded image is always generated — picking a product composites its photo, price, and a "Shop now" button into the ad and the video's opening frame. TikTok and the video format also render an 8-second branded video clip.</p>
            </FormCard>
            <FormCard title="Schedule a calendar item" icon={<CalendarDays className="h-4 w-4" />} submitLabel="Request approval" onSubmit={(form) => run('calendar_update', { scheduled_for: form.get('scheduled_for'), campaign_id: form.get('campaign_id') || null, content_id: form.get('content_id') || null, notes: form.get('notes') }, 'Calendar item submitted for approval.')}>
              <input className={inputClass} name="scheduled_for" type="datetime-local" required />
              <select className={inputClass} name="campaign_id"><option value="">Choose campaign (optional)</option>{data.campaigns.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select>
              <select className={inputClass} name="content_id"><option value="">Choose content (optional)</option>{data.content.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</select>
              <input className={inputClass} name="notes" placeholder="Internal scheduling note" maxLength={2000} />
            </FormCard>
          </div>
          <div className="grid gap-4 lg:grid-cols-2"><Card className="border-white/10 bg-white/[0.04] text-slate-100"><CardHeader><CardTitle className="text-base">Generated content</CardTitle></CardHeader><CardContent>{data.content.length ? data.content.map((item) => <div key={item.id} className="border-b border-white/10 py-3 last:border-0"><div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-medium">{item.title}</p><p className="mt-1 flex flex-wrap gap-1 text-xs font-medium capitalize"><span className="rounded bg-cyan-400/10 px-2 py-0.5 text-cyan-200">{item.content_type.replace(/_/g, ' ')}</span>{item.metadata?.platform && <span className="rounded bg-white/10 px-2 py-0.5 text-cyan-300">{item.metadata.platform}</span>}{item.metadata?.product_name && <span className="rounded bg-emerald-400/10 px-2 py-0.5 text-emerald-200">{item.metadata.product_name}{item.metadata?.product_price ? ` · ${item.metadata.product_price}` : ''}</span>}{item.metadata?.video_url && <span className="rounded bg-fuchsia-400/10 px-2 py-0.5 text-fuchsia-200">video</span>}</p></div><span className="text-xs capitalize text-cyan-200">{item.status}</span></div><p className="mt-2 whitespace-pre-wrap text-sm text-slate-300">{item.body}</p>{item.metadata?.image_url && <img src={item.metadata.image_url} alt={`${item.metadata.platform || 'Branded'} ad creative`} className="mt-3 max-h-52 rounded-md border border-white/10 object-contain" />}{item.metadata?.visual_error && <p className="mt-1 text-xs text-amber-300">Visual not created: {item.metadata.visual_error}</p>}{item.metadata?.visual_error && <Button size="sm" variant="outline" className="mt-2" disabled={working} onClick={() => void run('regenerate_creative', { content_id: item.id, format: 'image', product_id: item.metadata?.product_id || null }, 'Visual regeneration finished.')}>Retry image generation</Button>}{['post', 'ad_copy', 'video_script'].includes(item.content_type) && <VideoTools item={item} working={working} agentActive={data.agent.status === 'active'} onAction={(action, input, success) => void run(action, input, success)} />}{item.content_type === 'email' && <div className="mt-2 flex flex-wrap gap-2">{item.status === 'draft' && <Button size="sm" variant="outline" disabled={working} onClick={() => void run('approve_content', { content_id: item.id }, 'Email content approved. It can now be sent to the configured opted-in list.')}>Approve email copy</Button>}{item.status === 'approved' && <Button size="sm" disabled={working || data.agent.status !== 'active'} onClick={() => void run('launch_email', { content_id: item.id }, data.agent.mode === 'autonomous' ? 'Email sent within the daily recipient cap.' : 'Email launch queued for admin approval.')}>Send to opted-in list</Button>}</div>}{['post', 'ad_copy'].includes(item.content_type) && <SocialPublisher contentId={item.id} kind={item.content_type} platform={item.metadata?.platform || 'facebook'} imageUrl={item.metadata?.image_url || ''} status={item.status} mode={data.agent.mode} disabled={working || data.agent.status !== 'active'} onApprove={() => void run('approve_content', { content_id: item.id }, 'Content approved for publishing.')} onPublish={(input) => void run('publish_social', input, data.agent.mode === 'autonomous' ? 'Post published to the selected platform.' : 'Publish request queued for admin approval.')} />}</div>) : <p className="text-sm text-slate-400">No content drafts yet.</p>}<p className="mt-3 text-xs text-slate-500">Each creative targets one platform only. TikTok uses its generated branded video; Facebook and Instagram use the branded image. Performance metrics are shown in Performance when provider data is available.</p></CardContent></Card>
            <RecordList title="Content calendar" empty="No items on the calendar." items={data.calendar.map((item) => ({ title: formatDate(item.scheduled_for), detail: item.notes || item.channel, status: item.status }))} /></div>
        </TabsContent>

        <TabsContent value="social-publishing" className="space-y-4 pt-4">
          <MarketingSocialPublishing campaigns={data.campaigns.map(({ id, name }) => ({ id, name }))} mode={data.agent.mode} agentStatus={data.agent.status} />
        </TabsContent>

        <TabsContent value="approvals" className="space-y-4 pt-4">
          <Card className="border-white/10 bg-white/[0.04] text-slate-100"><CardHeader><CardTitle className="text-base">Tasks requiring admin approval</CardTitle></CardHeader><CardContent>{pending.length ? pending.map((item) => <ApprovalRow key={item.id} approval={item} action={data.actions.find((action) => action.id === item.action_id)} onDecide={(decision) => void run(decision, { action_id: item.action_id }, decision === 'approve' ? 'Action approved.' : 'Action rejected.')} working={working} />) : <p className="text-sm text-slate-400">No pending approvals.</p>}</CardContent></Card>
          <Card className="border-white/10 bg-white/[0.04] text-slate-100"><CardHeader><CardTitle className="text-base">AI activity & audit log</CardTitle></CardHeader><CardContent><ActivityList actions={data.actions} campaigns={data.campaigns} onExecute={(item) => void run('execute', { action_id: item.id }, 'Approved internal action executed.')} working={working} /></CardContent></Card>
        </TabsContent>
      </Tabs>
      {working && <div className="flex items-center gap-2 text-xs text-slate-400"><Loader2 className="h-4 w-4 animate-spin" />Saving through the secured marketing service…</div>}
    </div>
  </main>;
};

const Metric: React.FC<{ label: string; value: number; suffix?: string }> = ({ label, value, suffix = '' }) => <div><p className="text-xs capitalize text-slate-400">{label}</p><p className="mt-1 text-xl font-semibold">{value.toLocaleString()}{suffix}</p></div>;

const FormCard: React.FC<{ title: string; icon: React.ReactNode; children: React.ReactNode; onSubmit: (form: FormData) => Promise<unknown>; submitLabel?: string }> = ({ title, icon, children, onSubmit, submitLabel = 'Create' }) => {
  const [saving, setSaving] = useState(false);
  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setSaving(true);
    try { const saved = await onSubmit(new FormData(event.currentTarget)); if (saved !== false) event.currentTarget.reset(); }
    finally { setSaving(false); }
  };
  return <Card className="border-white/10 bg-white/[0.04] text-slate-100"><CardHeader><CardTitle className="flex items-center gap-2 text-base">{icon}{title}</CardTitle></CardHeader><CardContent><form className="space-y-3" onSubmit={(event) => void submit(event)}>{children}<Button type="submit" disabled={saving} size="sm"><Plus className="mr-2 h-4 w-4" />{submitLabel}</Button></form></CardContent></Card>;
};

const RecordList: React.FC<{ title: string; empty: string; items: Array<{ title: string; detail: string; status: string }> }> = ({ title, empty, items }) => <Card className="border-white/10 bg-white/[0.04] text-slate-100"><CardHeader><CardTitle className="text-base">{title}</CardTitle></CardHeader><CardContent>{items.length ? items.map((item, index) => <div key={index} className="border-b border-white/10 py-3 last:border-0"><div className="flex justify-between gap-3"><p className="font-medium">{item.title}</p><span className="text-xs capitalize text-cyan-200">{item.status}</span></div><p className="mt-1 line-clamp-2 text-xs text-slate-400">{item.detail}</p></div>) : <p className="text-sm text-slate-400">{empty}</p>}</CardContent></Card>;

const ApprovalRow: React.FC<{ approval: MarketingDashboardData['approvals'][number]; action?: AgentAction; onDecide: (decision: 'approve' | 'reject') => void; working: boolean }> = ({ approval, action, onDecide, working }) => <div className="flex flex-col gap-3 border-b border-white/10 py-3 last:border-0 sm:flex-row sm:items-center sm:justify-between"><div><p className="font-medium">{action?.action_name || 'Agent action'}</p><p className="text-xs text-slate-400">{action?.reason || 'Review requested'} · {formatDate(approval.created_at)}</p></div><div className="flex gap-2"><Button size="sm" disabled={working} onClick={() => onDecide('approve')}>Approve</Button><Button size="sm" variant="outline" disabled={working} onClick={() => onDecide('reject')}>Reject</Button></div></div>;

const ActivityList: React.FC<{ actions: AgentAction[]; campaigns: MarketingDashboardData['campaigns']; onExecute?: (action: AgentAction) => void; working?: boolean }> = ({ actions, campaigns, onExecute, working }) => actions.length ? <div>{actions.map((item) => <div key={item.id} className="flex flex-col gap-2 border-b border-white/10 py-3 last:border-0 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><Activity className="h-4 w-4 text-cyan-300" /><span className="font-medium">{item.action_name.replace(/_/g, ' ')}</span><span className="rounded bg-white/10 px-2 py-0.5 text-xs capitalize">{item.status}</span></div><p className="mt-1 text-xs text-slate-400">{formatDate(item.created_at)}{item.campaign_id ? ` · ${campaigns.find((c) => c.id === item.campaign_id)?.name || 'Campaign'}` : ''}</p><p className="mt-1 text-sm text-slate-300">{item.reason}</p>{item.result && <p className="mt-1 break-words text-xs text-slate-500">Result: {JSON.stringify(item.result)}</p>}</div>{onExecute && item.status === 'approved' && ['calendar_update', 'sendgrid_email_send', 'social_post'].includes(item.action_name) && <Button size="sm" disabled={working} onClick={() => onExecute(item)}><CheckCircle2 className="mr-1 h-4 w-4" />{item.action_name === 'sendgrid_email_send' ? 'Send approved email' : 'Execute approved'}</Button>}</div>)}</div> : <p className="text-sm text-slate-400">No agent activity yet.</p>;

interface PerformancePoint { date: string; impressions: number; clicks: number; conversions: number; spend: number }
interface PerformanceHistoryRow extends PerformancePoint { name: string }

const chartTooltipStyle = { backgroundColor: '#0f172a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8, fontSize: 12 };

const PerformanceCharts: React.FC<{ series: PerformancePoint[] }> = ({ series }) => <div className="space-y-3">
  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Ads performance over time</p>
  {series.length ? <div className="grid gap-4 lg:grid-cols-2">
    <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
      <p className="mb-2 text-xs text-slate-400">Impressions &amp; clicks by day</p>
      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={series} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
            <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 11 }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} tickLine={false} axisLine={false} width={52} />
            <Tooltip contentStyle={chartTooltipStyle} labelStyle={{ color: '#e2e8f0' }} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Line type="monotone" dataKey="impressions" stroke="#22d3ee" strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="clicks" stroke="#a78bfa" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
    <div className="rounded-lg border border-white/10 bg-white/[0.02] p-3">
      <p className="mb-2 text-xs text-slate-400">Spend (BWP) &amp; conversions by day</p>
      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={series} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
            <XAxis dataKey="date" tick={{ fill: '#94a3b8', fontSize: 11 }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} tickLine={false} axisLine={false} width={52} />
            <Tooltip contentStyle={chartTooltipStyle} labelStyle={{ color: '#e2e8f0' }} />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Line type="monotone" dataKey="spend" stroke="#34d399" strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="conversions" stroke="#fbbf24" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  </div> : <div className="rounded-lg border border-dashed border-white/10 px-4 py-6 text-center"><p className="text-xs text-slate-500">No daily records yet. Refresh Meta metrics to load the last 30 days of daily performance.</p></div>}
</div>;

const PerformanceHistory: React.FC<{ rows: PerformanceHistoryRow[] }> = ({ rows }) => rows.length ? <div className="space-y-3">
  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Performance records by campaign and day</p>
  <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm">
    <thead className="text-xs uppercase text-slate-500"><tr><th className="py-2 pr-4 font-medium">Date</th><th className="py-2 pr-4 font-medium">Campaign</th><th className="py-2 pr-4 font-medium">Impressions</th><th className="py-2 pr-4 font-medium">Clicks</th><th className="py-2 pr-4 font-medium">Conversions</th><th className="py-2 font-medium">Spend (BWP)</th></tr></thead>
    <tbody>{rows.map((row) => <tr key={`${row.name}:${row.date}`} className="border-t border-white/5"><td className="py-2.5 pr-4 text-xs text-slate-400">{row.date}</td><td className="py-2.5 pr-4 font-medium text-slate-200">{row.name}</td><td className="py-2.5 pr-4 tabular-nums">{row.impressions.toLocaleString()}</td><td className="py-2.5 pr-4 tabular-nums">{row.clicks.toLocaleString()}</td><td className="py-2.5 pr-4 tabular-nums">{row.conversions.toLocaleString()}</td><td className="py-2.5 tabular-nums">{row.spend.toLocaleString(undefined, { maximumFractionDigits: 2 })}</td></tr>)}</tbody>
  </table></div>
</div> : null;

interface SiteMediaAsset { url: string; kind: 'generated' | 'product' | 'site'; label: string; id?: string; price?: number | null; currency?: string; source_url?: string }

type SiteMedia = SiteMediaAsset[];

const useSiteMedia = (): SiteMedia => {
  const [assets, setAssets] = useState<SiteMedia>([]);
  useEffect(() => { void aiMarketingAPI.run('list_media').then((result) => setAssets(((result as { media?: SiteMedia }).media) ?? [])).catch(() => setAssets([])); }, []);
  return assets;
};

const formatProductPrice = (price?: number | null, currency?: string) => price != null && Number.isFinite(Number(price)) && Number(price) > 0 ? `${currency || 'BWP'} ${Number(price).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : null;

const ProductPicker: React.FC<{ value?: string; onChange?: (id: string) => void }> = ({ value, onChange }) => {
  const products = useSiteMedia().filter((asset) => asset.kind === 'product' && asset.id);
  if (!products.length) return null;
  return <label className="block space-y-1 text-xs text-slate-400">Feature a product (adds its photo, price & "Shop now" button)
    {onChange
      ? <select className={inputClass} value={value ?? ''} onChange={(event) => onChange(event.target.value)}><option value="">No product</option>{products.map((product) => <option key={product.id} value={product.id}>{product.label}{formatProductPrice(product.price, product.currency) ? ` — ${formatProductPrice(product.price, product.currency)}` : ''}</option>)}</select>
      : <select className={inputClass} name="product_id" defaultValue=""><option value="">No product</option>{products.map((product) => <option key={product.id} value={product.id}>{product.label}{formatProductPrice(product.price, product.currency) ? ` — ${formatProductPrice(product.price, product.currency)}` : ''}</option>)}</select>}
  </label>;
};

interface DeckSlide { heading: string; bullets: string[]; notes?: string; image_url?: string | null }
interface PresentationDeck { title: string; subtitle?: string; about?: string; topic: string; audience: string; slides: DeckSlide[]; services?: Array<{ name: string; description: string }>; generated_at: string; source_pages?: number; screenshots?: Record<string, string>; site_url?: string | null; logo_url?: string | null }

const COMPANY_NAME = 'VINDISTREAM PTY LTD';

const DEFAULT_SERVICES: Array<{ name: string; description: string }> = [
  { name: 'Chat Room', description: 'Real-time community chat rooms where viewers and creators talk during streams and events.' },
  { name: 'Live Streaming', description: 'Broadcast live TV channels and events to audiences with low-latency, high-quality streaming.' },
  { name: 'Marketplace', description: 'An online store where vendors list products and customers shop, with secure checkout and order tracking.' },
  { name: 'Vindi-Edu for Schools', description: 'A school management platform for classes, attendance, assignments, grading, fees, and announcements.' },
  { name: 'AI Assistant for Students', description: 'An academic AI tutor that answers questions, writes assignments with references, and helps students study.' },
  { name: 'AI Marketing for Businesses', description: 'An AI agent that plans campaigns, generates branded ad creatives and videos, and publishes to social platforms.' },
];

const loadImage = (url: string): Promise<HTMLImageElement | null> => new Promise((resolve) => {
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = url;
});

const fitImage = (pdf: jsPDF, img: HTMLImageElement, x: number, y: number, maxW: number, maxH: number) => {
  const ratio = Math.min(maxW / img.width, maxH / img.height);
  const w = img.width * ratio;
  const h = img.height * ratio;
  pdf.addImage(img, 'JPEG', x + (maxW - w) / 2, y + (maxH - h) / 2, w, h);
};

const downloadPresentationPdf = async (deck: PresentationDeck) => {
  const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 56;
  const logo = deck.logo_url ? await loadImage(deck.logo_url) : null;
  const screenshots = deck.screenshots ?? {};
  const homeShot = screenshots.home ? await loadImage(screenshots.home) : null;
  const slideImages: Array<HTMLImageElement | null> = [];
  for (const slide of deck.slides) {
    slideImages.push(slide.image_url ? await loadImage(slide.image_url) : null);
  }
  const featureList: Array<[string, HTMLImageElement]> = [];
  for (const [page, url] of Object.entries(screenshots)) {
    if (page === 'home') continue;
    const img = await loadImage(url);
    if (img) featureList.push([page, img]);
  }
  let featureIndex = 0;

  // Cover page: brand band, logo on a circular badge at right, bold company name, about blurb.
  pdf.setFillColor(10, 14, 26);
  pdf.rect(0, 0, pageW, pageH, 'F');
  pdf.setFillColor(8, 145, 178);
  pdf.rect(0, 0, pageW, 10, 'F');
  if (logo) {
    const cx = pageW - margin - 90;
    const cy = 150;
    const r = 90;
    pdf.setFillColor(103, 232, 249);
    pdf.circle(cx, cy, r, 'F');
    pdf.setFillColor(15, 23, 42);
    pdf.circle(cx, cy, r - 4, 'F');
    const logoH = r * 0.9;
    const logoW = (logo.width / logo.height) * logoH;
    pdf.addImage(logo, 'PNG', cx - logoW / 2, cy - logoH / 2, logoW, logoH);
  }
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(38);
  pdf.text(COMPANY_NAME, margin, logo ? 220 : 150);
  pdf.setFontSize(19);
  pdf.setTextColor(103, 232, 249);
  pdf.text(pdf.splitTextToSize(deck.title, pageW * 0.62), margin, logo ? 262 : 192);
  if (deck.subtitle) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(13);
    pdf.setTextColor(203, 213, 225);
    pdf.text(pdf.splitTextToSize(deck.subtitle, pageW * 0.62), margin, logo ? 290 : 220);
  }
  const aboutText = deck.about || 'VindiStream is a live-streaming, education, and marketplace platform that lets creators broadcast, sell, and teach from one place.';
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(12);
  pdf.setTextColor(226, 232, 240);
  const aboutY = logo ? (deck.subtitle ? 330 : 318) : (deck.subtitle ? 258 : 246);
  pdf.text(pdf.splitTextToSize(aboutText, pageW * 0.52), margin, aboutY);
  pdf.setFontSize(11);
  pdf.setTextColor(103, 232, 249);
  pdf.text('What VindiStream is all about', margin, aboutY - 16);
  if (homeShot) {
    const shotW = pageW * 0.4;
    const shotH = pageH * 0.32;
    const shotX = pageW - margin - shotW;
    const shotY = logo ? 300 : 260;
    pdf.setFillColor(255, 255, 255);
    pdf.roundedRect(shotX - 8, shotY - 8, shotW + 16, shotH + 16, 8, 8, 'F');
    fitImage(pdf, homeShot, shotX, shotY, shotW, shotH);
  }
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(11);
  pdf.setTextColor(148, 163, 184);
  const footerBits = [`Prepared for ${deck.audience}`, new Date(deck.generated_at).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })];
  if (deck.site_url) footerBits.push(deck.site_url.replace(/^https?:\/\//, ''));
  pdf.text(footerBits.join('  ·  '), margin, pageH - 40);

  // Our Services slide — always the page right after the cover.
  const services = deck.services?.length ? deck.services : DEFAULT_SERVICES;
  pdf.addPage();
  pdf.setFillColor(255, 255, 255);
  pdf.rect(0, 0, pageW, pageH, 'F');
  pdf.setFillColor(10, 14, 26);
  pdf.rect(0, 0, pageW, 84, 'F');
  if (logo) {
    const logoH = 34;
    const logoW = (logo.width / logo.height) * logoH;
    pdf.addImage(logo, 'PNG', pageW - margin - logoW, 25, logoW, logoH);
  }
  pdf.setTextColor(103, 232, 249);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(11);
  pdf.text(deck.title, margin, 34);
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(15);
  pdf.text('Our Services', margin, 60);
  pdf.setTextColor(15, 23, 42);
  pdf.setFontSize(24);
  pdf.text('Our Services', margin, 118);
  pdf.setDrawColor(8, 145, 178);
  pdf.setLineWidth(3);
  pdf.line(margin, 132, margin + 110, 132);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(11);
  pdf.setTextColor(71, 85, 105);
  pdf.text('VindiStream brings streaming, learning, and commerce together in one platform.', margin, 156);
  const cardW = (pageW - margin * 2 - 32) / 3;
  const cardH = 108;
  services.slice(0, 6).forEach((service, index) => {
    const col = index % 3;
    const row = Math.floor(index / 3);
    const x = margin + col * (cardW + 16);
    const y = 180 + row * (cardH + 16);
    pdf.setFillColor(241, 245, 249);
    pdf.roundedRect(x, y, cardW, cardH, 8, 8, 'F');
    pdf.setFillColor(8, 145, 178);
    pdf.roundedRect(x, y, 6, cardH, 3, 3, 'F');
    pdf.setTextColor(15, 23, 42);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(13);
    pdf.text(pdf.splitTextToSize(service.name, cardW - 28), x + 18, y + 26);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    pdf.setTextColor(71, 85, 105);
    pdf.text(pdf.splitTextToSize(service.description, cardW - 28), x + 18, y + 46);
  });
  pdf.setFontSize(9);
  pdf.setTextColor(148, 163, 184);
  pdf.text(`2 / ${deck.slides.length + 3}`, pageW - margin - 30, pageH - 24);
  pdf.text('Designed by Vindistream', margin, pageH - 24);

  // Agenda slide.
  pdf.addPage();
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(26);
  pdf.text('Agenda', margin, 96);
  pdf.setDrawColor(8, 145, 178);
  pdf.setLineWidth(3);
  pdf.line(margin, 112, margin + 90, 112);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(14);
  pdf.setTextColor(51, 65, 85);
  deck.slides.forEach((slide, index) => {
    const col = index % 2;
    const row = Math.floor(index / 2);
    pdf.text(`${String(index + 1).padStart(2, '0')}   ${slide.heading}`, margin + col * (pageW / 2 - margin), 168 + row * 30);
  });

  // Content slides, each optionally carrying a feature screenshot.
  deck.slides.forEach((slide, index) => {
    pdf.addPage();
    pdf.setFillColor(10, 14, 26);
    pdf.rect(0, 0, pageW, 84, 'F');
    if (logo) {
      const logoH = 34;
      const logoW = (logo.width / logo.height) * logoH;
      pdf.addImage(logo, 'PNG', pageW - margin - logoW, 25, logoW, logoH);
    }
    pdf.setTextColor(103, 232, 249);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(11);
    pdf.text(deck.title, margin, 34);
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(15);
    pdf.text(pdf.splitTextToSize(slide.heading, pageW - margin * 2 - (logo ? 150 : 0)), margin, 60);
    const shot = slideImages[index] ? ['slide', slideImages[index]!] as [string, HTMLImageElement] : (featureIndex < featureList.length ? featureList[featureIndex++] : null);
    const textW = shot ? pageW * 0.46 : pageW - margin * 2;
    pdf.setTextColor(15, 23, 42);
    pdf.setFontSize(20);
    pdf.text(pdf.splitTextToSize(slide.heading, textW), margin, 132);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(13);
    pdf.setTextColor(51, 65, 85);
    let y = 174;
    for (const bullet of slide.bullets) {
      const lines = pdf.splitTextToSize(`•  ${bullet}`, textW) as string[];
      if (y + lines.length * 18 > pageH - 90) break;
      pdf.text(lines, margin, y);
      y += lines.length * 18 + 10;
    }
    if (shot) {
      const shotW = pageW - margin * 2 - textW - 24;
      const shotH = Math.min(pageH * 0.55, shotW * 0.62);
      const shotX = margin + textW + 24;
      const shotY = 122;
      pdf.setFillColor(241, 245, 249);
      pdf.roundedRect(shotX - 8, shotY - 8, shotW + 16, shotH + 42, 8, 8, 'F');
      fitImage(pdf, shot[1], shotX, shotY, shotW, shotH);
      pdf.setFontSize(10);
      pdf.setTextColor(100, 116, 139);
      pdf.text(shot[0] === 'slide' ? 'Slide visual' : `Live view: ${deck.site_url?.replace(/^https?:\/\//, '') || 'vindistream'}${shot[0]}`, shotX, shotY + shotH + 20);
    }
    if (slide.notes) {
      pdf.setFontSize(9);
      pdf.setTextColor(148, 163, 184);
      pdf.text(pdf.splitTextToSize(`Speaker notes: ${slide.notes}`, pageW - margin * 2), margin, pageH - 44);
    }
    pdf.setFontSize(9);
    pdf.text(`${index + 3} / ${deck.slides.length + 3}`, pageW - margin - 30, pageH - 24);
    pdf.text('Designed by Vindistream', margin, pageH - 24);
  });

  // Closing slide.
  pdf.addPage();
  pdf.setFillColor(10, 14, 26);
  pdf.rect(0, 0, pageW, pageH, 'F');
  if (logo) {
    const logoH = 64;
    const logoW = (logo.width / logo.height) * logoH;
    pdf.addImage(logo, 'PNG', (pageW - logoW) / 2, pageH / 2 - 130, logoW, logoH);
  }
  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(30);
  pdf.text(COMPANY_NAME, pageW / 2, pageH / 2 - 30, { align: 'center' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(13);
  pdf.setTextColor(148, 163, 184);
  pdf.text(deck.site_url ? `Visit us: ${deck.site_url.replace(/^https?:\/\//, '')}` : 'Thank you', pageW / 2, pageH / 2 + 6, { align: 'center' });

  pdf.save(`${deck.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'presentation'}.pdf`);
};

const PresentationBuilder: React.FC<{ indexed: boolean; pageCount: number; working: boolean; onGenerate: (input: Record<string, unknown>) => Promise<boolean> }> = ({ indexed, pageCount, working }) => {
  const [topic, setTopic] = useState('VindiStream platform overview');
  const [audience, setAudience] = useState('Investors and partners');
  const [slideCount, setSlideCount] = useState('9');
  const [deck, setDeck] = useState<PresentationDeck | null>(null);
  const [generating, setGenerating] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState('');
  const [slideImages, setSlideImages] = useState<string[]>([]);
  const updateDeck = (mutate: (slides: DeckSlide[]) => DeckSlide[]) => setDeck((current) => current ? { ...current, slides: mutate(current.slides) } : current);
  const moveSlide = (index: number, direction: -1 | 1) => updateDeck((slides) => {
    const target = index + direction;
    if (target < 0 || target >= slides.length) return slides;
    const next = [...slides];
    [next[index], next[target]] = [next[target], next[index]];
    return next;
  });
  const removeSlide = (index: number) => updateDeck((slides) => slides.filter((_, i) => i !== index));
  const assignImage = (index: number, url: string) => updateDeck((slides) => slides.map((slide, i) => i === index ? { ...slide, image_url: url || null } : slide));
  const attachImages = async (files: FileList | null) => {
    if (!files?.length) return;
    const urls: string[] = [];
    for (const file of Array.from(files).slice(0, 14)) {
      urls.push(await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(file);
      }));
    }
    setSlideImages(urls);
  };
  const generate = async (event: React.FormEvent) => {
    event.preventDefault();
    setGenerating(true);
    setError('');
    try {
      const result = (await aiMarketingAPI.run('generate_presentation', { topic, audience, slides: Number(slideCount), slide_images: slideImages })) as { presentation?: PresentationDeck; error?: string } | null;
      if (!result) throw new Error('The presentation service returned an empty response. Redeploy the ai-marketing-agent function, then retry.');
      if (result.error) throw new Error(result.error);
      if (result.presentation) setDeck(result.presentation);
      else throw new Error('The service returned no presentation. Check that OPENAI_API_KEY is set for the ai-marketing-agent function.');
    } catch (err) {
      setDeck(null);
      setError(err instanceof Error ? err.message : 'Presentation generation failed.');
    } finally { setGenerating(false); }
  };
  return <div className="grid gap-4 lg:grid-cols-2">
    <Card className="border-white/10 bg-white/[0.04] text-slate-100">
      <CardHeader><CardTitle className="flex items-center gap-2 text-base"><Presentation className="h-4 w-4 text-cyan-300" />Write a presentation</CardTitle></CardHeader>
      <CardContent>
        <form className="space-y-3" onSubmit={(event) => void generate(event)}>
          <label className="block space-y-1 text-xs text-slate-400">Topic<input className={inputClass} value={topic} onChange={(event) => setTopic(event.target.value)} maxLength={300} required /></label>
          <label className="block space-y-1 text-xs text-slate-400">Audience<input className={inputClass} value={audience} onChange={(event) => setAudience(event.target.value)} maxLength={300} /></label>
          <label className="block space-y-1 text-xs text-slate-400">Slides<select className={inputClass} value={slideCount} onChange={(event) => setSlideCount(event.target.value)}>{[6, 8, 9, 10, 12, 14].map((count) => <option key={count} value={count}>{count} slides</option>)}</select></label>
          <Button type="submit" size="sm" disabled={generating || working}>{generating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Sparkles className="mr-2 h-4 w-4" />}Write presentation</Button>
          {error && <p className="text-xs text-amber-300">{error}</p>}
          {indexed
            ? <p className="text-xs text-slate-500">Written from {pageCount} indexed site pages — grounded in verified features.</p>
            : <p className="text-xs text-slate-500">Site not indexed — the deck will use general VindiStream marketing language. Index the site later for verified feature claims.</p>}
          <label className="block space-y-1 text-xs text-slate-400">Add images to slides (optional)
            <input type="file" accept="image/png,image/jpeg,image/webp" multiple onChange={(event) => void attachImages(event.target.files)} className="block w-full text-xs text-slate-400 file:mr-3 file:rounded-md file:border-0 file:bg-cyan-500/15 file:px-3 file:py-2 file:text-xs file:text-cyan-200 hover:file:bg-cyan-500/25" />
          </label>
          {slideImages.length > 0 && <p className="text-xs text-cyan-200">{slideImages.length} image{slideImages.length === 1 ? '' : 's'} will be placed on slides in order.</p>}
        </form>
      </CardContent>
    </Card>
    <Card className="border-white/10 bg-white/[0.04] text-slate-100">
      <CardHeader className="flex flex-row items-center justify-between"><CardTitle className="text-base">Deck preview</CardTitle>{deck && <Button size="sm" variant="outline" disabled={downloading} onClick={() => { setDownloading(true); void downloadPresentationPdf(deck).finally(() => setDownloading(false)); }}>{downloading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Download className="mr-2 h-4 w-4" />}Download PDF</Button>}</CardHeader>
      <CardContent className="max-h-[520px] space-y-3 overflow-y-auto">
        {!deck ? <p className="text-sm text-slate-400">Generate a deck to preview the slides here, then download it as a PDF.</p> : <>
          <div><p className="text-lg font-semibold">{deck.title}</p>{deck.subtitle && <p className="text-sm text-slate-400">{deck.subtitle}</p>}<p className="mt-1 text-xs text-slate-500">For {deck.audience} · {deck.slides.length} slides · {Object.keys(deck.screenshots ?? {}).length} site screenshots</p></div>
          {deck.slides.map((slide, index) => <div key={index} className="rounded-lg border border-white/10 bg-white/[0.03] p-3">
            <div className="flex items-start justify-between gap-2">
              <p className="text-sm font-semibold text-cyan-100">{index + 1}. {slide.heading}</p>
              <div className="flex flex-shrink-0 items-center gap-1">
                <button type="button" title="Move up" disabled={index === 0} onClick={() => moveSlide(index, -1)} className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
                <button type="button" title="Move down" disabled={index === deck.slides.length - 1} onClick={() => moveSlide(index, 1)} className="rounded p-1 text-slate-400 hover:bg-white/10 hover:text-white disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
                <button type="button" title="Remove slide" onClick={() => removeSlide(index)} className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"><Trash2 className="h-3.5 w-3.5" /></button>
              </div>
            </div>
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-slate-300">{slide.bullets.map((bullet, bulletIndex) => <li key={bulletIndex}>{bullet}</li>)}</ul>
            {slide.image_url && <img src={slide.image_url} alt={slide.heading} className="mt-2 max-h-28 rounded-md border border-white/10 object-contain" />}
            <div className="mt-2 flex items-center gap-2">
              <ImageIcon className="h-3.5 w-3.5 text-slate-500" />
              <select value={slide.image_url ?? ''} onChange={(event) => assignImage(index, event.target.value)} className="flex-1 rounded-md border border-white/10 bg-slate-900 px-2 py-1 text-xs text-slate-300 focus:border-cyan-400 focus:outline-none">
                <option value="">No image</option>
                {slideImages.map((url, imageIndex) => <option key={imageIndex} value={url}>Uploaded image {imageIndex + 1}</option>)}
              </select>
            </div>
          </div>)}
        </>}
      </CardContent>
    </Card>
  </div>;
};

const SiteMediaPicker: React.FC<{ selected?: string[]; onToggle?: (url: string) => void }> = ({ selected, onToggle }) => {
  const assets = useSiteMedia();
  const [open, setOpen] = useState(false);
  if (!assets.length) return null;
  return <div>
    <button type="button" onClick={() => setOpen((value) => !value)} className="text-xs text-cyan-300 underline decoration-dotted underline-offset-2">{open ? 'Hide site media library' : 'Customize with product & site screenshots (optional, up to 2)'}</button>
    {open && <div className="mt-2 grid grid-cols-4 gap-2">{assets.map((asset) => <label key={asset.url} className="relative block cursor-pointer">
      {onToggle
        ? <input type="checkbox" checked={selected?.includes(asset.url) ?? false} onChange={() => onToggle(asset.url)} className="peer sr-only" />
        : <input type="checkbox" name="reference_images" value={asset.url} className="peer sr-only" />}
      <img src={asset.url} alt={asset.label} title={asset.source_url || asset.label} loading="lazy" className="h-16 w-full rounded-md border border-white/10 object-cover peer-checked:border-cyan-300 peer-checked:ring-2 peer-checked:ring-cyan-300/40" />
      <span className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-1 text-[10px] capitalize text-slate-200">{asset.kind}: {asset.label}</span>
    </label>)}</div>}
  </div>;
};

const VideoTools: React.FC<{ item: MarketingDashboardData['content'][number]; working: boolean; agentActive: boolean; onAction: (action: string, input: Record<string, unknown>, success: string) => void }> = ({ item, working, agentActive, onAction }) => {
  const meta = item.metadata ?? {};
  const videoUrl = typeof meta.video_url === 'string' && meta.video_url ? meta.video_url : null;
  const [refs, setRefs] = useState<string[]>([]);
  const [productId, setProductId] = useState(typeof meta.product_id === 'string' ? meta.product_id : '');
  const [testing, setTesting] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const toggleRef = (url: string) => setRefs((current) => current.includes(url) ? current.filter((u) => u !== url) : [...current, url].slice(-2));
  const [downloadingImage, setDownloadingImage] = useState(false);
  const downloadFile = async (url: string, filename: string, setState: (value: boolean) => void) => {
    setState(true);
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error('Download failed');
      const blobUrl = URL.createObjectURL(await res.blob());
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = filename;
      anchor.click();
      URL.revokeObjectURL(blobUrl);
    } finally { setState(false); }
  };
  const downloadMp4 = () => videoUrl ? downloadFile(videoUrl, `vindistream-ad-${item.id}.mp4`, setDownloading) : Promise.resolve();
  const imageUrl = typeof meta.image_url === 'string' && meta.image_url ? meta.image_url : null;
  return <div className="mt-3 space-y-2 rounded-md border border-white/10 p-3">
    <p className="text-xs font-medium text-cyan-300">Video creative</p>
    {videoUrl ? <>
      <video key={videoUrl} src={videoUrl} controls preload="metadata" className="max-h-64 w-full rounded-md border border-white/10" />
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => setTesting(true)}><Play className="mr-1 h-4 w-4" />Test playback</Button>
        <Button size="sm" variant="outline" disabled={downloading} onClick={() => void downloadMp4()}>{downloading ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Download className="mr-1 h-4 w-4" />}Download MP4</Button>
      </div>
      {testing && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="dialog" aria-label="Video playback test" onClick={() => setTesting(false)}>
        <div className="relative w-full max-w-3xl" onClick={(event) => event.stopPropagation()}>
          <video src={videoUrl} controls autoPlay className="w-full rounded-lg border border-white/20" />
          <Button size="sm" variant="outline" className="absolute -top-3 right-0" onClick={() => setTesting(false)}><X className="mr-1 h-4 w-4" />Close</Button>
        </div>
      </div>}
    </> : <p className="text-xs text-slate-400">No video yet. Generate one below — optionally with product or site screenshots from the media library.</p>}
    {imageUrl && <Button size="sm" variant="outline" disabled={downloadingImage} onClick={() => void downloadFile(imageUrl, `vindistream-ad-${item.id}.png`, setDownloadingImage)}>{downloadingImage ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Download className="mr-1 h-4 w-4" />}Download image (PNG)</Button>}
    <SiteMediaPicker selected={refs} onToggle={toggleRef} />
    <ProductPicker value={productId} onChange={setProductId} />
    <Button size="sm" variant="outline" disabled={working || !agentActive} onClick={() => onAction('regenerate_creative', { content_id: item.id, format: 'video', reference_images: refs, product_id: productId || null }, refs.length || productId ? 'Video rendered with the selected assets.' : 'Video render finished.')}>
      {videoUrl ? 'Regenerate video' : 'Generate video'}{refs.length ? ` with ${refs.length} screenshot${refs.length > 1 ? 's' : ''}` : ''}{productId ? ' + product' : ''}
    </Button>
    {meta.video_error && <p className="text-xs text-amber-300">Video not created: {meta.video_error}</p>}
  </div>;
};

const SocialPublisher: React.FC<{ contentId: string; kind: string; platform: 'facebook' | 'instagram' | 'tiktok'; imageUrl: string; status: string; mode: MarketingAgentMode; disabled: boolean; onApprove: () => void; onPublish: (input: Record<string, unknown>) => void }> = ({ contentId, kind, platform, imageUrl, status, mode, disabled, onApprove, onPublish }) => {
  const isAd = kind === 'ad_copy';
  const [audience, setAudience] = useState('');
  const [creativeImageUrl, setCreativeImageUrl] = useState(imageUrl);
  const [preview, setPreview] = useState('');
  const showTargeting = async () => {
    try {
      const result = await aiMarketingAPI.run('suggest_targeting', { content_id: contentId, audience }) as { targeting: { age_min: number; age_max: number; countries: string[]; interests: string[] } };
      const t = result.targeting;
      setPreview(`Ages ${t.age_min}-${t.age_max} \u00b7 ${t.countries.join(', ') || 'all countries'} \u00b7 ${t.interests.join(', ') || 'no interest filter'}`);
    } catch (error) { setPreview(error instanceof Error ? error.message : 'Targeting preview failed.'); }
  };
  if (status === 'draft') return <div className="mt-3 flex items-center justify-between gap-3"><span className="text-xs capitalize text-slate-400">Prepared for {platform}</span><Button size="sm" variant="outline" disabled={disabled} onClick={onApprove}>Approve {isAd ? 'ad' : `${platform} creative`}</Button></div>;
  if (status !== 'approved') return null;
  return <div className="mt-2 space-y-2 rounded-md border border-white/10 p-3">
    <p className="text-xs font-medium capitalize text-cyan-300">{isAd ? 'Publish ad' : 'Publish'} to {platform}</p>
    {platform === 'facebook' && <input className={inputClass} placeholder="Describe the Facebook target audience" maxLength={500} value={audience} onChange={(event) => setAudience(event.target.value)} />}
    {platform !== 'tiktok' && <input className={inputClass} placeholder="Branded image URL" maxLength={1000} value={creativeImageUrl} onChange={(event) => setCreativeImageUrl(event.target.value)} />}
    {platform === 'tiktok' && <p className="text-xs text-slate-400">The attached branded video will be uploaded to TikTok. Its creator account controls organic distribution.</p>}
    {platform !== 'tiktok' && <p className="text-xs text-slate-400">When this creative has a generated video it is published as the media, and a link to the site is added to the caption automatically.</p>}
    {preview && <p className="text-xs text-cyan-200">{preview}</p>}
    <div className="flex flex-wrap gap-2">{platform === 'facebook' && <Button size="sm" variant="outline" disabled={disabled} onClick={() => void showTargeting()}>Preview AI targeting</Button>}<Button size="sm" disabled={disabled || (platform === 'instagram' && !/^https:\/\//i.test(creativeImageUrl))} onClick={() => onPublish({ content_id: contentId, audience, image_url: creativeImageUrl, channels: [platform] })}>{mode === 'autonomous' ? `Publish ${isAd ? 'ad ' : ''}to ${platform}` : 'Request publish approval'}</Button></div>
  </div>;
};

export default AIMarketingDashboard;

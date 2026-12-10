import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CalendarClock, Check, ChevronLeft, ChevronRight, ExternalLink, Image as ImageIcon, Loader2, RefreshCw, Send, Shield, Unplug, Video } from 'lucide-react';
import type { MarketingAgentMode } from '@/types/aiMarketing';
import { marketingSocial, type SocialAccount, type SocialInsightSnapshot, type SocialJob, type SocialPlatform, type SocialPostMetric, type SocialProject } from '@/services/marketingSocial';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';

type Props = {
  campaigns: Array<{ id: string; name: string }>;
  mode: MarketingAgentMode;
  agentStatus: 'active' | 'paused';
};

type DiscoveredAccount = { platform: SocialPlatform; external_account_id: string; display_name: string; permissions: string[]; expires_at: string | null; picture_url: string | null };
type OAuthSelection = { sessionId: string; accounts: DiscoveredAccount[] };

const inputClass = 'w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm text-white focus:border-cyan-400 focus:outline-none';
const labelClass = 'block space-y-1.5 text-xs text-slate-400';
const localDateTime = (date: Date) => {
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
};
const accountKey = (platform: SocialPlatform, id: string) => `${platform}:${id}`;
const humanDate = (value: string | null) => value ? new Date(value).toLocaleString() : 'Never';
const sumReportedMetric = (metrics: SocialPostMetric[], key: 'reach' | 'impressions' | 'engagement' | 'clicks'): number | string => {
  const available = metrics.filter((metric) => metric[key] !== null);
  return available.length ? available.reduce((sum, metric) => sum + (metric[key] || 0), 0) : '—';
};

const MarketingSocialPublishing: React.FC<Props> = ({ campaigns, mode, agentStatus }) => {
  const [accounts, setAccounts] = useState<SocialAccount[]>([]);
  const [projects, setProjects] = useState<SocialProject[]>([]);
  const [jobs, setJobs] = useState<SocialJob[]>([]);
  const [metrics, setMetrics] = useState<SocialPostMetric[]>([]);
  const [insightHistory, setInsightHistory] = useState<SocialInsightSnapshot[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [selectedAssetPaths, setSelectedAssetPaths] = useState<string[]>([]);
  const [selectedAccounts, setSelectedAccounts] = useState<string[]>([]);
  const [captions, setCaptions] = useState<Record<SocialPlatform, string>>({ facebook: '', instagram: '' });
  const [scheduledAt, setScheduledAt] = useState(localDateTime(new Date(Date.now() + 60 * 60_000)));
  const [campaignId, setCampaignId] = useState('');
  const [appendFacebookLink, setAppendFacebookLink] = useState(true);
  const [facebookLinkUrl, setFacebookLinkUrl] = useState('');
  const [dailyLimit, setDailyLimit] = useState(5);
  const [connectDialogOpen, setConnectDialogOpen] = useState(false);
  const [oauthSelection, setOauthSelection] = useState<OAuthSelection | null>(null);
  const [connectedFromSelection, setConnectedFromSelection] = useState<string[]>([]);
  const [selectedDiscovered, setSelectedDiscovered] = useState<string[]>([]);
  const [jobEdits, setJobEdits] = useState<Record<string, { caption: string; scheduledAt: string }>>({});
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [calendarView, setCalendarView] = useState<'calendar' | 'list'>('calendar');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const requestKey = useRef('');
  const oauthResponses = useRef(new Set<string>());

  const selectedProject = projects.find((project) => project.id === selectedProjectId) || null;
  const selectedAccountRows = useMemo(() => accounts.filter((account) => selectedAccounts.includes(account.id)), [accounts, selectedAccounts]);
  const publishedJobs = jobs.filter((job) => job.status === 'published');
  const facebookPublished = publishedJobs.filter((job) => job.marketing_social_accounts?.platform === 'facebook').length;
  const instagramPublished = publishedJobs.filter((job) => job.marketing_social_accounts?.platform === 'instagram').length;
  const campaignNames = useMemo(() => new Map(campaigns.map((campaign) => [campaign.id, campaign.name])), [campaigns]);
  const calendarDays = useMemo(() => {
    const first = new Date(calendarMonth.getFullYear(), calendarMonth.getMonth(), 1);
    const start = new Date(first);
    start.setDate(first.getDate() - first.getDay());
    return Array.from({ length: 42 }, (_, index) => {
      const day = new Date(start);
      day.setDate(start.getDate() + index);
      const dateKey = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
      return { date: day, dateKey, jobs: jobs.filter((job) => {
        const scheduled = new Date(job.scheduled_at);
        return scheduled.getFullYear() === day.getFullYear() && scheduled.getMonth() === day.getMonth() && scheduled.getDate() === day.getDate();
      }) };
    });
  }, [calendarMonth, jobs]);
  const pageInsightDays = useMemo(() => {
    const grouped = new Map<string, {
      date: string;
      page: string;
      mediaViews: number | null;
      uniqueViewers: number | null;
      engagements: number | null;
    }>();
    for (const snapshot of insightHistory) {
      if (snapshot.object_kind !== 'page') continue;
      const key = `${snapshot.account_id}:${snapshot.period_end}`;
      const day = grouped.get(key) || {
        date: snapshot.period_end,
        page: snapshot.marketing_social_accounts?.display_name || snapshot.external_object_id,
        mediaViews: null,
        uniqueViewers: null,
        engagements: null,
      };
      if (snapshot.metric_name === 'page_media_view') day.mediaViews = snapshot.metric_value;
      if (snapshot.metric_name === 'page_total_media_view_unique') day.uniqueViewers = snapshot.metric_value;
      if (snapshot.metric_name === 'page_post_engagements') day.engagements = snapshot.metric_value;
      grouped.set(key, day);
    }
    return [...grouped.values()].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40);
  }, [insightHistory]);
  const trackedCampaignUrl = useMemo(() => {
    const campaignName = campaignNames.get(campaignId);
    if (!campaignName) return '';
    const url = new URL('/', window.location.origin);
    url.searchParams.set('utm_source', 'facebook');
    url.searchParams.set('utm_medium', 'social');
    url.searchParams.set('utm_campaign', campaignName);
    url.searchParams.set('utm_content', selectedProject?.title || 'social-post');
    return url.toString();
  }, [campaignId, campaignNames, selectedProject?.title]);

  const load = useCallback(async () => {
    const [accountResult, projectResult, jobResult, metricResult, insightResult, settingResult] = await Promise.all([
      marketingSocial.listAccounts(), marketingSocial.listProjects(), marketingSocial.listJobs(),
      marketingSocial.listMetrics(), marketingSocial.listInsightHistory(), marketingSocial.getSettings(),
    ]);
    setAccounts(accountResult.accounts);
    setProjects(projectResult.projects);
    setJobs(jobResult.jobs);
    setMetrics(metricResult.metrics);
    setInsightHistory(insightResult.snapshots);
    setDailyLimit(settingResult.settings.daily_social_post_limit);
  }, []);

  useEffect(() => {
    let active = true;
    void load().catch((error) => {
      if (active) setMessage(error instanceof Error ? error.message : 'Social publishing data could not be loaded.');
    });
    return () => { active = false; };
  }, [load]);

  useEffect(() => {
    let active = true;
    const handleOAuthMessage = (payload: unknown) => {
      if (!payload || typeof payload !== 'object') return;
      const data = payload as { type?: unknown; code?: unknown; state?: unknown; error?: unknown };
      if (data.type !== 'vindi-meta-oauth-callback') return;
      const responseKey = typeof data.state === 'string' ? data.state : String(data.error || '');
      if (oauthResponses.current.has(responseKey)) return;
      oauthResponses.current.add(responseKey);
      if (typeof data.error === 'string' && data.error) {
        setConnectDialogOpen(true);
        setMessage(`Meta authorization was not completed: ${data.error.slice(0, 300)}`);
        return;
      }
      if (typeof data.code !== 'string' || typeof data.state !== 'string' || !data.code || !data.state) {
        setConnectDialogOpen(true);
        setMessage('Meta returned an incomplete authorization response. Start account connection again.');
        return;
      }
      setBusy(true);
      setMessage('Completing Meta authorization and discovering manageable accounts…');
      void marketingSocial.completeOAuth(data.code, data.state).then((result) => {
        if (!active) return;
        setConnectDialogOpen(true);
        setOauthSelection({ sessionId: result.oauth_session_id, accounts: result.accounts });
        setConnectedFromSelection([]);
        setSelectedDiscovered(result.accounts.map((account) => accountKey(account.platform, account.external_account_id)));
        setMessage(`Found ${result.accounts.length} manageable account${result.accounts.length === 1 ? '' : 's'}. Select which ones to connect.`);
      }).catch((error) => {
        if (active) {
          setConnectDialogOpen(true);
          setMessage(error instanceof Error ? error.message : 'Meta authorization failed.');
        }
      }).finally(() => { if (active) setBusy(false); });
    };
    const onWindowMessage = (event: MessageEvent) => {
      if (event.origin === window.location.origin) handleOAuthMessage(event.data);
    };
    const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('vindi-meta-oauth');
    const onChannelMessage = (event: MessageEvent) => handleOAuthMessage(event.data);
    window.addEventListener('message', onWindowMessage);
    channel?.addEventListener('message', onChannelMessage);
    return () => {
      active = false;
      window.removeEventListener('message', onWindowMessage);
      channel?.removeEventListener('message', onChannelMessage);
      channel?.close();
    };
  }, []);

  const perform = async (operation: () => Promise<unknown>, success: string) => {
    setBusy(true);
    setMessage('');
    try {
      await operation();
      setMessage(success);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Social publishing request failed.');
    } finally {
      setBusy(false);
    }
  };

  const startOAuth = async () => {
    setConnectDialogOpen(true);
    setMessage('');
    const popup = window.open('about:blank', 'vindi-meta-oauth', 'popup,width=640,height=760');
    if (!popup) {
      setMessage('Allow pop-ups for VindiStream to connect a Meta account.');
      return;
    }
    setBusy(true);
    setMessage('');
    try {
      const result = await marketingSocial.startOAuth();
      popup.location.assign(result.authorization_url);
      setMessage(`Facebook Login for Business is configured without a direct OAuth scope parameter. Callback: ${result.diagnostics.redirect_uri}. Graph API: ${result.diagnostics.graph_version}.`);
      setBusy(false);
    } catch (error) {
      popup.close();
      setMessage(error instanceof Error ? error.message : 'Could not start Meta authorization.');
      setBusy(false);
    }
  };

  const connectSelectedAccounts = async () => {
    if (!oauthSelection || !selectedDiscovered.length) return;
    setBusy(true);
    setMessage('');
    try {
      let saved = [...connectedFromSelection];
      for (const item of oauthSelection.accounts) {
        const key = accountKey(item.platform, item.external_account_id);
        if (!selectedDiscovered.includes(key) || saved.includes(key)) continue;
        await marketingSocial.connectAccount(oauthSelection.sessionId, item);
        saved = [...saved, key];
        setConnectedFromSelection(saved);
      }
      await marketingSocial.finishOAuth(oauthSelection.sessionId);
      setOauthSelection(null);
      setSelectedDiscovered([]);
      setConnectedFromSelection([]);
      setConnectDialogOpen(false);
      setMessage('Selected social accounts were connected. Credentials remain server-side.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Could not save the selected accounts. You can retry this selection.');
    } finally {
      setBusy(false);
    }
  };

  const changeComposition = () => { requestKey.current = ''; };
  const updateCaption = (platform: SocialPlatform, value: string) => {
    changeComposition();
    setCaptions((current) => ({ ...current, [platform]: value }));
  };
  const selectProject = async (id: string) => {
    changeComposition();
    setSelectedProjectId(id);
    const project = projects.find((item) => item.id === id);
    setSelectedAssetPaths(project?.media_type === 'image' ? project.asset_paths.slice(0, 1) : []);
    setCaptions({ facebook: project?.caption || '', instagram: project?.caption || '' });
    if (project?.media_type === 'image') {
      setBusy(true);
      setMessage('');
      try {
        const result = await marketingSocial.listProjectAssets(id);
        setProjects((current) => current.map((item) => item.id === id
          ? { ...item, asset_paths: result.assets.map((asset) => asset.path), asset_previews: result.assets }
          : item));
      } catch (error) {
        setMessage(error instanceof Error ? error.message : 'Project images could not be loaded.');
      } finally {
        setBusy(false);
      }
    }
  };

  const generateCaptions = async () => {
    if (!selectedProject) return;
    await perform(async () => {
      const result = await marketingSocial.generateCaptions(selectedProject.title, selectedProject.caption || selectedProject.title);
      setCaptions(result.captions);
      changeComposition();
    }, 'AI-generated platform drafts are ready. Review and edit before scheduling.');
  };

  const createJobs = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedProject || !selectedAccounts.length) {
      setMessage('Choose a completed Studio project and at least one connected account.');
      return;
    }
    setBusy(true);
    setMessage('');
    if (!requestKey.current) requestKey.current = crypto.randomUUID();
    try {
      const result = await marketingSocial.createJobs({
        project_id: selectedProject.id,
        account_ids: selectedAccounts,
        asset_paths: selectedAssetPaths,
        link_url: facebookLinkUrl.trim() || (selectedProject.media_type === 'text' && appendFacebookLink ? trackedCampaignUrl : ''),
        captions,
        scheduled_at: new Date(scheduledAt).toISOString(),
        idempotency_key: requestKey.current,
        ...(campaignId ? { campaign_id: campaignId } : {}),
      });
      requestKey.current = '';
      setMessage(result.approval_required
        ? `${result.jobs.length} post${result.jobs.length === 1 ? '' : 's'} queued for admin approval.`
        : `${result.jobs.length} post${result.jobs.length === 1 ? '' : 's'} scheduled.`);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Post scheduling failed. Retrying without changing the draft is safe.');
    } finally {
      setBusy(false);
    }
  };

  const setLimit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await perform(async () => {
      const result = await marketingSocial.setDailyLimit(dailyLimit);
      setDailyLimit(result.limit);
    }, 'Daily social publishing limit saved.');
  };

  const jobAction = (action: (job_id: string) => Promise<unknown>, job: SocialJob, success: string) =>
    void perform(() => action(job.id), success);
  const syncMetrics = async () => {
    setBusy(true);
    setMessage('');
    try {
      const result = await marketingSocial.syncMetrics();
      await load();
      const pageError = result.page_errors?.[0] ? ` First Page issue: ${result.page_errors[0]}` : '';
      setMessage(`Meta post metrics: ${result.synced} updated, ${result.failed} unavailable or failed, ${result.attempted} posts checked. Page Insights: ${result.page_snapshots} daily values saved, ${result.page_failed} Pages unavailable.${pageError}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Meta metrics could not be synchronized.');
    } finally {
      setBusy(false);
    }
  };

  return <div className="space-y-5 text-slate-100">
    <div className="grid gap-3 sm:grid-cols-3">
      <Metric label="Published to Facebook" value={facebookPublished} />
      <Metric label="Published to Instagram" value={instagramPublished} />
      <Metric label="Queued or awaiting approval" value={jobs.filter((job) => ['pending', 'scheduled', 'processing'].includes(job.status)).length} />
    </div>
    <div className="grid gap-3 sm:grid-cols-4">
      <Metric label="Reported unique viewers" value={sumReportedMetric(metrics, 'reach')} />
      <Metric label="Reported media views" value={sumReportedMetric(metrics, 'impressions')} />
      <Metric label="Reported interactions" value={sumReportedMetric(metrics, 'engagement')} />
      <Metric label="Reported link clicks" value={sumReportedMetric(metrics, 'clicks')} />
    </div>
    <p className="text-[11px] text-slate-500">Platform metrics are summed only when Meta returns them; reach may overlap across posts and accounts. Website registrations and sales remain measured separately through campaign attribution.</p>
    <section className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
      <h3 className="font-semibold">Facebook Page Insights history</h3>
      <p className="mt-1 text-xs text-slate-500">Daily media views and engagement are retained as Meta reports them. Unique media viewers are not labeled as reach. Insights need read_insights, pages_read_engagement, and the Page ANALYZE task.</p>
      {pageInsightDays.length ? <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-xs">
          <thead className="text-slate-400"><tr><th className="p-2">Date</th><th className="p-2">Page</th><th className="p-2">Media views</th><th className="p-2">Unique viewers</th><th className="p-2">Engagements</th></tr></thead>
          <tbody>{pageInsightDays.map((day) => <tr key={`${day.page}:${day.date}`} className="border-t border-white/10">
            <td className="p-2 text-slate-300">{day.date}</td><td className="p-2 text-slate-300">{day.page}</td>
            <td className="p-2 text-slate-300">{day.mediaViews ?? '—'}</td>
            <td className="p-2 text-slate-300">{day.uniqueViewers ?? '—'}</td>
            <td className="p-2 text-slate-300">{day.engagements ?? '—'}</td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="mt-3 text-xs text-slate-500">No Page insights have been stored yet. Connect a Page with ANALYZE access and run “Sync Meta metrics”.</p>}
    </section>

    {(agentStatus !== 'active') && <Notice kind="warning">The marketing agent is paused. Social posts will not publish until it is resumed.</Notice>}
    {message && <p role="status" className="rounded-lg border border-cyan-300/20 bg-cyan-300/5 p-3 text-sm text-cyan-100">{message}</p>}

    <Dialog open={connectDialogOpen} onOpenChange={(open) => {
      if (!open && busy) return;
      if (!open && oauthSelection && !busy) {
        void marketingSocial.finishOAuth(oauthSelection.sessionId).catch((error) => {
          setMessage(error instanceof Error ? error.message : 'Could not close the Meta account selection.');
        });
        setOauthSelection(null);
        setSelectedDiscovered([]);
        setConnectedFromSelection([]);
      }
      setConnectDialogOpen(open);
    }}>
      <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto border-white/10 bg-slate-950 text-slate-100">
        <DialogHeader>
          <DialogTitle>Connect a Meta account</DialogTitle>
          <DialogDescription className="text-slate-400">Authorize Facebook securely, then choose the Pages and linked Instagram professional accounts VindiStream may publish to.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {message && <p role="status" className="rounded-lg border border-cyan-300/20 bg-cyan-300/5 p-3 text-sm text-cyan-100">{message}</p>}
          {!oauthSelection ? <>
            <div className="rounded-lg border border-white/10 bg-white/[0.04] p-4">
              <h4 className="text-sm font-semibold">What happens next</h4>
              <ol className="mt-2 list-inside list-decimal space-y-1.5 text-sm text-slate-300">
                <li>Continue to Facebook and sign in directly with Meta.</li>
                <li>Review and grant the requested Page and Instagram publishing permissions.</li>
                <li>Choose which manageable Pages and linked professional Instagram accounts VindiStream can use.</li>
              </ol>
              <p className="mt-3 text-xs text-slate-500">Your Facebook password is entered only on Meta. VindiStream stores access credentials securely on its server and never displays them here.</p>
            </div>
            <div className="rounded-lg border border-amber-300/20 bg-amber-300/5 p-4">
              <h4 className="text-sm font-semibold text-amber-100">Facebook Groups</h4>
              <p className="mt-1 text-xs leading-5 text-slate-300">Groups are not available as automated publishing targets. Meta deprecated and removed the Groups API publishing features, so group membership or admin status cannot be used to enable posting here. You can connect Pages you manage and Instagram professional accounts linked to those Pages.</p>
              <a className="mt-2 inline-flex text-xs text-cyan-200 underline hover:text-white" href="https://developers.facebook.com/docs/graph-api/changelog/version19.0/" target="_blank" rel="noreferrer">Meta Groups API policy details</a>
            </div>
            <button type="button" onClick={() => void startOAuth()} disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-400 px-4 py-3 text-sm font-semibold text-slate-950 disabled:opacity-50">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}Continue with Facebook
            </button>
          </> : <>
            <div className="rounded-lg border border-emerald-300/20 bg-emerald-300/5 p-3 text-sm text-emerald-100">Meta authorization succeeded. Select the Pages and linked Instagram accounts you want to enable.</div>
            {oauthSelection.accounts.length ? <div className="max-h-72 space-y-2 overflow-y-auto">{oauthSelection.accounts.map((item) => {
              const key = accountKey(item.platform, item.external_account_id);
              const connected = connectedFromSelection.includes(key);
              return <label key={key} className="flex cursor-pointer items-start gap-3 rounded-md border border-white/10 p-3 text-sm hover:border-cyan-300/40">
                <input type="checkbox" className="mt-1 accent-cyan-300" checked={selectedDiscovered.includes(key) || connected} disabled={busy || connected} onChange={(event) => setSelectedDiscovered((current) => event.target.checked ? [...current, key] : current.filter((entry) => entry !== key))} />
                {item.picture_url && <img src={item.picture_url} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" referrerPolicy="no-referrer" />}
                <span className="min-w-0 flex-1"><span className="font-medium">{item.display_name}</span><span className="ml-2 text-xs capitalize text-cyan-200">{item.platform === 'facebook' ? 'Facebook Page' : 'Instagram professional account'}</span><span className="mt-1 block break-all text-[11px] text-slate-500">Account ID: {item.external_account_id}</span><span className="mt-1 block text-[11px] text-slate-400">Granted permissions: {item.permissions.join(', ') || 'Not reported'}</span>{connected && <span className="mt-1 block text-xs text-emerald-300">Connected</span>}</span>
              </label>;
            })}</div> : <p className="rounded-lg border border-amber-300/20 bg-amber-300/5 p-3 text-sm text-amber-100">Meta did not return any manageable Pages or linked Instagram professional accounts. Check your Page access and permissions, then reconnect.</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button type="button" disabled={busy} onClick={() => {
                void marketingSocial.finishOAuth(oauthSelection.sessionId).catch((error) => setMessage(error instanceof Error ? error.message : 'Could not close the account selection.'));
                setOauthSelection(null); setSelectedDiscovered([]); setConnectedFromSelection([]); setConnectDialogOpen(false);
              }} className="rounded-lg border border-white/15 px-3 py-2 text-sm text-slate-300 hover:bg-white/5 disabled:opacity-50">Cancel</button>
              <button type="button" disabled={busy || !selectedDiscovered.length} onClick={() => void connectSelectedAccounts()} className="inline-flex items-center gap-2 rounded-lg bg-cyan-400 px-3 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Connect selected</button>
            </div>
          </>}
        </div>
      </DialogContent>
    </Dialog>

    <section className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">Social accounts</h3>
          <p className="mt-1 max-w-2xl text-xs text-slate-400">Connect Facebook Pages and linked Instagram professional accounts using Meta OAuth. VindiStream never asks for social passwords; access tokens are encrypted and remain on the server.</p>
        </div>
        <button type="button" onClick={() => { setMessage(''); setConnectDialogOpen(true); }} disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-cyan-400 px-3 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />} Connect Meta account
        </button>
      </div>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        {accounts.length ? accounts.map((account) => <div key={account.id} className="rounded-lg border border-white/10 bg-slate-950/50 p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">{account.profile_picture_url && <img src={account.profile_picture_url} alt="" className="h-9 w-9 shrink-0 rounded-full object-cover" referrerPolicy="no-referrer" />}<div className="min-w-0"><p className="truncate font-medium">{account.display_name}</p><p className="text-xs capitalize text-cyan-200">{account.platform} · {account.status.replace('_', ' ')}</p></div></div>
            <button type="button" title="Disconnect account" disabled={busy} onClick={() => void perform(() => marketingSocial.disconnectAccount(account.id), `${account.display_name} disconnected.`)} className="rounded p-1.5 text-slate-400 hover:bg-white/10 hover:text-red-300 disabled:opacity-50"><Unplug className="h-4 w-4" /></button>
          </div>
          <p className="mt-2 break-all text-[11px] text-slate-500">Account ID: {account.external_account_id}</p>
          <p className="mt-1 text-[11px] text-slate-400">Permissions: {account.permissions.join(', ') || 'Not available'}</p>
          {account.platform === 'facebook' && <p className="mt-1 text-[11px] text-slate-400">Page tasks: {account.page_tasks.join(', ') || 'Not reported'}</p>}
          <p className="mt-1 text-[11px] text-slate-500">Last successful sync: {humanDate(account.last_synced_at)}</p>
          {account.token_expires_at && <p className="mt-1 text-[11px] text-slate-500">Authorization expiry: {humanDate(account.token_expires_at)}</p>}
          {account.status === 'reconnect_required' && <Notice kind="warning">Reconnect to refresh authorization.</Notice>}
          {account.last_error && <p className="mt-1 text-xs text-amber-300">{account.last_error}</p>}
        </div>) : <p className="text-sm text-slate-400">No connected Meta accounts. Connect one to publish Studio assets.</p>}
      </div>
      <form onSubmit={setLimit} className="mt-4 flex flex-wrap items-end gap-3 border-t border-white/10 pt-4">
        <label className={labelClass}>Maximum posts per UTC day
          <input className={`${inputClass} w-32`} type="number" min="0" max="100" step="1" value={dailyLimit} onChange={(event) => setDailyLimit(Number(event.target.value))} required />
        </label>
        <button disabled={busy} className="rounded-lg border border-white/15 px-3 py-2 text-sm hover:bg-white/5 disabled:opacity-50">Save daily limit</button>
        <span className="text-xs text-slate-500">Set to 0 to stop automated publishing. The limit is enforced atomically server-side.</span>
      </form>
    </section>

    <section className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
      <div className="mb-4 flex items-center gap-2"><Send className="h-4 w-4 text-cyan-300" /><h3 className="font-semibold">Publish or schedule a Studio creative</h3></div>
      <form onSubmit={(event) => void createJobs(event)} className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          <label className={labelClass}>Completed Studio project
            <select className={inputClass} value={selectedProjectId} onChange={(event) => void selectProject(event.target.value)} disabled={busy} required>
              <option value="">Select poster, video, or text ad</option>
              {projects.map((project) => <option key={project.id} value={project.id}>{project.title} · {project.media_type}</option>)}
            </select>
          </label>
          <label className={labelClass}>Campaign attribution (optional)
            <select className={inputClass} value={campaignId} onChange={(event) => { changeComposition(); setCampaignId(event.target.value); }}>
              <option value="">No linked campaign</option>{campaigns.map((campaign) => <option key={campaign.id} value={campaign.id}>{campaign.name}</option>)}
            </select>
          </label>
        </div>
        {trackedCampaignUrl && <div className="rounded-lg border border-cyan-300/20 bg-cyan-300/5 p-3 text-xs">
          <p className="font-medium text-cyan-100">Campaign-tracked landing link</p>
          <p className="mt-1 break-all text-slate-300">{trackedCampaignUrl}</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <button type="button" className="rounded border border-white/15 px-2 py-1 hover:bg-white/10" onClick={() => void navigator.clipboard.writeText(trackedCampaignUrl).then(() => setMessage('Tracked campaign link copied.')).catch((error) => setMessage(error instanceof Error ? `Could not copy the tracked link: ${error.message}` : 'Could not copy the tracked link.'))}>Copy link</button>
            {selectedAccountRows.some((account) => account.platform === 'facebook') && <label className="flex items-center gap-1.5 text-slate-300"><input type="checkbox" checked={appendFacebookLink} onChange={(event) => { changeComposition(); setAppendFacebookLink(event.target.checked); }} />Use campaign link when no custom link is entered</label>}
            {selectedAccountRows.some((account) => account.platform === 'instagram') && <span className="text-slate-500">Instagram captions do not provide clickable links; copy the link for your profile or Story.</span>}
          </div>
        </div>}
        {selectedProject && <div className="space-y-3 rounded-lg border border-white/10 p-3">
          <div className="grid gap-3 md:grid-cols-[160px_1fr]">
            <div className="flex min-h-24 items-center justify-center overflow-hidden rounded bg-slate-950">
              {selectedProject.preview_url && selectedProject.media_type === 'image' ? <img src={selectedProject.preview_url} alt="Selected Studio creative preview" className="max-h-40 max-w-full object-contain" />
                : selectedProject.preview_url && selectedProject.media_type === 'video' ? <video src={selectedProject.preview_url} controls className="max-h-40 max-w-full" />
                  : selectedProject.media_type === 'video' ? <Video className="h-8 w-8 text-cyan-300" /> : selectedProject.media_type === 'image' ? <ImageIcon className="h-8 w-8 text-cyan-300" /> : <span className="px-2 text-xs text-slate-400">Text creative</span>}
            </div>
            <div className="min-w-0"><p className="font-medium">{selectedProject.title}</p><p className="mt-1 text-xs text-slate-400">Creative type: {selectedProject.media_type}. Private preview link expires automatically.</p>{selectedProject.caption && <p className="mt-2 whitespace-pre-wrap text-xs text-slate-300">{selectedProject.caption}</p>}</div>
          </div>
          {selectedProject.media_type === 'image' && selectedProject.asset_previews.length > 1 && selectedAccountRows.some((account) => account.platform === 'facebook' || account.platform === 'instagram') && <fieldset className="space-y-2">
            <legend className="text-xs text-slate-400">Multi-image post (Facebook album or Instagram carousel; select up to 10)</legend>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{selectedProject.asset_previews.map((asset) => <label key={asset.path} className="flex cursor-pointer items-center gap-2 rounded border border-white/10 p-2 text-xs">
              <input type="checkbox" checked={selectedAssetPaths.includes(asset.path)} disabled={busy || (selectedAssetPaths.length >= 10 && !selectedAssetPaths.includes(asset.path))} onChange={(event) => {
                setSelectedAssetPaths((current) => event.target.checked
                  ? [...current, asset.path].slice(0, 10)
                  : current.filter((path) => path !== asset.path));
                changeComposition();
              }} />
              {asset.preview_url && <img src={asset.preview_url} alt="Generated project asset" className="h-10 w-10 rounded object-cover" />}
              <span>{selectedAssetPaths.includes(asset.path) ? 'Included' : 'Add image'}</span>
            </label>)}</div>
            {selectedAccountRows.some((account) => account.platform === 'instagram') && <p className="text-[11px] text-slate-500">Instagram receives multiple selected images as a carousel post.</p>}
          </fieldset>}
        </div>}
        <fieldset className="space-y-2">
          <legend className="mb-2 text-xs text-slate-400">Target accounts</legend>
          <div className="grid gap-2 md:grid-cols-2">{accounts.filter((account) => account.status === 'connected').map((account) => <label key={account.id} className="flex items-center gap-2 rounded-lg border border-white/10 p-3 text-sm">
            <input type="checkbox" checked={selectedAccounts.includes(account.id)} onChange={(event) => { changeComposition(); setSelectedAccounts((current) => event.target.checked ? [...current, account.id] : current.filter((id) => id !== account.id)); }} />
            <span>{account.display_name}</span><span className="text-xs capitalize text-cyan-200">{account.platform}</span>
          </label>)}</div>
          {!accounts.some((account) => account.status === 'connected') && <p className="text-xs text-slate-500">Connect a Facebook Page or Instagram professional account first.</p>}
        </fieldset>
        {selectedAccountRows.some((account) => account.platform === 'facebook') && <label className={labelClass}>Facebook caption<input className={inputClass} maxLength={2200} value={captions.facebook} onChange={(event) => updateCaption('facebook', event.target.value)} required /></label>}
        {selectedAccountRows.some((account) => account.platform === 'facebook') && <label className={labelClass}>Facebook link (optional)
          <input className={inputClass} type="url" maxLength={2048} value={facebookLinkUrl} onChange={(event) => { changeComposition(); setFacebookLinkUrl(event.target.value); }} placeholder={trackedCampaignUrl || 'https://example.com/your-page'} />
          <span className="block text-[11px] text-slate-500">{selectedProject?.media_type === 'text' ? 'Creates a native Facebook link post.' : 'The URL is added to the Facebook media caption.'}</span>
        </label>}
        {selectedAccountRows.some((account) => account.platform === 'instagram') && <label className={labelClass}>Instagram caption<textarea className={`${inputClass} min-h-24 resize-y`} maxLength={2200} value={captions.instagram} onChange={(event) => updateCaption('instagram', event.target.value)} required /></label>}
        <div className="flex flex-wrap items-end gap-3">
          <label className={labelClass}>Publish time (your local timezone)
            <input className={inputClass} type="datetime-local" min={localDateTime(new Date())} value={scheduledAt} onChange={(event) => { changeComposition(); setScheduledAt(event.target.value); }} required />
          </label>
          <button type="button" disabled={busy || !selectedProject} onClick={() => void generateCaptions()} className="rounded-lg border border-cyan-300/30 px-3 py-2 text-sm text-cyan-100 hover:bg-cyan-300/10 disabled:opacity-50">Generate platform captions</button>
          <button type="submit" disabled={busy || agentStatus !== 'active' || !selectedProject || !selectedAccounts.length} className="inline-flex items-center gap-2 rounded-lg bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 disabled:opacity-50">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarClock className="h-4 w-4" />}
            {mode === 'autonomous' ? 'Schedule posts' : 'Submit for approval'}
          </button>
        </div>
        <p className="flex items-start gap-2 text-[11px] text-slate-500"><Shield className="mt-0.5 h-3.5 w-3.5 shrink-0" />{mode === 'autonomous' ? 'Autonomous mode permits scheduled publishing under the daily limit. Review all copy before scheduling.' : 'Copilot and Semi-Autonomous jobs require administrator approval before publication.'} Posts are not marked published until Meta returns a post ID.</p>
      </form>
    </section>

    <section className="rounded-xl border border-white/10 bg-white/[0.04] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-semibold">Publishing calendar and history</h3><p className="mt-1 text-xs text-slate-500">Times use your local timezone. Reach and engagement are shown only when retrieved from Meta APIs; attribution is reported separately.</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => setCalendarView((view) => view === 'calendar' ? 'list' : 'calendar')} className="rounded border border-white/15 px-3 py-1.5 text-xs hover:bg-white/10">{calendarView === 'calendar' ? 'List view' : 'Calendar view'}</button><button type="button" disabled={busy} onClick={() => void syncMetrics()} className="rounded border border-white/15 px-3 py-1.5 text-xs hover:bg-white/10 disabled:opacity-50">Sync Meta metrics</button><button type="button" title="Refresh" disabled={busy} onClick={() => void perform(load, 'Social publishing data refreshed.')} className="rounded p-2 text-slate-400 hover:bg-white/10"><RefreshCw className="h-4 w-4" /></button></div></div>
      {calendarView === 'calendar' && <div className="mb-4 rounded-lg border border-white/10 p-3">
        <div className="mb-3 flex items-center justify-between">
          <button type="button" aria-label="Previous month" onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() - 1, 1))} className="rounded p-1.5 hover:bg-white/10"><ChevronLeft className="h-4 w-4" /></button>
          <p className="text-sm font-medium">{calendarMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>
          <button type="button" aria-label="Next month" onClick={() => setCalendarMonth((month) => new Date(month.getFullYear(), month.getMonth() + 1, 1))} className="rounded p-1.5 hover:bg-white/10"><ChevronRight className="h-4 w-4" /></button>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <p key={day} className="p-1 text-center text-[10px] font-medium text-slate-500">{day}</p>)}
          {calendarDays.map(({ date, dateKey, jobs: dateJobs }) => <div key={dateKey} className={`min-h-20 overflow-hidden rounded border p-1 ${date.getMonth() === calendarMonth.getMonth() ? 'border-white/10 bg-slate-950/40' : 'border-transparent bg-slate-950/20 opacity-50'}`}>
            <p className="text-[10px] text-slate-400">{date.getDate()}</p>
            <div className="mt-1 space-y-1">{dateJobs.slice(0, 2).map((job) => <p key={job.id} title={`${new Date(job.scheduled_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · ${job.marketing_social_accounts?.display_name || job.status}`} className={`truncate rounded px-1 py-0.5 text-[9px] ${job.status === 'published' ? 'bg-emerald-400/10 text-emerald-200' : job.status === 'failed' ? 'bg-red-400/10 text-red-200' : job.status === 'cancelled' ? 'bg-slate-700 text-slate-400' : 'bg-cyan-400/10 text-cyan-100'}`}>{new Date(job.scheduled_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} {job.marketing_studio_projects?.title || job.status}</p>)}{dateJobs.length > 2 && <p className="text-[9px] text-slate-500">+{dateJobs.length - 2} more</p>}</div>
          </div>)}
        </div>
      </div>}
      <div className="space-y-2">
        {jobs.length ? jobs.map((job) => {
          const unknown = job.provider_state?.publication_outcome === 'unknown';
          const metric = metrics.find((item) => item.job_id === job.id);
          const interactionDetails = metric ? [
            typeof metric.raw_metrics?.post_reactions === 'number' ? `reactions ${metric.raw_metrics.post_reactions}` : null,
            typeof metric.raw_metrics?.post_comments === 'number' ? `comments ${metric.raw_metrics.post_comments}` : null,
            typeof metric.raw_metrics?.post_shares === 'number' ? `shares ${metric.raw_metrics.post_shares}` : null,
          ].filter((detail): detail is string => detail !== null).join(' · ') : '';
          return <article key={job.id} className="rounded-lg border border-white/10 bg-slate-950/40 p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0"><p className="font-medium">{job.marketing_studio_projects?.title || job.media_type} <span className="text-xs capitalize text-cyan-200">· {job.marketing_social_accounts?.platform || 'account'}</span></p><p className="mt-1 text-xs text-slate-400">{job.marketing_social_accounts?.display_name || 'Unknown account'} · {new Date(job.scheduled_at).toLocaleString()} · {job.status}{job.approval_status === 'pending' ? ' · approval required' : ''}</p>{job.campaign_id && <p className="mt-1 text-xs text-slate-500">Campaign: {campaignNames.get(job.campaign_id) || job.campaign_id}</p>}</div>
              <div className="flex flex-wrap gap-2">
                {['pending', 'scheduled'].includes(job.status) && job.approval_status === 'pending' && <SmallButton disabled={busy} onClick={() => jobAction(marketingSocial.approveJob, job, 'Post approved and queued.')}>Approve</SmallButton>}
                {['pending', 'scheduled'].includes(job.status) && <SmallButton disabled={busy} onClick={() => jobAction(marketingSocial.cancelJob, job, 'Post cancelled.')}>Cancel</SmallButton>}
                {job.status === 'failed' && !unknown && job.approval_status === 'approved' && <SmallButton disabled={busy} onClick={() => jobAction(marketingSocial.retryJob, job, 'Post retry queued.')}>Retry</SmallButton>}
              </div>
            </div>
            {['pending', 'scheduled'].includes(job.status) ? <div className="mt-3 grid gap-2 md:grid-cols-[1fr_220px_auto]">
              <textarea className={`${inputClass} min-h-16 resize-y`} maxLength={2200} value={jobEdits[job.id]?.caption ?? job.caption} onChange={(event) => setJobEdits((current) => ({ ...current, [job.id]: { caption: event.target.value, scheduledAt: current[job.id]?.scheduledAt ?? localDateTime(new Date(job.scheduled_at)) } }))} aria-label="Edit queued post caption" />
              <input className={inputClass} type="datetime-local" min={localDateTime(new Date())} value={jobEdits[job.id]?.scheduledAt ?? localDateTime(new Date(job.scheduled_at))} onChange={(event) => setJobEdits((current) => ({ ...current, [job.id]: { caption: current[job.id]?.caption ?? job.caption, scheduledAt: event.target.value } }))} aria-label="Reschedule post" required />
              <SmallButton disabled={busy} onClick={() => {
                const draft = jobEdits[job.id] || { caption: job.caption, scheduledAt: localDateTime(new Date(job.scheduled_at)) };
                const editTime = Date.parse(draft.scheduledAt);
                if (!draft.caption.trim() || !Number.isFinite(editTime) || editTime < Date.now() - 60_000) {
                  setMessage('Enter a caption and future publication time before saving.');
                  return;
                }
                jobAction(() => marketingSocial.editJob(job.id, draft.caption, new Date(editTime).toISOString()), job, 'Post changes saved.');
              }}>Save changes</SmallButton>
            </div> : <p className="mt-2 line-clamp-3 whitespace-pre-wrap text-xs text-slate-300">{job.caption}</p>}
            {job.published_url && <a href={job.published_url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs text-cyan-300">View published post <ExternalLink className="h-3 w-3" /></a>}
            {job.link_url && <a href={job.link_url} target="_blank" rel="noreferrer" className="mt-2 ml-3 inline-flex items-center gap-1 text-xs text-slate-400">Open linked destination <ExternalLink className="h-3 w-3" /></a>}
            {metric && <p className="mt-2 text-[11px] text-slate-400">{metric.error_message
              ? `Metrics unavailable: ${metric.error_message}`
              : `Reported: ${metric.reach == null ? '' : `reach ${metric.reach} · `}${metric.impressions == null ? '' : `impressions ${metric.impressions} · `}${metric.engagement == null ? '' : `engagement ${metric.engagement} · `}${metric.clicks == null ? '' : `clicks ${metric.clicks} · `}synced ${humanDate(metric.synced_at)}`}</p>}
            {interactionDetails && <p className="mt-1 text-[11px] text-slate-400">Facebook interactions: {interactionDetails}</p>}
            {job.error_message && <p className={`mt-2 flex items-start gap-1 text-xs ${unknown ? 'text-amber-300' : 'text-red-300'}`}><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{job.error_message}</p>}
            {job.status === 'published' && <p className="mt-2 flex items-center gap-1 text-xs text-emerald-300"><Check className="h-3.5 w-3.5" />Confirmed published {job.published_at ? humanDate(job.published_at) : ''}</p>}
          </article>;
        }) : <p className="text-sm text-slate-400">No social posts yet. Completed Studio projects can be scheduled above.</p>}
      </div>
    </section>
  </div>;
};

const Metric: React.FC<{ label: string; value: number | string }> = ({ label, value }) => <div className="rounded-lg border border-white/10 bg-white/[0.04] p-4"><p className="text-xs text-slate-400">{label}</p><p className="mt-1 text-2xl font-semibold">{value}</p></div>;
const Notice: React.FC<{ children: React.ReactNode; kind: 'warning' }> = ({ children }) => <p className="mt-2 flex items-center gap-2 text-xs text-amber-300"><AlertTriangle className="h-4 w-4 shrink-0" />{children}</p>;
const SmallButton: React.FC<{ children: React.ReactNode; disabled?: boolean; onClick: () => void }> = ({ children, disabled, onClick }) => <button type="button" disabled={disabled} onClick={onClick} className="rounded-md border border-white/15 px-2.5 py-1 text-xs hover:bg-white/10 disabled:opacity-50">{children}</button>;

export default MarketingSocialPublishing;

import React, { useEffect, useMemo, useState } from 'react';
import { Bot, BriefcaseBusiness, Filter, Loader2, Mail, MessageCircle, MessageSquare, Phone, Plus, RefreshCw, Search, Sparkles, Target, Users } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from '@/components/ui/use-toast';
import { deleteOfflineAction, enqueueOfflineAction, listOfflineActions } from '@/lib/offline/offlineStore';
import { useAuth } from '@/contexts/AuthContext';
import {
  approveOutreachMessage,
  completeAcquisitionTask,
  createAcquisitionTask,
  createSellerCampaign,
  createSellerProspect,
  discoverSellerBusinesses,
  generateSellerMessage,
  getAcquisitionTasks,
  getCampaignAnalytics,
  getDiscoveryJobs,
  getOutreachMessages,
  getSellerCampaigns,
  getSellerOverview,
  getSellerProspects,
  recordOutreachConsent,
  researchSellerProspect,
  sendOutreachMessage,
  updateSellerProspect,
  type SellerCampaign,
  type SellerDiscoveryBusiness,
  type SellerProspect,
} from '@/services/sellerHunter';

const tabs = ['Overview', 'Discover', 'Prospects', 'Field Mode', 'Intelligence', 'Campaigns', 'Messages', 'Follow-ups', 'Team', 'Analytics', 'AI Configuration'];
const statuses = ['DISCOVERED','QUALIFIED','CONTACT_READY','CONTACTED','INTERESTED','REGISTERED','STORE_ACTIVATED','PRODUCTS_UPLOADED','FIRST_SALE','NOT_INTERESTED','OPTED_OUT'] as const;
const inputClass = 'w-full rounded-lg border border-white/10 bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none';
const toWhatsAppUrl = (value: string, country: string) => {
  const raw = value.trim();
  let number = raw.replace(/\D/g, '');
  if (raw.startsWith('+')) {
    number = raw.slice(1).replace(/\D/g, '');
  } else if (number.startsWith('00')) {
    number = number.slice(2);
  } else if (country.toLowerCase() === 'zambia' && number.startsWith('0')) {
    number = `260${number.slice(1)}`;
  } else if (country.toLowerCase() !== 'zambia' || !number.startsWith('260')) {
    return null;
  }
  return /^\d{8,15}$/.test(number) ? `https://wa.me/${number}` : null;
};
const safeSourceUrl = (value: string | null) => {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
};

const AISellerHunterDashboard: React.FC = () => {
  const { user } = useAuth();
  const [tab, setTab] = useState('Overview');
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [prospects, setProspects] = useState<SellerProspect[]>([]);
  const [jobs, setJobs] = useState<any[]>([]);
  const [campaigns, setCampaigns] = useState<SellerCampaign[]>([]);
  const [messages, setMessages] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [campaignReports, setCampaignReports] = useState<any[]>([]);
  const [discoveryResults, setDiscoveryResults] = useState<SellerDiscoveryBusiness[] | null>(null);
  const [overview, setOverview] = useState<Record<string, number>>({});
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [manualOpen, setManualOpen] = useState(false);
  const [campaignOpen, setCampaignOpen] = useState(false);
  const [campaign, setCampaign] = useState({ name: '', location: 'Lusaka', category: '', communication_channel: 'whatsapp', description: '' });
  const [messageEdits, setMessageEdits] = useState<Record<string, string>>({});
  const [manual, setManual] = useState({ business_name: '', category: '', location: 'Lusaka', phone: '', email: '', website_url: '', latitude: '', longitude: '', photo_name: '' });
  const [discover, setDiscover] = useState({ category: 'Clothing and fashion', location: 'Lusaka', keywords: '', limit: 100 });

  const load = async () => {
    setLoading(true);
    try {
      const [rows, jobRows, stats, campaignRows, messageRows, taskRows] = await Promise.all([
        getSellerProspects(),
        getDiscoveryJobs(),
        getSellerOverview(),
        getSellerCampaigns(),
        getOutreachMessages(),
        getAcquisitionTasks(),
      ]);
      setProspects(rows);
      setJobs(jobRows);
      setOverview(stats);
      setCampaigns(campaignRows);
      setMessages(messageRows);
      setTasks(taskRows);
      try {
        const analytics = await getCampaignAnalytics();
        setCampaignReports(analytics.reports || []);
      } catch {
        setCampaignReports([]);
      }
    } catch (error) {
      toast({ title: 'Could not load Seller Hunter', description: error instanceof Error ? error.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const filtered = useMemo(() => prospects.filter((prospect) => {
    const haystack = `${prospect.business_name} ${prospect.location || ''} ${prospect.category || ''}`.toLowerCase();
    return (!search || haystack.includes(search.toLowerCase()))
      && (statusFilter === 'ALL' || prospect.status === statusFilter)
      && (!categoryFilter || prospect.category?.toLowerCase().includes(categoryFilter.toLower()));
  }), [prospects, search, statusFilter, categoryFilter]);

  const runDiscovery = async () => {
    setWorking(true);
    setDiscoveryResults(null);
    try {
      const result = await discoverSellerBusinesses(discover);
      setDiscoveryResults(result.businesses ?? []);
      toast({
        title: 'Discovery completed',
        description: `${result.candidate_count ?? 0} businesses found; ${result.saved_count ?? 0} saved; ${result.duplicate_count ?? 0} duplicates skipped.`,
      });
      await load();
    } catch (error) {
      toast({ title: 'Discovery failed', description: error instanceof Error ? error.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setWorking(false);
    }
  };

  const saveManual = async () => {
    if (!manual.business_name.trim()) return toast({ title: 'Business name required', variant: 'destructive' });
    setWorking(true);
    try {
      try {
        await createSellerProspect(manual);
      } catch (error) {
        if (!navigator.onLine) {
          if (!user) throw error;
          await enqueueOfflineAction({
            id: crypto.randomUUID(),
            type: 'seller-prospect-draft',
            userId: user.id,
            payload: manual,
          });
          toast({ title: 'Saved offline', description: 'The prospect draft will be synchronised when the device reconnects.' });
          setManualOpen(false);
          setManual({ business_name: '', category: '', location: 'Lusaka', phone: '', email: '', website_url: '', latitude: '', longitude: '', photo_name: '' });
          return;
        }
        throw error;
      }
      setManualOpen(false);
      setManual({ business_name: '', category: '', location: 'Lusaka', phone: '', email: '', website_url: '', latitude: '', longitude: '', photo_name: '' });
      toast({ title: 'Prospect created' });
      await load();
    } catch (error) {
      toast({ title: 'Could not create prospect', description: error instanceof Error ? error.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setWorking(false);
    }
  };

  const captureLocation = () => {
    if (!navigator.geolocation) {
      toast({ title: 'Location unavailable', description: 'This device does not provide location access.', variant: 'destructive' });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setManual((current) => ({
          ...current,
          latitude: String(position.coords.latitude),
          longitude: String(position.coords.longitude),
        }));
        toast({ title: 'Location captured' });
      },
      () => toast({ title: 'Location permission denied', description: 'Enter the location manually or enable location permission.', variant: 'destructive' }),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 60000 },
    );
  };

  const synchroniseOfflineDrafts = async () => {
    if (!user) return;
    if (!navigator.onLine) {
      toast({ title: 'Still offline', description: 'Reconnect to synchronise drafts.', variant: 'destructive' });
      return;
    }
    setWorking(true);
    try {
      const drafts = await listOfflineActions(user.id, 'seller-prospect-draft');
      let synced = 0;
      for (const draft of drafts) {
        await createSellerProspect(draft.payload as Partial<SellerProspect>);
        await deleteOfflineAction(draft.id);
        synced++;
      }
      toast({ title: 'Drafts synchronised', description: `${synced} prospect draft${synced === 1 ? '' : 's'} saved.` });
      await load();
    } catch (error) {
      toast({ title: 'Sync failed', description: error instanceof Error ? error.message : 'Could not synchronise all drafts.', variant: 'destructive' });
    } finally {
      setWorking(false);
    }
  };

  const research = async (prospect: SellerProspect) => {
    setWorking(true);
    try {
      await researchSellerProspect(prospect.id);
      toast({ title: 'Research complete', description: `${prospect.business_name} was researched and scored.` });
      await load();
    } catch (error) {
      toast({ title: 'Research failed', description: error instanceof Error ? error.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setWorking(false);
    }
  };

  const saveCampaign = async () => {
    if (!campaign.name.trim()) return toast({ title: 'Campaign name required', variant: 'destructive' });
    setWorking(true);
    try {
      await createSellerCampaign(campaign);
      setCampaignOpen(false);
      setCampaign({ name: '', location: 'Lusaka', category: '', communication_channel: 'whatsapp', description: '' });
      toast({ title: 'Campaign created' });
      await load();
    } catch (error) {
      toast({ title: 'Campaign could not be created', description: error instanceof Error ? error.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setWorking(false);
    }
  };

  const approveMessage = async (item: any) => {
    setWorking(true);
    try {
      await approveOutreachMessage(item.id, messageEdits[item.id] ?? item.body);
      toast({ title: 'Message approved' });
      await load();
    } catch (error) {
      toast({ title: 'Approval failed', description: error instanceof Error ? error.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setWorking(false);
    }
  };

  const sendMessage = async (item: any) => {
    setWorking(true);
    try {
      await sendOutreachMessage(item.id);
      toast({ title: 'Outreach sent' });
      await load();
    } catch (error) {
      toast({ title: 'Send blocked', description: error instanceof Error ? error.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setWorking(false);
    }
  };

  const recordConsent = async (item: any, consented: boolean) => {
    const evidence = window.prompt(
      consented
        ? 'Enter documented consent evidence (date, source and channel):'
        : 'Enter the opt-out evidence:',
    )?.trim();
    if (!evidence) return;
    setWorking(true);
    try {
      await recordOutreachConsent(item.prospect_id, item.channel, consented, evidence);
      toast({ title: consented ? 'Consent recorded' : 'Opt-out recorded' });
      await load();
    } catch (error) {
      toast({ title: 'Consent update failed', description: error instanceof Error ? error.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setWorking(false);
    }
  };

  const completeTask = async (taskId: string) => {
    setWorking(true);
    try {
      await completeAcquisitionTask(taskId);
      await load();
    } catch (error) {
      toast({ title: 'Task update failed', description: error instanceof Error ? error.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setWorking(false);
    }
  };

  const message = async (prospect: SellerProspect) => {
    setWorking(true);
    try {
      const result = await generateSellerMessage(prospect.id, 'whatsapp');
      if (!result?.message?.id) throw new Error('The message was generated but the response did not include its saved record.');
      setMessages((current) => [
        {
          ...result.message,
          seller_prospects: { business_name: prospect.business_name, location: prospect.location },
        },
        ...current.filter((item) => item.id !== result.message.id),
      ]);
      setTab('Messages');
      toast({ title: 'WhatsApp draft created', description: 'Review and approve it in Messages.' });
    } catch (error) {
      toast({ title: 'Message generation failed', description: error instanceof Error ? error.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setWorking(false);
    }
  };

  const changeStatus = async (prospect: SellerProspect, status: string) => {
    try {
      await updateSellerProspect(prospect.id, { status: status as SellerProspect['status'] });
      await load();
    } catch (error) {
      toast({ title: 'Status update failed', description: error instanceof Error ? error.message : 'Unknown error', variant: 'destructive' });
    }
  };

  const stats = [
    ['Businesses discovered', overview.businessesDiscovered ?? 0, BriefcaseBusiness],
    ['Qualified prospects', overview.qualified ?? 0, Target],
    ['Contact-ready', overview.contactReady ?? 0, Users],
    ['Businesses contacted', overview.contacted ?? 0, MessageSquare],
    ['Registered merchants', overview.registered ?? 0, Sparkles],
    ['Activated stores', overview.activatedStores ?? 0, BriefcaseBusiness],
  ] as const;

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-cyan-400"><Bot className="h-5 w-5" /><span className="text-xs font-bold uppercase tracking-wider">VindiStream AI Seller Hunter</span></div>
          <h2 className="mt-1 text-2xl font-bold text-white">Discover. Connect. Register. Sell.</h2>
        </div>
        <Button type="button" variant="outline" onClick={() => void load()} disabled={loading} className="border-white/10 bg-white/5 text-white">
          {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />} Refresh
        </Button>
      </div>

      <div className="flex gap-2 overflow-x-auto rounded-xl border border-white/10 bg-slate-950 p-1">
        {tabs.map((item) => (
          <button key={item} type="button" onClick={() => setTab(item)} className={`whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition ${tab === item ? 'bg-cyan-500 text-slate-950' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>{item}</button>
        ))}
      </div>

      {tab === 'Overview' && (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {stats.map(([label, value, Icon]) => (
              <Card key={label} className="border-white/10 bg-slate-900">
                <CardContent className="flex items-center justify-between p-5">
                  <div><p className="text-sm text-slate-400">{label}</p><p className="mt-1 text-2xl font-bold text-white">{value}</p></div>
                  <Icon className="h-6 w-6 text-cyan-400" />
                </CardContent>
              </Card>
            ))}
          </div>
          <Card className="border-white/10 bg-slate-900"><CardHeader><CardTitle className="text-white">Recent discovery jobs</CardTitle></CardHeader><CardContent>
            {jobs.length === 0 ? <p className="text-sm text-slate-400">No discovery jobs yet.</p> : jobs.slice(0, 8).map((job) => (
              <div key={job.id} className="flex items-center justify-between border-b border-white/5 py-3 last:border-0">
                <div><p className="text-sm font-medium text-white">{job.search_params?.location || 'Discovery'}</p><p className="text-xs text-slate-500">{job.search_params?.category || 'All categories'} · {job.saved_count ?? 0} saved</p></div>
                <span className={`rounded-full px-2 py-1 text-xs ${job.status === 'completed' ? 'bg-emerald-500/10 text-emerald-400' : job.status === 'failed' ? 'bg-red-500/10 text-red-400' : 'bg-amber-500/10 text-amber-300'}`}>{job.status}</span>
              </div>
            ))}
          </CardContent></Card>
        </div>
      )}

      {tab === 'Discover' && (
        <div className="space-y-4">
          <Card className="border-white/10 bg-slate-900"><CardHeader><CardTitle className="text-white">Discover Zambian businesses</CardTitle></CardHeader><CardContent className="grid gap-4 md:grid-cols-2">
            <div><label className="mb-1 block text-xs text-slate-400">Business category</label><Input value={discover.category} onChange={(event) => setDiscover({ ...discover, category: event.target.value })} className={inputClass} /></div>
            <div><label className="mb-1 block text-xs text-slate-400">Location</label><Input value={discover.location} onChange={(event) => setDiscover({ ...discover, location: event.target.value })} className={inputClass} /></div>
            <div className="md:col-span-2"><label className="mb-1 block text-xs text-slate-400">Keywords</label><Textarea value={discover.keywords} onChange={(event) => setDiscover({ ...discover, keywords: event.target.value })} placeholder="Sell products but do not have an online store" className={inputClass} /></div>
            <div><label className="mb-1 block text-xs text-slate-400">Number of prospects</label><Input type="number" min={1} max={250} value={discover.limit} onChange={(event) => setDiscover({ ...discover, limit: Number(event.target.value) || 1 })} className={inputClass} /></div>
            <div className="flex items-end"><Button type="button" onClick={() => void runDiscovery()} disabled={working} className="w-full bg-cyan-500 text-slate-950 hover:bg-cyan-400">{working ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}Discover businesses</Button></div>
          </CardContent></Card>
          {discoveryResults && (
            <Card className="border-white/10 bg-slate-900">
              <CardHeader><CardTitle className="text-white">Search results ({discoveryResults.length})</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                {discoveryResults.map((business, index) => (
                  <div key={`${business.business_name}-${index}`} className="rounded-lg border border-white/10 p-3">
                    <p className="font-medium text-white">{business.business_name}</p>
                    <p className="mb-2 text-xs text-slate-400">{[business.category, business.location].filter(Boolean).join(' · ') || 'Business details not recorded'}</p>
                    <div className="space-y-1 text-sm">
                      {business.email && <a className="flex items-center gap-1.5 text-cyan-300 hover:underline" href={`mailto:${encodeURIComponent(business.email).replace(/%40/gi, '@')}`}><Mail className="h-3.5 w-3.5" />Email: {business.email}</a>}
                      {business.phone && <a className="flex items-center gap-1.5 text-cyan-300 hover:underline" href={`tel:${business.phone.replace(/[^\d+]/g, '')}`}><Phone className="h-3.5 w-3.5" />Phone: {business.phone}</a>}
                      {business.whatsapp && (toWhatsAppUrl(business.whatsapp, 'Zambia')
                        ? <a className="flex items-center gap-1.5 text-emerald-300 hover:underline" href={toWhatsAppUrl(business.whatsapp, 'Zambia')!} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-3.5 w-3.5" />WhatsApp: {business.whatsapp}</a>
                        : <span className="flex items-center gap-1.5 text-slate-300"><MessageCircle className="h-3.5 w-3.5" />WhatsApp: {business.whatsapp}</span>)}
                      {!business.email && !business.phone && !business.whatsapp && <span className="text-xs text-slate-500">No public contact details found</span>}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {[business.website_url, ...business.social_urls, ...business.evidence_urls].map((source, sourceIndex) => {
                        const url = safeSourceUrl(source);
                        return url ? <a key={`${business.business_name}-source-${sourceIndex}`} className="text-xs text-slate-500 underline hover:text-cyan-300" href={url} target="_blank" rel="noopener noreferrer">{sourceIndex === 0 && business.website_url ? 'Website' : 'Source'}</a> : null;
                      })}
                    </div>
                  </div>
                ))}
                {discoveryResults.length === 0 && <p className="text-sm text-slate-400">No businesses with a name were returned.</p>}
              </CardContent>
            </Card>
          )}
        </div>
      )}

      {['Prospects', 'Field Mode', 'Intelligence', 'Campaigns', 'Messages', 'Follow-ups', 'Team', 'Analytics', 'AI Configuration'].includes(tab) && (
        <div className="space-y-4">
          {tab === 'Prospects' && (
            <>
              <div className="flex flex-col gap-2 md:flex-row">
                <div className="relative flex-1"><Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" /><Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search business, location or category" className={`${inputClass} pl-9`} /></div>
                <Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger className="md:w-48 border-white/10 bg-slate-900 text-white"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="ALL">All statuses</SelectItem>{statuses.map((status) => <SelectItem key={status} value={status}>{status}</SelectItem>)}</SelectContent></Select>
                <Input value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)} placeholder="Category" className={`${inputClass} md:w-48`} />
                <Button type="button" onClick={() => setManualOpen(true)} className="bg-cyan-500 text-slate-950"><Plus className="mr-2 h-4 w-4" />Add prospect</Button>
              </div>
              {manualOpen && <Card className="border-cyan-500/20 bg-slate-900"><CardContent className="grid gap-3 p-4 md:grid-cols-3">
                {(['business_name','category','location','phone','email','website_url'] as const).map((field) => <Input key={field} value={(manual as any)[field]} onChange={(event) => setManual({ ...manual, [field]: event.target.value })} placeholder={field.replace('_', ' ')} className={inputClass} />)}
                <div className="flex gap-2 md:col-span-3"><Button type="button" onClick={() => void saveManual()} disabled={working}>Save</Button><Button type="button" variant="outline" onClick={() => setManualOpen(false)}>Cancel</Button></div>
              </CardContent></Card>}
            </>
          )}
          {tab === 'Prospects' ? (
            <div className="overflow-x-auto rounded-xl border border-white/10 bg-slate-900">
              <table className="w-full text-sm"><thead className="border-b border-white/10 text-left text-slate-400"><tr><th className="p-3">Business</th><th className="p-3">Location</th><th className="p-3">Public contacts / sources</th><th className="p-3">Score</th><th className="p-3">Status</th><th className="p-3">Actions</th></tr></thead><tbody>
                {filtered.map((prospect) => <tr key={prospect.id} className="border-b border-white/5 text-slate-300 last:border-0">
                  <td className="p-3"><p className="font-medium text-white">{prospect.business_name}</p><p className="text-xs text-slate-500">{prospect.category || 'Uncategorised'}</p></td>
                  <td className="p-3">{prospect.location || 'Not recorded'}</td>
                  <td className="min-w-60 p-3">
                    <div className="space-y-1">
                      {prospect.email && <a className="flex items-center gap-1.5 text-cyan-300 hover:underline" href={`mailto:${encodeURIComponent(prospect.email).replace(/%40/gi, '@')}`}><Mail className="h-3.5 w-3.5" />{prospect.email}</a>}
                      {prospect.phone && <a className="flex items-center gap-1.5 text-cyan-300 hover:underline" href={`tel:${prospect.phone.replace(/[^\d+]/g, '')}`}><Phone className="h-3.5 w-3.5" />{prospect.phone}</a>}
                      {prospect.whatsapp && (toWhatsAppUrl(prospect.whatsapp, prospect.country)
                        ? <a className="flex items-center gap-1.5 text-emerald-300 hover:underline" href={toWhatsAppUrl(prospect.whatsapp, prospect.country)!} target="_blank" rel="noopener noreferrer"><MessageCircle className="h-3.5 w-3.5" />WhatsApp: {prospect.whatsapp}</a>
                        : <span className="flex items-center gap-1.5 text-slate-300"><MessageCircle className="h-3.5 w-3.5" />WhatsApp: {prospect.whatsapp}</span>)}
                      {!prospect.email && !prospect.phone && !prospect.whatsapp && <span className="text-xs text-slate-500">No public contact found</span>}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-2">
                      {prospect.prospect_sources?.map((source, index) => {
                        const url = safeSourceUrl(source.source_url);
                        return url ? <a key={`${prospect.id}-source-${index}`} className="text-xs text-slate-500 underline hover:text-cyan-300" href={url} target="_blank" rel="noopener noreferrer">{source.source_name || 'Source'}</a> : null;
                      })}
                      {safeSourceUrl(prospect.website_url) && <a className="text-xs text-slate-500 underline hover:text-cyan-300" href={safeSourceUrl(prospect.website_url)!} target="_blank" rel="noopener noreferrer">Website</a>}
                    </div>
                  </td>
                  <td className="p-3"><span className="font-semibold text-cyan-400">{prospect.opportunity_score}</span></td>
                  <td className="p-3"><Select value={prospect.status} onValueChange={(value) => void changeStatus(prospect, value)}><SelectTrigger className="h-8 w-40 border-white/10 bg-slate-950 text-xs text-white"><SelectValue /></SelectTrigger><SelectContent>{statuses.map((status) => <SelectItem key={status} value={status}>{status}</SelectItem>)}</SelectContent></Select></td>
                  <td className="p-3"><div className="flex gap-2"><Button size="sm" variant="outline" onClick={() => void research(prospect)} disabled={working}>Research</Button><Button size="sm" onClick={() => void message(prospect)} disabled={working}>Message</Button></div></td>
                </tr>)}
                {filtered.length === 0 && <tr><td colSpan={6} className="p-8 text-center text-slate-500">No prospects match these filters.</td></tr>}
              </tbody></table>
            </div>
          ) : tab === 'Field Mode' ? (
            <Card className="border-cyan-500/20 bg-slate-900"><CardHeader><CardTitle className="text-white">Physical business visit</CardTitle></CardHeader><CardContent className="grid gap-3 md:grid-cols-2">
              {(['business_name','category','location','phone','email','website_url'] as const).map((field) => <Input key={field} value={(manual as any)[field]} onChange={(event) => setManual({ ...manual, [field]: event.target.value })} placeholder={field.replace('_', ' ')} className={inputClass} />)}
              <div className="flex flex-col gap-2"><Button type="button" variant="outline" onClick={captureLocation}>Capture location</Button><p className="text-xs text-slate-500">{manual.latitude && manual.longitude ? `${manual.latitude}, ${manual.longitude}` : 'Location not captured'}</p></div>
              <div><label className="mb-1 block text-xs text-slate-400">Business / product photo (permission required)</label><Input type="file" accept="image/*" capture="environment" onChange={(event) => setManual({ ...manual, photo_name: event.target.files?.[0]?.name || '' })} className={inputClass} /><p className="mt-1 text-xs text-slate-500">{manual.photo_name || 'No photo selected'}</p></div>
              <div className="flex gap-2 md:col-span-2"><Button type="button" onClick={() => void saveManual()} disabled={working}>Save offline-safe draft</Button><Button type="button" variant="outline" onClick={() => void synchroniseOfflineDrafts()} disabled={working}>Synchronise drafts</Button></div>
            </CardContent></Card>
          ) : tab === 'Campaigns' ? (
            <div className="space-y-4">
              <div className="flex justify-end"><Button type="button" onClick={() => setCampaignOpen(true)} className="bg-cyan-500 text-slate-950"><Plus className="mr-2 h-4 w-4" />New campaign</Button></div>
              {campaignOpen && <Card className="border-cyan-500/20 bg-slate-900"><CardContent className="grid gap-3 p-4 md:grid-cols-2">
                {(['name','location','category','description'] as const).map((field) => <Input key={field} value={(campaign as any)[field]} onChange={(event) => setCampaign({ ...campaign, [field]: event.target.value })} placeholder={field.replace('_', ' ')} className={`${inputClass} ${field === 'description' ? 'md:col-span-2' : ''}`} />)}
                <Select value={campaign.communication_channel} onValueChange={(value) => setCampaign({ ...campaign, communication_channel: value })}><SelectTrigger className="border-white/10 bg-slate-950 text-white"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="whatsapp">WhatsApp</SelectItem><SelectItem value="email">Email</SelectItem><SelectItem value="sms">SMS</SelectItem></SelectContent></Select>
                <div className="flex gap-2"><Button type="button" onClick={() => void saveCampaign()} disabled={working}>Create</Button><Button type="button" variant="outline" onClick={() => setCampaignOpen(false)}>Cancel</Button></div>
              </CardContent></Card>}
              <div className="grid gap-3 md:grid-cols-2">
                {campaigns.map((item) => <Card key={item.id} className="border-white/10 bg-slate-900"><CardHeader><CardTitle className="text-base text-white">{item.name}</CardTitle></CardHeader><CardContent className="text-sm text-slate-400"><p>{item.location || 'All Zambia'} · {item.category || 'General retail'}</p><p className="mt-2">{item.communication_channel} · {item.status}</p></CardContent></Card>)}
                {campaigns.length === 0 && <Card className="border-white/10 bg-slate-900"><CardContent className="p-6 text-sm text-slate-500">No campaigns created yet.</CardContent></Card>}
              </div>
            </div>
          ) : tab === 'Messages' ? (
            <div className="space-y-3">
              {messages.map((item) => (
                <Card key={item.id} className="border-white/10 bg-slate-900"><CardContent className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2"><div><p className="font-medium text-white">{item.seller_prospects?.business_name || 'Prospect'}</p><p className="text-xs text-slate-500">{item.channel} · {item.status}</p></div><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => void recordConsent(item, true)} disabled={working}>Record consent</Button><Button size="sm" variant="outline" onClick={() => void recordConsent(item, false)} disabled={working}>Record opt-out</Button>{item.status === 'draft' && <Button size="sm" onClick={() => void approveMessage(item)} disabled={working}>Approve</Button>}{item.status === 'approved' && <Button size="sm" onClick={() => void sendMessage(item)} disabled={working}>Send</Button>}</div></div>
                  <Textarea value={messageEdits[item.id] ?? item.body} onChange={(event) => setMessageEdits({ ...messageEdits, [item.id]: event.target.value })} className={`${inputClass} min-h-32`} />
                </CardContent></Card>
              ))}
              {messages.length === 0 && <Card className="border-white/10 bg-slate-900"><CardContent className="p-6 text-sm text-slate-500">Generate a message from the Prospects tab to begin.</CardContent></Card>}
            </div>
          ) : tab === 'Follow-ups' ? (
            <div className="space-y-3">
              {tasks.map((item) => <Card key={item.id} className="border-white/10 bg-slate-900"><CardContent className="flex items-center justify-between gap-3 p-4"><div><p className="font-medium text-white">{item.title}</p><p className="text-sm text-slate-400">{item.seller_prospects?.business_name || 'Prospect'} · due {item.due_at ? new Date(item.due_at).toLocaleString() : 'not set'}</p></div>{item.status !== 'completed' && <Button size="sm" variant="outline" onClick={() => void completeTask(item.id)} disabled={working}>Complete</Button>}</CardContent></Card>)}
              {tasks.length === 0 && <Card className="border-white/10 bg-slate-900"><CardContent className="p-6 text-sm text-slate-500">No follow-up tasks yet.</CardContent></Card>}
            </div>
          ) : tab === 'Analytics' ? (
            <div className="grid gap-3 md:grid-cols-2">
              <Card className="border-white/10 bg-slate-900"><CardHeader><CardTitle className="text-white">Acquisition totals</CardTitle></CardHeader><CardContent className="space-y-2 text-sm text-slate-300"><p>Discovered: {overview.businessesDiscovered || 0}</p><p>Registered: {overview.registered || 0}</p><p>Activated stores: {overview.activatedStores || 0}</p><p>Conversion rate: {overview.conversionRate || 0}%</p></CardContent></Card>
              {campaignReports.map((report) => <Card key={report.campaign.id} className="border-white/10 bg-slate-900"><CardHeader><CardTitle className="text-white">{report.campaign.name}</CardTitle></CardHeader><CardContent className="grid grid-cols-2 gap-2 text-sm text-slate-300"><p>Prospects: {report.discovered}</p><p>Contacted: {report.contacted}</p><p>Interested: {report.interested}</p><p>Registered: {report.registered}</p><p className="col-span-2 text-cyan-400">Conversion: {report.conversion_rate}%</p></CardContent></Card>)}
            </div>
          ) : (
            <Card className="border-white/10 bg-slate-900"><CardHeader><CardTitle className="text-white">{tab}</CardTitle></CardHeader><CardContent className="text-sm text-slate-400">
              {tab === 'Intelligence' && 'Open a prospect and use Research to generate verified facts, evidence, recommendations and an opportunity score.'}
              {tab === 'Team' && 'Assign representatives through the prospect status table. Supported roles: marketing_admin and marketing_representative.'}
              {tab === 'AI Configuration' && 'Set OPENAI_API_KEY, OPENAI_SELLER_MODEL and approved provider secrets in Supabase. Never expose these secrets in web or Android source.'}
            </CardContent></Card>
          )}
        </div>
      )}
    </div>
  );
};

export default AISellerHunterDashboard;

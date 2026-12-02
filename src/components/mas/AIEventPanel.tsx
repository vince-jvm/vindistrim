import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useAppContext, StreamEvent } from '@/contexts/AppContext';
import { supabase } from '@/lib/supabase';
import {
  Zap, Target, AlertCircle, Clock, TrendingUp, Brain, RefreshCw,
  ChevronRight, Filter, Download, Play, Pause, Settings, Check,
  X, ArrowRight, Loader2, Sparkles, Eye, Camera, Video,
  Plus, Trash2, Edit3, Megaphone, Power, PowerOff, Image,
  ExternalLink, DollarSign, BarChart3, AlertTriangle, Calendar,
  Monitor, Activity, Circle, Square, Key
} from 'lucide-react';
import { toast } from '@/components/ui/use-toast';

interface DbAd {
  id: string;
  sponsor_name: string;
  ad_title: string;
  ad_text: string;
  image_url: string;
  cta_url: string;
  cta_text: string;
  background_color: string;
  text_color: string;
  trigger_events: string[];
  duration: number;
  impressions: number;
  clicks: number;
  revenue: number;
  is_active: boolean;
  schedule_start: string | null;
  schedule_end: string | null;
  target_stream_id: string | null;
  priority: number;
  created_at: string;
}

const eventTypes = [
  { type: 'goal', label: 'Goal', color: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30' },
  { type: 'penalty', label: 'Penalty', color: 'bg-orange-500/20 text-orange-400 border-orange-500/30' },
  { type: 'free_kick', label: 'Free Kick', color: 'bg-sky-500/20 text-sky-400 border-sky-500/30' },
  { type: 'yellow_card', label: 'Yellow Card', color: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30' },
  { type: 'red_card', label: 'Red Card', color: 'bg-red-500/20 text-red-400 border-red-500/30' },
  { type: 'substitution', label: 'Substitution', color: 'bg-blue-500/20 text-blue-400 border-blue-500/30' },
  { type: 'half_time', label: 'Half Time', color: 'bg-purple-500/20 text-purple-400 border-purple-500/30' },
  { type: 'full_time', label: 'Full Time', color: 'bg-indigo-500/20 text-indigo-400 border-indigo-500/30' },
  { type: 'corner', label: 'Corner', color: 'bg-teal-500/20 text-teal-400 border-teal-500/30' },
  { type: 'offside', label: 'Offside', color: 'bg-pink-500/20 text-pink-400 border-pink-500/30' },
  { type: 'foul', label: 'Foul', color: 'bg-gray-500/20 text-gray-400 border-gray-500/30' },
  { type: 'var_review', label: 'VAR Review', color: 'bg-rose-500/20 text-rose-400 border-rose-500/30' },
  { type: 'throw_in', label: 'Throw In', color: 'bg-lime-500/20 text-lime-400 border-lime-500/30' },
  { type: 'goal_kick', label: 'Goal Kick', color: 'bg-amber-500/20 text-amber-400 border-amber-500/30' },
];

const allTriggerEvents = [
  { value: 'goal', label: 'Goal', color: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20' },
  { value: 'penalty', label: 'Penalty', color: 'bg-orange-500/15 text-orange-400 border-orange-500/20' },
  { value: 'free_kick', label: 'Free Kick', color: 'bg-sky-500/15 text-sky-400 border-sky-500/20' },
  { value: 'yellow_card', label: 'Yellow Card', color: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/20' },
  { value: 'red_card', label: 'Red Card', color: 'bg-red-500/15 text-red-400 border-red-500/20' },
  { value: 'substitution', label: 'Substitution', color: 'bg-blue-500/15 text-blue-400 border-blue-500/20' },
  { value: 'half_time', label: 'Half Time', color: 'bg-purple-500/15 text-purple-400 border-purple-500/20' },
  { value: 'full_time', label: 'Full Time', color: 'bg-indigo-500/15 text-indigo-400 border-indigo-500/20' },
  { value: 'corner', label: 'Corner', color: 'bg-teal-500/15 text-teal-400 border-teal-500/20' },
  { value: 'var_review', label: 'VAR Review', color: 'bg-rose-500/15 text-rose-400 border-rose-500/20' },
  { value: 'offside', label: 'Offside', color: 'bg-pink-500/15 text-pink-400 border-pink-500/20' },
  { value: 'any', label: 'Any Event', color: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/20' },
];

const gradientOptions = [
  { value: 'from-cyan-500 to-blue-600', label: 'Ocean Blue' },
  { value: 'from-emerald-500 to-green-600', label: 'Emerald' },
  { value: 'from-orange-500 to-red-600', label: 'Sunset' },
  { value: 'from-purple-500 to-pink-600', label: 'Purple Pink' },
  { value: 'from-yellow-500 to-amber-600', label: 'Gold' },
  { value: 'from-red-500 to-rose-600', label: 'Red Rose' },
  { value: 'from-blue-600 to-indigo-700', label: 'Deep Blue' },
  { value: 'from-gray-700 to-gray-900', label: 'Dark' },
];

// ─── API Key Modal Component ───
const ApiKeyModal: React.FC<{
  show: boolean;
  onClose: () => void;
  errorMessage: string;
}> = ({ show, onClose, errorMessage }) => {
  if (!show) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-gray-900 border border-gray-800 rounded-2xl max-w-lg w-full shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-500/15 border border-red-500/25 flex items-center justify-center">
              <Key className="w-5 h-5 text-red-400" />
            </div>
            <h3 className="text-lg font-bold text-white">API Configuration Required</h3>
          </div>
          <button onClick={onClose} className="p-1.5 text-gray-500 hover:text-white"><X className="w-5 h-5" /></button>
        </div>
        <div className="p-6 space-y-4">
          <div className="p-4 rounded-xl bg-red-500/10 border border-red-500/20">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-red-400 mb-1">AI Analysis Error</p>
                <p className="text-xs text-red-400/80 leading-relaxed">{errorMessage}</p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h4 className="text-sm font-semibold text-white">To enable AI-powered event detection, the following is required:</h4>

            <div className="space-y-2">
              <div className="flex items-start gap-3 p-3 rounded-xl bg-gray-800/50 border border-gray-700/50">
                <div className="w-7 h-7 rounded-lg bg-purple-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <span className="text-xs font-bold text-purple-400">1</span>
                </div>
                <div>
                  <p className="text-sm font-medium text-white">Google Gemini API Key</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    The AI vision analysis uses Google Gemini 2.5 Flash. An API key must be configured in the edge function environment variables as <code className="px-1.5 py-0.5 rounded bg-gray-800 text-cyan-400 font-mono text-[10px]">GEMINI_API_KEY</code>.
                  </p>
                  <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 mt-2 text-xs text-cyan-400 hover:text-cyan-300 transition-colors">
                    Get a Gemini API Key <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 rounded-xl bg-gray-800/50 border border-gray-700/50">
                <div className="w-7 h-7 rounded-lg bg-purple-500/20 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <span className="text-xs font-bold text-purple-400">2</span>
                </div>
                <div>
                  <p className="text-sm font-medium text-white">Edge Function Configuration</p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    The <code className="px-1.5 py-0.5 rounded bg-gray-800 text-cyan-400 font-mono text-[10px]">ai-event-detect</code> edge function must have the API key set as an environment variable. Contact the platform administrator to configure this.
                  </p>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/15">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-400 flex-shrink-0 mt-0.5" />
                <p className="text-xs text-amber-400/80 leading-relaxed">
                  <strong>Note:</strong> Manual event triggers and text-based analysis still work. Only the real-time vision AI frame analysis requires the API key. You can continue using manual event triggers in the meantime.
                </p>
              </div>
            </div>
          </div>
        </div>
        <div className="px-6 py-4 border-t border-gray-800/50">
          <button onClick={onClose}
            className="w-full px-4 py-2.5 rounded-xl bg-gray-800 text-white font-medium hover:bg-gray-700 transition-colors">
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};

const AIEventPanel: React.FC = () => {
  const { events, addEvent, liveMediaStream, isStreaming, liveStreamId } = useAppContext();
  const [aiActive, setAiActive] = useState(false);
  const [confidenceThreshold, setConfidenceThreshold] = useState(0.70);
  const [filterType, setFilterType] = useState<string>('all');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [aiDescription, setAiDescription] = useState('');
  const [manualTeam, setManualTeam] = useState('Home');
  const [manualPlayer, setManualPlayer] = useState('');
  const [manualMinute, setManualMinute] = useState(45);
  const [sportType, setSportType] = useState('football');
  const [analysisInterval, setAnalysisInterval] = useState(10);
  const [frameCount, setFrameCount] = useState(0);
  const [lastAnalysisTime, setLastAnalysisTime] = useState<string | null>(null);
  const [analysisLog, setAnalysisLog] = useState<string[]>([]);

  // Ads state
  const [ads, setAds] = useState<DbAd[]>([]);
  const [loadingAds, setLoadingAds] = useState(true);
  const [showAdForm, setShowAdForm] = useState(false);
  const [editingAd, setEditingAd] = useState<DbAd | null>(null);
  const [savingAd, setSavingAd] = useState(false);
  const [deletingAdId, setDeletingAdId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'detection' | 'ads' | 'log'>('detection');

  // API key modal
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [apiKeyError, setApiKeyError] = useState('');

  // Ad form state
  const [formSponsor, setFormSponsor] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formText, setFormText] = useState('');
  const [formImageUrl, setFormImageUrl] = useState('');
  const [formCtaUrl, setFormCtaUrl] = useState('');
  const [formCtaText, setFormCtaText] = useState('Learn More');
  const [formBgColor, setFormBgColor] = useState('from-cyan-500 to-blue-600');
  const [formTriggers, setFormTriggers] = useState<string[]>(['goal']);
  const [formDuration, setFormDuration] = useState(15);
  const [formActive, setFormActive] = useState(true);
  const [formPriority, setFormPriority] = useState(1);
  const [formScheduleStart, setFormScheduleStart] = useState('');
  const [formScheduleEnd, setFormScheduleEnd] = useState('');

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const filteredEvents = filterType === 'all'
    ? events
    : events.filter(e => e.event_type === filterType);

  // ─── Fetch Ads — Direct table query ───
  const fetchAds = useCallback(async () => {
    setLoadingAds(true);
    try {
      const { data, error } = await supabase
        .from('advertisements')
        .select('*')
        .order('priority', { ascending: false });

      if (error) throw error;
      setAds(data || []);
    } catch (err: any) {
      console.error('Failed to fetch ads:', err);
    }
    setLoadingAds(false);
  }, []);

  useEffect(() => { fetchAds(); }, [fetchAds]);

  // ─── Create / Update Ad — Direct table operations ───
  const handleSaveAd = async () => {
    if (!formSponsor.trim()) { toast({ title: 'Error', description: 'Sponsor name is required' }); return; }
    if (!formTitle.trim()) { toast({ title: 'Error', description: 'Ad title is required' }); return; }
    if (formTriggers.length === 0) { toast({ title: 'Error', description: 'Select at least one trigger event' }); return; }

    setSavingAd(true);
    const adData = {
      sponsor_name: formSponsor.trim(),
      ad_title: formTitle.trim(),
      ad_text: formText.trim(),
      image_url: formImageUrl.trim(),
      cta_url: formCtaUrl.trim(),
      cta_text: formCtaText.trim(),
      background_color: formBgColor,
      trigger_events: formTriggers,
      duration: formDuration,
      is_active: formActive,
      priority: formPriority,
      schedule_start: formScheduleStart || null,
      schedule_end: formScheduleEnd || null,
    };

    try {
      if (editingAd) {
        const { error } = await supabase
          .from('advertisements')
          .update(adData)
          .eq('id', editingAd.id);
        if (error) throw error;
        toast({ title: 'Ad Updated', description: `${formSponsor} campaign updated` });
      } else {
        const { error } = await supabase
          .from('advertisements')
          .insert(adData);
        if (error) throw error;
        toast({ title: 'Ad Created', description: `${formSponsor} campaign created` });
      }
      fetchAds();
      resetAdForm();
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to save ad' });
    }
    setSavingAd(false);
  };

  // ─── Delete Ad — Direct table delete ───
  const handleDeleteAd = async (ad: DbAd) => {
    setDeletingAdId(ad.id);
    try {
      const { error } = await supabase
        .from('advertisements')
        .delete()
        .eq('id', ad.id);
      if (error) throw error;
      toast({ title: 'Ad Deleted', description: `${ad.sponsor_name} removed` });
      setAds(prev => prev.filter(a => a.id !== ad.id));
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to delete ad' });
    }
    setDeletingAdId(null);
  };

  // ─── Toggle Ad — Direct table update ───
  const handleToggleAd = async (ad: DbAd) => {
    try {
      const { error } = await supabase
        .from('advertisements')
        .update({ is_active: !ad.is_active })
        .eq('id', ad.id);
      if (error) throw error;
      setAds(prev => prev.map(a => a.id === ad.id ? { ...a, is_active: !a.is_active } : a));
      toast({ title: ad.is_active ? 'Ad Paused' : 'Ad Activated', description: ad.sponsor_name });
    } catch {}
  };

  const startEditAd = (ad: DbAd) => {
    setEditingAd(ad);
    setFormSponsor(ad.sponsor_name);
    setFormTitle(ad.ad_title || '');
    setFormText(ad.ad_text || '');
    setFormImageUrl(ad.image_url || '');
    setFormCtaUrl(ad.cta_url || '');
    setFormCtaText(ad.cta_text || 'Learn More');
    setFormBgColor(ad.background_color || 'from-cyan-500 to-blue-600');
    setFormTriggers(ad.trigger_events || ['goal']);
    setFormDuration(ad.duration);
    setFormActive(ad.is_active);
    setFormPriority(ad.priority || 1);
    setFormScheduleStart(ad.schedule_start || '');
    setFormScheduleEnd(ad.schedule_end || '');
    setShowAdForm(true);
  };

  const resetAdForm = () => {
    setShowAdForm(false);
    setEditingAd(null);
    setFormSponsor(''); setFormTitle(''); setFormText(''); setFormImageUrl('');
    setFormCtaUrl(''); setFormCtaText('Learn More'); setFormBgColor('from-cyan-500 to-blue-600');
    setFormTriggers(['goal']); setFormDuration(15); setFormActive(true); setFormPriority(1);
    setFormScheduleStart(''); setFormScheduleEnd('');
  };

  const toggleTrigger = (trigger: string) => {
    if (trigger === 'any') { setFormTriggers(['any']); return; }
    setFormTriggers(prev => {
      const filtered = prev.filter(t => t !== 'any');
      return filtered.includes(trigger) ? filtered.filter(t => t !== trigger) : [...filtered, trigger];
    });
  };

  // ─── Capture Frame from Video ───
  const captureFrame = useCallback((): string | null => {
    if (!videoRef.current || !canvasRef.current) return null;
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (video.videoWidth === 0 || video.videoHeight === 0) return null;

    canvas.width = Math.min(video.videoWidth, 1280);
    canvas.height = Math.min(video.videoHeight, 720);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.7);
  }, []);

  // ─── Analyze Frame with AI (edge function — may need API key) ───
  const analyzeFrame = useCallback(async () => {
    if (!aiActive || isAnalyzing) return;

    const frame = captureFrame();
    if (!frame) {
      addLog('No video frame available to capture');
      return;
    }

    setIsAnalyzing(true);
    setFrameCount(prev => prev + 1);
    addLog(`Analyzing frame #${frameCount + 1}...`);

    try {
      const { data, error } = await supabase.functions.invoke('ai-event-detect', {
        body: {
          action: 'analyze-frame',
          frame_base64: frame,
          streamId: liveStreamId || 'current',
          sport_type: sportType,
          confidence_threshold: confidenceThreshold,
        },
      });

      if (error) {
        const errMsg = error.message || 'Unknown error';
        if (errMsg.includes('non-2xx') || errMsg.includes('fetch failed') || errMsg.includes('Authorization')) {
          setApiKeyError(`AI analysis failed: ${errMsg}. This typically means the AI API key is not configured or the edge function encountered an error.`);
          setShowApiKeyModal(true);
          setAiActive(false);
          addLog('AI analysis failed — API key may not be configured');
        }
        throw error;
      }

      setLastAnalysisTime(new Date().toLocaleTimeString());

      if (data?.events?.length > 0) {
        data.events.forEach((evt: any) => {
          addEvent({
            id: Date.now().toString() + Math.random(),
            event_type: evt.event_type || 'foul',
            team: evt.team || 'Unknown',
            player_name: evt.player_name || '',
            minute: evt.minute || manualMinute,
            confidence: evt.confidence || 0.9,
            timestamp: new Date().toISOString(),
            ai_detected: true,
          });
        });

        const eventNames = data.events.map((e: any) => e.event_type).join(', ');
        addLog(`Detected: ${eventNames} (${data.triggeredAds?.length || 0} ads triggered)`);
        toast({ title: `${data.events.length} Event(s) Detected`, description: `AI Vision: ${eventNames}` });
      } else {
        addLog('No events detected in this frame');
      }
    } catch (err: any) {
      addLog(`Error: ${err.message || 'Analysis failed'}`);
    }
    setIsAnalyzing(false);
  }, [aiActive, isAnalyzing, captureFrame, liveStreamId, sportType, confidenceThreshold, frameCount, manualMinute, addEvent]);

  // ─── Auto-analysis interval ───
  useEffect(() => {
    if (aiActive && isStreaming && liveMediaStream) {
      if (videoRef.current && liveMediaStream) {
        videoRef.current.srcObject = liveMediaStream;
        videoRef.current.muted = true;
        videoRef.current.play().catch(() => {});
      }

      intervalRef.current = setInterval(() => {
        analyzeFrame();
      }, analysisInterval * 1000);

      addLog(`AI Vision started — analyzing every ${analysisInterval}s`);

      return () => {
        if (intervalRef.current) clearInterval(intervalRef.current);
      };
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }
  }, [aiActive, isStreaming, liveMediaStream, analysisInterval]);

  const addLog = (msg: string) => {
    const time = new Date().toLocaleTimeString();
    setAnalysisLog(prev => [`[${time}] ${msg}`, ...prev].slice(0, 100));
  };

  // ─── Text-based AI Analysis (edge function) ───
  const handleAIAnalysis = async () => {
    if (!aiDescription.trim()) {
      toast({ title: 'Enter a description', description: 'Describe what happened in the match for AI analysis' });
      return;
    }
    setIsAnalyzing(true);
    try {
      const { data, error } = await supabase.functions.invoke('ai-event-detect', {
        body: { description: aiDescription, streamId: liveStreamId || 'current' },
      });
      if (error) {
        const errMsg = error.message || 'Unknown error';
        if (errMsg.includes('non-2xx') || errMsg.includes('fetch failed') || errMsg.includes('Authorization')) {
          setApiKeyError(`AI text analysis failed: ${errMsg}. The edge function may need an API key or is not responding.`);
          setShowApiKeyModal(true);
        }
        throw error;
      }
      if (data?.events?.length > 0) {
        data.events.forEach((evt: any) => {
          addEvent({
            id: Date.now().toString() + Math.random(),
            event_type: evt.event_type || 'foul',
            team: evt.team || 'Unknown',
            player_name: evt.player_name || '',
            minute: evt.minute || manualMinute,
            confidence: evt.confidence || 0.9,
            timestamp: new Date().toISOString(),
            ai_detected: true,
          });
        });
        toast({ title: `${data.events.length} Events Detected`, description: 'AI successfully analyzed the match description' });
      } else {
        toast({ title: 'No Events Detected', description: 'AI could not detect any events from the description' });
      }
    } catch (err: any) {
      toast({ title: 'Analysis Failed', description: err.message || 'Could not connect to AI service' });
    }
    setIsAnalyzing(false);
    setAiDescription('');
  };

  const handleManualEvent = (type: string) => {
    addEvent({
      id: Date.now().toString(),
      event_type: type,
      team: manualTeam,
      player_name: manualPlayer,
      minute: manualMinute,
      confidence: 1.0,
      timestamp: new Date().toISOString(),
      ai_detected: false,
    });
  };

  const getEventStyle = (type: string) => eventTypes.find(e => e.type === type) || eventTypes[10];
  const eventColor = (evt: string) => allTriggerEvents.find(e => e.value === evt)?.color || 'bg-gray-500/15 text-gray-400 border-gray-500/20';

  const eventCounts = events.reduce((acc, e) => {
    acc[e.event_type] = (acc[e.event_type] || 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const activeAds = ads.filter(a => a.is_active);
  const totalImpressions = ads.reduce((s, a) => s + (a.impressions || 0), 0);
  const totalClicks = ads.reduce((s, a) => s + (a.clicks || 0), 0);

  return (
    <div className="min-h-screen bg-gray-950 pt-20 pb-8 px-4 lg:px-6">
      {/* Hidden video & canvas for frame capture */}
      <video ref={videoRef} className="hidden" autoPlay muted playsInline />
      <canvas ref={canvasRef} className="hidden" />

      {/* API Key Modal */}
      <ApiKeyModal show={showApiKeyModal} onClose={() => setShowApiKeyModal(false)} errorMessage={apiKeyError} />

      <div className="max-w-[1920px] mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="text-2xl font-bold text-white flex items-center gap-3">
              <Brain className="w-7 h-7 text-cyan-400" />
              AI Event Detection
            </h1>
            <p className="text-sm text-gray-400 mt-1">Real-time vision AI match analysis powered by Gemini 2.5 Flash</p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => { resetAdForm(); setShowAdForm(true); }}
              className="flex items-center gap-2 px-4 py-2 rounded-lg bg-gradient-to-r from-purple-500 to-pink-600 text-white font-medium text-sm hover:shadow-lg transition-all"
            >
              <Plus className="w-4 h-4" /> Create Ad
            </button>
            <button
              onClick={() => {
                setAiActive(!aiActive);
                if (!aiActive) addLog('AI Vision Detection activated');
                else addLog('AI Vision Detection paused');
              }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium text-sm transition-all ${
                aiActive
                  ? 'bg-emerald-500/15 border border-emerald-500/30 text-emerald-400'
                  : 'bg-gray-800 border border-gray-700 text-gray-400'
              }`}
            >
              {aiActive ? <><Zap className="w-4 h-4" /> AI Active</> : <><Pause className="w-4 h-4" /> AI Paused</>}
            </button>
          </div>
        </div>

        {/* AI Status Banner */}
        <div className={`p-4 rounded-2xl mb-6 border ${aiActive && isStreaming ? 'bg-gradient-to-r from-emerald-500/5 to-cyan-500/5 border-emerald-500/20' : 'bg-gradient-to-r from-gray-800/30 to-gray-900/30 border-gray-800/30'}`}>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${aiActive && isStreaming ? 'bg-emerald-500/20' : 'bg-gray-800/50'}`}>
                <Eye className={`w-5 h-5 ${aiActive && isStreaming ? 'text-emerald-400' : 'text-gray-500'}`} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-white">Vision AI Engine</span>
                  {aiActive && isStreaming && <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />}
                </div>
                <p className="text-xs text-gray-500">
                  {aiActive && isStreaming
                    ? `Analyzing frames every ${analysisInterval}s — ${frameCount} frames processed`
                    : aiActive && !isStreaming
                      ? 'Waiting for live stream to start...'
                      : 'Paused — Enable to start real-time detection'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-xs text-gray-500">
              <span>Model: <span className="text-cyan-400 font-medium">Gemini 2.5 Flash</span></span>
              <span>Threshold: <span className="text-cyan-400 font-medium">{(confidenceThreshold * 100).toFixed(0)}%</span></span>
              {lastAnalysisTime && <span>Last: <span className="text-gray-300">{lastAnalysisTime}</span></span>}
              {isAnalyzing && <Loader2 className="w-4 h-4 text-cyan-400 animate-spin" />}
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex items-center gap-1 p-1 rounded-xl bg-gray-900/80 border border-gray-800/50 mb-6 max-w-md">
          {[
            { key: 'detection' as const, label: 'Detection', icon: <Brain className="w-3.5 h-3.5" /> },
            { key: 'ads' as const, label: `Ads (${ads.length})`, icon: <Megaphone className="w-3.5 h-3.5" /> },
            { key: 'log' as const, label: 'Log', icon: <Activity className="w-3.5 h-3.5" /> },
          ].map(tab => (
            <button key={tab.key} onClick={() => setActiveTab(tab.key)}
              className={`flex-1 flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === tab.key ? 'bg-gray-800 text-white' : 'text-gray-500 hover:text-gray-300'
              }`}>
              {tab.icon} {tab.label}
            </button>
          ))}
        </div>

        {/* ═══════════════ DETECTION TAB ═══════════════ */}
        {activeTab === 'detection' && (
          <div className="grid lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              {/* AI Text Analysis */}
              <div className="p-5 rounded-2xl bg-gradient-to-r from-cyan-500/5 to-blue-500/5 border border-cyan-500/20">
                <div className="flex items-center gap-2 mb-3">
                  <Sparkles className="w-5 h-5 text-cyan-400" />
                  <h3 className="text-sm font-semibold text-white">Text-Based AI Analysis</h3>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-gray-800 text-gray-400">Fallback</span>
                </div>
                <div className="flex gap-3">
                  <textarea value={aiDescription} onChange={(e) => setAiDescription(e.target.value)}
                    placeholder="Describe what's happening... e.g., 'Saka receives the ball, cuts inside and scores from 20 yards in the 52nd minute'"
                    className="flex-1 px-4 py-3 rounded-xl bg-gray-900/80 border border-gray-800/50 text-white placeholder-gray-500 text-sm resize-none focus:outline-none focus:border-cyan-500/50 min-h-[80px]" />
                  <button onClick={handleAIAnalysis} disabled={isAnalyzing}
                    className="self-end px-5 py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white font-semibold text-sm hover:shadow-lg hover:shadow-cyan-500/25 transition-all disabled:opacity-50 flex items-center gap-2">
                    {isAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Brain className="w-4 h-4" />}
                    {isAnalyzing ? 'Analyzing...' : 'Analyze'}
                  </button>
                </div>
              </div>

              {/* Manual Analyze Frame Button */}
              {isStreaming && (
                <button onClick={analyzeFrame} disabled={isAnalyzing}
                  className="w-full flex items-center justify-center gap-3 px-5 py-3 rounded-xl bg-gradient-to-r from-emerald-500/10 to-cyan-500/10 border border-emerald-500/20 text-emerald-400 font-semibold text-sm hover:bg-emerald-500/15 transition-all disabled:opacity-50">
                  {isAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                  {isAnalyzing ? 'Analyzing Frame...' : 'Capture & Analyze Current Frame'}
                </button>
              )}

              {/* Event Stats */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {['goal', 'yellow_card', 'red_card', 'penalty', 'foul'].map(type => {
                  const style = getEventStyle(type);
                  return (
                    <div key={type} className={`p-3 rounded-xl border ${style.color}`}>
                      <div className="text-2xl font-bold">{eventCounts[type] || 0}</div>
                      <div className="text-xs opacity-80">{style.label}s</div>
                    </div>
                  );
                })}
              </div>

              {/* Filter */}
              <div className="flex items-center gap-2 flex-wrap">
                <Filter className="w-4 h-4 text-gray-500" />
                <button onClick={() => setFilterType('all')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${filterType === 'all' ? 'bg-cyan-500/15 text-cyan-400' : 'bg-gray-800 text-gray-400 hover:text-white'}`}>
                  All Events
                </button>
                {eventTypes.slice(0, 8).map(et => (
                  <button key={et.type} onClick={() => setFilterType(et.type)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${filterType === et.type ? 'bg-cyan-500/15 text-cyan-400' : 'bg-gray-800 text-gray-400 hover:text-white'}`}>
                    {et.label}
                  </button>
                ))}
              </div>

              {/* Event Timeline */}
              <div className="space-y-3">
                {filteredEvents.map((event, i) => {
                  const style = getEventStyle(event.event_type);
                  return (
                    <div key={event.id + i}
                      className="flex items-center gap-4 p-4 rounded-xl bg-gray-900/60 border border-gray-800/50 hover:border-gray-700/50 transition-all">
                      <div className={`w-12 h-12 rounded-xl flex items-center justify-center text-lg font-bold border ${style.color}`}>
                        {event.minute}'
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-white font-semibold">
                            {event.event_type.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                          </span>
                          {event.ai_detected && (
                            <span className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-cyan-500/15 text-cyan-400 border border-cyan-500/20">
                              <Zap className="w-2.5 h-2.5" /> AI Vision
                            </span>
                          )}
                          {!event.ai_detected && (
                            <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-gray-700 text-gray-300">Manual</span>
                          )}
                        </div>
                        <div className="text-sm text-gray-400 mt-0.5">
                          {event.team}{event.player_name && ` — ${event.player_name}`}
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <div className="text-sm font-mono text-gray-300">{(event.confidence * 100).toFixed(0)}%</div>
                        <div className="text-xs text-gray-500">confidence</div>
                      </div>
                      <div className="h-2 w-16 rounded-full bg-gray-800 overflow-hidden flex-shrink-0">
                        <div className={`h-full rounded-full transition-all ${
                          event.confidence > 0.95 ? 'bg-emerald-500' :
                          event.confidence > 0.85 ? 'bg-cyan-500' :
                          event.confidence > 0.7 ? 'bg-yellow-500' : 'bg-red-500'
                        }`} style={{ width: `${event.confidence * 100}%` }} />
                      </div>
                    </div>
                  );
                })}
                {filteredEvents.length === 0 && (
                  <div className="text-center py-12 text-gray-500">
                    <Target className="w-12 h-12 mx-auto mb-3 opacity-50" />
                    <p>No events detected yet</p>
                    <p className="text-sm mt-1">Events will appear here as the AI detects them</p>
                  </div>
                )}
              </div>
            </div>

            {/* Right Panel */}
            <div className="space-y-6">
              {/* AI Vision Config */}
              <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                <h3 className="text-sm font-semibold text-gray-400 mb-4 uppercase tracking-wider flex items-center gap-2">
                  <Settings className="w-4 h-4" /> AI Vision Configuration
                </h3>
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Sport Type</label>
                    <select value={sportType} onChange={(e) => setSportType(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500">
                      <option value="football">Football / Soccer</option>
                      <option value="basketball">Basketball</option>
                      <option value="tennis">Tennis</option>
                      <option value="cricket">Cricket</option>
                      <option value="rugby">Rugby</option>
                      <option value="hockey">Hockey</option>
                      <option value="church">Church Service</option>
                    </select>
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm text-gray-400">Confidence Threshold</span>
                      <span className="text-sm font-mono text-cyan-400">{(confidenceThreshold * 100).toFixed(0)}%</span>
                    </div>
                    <input type="range" min={30} max={99} value={confidenceThreshold * 100}
                      onChange={(e) => setConfidenceThreshold(Number(e.target.value) / 100)} className="w-full accent-cyan-500" />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm text-gray-400">Analysis Interval</span>
                      <span className="text-sm font-mono text-cyan-400">{analysisInterval}s</span>
                    </div>
                    <input type="range" min={5} max={60} value={analysisInterval}
                      onChange={(e) => setAnalysisInterval(Number(e.target.value))} className="w-full accent-cyan-500" />
                    <div className="flex justify-between text-[10px] text-gray-600"><span>5s (fast)</span><span>60s (slow)</span></div>
                  </div>
                  <div className="p-3 rounded-xl bg-cyan-500/5 border border-cyan-500/20">
                    <div className="flex items-center gap-2 mb-1">
                      <Brain className="w-4 h-4 text-cyan-400" />
                      <span className="text-xs font-semibold text-cyan-400">AI Model</span>
                    </div>
                    <span className="text-xs text-gray-400">Google Gemini 2.5 Flash — Vision + Text Analysis</span>
                    <div className="text-[10px] text-gray-600 mt-1">via API Gateway (OpenAI-compatible)</div>
                  </div>
                </div>
              </div>

              {/* Manual Event Trigger */}
              <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                <h3 className="text-sm font-semibold text-gray-400 mb-4 uppercase tracking-wider">Manual Event Trigger</h3>
                <div className="space-y-3 mb-4">
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Team</label>
                    <input type="text" value={manualTeam} onChange={(e) => setManualTeam(e.target.value)}
                      placeholder="Team name" className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-cyan-500" />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Player</label>
                    <input type="text" value={manualPlayer} onChange={(e) => setManualPlayer(e.target.value)}
                      placeholder="Player name" className="w-full px-3 py-2 rounded-lg bg-gray-800 border border-gray-700 text-white text-sm placeholder-gray-500 focus:outline-none focus:border-cyan-500" />
                  </div>
                  <div>
                    <label className="block text-xs text-gray-500 mb-1">Minute: {manualMinute}'</label>
                    <input type="range" min={0} max={120} value={manualMinute}
                      onChange={(e) => setManualMinute(Number(e.target.value))} className="w-full accent-cyan-500" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {eventTypes.slice(0, 8).map(et => (
                    <button key={et.type} onClick={() => handleManualEvent(et.type)}
                      className={`flex items-center gap-2 p-2.5 rounded-lg border text-xs font-medium transition-all hover:scale-[1.02] ${et.color}`}>
                      {et.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ═══════════════ ADS TAB ═══════════════ */}
        {activeTab === 'ads' && (
          <div className="space-y-6">
            {/* Ads Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { label: 'Active Ads', value: `${activeAds.length}/${ads.length}`, icon: <Zap className="w-5 h-5" />, color: 'text-emerald-400' },
                { label: 'Total Impressions', value: totalImpressions.toLocaleString(), icon: <Eye className="w-5 h-5" />, color: 'text-cyan-400' },
                { label: 'Total Clicks', value: totalClicks.toLocaleString(), icon: <TrendingUp className="w-5 h-5" />, color: 'text-blue-400' },
                { label: 'CTR', value: totalImpressions > 0 ? `${((totalClicks / totalImpressions) * 100).toFixed(1)}%` : '0%', icon: <BarChart3 className="w-5 h-5" />, color: 'text-purple-400' },
              ].map((stat, i) => (
                <div key={i} className="p-4 rounded-2xl bg-gray-900/80 border border-gray-800/50">
                  <div className={`mb-2 ${stat.color}`}>{stat.icon}</div>
                  <div className="text-2xl font-bold text-white">{stat.value}</div>
                  <div className="text-xs text-gray-500 mt-1">{stat.label}</div>
                </div>
              ))}
            </div>

            {/* AI Event-to-Ad Trigger Map */}
            <div className="p-5 rounded-2xl bg-gray-900/80 border border-gray-800/50">
              <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
                <Target className="w-4 h-4 text-cyan-400" /> AI Event-to-Ad Trigger Map
              </h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
                {allTriggerEvents.filter(e => e.value !== 'any').map(evt => {
                  const adsForEvent = ads.filter(a => a.is_active && ((a.trigger_events || []).includes(evt.value) || (a.trigger_events || []).includes('any')));
                  return (
                    <div key={evt.value} className={`p-4 rounded-xl border ${evt.color}`}>
                      <div className="text-sm font-semibold mb-1">{evt.label}</div>
                      <div className="text-2xl font-bold">{adsForEvent.length}</div>
                      <div className="text-xs opacity-70 mt-0.5">ads in loop</div>
                      <div className="mt-2 space-y-0.5">
                        {adsForEvent.slice(0, 3).map(a => (
                          <div key={a.id} className="text-[10px] opacity-80 truncate">{a.sponsor_name}</div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Ads Grid */}
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">All Ad Campaigns ({ads.length})</h3>
              <button onClick={fetchAds} className="flex items-center gap-1 text-xs text-gray-500 hover:text-white transition-colors">
                <RefreshCw className={`w-3 h-3 ${loadingAds ? 'animate-spin' : ''}`} /> Refresh
              </button>
            </div>

            {loadingAds ? (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div key={i} className="p-5 rounded-2xl bg-gray-900/50 border border-gray-800/50 animate-pulse">
                    <div className="h-16 bg-gray-800 rounded-xl mb-3" />
                    <div className="h-4 bg-gray-800 rounded w-3/4 mb-2" />
                    <div className="h-3 bg-gray-800 rounded w-1/2" />
                  </div>
                ))}
              </div>
            ) : ads.length === 0 ? (
              <div className="text-center py-16 rounded-2xl bg-gray-900/30 border border-gray-800/30">
                <Megaphone className="w-12 h-12 text-gray-600 mx-auto mb-3" />
                <h4 className="text-lg font-semibold text-gray-300 mb-2">No Ads Created</h4>
                <p className="text-sm text-gray-500 mb-4">Create your first ad campaign to trigger during match events</p>
                <button onClick={() => { resetAdForm(); setShowAdForm(true); }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-500 to-pink-600 text-white text-sm font-semibold hover:shadow-lg transition-all">
                  <Plus className="w-4 h-4" /> Create First Ad
                </button>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {ads.map(ad => (
                  <div key={ad.id} className={`rounded-2xl border transition-all hover:-translate-y-0.5 overflow-hidden ${
                    ad.is_active ? 'bg-gray-900/80 border-gray-800/50 hover:border-cyan-500/30' : 'bg-gray-900/40 border-gray-800/30 opacity-60'
                  }`}>
                    <div className={`h-16 bg-gradient-to-r ${ad.background_color || 'from-cyan-500 to-blue-600'} flex items-center justify-center relative overflow-hidden`}>
                      {ad.image_url ? (
                        <img src={ad.image_url} alt={ad.sponsor_name} className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                      ) : (
                        <span className="text-lg font-black text-white/90 tracking-wider">{ad.sponsor_name}</span>
                      )}
                      <div className="absolute top-2 right-2 px-2 py-0.5 rounded bg-black/40 text-[10px] font-bold text-white">{ad.duration}s</div>
                      {ad.is_active && <div className="absolute top-2 left-2 w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />}
                    </div>
                    <div className="p-4">
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="text-sm font-bold text-white truncate">{ad.ad_title || ad.sponsor_name}</h3>
                        <button onClick={() => handleToggleAd(ad)}
                          className={`w-9 h-5 rounded-full relative transition-colors flex-shrink-0 ${ad.is_active ? 'bg-emerald-500' : 'bg-gray-700'}`}>
                          <span className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all ${ad.is_active ? 'left-[18px]' : 'left-0.5'}`} />
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1 mb-3">
                        {(ad.trigger_events || []).slice(0, 3).map(evt => (
                          <span key={evt} className={`px-2 py-0.5 rounded text-[10px] font-medium border ${eventColor(evt)}`}>
                            {allTriggerEvents.find(e => e.value === evt)?.label || evt}
                          </span>
                        ))}
                        {(ad.trigger_events || []).length > 3 && (
                          <span className="px-2 py-0.5 rounded text-[10px] font-medium bg-gray-800 text-gray-400">+{(ad.trigger_events || []).length - 3}</span>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-1.5 mb-3">
                        <div className="p-1.5 rounded bg-gray-800/50 text-center">
                          <div className="text-[10px] text-gray-500">Views</div>
                          <div className="text-xs font-bold text-white">{(ad.impressions || 0).toLocaleString()}</div>
                        </div>
                        <div className="p-1.5 rounded bg-gray-800/50 text-center">
                          <div className="text-[10px] text-gray-500">Clicks</div>
                          <div className="text-xs font-bold text-white">{(ad.clicks || 0).toLocaleString()}</div>
                        </div>
                        <div className="p-1.5 rounded bg-gray-800/50 text-center">
                          <div className="text-[10px] text-gray-500">Priority</div>
                          <div className="text-xs font-bold text-cyan-400">{ad.priority || 1}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button onClick={() => startEditAd(ad)}
                          className="flex-1 flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-gray-800 text-gray-300 text-xs font-medium hover:bg-gray-700 transition-colors">
                          <Edit3 className="w-3 h-3" /> Edit
                        </button>
                        <button onClick={() => handleDeleteAd(ad)} disabled={deletingAdId === ad.id}
                          className="flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-red-500/10 text-red-400 text-xs font-medium hover:bg-red-500/20 transition-colors border border-red-500/20 disabled:opacity-50">
                          {deletingAdId === ad.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Trash2 className="w-3 h-3" />}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ═══════════════ LOG TAB ═══════════════ */}
        {activeTab === 'log' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-gray-400 uppercase tracking-wider">AI Analysis Log</h3>
              <button onClick={() => setAnalysisLog([])} className="text-xs text-gray-500 hover:text-white transition-colors">Clear</button>
            </div>
            <div className="rounded-2xl bg-gray-900/80 border border-gray-800/50 p-4 max-h-[600px] overflow-y-auto font-mono text-xs space-y-1">
              {analysisLog.length === 0 ? (
                <div className="text-center py-8 text-gray-600">
                  <Monitor className="w-8 h-8 mx-auto mb-2 opacity-50" />
                  <p>No log entries yet</p>
                  <p className="text-[10px] mt-1">Enable AI detection to see analysis logs</p>
                </div>
              ) : (
                analysisLog.map((log, i) => (
                  <div key={i} className={`py-1 px-2 rounded ${
                    log.includes('Detected') ? 'bg-emerald-500/10 text-emerald-400' :
                    log.includes('Error') ? 'bg-red-500/10 text-red-400' :
                    log.includes('started') || log.includes('activated') ? 'bg-cyan-500/10 text-cyan-400' :
                    'text-gray-500'
                  }`}>
                    {log}
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* ═══════════════ CREATE/EDIT AD MODAL ═══════════════ */}
      {showAdForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-gray-900 border border-gray-800 rounded-2xl max-w-2xl w-full mx-4 shadow-2xl max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800/50 flex-shrink-0">
              <h3 className="text-lg font-bold text-white">{editingAd ? 'Edit Ad Campaign' : 'Create Ad Campaign'}</h3>
              <button onClick={resetAdForm} className="p-1.5 text-gray-500 hover:text-white"><X className="w-5 h-5" /></button>
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Preview */}
              <div className="rounded-xl overflow-hidden border border-gray-700/50">
                <div className="bg-black/85 p-6 flex items-center justify-center">
                  <div className="text-center space-y-3 max-w-md">
                    <div className="px-3 py-1 rounded-full bg-yellow-500/20 border border-yellow-500/40 inline-block">
                      <span className="text-xs font-bold text-yellow-400 tracking-wider">SPONSORED</span>
                    </div>
                    <div className={`w-24 h-24 mx-auto rounded-2xl bg-gradient-to-br ${formBgColor} flex items-center justify-center shadow-xl overflow-hidden`}>
                      {formImageUrl ? (
                        <img src={formImageUrl} alt="Ad" className="w-full h-full object-cover" onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }} />
                      ) : (
                        <span className="text-lg font-black text-white tracking-wider">{formSponsor || 'BRAND'}</span>
                      )}
                    </div>
                    <div>
                      <p className="text-white text-base font-bold">{formTitle || 'Your Ad Title'}</p>
                      {formText && <p className="text-gray-400 text-xs mt-1">{formText}</p>}
                    </div>
                  </div>
                </div>
              </div>

              {/* Sponsor & Title */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1.5">Sponsor Name *</label>
                  <input type="text" value={formSponsor} onChange={(e) => setFormSponsor(e.target.value)}
                    placeholder="e.g., Nike, Adidas..." className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-cyan-500" />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1.5">Ad Title *</label>
                  <input type="text" value={formTitle} onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="e.g., Just Do It" className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-cyan-500" />
                </div>
              </div>

              {/* Ad Text */}
              <div>
                <label className="block text-sm text-gray-400 mb-1.5">Ad Text</label>
                <textarea value={formText} onChange={(e) => setFormText(e.target.value)}
                  placeholder="Short description or tagline..." rows={2}
                  className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-cyan-500 resize-none" />
              </div>

              {/* Image & CTA */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1.5">Image URL</label>
                  <input type="text" value={formImageUrl} onChange={(e) => setFormImageUrl(e.target.value)}
                    placeholder="https://..." className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-cyan-500" />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1.5">CTA Link</label>
                  <input type="text" value={formCtaUrl} onChange={(e) => setFormCtaUrl(e.target.value)}
                    placeholder="https://sponsor.com" className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-cyan-500" />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1.5">CTA Button Text</label>
                  <input type="text" value={formCtaText} onChange={(e) => setFormCtaText(e.target.value)}
                    placeholder="Learn More" className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-cyan-500" />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1.5">Background Style</label>
                  <div className="flex flex-wrap gap-1.5">
                    {gradientOptions.map(g => (
                      <button key={g.value} onClick={() => setFormBgColor(g.value)}
                        className={`w-8 h-8 rounded-lg bg-gradient-to-br ${g.value} border-2 transition-all ${formBgColor === g.value ? 'border-white scale-110' : 'border-transparent hover:border-gray-500'}`}
                        title={g.label} />
                    ))}
                  </div>
                </div>
              </div>

              {/* AI Trigger Events */}
              <div>
                <label className="block text-sm text-gray-400 mb-2 flex items-center gap-2">
                  <Brain className="w-4 h-4 text-cyan-400" /> AI Trigger Events *
                </label>
                <p className="text-xs text-gray-500 mb-3">The AI will trigger this ad when it detects these events on the pitch in real-time.</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {allTriggerEvents.map(evt => (
                    <button key={evt.value} onClick={() => toggleTrigger(evt.value)}
                      className={`flex items-center gap-2 p-2.5 rounded-xl border text-left text-xs font-medium transition-all ${
                        formTriggers.includes(evt.value)
                          ? `${evt.color} ring-1 ring-current/20`
                          : 'bg-gray-800/30 border-gray-700/50 text-gray-500 hover:text-gray-300 hover:border-gray-600'
                      }`}>
                      <div className={`w-4 h-4 rounded flex items-center justify-center flex-shrink-0 ${
                        formTriggers.includes(evt.value) ? 'bg-current/20' : 'bg-gray-700/50'
                      }`}>
                        {formTriggers.includes(evt.value) && <Check className="w-3 h-3" />}
                      </div>
                      {evt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Duration, Priority */}
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1.5">Duration: {formDuration}s</label>
                  <input type="range" min={5} max={60} value={formDuration} onChange={(e) => setFormDuration(Number(e.target.value))} className="w-full accent-cyan-500" />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1.5">Priority (1-10)</label>
                  <input type="number" min={1} max={10} value={formPriority} onChange={(e) => setFormPriority(Number(e.target.value))}
                    className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500" />
                </div>
                <div>
                  <label className="flex items-center gap-3 cursor-pointer mt-6">
                    <input type="checkbox" checked={formActive} onChange={(e) => setFormActive(e.target.checked)} className="accent-cyan-500 w-4 h-4" />
                    <span className="text-sm text-gray-300">Active immediately</span>
                  </label>
                </div>
              </div>

              {/* Schedule */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-gray-400 mb-1.5 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" /> Schedule Start
                  </label>
                  <input type="datetime-local" value={formScheduleStart} onChange={(e) => setFormScheduleStart(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500 [color-scheme:dark]" />
                </div>
                <div>
                  <label className="block text-sm text-gray-400 mb-1.5 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" /> Schedule End
                  </label>
                  <input type="datetime-local" value={formScheduleEnd} onChange={(e) => setFormScheduleEnd(e.target.value)}
                    className="w-full px-4 py-2.5 rounded-xl bg-gray-800 border border-gray-700 text-white text-sm focus:outline-none focus:border-cyan-500 [color-scheme:dark]" />
                </div>
              </div>
            </div>

            <div className="flex gap-3 px-6 py-4 border-t border-gray-800/50 flex-shrink-0">
              <button onClick={resetAdForm} className="flex-1 px-4 py-2.5 rounded-xl bg-gray-800 text-gray-300 font-medium hover:bg-gray-700 transition-colors">Cancel</button>
              <button onClick={handleSaveAd} disabled={savingAd}
                className="flex-1 px-4 py-2.5 rounded-xl bg-gradient-to-r from-purple-500 to-pink-600 text-white font-semibold hover:shadow-lg transition-all disabled:opacity-50 flex items-center justify-center gap-2">
                {savingAd ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {editingAd ? 'Update' : 'Create'} Campaign
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AIEventPanel;

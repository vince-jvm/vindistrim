import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { ExternalLink, Megaphone, Timer, X } from 'lucide-react';

interface HomeAd {
  id: string;
  ad_title: string;
  ad_description: string | null;
  ad_image_url: string | null;
  ad_link: string | null;
  advertiser_name: string | null;
  duration_seconds: number | null;
  is_active: boolean;
  impressions: number;
  clicks: number;
  start_date: string | null;
  end_date: string | null;
  schedule_times: { home_queue_position?: number } | null;
  home_queue_position: number | null;
  home_interval_seconds: number | null;
  placement: string | null;
  created_at: string;
}

const HOME_AD_COUNTDOWN_SECONDS = 5;
const HOME_AD_INTERVAL_SECONDS = 60;

const withoutCounters = (ad: Partial<HomeAd>) => {
  const { impressions, clicks, ...rest } = ad;
  return JSON.stringify(rest);
};

const HomeAdPopup: React.FC = () => {
  const [ads, setAds] = useState<HomeAd[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [countdown, setCountdown] = useState(HOME_AD_COUNTDOWN_SECONDS);
  const [cycle, setCycle] = useState(0);
  const [isVisible, setIsVisible] = useState(true);
  const impressionKeyRef = useRef<string | null>(null);
  const adsRef = useRef<HomeAd[]>([]);
  const activeIdRef = useRef<string | null>(null);
  adsRef.current = ads;

  const fetchHomeAds = useCallback(async () => {
    try {
      const now = new Date().toISOString().split('T')[0];
      const { data, error } = await supabase
        .from('ad_listings')
        .select('*')
        .eq('is_active', true)
        .eq('placement', 'home-popup')
        .or(`start_date.is.null,start_date.lte.${now}`)
        .or(`end_date.is.null,end_date.gte.${now}`)
        .order('home_queue_position', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: true });

      if (error) throw error;

      const ordered = ((data || []) as HomeAd[]).sort((a, b) => {
        const aQueue = a.home_queue_position ?? a.schedule_times?.home_queue_position ?? Number.MAX_SAFE_INTEGER;
        const bQueue = b.home_queue_position ?? b.schedule_times?.home_queue_position ?? Number.MAX_SAFE_INTEGER;
        if (aQueue !== bQueue) return aQueue - bQueue;
        return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
      });

      setAds(ordered);
      // Keep the rotation position on refetch so the queue is not restarted at ad 1.
      setCurrentIndex((prev) => {
        const found = activeIdRef.current ? ordered.findIndex((ad) => ad.id === activeIdRef.current) : -1;
        if (found >= 0) return found;
        return ordered.length ? Math.min(prev, ordered.length - 1) : 0;
      });
    } catch (err) {
      console.warn('[HomeAdPopup] Failed to fetch ads:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchHomeAds();

    const refresh = setInterval(fetchHomeAds, 60000);
    const channel = supabase
      .channel('home-ads-popup')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'ad_listings' }, (payload) => {
        // Our own impression/click writes must not trigger a refetch.
        if (payload.eventType === 'UPDATE') {
          const next = payload.new as HomeAd;
          const local = adsRef.current.find((ad) => ad.id === next.id);
          if (local && withoutCounters(local) === withoutCounters(next)) return;
        }
        fetchHomeAds();
      })
      .subscribe();

    return () => {
      clearInterval(refresh);
      supabase.removeChannel(channel);
    };
  }, [fetchHomeAds]);

  const activeAd = useMemo(() => {
    if (ads.length === 0) return null;
    return ads[currentIndex % ads.length];
  }, [ads, currentIndex]);
  const activeId = activeAd?.id ?? null;
  const activeDuration = activeAd?.duration_seconds || HOME_AD_COUNTDOWN_SECONDS;
  activeIdRef.current = activeId;

  useEffect(() => {
    if (!activeId || !isVisible) return;

    const key = `${activeId}:${cycle}`;
    if (impressionKeyRef.current === key) return;
    impressionKeyRef.current = key;

    const current = adsRef.current.find((ad) => ad.id === activeId);
    const nextImpressions = (current?.impressions || 0) + 1;
    supabase.from('ad_listings').update({ impressions: nextImpressions }).eq('id', activeId).then(() => {});

    setAds((prev) => prev.map((ad) => (ad.id === activeId ? { ...ad, impressions: nextImpressions } : ad)));
  }, [activeId, cycle, isVisible]);

  // Visible phase: show the ad for its duration, then hide it.
  useEffect(() => {
    if (!activeId || !isVisible) return;

    setCountdown(activeDuration);
    const tick = setInterval(() => setCountdown((prev) => Math.max(prev - 1, 0)), 1000);
    const end = setTimeout(() => setIsVisible(false), activeDuration * 1000);

    return () => {
      clearInterval(tick);
      clearTimeout(end);
    };
  }, [activeId, activeDuration, isVisible, cycle]);

  // Hidden phase: after the interval, move to the next queued ad (wrapping to the first).
  useEffect(() => {
    if (isVisible) return;

    const wait = setTimeout(() => {
      const total = adsRef.current.length;
      setCurrentIndex((idx) => (total > 0 ? (idx + 1) % total : 0));
      setCycle((c) => c + 1);
      setIsVisible(true);
    }, HOME_AD_INTERVAL_SECONDS * 1000);

    return () => clearTimeout(wait);
  }, [isVisible]);

  const handleAdClick = async () => {
    if (!activeAd) return;

    if (activeAd.ad_link) {
      window.open(activeAd.ad_link, '_blank', 'noopener,noreferrer');
    }

    const nextClicks = (activeAd.clicks || 0) + 1;
    setAds((prev) => prev.map((ad) => (ad.id === activeAd.id ? { ...ad, clicks: nextClicks } : ad)));
    await supabase.from('ad_listings').update({ clicks: nextClicks }).eq('id', activeAd.id);
  };

  if (loading || !activeAd || !isVisible) return null;

  return (
    <div className="fixed right-3 sm:right-4 bottom-20 sm:bottom-24 z-40 w-[78vw] max-w-[280px] sm:w-[88vw] sm:max-w-[340px] animate-in slide-in-from-right-8 duration-500">
      <button
        onClick={handleAdClick}
        className="group w-full rounded-2xl overflow-hidden border border-amber-400/40 bg-gray-950/95 backdrop-blur-xl shadow-2xl shadow-black/40 text-left"
      >
        <div className="relative h-24 sm:h-40 bg-gray-900 overflow-hidden">
          {activeAd.ad_image_url ? (
            <img src={activeAd.ad_image_url} alt={activeAd.ad_title} className="w-full h-full object-cover" />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-amber-700/40 via-orange-600/20 to-gray-900 flex items-center justify-center">
              <Megaphone className="w-9 h-9 text-amber-300" />
            </div>
          )}

          <div className="absolute top-2 right-12 px-2 py-1 rounded-lg bg-black/70 border border-white/10 flex items-center gap-1.5">
            <Timer className="w-3 h-3 text-amber-300" />
            <span className="text-[10px] font-bold text-amber-200">{countdown}s</span>
          </div>

          <div className="absolute top-2 left-2 px-2 py-1 rounded-lg bg-black/70 border border-white/10">
            <span className="text-[10px] font-bold text-white tracking-wide">SPONSORED</span>
          </div>
        </div>

        <div className="p-2.5 sm:p-4">
          <h4 className="text-xs sm:text-base font-bold text-white leading-tight line-clamp-2">{activeAd.ad_title}</h4>
          {activeAd.ad_description && (
            <p className="text-[11px] sm:text-sm text-gray-300 mt-1.5 line-clamp-2">{activeAd.ad_description}</p>
          )}

          <div className="mt-2 sm:mt-3 flex items-center justify-between">
            <span className="text-[11px] text-amber-300 font-semibold truncate max-w-[70%]">
              {activeAd.advertiser_name || 'Sponsor'}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] text-white/90 group-hover:text-amber-200 transition-colors">
              Open <ExternalLink className="w-3 h-3" />
            </span>
          </div>
        </div>
      </button>
      <button
        type="button"
        aria-label="Dismiss advertisement"
        title="Dismiss advertisement"
        onClick={() => setIsVisible(false)}
        className="absolute top-2 right-2 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/80 text-white shadow-lg transition-colors hover:bg-black"
      >
        <X className="h-5 w-5" aria-hidden="true" />
      </button>
    </div>
  );
};

export default HomeAdPopup;

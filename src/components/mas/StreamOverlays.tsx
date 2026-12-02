import React, { useEffect, useMemo, useState } from 'react';
import { useAppContext, ScoreboardSettings, BannerSettings, LogoSettings } from '@/contexts/AppContext';
import { useBrandingSettings } from '@/lib/branding';
import { AlertTriangle, Info, Trophy, BookOpen } from 'lucide-react';

const parseMatchTimeToSeconds = (value: string): number | null => {
  const match = value?.trim().match(/^(\d{1,3}):(\d{1,2})$/);
  if (!match) return null;
  const minutes = Number(match[1]);
  const seconds = Number(match[2]);
  if (!Number.isFinite(minutes) || !Number.isFinite(seconds) || seconds < 0 || seconds > 59) {
    return null;
  }
  return (minutes * 60) + seconds;
};

const formatMatchTime = (totalSeconds: number): string => {
  const safeSeconds = Math.max(0, totalSeconds);
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
};

// ─── Scoreboard Overlay ───
export const ScoreboardOverlay: React.FC<{ settings?: ScoreboardSettings }> = ({ settings: propSettings }) => {
  const { overlaySettings } = useAppContext();
  const settings = propSettings || overlaySettings.scoreboard;
  const [displayMatchTime, setDisplayMatchTime] = useState(settings.matchTime);
  const parsedSeconds = useMemo(() => parseMatchTimeToSeconds(settings.matchTime), [settings.matchTime]);

  useEffect(() => {
    setDisplayMatchTime(settings.matchTime);
  }, [settings.matchTime]);

  useEffect(() => {
    if (!settings.enabled || parsedSeconds === null) return;

    const startedAtMs = Date.now();
    const interval = setInterval(() => {
      const elapsedSeconds = Math.floor((Date.now() - startedAtMs) / 1000);
      setDisplayMatchTime(formatMatchTime(parsedSeconds + elapsedSeconds));
    }, 1000);

    return () => clearInterval(interval);
  }, [parsedSeconds, settings.enabled]);

  if (!settings.enabled) return null;

  return (
    <div className="absolute top-1 sm:top-2 md:top-3 left-1 sm:left-2 md:left-3 z-30 pointer-events-none select-none">
      <div className="flex items-stretch rounded-lg sm:rounded-xl overflow-hidden shadow-xl shadow-black/45 backdrop-blur-md border border-white/10 scale-75 sm:scale-90 md:scale-100 origin-top-left">
        {/* Team A */}
        <div className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 md:px-4 py-1 sm:py-1.5 md:py-2 bg-gradient-to-r from-blue-600/90 to-blue-500/80">
          <div className="w-4 sm:w-5 md:w-6 h-4 sm:h-5 md:h-6 rounded-full bg-white/20 flex items-center justify-center">
            <span className="text-[8px] sm:text-[9px] md:text-xs font-bold text-white">{settings.teamA.charAt(0)}</span>
          </div>
          <span className="text-[10px] sm:text-[11px] md:text-sm font-bold text-white tracking-wide max-w-[60px] sm:max-w-[70px] md:max-w-[100px] truncate">{settings.teamA}</span>
          <span className="text-base sm:text-lg md:text-2xl font-black text-white ml-0.5 sm:ml-1 md:ml-2 min-w-[16px] sm:min-w-[18px] md:min-w-[28px] text-center">{settings.scoreA}</span>
        </div>

        {/* Center - Time & Period */}
        <div className="flex flex-col items-center justify-center px-2 sm:px-2.5 md:px-3 py-0.5 sm:py-1 md:py-1.5 bg-gray-900/95 min-w-[60px] sm:min-w-[68px] md:min-w-[90px]">
          <div className="flex items-center gap-0.5 sm:gap-1 mb-0.5">
            <span className="w-0.5 sm:w-1 md:w-1.5 h-0.5 sm:h-1 md:h-1.5 bg-red-500 rounded-full animate-pulse" />
            <span className="text-[7px] sm:text-[8px] md:text-[10px] font-bold text-red-400 uppercase tracking-wider">Live</span>
          </div>
          <span className="text-xs sm:text-sm md:text-lg font-mono font-bold text-white leading-none">{displayMatchTime}</span>
          <span className="text-[7px] sm:text-[8px] md:text-[9px] text-gray-400 uppercase tracking-wider truncate max-w-[54px] sm:max-w-[62px] md:max-w-[80px]">{settings.period}</span>
        </div>

        {/* Team B */}
        <div className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 md:px-4 py-1 sm:py-1.5 md:py-2 bg-gradient-to-l from-red-600/90 to-red-500/80">
          <span className="text-base sm:text-lg md:text-2xl font-black text-white mr-0.5 sm:mr-1 md:mr-2 min-w-[16px] sm:min-w-[18px] md:min-w-[28px] text-center">{settings.scoreB}</span>
          <span className="text-[10px] sm:text-[11px] md:text-sm font-bold text-white tracking-wide max-w-[60px] sm:max-w-[70px] md:max-w-[100px] truncate">{settings.teamB}</span>
          <div className="w-4 sm:w-5 md:w-6 h-4 sm:h-5 md:h-6 rounded-full bg-white/20 flex items-center justify-center">
            <span className="text-[8px] sm:text-[9px] md:text-xs font-bold text-white">{settings.teamB.charAt(0)}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

// ─── Banner Overlay (Lower Third) ───
export const BannerOverlay: React.FC<{ settings?: BannerSettings }> = ({ settings: propSettings }) => {
  const { overlaySettings } = useAppContext();
  const { branding } = useBrandingSettings();
  const settings = propSettings || overlaySettings.banner;

  if (!settings.enabled || !settings.text) return null;

  const styleMap = {
    default: {
      bg: 'from-gray-900/95 to-gray-800/95',
      accent: 'bg-cyan-500',
      textColor: 'text-white',
      subtextColor: 'text-gray-300',
      icon: null,
    },
    breaking: {
      bg: 'from-red-900/95 to-red-800/95',
      accent: 'bg-red-500',
      textColor: 'text-white',
      subtextColor: 'text-red-200',
      icon: <AlertTriangle className="w-4 h-4 text-red-400" />,
    },
    info: {
      bg: 'from-blue-900/95 to-blue-800/95',
      accent: 'bg-blue-500',
      textColor: 'text-white',
      subtextColor: 'text-blue-200',
      icon: <Info className="w-4 h-4 text-blue-400" />,
    },
    sponsor: {
      bg: 'from-amber-900/95 to-yellow-800/95',
      accent: 'bg-amber-500',
      textColor: 'text-white',
      subtextColor: 'text-amber-200',
      icon: <Trophy className="w-4 h-4 text-amber-400" />,
    },
    scripture: {
      bg: 'from-amber-900/95 to-yellow-900/95',
      accent: 'bg-amber-400',
      textColor: 'text-white',
      subtextColor: 'text-amber-200',
      icon: <BookOpen className="w-4 h-4 text-amber-300" />,
    },
  };

  const style = styleMap[settings.style] || styleMap.default;

  return (
    <div className="absolute bottom-2 sm:bottom-4 md:bottom-8 inset-x-0 z-30 flex justify-center px-2 sm:px-3 md:px-4 pointer-events-none select-none">
      <div className="relative flex w-full max-w-xl md:max-w-2xl flex-col items-center overflow-hidden rounded-lg sm:rounded-xl border border-white/10 text-center shadow-2xl shadow-black/50 backdrop-blur-md">
        {/* Accent bar */}
        <div className={`absolute inset-y-0 left-0 w-1 sm:w-1.5 md:w-2 ${style.accent}`} />

        {/* Content */}
        <div className={`w-full px-4 sm:px-6 md:px-8 py-1.5 sm:py-2 md:py-3 bg-gradient-to-r ${style.bg}`}>
          <div className="flex flex-col items-center">
            {style.icon && <div className="mb-1 flex-shrink-0">{style.icon}</div>}
            <div className="w-full min-w-0">
              {settings.style === 'breaking' && (
                <div className="mb-0.5 flex justify-center sm:mb-1">
                  <span className="px-1.5 sm:px-2 py-0.25 sm:py-0.5 rounded text-[9px] sm:text-[10px] md:text-xs font-bold bg-red-500 text-white uppercase tracking-wider animate-pulse">Breaking</span>
                </div>
              )}
              {settings.style === 'scripture' && (
                <div className="mb-0.5 flex justify-center sm:mb-1">
                  <span className="px-1.5 sm:px-2 py-0.25 sm:py-0.5 rounded text-[9px] sm:text-[10px] md:text-xs font-bold bg-amber-500/80 text-white uppercase tracking-wider">Scripture</span>
                </div>
              )}
              <p className={`text-center text-xs sm:text-sm md:text-base font-semibold ${style.textColor} leading-tight`}>{settings.text}</p>
              {settings.subtext && (
                <p className={`mt-0.25 text-center text-[11px] sm:mt-0.5 sm:text-xs md:text-sm ${style.subtextColor} opacity-80`}>{settings.subtext}</p>
              )}
            </div>
          </div>
          <span className="mt-1 block text-center text-[8px] sm:text-[9px] md:text-[10px] font-bold text-gray-400 tracking-wider">{branding.appName}</span>
        </div>
      </div>
    </div>
  );
};

// ─── Logo Overlay ───
export const LogoOverlay: React.FC<{ settings?: LogoSettings }> = ({ settings: propSettings }) => {
  const { overlaySettings } = useAppContext();
  const settings = propSettings || overlaySettings.logo;

  if (!settings.enabled || !settings.url) return null;

  const sizeMap = {
    small: 'w-12 h-12',
    medium: 'w-16 h-16',
    large: 'w-24 h-24',
  };

  const responsiveSizeMap = {
    small: 'w-8 sm:w-10 md:w-12 h-8 sm:h-10 md:h-12',
    medium: 'w-10 sm:w-14 md:w-16 h-10 sm:h-14 md:h-16',
    large: 'w-16 sm:w-20 md:w-24 h-16 sm:h-20 md:h-24',
  };

  return (
    <div className="absolute top-2 sm:top-3 md:top-4 right-2 sm:right-3 md:right-4 z-30 pointer-events-none select-none">
      <div
        className={`${responsiveSizeMap[settings.size]} rounded-lg sm:rounded-xl md:rounded-xl overflow-hidden shadow-lg shadow-black/30 border border-white/10 backdrop-blur-sm bg-black/20`}
        style={{ opacity: settings.opacity / 100 }}
      >
        <img
          src={settings.url}
          alt="Stream Logo"
          className="w-full h-full object-contain"
          onError={(e) => {
            (e.target as HTMLImageElement).style.display = 'none';
          }}
        />
      </div>
    </div>
  );
};

// ─── Combined Overlays ───
const StreamOverlays: React.FC = () => {
  return (
    <>
      <ScoreboardOverlay />
      <BannerOverlay />
      <LogoOverlay />
    </>
  );
};

export default StreamOverlays;

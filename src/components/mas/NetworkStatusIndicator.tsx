import React from 'react';
import { useNetwork } from '@/hooks/useNetwork';
import { CloudOff, Gauge, Signal } from 'lucide-react';

const NetworkStatusIndicator: React.FC = () => {
  const { network } = useNetwork();
  if (network.mode === 'online' || network.mode === 'checking') return null;

  const content = network.mode === 'offline'
    ? { label: 'Offline', icon: CloudOff, style: 'border-rose-400/30 bg-gray-950/95 text-rose-200' }
    : network.mode === 'slow'
      ? { label: 'Slow connection', icon: Gauge, style: 'border-yellow-400/30 bg-gray-950/95 text-yellow-100' }
      : { label: 'Connection unstable', icon: Signal, style: 'border-amber-400/30 bg-gray-950/95 text-amber-200' };
  const Icon = content.icon;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-4 right-4 z-[100] flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-full border px-3 py-2 text-xs font-medium shadow-lg backdrop-blur ${content.style}`}
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span>{content.label}</span>
      {network.mode === 'offline' && <span className="hidden text-[10px] opacity-75 sm:inline">Saved content may be available</span>}
    </div>
  );
};

export default NetworkStatusIndicator;

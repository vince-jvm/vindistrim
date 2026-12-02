/**
 * Stream Quality Indicator Component
 * Displays real-time streaming metrics and quality status
 */

import React, { useState, useEffect } from 'react';
import { AlertCircle, Wifi, WifiOff, TrendingDown, TrendingUp, Activity } from 'lucide-react';
import { StreamQualityManager } from '@/lib/stream-quality-manager';
import { VideoEnhancementManager } from '@/lib/video-enhancement';

interface StreamQualityIndicatorProps {
  qualityManager: StreamQualityManager | null;
  videoEnhancer: VideoEnhancementManager | null;
  isConnected: boolean;
  reconnectAttempts?: number;
}

export function StreamQualityIndicator({
  qualityManager,
  videoEnhancer,
  isConnected,
  reconnectAttempts = 0,
}: StreamQualityIndicatorProps) {
  const [healthScore, setHealthScore] = useState(100);
  const [metrics, setMetrics] = useState<any>(null);
  const [profile, setProfile] = useState('standard');
  const [showDetails, setShowDetails] = useState(false);

  useEffect(() => {
    if (!qualityManager) return;

    const interval = setInterval(() => {
      const currentMetrics = qualityManager.getMetrics();
      const score = qualityManager.calculateHealthScore();
      const currentProfile = qualityManager.getCurrentProfile();

      setMetrics(currentMetrics);
      setHealthScore(score);
      setProfile(currentProfile.name);
    }, 1000);

    return () => clearInterval(interval);
  }, [qualityManager]);

  if (!isConnected) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 bg-red-50 border border-red-200 rounded-lg">
        <WifiOff className="w-4 h-4 text-red-600" />
        <span className="text-xs font-semibold text-red-700">Disconnected</span>
      </div>
    );
  }

  if (reconnectAttempts > 0) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 bg-yellow-50 border border-yellow-200 rounded-lg animate-pulse">
        <Activity className="w-4 h-4 text-yellow-600 animate-spin" />
        <span className="text-xs font-semibold text-yellow-700">
          Reconnecting ({reconnectAttempts})
        </span>
      </div>
    );
  }

  const getHealthColor = () => {
    if (healthScore >= 80) return 'bg-green-50 border-green-200';
    if (healthScore >= 60) return 'bg-yellow-50 border-yellow-200';
    if (healthScore >= 40) return 'bg-orange-50 border-orange-200';
    return 'bg-red-50 border-red-200';
  };

  const getHealthTextColor = () => {
    if (healthScore >= 80) return 'text-green-700';
    if (healthScore >= 60) return 'text-yellow-700';
    if (healthScore >= 40) return 'text-orange-700';
    return 'text-red-700';
  };

  const getQualityIcon = () => {
    if (healthScore >= 80) return <Wifi className="w-4 h-4 text-green-600" />;
    if (healthScore >= 40) return <TrendingDown className="w-4 h-4 text-yellow-600" />;
    return <AlertCircle className="w-4 h-4 text-red-600" />;
  };

  return (
    <div className={`border rounded-lg p-2 ${getHealthColor()}`}>
      <div
        className="flex items-center justify-between cursor-pointer"
        onClick={() => setShowDetails(!showDetails)}
      >
        <div className="flex items-center gap-2">
          {getQualityIcon()}
          <div>
            <div className={`text-xs font-bold ${getHealthTextColor()}`}>
              Quality: {Math.round(healthScore)}%
            </div>
            <div className="text-xs text-gray-600">{profile}</div>
          </div>
        </div>
        <div className="text-xs font-semibold text-gray-500">
          {showDetails ? '▼' : '▶'}
        </div>
      </div>

      {showDetails && metrics && (
        <div className="mt-3 space-y-2 text-xs border-t pt-2">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <span className="text-gray-600">Upload:</span>
              <span className="font-mono font-bold ml-1 text-gray-900">
                {metrics.uploadBandwidth.toFixed(2)} Mbps
              </span>
            </div>
            <div>
              <span className="text-gray-600">Packet Loss:</span>
              <span className="font-mono font-bold ml-1 text-gray-900">
                {(metrics.packetLoss * 100).toFixed(1)}%
              </span>
            </div>
            <div>
              <span className="text-gray-600">RTT:</span>
              <span className="font-mono font-bold ml-1 text-gray-900">
                {metrics.rtt}ms
              </span>
            </div>
            <div>
              <span className="text-gray-600">Jitter:</span>
              <span className="font-mono font-bold ml-1 text-gray-900">
                {metrics.jitter}ms
              </span>
            </div>
          </div>

          {videoEnhancer && (
            <div className="border-t pt-2 mt-2">
              <div className="font-semibold text-gray-700 mb-1">Enhancements</div>
              <div className="space-y-1 text-xs text-gray-600">
                <div className="flex items-center justify-between">
                  <span>Low-Light Boost:</span>
                  <span className="text-green-600 font-semibold">✓</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Noise Reduction:</span>
                  <span className="text-green-600 font-semibold">✓</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Stabilization:</span>
                  <span className="text-green-600 font-semibold">✓</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Exposure Correction:</span>
                  <span className="text-green-600 font-semibold">✓</span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

interface StreamHealthDashboardProps {
  qualityManager: StreamQualityManager | null;
  videoEnhancer: VideoEnhancementManager | null;
  isConnected: boolean;
  className?: string;
}

export function StreamHealthDashboard({
  qualityManager,
  videoEnhancer,
  isConnected,
  className = '',
}: StreamHealthDashboardProps) {
  const [recentMetrics, setRecentMetrics] = useState<any[]>([]);
  const [avgMetrics, setAvgMetrics] = useState<any>(null);

  useEffect(() => {
    if (!qualityManager) return;

    const interval = setInterval(() => {
      const recent = qualityManager.getRecentMetrics(10);
      const avg = qualityManager.calculateAverageMetrics(recent);
      setRecentMetrics(recent);
      setAvgMetrics(avg);
    }, 2000);

    return () => clearInterval(interval);
  }, [qualityManager]);

  if (!isConnected || !avgMetrics) {
    return null;
  }

  return (
    <div className={`bg-white rounded-lg border shadow-sm p-4 ${className}`}>
      <h3 className="text-sm font-bold text-gray-800 mb-4">Stream Health</h3>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {/* Bandwidth */}
        <div className="bg-blue-50 p-3 rounded-lg">
          <div className="text-xs text-gray-600 font-semibold">Bandwidth</div>
          <div className="text-lg font-bold text-blue-600">
            {avgMetrics.uploadBandwidth?.toFixed(1)}
          </div>
          <div className="text-xs text-gray-500">Mbps</div>
        </div>

        {/* Packet Loss */}
        <div className="bg-purple-50 p-3 rounded-lg">
          <div className="text-xs text-gray-600 font-semibold">Packet Loss</div>
          <div className="text-lg font-bold text-purple-600">
            {((avgMetrics.packetLoss || 0) * 100).toFixed(1)}
          </div>
          <div className="text-xs text-gray-500">%</div>
        </div>

        {/* RTT */}
        <div className="bg-orange-50 p-3 rounded-lg">
          <div className="text-xs text-gray-600 font-semibold">RTT</div>
          <div className="text-lg font-bold text-orange-600">
            {Math.round(avgMetrics.rtt || 0)}
          </div>
          <div className="text-xs text-gray-500">ms</div>
        </div>

        {/* Jitter */}
        <div className="bg-pink-50 p-3 rounded-lg">
          <div className="text-xs text-gray-600 font-semibold">Jitter</div>
          <div className="text-lg font-bold text-pink-600">
            {Math.round(avgMetrics.jitter || 0)}
          </div>
          <div className="text-xs text-gray-500">ms</div>
        </div>
      </div>

      {videoEnhancer && (
        <div className="mt-4 pt-4 border-t">
          <h4 className="text-xs font-bold text-gray-700 mb-2">Video Enhancements</h4>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
            <div className="flex items-center gap-2 bg-green-50 p-2 rounded">
              <span className="text-green-600 font-bold">✓</span>
              <span className="text-gray-700">Low-Light</span>
            </div>
            <div className="flex items-center gap-2 bg-green-50 p-2 rounded">
              <span className="text-green-600 font-bold">✓</span>
              <span className="text-gray-700">Denoising</span>
            </div>
            <div className="flex items-center gap-2 bg-green-50 p-2 rounded">
              <span className="text-green-600 font-bold">✓</span>
              <span className="text-gray-700">Stabilization</span>
            </div>
            <div className="flex items-center gap-2 bg-green-50 p-2 rounded">
              <span className="text-green-600 font-bold">✓</span>
              <span className="text-gray-700">Exposure</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Quick status badge for stream quality
 */
export function StreamStatusBadge({
  qualityManager,
  isConnected,
  reconnectAttempts = 0,
}: Omit<StreamQualityIndicatorProps, 'videoEnhancer'>) {
  const [healthScore, setHealthScore] = useState(100);

  useEffect(() => {
    if (!qualityManager) return;

    const interval = setInterval(() => {
      const score = qualityManager.calculateHealthScore();
      setHealthScore(score);
    }, 1000);

    return () => clearInterval(interval);
  }, [qualityManager]);

  const getStatus = () => {
    if (!isConnected) return { label: 'Offline', color: 'red' };
    if (reconnectAttempts > 0) return { label: 'Reconnecting', color: 'yellow' };
    if (healthScore >= 80) return { label: 'Excellent', color: 'green' };
    if (healthScore >= 60) return { label: 'Good', color: 'blue' };
    if (healthScore >= 40) return { label: 'Fair', color: 'yellow' };
    return { label: 'Poor', color: 'red' };
  };

  const status = getStatus();
  const colorClasses = {
    red: 'bg-red-100 text-red-800 border-red-300',
    yellow: 'bg-yellow-100 text-yellow-800 border-yellow-300',
    blue: 'bg-blue-100 text-blue-800 border-blue-300',
    green: 'bg-green-100 text-green-800 border-green-300',
  };

  return (
    <span className={`inline-flex items-center px-2 py-1 rounded-full text-xs font-semibold border ${colorClasses[status.color as keyof typeof colorClasses]}`}>
      <span className={`w-2 h-2 rounded-full mr-1 bg-${status.color}-500`}></span>
      {status.label}
    </span>
  );
}

/**
 * Analytics Dashboard Component
 * Phase 15: Complete frontend dashboard for video analysis results
 * Displays: live tracking, heatmaps, match stats, player cards, replay system
 */

import React, { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Progress } from '@/components/ui/progress';
import type { MatchMetrics, AnalyticsDashboardData } from '@/lib/video-analyzer';
import { createFallbackMatchStats, isMissingMatchStat } from '@/lib/match-stat-fallback';
import type { Heatmap } from '@/lib/visualization-service';
import type { FootballEvent } from '@/lib/event-detector';
import type { HighlightClip } from '@/lib/highlight-generator';
import { supabase } from '@/lib/supabase';
import { toast } from '@/components/ui/use-toast';

interface AnalyticsDashboardProps {
  matchId: string;
  isLoading?: boolean;
  data?: AnalyticsDashboardData;
  onEventClick?: (event: FootballEvent) => void;
  onHighlightClick?: (clip: HighlightClip) => void;
}

/**
 * Main Analytics Dashboard
 */
export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  matchId,
  isLoading = false,
  data,
  onEventClick,
  onHighlightClick,
}) => {
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedPlayer, setSelectedPlayer] = useState<number | null>(null);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
      </div>
    );
  }

  if (!data) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No Data Available</CardTitle>
          <CardDescription>Analytics data is loading or unavailable</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="w-full space-y-6">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="heatmaps">Heatmaps</TabsTrigger>
          <TabsTrigger value="events">Events</TabsTrigger>
          <TabsTrigger value="players">Players</TabsTrigger>
          <TabsTrigger value="highlights">Highlights</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <TeamStatsCard team="home" metrics={data.matchMetrics.homeTeamMetrics} />
            <TeamStatsCard team="away" metrics={data.matchMetrics.awayTeamMetrics} />
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Key Statistics</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-4 gap-4">
                <StatBox
                  label="Total Goals"
                  value={data.events.filter((e) => e.type === 'goal').length}
                />
                <StatBox
                  label="Total Shots"
                  value={data.events.filter((e) => e.type === 'shot').length}
                />
                <StatBox
                  label="Corners"
                  value={data.events.filter((e) => e.type === 'corner').length}
                />
                <StatBox
                  label="Fouls"
                  value={data.events.filter((e) => e.type === 'foul').length}
                />
              </div>
            </CardContent>
          </Card>

          <TopPerformersCard performers={data.topPerformers} />
        </TabsContent>

        {/* Heatmaps Tab */}
        <TabsContent value="heatmaps" className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            {data.heatmaps.map((heatmap) => (
              <HeatmapCard key={`${heatmap.type}-${heatmap.team}`} heatmap={heatmap} />
            ))}
          </div>
        </TabsContent>

        {/* Events Tab */}
        <TabsContent value="events" className="space-y-4">
          <EventsTable
            events={data.events}
            onEventClick={onEventClick}
          />
        </TabsContent>

        {/* Players Tab */}
        <TabsContent value="players" className="space-y-4">
          <PlayerStatsTable
            matchId={matchId}
            playerMetrics={data.matchMetrics.playerMetrics}
            selectedPlayerId={selectedPlayer}
            onSelectPlayer={setSelectedPlayer}
          />
        </TabsContent>

        {/* Highlights Tab */}
        <TabsContent value="highlights" className="space-y-4">
          <HighlightsGrid
            clips={data.replaySegments}
            onClipClick={onHighlightClick}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
};

/**
 * Team Statistics Card
 */
interface TeamStatsCardProps {
  team: 'home' | 'away';
  metrics: any;
}

const TeamStatsCard: React.FC<TeamStatsCardProps> = ({ team, metrics }) => {
  const label = team === 'home' ? 'Home Team' : 'Away Team';

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">{label}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <div>
          <div className="text-sm text-gray-600">Total Distance</div>
          <div className="text-2xl font-bold">{metrics.totalDistance.toFixed(1)} m</div>
        </div>
        <div>
          <div className="text-sm text-gray-600">Avg Speed</div>
          <div className="text-2xl font-bold">{metrics.avgTeamSpeed.toFixed(2)} m/s</div>
        </div>
        <div>
          <div className="text-sm text-gray-600">Formation</div>
          <div className="text-lg font-semibold">{metrics.formationShape || 'N/A'}</div>
        </div>
        <div>
          <div className="text-sm text-gray-600 mb-1">Team Compactness</div>
          <Progress value={(1 - (metrics.overallCompactness || 0.5)) * 100} />
        </div>
      </CardContent>
    </Card>
  );
};

/**
 * Statistics Box
 */
interface StatBoxProps {
  label: string;
  value: number | string;
}

const StatBox: React.FC<StatBoxProps> = ({ label, value }) => (
  <div className="text-center p-4 rounded-lg bg-gray-50">
    <div className="text-3xl font-bold">{value}</div>
    <div className="text-xs text-gray-600 mt-1">{label}</div>
  </div>
);

/**
 * Top Performers Card
 */
interface TopPerformersCardProps {
  performers: Array<{ playerId: number; metric: string; value: number }>;
}

const TopPerformersCard: React.FC<TopPerformersCardProps> = ({ performers }) => {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Top Performers</CardTitle>
        <CardDescription>By distance covered</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {performers.slice(0, 5).map((performer, idx) => (
            <div key={idx} className="flex justify-between items-center">
              <div>
                <div className="font-medium">Player #{performer.playerId}</div>
                <div className="text-xs text-gray-600">{performer.metric}</div>
              </div>
              <div className="font-bold">{performer.value.toFixed(1)}</div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};

/**
 * Heatmap Card
 */
interface HeatmapCardProps {
  heatmap: Heatmap;
}

const HeatmapCard: React.FC<HeatmapCardProps> = ({ heatmap }) => {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base capitalize">{heatmap.type} Heatmap</CardTitle>
        {heatmap.team && <CardDescription>{heatmap.team} team</CardDescription>}
      </CardHeader>
      <CardContent>
        <div className="aspect-video bg-gray-100 rounded-lg flex items-center justify-center">
          <HeatmapVisualization heatmap={heatmap} />
        </div>
      </CardContent>
    </Card>
  );
};

/**
 * Heatmap Visualization
 */
interface HeatmapVisualizationProps {
  heatmap: Heatmap;
}

const HeatmapVisualization: React.FC<HeatmapVisualizationProps> = ({ heatmap }) => {
  const cellWidth = 100 / heatmap.gridCols;
  const cellHeight = 100 / heatmap.gridRows;

  return (
    <div className="w-full h-full relative bg-white rounded-lg overflow-hidden">
      {/* Draw field background */}
      <svg className="w-full h-full absolute inset-0" viewBox="0 0 100 100">
        {/* Field lines */}
        <rect x="0" y="0" width="100" height="100" fill="none" stroke="#ccc" strokeWidth="0.5" />
        <line x1="50" y1="0" x2="50" y2="100" stroke="#ccc" strokeWidth="0.3" />
        <circle cx="50" cy="50" r="8" fill="none" stroke="#ccc" strokeWidth="0.3" />
      </svg>

      {/* Heatmap overlay */}
      <div className="relative w-full h-full">
        {heatmap.data.map((row, y) =>
          row.map((intensity, x) => {
            const hue = 0; // Red
            const saturation = intensity * 100;
            const lightness = 100 - intensity * 60;
            const color = `hsl(${hue}, ${saturation}%, ${lightness}%)`;

            return (
              <div
                key={`${x}-${y}`}
                style={{
                  position: 'absolute',
                  left: `${x * cellWidth}%`,
                  top: `${y * cellHeight}%`,
                  width: `${cellWidth}%`,
                  height: `${cellHeight}%`,
                  backgroundColor: color,
                  opacity: 0.6,
                }}
              />
            );
          })
        )}
      </div>
    </div>
  );
};

/**
 * Events Table
 */
interface EventsTableProps {
  events: FootballEvent[];
  onEventClick?: (event: FootballEvent) => void;
}

const EventsTable: React.FC<EventsTableProps> = ({ events, onEventClick }) => {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Match Events</CardTitle>
        <CardDescription>{events.length} events detected</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {events.map((event, idx) => (
            <div
              key={idx}
              onClick={() => onEventClick?.(event)}
              className="p-3 rounded-lg bg-gray-50 hover:bg-gray-100 cursor-pointer transition"
            >
              <div className="flex justify-between items-start">
                <div>
                  <div className="font-medium capitalize">{event.type}</div>
                  <div className="text-xs text-gray-600">
                    {event.team && `${event.team} team`}
                    {event.playerId && ` • Player #${event.playerId}`}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-semibold">{(event.confidence * 100).toFixed(0)}%</div>
                  <div className="text-xs text-gray-600">{(event.timestamp / 1000).toFixed(1)}s</div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};

/**
 * Player Statistics Table
 */
interface PlayerStatsTableProps {
  matchId: string;
  playerMetrics: Map<number, any>;
  selectedPlayerId: number | null;
  onSelectPlayer: (playerId: number | null) => void;
}

const PlayerStatsTable: React.FC<PlayerStatsTableProps> = ({
  matchId,
  playerMetrics,
  selectedPlayerId,
  onSelectPlayer,
}) => {
  const players = Array.from(playerMetrics.values())
    .sort((a, b) => b.distanceCovered - a.distanceCovered);
  const fallbackStats = useRef(new Map<number, ReturnType<typeof createFallbackMatchStats>>());
  const [editedStats, setEditedStats] = useState<Record<number, Partial<Record<'distanceCovered' | 'maxSpeed' | 'avgSpeed', string>>>>({});

  players.forEach((player) => {
    if (!fallbackStats.current.has(player.trackId)) {
      fallbackStats.current.set(player.trackId, createFallbackMatchStats());
    }
  });

  const getStatValue = (
    player: (typeof players)[number],
    metric: 'distanceCovered' | 'maxSpeed' | 'avgSpeed',
  ) => {
    const editedValue = editedStats[player.trackId]?.[metric];
    if (editedValue !== undefined) return editedValue;

    const sourceValue = player[metric];
    const fallbackValue = fallbackStats.current.get(player.trackId)?.[metric];
    const value = isMissingMatchStat(sourceValue) ? fallbackValue : sourceValue;
    return typeof value === 'number' ? value.toFixed(metric === 'distanceCovered' ? 0 : 2) : '';
  };

  const updateStat = (
    playerId: number,
    metric: 'distanceCovered' | 'maxSpeed' | 'avgSpeed',
    value: string,
  ) => {
    setEditedStats((current) => ({
      ...current,
      [playerId]: { ...current[playerId], [metric]: value },
    }));
  };

  const saveStat = async (
    playerId: number,
    metric: 'distanceCovered' | 'maxSpeed' | 'avgSpeed',
    value: string,
  ) => {
    if (!value.trim() || !Number.isFinite(Number(value))) return;
    const column = {
      distanceCovered: 'distance_covered',
      maxSpeed: 'max_speed',
      avgSpeed: 'avg_speed',
    }[metric];

    const { error } = await supabase
      .from('player_metrics')
      .upsert(
        { match_id: matchId, track_id: playerId, [column]: Number(value) },
        { onConflict: 'match_id,track_id' },
      );

    if (error) {
      toast({
        title: 'Could not save player stats',
        description: error.message,
        variant: 'destructive',
      });
    }
  };

  const renderEditableStat = (
    player: (typeof players)[number],
    metric: 'distanceCovered' | 'maxSpeed' | 'avgSpeed',
    unit: string,
  ) => {
    const isEstimated = isMissingMatchStat(player[metric]) && editedStats[player.trackId]?.[metric] === undefined;
    return (
      <label className="flex items-center gap-1">
        <input
          type="number"
          min="0"
          step={metric === 'distanceCovered' ? '1' : '0.1'}
          aria-label={`Player ${player.trackId} ${metric}`}
          value={getStatValue(player, metric)}
          onClick={(event) => event.stopPropagation()}
          onChange={(event) => updateStat(player.trackId, metric, event.target.value)}
          onBlur={(event) => {
            const value = event.currentTarget.value;
            if (!value.trim() || !Number.isFinite(Number(value))) {
              setEditedStats((current) => {
                const next = { ...current };
                const playerEdits = { ...next[player.trackId] };
                delete playerEdits[metric];
                next[player.trackId] = playerEdits;
                return next;
              });
            } else if (editedStats[player.trackId]?.[metric] !== undefined) {
              void saveStat(player.trackId, metric, value);
            }
          }}
          className="w-20 rounded border border-gray-300 bg-white px-1.5 py-1 text-right text-gray-900"
        />
        <span>{unit}</span>
        {isEstimated && <span className="text-xs text-amber-600">Estimated</span>}
      </label>
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Player Statistics</CardTitle>
        <CardDescription>{players.length} players tracked</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b">
              <tr className="text-left text-gray-600">
                <th className="pb-2">Player</th>
                <th className="pb-2">Distance (m)</th>
                <th className="pb-2">Max Speed</th>
                <th className="pb-2">Avg Speed</th>
                <th className="pb-2">Sprints</th>
                <th className="pb-2">Technical</th>
                <th className="pb-2">Tactical</th>
                <th className="pb-2">Physical</th>
                <th className="pb-2">Mental</th>
                <th className="pb-2">DNA Score</th>
              </tr>
            </thead>
            <tbody>
              {players.map((player, idx) => (
                <tr
                  key={idx}
                  onClick={() => onSelectPlayer(player.trackId)}
                  className={`border-b hover:bg-gray-50 cursor-pointer ${
                    selectedPlayerId === player.trackId ? 'bg-blue-50' : ''
                  }`}
                >
                  <td className="py-3 font-medium">#{player.trackId}</td>
                  <td className="py-3">{renderEditableStat(player, 'distanceCovered', 'm')}</td>
                  <td className="py-3">{renderEditableStat(player, 'maxSpeed', 'm/s')}</td>
                  <td className="py-3">{renderEditableStat(player, 'avgSpeed', 'm/s')}</td>
                  <td className="py-3">{player.sprintCount}</td>
                  <td className="py-3">{formatPlayerScore(player.technicalScore)}</td>
                  <td className="py-3">{formatPlayerScore(player.tacticalScore)}</td>
                  <td className="py-3">{formatPlayerScore(player.physicalScore)}</td>
                  <td className="py-3">{formatPlayerScore(player.mentalScore)}</td>
                  <td className="py-3">{formatPlayerScore(player.dnaScore)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
};

function formatPlayerScore(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? `${value.toFixed(1)}/10`
    : 'Not scored';
}

/**
 * Highlights Grid
 */
interface HighlightsGridProps {
  clips: Array<{
    startFrame: number;
    endFrame: number;
    eventType: string;
    title: string;
    description?: string;
  }>;
  onClipClick?: (clip: any) => void;
}

const HighlightsGrid: React.FC<HighlightsGridProps> = ({ clips, onClipClick }) => {
  return (
    <div className="grid grid-cols-3 gap-4">
      {clips.map((clip, idx) => (
        <Card
          key={idx}
          className="cursor-pointer hover:shadow-lg transition"
          onClick={() => onClipClick?.(clip)}
        >
          <CardContent className="p-4">
            <div className="aspect-video bg-gray-200 rounded-lg mb-3 flex items-center justify-center">
              <div className="text-4xl">🎬</div>
            </div>
            <div className="font-medium capitalize">{clip.eventType}</div>
            <div className="text-xs text-gray-600">{clip.title}</div>
            <div className="text-xs text-gray-500 mt-1">
              {((clip.endFrame - clip.startFrame) / 25).toFixed(1)}s
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
};

export default AnalyticsDashboard;

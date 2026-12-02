/**
 * Highlight Generation System
 * Phase 12-13: Auto-generates highlight clips from detected events
 * Creates clips for goals, skills, tackles, saves, and other memorable moments
 */

import { supabase } from '@/lib/supabase';
import type { FootballEvent } from '@/lib/event-detector';

export interface HighlightClip {
  id?: string;
  matchId: string;
  eventType: string;
  eventId?: string;
  startFrame: number;
  endFrame: number;
  startTime: number; // seconds
  endTime: number; // seconds
  duration: number; // seconds
  title: string;
  description?: string;
  playerId?: number;
  team?: 'home' | 'away';
  confidenceScore: number; // 0-1
  priority: number; // 1-10, higher = more important
  storageUrl?: string;
  thumbnailUrl?: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  createdAt?: Date;
}

export interface HighlightReel {
  matchId: string;
  title: string;
  duration: number; // total seconds
  clips: HighlightClip[];
  startTime: number;
  endTime: number;
  createdAt?: Date;
}

/**
 * Highlight Generator
 */
export class HighlightGenerator {
  private fps: number = 25; // Frames per second
  private minClipDuration = 3; // seconds
  private maxClipDuration = 30; // seconds

  // Frame offsets around events (in frames)
  private frameOffsets = {
    goal: { before: 150, after: 300 }, // 6s before, 12s after @ 25fps
    shot: { before: 120, after: 180 }, // 5s before, 7s after
    corner: { before: 60, after: 180 }, // 2s before, 7s after
    tackle: { before: 45, after: 90 }, // 1.8s before, 3.6s after
    foul: { before: 60, after: 120 }, // 2.4s before, 4.8s after
    header: { before: 60, after: 90 }, // 2.4s before, 3.6s after
    save: { before: 45, after: 90 }, // 1.8s before, 3.6s after
    dribble: { before: 30, after: 120 }, // 1.2s before, 4.8s after
    default: { before: 60, after: 120 }, // 2.4s before, 4.8s after
  };

  /**
   * Generate highlight clip from event
   */
  generateClipFromEvent(
    matchId: string,
    event: FootballEvent,
    totalFrames: number
  ): HighlightClip {
    const eventType = event.type;
    const offsets = this.frameOffsets[eventType as keyof typeof this.frameOffsets] || 
                   this.frameOffsets.default;

    let startFrame = Math.max(0, event.frameIndex - offsets.before);
    let endFrame = Math.min(totalFrames - 1, event.frameIndex + offsets.after);

    // Validate minimum duration
    if (endFrame - startFrame < this.minClipDuration * this.fps) {
      endFrame = Math.min(totalFrames - 1, startFrame + this.minClipDuration * this.fps);
    }

    // Cap maximum duration
    if (endFrame - startFrame > this.maxClipDuration * this.fps) {
      endFrame = startFrame + this.maxClipDuration * this.fps;
    }

    const duration = (endFrame - startFrame) / this.fps;
    const priority = this.calculatePriority(eventType, event.confidence);

    return {
      matchId,
      eventType,
      eventId: event.eventId,
      startFrame,
      endFrame,
      startTime: startFrame / this.fps,
      endTime: endFrame / this.fps,
      duration,
      title: this.generateClipTitle(eventType, event),
      description: this.generateClipDescription(eventType, event),
      playerId: event.playerId,
      team: event.team,
      confidenceScore: event.confidence,
      priority,
      status: 'pending',
    };
  }

  /**
   * Generate multiple clips from events
   */
  generateClipsFromEvents(
    matchId: string,
    events: FootballEvent[],
    totalFrames: number
  ): HighlightClip[] {
    // Filter high-confidence events
    const importantEvents = events.filter((e) => e.confidence > 0.6);

    const clips = importantEvents.map((event) =>
      this.generateClipFromEvent(matchId, event, totalFrames)
    );

    // Sort by priority
    clips.sort((a, b) => b.priority - a.priority);

    return clips;
  }

  /**
   * Merge overlapping clips
   */
  mergeOverlappingClips(clips: HighlightClip[]): HighlightClip[] {
    if (clips.length === 0) return [];

    const sorted = [...clips].sort((a, b) => a.startFrame - b.startFrame);
    const merged: HighlightClip[] = [];

    let current = sorted[0];

    for (let i = 1; i < sorted.length; i++) {
      const next = sorted[i];

      // Check for overlap (with 30 frame buffer)
      if (next.startFrame <= current.endFrame + 30) {
        // Merge clips
        current = {
          ...current,
          endFrame: Math.max(current.endFrame, next.endFrame),
          endTime: Math.max(current.endTime, next.endTime),
          duration: (Math.max(current.endFrame, next.endFrame) - current.startFrame) / this.fps,
          priority: Math.max(current.priority, next.priority),
          title: `${current.title} + ${next.title}`,
        };
      } else {
        // No overlap, add current and start new
        merged.push(current);
        current = next;
      }
    }

    merged.push(current);
    return merged;
  }

  /**
   * Filter clips to create a cohesive reel
   */
  selectBestClips(clips: HighlightClip[], maxDuration: number = 180): HighlightClip[] {
    // Sort by priority
    const sorted = [...clips].sort((a, b) => b.priority - a.priority);

    const selected: HighlightClip[] = [];
    let totalDuration = 0;

    for (const clip of sorted) {
      if (totalDuration + clip.duration <= maxDuration) {
        selected.push(clip);
        totalDuration += clip.duration;
      }
    }

    // Sort by start time for playback
    selected.sort((a, b) => a.startFrame - b.startFrame);

    return selected;
  }

  /**
   * Create highlight reel
   */
  createHighlightReel(
    matchId: string,
    clips: HighlightClip[],
    title: string = 'Match Highlights'
  ): HighlightReel {
    const totalDuration = clips.reduce((sum, clip) => sum + clip.duration, 0);
    const minTime = Math.min(...clips.map((c) => c.startTime));
    const maxTime = Math.max(...clips.map((c) => c.endTime));

    return {
      matchId,
      title,
      duration: totalDuration,
      clips,
      startTime: minTime,
      endTime: maxTime,
      createdAt: new Date(),
    };
  }

  /**
   * Save highlight clip to database
   */
  async saveHighlightClip(clip: HighlightClip): Promise<string> {
    const { data, error } = await supabase
      .from('highlight_segments')
      .insert({
        match_id: clip.matchId,
        event_id: clip.eventId ? parseInt(clip.eventId) : null,
        start_frame: clip.startFrame,
        end_frame: clip.endFrame,
        segment_title: clip.title,
        segment_description: clip.description,
        event_type: clip.eventType,
        player_id: clip.playerId,
      })
      .select('id')
      .single();

    if (error) throw error;
    return data.id;
  }

  /**
   * Load highlight clips for match
   */
  async loadHighlightClips(matchId: string): Promise<HighlightClip[]> {
    const { data, error } = await supabase
      .from('highlight_segments')
      .select('*')
      .eq('match_id', matchId)
      .order('start_frame', { ascending: true });

    if (error) throw error;

    return (data || []).map((row: any) => ({
      id: row.id,
      matchId: row.match_id,
      eventType: row.event_type,
      eventId: row.event_id,
      startFrame: row.start_frame,
      endFrame: row.end_frame,
      startTime: row.start_frame / this.fps,
      endTime: row.end_frame / this.fps,
      duration: (row.end_frame - row.start_frame) / this.fps,
      title: row.segment_title,
      description: row.segment_description,
      playerId: row.player_id,
      confidenceScore: 0.8,
      priority: 5,
      status: 'completed',
    }));
  }

  /**
   * Queue clip for video generation
   */
  async queueClipForGeneration(clip: HighlightClip): Promise<void> {
    // Save clip to database with 'processing' status
    const clipId = await this.saveHighlightClip(clip);

    // Queue to background worker (e.g., Redis queue)
    const response = await fetch('/api/queue-video-generation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clipId,
        matchId: clip.matchId,
        startFrame: clip.startFrame,
        endFrame: clip.endFrame,
        title: clip.title,
      }),
    });

    if (!response.ok) {
      throw new Error('Failed to queue video generation');
    }
  }

  /**
   * Generate video file from clip
   * This would be called by a backend video processing service
   */
  async generateVideoClip(
    clipData: {
      frameDirectory: string;
      startFrame: number;
      endFrame: number;
      fps: number;
      resolution: { width: number; height: number };
      outputFormat: 'mp4' | 'webm' | 'mov';
    }
  ): Promise<Blob> {
    // This would typically call a backend service using FFmpeg
    // or similar video processing library

    const response = await fetch('/api/generate-video-clip', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(clipData),
    });

    if (!response.ok) {
      throw new Error('Failed to generate video clip');
    }

    return response.blob();
  }

  // =========================================================================
  // Helper methods
  // =========================================================================

  /**
   * Calculate priority score for clip
   */
  private calculatePriority(eventType: string, confidence: number): number {
    const basePriority: Record<string, number> = {
      goal: 10,
      shot: 8,
      save: 8,
      header: 7,
      tackle: 6,
      corner: 5,
      foul: 6,
      dribble: 5,
      pass: 2,
      default: 4,
    };

    const base = basePriority[eventType] || basePriority.default;
    return Math.round(base * confidence);
  }

  /**
   * Generate clip title
   */
  private generateClipTitle(eventType: string, event: FootballEvent): string {
    const titles: Record<string, string> = {
      goal: '⚽ GOAL!',
      shot: '🎯 SHOT',
      save: '🥅 SAVE',
      tackle: '⚔️ TACKLE',
      corner: '🎯 CORNER',
      foul: '📌 FOUL',
      dribble: '💨 DRIBBLE',
      header: '🤕 HEADER',
      pass: '➡️ PASS',
    };

    return titles[eventType] || eventType.toUpperCase();
  }

  /**
   * Generate clip description
   */
  private generateClipDescription(eventType: string, event: FootballEvent): string {
    const team = event.team ? `${event.team} team` : 'Team';
    const player = event.playerId ? `Player #${event.playerId}` : 'Player';

    const descriptions: Record<string, string> = {
      goal: `${player} scores! ${team} celebrates.`,
      shot: `${player} takes a shot on goal.`,
      save: `${player} makes an incredible save.`,
      tackle: `${player} makes a strong tackle.`,
      corner: `${team} gets a corner kick.`,
      foul: `${player} commits a foul.`,
      dribble: `${player} dribbles past defenders.`,
      header: `${player} heads the ball.`,
      pass: `${player} completes a pass.`,
    };

    return descriptions[eventType] || `${eventType} event with ${(event.confidence * 100).toFixed(0)}% confidence`;
  }

  /**
   * Set FPS for calculations
   */
  setFPS(fps: number): void {
    this.fps = fps;
  }

  /**
   * Set frame offsets for event types
   */
  setFrameOffsets(offsets: Record<string, { before: number; after: number }>): void {
    this.frameOffsets = {
      ...this.frameOffsets,
      ...offsets,
    };
  }
}

/**
 * Factory function
 */
export function createHighlightGenerator(fps: number = 25): HighlightGenerator {
  const generator = new HighlightGenerator();
  generator.setFPS(fps);
  return generator;
}

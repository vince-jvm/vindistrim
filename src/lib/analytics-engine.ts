/**
 * Analytics Calculation Engine
 * Phase 6: Calculates physical, tactical, and technical metrics for players and teams
 * Computes: distance, speed, acceleration, formation, compactness, etc.
 */

import type { FrameDetections, Detection, TrackingState } from '@/lib/detection-tracker';

export interface PlayerAnalytics {
  trackId: number;
  classType: string;
  tacticalScore?: number | null;
  mentalScore?: number | null;
  technicalScore?: number | null;
  physicalScore?: number | null;
  dnaScore?: number | null;

  // Physical metrics
  distanceCovered: number; // meters
  maxSpeed: number; // m/s
  avgSpeed: number; // m/s
  sprintCount: number;
  sprintDistance: number; // meters
  accelerationCount: number;
  maxAcceleration: number; // m/s²
  decelerationCount: number;
  maxDeceleration: number; // m/s²

  // Movement patterns
  idle_time: number; // percentage
  walking_distance: number; // meters
  jogging_distance: number; // meters
  sprinting_distance: number; // meters

  // Possession (if tracking ball)
  ballTouches: number;
  ballProximity: number; // average distance to ball

  // Position
  avgX: number;
  avgY: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;

  // Derived metrics
  activeTimePercentage: number;
  intensityIndex: number; // 0-1
  workloadIndex: number; // 0-1
}

export interface TeamAnalytics {
  team: 'home' | 'away';

  // Aggregate physical
  totalDistance: number;
  avgPlayerDistance: number;
  maxPlayerDistance: number;
  avgTeamSpeed: number;

  // Formation
  formationShape: string; // e.g., "4-3-3"
  defensiveLineX: number; // average x position
  midfieldLineX: number;
  attackingLineX: number;

  // Compactness
  defensiveCompactness: number; // 0-1, lower is tighter
  overallCompactness: number;

  // Pressing
  pressureIntensity: number; // 0-1
  highPressingZoneArea: number; // percentage of pitch

  // Spacing
  avgTeamSpacing: number; // average distance between players
}

export interface MatchAnalytics {
  home: TeamAnalytics;
  away: TeamAnalytics;
  players: Map<number, PlayerAnalytics>;
  ballStats?: BallStats;
}

export interface BallStats {
  totalDistance: number; // movement distance
  avgHeight: number; // meters
  maxHeight: number; // meters
  distanceToGoal: number; // current
  positionHistory: Array<{ x: number; y: number; timestamp: number }>;
}

// Speed thresholds (m/s)
const SPEED_THRESHOLDS = {
  stationary: 0.5,
  walking: 2,
  jogging: 4.2,
  sprinting: 7, // Elite threshold: 7+ m/s
};

/**
 * Analytics Engine
 */
export class AnalyticsEngine {
  private pixelsPerMeter: number = 1; // Will be calibrated
  private frameDataHistory: FrameDetections[] = [];
  private trackedPlayers: Map<number, PlayerAnalytics> = new Map();

  constructor() {}

  /**
   * Set pixel-to-meter calibration
   * Based on known field dimensions
   */
  setCalibration(pixelsPerMeter: number): void {
    this.pixelsPerMeter = pixelsPerMeter;
  }

  /**
   * Process frame detections
   */
  processFrame(frameDetections: FrameDetections): void {
    this.frameDataHistory.push(frameDetections);
    this.updatePlayerAnalytics(frameDetections);
  }

  /**
   * Update analytics for each player in frame
   */
  private updatePlayerAnalytics(frameDetections: FrameDetections): void {
    for (const detection of frameDetections.detections) {
      if (detection.class !== 'player') continue;

      const trackId = detection.id;

      if (!this.trackedPlayers.has(trackId)) {
        this.trackedPlayers.set(trackId, {
          trackId,
          classType: detection.class,
          distanceCovered: 0,
          maxSpeed: 0,
          avgSpeed: 0,
          sprintCount: 0,
          sprintDistance: 0,
          accelerationCount: 0,
          maxAcceleration: 0,
          decelerationCount: 0,
          maxDeceleration: 0,
          idle_time: 0,
          walking_distance: 0,
          jogging_distance: 0,
          sprinting_distance: 0,
          ballTouches: 0,
          ballProximity: 0,
          avgX: detection.centerX,
          avgY: detection.centerY,
          startX: detection.centerX,
          startY: detection.centerY,
          endX: detection.centerX,
          endY: detection.centerY,
          activeTimePercentage: 0,
          intensityIndex: 0,
          workloadIndex: 0,
        });
      }

      const analytics = this.trackedPlayers.get(trackId)!;
      analytics.endX = detection.centerX;
      analytics.endY = detection.centerY;

      // Calculate movement from previous frame
      if (this.frameDataHistory.length >= 2) {
        const prevFrame = this.frameDataHistory[this.frameDataHistory.length - 2];
        const prevDetection = prevFrame.detections.find((d) => d.id === trackId);

        if (prevDetection) {
          this.calculateMovementMetrics(analytics, prevDetection, detection, frameDetections);
        }
      }
    }
  }

  /**
   * Calculate movement metrics between frames
   */
  private calculateMovementMetrics(
    analytics: PlayerAnalytics,
    prevDetection: Detection,
    currentDetection: Detection,
    currentFrame: FrameDetections
  ): void {
    // Distance in pixels
    const dx = currentDetection.centerX - prevDetection.centerX;
    const dy = currentDetection.centerY - prevDetection.centerY;
    const pixelDistance = Math.sqrt(dx * dx + dy * dy);
    const distance = (pixelDistance / currentFrame.processingTimeMs) * 1000 * this.pixelsPerMeter; // meters

    analytics.distanceCovered += Math.max(0, distance);

    // Speed (m/s)
    const timeDelta = (currentFrame.timestamp - (this.frameDataHistory[this.frameDataHistory.length - 2]?.timestamp || 0)) / 1000;
    const speed = timeDelta > 0 ? distance / timeDelta : 0;

    // Update speed stats
    if (speed > analytics.maxSpeed) {
      analytics.maxSpeed = speed;
    }

    // Classify movement
    if (speed < SPEED_THRESHOLDS.stationary) {
      analytics.idle_time++;
    } else if (speed < SPEED_THRESHOLDS.walking) {
      analytics.walking_distance += distance;
    } else if (speed < SPEED_THRESHOLDS.jogging) {
      analytics.jogging_distance += distance;
    } else if (speed >= SPEED_THRESHOLDS.sprinting) {
      analytics.sprintCount++;
      analytics.sprinting_distance += distance;
    }

    // Acceleration
    const prevSpeed = this.getPreviousSpeed(analytics.trackId);
    if (prevSpeed !== null) {
      const acceleration = (speed - prevSpeed) / (timeDelta || 1);

      if (acceleration > 0) {
        analytics.accelerationCount++;
        if (acceleration > analytics.maxAcceleration) {
          analytics.maxAcceleration = acceleration;
        }
      } else if (acceleration < 0) {
        analytics.decelerationCount++;
        const deceleration = Math.abs(acceleration);
        if (deceleration > analytics.maxDeceleration) {
          analytics.maxDeceleration = deceleration;
        }
      }
    }
  }

  /**
   * Get previous speed for a player
   */
  private getPreviousSpeed(trackId: number): number | null {
    if (this.frameDataHistory.length < 2) return null;

    const prevFrame = this.frameDataHistory[this.frameDataHistory.length - 2];
    const prevDetection = prevFrame.detections.find((d) => d.id === trackId);

    if (!prevDetection) return null;

    const currentFrame = this.frameDataHistory[this.frameDataHistory.length - 1];
    const currentDetection = currentFrame.detections.find((d) => d.id === trackId);

    if (!currentDetection) return null;

    const dx = currentDetection.centerX - prevDetection.centerX;
    const dy = currentDetection.centerY - prevDetection.centerY;
    const pixelDistance = Math.sqrt(dx * dx + dy * dy);
    const distance = pixelDistance * this.pixelsPerMeter;

    const timeDelta = (currentFrame.timestamp - prevFrame.timestamp) / 1000;
    return timeDelta > 0 ? distance / timeDelta : 0;
  }

  /**
   * Finalize player analytics after all frames processed
   */
  finalizePlayerAnalytics(): Map<number, PlayerAnalytics> {
    const frameCount = this.frameDataHistory.length;

    for (const analytics of this.trackedPlayers.values()) {
      // Average speed
      analytics.avgSpeed = analytics.distanceCovered / Math.max(frameCount / 25, 1); // Assuming 25 fps

      // Active time percentage
      const totalFrames = frameCount;
      const idleFrames = analytics.idle_time;
      analytics.activeTimePercentage = ((totalFrames - idleFrames) / totalFrames) * 100;

      // Intensity index (0-1)
      const maxPossibleDistance = 150; // Reasonable max for a 90-min match
      analytics.intensityIndex = Math.min(1, analytics.distanceCovered / maxPossibleDistance);

      // Workload index (combines distance and high-intensity efforts)
      const sprintLoad = (analytics.sprinting_distance / analytics.distanceCovered) * 0.5;
      const accelerationLoad = (analytics.accelerationCount / frameCount) * 0.3;
      const distanceLoad = analytics.intensityIndex * 0.2;
      analytics.workloadIndex = Math.min(1, sprintLoad + accelerationLoad + distanceLoad);
    }

    return this.trackedPlayers;
  }

  /**
   * Calculate team analytics
   */
  calculateTeamAnalytics(team: 'home' | 'away'): TeamAnalytics {
    const teamPlayers = Array.from(this.trackedPlayers.values()).filter(
      (p) => p.classType === 'player' // Filter by team if available
    );

    const distances = teamPlayers.map((p) => p.distanceCovered);
    const totalDistance = distances.reduce((a, b) => a + b, 0);
    const avgPlayerDistance = distances.length > 0 ? totalDistance / distances.length : 0;
    const maxPlayerDistance = Math.max(...distances, 0);

    const speeds = teamPlayers.map((p) => p.avgSpeed);
    const avgTeamSpeed = speeds.length > 0 ? speeds.reduce((a, b) => a + b) / speeds.length : 0;

    // Formation analysis (simplified)
    const positions = teamPlayers.map((p) => ({ x: p.avgX, y: p.avgY }));
    const defensiveLine = this.calculateLinePosition(positions, 'defensive');
    const midfieldLine = this.calculateLinePosition(positions, 'midfield');
    const attackingLine = this.calculateLinePosition(positions, 'attacking');

    // Compactness
    const defensiveCompactness = this.calculateCompactness(
      positions.slice(0, Math.ceil(positions.length / 3))
    );
    const overallCompactness = this.calculateCompactness(positions);

    return {
      team,
      totalDistance,
      avgPlayerDistance,
      maxPlayerDistance,
      avgTeamSpeed,
      formationShape: '4-3-3', // Placeholder
      defensiveLineX: defensiveLine,
      midfieldLineX: midfieldLine,
      attackingLineX: attackingLine,
      defensiveCompactness,
      overallCompactness,
      pressureIntensity: 0.65, // Placeholder
      highPressingZoneArea: 0.3, // Placeholder
      avgTeamSpacing: this.calculateAverageSpacing(positions),
    };
  }

  /**
   * Calculate defensive/midfield/attacking line position
   */
  private calculateLinePosition(positions: Array<{ x: number; y: number }>, line: string): number {
    if (positions.length === 0) return 0;

    const sorted = positions.sort((a, b) => a.x - b.x);

    if (line === 'defensive') {
      return sorted[0].x; // Deepest defender
    } else if (line === 'attacking') {
      return sorted[sorted.length - 1].x; // Most advanced attacker
    } else {
      // Midfield
      return sorted[Math.floor(sorted.length / 2)].x;
    }
  }

  /**
   * Calculate team compactness (how close players are)
   */
  private calculateCompactness(positions: Array<{ x: number; y: number }>): number {
    if (positions.length < 2) return 0;

    let sumDistance = 0;
    let count = 0;

    for (let i = 0; i < positions.length; i++) {
      for (let j = i + 1; j < positions.length; j++) {
        const dx = positions[i].x - positions[j].x;
        const dy = positions[i].y - positions[j].y;
        sumDistance += Math.sqrt(dx * dx + dy * dy);
        count++;
      }
    }

    const avgDistance = sumDistance / Math.max(count, 1);
    const maxDistance = Math.sqrt(1920 * 1920 + 1080 * 1080); // Diagonal of 1920x1080

    // Normalize: 0 = tight (good), 1 = spread out
    return Math.max(0, Math.min(1, avgDistance / (maxDistance / 2)));
  }

  /**
   * Calculate average spacing between players
   */
  private calculateAverageSpacing(positions: Array<{ x: number; y: number }>): number {
    return this.calculateCompactness(positions) * 30; // Scale to meters
  }

  /**
   * Get final match analytics
   */
  getMatchAnalytics(): MatchAnalytics {
    const playerAnalytics = this.finalizePlayerAnalytics();
    const homeTeam = this.calculateTeamAnalytics('home');
    const awayTeam = this.calculateTeamAnalytics('away');

    return {
      home: homeTeam,
      away: awayTeam,
      players: playerAnalytics,
    };
  }

  /**
   * Reset engine
   */
  reset(): void {
    this.frameDataHistory = [];
    this.trackedPlayers.clear();
  }

  /**
   * Get frame count
   */
  getFrameCount(): number {
    return this.frameDataHistory.length;
  }
}

/**
 * Factory function
 */
export function createAnalyticsEngine(): AnalyticsEngine {
  return new AnalyticsEngine();
}

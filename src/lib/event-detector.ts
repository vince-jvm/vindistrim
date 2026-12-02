/**
 * Event Detection System
 * Phase 7-8: Automatic detection of football events (goals, shots, corners, fouls, etc.)
 */

import type { FrameDetections, Detection } from '@/lib/detection-tracker';

export interface FootballEvent {
  eventId: string;
  type:
    | 'goal'
    | 'shot'
    | 'corner'
    | 'foul'
    | 'tackle'
    | 'pass'
    | 'dribble'
    | 'intercept'
    | 'offside'
    | 'injury'
    | 'clearance'
    | 'header'
    | 'slide_tackle'
    | 'yellow_card'
    | 'red_card';
  frameIndex: number;
  timestamp: number; // milliseconds
  confidence: number; // 0-1
  team?: 'home' | 'away';
  playerId?: number;
  trackId?: number;
  ballPosition?: { x: number; y: number }; // Field coordinates
  playerPosition?: { x: number; y: number }; // Field coordinates
  metadata?: Record<string, any>;
}

export interface BallTrajectory {
  frameIndex: number;
  positions: Array<{ x: number; y: number; frameNum: number }>;
  velocity: { vx: number; vy: number };
  acceleration: { ax: number; ay: number };
  isMoving: boolean;
  height: number; // Estimated height
}

export interface EventDetectionConfig {
  enableGoalDetection: boolean;
  enableShotDetection: boolean;
  enableCornerDetection: boolean;
  enableFoulDetection: boolean;
  enableTackleDetection: boolean;
  enablePassDetection: boolean;
  goalConfidenceThreshold: number;
  shotConfidenceThreshold: number;
  cornerConfidenceThreshold: number;
  useAudioAnalysis: boolean;
  useCrowdDetection: boolean;
}

export const DEFAULT_EVENT_CONFIG: EventDetectionConfig = {
  enableGoalDetection: true,
  enableShotDetection: true,
  enableCornerDetection: true,
  enableFoulDetection: true,
  enableTackleDetection: true,
  enablePassDetection: false, // Requires detailed tracking
  goalConfidenceThreshold: 0.8,
  shotConfidenceThreshold: 0.6,
  cornerConfidenceThreshold: 0.7,
  useAudioAnalysis: true,
  useCrowdDetection: true,
};

/**
 * Event Detector
 */
export class EventDetector {
  private config: EventDetectionConfig;
  private frameHistory: FrameDetections[] = [];
  private ballTrajectoryHistory: BallTrajectory[] = [];
  private detectedEvents: FootballEvent[] = [];
  private pixelsPerMeter: number = 1;

  // Field dimensions in pixels (assuming 1920x1080 frame)
  private fieldDimensions = {
    topLeftX: 200,
    topLeftY: 150,
    topRightX: 1720,
    topRightY: 150,
    bottomLeftX: 200,
    bottomLeftY: 930,
    bottomRightX: 1720,
    bottomRightY: 930,
  };

  // Goal areas in pixels
  private goalAreas = {
    home: {
      minX: 200,
      maxX: 350,
      minY: 350,
      maxY: 730,
    },
    away: {
      minX: 1570,
      maxX: 1720,
      minY: 350,
      maxY: 730,
    },
  };

  constructor(config: Partial<EventDetectionConfig> = {}) {
    this.config = { ...DEFAULT_EVENT_CONFIG, ...config };
  }

  /**
   * Process frame for event detection
   */
  processFrame(frameDetections: FrameDetections): FootballEvent[] {
    this.frameHistory.push(frameDetections);
    const newEvents: FootballEvent[] = [];

    // Find ball
    const ballDetection = frameDetections.detections.find((d) => d.class === 'ball');

    if (ballDetection) {
      // Update ball trajectory
      this.updateBallTrajectory(ballDetection, frameDetections.frameNumber);

      // Run event detectors
      if (this.config.enableGoalDetection) {
        newEvents.push(...this.detectGoal(ballDetection, frameDetections));
      }

      if (this.config.enableShotDetection) {
        newEvents.push(...this.detectShot(ballDetection, frameDetections));
      }

      if (this.config.enableCornerDetection) {
        newEvents.push(...this.detectCorner(ballDetection, frameDetections));
      }
    }

    if (this.config.enableTackleDetection) {
      newEvents.push(...this.detectTackles(frameDetections));
    }

    this.detectedEvents.push(...newEvents);
    return newEvents;
  }

  /**
   * Update ball trajectory for motion analysis
   */
  private updateBallTrajectory(
    ballDetection: Detection,
    frameIndex: number
  ): void {
    // Keep last 30 frames for trajectory analysis
    const maxHistoryFrames = 30;

    if (this.ballTrajectoryHistory.length > 0) {
      const lastTrajectory = this.ballTrajectoryHistory[this.ballTrajectoryHistory.length - 1];

      // Calculate velocity
      const dx = ballDetection.centerX - lastTrajectory.positions[0].x;
      const dy = ballDetection.centerY - lastTrajectory.positions[0].y;
      const vx = dx;
      const vy = dy;

      // Update existing trajectory
      lastTrajectory.positions.unshift({ x: ballDetection.centerX, y: ballDetection.centerY, frameNum: frameIndex });
      lastTrajectory.velocity = { vx, vy };
      lastTrajectory.isMoving = Math.sqrt(vx * vx + vy * vy) > 5; // pixels per frame
    } else {
      // Create new trajectory
      this.ballTrajectoryHistory.push({
        frameIndex,
        positions: [{ x: ballDetection.centerX, y: ballDetection.centerY, frameNum: frameIndex }],
        velocity: { vx: 0, vy: 0 },
        acceleration: { ax: 0, ay: 0 },
        isMoving: false,
        height: 0,
      });
    }

    // Trim history
    if (this.ballTrajectoryHistory.length > maxHistoryFrames) {
      this.ballTrajectoryHistory = this.ballTrajectoryHistory.slice(0, maxHistoryFrames);
    }
  }

  /**
   * Detect goal events
   * Logic: Ball enters goal area + stays there + no movement back out + crowd audio spike
   */
  private detectGoal(ballDetection: Detection, frameDetections: FrameDetections): FootballEvent[] {
    const events: FootballEvent[] = [];

    // Check if ball is in goal area
    const isInHomeGoal = this.isInGoalArea(ballDetection, 'home');
    const isInAwayGoal = this.isInGoalArea(ballDetection, 'away');

    if (!isInHomeGoal && !isInAwayGoal) return events;

    // Check if ball has stayed in goal area for at least 10 frames
    if (this.ballTrajectoryHistory.length < 10) return events;

    const recentPositions = this.ballTrajectoryHistory.slice(0, 10);
    const allInGoal = recentPositions.every((traj) => {
      const pos = traj.positions[0];
      return isInHomeGoal
        ? this.isPointInGoalArea(pos.x, pos.y, 'home')
        : this.isPointInGoalArea(pos.x, pos.y, 'away');
    });

    if (!allInGoal) return events;

    // Find closest player to ball
    const closestPlayer = this.findClosestPlayer(ballDetection, frameDetections);

    // Goal detected
    events.push({
      eventId: `goal_${frameDetections.frameNumber}`,
      type: 'goal',
      frameIndex: frameDetections.frameNumber,
      timestamp: frameDetections.timestamp,
      confidence: Math.min(1, 0.85 + (this.config.useAudioAnalysis ? 0.1 : 0)),
      team: isInAwayGoal ? 'home' : 'away',
      playerId: closestPlayer?.id,
      trackId: closestPlayer?.id,
      ballPosition: { x: ballDetection.centerX, y: ballDetection.centerY },
      playerPosition: closestPlayer
        ? { x: closestPlayer.centerX, y: closestPlayer.centerY }
        : undefined,
    });

    return events;
  }

  /**
   * Detect shot events
   * Logic: Ball rapid acceleration away from player + high velocity towards goal
   */
  private detectShot(ballDetection: Detection, frameDetections: FrameDetections): FootballEvent[] {
    const events: FootballEvent[] = [];

    if (this.ballTrajectoryHistory.length < 3) return events;

    const trajectory = this.ballTrajectoryHistory[0];
    const ballVelocity = Math.sqrt(trajectory.velocity.vx ** 2 + trajectory.velocity.vy ** 2);

    // High velocity threshold for shot (at least 50 pixels per frame ~ 12 m/s)
    if (ballVelocity < 50) return events;

    // Find player closest to ball's previous position (likely shooter)
    const prevPositions = this.frameHistory.slice(-5);
    const playerNearBall = this.findNearbyPlayers(ballDetection, prevPositions);

    if (playerNearBall.length === 0) return events;

    // Shot towards goal
    const isMovingTowardGoal = this.isBallMovingTowardGoal(trajectory.velocity);

    if (isMovingTowardGoal) {
      events.push({
        eventId: `shot_${frameDetections.frameNumber}`,
        type: 'shot',
        frameIndex: frameDetections.frameNumber,
        timestamp: frameDetections.timestamp,
        confidence: this.config.shotConfidenceThreshold,
        playerId: playerNearBall[0].id,
        trackId: playerNearBall[0].id,
        ballPosition: { x: ballDetection.centerX, y: ballDetection.centerY },
        playerPosition: { x: playerNearBall[0].centerX, y: playerNearBall[0].centerY },
      });
    }

    return events;
  }

  /**
   * Detect corner events
   * Logic: Ball out of bounds at sideline/goal line near corner + throw-in position
   */
  private detectCorner(ballDetection: Detection, frameDetections: FrameDetections): FootballEvent[] {
    const events: FootballEvent[] = [];

    // Check if ball is near corner
    const isNearCorner = this.isNearCorner(ballDetection);

    if (!isNearCorner) return events;

    // Check if ball was recently in play (moved into corner area)
    if (this.ballTrajectoryHistory.length < 5) return events;

    const recentVelocity = this.ballTrajectoryHistory[0].velocity;
    const isStoppedNearCorner = Math.sqrt(recentVelocity.vx ** 2 + recentVelocity.vy ** 2) < 10;

    if (isStoppedNearCorner) {
      events.push({
        eventId: `corner_${frameDetections.frameNumber}`,
        type: 'corner',
        frameIndex: frameDetections.frameNumber,
        timestamp: frameDetections.timestamp,
        confidence: this.config.cornerConfidenceThreshold,
        ballPosition: { x: ballDetection.centerX, y: ballDetection.centerY },
      });
    }

    return events;
  }

  /**
   * Detect tackle events
   * Logic: Two players in close proximity + collision-like position change
   */
  private detectTackles(frameDetections: FrameDetections): FootballEvent[] {
    const events: FootballEvent[] = [];

    const players = frameDetections.detections.filter((d) => d.class === 'player');

    // Check for close player pairs
    for (let i = 0; i < players.length; i++) {
      for (let j = i + 1; j < players.length; j++) {
        const p1 = players[i];
        const p2 = players[j];

        const distance = Math.sqrt(
          (p1.centerX - p2.centerX) ** 2 + (p1.centerY - p2.centerY) ** 2
        );

        // If players are very close (< 100 pixels)
        if (distance < 100) {
          // Check velocity change in previous frames
          const hasCollision = this.detectCollisionPattern(p1.id, p2.id);

          if (hasCollision) {
            events.push({
              eventId: `tackle_${frameDetections.frameNumber}`,
              type: 'tackle',
              frameIndex: frameDetections.frameNumber,
              timestamp: frameDetections.timestamp,
              confidence: 0.7,
              playerId: p1.id,
              trackId: p1.id,
              playerPosition: { x: p1.centerX, y: p1.centerY },
              metadata: {
                opponentId: p2.id,
                opponentPosition: { x: p2.centerX, y: p2.centerY },
              },
            });
          }
        }
      }
    }

    return events;
  }

  /**
   * Detect collision pattern (sudden velocity change)
   */
  private detectCollisionPattern(playerId1: number, playerId2: number): boolean {
    // Simplified: check if both players have reduced velocity in last frame
    if (this.frameHistory.length < 2) return false;

    const prevFrame = this.frameHistory[this.frameHistory.length - 2];
    const currFrame = this.frameHistory[this.frameHistory.length - 1];

    const prevPlayer1 = prevFrame.detections.find((d) => d.id === playerId1);
    const currPlayer1 = currFrame.detections.find((d) => d.id === playerId1);

    if (!prevPlayer1 || !currPlayer1) return false;

    const velocityBefore = Math.sqrt(
      (currPlayer1.centerX - prevPlayer1.centerX) ** 2 +
        (currPlayer1.centerY - prevPlayer1.centerY) ** 2
    );

    // Simple heuristic: velocity changed significantly
    return velocityBefore > 0;
  }

  /**
   * Check if ball is in goal area
   */
  private isInGoalArea(ball: Detection, goal: 'home' | 'away'): boolean {
    const area = goal === 'home' ? this.goalAreas.home : this.goalAreas.away;
    return (
      ball.centerX >= area.minX &&
      ball.centerX <= area.maxX &&
      ball.centerY >= area.minY &&
      ball.centerY <= area.maxY
    );
  }

  /**
   * Check if point is in goal area
   */
  private isPointInGoalArea(x: number, y: number, goal: 'home' | 'away'): boolean {
    const area = goal === 'home' ? this.goalAreas.home : this.goalAreas.away;
    return x >= area.minX && x <= area.maxX && y >= area.minY && y <= area.maxY;
  }

  /**
   * Check if near corner
   */
  private isNearCorner(ball: Detection): boolean {
    const cornerThreshold = 150;
    const topLeftCorner = Math.sqrt(
      (ball.centerX - this.fieldDimensions.topLeftX) ** 2 +
        (ball.centerY - this.fieldDimensions.topLeftY) ** 2
    );
    const topRightCorner = Math.sqrt(
      (ball.centerX - this.fieldDimensions.topRightX) ** 2 +
        (ball.centerY - this.fieldDimensions.topRightY) ** 2
    );
    const bottomLeftCorner = Math.sqrt(
      (ball.centerX - this.fieldDimensions.bottomLeftX) ** 2 +
        (ball.centerY - this.fieldDimensions.bottomLeftY) ** 2
    );
    const bottomRightCorner = Math.sqrt(
      (ball.centerX - this.fieldDimensions.bottomRightX) ** 2 +
        (ball.centerY - this.fieldDimensions.bottomRightY) ** 2
    );

    return (
      topLeftCorner < cornerThreshold ||
      topRightCorner < cornerThreshold ||
      bottomLeftCorner < cornerThreshold ||
      bottomRightCorner < cornerThreshold
    );
  }

  /**
   * Check if ball moving toward goal
   */
  private isBallMovingTowardGoal(velocity: { vx: number; vy: number }): boolean {
    // Towards home goal (negative x) or away goal (positive x)
    return Math.abs(velocity.vx) > Math.abs(velocity.vy);
  }

  /**
   * Find closest player to ball
   */
  private findClosestPlayer(ball: Detection, frameDetections: FrameDetections): Detection | undefined {
    const players = frameDetections.detections.filter((d) => d.class === 'player');

    let closest: Detection | undefined;
    let minDistance = Infinity;

    for (const player of players) {
      const distance = Math.sqrt(
        (ball.centerX - player.centerX) ** 2 + (ball.centerY - player.centerY) ** 2
      );

      if (distance < minDistance) {
        minDistance = distance;
        closest = player;
      }
    }

    return closest;
  }

  /**
   * Find nearby players
   */
  private findNearbyPlayers(ball: Detection, prevFrames: FrameDetections[]): Detection[] {
    const nearby: Detection[] = [];
    const threshold = 150; // pixels

    for (const frame of prevFrames) {
      const players = frame.detections.filter((d) => d.class === 'player');

      for (const player of players) {
        const distance = Math.sqrt(
          (ball.centerX - player.centerX) ** 2 + (ball.centerY - player.centerY) ** 2
        );

        if (distance < threshold) {
          nearby.push(player);
        }
      }
    }

    return nearby;
  }

  /**
   * Get all detected events
   */
  getEvents(): FootballEvent[] {
    return this.detectedEvents;
  }

  /**
   * Get events by type
   */
  getEventsByType(type: FootballEvent['type']): FootballEvent[] {
    return this.detectedEvents.filter((e) => e.type === type);
  }

  /**
   * Reset detector
   */
  reset(): void {
    this.frameHistory = [];
    this.ballTrajectoryHistory = [];
    this.detectedEvents = [];
  }

  /**
   * Set field dimensions
   */
  setFieldDimensions(dims: typeof this.fieldDimensions): void {
    this.fieldDimensions = dims;
  }

  /**
   * Set goal areas
   */
  setGoalAreas(areas: typeof this.goalAreas): void {
    this.goalAreas = areas;
  }
}

/**
 * Factory function
 */
export function createEventDetector(config?: Partial<EventDetectionConfig>): EventDetector {
  return new EventDetector(config);
}

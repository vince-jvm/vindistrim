/**
 * Visualization and Heatmap Service
 * Phase 13-14: Generates heatmaps, tactical visualizations, and pass maps
 */

import type { PlayerAnalytics, TeamAnalytics } from '@/lib/analytics-engine';
import type { FrameDetections, Detection } from '@/lib/detection-tracker';
import { supabase } from '@/lib/supabase';

export interface Heatmap {
  id?: string;
  matchId: string;
  type: 'movement' | 'passing' | 'attacking' | 'defense' | 'possession';
  team?: 'home' | 'away';
  playerId?: number;
  gridCols: number;
  gridRows: number;
  data: number[][]; // Normalized 0-1
  metadata?: {
    minValue?: number;
    maxValue?: number;
    totalEvents?: number;
  };
  createdAt?: Date;
}

export interface PassingMap {
  matchId: string;
  playerId: number;
  completePasses: number;
  incompletePasses: number;
  connections: Array<{
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
    count: number;
    accuracy: number;
  }>;
}

export interface FormationVisualization {
  timestamp: number;
  team: 'home' | 'away';
  formation: string; // e.g. "4-3-3"
  playerPositions: Array<{
    playerId: number;
    x: number; // Field coordinates 0-105
    y: number; // Field coordinates 0-68
    jerseyNumber?: number;
  }>;
  defensiveLineX: number;
  midfieldLineX: number;
  attackingLineX: number;
}

export interface TacticalAnalysis {
  matchId: string;
  homeFormation: FormationVisualization[];
  awayFormation: FormationVisualization[];
  pressing: {
    home: { intensity: number; zone: string };
    away: { intensity: number; zone: string };
  };
  spacing: {
    home: number;
    away: number;
  };
}

/**
 * Heatmap Generator
 */
export class HeatmapGenerator {
  private fieldWidth = 105; // meters
  private fieldHeight = 68; // meters
  private gridCols = 14; // 105/7.5 = 14
  private gridRows = 9; // 68/7.5 = 9

  /**
   * Generate movement heatmap from detection history
   */
  generateMovementHeatmap(
    matchId: string,
    frameHistory: FrameDetections[],
    team?: 'home' | 'away',
    playerId?: number
  ): Heatmap {
    const grid = this.createEmptyGrid();

    for (const frame of frameHistory) {
      for (const detection of frame.detections) {
        // Filter by class and optional team/player
        if (detection.class !== 'player') continue;
        if (playerId && detection.id !== playerId) continue;

        // Normalize pixel coordinates to field percentage
        const gridX = Math.floor((detection.centerX / 1920) * this.gridCols);
        const gridY = Math.floor((detection.centerY / 1080) * this.gridRows);

        if (gridX >= 0 && gridX < this.gridCols && gridY >= 0 && gridY < this.gridRows) {
          grid[gridY][gridX]++;
        }
      }
    }

    // Normalize heatmap
    const normalized = this.normalizeGrid(grid);

    return {
      matchId,
      type: 'movement',
      team,
      playerId,
      gridCols: this.gridCols,
      gridRows: this.gridRows,
      data: normalized,
      metadata: {
        totalEvents: frameHistory.length,
      },
    };
  }

  /**
   * Generate attacking zones heatmap
   */
  generateAttackingHeatmap(
    matchId: string,
    frameHistory: FrameDetections[]
  ): Heatmap {
    const grid = this.createEmptyGrid();

    for (const frame of frameHistory) {
      // Find ball and nearby players
      const ball = frame.detections.find((d) => d.class === 'ball');
      if (!ball) continue;

      // Get players near ball
      for (const detection of frame.detections) {
        if (detection.class !== 'player') continue;

        const distance = Math.sqrt(
          (detection.centerX - ball.centerX) ** 2 +
          (detection.centerY - ball.centerY) ** 2
        );

        // Only count players in attacking possession
        if (distance < 200) {
          const gridX = Math.floor((detection.centerX / 1920) * this.gridCols);
          const gridY = Math.floor((detection.centerY / 1080) * this.gridRows);

          if (gridX >= 0 && gridX < this.gridCols && gridY >= 0 && gridY < this.gridRows) {
            grid[gridY][gridX]++;
          }
        }
      }
    }

    return {
      matchId,
      type: 'attacking',
      gridCols: this.gridCols,
      gridRows: this.gridRows,
      data: this.normalizeGrid(grid),
    };
  }

  /**
   * Generate defensive zones heatmap
   */
  generateDefensiveHeatmap(
    matchId: string,
    frameHistory: FrameDetections[]
  ): Heatmap {
    const grid = this.createEmptyGrid();

    // Count player positions in defensive half (first 40% of field)
    for (const frame of frameHistory) {
      for (const detection of frame.detections) {
        if (detection.class !== 'player') continue;

        // Only count if in defensive half
        if (detection.centerX < 960) { // Assuming 1920px width, defensive half is 0-960
          const gridX = Math.floor((detection.centerX / 1920) * this.gridCols);
          const gridY = Math.floor((detection.centerY / 1080) * this.gridRows);

          if (gridX >= 0 && gridX < this.gridCols && gridY >= 0 && gridY < this.gridRows) {
            grid[gridY][gridX]++;
          }
        }
      }
    }

    return {
      matchId,
      type: 'defense',
      gridCols: this.gridCols,
      gridRows: this.gridRows,
      data: this.normalizeGrid(grid),
    };
  }

  /**
   * Generate passing heatmap (requires pass event data)
   */
  generatePassingHeatmap(
    matchId: string,
    passEvents: Array<{
      fromX: number;
      fromY: number;
      toX: number;
      toY: number;
    }>
  ): Heatmap {
    const grid = this.createEmptyGrid();

    for (const pass of passEvents) {
      const gridX = Math.floor((pass.fromX / 1920) * this.gridCols);
      const gridY = Math.floor((pass.fromY / 1080) * this.gridRows);

      if (gridX >= 0 && gridX < this.gridCols && gridY >= 0 && gridY < this.gridRows) {
        grid[gridY][gridX]++;
      }
    }

    return {
      matchId,
      type: 'passing',
      gridCols: this.gridCols,
      gridRows: this.gridRows,
      data: this.normalizeGrid(grid),
    };
  }

  /**
   * Create empty grid
   */
  private createEmptyGrid(): number[][] {
    return Array(this.gridRows)
      .fill(null)
      .map(() => Array(this.gridCols).fill(0));
  }

  /**
   * Normalize grid values to 0-1
   */
  private normalizeGrid(grid: number[][]): number[][] {
    const flat = grid.flat();
    const max = Math.max(...flat, 1);

    return grid.map((row) =>
      row.map((val) => val / max)
    );
  }

  /**
   * Save heatmap to database
   */
  async saveHeatmap(heatmap: Heatmap): Promise<void> {
    const { error } = await supabase
      .from('heatmaps')
      .insert({
        match_id: heatmap.matchId,
        heatmap_type: heatmap.type,
        player_id: heatmap.playerId,
        team: heatmap.team,
        grid_cols: heatmap.gridCols,
        grid_rows: heatmap.gridRows,
        heatmap_data: heatmap.data,
      });

    if (error) throw error;
  }

  /**
   * Load heatmap from database
   */
  async loadHeatmap(
    matchId: string,
    type: string,
    playerId?: number
  ): Promise<Heatmap | null> {
    let query = supabase
      .from('heatmaps')
      .select('*')
      .eq('match_id', matchId)
      .eq('heatmap_type', type);

    if (playerId) {
      query = query.eq('player_id', playerId);
    }

    const { data, error } = await query.single();

    if (error) return null;
    if (!data) return null;

    return {
      id: data.id,
      matchId: data.match_id,
      type: data.heatmap_type,
      team: data.team,
      playerId: data.player_id,
      gridCols: data.grid_cols,
      gridRows: data.grid_rows,
      data: data.heatmap_data,
    };
  }
}

/**
 * Tactical Visualizer
 */
export class TacticalVisualizer {
  /**
   * Generate formation visualization
   */
  generateFormationVisualization(
    timestamp: number,
    team: 'home' | 'away',
    playerPositions: Array<{
      playerId: number;
      x: number;
      y: number;
      jerseyNumber?: number;
    }>,
    defensiveLineX: number,
    midfieldLineX: number,
    attackingLineX: number
  ): FormationVisualization {
    return {
      timestamp,
      team,
      formation: this.detectFormation(playerPositions),
      playerPositions,
      defensiveLineX,
      midfieldLineX,
      attackingLineX,
    };
  }

  /**
   * Detect formation from player positions
   */
  private detectFormation(positions: Array<{ x: number }>): string {
    // Simplified formation detection based on x positions
    const sorted = positions.sort((a, b) => a.x - b.x);

    const defensive = sorted.filter((p) => p.x < 40).length;
    const midfield = sorted.filter((p) => p.x >= 40 && p.x < 70).length;
    const attacking = sorted.filter((p) => p.x >= 70).length;

    return `${defensive}-${midfield}-${attacking}`;
  }

  /**
   * Calculate pressing intensity
   */
  calculatePressingIntensity(
    frameHistory: FrameDetections[]
  ): { intensity: number; zone: string } {
    let totalPressingEvents = 0;
    let highPressZone = 0;

    for (const frame of frameHistory) {
      // Count close player clusters
      const players = frame.detections.filter((d) => d.class === 'player');

      for (let i = 0; i < players.length; i++) {
        for (let j = i + 1; j < players.length; j++) {
          const distance = Math.sqrt(
            (players[i].centerX - players[j].centerX) ** 2 +
            (players[i].centerY - players[j].centerY) ** 2
          );

          // Close proximity indicates pressing
          if (distance < 150) {
            totalPressingEvents++;

            // Check if in high press zone (attacking half)
            if (players[i].centerX > 960) {
              highPressZone++;
            }
          }
        }
      }
    }

    const intensity = Math.min(1, totalPressingEvents / (frameHistory.length * 5));
    const zone = highPressZone > totalPressingEvents / 2 ? 'high' : 'mid';

    return { intensity, zone };
  }

  /**
   * Calculate average team spacing
   */
  calculateTeamSpacing(positions: Array<{ x: number; y: number }>): number {
    if (positions.length < 2) return 0;

    let totalDistance = 0;
    let count = 0;

    for (let i = 0; i < positions.length; i++) {
      for (let j = i + 1; j < positions.length; j++) {
        const dx = positions[i].x - positions[j].x;
        const dy = positions[i].y - positions[j].y;
        totalDistance += Math.sqrt(dx * dx + dy * dy);
        count++;
      }
    }

    // Convert to meters (normalized to field)
    return (totalDistance / count) * (105 / 1920) * 30;
  }

  /**
   * Generate complete tactical analysis
   */
  generateTacticalAnalysis(
    matchId: string,
    homeFormations: FormationVisualization[],
    awayFormations: FormationVisualization[],
    homeFrameHistory: FrameDetections[],
    awayFrameHistory: FrameDetections[]
  ): TacticalAnalysis {
    const homePressingIntensity = this.calculatePressingIntensity(homeFrameHistory);
    const awayPressingIntensity = this.calculatePressingIntensity(awayFrameHistory);

    // Get latest formation for spacing calculation
    const lastHomeFormation = homeFormations[homeFormations.length - 1];
    const lastAwayFormation = awayFormations[awayFormations.length - 1];

    const homeSpacing = this.calculateTeamSpacing(
      lastHomeFormation.playerPositions.map((p) => ({ x: p.x, y: p.y }))
    );
    const awaySpacing = this.calculateTeamSpacing(
      lastAwayFormation.playerPositions.map((p) => ({ x: p.x, y: p.y }))
    );

    return {
      matchId,
      homeFormation: homeFormations,
      awayFormation: awayFormations,
      pressing: {
        home: homePressingIntensity,
        away: awayPressingIntensity,
      },
      spacing: {
        home: homeSpacing,
        away: awaySpacing,
      },
    };
  }

  /**
   * Save tactical analysis to database
   */
  async saveTacticalAnalysis(analysis: TacticalAnalysis): Promise<void> {
    // Save as JSON metadata
    const { error } = await supabase
      .from('match_analytics')
      .update({
        tactical_analysis: analysis,
      })
      .eq('match_id', analysis.matchId);

    if (error) throw error;
  }
}

/**
 * Factory functions
 */
/**
 * Main Visualization Service - Wraps heatmap and tactical visualization
 */
export class VisualizationService {
  private heatmapGenerator: HeatmapGenerator;
  private tacticalVisualizer: TacticalVisualizer;

  constructor() {
    this.heatmapGenerator = new HeatmapGenerator();
    this.tacticalVisualizer = new TacticalVisualizer();
  }

  /**
   * Generate movement heatmap from player metrics
   */
  generateMovementHeatmap(playerMetrics: any): Heatmap {
    return this.heatmapGenerator.generateMovementHeatmap(
      playerMetrics.matchId || 'default',
      playerMetrics.frameHistory || [],
      playerMetrics.team,
      playerMetrics.playerId
    );
  }

  /**
   * Generate attacking heatmap from frame history
   */
  generateAttackingHeatmap(playerMetrics: any): Heatmap {
    return this.heatmapGenerator.generateAttackingHeatmap(
      playerMetrics.matchId || 'default',
      playerMetrics.frameHistory || []
    );
  }

  /**
   * Generate passing heatmap from pass events
   */
  generatePassingHeatmap(playerMetrics: any): Heatmap {
    return this.heatmapGenerator.generatePassingHeatmap(
      playerMetrics.matchId || 'default',
      playerMetrics.passEvents || []
    );
  }

  /**
   * Generate formation visualization
   */
  generateFormationVisualization(
    timestamp: number,
    team: 'home' | 'away',
    playerPositions: any[],
    defensiveLineX: number = 35,
    midfieldLineX: number = 50,
    attackingLineX: number = 70
  ): FormationVisualization {
    return this.tacticalVisualizer.generateFormationVisualization(
      timestamp,
      team,
      playerPositions,
      defensiveLineX,
      midfieldLineX,
      attackingLineX
    );
  }

  /**
   * Calculate pressing intensity from frame history
   */
  getPressingIntensity(frameHistory: FrameDetections[]): { intensity: number; zone: string } {
    return this.tacticalVisualizer.calculatePressingIntensity(frameHistory);
  }

  /**
   * Calculate team spacing from player positions
   */
  getTeamSpacing(positions: Array<{ x: number; y: number }>): number {
    return this.tacticalVisualizer.calculateTeamSpacing(positions);
  }

  /**
   * Get heatmap generator instance
   */
  getHeatmapGenerator(): HeatmapGenerator {
    return this.heatmapGenerator;
  }

  /**
   * Get tactical visualizer instance
   */
  getTacticalVisualizer(): TacticalVisualizer {
    return this.tacticalVisualizer;
  }
}

export function createHeatmapGenerator(): HeatmapGenerator {
  return new HeatmapGenerator();
}

export function createTacticalVisualizer(): TacticalVisualizer {
  return new TacticalVisualizer();
}

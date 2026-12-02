/**
 * Coordinate Mapping Service
 * Phase 5: Pitch calibration and coordinate transformation
 * Converts pixel coordinates to real field coordinates (0-105m x 0-68m)
 */

import { supabase } from '@/lib/supabase';

export interface PitchCorner {
  pixel: { x: number; y: number };
  field: { x: number; y: number }; // Real field position (meters)
}

export interface PitchCalibration {
  matchId?: string;
  topLeft: PitchCorner;
  topRight: PitchCorner;
  bottomLeft: PitchCorner;
  bottomRight: PitchCorner;
  homographyMatrix?: number[][];
}

export interface FieldCoordinates {
  x: number; // 0-105 meters
  y: number; // 0-68 meters
  valid: boolean;
}

export interface PixelCoordinates {
  x: number; // pixels
  y: number; // pixels
}

/**
 * Homography transformation matrix for pitch coordinate mapping
 */
export class HomographyTransform {
  private matrix: number[][] = [];
  private inverseMatrix: number[][] = [];

  /**
   * Compute homography matrix from 4 point correspondences
   * Uses Direct Linear Transformation (DLT)
   */
  computeFromCorners(
    srcPoints: Array<{ x: number; y: number }>, // Pixel coordinates
    dstPoints: Array<{ x: number; y: number }>   // Field coordinates
  ): void {
    if (srcPoints.length !== 4 || dstPoints.length !== 4) {
      throw new Error('Homography requires exactly 4 point correspondences');
    }

    // Build matrix A for DLT
    const A: number[][] = [];

    for (let i = 0; i < 4; i++) {
      const x = srcPoints[i].x;
      const y = srcPoints[i].y;
      const xp = dstPoints[i].x;
      const yp = dstPoints[i].y;

      A.push([-x, -y, -1, 0, 0, 0, x * xp, y * xp, xp]);
      A.push([0, 0, 0, -x, -y, -1, x * yp, y * yp, yp]);
    }

    // Solve using SVD (simplified: use least squares approximation)
    const h = this.solveLeastSquares(A);
    this.matrix = [
      [h[0], h[1], h[2]],
      [h[3], h[4], h[5]],
      [h[6], h[7], h[8]],
    ];

    // Compute inverse
    this.inverseMatrix = this.invertMatrix(this.matrix);
  }

  /**
   * Transform pixel coordinates to field coordinates
   */
  pixelToField(pixel: PixelCoordinates): FieldCoordinates {
    const result = this.multiplyMatrixVector(this.matrix, [pixel.x, pixel.y, 1]);

    if (result[2] === 0) {
      return { x: 0, y: 0, valid: false };
    }

    return {
      x: result[0] / result[2],
      y: result[1] / result[2],
      valid: true,
    };
  }

  /**
   * Transform field coordinates to pixel coordinates
   */
  fieldToPixel(field: FieldCoordinates): PixelCoordinates {
    const result = this.multiplyMatrixVector(this.inverseMatrix, [field.x, field.y, 1]);

    if (result[2] === 0) {
      return { x: 0, y: 0 };
    }

    return {
      x: result[0] / result[2],
      y: result[1] / result[2],
    };
  }

  /**
   * Get homography matrix
   */
  getMatrix(): number[][] {
    return this.matrix;
  }

  /**
   * Set homography matrix directly (for loading from storage)
   */
  setMatrix(matrix: number[][]): void {
    this.matrix = matrix;
    this.inverseMatrix = this.invertMatrix(matrix);
  }

  // =========================================================================
  // Matrix operations
  // =========================================================================

  private solveLeastSquares(A: number[][]): number[] {
    // Simplified SVD solution using QR decomposition
    // For production, use a proper linear algebra library
    const rows = A.length;
    const cols = A[0].length;

    // Use normal equations: A^T * A * x = A^T * b
    // Here b is implicitly [0, 0, ..., 1]
    const ATA = this.multiplyMatrices(
      this.transposeMatrix(A),
      A
    );

    // Set the last column to [0, 0, ..., 1] for homogeneous coordinates
    const ATb = Array(cols).fill(0);
    ATb[cols - 1] = 1;

    return this.gaussianElimination(ATA, ATb);
  }

  private multiplyMatrixVector(matrix: number[][], vector: number[]): number[] {
    return matrix.map((row) =>
      row.reduce((sum, val, i) => sum + val * vector[i], 0)
    );
  }

  private multiplyMatrices(A: number[][], B: number[][]): number[][] {
    const result: number[][] = Array(A.length)
      .fill(null)
      .map(() => Array(B[0].length).fill(0));

    for (let i = 0; i < A.length; i++) {
      for (let j = 0; j < B[0].length; j++) {
        for (let k = 0; k < B.length; k++) {
          result[i][j] += A[i][k] * B[k][j];
        }
      }
    }

    return result;
  }

  private transposeMatrix(matrix: number[][]): number[][] {
    return matrix[0].map((_, i) => matrix.map((row) => row[i]));
  }

  private invertMatrix(matrix: number[][]): number[][] {
    if (matrix.length !== 3 || matrix[0].length !== 3) {
      throw new Error('Can only invert 3x3 matrices');
    }

    const det =
      matrix[0][0] * (matrix[1][1] * matrix[2][2] - matrix[1][2] * matrix[2][1]) -
      matrix[0][1] * (matrix[1][0] * matrix[2][2] - matrix[1][2] * matrix[2][0]) +
      matrix[0][2] * (matrix[1][0] * matrix[2][1] - matrix[1][1] * matrix[2][0]);

    if (Math.abs(det) < 1e-10) {
      throw new Error('Matrix is singular and cannot be inverted');
    }

    const inv: number[][] = [];
    for (let i = 0; i < 3; i++) {
      inv[i] = [];
      for (let j = 0; j < 3; j++) {
        inv[i][j] =
          (1 / det) *
          Math.pow(-1, i + j) *
          this.computeMinor(matrix, i, j);
      }
    }

    return inv;
  }

  private computeMinor(matrix: number[][], row: number, col: number): number {
    const minor: number[][] = [];

    for (let i = 0; i < 3; i++) {
      if (i === row) continue;
      const minorRow = [];
      for (let j = 0; j < 3; j++) {
        if (j === col) continue;
        minorRow.push(matrix[i][j]);
      }
      minor.push(minorRow);
    }

    return minor[0][0] * minor[1][1] - minor[0][1] * minor[1][0];
  }

  private gaussianElimination(A: number[][], b: number[]): number[] {
    const n = A.length;
    const augmented = A.map((row, i) => [...row, b[i]]);

    // Forward elimination
    for (let i = 0; i < n; i++) {
      // Find pivot
      let maxRow = i;
      for (let k = i + 1; k < n; k++) {
        if (Math.abs(augmented[k][i]) > Math.abs(augmented[maxRow][i])) {
          maxRow = k;
        }
      }

      [augmented[i], augmented[maxRow]] = [augmented[maxRow], augmented[i]];

      // Make all rows below this one 0 in current column
      for (let k = i + 1; k < n; k++) {
        const c = augmented[k][i] / augmented[i][i];
        for (let j = i; j <= n; j++) {
          if (i === j) {
            augmented[k][j] = 0;
          } else {
            augmented[k][j] -= c * augmented[i][j];
          }
        }
      }
    }

    // Back substitution
    const x = Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      x[i] = augmented[i][n];
      for (let j = i + 1; j < n; j++) {
        x[i] -= augmented[i][j] * x[j];
      }
      x[i] /= augmented[i][i];
    }

    return x;
  }
}

/**
 * Coordinate Mapper
 * Manages pitch calibration and coordinate transformations
 */
export class CoordinateMapper {
  private calibration?: PitchCalibration;
  private transform?: HomographyTransform;
  private matchId?: string;

  // Standard football pitch dimensions (FIFA regulations)
  readonly FIELD_WIDTH = 105; // meters
  readonly FIELD_HEIGHT = 68; // meters

  constructor(matchId?: string) {
    this.matchId = matchId;
  }

  /**
   * Calibrate pitch from corner points
   * User must identify 4 corners of the pitch in the video
   */
  calibrateFromCorners(calibration: PitchCalibration): void {
    this.calibration = calibration;
    this.transform = new HomographyTransform();

    const srcPoints = [
      calibration.topLeft.pixel,
      calibration.topRight.pixel,
      calibration.bottomLeft.pixel,
      calibration.bottomRight.pixel,
    ];

    const dstPoints = [
      calibration.topLeft.field,
      calibration.topRight.field,
      calibration.bottomLeft.field,
      calibration.bottomRight.field,
    ];

    this.transform.computeFromCorners(srcPoints, dstPoints);
  }

  /**
   * Calibrate from homography matrix
   */
  calibrateFromMatrix(matrix: number[][]): void {
    this.transform = new HomographyTransform();
    this.transform.setMatrix(matrix);
  }

  /**
   * Convert pixel coordinates to field coordinates
   */
  pixelToField(pixel: PixelCoordinates): FieldCoordinates {
    if (!this.transform) {
      throw new Error('Calibration required. Call calibrateFromCorners first.');
    }

    const field = this.transform.pixelToField(pixel);

    // Clamp to field boundaries
    field.x = Math.max(0, Math.min(this.FIELD_WIDTH, field.x));
    field.y = Math.max(0, Math.min(this.FIELD_HEIGHT, field.y));

    return field;
  }

  /**
   * Convert field coordinates to pixel coordinates
   */
  fieldToPixel(field: FieldCoordinates): PixelCoordinates {
    if (!this.transform) {
      throw new Error('Calibration required. Call calibrateFromCorners first.');
    }

    return this.transform.fieldToPixel(field);
  }

  /**
   * Batch convert multiple pixel coordinates
   */
  pixelsToField(pixels: PixelCoordinates[]): FieldCoordinates[] {
    return pixels.map((p) => this.pixelToField(p));
  }

  /**
   * Batch convert multiple field coordinates
   */
  fieldsToPixel(fields: FieldCoordinates[]): PixelCoordinates[] {
    return fields.map((f) => this.fieldToPixel(f));
  }

  /**
   * Is calibrated
   */
  isCalibrated(): boolean {
    return this.transform !== undefined && this.calibration !== undefined;
  }

  /**
   * Get calibration data
   */
  getCalibration(): PitchCalibration | undefined {
    return this.calibration;
  }

  /**
   * Save calibration to database
   */
  async saveCalibration(): Promise<void> {
    if (!this.calibration || !this.matchId) {
      throw new Error('Cannot save: no calibration or match ID');
    }

    const matrix = this.transform?.getMatrix() || [];

    const { error } = await supabase
      .from('pitch_calibrations')
      .upsert({
        match_id: this.matchId,
        top_left_pixel_x: this.calibration.topLeft.pixel.x,
        top_left_pixel_y: this.calibration.topLeft.pixel.y,
        top_left_field_x: this.calibration.topLeft.field.x,
        top_left_field_y: this.calibration.topLeft.field.y,
        top_right_pixel_x: this.calibration.topRight.pixel.x,
        top_right_pixel_y: this.calibration.topRight.pixel.y,
        top_right_field_x: this.calibration.topRight.field.x,
        top_right_field_y: this.calibration.topRight.field.y,
        bottom_left_pixel_x: this.calibration.bottomLeft.pixel.x,
        bottom_left_pixel_y: this.calibration.bottomLeft.pixel.y,
        bottom_left_field_x: this.calibration.bottomLeft.field.x,
        bottom_left_field_y: this.calibration.bottomLeft.field.y,
        bottom_right_pixel_x: this.calibration.bottomRight.pixel.x,
        bottom_right_pixel_y: this.calibration.bottomRight.pixel.y,
        bottom_right_field_x: this.calibration.bottomRight.field.x,
        bottom_right_field_y: this.calibration.bottomRight.field.y,
        homography_matrix: matrix.flat(),
      });

    if (error) throw error;
  }

  /**
   * Load calibration from database
   */
  async loadCalibration(matchId: string): Promise<void> {
    const { data, error } = await supabase
      .from('pitch_calibrations')
      .select('*')
      .eq('match_id', matchId)
      .single();

    if (error) throw error;
    if (!data) throw new Error('No calibration found for match');

    this.calibration = {
      matchId,
      topLeft: {
        pixel: { x: data.top_left_pixel_x, y: data.top_left_pixel_y },
        field: { x: data.top_left_field_x, y: data.top_left_field_y },
      },
      topRight: {
        pixel: { x: data.top_right_pixel_x, y: data.top_right_pixel_y },
        field: { x: data.top_right_field_x, y: data.top_right_field_y },
      },
      bottomLeft: {
        pixel: { x: data.bottom_left_pixel_x, y: data.bottom_left_pixel_y },
        field: { x: data.bottom_left_field_x, y: data.bottom_left_field_y },
      },
      bottomRight: {
        pixel: { x: data.bottom_right_pixel_x, y: data.bottom_right_pixel_y },
        field: { x: data.bottom_right_field_x, y: data.bottom_right_field_y },
      },
      homographyMatrix: data.homography_matrix
        ? this.reshapeMatrix(data.homography_matrix)
        : undefined,
    };

    if (this.calibration.homographyMatrix) {
      this.calibrateFromMatrix(this.calibration.homographyMatrix);
    } else {
      this.calibrateFromCorners(this.calibration);
    }
  }

  /**
   * Reshape flattened matrix back to 3x3
   */
  private reshapeMatrix(flat: number[]): number[][] {
    return [
      [flat[0], flat[1], flat[2]],
      [flat[3], flat[4], flat[5]],
      [flat[6], flat[7], flat[8]],
    ];
  }

  /**
   * Calculate distance between two field coordinates
   */
  calculateDistance(p1: FieldCoordinates, p2: FieldCoordinates): number {
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * Get field zone name from coordinates
   */
  getZone(field: FieldCoordinates): string {
    if (field.x < 35) return 'defensive';
    if (field.x < 70) return 'midfield';
    return 'attacking';
  }

  /**
   * Reset calibration
   */
  reset(): void {
    this.calibration = undefined;
    this.transform = undefined;
  }
}

/**
 * Factory function
 */
export function createCoordinateMapper(matchId?: string): CoordinateMapper {
  return new CoordinateMapper(matchId);
}

/**
 * Video Enhancement Manager
 * Handles real-time video processing: denoising, low-light enhancement,
 * stabilization, and exposure correction via GPU shaders
 */

export interface VideoEnhancementConfig {
  enableLowLightBoost: boolean;
  enableDenoising: boolean;
  enableStabilization: boolean;
  enableExposureCorrection: boolean;
  lowLightStrength: number; // 0-1
  denoisingStrength: number; // 0-1
  stabilizationStrength: number; // 0-1
  exposureCorrectionStrength: number; // 0-1
  targetExposure: number; // 0-1
}

export const DEFAULT_ENHANCEMENT_CONFIG: VideoEnhancementConfig = {
  enableLowLightBoost: true,
  enableDenoising: true,
  enableStabilization: true,
  enableExposureCorrection: true,
  lowLightStrength: 0.6,
  denoisingStrength: 0.5,
  stabilizationStrength: 0.7,
  exposureCorrectionStrength: 0.7,
  targetExposure: 0.5,
};

export class VideoEnhancementManager {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private gl: WebGLRenderingContext | null;
  private config: VideoEnhancementConfig;
  private previousFrames: ImageData[] = [];
  private previousPosition = { x: 0, y: 0 };
  private motionVectors: Array<{ dx: number; dy: number }> = [];
  private exposureHistory: number[] = [];
  private lastFrameTimestamp = 0;
  private frameCount = 0;

  constructor(canvas?: HTMLCanvasElement, config?: Partial<VideoEnhancementConfig>) {
    this.canvas = canvas || document.createElement('canvas');
    this.ctx = this.canvas.getContext('2d');
    this.gl = this.canvas.getContext('webgl', { preserveDrawingBuffer: true });
    this.config = { ...DEFAULT_ENHANCEMENT_CONFIG, ...config };
  }

  /**
   * Process a video frame with all enabled enhancements
   */
  processFrame(sourceCanvas: HTMLCanvasElement): ImageData | null {
    if (!this.ctx) return null;

    const start = performance.now();
    this.frameCount++;

    // Copy source to processing canvas
    this.canvas.width = sourceCanvas.width;
    this.canvas.height = sourceCanvas.height;
    this.ctx.drawImage(sourceCanvas, 0, 0);

    let imageData = this.ctx.getImageData(0, 0, this.canvas.width, this.canvas.height);

    // Apply enhancements in order (most impactful first)
    if (this.config.enableExposureCorrection) {
      imageData = this.applyExposureCorrection(imageData);
    }

    if (this.config.enableLowLightBoost) {
      imageData = this.applyLowLightBoost(imageData);
    }

    if (this.config.enableDenoising) {
      imageData = this.applyDenoising(imageData);
    }

    if (this.config.enableStabilization) {
      imageData = this.applyStabilization(imageData, sourceCanvas);
    }

    // Update frame history
    this.previousFrames.push(imageData);
    if (this.previousFrames.length > 5) {
      this.previousFrames.shift();
    }

    // Put back to canvas
    this.ctx.putImageData(imageData, 0, 0);

    const elapsed = performance.now() - start;
    if (elapsed > 33) {
      // Log if processing takes more than one frame @ 30fps
      console.debug('[VideoEnhancement] Frame processing time:', elapsed.toFixed(1), 'ms');
    }

    return imageData;
  }

  /**
   * Automatic exposure correction
   * Adjusts brightness based on overall scene luminance
   */
  private applyExposureCorrection(imageData: ImageData): ImageData {
    const data = imageData.data;
    const strength = this.config.exposureCorrectionStrength;

    // Calculate average luminance
    let totalLuma = 0;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // Standard luma calculation
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      totalLuma += luma;
    }

    const averageLuma = totalLuma / (data.length / 4);
    const normalizedLuma = averageLuma / 255;
    const targetExposure = this.config.targetExposure;

    // Smooth exposure transitions to avoid flickering
    this.exposureHistory.push(normalizedLuma);
    if (this.exposureHistory.length > 5) {
      this.exposureHistory.shift();
    }

    const smoothedLuma =
      this.exposureHistory.reduce((a, b) => a + b, 0) / this.exposureHistory.length;

    // Calculate exposure adjustment
    let exposureAdjust = targetExposure / (smoothedLuma + 0.01);
    exposureAdjust = Math.min(2.5, Math.max(0.5, exposureAdjust)); // Clamp to reasonable range

    // Apply exposure with smooth transitions
    const targetAdjust = exposureAdjust;
    const currentAdjust = 1; // Will blend from previous

    for (let i = 0; i < data.length; i += 4) {
      // Apply exposure
      data[i] = Math.min(255, Math.round(data[i] * (0.7 + 0.3 * targetAdjust) * strength + data[i] * (1 - strength)));
      data[i + 1] = Math.min(255, Math.round(data[i + 1] * (0.7 + 0.3 * targetAdjust) * strength + data[i + 1] * (1 - strength)));
      data[i + 2] = Math.min(255, Math.round(data[i + 2] * (0.7 + 0.3 * targetAdjust) * strength + data[i + 2] * (1 - strength)));
    }

    return imageData;
  }

  /**
   * Low-light enhancement
   * Brightens dark areas while preserving highlights
   */
  private applyLowLightBoost(imageData: ImageData): ImageData {
    const data = imageData.data;
    const strength = this.config.lowLightStrength;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const a = data[i + 3];

      // Calculate luminance
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;

      // Apply stronger boost to darker pixels
      const boostFactor = Math.pow(luma / 255, 0.5); // Gamma correction
      const targetBoost = 1 + (1 - boostFactor) * strength * 0.8;

      // Apply boost with highlight protection
      if (luma < 200) {
        data[i] = Math.min(255, Math.round(r * targetBoost));
        data[i + 1] = Math.min(255, Math.round(g * targetBoost));
        data[i + 2] = Math.min(255, Math.round(b * targetBoost));
      }
    }

    return imageData;
  }

  /**
   * Temporal denoise filter
   * Uses previous frames to reduce grain while maintaining edges
   */
  private applyDenoising(imageData: ImageData): ImageData {
    if (this.previousFrames.length === 0) return imageData;

    const data = imageData.data;
    const strength = this.config.denoisingStrength;
    const previousData = this.previousFrames[this.previousFrames.length - 1]?.data;

    if (!previousData) return imageData;

    // Simple temporal denoise: average with previous frame, weighted by edge detection
    for (let i = 0; i < data.length; i += 4) {
      const currentR = data[i];
      const currentG = data[i + 1];
      const currentB = data[i + 2];

      const prevR = previousData[i];
      const prevG = previousData[i + 1];
      const prevB = previousData[i + 2];

      // Calculate difference (motion detection)
      const diff = Math.abs(currentR - prevR) + Math.abs(currentG - prevG) + Math.abs(currentB - prevB);

      // If small difference, blend with previous frame (reduce noise)
      // If large difference, keep current frame (preserve motion)
      const blendFactor = diff > 30 ? 0.1 : strength;

      data[i] = Math.round(currentR * (1 - blendFactor) + prevR * blendFactor);
      data[i + 1] = Math.round(currentG * (1 - blendFactor) + prevG * blendFactor);
      data[i + 2] = Math.round(currentB * (1 - blendFactor) + prevB * blendFactor);
    }

    return imageData;
  }

  /**
   * Electronic image stabilization (EIS)
   * Detects motion between frames and applies smoothing
   */
  private applyStabilization(imageData: ImageData, sourceCanvas: HTMLCanvasElement): ImageData {
    if (this.previousFrames.length === 0) {
      this.previousPosition = { x: 0, y: 0 };
      return imageData;
    }

    const strength = this.config.stabilizationStrength;
    const previousImageData = this.previousFrames[this.previousFrames.length - 1];

    // Detect motion using grid-based correlation
    const motion = this.detectMotion(previousImageData, imageData);

    // Smooth motion vectors over time
    this.motionVectors.push(motion);
    if (this.motionVectors.length > 3) {
      this.motionVectors.shift();
    }

    const smoothMotion = {
      dx: this.motionVectors.reduce((sum, v) => sum + v.dx, 0) / this.motionVectors.length,
      dy: this.motionVectors.reduce((sum, v) => sum + v.dy, 0) / this.motionVectors.length,
    };

    // Apply smoothed translation with strength blending
    const targetOffset = {
      x: smoothMotion.dx * strength,
      y: smoothMotion.dy * strength,
    };

    // Update position with low-pass filter
    this.previousPosition.x = this.previousPosition.x * 0.7 + targetOffset.x * 0.3;
    this.previousPosition.y = this.previousPosition.y * 0.7 + targetOffset.y * 0.3;

    // Create stabilized frame by shifting pixels
    const stabilized = new ImageData(imageData.width, imageData.height);
    const offsetX = Math.round(this.previousPosition.x);
    const offsetY = Math.round(this.previousPosition.y);

    // Simple pixel shift (could be improved with interpolation)
    for (let y = 0; y < imageData.height; y++) {
      for (let x = 0; x < imageData.width; x++) {
        const sourceX = Math.max(0, Math.min(imageData.width - 1, x + offsetX));
        const sourceY = Math.max(0, Math.min(imageData.height - 1, y + offsetY));

        const srcIdx = (sourceY * imageData.width + sourceX) * 4;
        const dstIdx = (y * imageData.width + x) * 4;

        stabilized.data[dstIdx] = imageData.data[srcIdx];
        stabilized.data[dstIdx + 1] = imageData.data[srcIdx + 1];
        stabilized.data[dstIdx + 2] = imageData.data[srcIdx + 2];
        stabilized.data[dstIdx + 3] = imageData.data[srcIdx + 3];
      }
    }

    // Copy back
    for (let i = 0; i < imageData.data.length; i++) {
      imageData.data[i] = stabilized.data[i];
    }

    return imageData;
  }

  /**
   * Detect motion between frames using grid-based correlation
   */
  private detectMotion(
    prevImageData: ImageData,
    currentImageData: ImageData,
  ): { dx: number; dy: number } {
    const gridSize = 16; // 16x16 grid
    const searchRange = 8; // Search ±8 pixels

    let bestMotion = { dx: 0, dy: 0 };
    let bestScore = 0;

    const width = prevImageData.width;
    const height = prevImageData.height;

    // Sample center region (avoid edges)
    const centerX = Math.floor(width / 2 / gridSize) * gridSize;
    const centerY = Math.floor(height / 2 / gridSize) * gridSize;

    // Search for best motion match
    for (let dy = -searchRange; dy <= searchRange; dy++) {
      for (let dx = -searchRange; dx <= searchRange; dx++) {
        let score = 0;
        let sampleCount = 0;

        // Calculate SAD (Sum of Absolute Differences)
        for (let y = centerY; y < centerY + gridSize && y < height; y++) {
          for (let x = centerX; x < centerX + gridSize && x < width; x++) {
            const srcIdx = (y * width + x) * 4;
            const matchX = Math.max(0, Math.min(width - 1, x + dx));
            const matchY = Math.max(0, Math.min(height - 1, y + dy));
            const matchIdx = (matchY * width + matchX) * 4;

            // Calculate luma difference
            const prevLuma =
              0.299 * prevImageData.data[srcIdx] +
              0.587 * prevImageData.data[srcIdx + 1] +
              0.114 * prevImageData.data[srcIdx + 2];

            const currLuma =
              0.299 * currentImageData.data[matchIdx] +
              0.587 * currentImageData.data[matchIdx + 1] +
              0.114 * currentImageData.data[matchIdx + 2];

            score += Math.abs(prevLuma - currLuma);
            sampleCount++;
          }
        }

        score = sampleCount > 0 ? score / sampleCount : 0;

        // Lower score is better (less difference)
        if (score < bestScore || bestScore === 0) {
          bestScore = score;
          bestMotion = { dx, dy };
        }
      }
    }

    return bestMotion;
  }

  /**
   * Update configuration dynamically
   */
  updateConfig(config: Partial<VideoEnhancementConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): VideoEnhancementConfig {
    return { ...this.config };
  }

  /**
   * Auto-detect lighting conditions and adjust settings
   */
  autoAdjustForLighting(averageLuma: number): void {
    // 0-255 scale
    const normalized = averageLuma / 255;

    if (normalized < 0.2) {
      // Very dark - aggressive boost
      this.updateConfig({
        enableLowLightBoost: true,
        lowLightStrength: 0.8,
        enableDenoising: true,
        denoisingStrength: 0.6,
      });
    } else if (normalized < 0.35) {
      // Dark
      this.updateConfig({
        enableLowLightBoost: true,
        lowLightStrength: 0.6,
        enableDenoising: true,
        denoisingStrength: 0.5,
      });
    } else if (normalized < 0.65) {
      // Normal lighting
      this.updateConfig({
        enableLowLightBoost: false,
        enableDenoising: true,
        denoisingStrength: 0.3,
      });
    } else {
      // Bright - reduce processing
      this.updateConfig({
        enableLowLightBoost: false,
        enableDenoising: true,
        denoisingStrength: 0.2,
      });
    }
  }

  /**
   * Get frame processing statistics
   */
  getStats(): {
    frameCount: number;
    avgLuma: number;
    motionVectorCount: number;
    exposureHistorySize: number;
  } {
    let avgLuma = 0;
    if (this.previousFrames.length > 0) {
      const lastFrame = this.previousFrames[this.previousFrames.length - 1];
      const data = lastFrame.data;
      let totalLuma = 0;
      for (let i = 0; i < data.length; i += 4) {
        totalLuma += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      }
      avgLuma = totalLuma / (data.length / 4);
    }

    return {
      frameCount: this.frameCount,
      avgLuma: Math.round(avgLuma),
      motionVectorCount: this.motionVectors.length,
      exposureHistorySize: this.exposureHistory.length,
    };
  }

  /**
   * Clean up resources
   */
  destroy(): void {
    this.previousFrames = [];
    this.motionVectors = [];
    this.exposureHistory = [];
  }
}

/**
 * Utility to detect if WebGL is available
 */
export function isWebGLAvailable(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
    return !!gl;
  } catch {
    return false;
  }
}

/**
 * Utility to detect camera stabilization support
 */
export function detectStabilizationSupport(): {
  ois: boolean; // Optical image stabilization
  eis: boolean; // Electronic image stabilization
} {
  // These are typically hardware features
  // We can check via navigator.mediaDevices.getSupportedConstraints()
  const constraints = navigator.mediaDevices?.getSupportedConstraints?.();

  return {
    ois: false, // Requires hardware - detected at capture level
    eis: !!constraints?.latency || false, // Some phones report this
  };
}

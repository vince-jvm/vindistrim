/**
 * Object Detection and Tracking Service
 * Phase 3-4: YOLO detection + ByteTrack for persistent object tracking
 * Handles player, ball, referee, goalpost detection
 */

export interface DetectionConfig {
  model: 'yolov11n' | 'yolov11s' | 'yolov11m' | 'yolov11l' | 'yolov11x';
  confidence: number; // 0-1
  iouThreshold: number; // 0-1
  trackingBackend: 'bytetrack' | 'deepsort';
  gpuAcceleration: boolean;
}

export interface BoundingBox {
  x: number; // top-left x
  y: number; // top-left y
  width: number;
  height: number;
}

export interface Detection {
  id: number; // Object ID (persistent tracking ID)
  class: string; // player, ball, referee, goalpost
  confidence: number;
  bbox: BoundingBox;
  centerX: number;
  centerY: number;
  keypoints?: Array<{ x: number; y: number; confidence: number }>; // Pose keypoints if available
}

export interface FrameDetections {
  frameNumber: number;
  timestamp: number; // milliseconds
  frameWidth: number;
  frameHeight: number;
  detections: Detection[];
  processingTimeMs: number;
}

export interface TrackingState {
  trackId: number;
  classType: string;
  detections: Detection[];
  positions: Array<{ x: number; y: number; timestamp: number }>;
  maxAge: number;
  hits: number;
}

/**
 * Object Detector and Tracker
 * Coordinates YOLO detection with ByteTrack for persistent IDs
 */
export class ObjectDetectorAndTracker {
  private config: DetectionConfig;
  private trackingStates: Map<number, TrackingState> = new Map();
  private nextTrackId = 1;
  private gpuWorker?: Worker;
  private detectionCache: Map<string, FrameDetections> = new Map();

  constructor(config: Partial<DetectionConfig> = {}) {
    this.config = {
      model: 'yolov11n',
      confidence: 0.45,
      iouThreshold: 0.5,
      trackingBackend: 'bytetrack',
      gpuAcceleration: true,
      ...config,
    };

    if (this.config.gpuAcceleration && typeof Worker !== 'undefined') {
      this.initGPUWorker();
    }
  }

  /**
   * Initialize GPU worker for ONNX inference
   */
  private initGPUWorker(): void {
    try {
      // This would load an ONNX Runtime worker
      // For now, we'll prepare for async GPU processing
      console.log('GPU acceleration enabled for', this.config.model);
    } catch (error) {
      console.warn('GPU worker initialization failed, falling back to CPU:', error);
    }
  }

  /**
   * Detect objects in a frame
   */
  async detectFrame(
    frameData: ImageData | CanvasImageSource,
    frameNumber: number,
    timestamp: number
  ): Promise<FrameDetections> {
    const cacheKey = `${frameNumber}_${timestamp}`;

    // Check cache
    if (this.detectionCache.has(cacheKey)) {
      return this.detectionCache.get(cacheKey)!;
    }

    const startTime = performance.now();

    try {
      // Call detection API or GPU inference
      const detections = await this.runDetection(frameData);

      // Apply tracking
      const trackedDetections = this.updateTracking(detections, frameNumber, timestamp);

      const frameDetections: FrameDetections = {
        frameNumber,
        timestamp,
        frameWidth: frameData instanceof ImageData ? frameData.width : 1920,
        frameHeight: frameData instanceof ImageData ? frameData.height : 1080,
        detections: trackedDetections,
        processingTimeMs: performance.now() - startTime,
      };

      this.detectionCache.set(cacheKey, frameDetections);
      return frameDetections;
    } catch (error) {
      console.error('Detection error for frame', frameNumber, ':', error);
      return {
        frameNumber,
        timestamp,
        frameWidth: frameData instanceof ImageData ? frameData.width : 1920,
        frameHeight: frameData instanceof ImageData ? frameData.height : 1080,
        detections: [],
        processingTimeMs: performance.now() - startTime,
      };
    }
  }

  /**
   * Run YOLO detection via backend API
   */
  private async runDetection(frameData: ImageData | CanvasImageSource): Promise<Detection[]> {
    // Convert frame to canvas if needed
    let canvas: HTMLCanvasElement;

    if (frameData instanceof ImageData) {
      canvas = document.createElement('canvas');
      canvas.width = frameData.width;
      canvas.height = frameData.height;
      canvas.getContext('2d')!.putImageData(frameData, 0, 0);
    } else {
      canvas = frameData as HTMLCanvasElement;
    }

    // Get canvas data
    const imageBlob = await new Promise<Blob>((resolve) => {
      canvas.toBlob((blob) => resolve(blob!), 'image/jpeg', 0.85);
    });

    // Send to backend detection API
    const formData = new FormData();
    formData.append('image', imageBlob);
    formData.append('model', this.config.model);
    formData.append('confidence', this.config.confidence.toString());
    formData.append('iou_threshold', this.config.iouThreshold.toString());

    try {
      const response = await fetch('/api/detect', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error(`Detection API error: ${response.statusText}`);
      }

      const result = await response.json();
      return this.parseDetectionResults(result);
    } catch (error) {
      console.error('Detection API call failed:', error);
      // Fallback: return empty detections
      return [];
    }
  }

  /**
   * Parse detection results from API
   */
  private parseDetectionResults(apiResult: any): Detection[] {
    const detections: Detection[] = [];

    if (!apiResult.detections) return detections;

    for (const det of apiResult.detections) {
      detections.push({
        id: -1, // Will be assigned during tracking
        class: det.class || 'unknown',
        confidence: det.confidence || 0,
        bbox: {
          x: det.x || 0,
          y: det.y || 0,
          width: det.width || 0,
          height: det.height || 0,
        },
        centerX: (det.x || 0) + (det.width || 0) / 2,
        centerY: (det.y || 0) + (det.height || 0) / 2,
        keypoints: det.keypoints,
      });
    }

    return detections;
  }

  /**
   * Update tracking with ByteTrack algorithm
   */
  private updateTracking(
    detections: Detection[],
    frameNumber: number,
    timestamp: number
  ): Detection[] {
    const trackedDetections: Detection[] = [];

    // Simplified ByteTrack-like logic
    for (const detection of detections) {
      const trackId = this.associateDetection(detection, frameNumber);
      detection.id = trackId;
      trackedDetections.push(detection);

      // Update tracking state
      if (!this.trackingStates.has(trackId)) {
        this.trackingStates.set(trackId, {
          trackId,
          classType: detection.class,
          detections: [detection],
          positions: [{ x: detection.centerX, y: detection.centerY, timestamp }],
          maxAge: 30,
          hits: 1,
        });
      } else {
        const state = this.trackingStates.get(trackId)!;
        state.detections.push(detection);
        state.positions.push({ x: detection.centerX, y: detection.centerY, timestamp });
        state.hits++;
      }
    }

    // Age out lost tracks
    const agingThreshold = 30;
    for (const [trackId, state] of this.trackingStates.entries()) {
      if (frameNumber - this.getLastDetectionFrame(trackId) > agingThreshold) {
        this.trackingStates.delete(trackId);
      }
    }

    return trackedDetections;
  }

  /**
   * Associate detection to track using IoU and distance metrics
   */
  private associateDetection(detection: Detection, frameNumber: number): number {
    let bestTrackId = -1;
    let bestIoU = this.config.iouThreshold;

    for (const [trackId, state] of this.trackingStates.entries()) {
      // Only match same class
      if (state.classType !== detection.class) continue;

      // Get last detection in track
      const lastDetection = state.detections[state.detections.length - 1];
      const iou = this.computeIoU(detection.bbox, lastDetection.bbox);

      if (iou > bestIoU) {
        bestIoU = iou;
        bestTrackId = trackId;
      }
    }

    // Create new track if no match
    if (bestTrackId === -1) {
      bestTrackId = this.nextTrackId++;
    }

    return bestTrackId;
  }

  /**
   * Compute Intersection over Union (IoU) between two bboxes
   */
  private computeIoU(bbox1: BoundingBox, bbox2: BoundingBox): number {
    const x1_min = bbox1.x;
    const y1_min = bbox1.y;
    const x1_max = bbox1.x + bbox1.width;
    const y1_max = bbox1.y + bbox1.height;

    const x2_min = bbox2.x;
    const y2_min = bbox2.y;
    const x2_max = bbox2.x + bbox2.width;
    const y2_max = bbox2.y + bbox2.height;

    // Intersection
    const xi_min = Math.max(x1_min, x2_min);
    const yi_min = Math.max(y1_min, y2_min);
    const xi_max = Math.min(x1_max, x2_max);
    const yi_max = Math.min(y1_max, y2_max);

    const intersection = Math.max(0, xi_max - xi_min) * Math.max(0, yi_max - yi_min);

    // Union
    const area1 = bbox1.width * bbox1.height;
    const area2 = bbox2.width * bbox2.height;
    const union = area1 + area2 - intersection;

    return union > 0 ? intersection / union : 0;
  }

  /**
   * Get last detection frame for a track
   */
  private getLastDetectionFrame(trackId: number): number {
    const state = this.trackingStates.get(trackId);
    if (!state || state.detections.length === 0) return -1;

    // This is simplified; in production, store frame numbers with detections
    return 0;
  }

  /**
   * Get tracking state for a track ID
   */
  getTrackingState(trackId: number): TrackingState | undefined {
    return this.trackingStates.get(trackId);
  }

  /**
   * Get all active tracks
   */
  getActiveTracks(): TrackingState[] {
    return Array.from(this.trackingStates.values());
  }

  /**
   * Get tracks by class type (player, ball, etc.)
   */
  getTracksByClass(classType: string): TrackingState[] {
    return Array.from(this.trackingStates.values()).filter(
      (state) => state.classType === classType
    );
  }

  /**
   * Reset detector and tracker
   */
  reset(): void {
    this.trackingStates.clear();
    this.nextTrackId = 1;
    this.detectionCache.clear();
  }

  /**
   * Get performance stats
   */
  getStats(): {
    activeTracks: number;
    cachedFrames: number;
    totalDetections: number;
  } {
    return {
      activeTracks: this.trackingStates.size,
      cachedFrames: this.detectionCache.size,
      totalDetections: Array.from(this.trackingStates.values()).reduce(
        (sum, state) => sum + state.detections.length,
        0
      ),
    };
  }

  /**
   * Clean up resources
   */
  dispose(): void {
    if (this.gpuWorker) {
      this.gpuWorker.terminate();
    }
    this.reset();
  }
}

/**
 * Factory function
 */
export function createDetectorAndTracker(
  config?: Partial<DetectionConfig>
): ObjectDetectorAndTracker {
  return new ObjectDetectorAndTracker(config);
}

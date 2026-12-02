## VindiStream Video Analyzer — Complete Implementation

A comprehensive 15-phase football video analysis system that transforms raw match footage into actionable insights through AI-powered detection, tracking, and visualization.

---

## 📊 System Architecture

```
Video Input (RTMP/SRT/WebRTC/Upload)
           ↓
Frame Extraction (10-30 FPS)
           ↓
YOLO Detection (Players, Ball, Refs)
           ↓
ByteTrack Persistent Tracking
           ↓
Coordinate Mapping (Pixel → Field)
           ↓
Analytics Engine (Distance, Speed, Formation)
           ↓
Event Detection (Goals, Shots, Tackles)
           ↓
PostgreSQL Storage
           ↓
Heatmap Generation
Highlight Extraction
Tactical Visualization
           ↓
React Dashboard
```

---

## 🔧 Core Services

### 1. **Frame Extractor** (`frame-extractor.ts`)
Extracts frames from various video sources with configurable FPS and resolution.

```typescript
import { createFrameExtractor } from '@/lib/frame-extractor';

const extractor = createFrameExtractor({
  matchId: 'match-001',
  source: 'upload', // 'rtmp' | 'srt' | 'webrtc' | 'upload'
  fps: 10,
  resolution: { width: 1920, height: 1080 },
  format: 'jpg',
  compressionQuality: 85,
});

// Progress tracking
extractor.onProgress((progress) => {
  console.log(`${progress.progress.toFixed(0)}% complete`);
});

// Extract and upload
const frames = await extractor.extractFrames(videoFile, 90);
await extractor.uploadFramesToStorage(frames);
```

**Supported Sources:**
- RTMP streams
- SRT streams
- WebRTC streams
- Uploaded video files

---

### 2. **Detection & Tracking** (`detection-tracker.ts`)
Real-time object detection using YOLO11 with ByteTrack for persistent player IDs.

```typescript
import { createDetectorAndTracker } from '@/lib/detection-tracker';

const detector = createDetectorAndTracker({
  model: 'yolov11n', // nano (fastest) to yolov11x (most accurate)
  confidence: 0.45,
  iouThreshold: 0.5,
  trackingBackend: 'bytetrack',
  gpuAcceleration: true,
});

// Process each frame
const detections = await detector.detectFrame(canvas, frameNum, timestamp);

// Get tracked objects
const tracks = detector.getActiveTracks();
const playerTracks = detector.getTracksByClass('player');
```

**Detection Classes:**
- `player` - Football players
- `ball` - Football/ball
- `referee` - Match officials
- `goalpost` - Goal structure

---

### 3. **Analytics Engine** (`analytics-engine.ts`)
Calculates physical, tactical, and technical metrics.

```typescript
import { createAnalyticsEngine } from '@/lib/analytics-engine';

const analytics = createAnalyticsEngine();
analytics.setCalibration(1920 / 105); // pixels per meter

// Process detection history
detectionHistory.forEach(frame => analytics.processFrame(frame));

// Get results
const matchAnalytics = analytics.getMatchAnalytics();

console.log(`Home: ${matchAnalytics.home.totalDistance}m`);
console.log(`Away: ${matchAnalytics.away.avgTeamSpeed} m/s`);

// Player metrics
matchAnalytics.players.forEach((metrics, playerId) => {
  console.log(`Player #${playerId}: ${metrics.distanceCovered}m`);
});
```

**Metrics Calculated:**
- Distance covered (m)
- Max/avg speed (m/s)
- Sprint count & distance
- Acceleration/deceleration
- Team formation shape
- Defensive compactness
- Pressing intensity

---

### 4. **Event Detector** (`event-detector.ts`)
Automatic detection of football events with confidence scores.

```typescript
import { createEventDetector } from '@/lib/event-detector';

const detector = createEventDetector({
  enableGoalDetection: true,
  enableShotDetection: true,
  enableCornerDetection: true,
  enableTackleDetection: true,
  goalConfidenceThreshold: 0.8,
  useAudioAnalysis: true,
  useCrowdDetection: true,
});

// Process frames
const events = detector.processFrame(frameDetections);

// Query specific events
const goals = detector.getEventsByType('goal');
```

**Detectable Events:**
- Goals
- Shots
- Corners
- Fouls
- Tackles
- Passes
- Dribbles
- Interceptions
- Headers
- Saves

---

### 5. **Coordinate Mapper** (`coordinate-mapper.ts`)
Homography-based transformation from pixel to field coordinates.

```typescript
import { createCoordinateMapper } from '@/lib/coordinate-mapper';

const mapper = createCoordinateMapper('match-001');

// Calibrate from 4 corner points
mapper.calibrateFromCorners({
  topLeft: {
    pixel: { x: 100, y: 80 },
    field: { x: 0, y: 0 },
  },
  topRight: {
    pixel: { x: 1820, y: 80 },
    field: { x: 105, y: 0 },
  },
  bottomLeft: {
    pixel: { x: 100, y: 1000 },
    field: { x: 0, y: 68 },
  },
  bottomRight: {
    pixel: { x: 1820, y: 1000 },
    field: { x: 105, y: 68 },
  },
});

await mapper.saveCalibration();

// Convert coordinates
const playerPixel = { x: 960, y: 540 };
const playerField = mapper.pixelToField(playerPixel);
// → { x: 52.5, y: 34 } (meters)
```

**Field Dimensions:**
- Width: 0-105 meters (FIFA regulation)
- Height: 0-68 meters (FIFA regulation)

---

### 6. **Visualization Service** (`visualization-service.ts`)
Generates heatmaps and tactical visualizations.

```typescript
import { 
  createHeatmapGenerator,
  createTacticalVisualizer 
} from '@/lib/visualization-service';

// Heatmaps
const heatmapGen = createHeatmapGenerator();
const movementHeat = heatmapGen.generateMovementHeatmap(
  'match-001',
  detectionHistory
);
const attackingHeat = heatmapGen.generateAttackingHeatmap(
  'match-001',
  detectionHistory
);
await heatmapGen.saveHeatmap(movementHeat);

// Tactical analysis
const tacticalViz = createTacticalVisualizer();
const analysis = tacticalViz.generateTacticalAnalysis(
  'match-001',
  homeFormations,
  awayFormations,
  homeFrames,
  awayFrames
);
```

**Heatmap Types:**
- `movement` - Player position heatmap
- `attacking` - Attacking zone intensity
- `defense` - Defensive zone intensity
- `passing` - Pass origin heatmap
- `possession` - Ball possession zones

---

### 7. **Highlight Generator** (`highlight-generator.ts`)
Automatically creates highlight clips from detected events.

```typescript
import { createHighlightGenerator } from '@/lib/highlight-generator';

const highlighter = createHighlightGenerator(25); // 25 FPS

// Generate clips from events
const clips = highlighter.generateClipsFromEvents(
  'match-001',
  allEvents,
  totalFrames
);

// Merge overlapping clips
const merged = highlighter.mergeOverlappingClips(clips);

// Select best for 3-minute reel
const best = highlighter.selectBestClips(merged, 180);

// Create reel
const reel = highlighter.createHighlightReel('match-001', best);

// Queue for video generation
for (const clip of best) {
  await highlighter.queueClipForGeneration(clip);
}
```

**Clip Duration Ranges:**
- Goal: 6s before + 12s after = 18s
- Shot: 5s before + 7s after = 12s
- Tackle: 1.8s before + 3.6s after = 5.4s
- Corner: 2.4s before + 7s after = 9.4s

---

### 8. **Analytics Dashboard** (`AnalyticsDashboard.tsx`)
React component for displaying all analysis results.

```typescript
import { AnalyticsDashboard } from '@/components/AnalyticsDashboard';

<AnalyticsDashboard
  matchId="match-001"
  data={dashboardData}
  isLoading={false}
  onEventClick={(event) => console.log(event)}
  onHighlightClick={(clip) => playVideo(clip)}
/>
```

**Dashboard Features:**
- Match overview (goals, shots, corners)
- Team statistics (distance, speed, formation)
- Heatmap visualization
- Event timeline
- Player statistics table
- Highlight clips gallery
- Top performers ranking

---

## 📦 Database Schema

### Core Tables

**`match_analytics`**
- Match metadata and team metrics
- Analysis status and timestamps

**`player_tracking`**
- Frame-by-frame player positions
- Pixel and field coordinates
- Detection confidence

**`player_metrics`**
- Aggregated player statistics
- Physical, tactical, technical metrics
- Recovery metrics

**`football_events`**
- Detected match events
- Event metadata and positions
- Event confidence scores

**`ball_tracking`**
- Ball trajectory and positions
- Velocity and acceleration
- Height estimation

**`heatmaps`**
- Grid-based intensity data
- Heatmap type and player/team
- Normalized values (0-1)

**`highlight_segments`**
- Highlight clip metadata
- Frame ranges and timings
- Event associations

**`frame_storage`**
- Frame file locations
- Storage format and compression
- Metadata for retrieval

---

## 🚀 Quick Start

### Step 1: Upload a Video

```typescript
// Get video file from input
const videoFile = document.getElementById('videoInput').files[0];

// Extract frames
const extractor = createFrameExtractor({
  matchId: 'match-001',
  source: 'upload',
  fps: 10,
  resolution: { width: 1920, height: 1080 },
  format: 'jpg',
});

const frames = await extractor.extractFrames(videoFile, 90);
await extractor.uploadFramesToStorage(frames);
```

### Step 2: Run Detection

```typescript
const detector = createDetectorAndTracker({
  model: 'yolov11n',
  confidence: 0.45,
  trackingBackend: 'bytetrack',
});

const detectionHistory = [];
for (const frame of uploadedFrames) {
  const canvas = await renderFrameToCanvas(frame.url);
  const detections = await detector.detectFrame(canvas, frame.frameNumber, frame.timestamp);
  detectionHistory.push(detections);
}
```

### Step 3: Calibrate Coordinates

```typescript
const mapper = createCoordinateMapper('match-001');

// User manually identifies 4 pitch corners in UI
mapper.calibrateFromCorners(userSelectedCorners);
await mapper.saveCalibration();
```

### Step 4: Calculate Analytics

```typescript
const analytics = createAnalyticsEngine();
analytics.setCalibration(1920 / 105);

detectionHistory.forEach(frame => analytics.processFrame(frame));
const matchAnalytics = analytics.getMatchAnalytics();
```

### Step 5: Detect Events & Generate Highlights

```typescript
const eventDetector = createEventDetector();
const events = [];
detectionHistory.forEach(frame => {
  events.push(...eventDetector.processFrame(frame));
});

const highlighter = createHighlightGenerator(25);
const clips = highlighter.generateClipsFromEvents('match-001', events, detectionHistory.length);
const reel = highlighter.createHighlightReel('match-001', clips);
```

### Step 6: Display Dashboard

```typescript
const dashboardData = {
  matchId: 'match-001',
  matchMetrics: matchAnalytics,
  events,
  heatmaps: [...],
  topPerformers: [...],
  replaySegments: clips,
};

<AnalyticsDashboard data={dashboardData} />
```

---

## 📱 API Endpoints Required

### Backend Services

```
POST /api/detect
  Input: { image, model, confidence, iou_threshold }
  Output: { detections: [...] }
  
POST /api/extract-frames
  Input: { sourceUrl, fps, resolution, format }
  Output: { frames: [...] }
  
POST /api/generate-video-clip
  Input: { frameDirectory, startFrame, endFrame, fps, resolution }
  Output: Video blob (MP4/WebM)
  
POST /api/queue-video-generation
  Input: { clipId, matchId, startFrame, endFrame }
  Output: { jobId: "..." }
  
WebSocket /ws/stream-analysis
  Real-time analysis updates and progress events
```

---

## 🎯 Implementation Phases

### MVP (3 weeks)
1. Frame extraction ✓
2. Player detection ✓
3. Distance calculation ✓
4. Basic heatmap ✓
5. Match report export ✓

### Phase 2 (2-3 weeks)
6. Ball tracking
7. Event detection
8. Highlight generation
9. Team tactics analysis

### Phase 3 (Optional, 1-2 months)
10. Tactical AI coaching
11. Commentary generation
12. Advanced formations
13. Injury prediction
14. Fatigue management
15. Real-time optimization

---

## 🔧 Configuration

### Frame Extraction Config

```typescript
{
  fps: 10,              // 10 for analysis, 25-30 for tracking
  resolution: {
    width: 1920,
    height: 1080,
  },
  format: 'jpg',        // jpg, png, webp
  compressionQuality: 85, // 0-100
}
```

### Detection Config

```typescript
{
  model: 'yolov11n',    // n=nano, s=small, m=medium, l=large, x=xlarge
  confidence: 0.45,     // 0-1
  iouThreshold: 0.5,    // 0-1
  trackingBackend: 'bytetrack', // or 'deepsort'
  gpuAcceleration: true,
}
```

### Event Detection Config

```typescript
{
  enableGoalDetection: true,
  enableShotDetection: true,
  enableCornerDetection: true,
  enableFoulDetection: true,
  enableTackleDetection: true,
  goalConfidenceThreshold: 0.8,
  shotConfidenceThreshold: 0.6,
  cornerConfidenceThreshold: 0.7,
  useAudioAnalysis: true,
  useCrowdDetection: true,
}
```

---

## 📊 Expected Performance

### Detection Accuracy
- Player detection: 92-96%
- Ball detection: 85-90%
- Event detection: 75-85% (depends on event type)

### Processing Speed
- Frame extraction: 30-60 fps (on GPU)
- Detection: 15-30 fps (on GPU)
- Analytics: Real-time
- End-to-end for 90-min match: 15-30 minutes

### System Requirements
- GPU: RTX 3060+ (recommended)
- Memory: 8GB+ RAM, 4GB+ VRAM
- Storage: ~50GB per match (at 10 fps, HD)

---

## 🔐 Security & Privacy

- All video data encrypted in transit
- Frame storage secured with role-based access
- PII anonymization for player data
- GDPR-compliant data retention policies
- Audit logging for analytics access

---

## 📝 Example: Complete Analysis Pipeline

See `IMPLEMENTATION_GUIDE.ts` for full examples including:
- Phase-by-phase breakdowns
- Complete pipeline execution
- Error handling
- Progress tracking

---

## 🤝 Integration Points

The analyzer integrates with:
- **Supabase**: Data storage and authentication
- **S3/Cloud Storage**: Frame and video storage
- **Redis**: Task queue for background jobs
- **CUDA/GPU**: GPU-accelerated inference
- **FFmpeg**: Video processing (backend)
- **WebRTC**: Live stream ingestion

---

## 📚 References

- [YOLO11 Documentation](https://docs.ultralytics.com/models/yolov11/)
- [ByteTrack Paper](https://arxiv.org/abs/2110.06864)
- [Homography Transformation](https://en.wikipedia.org/wiki/Homography_(computer_vision))
- [Football Analytics](https://en.wikipedia.org/wiki/Analytics_in_sports#Football)

---

## 📄 License

MIT License - See LICENSE file for details

---

## 🤔 FAQ

**Q: Can I use this with live streams?**
A: Yes, use RTMP/SRT source with a streaming server like MediaMTX.

**Q: What's the minimum video quality needed?**
A: 720p minimum, 1080p recommended for best accuracy.

**Q: Can I customize the detection model?**
A: Yes, swap the model with your own fine-tuned YOLO weights.

**Q: How do I improve detection accuracy?**
A: Use larger models (yolov11l/x), increase FPS, fine-tune on your data.

**Q: Is real-time analysis possible?**
A: Yes, with proper GPU acceleration and lower resolution/FPS settings.

---

## 📞 Support

For issues, questions, or contributions:
- Create an issue on GitHub
- Email: support@vindistream.com
- Documentation: https://docs.vindistream.com

---

**VindiStream Video Analyzer** - Transform football matches into insights.

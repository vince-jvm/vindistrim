# OpenAI Vision Integration - Developer Quick Start

**For**: Frontend and Backend Integration  
**Status**: Ready to Use  
**Date**: May 25, 2026  

---

## 📦 AVAILABLE SERVICES

### 1. OpenAI Vision Service
Provides unified frame analysis:

```typescript
import { visionService } from '@/lib/openai-vision-service';
import type { VisionAnalysisResult, SportsFrameAnalysis, AcademicFrameAnalysis } from '@/lib/openai-vision-service';

// Analyze a single frame (auto-detect content type)
const result: VisionAnalysisResult = await visionService.analyzeFrameAuto(frameBase64);

// Analyze academic content specifically
const academicAnalysis: AcademicFrameAnalysis = await visionService.analyzeAcademicFrame(frameBase64, {
  documentType: 'lecture_slide',
  previousText: 'Previously extracted text for context',
});

// Analyze sports content specifically
const sportsAnalysis: SportsFrameAnalysis = await visionService.analyzeSportsFrame(frameBase64, {
  sportType: 'soccer',
  previousDetections: [...], // Track consistency
});

// Batch process multiple frames
const results = await visionService.analyzeFrames([
  { base64: frame1, index: 0, timestamp: 0 },
  { base64: frame2, index: 1, timestamp: 1000 },
  // ... more frames
], 'auto'); // or 'academic' or 'sports'
```

### 2. OpenAI Video Processor
Handles full video processing pipeline:

```typescript
import { videoProcessor } from '@/lib/openai-video-processor';

// Process video from any source
await videoProcessor.processVideo({
  jobId: 'analysis-123',
  videoSource: {
    type: 'youtube', // or 'gdrive', 'facebook', 'url', 'upload', 'stream'
    url: 'https://youtube.com/watch?v=...',
    analysisType: 'auto', // or 'academic' or 'sports'
    fps: 2, // frames per second
    maxDuration: 600, // max 10 minutes
  },
  onProgress: (progress) => {
    console.log(`${progress.progress}% complete`);
    console.log(`Frames: ${progress.framesProcessed}/${progress.totalFrames}`);
  },
  onFrameAnalyzed: (result) => {
    console.log(`Frame ${result.frameIndex} analyzed`, result.analysis);
  },
});
```

---

## 🎯 USE CASES

### Use Case 1: Video Analyzer Panel (Frontend)

```typescript
// src/components/mas/VideoAnalyzerPanel.tsx
import { videoProcessor } from '@/lib/openai-video-processor';

const handleSubmit = async () => {
  setLoading(true);
  try {
    // Determine analysis type based on user selection
    const analysisType = mode === 'analysis' ? 'auto' : 'academic';

    // Start processing
    const processor = videoProcessor;
    await processor.processVideo({
      jobId: jobData.id,
      videoSource: {
        type: sourceType as any,
        url: sourceUrl || uploadedUrl,
        analysisType,
        fps: 2, // Balanced cost/quality
      },
      onProgress: (progress) => {
        // Update UI with progress
        setProgress(progress.progress);
      },
      onFrameAnalyzed: (result) => {
        // Real-time frame results
        console.log('Frame analyzed:', result);
      },
    });

    toast({ title: 'Analysis Complete!' });
  } catch (err) {
    toast({ title: 'Error', description: err.message });
  } finally {
    setLoading(false);
  }
};
```

### Use Case 2: Academic AI (Content Analysis)

```typescript
// src/hooks/useAcademicAI.ts
import { visionService } from '@/lib/openai-vision-service';

export function useAcademicVideoAnalysis(videoFrames: string[]) {
  const analyzeFrames = async () => {
    const results = await visionService.analyzeFrames(
      videoFrames.map((base64, i) => ({
        base64,
        index: i,
        timestamp: i * 1000, // 1 second per frame
      })),
      'academic'
    );

    // Extract all concepts
    const concepts = results
      .flatMap(r => r.analysis.academic?.concepts || [])
      .filter((v, i, a) => a.indexOf(v) === i);

    // Generate study questions
    const questions = results
      .flatMap(r => r.analysis.academic?.questions || []);

    return { concepts, questions, results };
  };

  return { analyzeFrames };
}
```

### Use Case 3: Sports Analysis (Live Streaming)

```typescript
// src/components/mas/StreamAnalytics.tsx
import { videoProcessor } from '@/lib/openai-video-processor';

const monitorLiveStream = async (rtmpUrl: string) => {
  await videoProcessor.processVideo({
    jobId: `stream-${Date.now()}`,
    videoSource: {
      type: 'stream',
      url: rtmpUrl,
      analysisType: 'sports',
      fps: 2, // Process 2 frames/sec during live stream
    },
    onFrameAnalyzed: (result) => {
      // Real-time player detection
      if (result.analysis.sports) {
        const players = result.analysis.sports.detectedObjects
          .filter(obj => obj.type === 'player');
        
        console.log(`${players.length} players detected`);
        
        // Detect events
        result.analysis.sports.events.forEach(event => {
          console.log(`Event: ${event.type} (${event.description})`);
          // Send notification to UI
        });
      }
    },
  });
};
```

### Use Case 4: Real-time Analytics Dashboard

```typescript
// src/components/RealtimeAnalyticsViewer.tsx
import { useVideoAnalysis } from '@/hooks/useVideoAnalysis';

function AnalyticsViewer({ jobId }: { jobId: string }) {
  const { frames, job, result } = useVideoAnalysis(jobId);

  // Extract metrics from frames
  const playerTrajectories = frames
    .flatMap(f => f.trackedPlayers || [])
    .reduce((acc, player) => {
      if (!acc[player.track_id]) acc[player.track_id] = [];
      acc[player.track_id].push(player);
      return acc;
    }, {} as Record<number, any[]>);

  // Detect events
  const events = frames
    .flatMap(f => f.events || [])
    .filter((v, i, a) => a.findIndex(e => e.type === v.type) === i);

  return (
    <div>
      <p>Players: {Object.keys(playerTrajectories).length}</p>
      <p>Events: {events.length}</p>
      {events.map(e => <div key={e.type}>{e.type}</div>)}
    </div>
  );
}
```

---

## 🔄 WORKFLOW DIAGRAM

```
Video Source
    ↓
[Google Drive, YouTube, Facebook, URL, Upload, RTMP Stream]
    ↓
VideoProcessor.processVideo()
    ↓
Extract Frames (at 2 fps)
    ↓
Classify Content Type
    ├─ Academic: Document, Slide, Diagram
    ├─ Sports: Soccer, Basketball, etc.
    └─ Other: Generic video
    ↓
VisionService.analyzeFrameAuto()
    ├─ Academic Analysis
    │  └─ Extract text, concepts, questions
    ├─ Sports Analysis
    │  └─ Detect players, ball, events
    └─ General Description
    ↓
Store Frame Results → Supabase
    ↓
Generate Final Report
    ↓
Display Results → UI
```

---

## 📊 DATABASE SCHEMA

### Frame Storage
```sql
-- Individual frame analysis results
CREATE TABLE frame_storage (
  id uuid PRIMARY KEY,
  job_id uuid REFERENCES video_analysis_jobs(id),
  frame_index integer,
  timestamp integer,
  detections jsonb,        -- Detected objects (players, ball, etc)
  tracked_players jsonb,   -- Player tracking data
  events jsonb,            -- Detected events (goals, fouls, etc)
  analytics jsonb          -- Academic & sports analysis results
);
```

### Video Analysis Jobs
```sql
-- Job tracking
CREATE TABLE video_analysis_jobs (
  id uuid PRIMARY KEY,
  video_id uuid REFERENCES videos(id),
  source_type text,        -- gdrive, youtube, facebook, url, upload, stream
  mode text,              -- analysis or transcription
  status text,            -- queued, processing, done, failed
  progress integer,       -- 0-100
  result_id uuid REFERENCES video_analysis_reports(id),
  created_at timestamptz,
  updated_at timestamptz
);
```

### Analysis Reports
```sql
-- Final analysis results
CREATE TABLE video_analysis_reports (
  id uuid PRIMARY KEY,
  video_id uuid REFERENCES videos(id),
  report jsonb,           -- Full analysis results
  summary text,           -- Text summary
  created_at timestamptz
);
```

---

## 💡 TIPS & BEST PRACTICES

### Cost Optimization
```typescript
// ✅ Good: 2 frames per second ($0.06/minute of video)
fps: 2

// ⚠️ Expensive: 5 frames per second ($0.15/minute)
fps: 5

// ✅ Good: 480p resolution (faster, cheaper)
resolution: '480p'

// ⚠️ Expensive: 1080p resolution
resolution: '1080p'

// ✅ Good: Limit long videos
maxDuration: 600 // 10 minutes max

// ✅ Good: Use smart frame selection
VISION_ANALYSIS_MODE=smart // Fewer frames for stable content
```

### Error Handling
```typescript
try {
  await videoProcessor.processVideo(config);
} catch (error) {
  if (error.message.includes('Invalid URL')) {
    // Handle URL resolution failure
  } else if (error.message.includes('Rate limit')) {
    // Handle API rate limiting
  } else if (error.message.includes('Format not supported')) {
    // Handle unsupported video format
  }
}
```

### Progress Tracking
```typescript
onProgress: (progress) => {
  // Update database
  await supabase
    .from('video_analysis_jobs')
    .update({ progress: progress.progress })
    .eq('id', jobId);

  // Emit WebSocket event for real-time UI update
  broadcastProgressUpdate(jobId, progress);

  // Log for monitoring
  console.log(`[${jobId}] ${progress.progress}%`);
}
```

---

## 🧪 TESTING

### Test with Sample Videos

```typescript
// Academic content test
await videoProcessor.processVideo({
  jobId: 'test-academic',
  videoSource: {
    type: 'youtube',
    url: 'https://youtube.com/watch?v=dQw4w9WgXcQ', // Test video
    analysisType: 'academic',
  },
});

// Sports content test
await videoProcessor.processVideo({
  jobId: 'test-sports',
  videoSource: {
    type: 'youtube',
    url: 'https://youtube.com/watch?v=...', // Soccer match
    analysisType: 'sports',
  },
});

// Auto-detect test
await videoProcessor.processVideo({
  jobId: 'test-auto',
  videoSource: {
    type: 'url',
    url: 'https://example.com/video.mp4',
    analysisType: 'auto',
  },
});
```

### Monitor API Usage

```typescript
// Get frame sampling strategy
const frames = visionService.getFrameSamplingStrategy(
  totalFrames: 1800,      // 30 minutes @ 60fps
  videoDurationSeconds: 1800
);

console.log(`Will process ${frames.length} frames`);
console.log(`Estimated cost: $${frames.length * 0.03} USD`);
```

---

## 📚 RELATED FILES

- [OPENAI_UNIFIED_SETUP.md](./OPENAI_UNIFIED_SETUP.md) - Full configuration guide
- [src/lib/openai-vision-service.ts](../src/lib/openai-vision-service.ts) - Vision service implementation
- [src/lib/openai-video-processor.ts](../src/lib/openai-video-processor.ts) - Video processor implementation
- [src/components/mas/VideoAnalyzerPanel.tsx](../src/components/mas/VideoAnalyzerPanel.tsx) - UI component
- [.env.local](./.env.local) - Configuration file

---

## ✅ CHECKLIST FOR DEVELOPERS

- [ ] Read `.env.local` configuration
- [ ] Import vision service in your component
- [ ] Handle progress callbacks
- [ ] Store results in Supabase
- [ ] Display results to user
- [ ] Test with sample video
- [ ] Monitor API usage
- [ ] Handle errors gracefully
- [ ] Deploy to production

---

**Happy analyzing! 🚀**

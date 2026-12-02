# PRODUCTION VIDEO ANALYZER - QUICK REFERENCE

## 🚀 Quick Start (Copy & Paste)

```typescript
import { createVideoProcessor } from '@/lib/video-processor';

// Create processor
const processor = createVideoProcessor({ fps: 10, detectionModel: 'medium' });

// Process video
const jobId = `job-${Date.now()}`;
await processor.processVideo(jobId, videoUrl, 'upload', {
  onProgress: (p) => console.log(`${p.progress}%`),
});

// Display results
<AnalyticsDashboard jobId={jobId} />
```

---

## 📦 Imports

```typescript
// Processing
import { createVideoProcessor } from '@/lib/video-processor';

// Hooks
import { useVideoAnalysis, useVideoAnalysisJobs } from '@/hooks/useVideoAnalysis';

// Components
import { RealtimeAnalyticsViewer } from '@/components/RealtimeAnalyticsViewer';
import { AnalyticsDashboard } from '@/components/AnalyticsDashboardReal';
```

---

## ⚙️ Configuration Presets

```typescript
// MVP - Fast
{ fps: 5, resolution: '720p', detectionModel: 'nano' }

// Production - Recommended
{ fps: 10, resolution: '1080p', detectionModel: 'medium' }

// Premium - High Quality
{ fps: 30, resolution: '1440p', detectionModel: 'xlarge' }
```

---

## 📹 Process Video

```typescript
// Uploaded file
processor.processVideo(jobId, url, 'upload');

// Google Drive
processor.processVideo(jobId, driveUrl, 'gdrive');

// YouTube
processor.processVideo(jobId, youtubeUrl, 'youtube');

// Direct URL
processor.processVideo(jobId, url, 'url');

// With callback
processor.processVideo(jobId, url, 'upload', {
  onProgress: (progress) => {
    console.log(`${progress.progress}%`);
    console.log(`${progress.framesProcessed}/${progress.totalFrames}`);
  }
});
```

---

## 🎥 Process Live Stream

```typescript
processor.processLiveStream(
  streamId,
  'rtmp://broadcast.local/live',
  300, // seconds
  {
    onProgress: (p) => console.log(p.progress),
    onFrame: (result) => console.log(result.detections.length),
  }
);
```

---

## 🪝 React Hooks

```typescript
// Single job
const { job, result, frames, loading, error } = useVideoAnalysis(jobId);

// All jobs
const { jobs, loading, refetch } = useVideoAnalysisJobs();

// Job status
job.status; // 'queued' | 'processing' | 'done' | 'failed'
job.progress; // 0-100
job.error; // Error message if failed

// Results
result.totalFrames;
result.duration;
result.playerMetrics;
result.events;
result.heatmaps;
result.highlights;

// Frames
frames.map(f => ({
  frameIndex: f.frameIndex,
  detections: f.detections,    // Objects in frame
  trackedPlayers: f.trackedPlayers,
  events: f.events,              // Events detected
  analytics: f.analytics,        // Player metrics
}));
```

---

## 🎨 Components

### RealtimeAnalyticsViewer
```typescript
<RealtimeAnalyticsViewer
  jobId={jobId}
  onComplete={(reportId) => { /* Report ready */ }}
/>
```

### AnalyticsDashboard
```typescript
// With job ID
<AnalyticsDashboard jobId={jobId} />

// With report ID
<AnalyticsDashboard reportId={reportId} />
```

---

## 📊 Access Data

```typescript
// Get job status
const { job } = useVideoAnalysis(jobId);
console.log(job.progress); // 0-100

// Get frames
const { frames } = useVideoAnalysis(jobId);
frames.forEach(frame => {
  console.log(frame.frameIndex);
  console.log(frame.detections.length);
  console.log(frame.trackedPlayers);
  console.log(frame.events);
});

// Get final results
const { result } = useVideoAnalysis(jobId);
result.playerMetrics.forEach(player => {
  console.log(player.distanceCovered);
  console.log(player.maxSpeed);
  console.log(player.sprintCount);
});
```

---

## 🗄️ Database Queries

```typescript
// Get all jobs
supabase.from('video_analysis_jobs').select('*');

// Get job progress
supabase
  .from('video_analysis_jobs')
  .select('*')
  .eq('id', jobId)
  .single();

// Get frames for job
supabase
  .from('frame_storage')
  .select('*')
  .eq('job_id', jobId)
  .order('frame_index');

// Get report
supabase
  .from('video_analysis_reports')
  .select('*')
  .eq('id', reportId)
  .single();
```

---

## 🔄 Real-time Subscriptions

```typescript
// useVideoAnalysis hook handles subscriptions automatically
const { job, result, frames } = useVideoAnalysis(jobId);
// Updates automatically as data changes in database
```

---

## ❌ Error Handling

```typescript
try {
  await processor.processVideo(jobId, url, 'upload');
} catch (error) {
  if (error.message.includes('Could not resolve video URL')) {
    // Invalid video source
  } else if (error.message.includes('No frames extracted')) {
    // Video format not supported
  } else if (error.message.includes('detection')) {
    // Detection service error
  }
}
```

---

## 📈 Performance Tips

| Metric | Impact | Recommendation |
|--------|--------|-----------------|
| FPS | Higher = more accurate, slower | Use 10 for most cases |
| Resolution | Higher = better detection | Use 1080p for balance |
| Model | Larger = better, slower | Use 'medium' default |
| Tracking | CPU intensive | Enable if needed |
| Events | Fast detection | Always enable |
| Heatmaps | Memory intensive | Disable if needed |

---

## 🧪 Quick Test

```typescript
// 1. Upload video
const processor = createVideoProcessor();
const jobId = `test-${Date.now()}`;

// 2. Start analysis
await processor.processVideo(jobId, videoUrl, 'upload');

// 3. View progress
const { job, frames } = useVideoAnalysis(jobId);
console.log(`Progress: ${job.progress}%`);
console.log(`Frames: ${frames.length}`);

// 4. View results
<RealtimeAnalyticsViewer jobId={jobId} />

// 5. View final report
<AnalyticsDashboard jobId={jobId} />
```

---

## 📝 File Locations

```
src/lib/
  ├─ video-processor.ts           # Main processor
  ├─ video-analyzer-index.ts      # Exports
  ├─ PRODUCTION_VIDEO_ANALYZER_GUIDE.ts

src/hooks/
  ├─ useVideoAnalysis.ts          # Hooks

src/components/
  ├─ RealtimeAnalyticsViewer.tsx  # Live viewer
  ├─ AnalyticsDashboardReal.tsx   # Results dashboard
  ├─ mas/
  │   └─ VideoAnalyzerPanel.tsx   # Upload UI

📄 Documentation
  ├─ PRODUCTION_VIDEO_ANALYZER_README.md
  ├─ INTEGRATION_VIDEO_ANALYZER_GUIDE.md
  ├─ PRODUCTION_IMPLEMENTATION_SUMMARY.md
  └─ VIDEO_ANALYZER_QUICK_REFERENCE.md (this file)
```

---

## 🔗 Integration Checklist

- [ ] Import VideoProcessor
- [ ] Create processor instance
- [ ] Call processVideo() or processLiveStream()
- [ ] Import useVideoAnalysis hook
- [ ] Wrap component with hook
- [ ] Import RealtimeAnalyticsViewer
- [ ] Display during processing
- [ ] Import AnalyticsDashboard
- [ ] Display after completion
- [ ] Test with sample video
- [ ] Handle errors
- [ ] Configure for production

---

## 💡 Pro Tips

1. **Start with 'medium' model** - Best balance of speed and accuracy
2. **Use fps: 10** - Sufficient for most sports analysis
3. **Enable all features** - Heatmaps and highlights add value
4. **Subscribe to progress** - Shows users something is happening
5. **Store jobId** - Allows users to revisit analysis later
6. **Cache results** - Don't reprocess same video twice
7. **Test with 5min video** - Full analysis in 60-90 seconds

---

## 🐛 Common Issues

| Issue | Solution |
|-------|----------|
| Video won't upload | Check file format, size, permissions |
| No detections | Verify video quality, try different model |
| Stuck at 0% | Check browser console, restart job |
| Results not updating | Verify Supabase realtime enabled |
| High memory usage | Lower fps or resolution, use smaller model |

---

## 📞 Quick Links

- **Full Guide**: PRODUCTION_VIDEO_ANALYZER_README.md
- **Integration**: INTEGRATION_VIDEO_ANALYZER_GUIDE.md
- **Code Examples**: src/lib/PRODUCTION_VIDEO_ANALYZER_GUIDE.ts
- **Implementation**: PRODUCTION_IMPLEMENTATION_SUMMARY.md

---

**Version**: 1.0  
**Last Updated**: May 20, 2026  
**Status**: Production Ready ✅

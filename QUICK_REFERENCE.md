# Quick Reference: Unified Viewer Integration

## What's New? 🎉

Your video streaming platform now has:
- ✅ Unified storage for ALL recorded videos (single bucket)
- ✅ Support for 30+ video formats (MP4, MKV, WebM, MOV, etc.)
- ✅ Automatic format detection and format badges
- ✅ Instant replay playback after streams end
- ✅ New video library UI with search, filter, and storage meter

---

## For Broadcasters

### Record & Stream

```typescript
// 1. Start recording (automatic)
// - Browser captures audio/video
// - Saves locally + uploads to unified storage

// 2. Stream ends
// - Replay automatically available
// - Video accessible from "Stream Recordings" section

// 3. View recorded videos
// Navigate to: Channel → "Stream Recordings" (new section)
// - See all your recordings
// - Search by title/description
// - Download or delete videos
// - Monitor storage usage
```

### Supported Recording Formats

| Format | Status | Browser Support |
|--------|--------|-----------------|
| MP4 (H.264) | ✅ Native | All browsers |
| WebM (VP9) | ✅ Native | Chrome, Firefox, Edge |
| MOV (QuickTime) | ✅ Native | Safari, Chrome |
| MKV (advanced) | 🔄 Transcoded | All browsers (5-10 min wait) |
| AVI | ⚠️ Partial | Depends on codec |
| Others | 🔄 Transcoded | Mux handles it |

---

## For Viewers

### Watch Recorded Videos

```
1. Go to Channel page
2. Scroll to "Stream Recordings" section (NEW!)
3. Browse videos in grid or list view
4. Click a video to play
5. Video auto-detects format and plays:
   - MP4/WebM/MOV → Plays instantly
   - MKV/TS → Transcodes & plays (2-5 min)
6. Enjoy full playback controls:
   - Play/Pause
   - Seek to any point
   - Adjust volume
   - Change playback speed
   - Fullscreen
```

### Format Badges

What the colored badges mean:

| Badge Color | Format | What it means |
|------------|--------|----------------|
| 🟢 Green | MP4, WebM, MOV | Plays instantly |
| 🟡 Amber | AVI, WMV, FLV | Might work, codec-dependent |
| 🟣 Purple | MKV, TS, 3GP | Takes 2-5 min to prepare, then plays |
| 🔵 Blue | R3D, BRAW, MXF | Professional formats, needs transcoding |

---

## For Developers

### Import & Use

```typescript
// 1. Display video library in your component
import RecordedVideoLibrary from '@/components/RecordedVideoLibrary';

<RecordedVideoLibrary
  userId={user.id}
  source="stream_recording"
  compact={false}
  maxItems={12}
/>

// 2. Fetch videos programmatically
import { useVideoLibrary } from '@/hooks/useVideoLibrary';

const { videos, isLoading } = useVideoLibrary(userId);

// 3. Query unified storage directly
import { UnifiedVideoStorage } from '@/lib/unified-video-storage';

const videos = await UnifiedVideoStorage.listUserVideos(userId, {
  limit: 50,
  source: 'stream_recording'
});
```

### Component Props

```typescript
interface RecordedVideoLibraryProps {
  userId?: string;                    // User to show videos for
  source?: 'stream_recording' |       // Filter by video source
           'user_upload' | 
           'rtmp_stream' | 
           'live_broadcast';
  onVideoSelect?: (video) => void;    // Callback when user clicks video
  compact?: boolean;                  // Hide search/filter (default: false)
  maxItems?: number;                  // Max videos to display (default: 20)
}
```

### API Endpoints

```
GET    /api/videos?limit=10&offset=0&source=stream_recording
       → List videos with pagination and filtering

POST   /api/videos
       → Create video metadata record

GET    /api/videos/{id}
       → Get video details

PATCH  /api/videos/{id}
       → Update title/description

DELETE /api/videos/{id}
       → Delete video

GET    /api/videos/storage/stats
       → Get storage usage breakdown
```

### Database Schema

```typescript
// Video record in channel_videos table
{
  id: string;                    // UUID
  user_id: string;               // User who owns it
  title: string;                 // "Soccer Match 2026-05-28"
  description?: string;          // Optional description
  storage_path: string;          // "videos/{userId}/stream_recording/{date}/{file}"
  public_url: string;            // Direct URL to play
  file_size: number;             // Bytes
  mime_type: string;             // "video/mp4" or "video/x-matroska"
  duration: number;              // Seconds
  resolution: string;            // "1080p", "720p", etc.
  sport_type?: string;           // "soccer", "football", etc.
  venue?: string;                // "Central Stadium"
  source: string;                // "stream_recording", "user_upload"
  stream_id?: string;            // Link to original stream
  created_at: Date;              // When recorded
  updated_at: Date;              // Last modified
}
```

---

## Troubleshooting

### "Video won't play"
1. Check format badge color (purple = needs transcoding)
2. Wait if transcoding (shows "Processing..." state)
3. Try different browser
4. Check internet connection

### "Format badge shows gray"
- File extension not recognized
- Solution: Check file extension matches format (e.g., `.mkv` for Matroska)

### "Replay not appearing after stream"
1. Check if recording completed (look at console logs)
2. Refresh page
3. Check storage usage isn't exceeded
4. Contact support if still missing

### "Video player controls not working"
1. Refresh page
2. Try different browser
3. Clear browser cache
4. Try fullscreen mode

### "Storage usage showing wrong amount"
- Click refresh button or reload page
- Storage stats update every 5 seconds

---

## Performance Tips

### For Broadcasters

1. **Recording Quality**
   - Use H.264 codec for best compatibility
   - 1080p @ 30fps is sweet spot
   - 4-8 Mbps bitrate for good quality

2. **Upload Speed**
   - Larger files take longer to upload
   - 1 hour video ≈ 2-3 GB file
   - On slow connection: might take 30+ min

3. **Storage Quota**
   - Default: 5 GB per user
   - Monitor storage meter
   - Delete old recordings if needed

### For Viewers

1. **Playback Speed**
   - Native formats (MP4, WebM) = instant
   - Transcoded formats (MKV, TS) = 2-5 minutes first time
   - Cached videos = instant after first play

2. **Quality Selection**
   - Auto-selects based on your connection
   - Falls back to lower quality if buffering

3. **Bandwidth**
   - 4 Mbps = 1080p smooth
   - 2 Mbps = 720p smooth
   - 1 Mbps = 480p with buffering

---

## Files & Documentation

| Document | Purpose | For Whom |
|----------|---------|----------|
| **VIEWER_INTEGRATION_GUIDE.md** | Complete architecture & integration details | Developers |
| **MULTI_FORMAT_VIDEO_GUIDE.md** | All format details & troubleshooting | Developers & Technical Users |
| **VIEWER_DEPLOYMENT_SUMMARY.md** | Deployment steps & testing checklist | DevOps / Team Lead |
| **QUICK_REFERENCE.md** (this file) | Quick lookup for common tasks | Everyone |

---

## Code Snippets

### Display Recorded Videos

```tsx
import RecordedVideoLibrary from '@/components/RecordedVideoLibrary';

export function MyVideoPage() {
  return (
    <div>
      <h1>My Recordings</h1>
      <RecordedVideoLibrary
        userId={userId}
        source="stream_recording"
      />
    </div>
  );
}
```

### Play Video Programmatically

```tsx
import VideoPlayer from '@/components/mas/VideoPlayer';

export function VideoViewer({ videoUrl }) {
  return (
    <VideoPlayer
      src={videoUrl}
      title="My Recording"
      autoPlay={false}
      onEnded={() => console.log('Video finished')}
    />
  );
}
```

### Query Video Storage

```typescript
import { UnifiedVideoStorage } from '@/lib/unified-video-storage';

// List all recordings
const videos = await UnifiedVideoStorage.listUserVideos(userId, {
  limit: 50,
  source: 'stream_recording'
});

// Get storage usage
const stats = await UnifiedVideoStorage.getUserStorageUsage(userId);
console.log(`Using ${stats.totalGB} GB of ${5} GB`);

// Download video
window.open(video.publicUrl);

// Delete video
await UnifiedVideoStorage.deleteVideo(videoId, userId);
```

### API Call Example

```typescript
// Get all recorded videos for a user
fetch('/api/videos?source=stream_recording&limit=10')
  .then(r => r.json())
  .then(data => {
    console.log(`Found ${data.data.length} recordings`);
  });

// Get storage stats
fetch('/api/videos/storage/stats')
  .then(r => r.json())
  .then(stats => {
    console.log(`Total: ${stats.totalGB} GB`);
    console.log(`By source:`, stats.breakdown);
  });
```

---

## What's Under the Hood?

### Data Flow: Recording to Playback

```
┌─────────────┐
│ Live Stream │ → Recorder captures audio/video
└─────────────┘
       ↓
┌─────────────┐
│  MediaBlob  │ → Saved locally (IndexedDB)
└─────────────┘
       ↓
┌──────────────────────┐
│ UnifiedVideoStorage  │ → Uploaded to Supabase bucket
└──────────────────────┘
       ↓
┌──────────────────────┐
│ channel_videos table │ → Metadata stored (title, duration, mime_type, etc.)
└──────────────────────┘
       ↓
┌──────────────────┐
│ Stream Ends      │ → ViewerPlayer queries unified storage
└──────────────────┘
       ↓
┌──────────────────┐
│ Replay Available │ → Video URL returned to VideoPlayer
└──────────────────┘
       ↓
┌──────────────────┐
│ Format Detection │ → Check file extension / MIME type
└──────────────────┘
       ↓
┌─────────────────────────────────────┐
│ If native (MP4, WebM): Play         │
│ If transcoding (MKV, TS): Use Mux   │
└─────────────────────────────────────┘
       ↓
┌──────────────────┐
│ Viewer Watches   │ → Full playback controls available
└──────────────────┘
```

---

## Common Tasks

### Task: Add "Video Library" Section to Page

```tsx
<div className="mt-12 pt-8 border-t border-gray-800/50">
  <h2 className="text-xl font-bold text-white mb-6">Stream Recordings</h2>
  <RecordedVideoLibrary userId={userId} source="stream_recording" />
</div>
```

### Task: Show Video Storage Usage

```tsx
const { data: stats } = await fetch('/api/videos/storage/stats').then(r => r.json());

<div className="text-sm text-gray-400">
  Using {stats.totalGB} GB of 5 GB
</div>
```

### Task: Filter Videos by Date

```typescript
const videos = await UnifiedVideoStorage.listUserVideos(userId);

const thisWeek = videos.filter(v => {
  const videoDate = new Date(v.createdAt);
  const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  return videoDate > weekAgo;
});
```

### Task: Sort by File Size

```typescript
const videos = await UnifiedVideoStorage.listUserVideos(userId);

const largest = videos.sort((a, b) => 
  b.metadata.fileSize - a.metadata.fileSize
);
```

---

## Support Resources

- 📖 Full Documentation: See VIEWER_INTEGRATION_GUIDE.md
- 🎬 Format Reference: See MULTI_FORMAT_VIDEO_GUIDE.md  
- 🚀 Deployment: See VIEWER_DEPLOYMENT_SUMMARY.md
- 💬 Ask in team Slack: #tech or #support

---

## Key Takeaways

✅ **One Unified Bucket** - All videos in one place (no fragmentation)  
✅ **Multiple Formats** - MP4, MKV, WebM, MOV, and 20+ others  
✅ **Instant Replay** - Video available immediately after stream ends  
✅ **Smart Format Handling** - Auto-detects and plays appropriately  
✅ **Great UX** - Search, filter, storage meter, easy downloads  
✅ **Developer Friendly** - Simple APIs and React components  

---

**Last Updated**: May 28, 2026  
**Status**: ✅ Production Ready

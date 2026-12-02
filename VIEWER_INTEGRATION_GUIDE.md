# Unified Viewer Integration Guide

## Overview

This document explains how the viewer components now integrate with the unified video storage system to access recorded videos (MP4, MKV, WebM, MOV, etc.) from the centralized Supabase bucket.

**Key Achievement**: All viewers now access videos from a single unified bucket with support for multiple video formats and automatic transcoding for incompatible formats.

---

## Architecture

### Components Updated

1. **ViewerPlayer.tsx** ✅
   - Integrated UnifiedVideoStorage for fetching recorded streams
   - Automatically queries unified storage when a stream ends
   - Falls back to legacy recording_url if unified storage is unavailable
   - Passes video URL to VideoPlayer component

2. **ChannelViewer.tsx** ✅
   - Added RecordedVideoLibrary component to display stream recordings
   - Organized video library into sections:
     - Stream Recordings (from unified storage)
     - Channel Videos (custom uploads)
     - Image Posts (announcements)

3. **RecordedVideoLibrary.tsx** (NEW) ✅
   - Dedicated React component for displaying recorded videos
   - Features:
     - Grid/List view switching
     - Search and filtering
     - Sort by: Latest, Size, Title
     - Storage usage meter
     - Play, Download, Delete actions
     - Format badges (MP4, MKV, WebM, etc.)

4. **VideoPlayer.tsx** (Already Compatible) ✅
   - Supports all recorded formats:
     - **Native** (browser-supported): MP4, WebM, MOV, OGV, M4V
     - **Partial** (codec-dependent): AVI, WMV, FLV, ASF, RM, RMVB, VOB
     - **Mux Transcoding** (automatic): MKV, TS, MTS, 3GP, and others
     - **Extended**: MXF, R3D, BRAW, RAW images

---

## Data Flow

### Stream Recording → Storage → Playback

```
┌─────────────────────────────────────────────────────────────────┐
│ 1. LIVE STREAM RECORDING                                         │
├─────────────────────────────────────────────────────────────────┤
│ User's browser:                                                  │
│ ├─ MediaRecorder captures audio/video from stream               │
│ ├─ StreamRecorder buffers into segments                         │
│ ├─ Saves to local IndexedDB (for immediate preview)            │
│ └─ Uploads to UnifiedVideoStorage (async)                       │
└─────────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────────┐
│ 2. UNIFIED STORAGE UPLOAD                                        │
├─────────────────────────────────────────────────────────────────┤
│ UnifiedVideoStorage.uploadVideo():                               │
│ ├─ Generates storage path: videos/{userId}/stream_recording/{date}/{filename}.ext
│ ├─ Uploads Blob to Supabase S3 bucket (channel-videos)          │
│ ├─ Creates metadata record in channel_videos table               │
│ │  └─ id, user_id, title, storage_path, public_url, file_size,  │
│ │     mime_type, duration, resolution, sport_type, venue,       │
│ │     source, stream_id, created_at                             │
│ └─ Returns: { id, fileName, publicUrl, mimeType, ... }         │
└─────────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────────┐
│ 3. STREAM ENDS - FETCH RECORDING                                │
├─────────────────────────────────────────────────────────────────┤
│ ViewerPlayer detects status !== 'live':                         │
│ ├─ Queries UnifiedVideoStorage for stream_recording videos      │
│ ├─ Matches recording by:                                        │
│ │  └─ Time proximity (recording starts within 5-10 min of stream start)
│ ├─ Retrieves publicUrl from unified storage                     │
│ └─ Falls back to legacy recording_url if not found             │
└─────────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────────┐
│ 4. PLAYBACK                                                      │
├─────────────────────────────────────────────────────────────────┤
│ VideoPlayer component:                                           │
│ ├─ Detects video format from file extension (mp4, mkv, etc.)   │
│ ├─ For native formats:                                          │
│ │  └─ Direct <video> element with multiple <source> tags      │
│ ├─ For MKV and other unsupported formats:                      │
│ │  └─ Triggers Mux transcoding API → HLS/DASH stream          │
│ ├─ Displays format badge (MP4, MKV, WebM, etc.)               │
│ └─ User can play, pause, seek, change playback rate            │
└─────────────────────────────────────────────────────────────────┘
                            ↓
┌─────────────────────────────────────────────────────────────────┐
│ 5. VIDEO LIBRARY VIEW                                            │
├─────────────────────────────────────────────────────────────────┤
│ ChannelViewer → RecordedVideoLibrary:                            │
│ ├─ Fetches all videos for user from unified storage             │
│ ├─ Displays in grid or list format                              │
│ ├─ Shows:                                                        │
│ │  └─ Thumbnail preview (from <video> element)                 │
│ │  └─ Title, date, file size, duration                         │
│ │  └─ Format badge (MP4, MKV, WebM, MOV, etc.)                │
│ ├─ Actions: Play, Download, Delete                             │
│ └─ Storage usage meter (totalBytes / 5GB quota)                │
└─────────────────────────────────────────────────────────────────┘
```

---

## Implementation Details

### ViewerPlayer Integration

When a stream ends, ViewerPlayer now:

1. **Queries Unified Storage** (NEW)
   ```typescript
   const streamRecordings = await UnifiedVideoStorage.listUserVideos(userId, {
     limit: 5,
     source: 'stream_recording',
   });
   ```

2. **Matches Recording by Time**
   ```typescript
   const matchingRecording = streamRecordings.find(v => {
     const streamStartTime = new Date(streamData.start_time).getTime();
     const recordingTime = new Date(v.createdAt).getTime();
     return recordingTime >= streamStartTime && 
            recordingTime - streamStartTime < 10 * 60 * 1000;
   });
   ```

3. **Uses Public URL**
   ```typescript
   if (matchingRecording?.publicUrl) {
     setReplayUrl(matchingRecording.publicUrl);  // Unified bucket URL
     // Falls back to legacy recording_url if not found
   }
   ```

4. **Passes to VideoPlayer**
   ```tsx
   <VideoPlayer
     src={replayUrl}  // Now from unified bucket
     title={`${title} (Replay)`}
     autoPlay
   />
   ```

### ChannelViewer Integration

ChannelViewer now displays recorded videos in a new section:

```tsx
{/* Recorded Stream Videos (from Unified Storage) */}
{channel && (
  <div className="mt-12 pt-8 border-t border-gray-800/50">
    <h2 className="text-xl font-bold text-white mb-6 flex items-center gap-2">
      <Film className="w-5 h-5 text-cyan-400" />
      Stream Recordings
    </h2>
    <RecordedVideoLibrary
      userId={channel.user_id}
      source="stream_recording"
      compact={false}
      maxItems={12}
    />
  </div>
)}
```

### RecordedVideoLibrary Component

New dedicated component for displaying videos:

```tsx
<RecordedVideoLibrary
  userId={userId}              // Which user's videos to show
  source="stream_recording"    // Filter by source (optional)
  onVideoSelect={(video) => {}} // Callback when video clicked
  compact={false}              // Show search/filter controls
  maxItems={12}                // Max videos to display
/>
```

**Features**:
- ✅ Grid/List view toggle
- ✅ Search by title/description
- ✅ Sort by: Latest, Size, Title
- ✅ Storage usage bar
- ✅ Format badges
- ✅ Play, Download, Delete actions
- ✅ Loading states and error handling

---

## Format Support Matrix

### Supported Video Formats

| Format | Status | Playback Method | Use Case |
|--------|--------|-----------------|----------|
| **MP4** | ✅ Native | Direct HTML5 `<video>` | Most common, browser default |
| **WebM** | ✅ Native | Direct HTML5 `<video>` | Web-optimized, open format |
| **MOV** | ✅ Native | Direct HTML5 `<video>` | QuickTime compatibility |
| **OGV/OGG** | ✅ Native | Direct HTML5 `<video>` | Open format video/audio |
| **M4V/M4A** | ✅ Native | Direct HTML5 `<video>` | iTunes/Apple compatible |
| **AVI** | ⚠️ Partial | Direct HTML5 (codec-dependent) | Legacy format, may not work |
| **WMV** | ⚠️ Partial | Direct HTML5 (codec-dependent) | Windows Media, limited support |
| **FLV** | ⚠️ Partial | Direct HTML5 (codec-dependent) | Flash Video, legacy |
| **MKV** | ⚠️ Mux Transcoding | HLS/DASH stream via Mux API | Advanced codec support |
| **TS/MTS** | ⚠️ Mux Transcoding | HLS/DASH stream via Mux API | MPEG Transport Stream |
| **3GP** | ⚠️ Mux Transcoding | HLS/DASH stream via Mux API | Mobile format |
| **R3D/BRAW** | ⚠️ Mux Transcoding | HLS/DASH stream via Mux API | Professional cinema formats |

### Format Detection

VideoPlayer automatically detects format from:
1. File extension (mp4, mkv, webm, mov, etc.)
2. MIME type from database metadata
3. Content-Type header from server

### Transcoding for Unsupported Formats

For MKV, TS, and other unsupported formats:
1. VideoPlayer detects the format requires transcoding
2. Makes API call to Mux (mux-transcoding service)
3. Creates ephemeral HLS/DASH playback stream
4. Stream available for 24 hours or until browser closes
5. User sees format badge with "TRANSCODING" label during processing

---

## Database Schema

### channel_videos Table

All recorded videos are stored with complete metadata:

```sql
CREATE TABLE channel_videos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  channel_id UUID,
  
  -- File Info
  title TEXT NOT NULL,
  description TEXT,
  storage_path TEXT,  -- videos/{userId}/stream_recording/{date}/{filename}
  public_url TEXT,    -- Signed URL or permanent public URL
  file_name TEXT,
  file_size BIGINT,
  mime_type TEXT,     -- video/mp4, video/x-matroska, etc.
  
  -- Video Metadata
  duration INTEGER,   -- seconds
  resolution TEXT,    -- 1080p, 720p, etc.
  fps INTEGER,
  bitrate INTEGER,
  codec_video TEXT,
  codec_audio TEXT,
  
  -- Content Classification
  sport_type TEXT,    -- football, soccer, church, etc.
  venue TEXT,
  source TEXT,        -- stream_recording, user_upload, rtmp_stream, etc.
  stream_id UUID,     -- Link to original stream (if applicable)
  
  -- Processing
  is_processed BOOLEAN DEFAULT FALSE,
  processing_status TEXT,  -- pending, processing, completed, failed
  
  -- Metadata
  metadata_json JSONB,
  tags TEXT[],
  
  -- Timestamps
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);
```

### Storage Path Structure

```
channel-videos/
├── videos/
│   ├── {user-id}/
│   │   ├── stream_recording/
│   │   │   ├── 2026-05-28/
│   │   │   │   ├── [sanitized-title]_1234567890.mp4
│   │   │   │   ├── [sanitized-title]_1234567891.mkv
│   │   │   │   └── [sanitized-title]_1234567892.webm
│   │   │   └── 2026-05-29/
│   │   │       └── ...
│   │   ├── user_upload/
│   │   │   ├── 2026-05-28/
│   │   │   │   └── uploaded-video.mp4
│   │   │   └── ...
│   │   ├── rtmp_stream/
│   │   │   └── ...
│   │   └── live_broadcast/
│   │       └── ...
│   └── {other-user-id}/
│       └── ...
```

---

## API Integration

### useVideoLibrary Hook

React hook for components to query unified storage:

```typescript
const { videos, isLoading, error } = useVideoLibrary(userId);

// Load videos with options
await useVideoLibrary.loadVideos({
  limit: 20,
  offset: 0,
  source: 'stream_recording'
});

// Delete video
await useVideoLibrary.deleteVideo(videoId);

// Update metadata
await useVideoLibrary.updateVideoMetadata(videoId, {
  title: 'New Title',
  description: 'New Description'
});

// Get storage stats
const stats = await useVideoLibrary.getStorageUsage();
// Returns: { totalVideos, totalBytes, totalGB, breakdown }
```

### UnifiedVideoStorage Service

Direct service for upload/download/management:

```typescript
// Upload video
const record = await UnifiedVideoStorage.uploadVideo(blob, {
  title: 'Stream Recording',
  source: 'stream_recording',
  streamId: activeStreamId,
  duration: 3600,
  resolution: '1080p',
  mimeType: 'video/mp4'
});

// List user videos
const videos = await UnifiedVideoStorage.listUserVideos(userId, {
  limit: 50,
  source: 'stream_recording'
});

// Delete video
await UnifiedVideoStorage.deleteVideo(videoId, userId);

// Get storage usage
const usage = await UnifiedVideoStorage.getUserStorageUsage(userId);
```

---

## Features Implemented

### ✅ Viewer Integration
- [x] ViewerPlayer fetches recorded videos from unified storage
- [x] Automatic fallback to legacy recording_url
- [x] Time-based matching of recordings to streams
- [x] ChannelViewer displays unified storage videos
- [x] RecordedVideoLibrary component for video browsing

### ✅ Multi-Format Support
- [x] Native formats: MP4, WebM, MOV, OGV, M4V, MP3, WAV, AAC
- [x] Partial formats: AVI, WMV, FLV (codec-dependent)
- [x] Mux transcoding: MKV, TS, 3GP, BRAW, R3D, and 20+ others
- [x] Format detection from file extension
- [x] Format badge display
- [x] Format color coding (green=native, amber=partial, purple=mux)

### ✅ Video Management
- [x] Grid and list view modes
- [x] Search by title/description
- [x] Sort by: Latest, File Size, Title
- [x] Storage usage meter with quota display
- [x] Play, Download, Delete actions
- [x] Video thumbnail preview
- [x] Duration display

### ✅ Data Integrity
- [x] All videos in single bucket (no fragmentation)
- [x] Organized by: user → source → date → filename
- [x] Complete metadata tracking in database
- [x] MIME type stored for format detection
- [x] Stream ID linkage for replay matching

---

## Migration Path

### Existing Recordings

If you have existing recordings in the legacy buckets (stream-recordings, etc.):

1. **Migration Script** (from UNIFIED_VIDEO_STORAGE.md):
   ```typescript
   // Run once to migrate all existing recordings
   async function migrateExistingRecordings() {
     const { data: recordings } = await supabase
       .from('streams')
       .select('id, recording_url, user_id, start_time, title')
       .not('recording_url', 'is', null);

     for (const recording of recordings) {
       try {
         const response = await fetch(recording.recording_url);
         const blob = await response.blob();
         
         await UnifiedVideoStorage.uploadVideoFromUrl(
           recording.recording_url,
           {
             title: recording.title,
             source: 'stream_recording',
             streamId: recording.id
           }
         );
       } catch (err) {
         console.error(`Migration failed for ${recording.id}:`, err);
       }
     }
   }
   ```

2. **Run Migration**: Execute after deploying unified storage system
3. **Verify**: Check that all videos appear in unified bucket
4. **Cleanup**: Remove legacy buckets after verification

---

## Testing Checklist

### End-to-End Playback
- [ ] Record a stream with MP4 codec
- [ ] Stream ends, switch to replay mode
- [ ] Replay appears with video from unified bucket
- [ ] Playback works without errors
- [ ] Seek/pause/volume work correctly

### Multi-Format Support
- [ ] Upload/create video in MKV format
- [ ] VideoPlayer detects format as "MKV"
- [ ] Format badge displays with correct color
- [ ] Mux transcoding initiates if unsupported
- [ ] Playback starts after transcoding completes

### Video Library
- [ ] View ChannelViewer → Stream Recordings section
- [ ] All recorded videos appear in grid
- [ ] Search filter works
- [ ] Sort by Latest/Size/Title works
- [ ] Storage meter updates correctly
- [ ] Download works
- [ ] Delete removes from storage and database

### Format Badge Accuracy
- [ ] MP4 → Green badge "MP4"
- [ ] MKV → Purple badge "MKV" (triggers Mux)
- [ ] WebM → Green badge "WEBM"
- [ ] AVI → Amber badge "AVI"
- [ ] Unknown extension → Gray badge with uppercase extension

---

## Performance Optimization

### Query Optimization
- VideoLibrary uses pagination (limit/offset)
- Queries include only essential fields
- Storage stats cached client-side

### Video Delivery
- Signed URLs with expiration (24 hours default)
- Public URLs for published videos
- CDN delivery via Supabase S3

### Transcoding (MKV & Others)
- Mux API handles heavy lifting
- HLS/DASH adaptive bitrate
- Client-side playback via HLS.js
- 24-hour stream retention

---

## Troubleshooting

### Replay Not Appearing After Stream Ends
1. Check that recorder uploaded to unified storage (logs in console)
2. Verify stream_recording source has recordings (check database)
3. Ensure time proximity match (within 10 minutes)
4. Check Supabase storage bucket permissions

### Video Not Playing
1. Open browser DevTools → Network tab
2. Check if video URL returns 200 OK (not 403 Forbidden)
3. Verify MIME type matches file format
4. For MKV: Check if Mux transcoding succeeded
5. Try different browser (Safari, Chrome, Firefox)

### Video Format Badge Not Showing
1. Ensure mime_type set in database metadata
2. VideoPlayer detects from file extension if mime_type missing
3. Check browser console for format detection logs

### Storage Usage Not Updating
1. Verify video upload completed (check Supabase Storage)
2. Confirm metadata record created in channel_videos table
3. Check user_id matches authenticated user
4. Requery to refresh storage stats

---

## Future Enhancements

1. **Video Transcoding Pipeline**
   - Automatic background transcoding to MP4 standard format
   - Quality selection UI (original, 720p, 480p)
   - Bitrate adaptation

2. **Advanced Search**
   - Full-text search on titles/descriptions
   - Filter by date range, duration, sport type
   - Saved search filters

3. **Playlist Management**
   - Create playlists from recorded videos
   - Reorder videos
   - Share playlists

4. **Viewer Analytics**
   - Track which videos are watched
   - Watch time and completion rate
   - Audience retention graphs

5. **Video Editing**
   - Trim/cut videos
   - Add watermarks
   - Merge multiple recordings

---

## References

- **UnifiedVideoStorage Service**: [src/lib/unified-video-storage.ts](src/lib/unified-video-storage.ts)
- **useVideoUpload Hook**: [src/hooks/useVideoUpload.ts](src/hooks/useVideoUpload.ts)
- **useVideoLibrary Hook**: (created alongside useVideoUpload)
- **VideoPlayer Component**: [src/components/mas/VideoPlayer.tsx](src/components/mas/VideoPlayer.tsx)
- **ViewerPlayer Integration**: [src/components/mas/ViewerPlayer.tsx](src/components/mas/ViewerPlayer.tsx#L290)
- **ChannelViewer Integration**: [src/components/mas/ChannelViewer.tsx](src/components/mas/ChannelViewer.tsx#L800)
- **RecordedVideoLibrary**: [src/components/RecordedVideoLibrary.tsx](src/components/RecordedVideoLibrary.tsx)
- **API Endpoints**: [src/pages/api/videos/](src/pages/api/videos/)

---

## Status Summary

| Component | Status | Format Support | Notes |
|-----------|--------|-----------------|-------|
| ViewerPlayer | ✅ Complete | All (unified bucket) | Integrated with fallback |
| ChannelViewer | ✅ Complete | Stream recordings section | Displays from unified storage |
| RecordedVideoLibrary | ✅ Complete | All | New dedicated component |
| VideoPlayer | ✅ Complete | MP4, MKV, WebM, MOV, etc. | Native + Mux transcoding |
| Recorder | ✅ Complete | MP4, WebM | Records and uploads to unified bucket |
| UnifiedVideoStorage | ✅ Complete | All formats | Central service |
| useVideoLibrary | ✅ Complete | All | React hook for querying |
| API Endpoints | ✅ Complete | All | CRUD operations |

---

**Version**: 1.0 (May 28, 2026)  
**Last Updated**: Unified viewer integration and multi-format support implementation

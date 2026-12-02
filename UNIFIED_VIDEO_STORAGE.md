# Unified Video Storage System

## Overview

All videos (uploaded, streamed, recorded, and RTMP) are now consolidated to a single Supabase Storage bucket: **`channel-videos`**

This provides:
- ✅ **Centralized management** - All videos in one place
- ✅ **Organized structure** - Videos organized by user and source
- ✅ **Unified metadata** - Consistent metadata tracking
- ✅ **Better cost control** - Single bucket for easier quota management
- ✅ **Easier backup/migration** - All data in one location

---

## Architecture

### Storage Bucket Structure
```
channel-videos/
├── videos/
│   └── {userId}/
│       ├── stream_recording/     (Videos recorded from live streams)
│       │   └── {YYYY-MM-DD}/
│       │       └── title_timestamp.mp4
│       ├── rtmp_stream/          (RTMP ingest recordings)
│       │   └── {YYYY-MM-DD}/
│       │       └── title_timestamp.webm
│       ├── user_upload/          (User-uploaded videos)
│       │   └── {YYYY-MM-DD}/
│       │       └── title_timestamp.mp4
│       └── live_broadcast/       (Live broadcast recordings)
│           └── {YYYY-MM-DD}/
│               └── title_timestamp.webm
├── avatars/                       (User avatars - existing)
└── ...other content
```

### Database Metadata Table

All video files have corresponding metadata in `channel_videos` table:

```sql
CREATE TABLE channel_videos (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES users(id),
  title TEXT,
  description TEXT,
  storage_path TEXT,        -- Path in channel-videos bucket
  public_url TEXT,          -- Public accessible URL
  file_size BIGINT,
  mime_type TEXT,
  duration INTEGER,         -- seconds
  resolution TEXT,          -- '1080p', '720p', etc.
  sport_type TEXT,          -- optional
  venue TEXT,               -- optional
  source TEXT,              -- user_upload, stream_recording, rtmp_stream, live_broadcast
  stream_id TEXT,           -- if from a stream
  metadata_json JSONB,      -- Full metadata object
  is_processed BOOLEAN,     -- True if analyzed/transcoded
  created_at TIMESTAMP,
  updated_at TIMESTAMP
);
```

---

## Usage

### 1. Upload from a File (React Component)

```typescript
import { useVideoUpload } from '@/hooks/useVideoUpload';

function MyVideoUploadComponent() {
  const { uploadVideoFile, isUploading, progress, error } = useVideoUpload({
    onSuccess: (record) => console.log('Uploaded:', record),
    onError: (err) => console.error('Upload failed:', err),
  });

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const result = await uploadVideoFile(
      file,
      {
        title: file.name,
        description: 'My video',
        resolution: '1080p',
        source: 'user_upload',
      }
    );

    if (result) {
      console.log('Video URL:', result.publicUrl);
    }
  };

  return (
    <div>
      <input type="file" onChange={handleFileChange} accept="video/*" />
      {isUploading && <p>Uploading... {progress}%</p>}
      {error && <p>Error: {error.message}</p>}
    </div>
  );
}
```

### 2. Stream Recording (Automatic)

When a user records a stream, the system automatically:
1. Records video with `MediaRecorder`
2. Saves locally to `IndexedDB`
3. **Uploads to `channel-videos` bucket** (unified)
4. Creates metadata record in database

No changes needed - the recorder automatically uses `UnifiedVideoStorage`.

### 3. Upload from URL

```typescript
const { uploadVideoUrl } = useVideoUpload();

const result = await uploadVideoUrl(
  'https://example.com/video.mp4',
  {
    title: 'External Video',
    description: 'From another source',
    source: 'user_upload',
  }
);
```

### 4. Upload from Blob

```typescript
const { uploadVideoBlob } = useVideoUpload();

const blob = new Blob([data], { type: 'video/mp4' });
const result = await uploadVideoBlob(
  blob,
  {
    title: 'Video from blob',
    source: 'stream_recording',
  }
);
```

### 5. List User Videos

```typescript
import { useVideoLibrary } from '@/hooks/useVideoUpload';

function MyVideoLibrary() {
  const { user } = useAuth();
  const { videos, isLoading, loadVideos } = useVideoLibrary(user?.id);

  useEffect(() => {
    loadVideos({ limit: 20, source: 'stream_recording' });
  }, []);

  return (
    <div>
      {videos.map(video => (
        <div key={video.id}>
          <h3>{video.metadata.title}</h3>
          <video src={video.publicUrl} />
          <p>{(video.metadata.fileSize / 1024 / 1024).toFixed(2)} MB</p>
        </div>
      ))}
    </div>
  );
}
```

### 6. Server-Side Usage

```typescript
import { UnifiedVideoStorage, type VideoMetadata } from '@/lib/unified-video-storage';

// Upload video from backend
const metadata: VideoMetadata = {
  title: 'Backend upload',
  fileSize: blob.size,
  mimeType: 'video/mp4',
  uploadedBy: userId,
  uploadedAt: new Date(),
  source: 'user_upload',
  description: 'Uploaded from server',
  resolution: '1080p',
};

const record = await UnifiedVideoStorage.uploadVideo(blob, metadata);
console.log('Uploaded to:', record.publicUrl);
```

---

## API Endpoints

### GET /api/videos
List user's videos

```bash
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3000/api/videos?limit=10&offset=0&source=stream_recording"
```

**Response:**
```json
{
  "success": true,
  "data": {
    "videos": [...],
    "total": 45,
    "limit": 10,
    "offset": 0
  }
}
```

### GET /api/videos/[id]
Get video details

```bash
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3000/api/videos/video-uuid"
```

### PATCH /api/videos/[id]
Update video metadata

```bash
curl -X PATCH -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"title": "New title", "description": "New desc"}' \
  "http://localhost:3000/api/videos/video-uuid"
```

### DELETE /api/videos/[id]
Delete video

```bash
curl -X DELETE -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3000/api/videos/video-uuid"
```

### POST /api/videos
Create video metadata for external URLs

```bash
curl -X POST -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "YouTube Video",
    "public_url": "https://youtube.com/...",
    "source": "external"
  }' \
  "http://localhost:3000/api/videos"
```

### GET /api/videos/storage/stats
Get user's storage statistics

```bash
curl -H "Authorization: Bearer $TOKEN" \
  "http://localhost:3000/api/videos/storage/stats"
```

**Response:**
```json
{
  "success": true,
  "data": {
    "userId": "...",
    "totalVideos": 45,
    "totalBytes": 5368709120,
    "totalGB": 5.0,
    "averageSize": 119305537.77,
    "breakdown": {
      "stream_recording": {
        "count": 30,
        "bytes": 3221225472,
        "gb": 3.0,
        "percentage": 60
      },
      "user_upload": {
        "count": 15,
        "bytes": 2147483648,
        "gb": 2.0,
        "percentage": 40
      }
    },
    "oldestVideo": "2024-01-15T10:30:00Z",
    "newestVideo": "2024-05-28T14:45:00Z"
  }
}
```

---

## File Organization

Videos are organized as:
- **By User**: `videos/{userId}/` - Isolates user content
- **By Source**: `stream_recording/`, `user_upload/`, etc. - Categorizes video type
- **By Date**: `{YYYY-MM-DD}/` - Date-based folders for easy archival
- **By Filename**: `title_timestamp.ext` - Unique naming with timestamp

Example path:
```
videos/550e8400-e29b-41d4-a716-446655440000/stream_recording/2024-05-28/my-soccer-match_1716904800000.mp4
```

---

## Key Changes from Previous System

### Before (Fragmented)
- Stream recordings → `stream-recordings` bucket
- User uploads → `channel-videos` bucket
- Video frames → `video-frames` bucket
- No unified metadata tracking
- Multiple buckets to manage

### After (Unified) ✅
- **All videos** → `channel-videos` bucket
- **Unified metadata** → `channel_videos` table
- **Organized structure** → `{userId}/{source}/{date}/{filename}`
- **Single management point** → Easier backup, migration, quota tracking

---

## Migration (If Existing Videos)

If you have existing videos in other buckets, run migration:

```typescript
// Script to migrate existing videos
async function migrateExistingVideos() {
  // Get all recordings from stream-recordings bucket
  const { data: files, error } = await supabase.storage
    .from('stream-recordings')
    .list('', { recursive: true });

  for (const file of files || []) {
    // Download file
    const { data: blob } = await supabase.storage
      .from('stream-recordings')
      .download(file.name);

    if (blob) {
      // Upload to unified bucket
      const metadata: VideoMetadata = {
        title: file.name,
        fileSize: blob.size,
        mimeType: 'video/mp4',
        uploadedBy: 'system-migration',
        uploadedAt: new Date(),
        source: 'stream_recording',
      };

      await UnifiedVideoStorage.uploadVideo(blob, metadata);
    }
  }
}
```

---

## Best Practices

1. **Always provide metadata** when uploading:
   ```typescript
   {
     title: "Descriptive title",
     description: "What the video is about",
     source: "stream_recording", // or user_upload, rtmp_stream, etc.
     resolution: "1080p",
     duration: 3600, // seconds
   }
   ```

2. **Use appropriate source type**:
   - `user_upload` - User selected file
   - `stream_recording` - Recorded from live stream
   - `rtmp_stream` - RTMP ingest
   - `live_broadcast` - Live broadcast recording

3. **Check upload progress** for UX feedback:
   ```typescript
   onProgress: (progress) => {
     console.log(`${progress.percentage}% uploaded`);
   }
   ```

4. **Handle errors gracefully**:
   ```typescript
   onError: (error) => {
     if (error.message.includes('size')) {
       // File too large
     } else if (error.message.includes('format')) {
       // Invalid format
     }
   }
   ```

5. **Cache public URLs** to reduce lookups:
   ```typescript
   localStorage.setItem(`video-${videoId}`, publicUrl);
   ```

---

## Performance Considerations

- Video uploads up to 2 GiB use resumable, retryable 6 MiB chunks
- Hosted uploads use the project's direct `*.storage.supabase.co` endpoint
- TUS requests authenticate with the current user's bearer token, without an `apikey` header
- Progress updates use polling (not real-time) - good for 90%+ accuracy
- Database queries are indexed on `user_id` and `created_at` for fast lookups
- Public URLs are cached indefinitely (use `?t=timestamp` to bust cache if needed)

---

## Future Enhancements

- [x] **Chunked and resumable uploads** for videos up to 2 GiB
- [ ] **Transcoding pipeline** (set `is_processed: true` after encoding)
- [ ] **Adaptive streaming** (HLS/DASH with quality variants)
- [ ] **Encryption** for sensitive videos
- [ ] **Access control** (public/private/shared)
- [ ] **Bandwidth optimization** via CDN
- [ ] **Video analytics** (views, duration watched, etc.)

---

## Troubleshooting

### Upload fails
- Check browser console for errors
- Set the Supabase project's global file size limit to 2 GiB in Storage settings
- Apply the latest Supabase migration to set both video bucket limits to 2 GiB
- Apply the latest video upload policy migration so authenticated TUS requests can insert objects
- Verify file size is 2 GiB or smaller
- Verify user is authenticated

### Video not appearing in list
- Check `source` filter matches upload source
- Verify user owns the video
- Wait 5 seconds for metadata sync

### Public URL returns 403
- Video may be in private bucket (check bucket policy)
- Storage path may be incorrect
- Wait 30 seconds for URL propagation

### Storage quota exceeded
- Use `GET /api/videos/storage/stats` to check usage
- Delete old videos with `DELETE /api/videos/[id]`
- Request Supabase quota increase

---

## Support

For issues or questions:
1. Check browser Network tab for API errors
2. Check Supabase dashboard for bucket permissions
3. Check database table `channel_videos` for metadata records
4. Review server logs for backend errors

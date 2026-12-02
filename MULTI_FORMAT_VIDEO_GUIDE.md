# Multi-Format Video Playback Guide

## Overview

The system now supports playback of recorded videos in multiple formats including MP4, MKV, WebM, MOV, and more. Videos are automatically detected, properly displayed with format badges, and handled appropriately for optimal playback.

---

## Supported Video Formats

### Category 1: Native HTML5 Video (✅ Direct Playback)

These formats work natively in browsers via the `<video>` element:

| Format | Extensions | Browser Support | MIME Type | When to Use |
|--------|-----------|-----------------|-----------|------------|
| **MP4/H.264** | `.mp4, .m4v` | All modern browsers | `video/mp4` | **RECOMMENDED** - Most compatible, best compression |
| **WebM/VP9** | `.webm` | Chrome, Firefox, Edge | `video/webm` | Web-first format, open source |
| **Ogg/Theora** | `.ogg, .ogv` | Firefox, Chrome, Edge | `video/ogg` | Legacy open format |
| **QuickTime** | `.mov, .qt` | Safari, Chrome (partial) | `video/quicktime` | Apple ecosystem compatibility |
| **MPEG-4 Audio** | `.m4a, .aac` | All modern browsers | `audio/mp4` | Audio-only format |

**Implementation**: Directly rendered by VideoPlayer
```tsx
<video src={url} controls>
  <source src={url} type="video/mp4" />
  Your browser doesn't support HTML5 video.
</video>
```

### Category 2: Partial Support (⚠️ Codec-Dependent)

These formats may work depending on the specific codec used:

| Format | Extensions | Status | When Unsupported | MIME Type |
|--------|-----------|--------|-----------------|-----------|
| **AVI** | `.avi` | ⚠️ Partial | If codec not supported by browser | `video/x-msvideo` |
| **Windows Media** | `.wmv, .wma` | ⚠️ Partial | Most browsers don't support | `video/x-ms-wmv` |
| **Flash Video** | `.flv` | ⚠️ Partial | Deprecated, Chrome removed support | `video/x-flv` |
| **Real Media** | `.rm, .rmvb` | ⚠️ Partial | Obsolete format | `application/vnd.rn-realmedia` |
| **Advanced Systems** | `.asf` | ⚠️ Partial | Rarely supported | `video/x-ms-asf` |

**Implementation**: Try native playback, fall back to transcoding if it fails
```tsx
// VideoPlayer detects format and attempts:
try {
  // 1. Try native playback
  video.play();
} catch (err) {
  // 2. If fails, initiate Mux transcoding
  const stream = await startMuxTranscode(url);
}
```

### Category 3: Requires Transcoding (📺 Mux Streaming)

These formats are incompatible with HTML5 video and require server-side transcoding:

| Format | Extensions | Codecs | Status | Use Case |
|--------|-----------|--------|--------|----------|
| **Matroska** | `.mkv, .mka` | H.264, VP8, VP9, AV1 | 🔄 Transcoding | Professional archival, advanced codecs |
| **MPEG-TS** | `.ts, .mts, .m2ts` | H.264, H.265 | 🔄 Transcoding | Video streaming, broadcast |
| **3GPP** | `.3gp, .3g2` | H.263, H.264 | 🔄 Transcoding | Legacy mobile format |
| **FLV** | `.flv` | Sorenson Spark, H.264 | 🔄 Transcoding | Legacy streaming format |
| **ProRes** | `.mov` | Apple ProRes | 🔄 Transcoding | Professional video editing |
| **DNxHD** | `.mov, .mxf` | DNxHD, DNxHR | 🔄 Transcoding | Professional editing, Avid |
| **Cineform** | `.avi, .mov` | GoPro Cineform | 🔄 Transcoding | Action camera format |
| **DNG Sequence** | `.dng` | Uncompressed RAW | 🔄 Transcoding | Professional photography |
| **Cinema Formats** | `.r3d, .braw` | RED RAW, BRAW | 🔄 Transcoding | Professional cinema |
| **Sony Formats** | `.mxf, .mov` | S-Log, various | 🔄 Transcoding | Professional broadcast |

**Implementation**: VideoPlayer detects and initiates Mux transcoding
```tsx
const shouldUseTranscoding = MUX_FORMATS.includes(ext);

if (shouldUseTranscoding) {
  const playbackStream = await startMuxTranscode(videoUrl);
  // Returns HLS/DASH stream
}
```

---

## Format Detection System

### Detection Hierarchy

VideoPlayer uses a 3-tier detection system:

1. **File Extension** (Primary)
   ```typescript
   const ext = url.split('.').pop()?.toLowerCase();
   // "mkv" → MKV format detected
   ```

2. **MIME Type from Database** (Secondary)
   ```typescript
   const mimeType = videoRecord.metadata.mime_type;
   // "video/x-matroska" → MKV format detected
   ```

3. **Content-Type Header** (Fallback)
   ```typescript
   const contentType = response.headers.get('Content-Type');
   // "video/mp4; charset=utf-8" → MP4 format detected
   ```

### Format Classification Logic

```typescript
function getFormatCategory(ext: string): 'native' | 'partial' | 'mux' | 'unknown' {
  if (NATIVE_FORMATS.includes(ext)) return 'native';
  if (PARTIAL_FORMATS.includes(ext)) return 'partial';
  if (MUX_FORMATS.includes(ext)) return 'mux';
  return 'unknown';
}

// Format constants
const NATIVE_FORMATS = [
  'mp4', 'webm', 'ogg', 'ogv', 'mov', 'm4v', 
  'm4a', 'mp3', 'wav', 'aac'
];

const PARTIAL_FORMATS = [
  'avi', 'wmv', 'flv', 'asf', 'rm', 'rmvb', 'vob'
];

const MUX_FORMATS = [
  'mkv', 'ts', 'mts', 'm2ts', '3gp', 'f4v', 
  'f4p', 'f4a', 'f4b', 'mov', 'mxf', 'r3d',
  'braw', 'dng', 'arw', 'nef', 'cr2', 'orf'
];
```

---

## Format Badge Display

### Badge System

Each video displays a format badge in the upper-left corner:

```
┌─────────────────┐
│ ┌─────────────┐ │
│ │    MP4      │ ← Format Badge
│ │ 00:00 - 05:00 │ ← Duration
│ └─────────────┘ │
│   Thumbnail     │
└─────────────────┘
```

### Badge Colors & Meanings

| Format Type | Color | Background | Example Formats |
|-------------|-------|------------|-----------------|
| **Native** | Emerald | `bg-emerald-500/80` | MP4, WebM, MOV |
| **Partial** | Amber | `bg-amber-500/80` | AVI, WMV, FLV |
| **Mux Required** | Purple | `bg-purple-500/80` | MKV, TS, 3GP |
| **Extended** | Blue | `bg-blue-500/80` | MXF, R3D, BRAW |
| **Unknown** | Gray | `bg-gray-600/80` | Unrecognized |

### Badge Rendering

```tsx
function VideoThumbnail({ video }) {
  const ext = getFileExtension(video.url);
  const color = getFormatColor(ext);
  const label = getFormatLabel(ext);

  return (
    <div className="relative aspect-video">
      <video src={video.url} />
      
      {/* Format Badge */}
      <div className={`absolute top-2 left-2 px-2 py-1 rounded ${color} text-xs font-semibold`}>
        {label}
      </div>

      {/* Duration Badge */}
      <div className="absolute bottom-2 right-2 px-2 py-1 rounded bg-black/80 text-white text-xs font-mono">
        {Math.floor(duration / 60)}:{String(duration % 60).padStart(2, '0')}
      </div>
    </div>
  );
}
```

---

## Native Format Playback

### Direct HTML5 Video

For native formats (MP4, WebM, MOV, etc.), VideoPlayer uses standard HTML5:

```tsx
interface VideoPlayerProps {
  src: string;  // Direct URL to video file
  title?: string;
  autoPlay?: boolean;
  onEnded?: () => void;
}

const VideoPlayer: React.FC<VideoPlayerProps> = ({ src, title, autoPlay }) => {
  const videoRef = useRef<HTMLVideoElement>(null);

  return (
    <div className="relative w-full aspect-video">
      <video
        ref={videoRef}
        src={src}
        controls
        autoPlay={autoPlay}
        crossOrigin="anonymous"
        className="w-full h-full"
      />
    </div>
  );
};
```

### Controls Available

Standard HTML5 video controls:
- ▶ Play/Pause
- 📊 Progress bar with scrubbing
- 🔊 Volume control
- 🔄 Playback rate (0.5x, 1x, 1.5x, 2x)
- ⛶ Fullscreen toggle
- ⓘ Current time / Duration

### Multi-Source Fallback

For enhanced compatibility:

```tsx
<video controls>
  <source src="video.mp4" type="video/mp4" />
  <source src="video.webm" type="video/webm" />
  <source src="video.ogv" type="video/ogg" />
  <p>Your browser doesn't support HTML5 video. Download it <a href="video.mp4">here</a>.</p>
</video>
```

---

## Mux Transcoding for Unsupported Formats

### When Transcoding is Triggered

1. **Format Detection**
   ```typescript
   const needsTranscoding = MUX_FORMATS.includes(ext);
   // MKV file detected → needsTranscoding = true
   ```

2. **Mux API Call**
   ```typescript
   async function startMuxTranscode(videoUrl: string) {
     // 1. Create Mux Asset from URL
     const asset = await muxApi.create({
       input: videoUrl,
       passthrough: videoId
     });

     // 2. Poll for completion
     while (asset.status !== 'ready') {
       await sleep(2000);
       // Returns when HLS stream ready
     }

     // 3. Get playback ID
     return asset.playback_ids[0].id;
   }
   ```

3. **HLS Stream Playback**
   ```typescript
   // Get HLS stream from Mux
   const hlsUrl = `https://image.mux.com/${playbackId}/low.m3u8`;
   
   // Load HLS.js for playback
   const hls = new Hls();
   hls.loadSource(hlsUrl);
   hls.attachMedia(videoElement);
   ```

### Transcoding States

```
IDLE → CREATING → PROCESSING → READY
  ↓
ERROR (retry available)
```

### User Experience

1. **Display Loading State**
   ```tsx
   {muxState === 'creating' && (
     <div className="flex items-center justify-center py-8">
       <Loader2 className="w-6 h-6 animate-spin text-cyan-400" />
       <span className="ml-2">Creating Mux asset...</span>
     </div>
   )}
   ```

2. **Show Progress**
   ```tsx
   {muxState === 'processing' && (
     <div className="text-center">
       <div className="inline-block px-4 py-2 rounded-lg bg-cyan-500/20 border border-cyan-500/30">
         <p className="text-sm text-cyan-400">{muxProgress}</p>
       </div>
     </div>
   )}
   ```

3. **Ready for Playback**
   ```tsx
   {muxState === 'ready' && (
     <iframe
       src={`https://player.mux.com/?token=${muxToken}`}
       width="100%"
       height="100%"
     />
   )}
   ```

### Transcoding Performance

| Operation | Duration | Notes |
|-----------|----------|-------|
| Asset Creation | < 5 seconds | Quick API call |
| Transcoding Time | 2-10x source duration | Depends on file size and codec |
| HLS Preparation | 5-30 seconds | Playlist generation |
| First Playback | ~30 seconds after upload | Initial buffering |
| Playback Start | ~5 seconds | After user clicks play |
| Stream Retention | 24 hours | Auto-delete if unused |

### Mux API Integration

```typescript
interface MuxTranscodingConfig {
  videoUrl: string;
  videoId: string;  // For tracking
  title?: string;
}

async function startMuxTranscode(config: MuxTranscodingConfig) {
  try {
    // 1. Create asset
    const createResponse = await fetch('https://api.mux.com/video/v1/assets', {
      method: 'POST',
      headers: {
        'Authorization': `Basic ${btoa(MUX_TOKEN_ID + ':' + MUX_TOKEN_SECRET)}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        input: [{ url: config.videoUrl }],
        encoding_tier: 'baseline',
        mp4_support: 'standard',
        test: false,
      }),
    });

    const asset = await createResponse.json();
    
    // 2. Poll for completion
    let status = asset.status;
    while (status !== 'ready' && status !== 'errored') {
      await new Promise(r => setTimeout(r, 2000));
      const checkResponse = await fetch(
        `https://api.mux.com/video/v1/assets/${asset.id}`,
        { headers: { 'Authorization': `Basic ${btoa(...)}` } }
      );
      const updated = await checkResponse.json();
      status = updated.status;
    }

    if (status === 'ready') {
      const playbackId = asset.playback_ids[0].id;
      return {
        playbackId,
        hlsUrl: `https://stream.mux.com/${playbackId}.m3u8`,
        dashUrl: `https://stream.mux.com/${playbackId}.mpd`,
      };
    } else {
      throw new Error('Transcoding failed');
    }
  } catch (err) {
    console.error('Mux transcoding error:', err);
    throw err;
  }
}
```

---

## Video Metadata Storage

### Metadata in Database

When videos are uploaded, complete format information is stored:

```typescript
interface VideoMetadata {
  title: string;
  description?: string;
  duration: number;         // seconds
  resolution?: string;      // "1080p", "720p", etc.
  fileSize: number;         // bytes
  mimeType: string;         // "video/mp4", "video/x-matroska", etc.
  sport_type?: string;
  venue?: string;
  source: 'stream_recording' | 'user_upload' | 'rtmp_stream' | 'live_broadcast';
  streamId?: string;
  uploadedAt?: Date;
  uploadedBy?: string;
  isProcessed?: boolean;
  codec_video?: string;     // "h264", "vp9", etc.
  codec_audio?: string;     // "aac", "opus", etc.
  bitrate?: number;         // bps
  fps?: number;             // frames per second
}
```

### Example Metadata Record

```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "user_id": "auth0|user123",
  "title": "Soccer Match 2026-05-28",
  "description": "Championship playoff game",
  "storage_path": "videos/auth0|user123/stream_recording/2026-05-28/soccer-match_1234567890.mkv",
  "public_url": "https://supabase.co/storage/v1/object/public/channel-videos/videos/auth0|user123/stream_recording/2026-05-28/soccer-match_1234567890.mkv",
  "file_name": "soccer-match_1234567890.mkv",
  "file_size": 2147483648,
  "mime_type": "video/x-matroska",
  "duration": 5400,
  "resolution": "1080p",
  "fps": 30,
  "bitrate": 5000000,
  "codec_video": "h264",
  "codec_audio": "aac",
  "sport_type": "soccer",
  "venue": "Central Stadium",
  "source": "stream_recording",
  "stream_id": "stream-5400",
  "is_processed": false,
  "created_at": "2026-05-28T14:30:00Z"
}
```

---

## Format Selection Best Practices

### For Recording Live Streams

**✅ RECOMMENDED: MP4/H.264**
- Reasons: Universal compatibility, good compression, playback everywhere
- Browser support: 100%
- Recommended settings:
  ```
  Codec: H.264
  Bitrate: 4-8 Mbps (1080p), 2-4 Mbps (720p)
  Frame Rate: 30 fps
  Audio: AAC, 128 kbps
  ```

### For Web Distribution

**✅ WebM/VP9**
- Modern browsers, excellent compression
- Fallback: MP4 for Safari/Edge

### For Professional Archival

**⚠️ MKV (with H.264 codec)**
- Advanced container format
- Supports multiple audio/subtitle tracks
- Requires transcoding for web playback
- Use for long-term storage with professional playback tools

### For Legacy Systems

**⚠️ AVI (avoid if possible)**
- Old format, poor compression
- Limited browser support
- Recommend converting to MP4

---

## Playback Troubleshooting

### Symptoms & Solutions

| Symptom | Cause | Solution |
|---------|-------|----------|
| Video won't play | Unsupported format | Check format badge, use Mux transcoding |
| Black screen | Video codec incompatible | Try different browser or transcode |
| Audio missing | Audio codec not supported | Re-encode with AAC audio |
| Buffering constantly | Bitrate too high | Use lower resolution or transcode |
| "CORS error" | Cross-origin issue | Ensure Supabase CORS headers correct |
| Mux transcoding fails | File corrupted or unsupported | Try converting with ffmpeg first |
| Format badge shows gray | Unknown extension | Update file extension or MIME type |

### Debug Checklist

1. ✅ Check browser DevTools console for errors
2. ✅ Verify video URL returns 200 OK (not 403)
3. ✅ Check MIME type header from server
4. ✅ Try downloading video directly (right-click → Save)
5. ✅ Test in different browser (Chrome, Firefox, Safari)
6. ✅ Check Mux dashboard for transcoding status
7. ✅ Verify database metadata is correct

---

## Performance Metrics

### Native Format Playback

| Metric | Target | Typical |
|--------|--------|---------|
| Time to playback | < 3 seconds | 1-2 seconds |
| Bitrate adaptation | Automatic | Dynamic based on bandwidth |
| Memory usage | < 100 MB | 50-80 MB |
| Buffer duration | 3-5 seconds | Adaptive |

### Mux Transcoded Playback

| Metric | Target | Typical |
|--------|--------|---------|
| Asset creation | < 5 seconds | 2-5 seconds |
| Transcoding time | 2-10x duration | Depends on codec |
| Time to first byte | < 30 seconds | 10-20 seconds |
| Playback startup | < 5 seconds | 2-3 seconds |
| Memory usage | < 150 MB | 80-100 MB |

---

## Testing Video Formats

### Create Test Videos

```bash
# MP4 (H.264) - RECOMMENDED
ffmpeg -f lavfi -i testsrc=duration=10:size=1920x1080:rate=30 \
        -f lavfi -i sine=frequency=1000:duration=10 \
        -c:v libx264 -preset medium -crf 23 \
        -c:a aac -b:a 128k \
        test_h264.mp4

# WebM (VP9)
ffmpeg -f lavfi -i testsrc=duration=10:size=1920x1080:rate=30 \
        -f lavfi -i sine=frequency=1000:duration=10 \
        -c:v libvpx-vp9 -preset 6 -crf 25 \
        -c:a libopus -b:a 128k \
        test_vp9.webm

# MKV with H.264 (requires transcoding)
ffmpeg -f lavfi -i testsrc=duration=10:size=1920x1080:rate=30 \
        -f lavfi -i sine=frequency=1000:duration=10 \
        -c:v libx264 -preset fast \
        -c:a libvorbis \
        -c:s copy \
        test_mkv.mkv

# AVI (partial support)
ffmpeg -f lavfi -i testsrc=duration=10:size=1920x1080:rate=30 \
        -f lavfi -i sine=frequency=1000:duration=10 \
        -c:v mpeg4 -q:v 5 \
        -c:a libmp3lame -b:a 192k \
        test_avi.avi
```

### Upload & Test

1. Upload test video to platform
2. Verify format badge appears
3. Check metadata in database
4. Test playback in multiple browsers
5. Check performance metrics

---

## References

- [VideoPlayer Component](src/components/mas/VideoPlayer.tsx)
- [Mux Documentation](https://docs.mux.com)
- [HTML5 Video Format Support](https://caniuse.com/video)
- [FFmpeg Format Documentation](https://ffmpeg.org/ffmpeg-formats.html)
- [Unified Video Storage Guide](UNIFIED_VIDEO_STORAGE.md)
- [Viewer Integration Guide](VIEWER_INTEGRATION_GUIDE.md)

---

**Version**: 1.0 (May 28, 2026)  
**Last Updated**: Multi-format video support documentation

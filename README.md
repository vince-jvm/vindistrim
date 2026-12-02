# Streaming Sports AI Platform

A comprehensive live streaming platform built with React, TypeScript, and Vite, featuring ad insertion, deep link sharing, light page embedding, and local video storage.

## Features

- **Live Streaming**: Real-time video streaming with LiveKit SFU
- **Ad Management**: Dynamic ad insertion and analytics
- **Deep Link Sharing**: Shareable links for streams and chat rooms
- **Light Page Embedding**: Embed channels on external websites
- **Local Video Storage**: Store recordings locally on device
- **Channel Management**: Create and manage streaming channels
- **Event Posters**: Upload images for advertising upcoming events
- **Multi-Format Video Support**: Play various video formats (MP4, WebM, MOV, MKV, AVI, etc.)

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite
- **UI**: Tailwind CSS, Radix UI, Lucide Icons
- **Streaming**: LiveKit SFU, WebRTC
- **Backend**: Supabase (database, auth, storage)
- **Storage**: Local device storage (IndexedDB, File System API)
- **Video Processing**: MediaRecorder API, HTML5 Video

## Building the Project

### Option 1: Using npm (Recommended)
```bash
npm install
npm run build
```

### Option 2: Using yarn
```bash
yarn install
yarn build
```

### Option 3: Using pnpm
```bash
pnpm install
pnpm build
```

### Option 4: Alternative Build Scripts (if package managers fail)

If `npm install` is not working, try these alternatives:

#### Windows Batch Script
```cmd
build.bat
```

#### Windows PowerShell Script
```powershell
.\build.ps1
# For development build:
.\build.ps1 -Dev
# For preview after build:
.\build.ps1 -Preview
```

#### Manual Build Commands
If you have Node.js installed but npm is failing:
```bash
npx vite build
# or
vite build
```

### Development Server
```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
npx vite
```

### Preview Built App
```bash
npm run preview
# or
yarn preview
# or
pnpm preview
# or
npx vite preview
```

## Project Structure

```
src/
├── components/
│   ├── mas/           # Main app components
│   │   ├── ChannelViewer.tsx
│   │   ├── ChannelImagePosts.tsx  # Event posters & announcements
│   │   ├── VideoPlayer.tsx        # Multi-format video player
│   │   ├── AdManager.tsx
│   │   └── ...
│   └── ui/            # Reusable UI components
├── contexts/          # React contexts
├── hooks/             # Custom hooks
├── lib/               # Utilities and services
│   ├── localVideoStorage.ts  # Local video storage
│   ├── recorder.ts           # Video recording
│   └── ...
└── pages/             # Page components
```

## Key Features Implementation

### Local Video Storage
- Uses IndexedDB and File System Access API
- Stores videos locally on user's device
- Reduces cloud storage costs and bandwidth

### Multi-Format Video Support
- Native HTML5 video formats: MP4, WebM, OGG
- Extended support: MOV, MKV, AVI, WMV, FLV
- Professional formats: MXF, R3D, BRAW
- Automatic format detection and labeling

### Channel Image Posts
- Upload event posters and announcements
- Schedule events with date/time and location
- Display in channel viewer for audience engagement

### Embed System
- Light channel embeds for external websites
- Deep link sharing for streams and chat
- Customizable embed codes

## Environment Setup

1. Copy `.env.example` to `.env`
2. Configure Supabase credentials
3. Set up LiveKit server
4. Configure storage settings

## Music Maker

Music Maker is an administrator-only music-generation and private audio-library feature. See [Music Maker setup](./MUSIC_MAKER_SETUP.md) for ACE-Step 1.5 Linode deployment, Supabase configuration, usage limits, and licensing notes.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Run the build scripts to test
5. Submit a pull request

## License

This project is licensed under the MIT License.

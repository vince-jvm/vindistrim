# Live Soccer Streaming with Dynamic Ads - Implementation Guide

## Current Architecture Overview

Your application already has:

### 1. **Live Streaming Foundation**
- **LiveKit SFU** integration for scalable broadcasting
- WebRTC peer management with automatic reconnection
- Multi-viewer support through `LiveKitBroadcaster` and `LiveKitViewer`
- Adaptive bitrate streaming and quality presets

### 2. **Existing Ad System**
- **Database Ads** (`advertisements` table): Event-triggered ads
- **Channel Ads** (`ad_listings` table): Per-channel scheduled ads
- **Display modes**: Overlay, squeeze-back, bottom-screen
- **Impression/click tracking** already implemented in `ViewerPlayer.tsx`

---

## Setup: Install Node.js First

Since `npm` is not found, you need Node.js:

1. **Download Node.js LTS** from https://nodejs.org/
2. **Install** with all defaults
3. **Restart your computer** (important for PATH)
4. **Verify installation**:
   ```bash
   node --version
   npm --version
   ```
5. **Install project dependencies**:
   ```bash
   cd "c:\Users\Administrator\Downloads\streaming-sports-ai (1)"
   npm install
   ```

---

## Soccer Match Live Streaming Strategy

### Phase 1: Database Schema for Soccer Matches

Add these tables to Supabase:

```sql
-- Soccer matches table
CREATE TABLE soccer_matches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id TEXT UNIQUE,
  home_team TEXT NOT NULL,
  away_team TEXT NOT NULL,
  match_time TIMESTAMP NOT NULL,
  league TEXT,
  venue TEXT,
  status TEXT, -- 'scheduled', 'live', 'halftime', 'finished'
  score_home INTEGER DEFAULT 0,
  score_away INTEGER DEFAULT 0,
  possession_home FLOAT,
  possession_away FLOAT,
  tv_channel_id UUID REFERENCES tv_channels(id),
  created_at TIMESTAMP DEFAULT now()
);

-- Match events (goals, cards, substitutions)
CREATE TABLE match_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID REFERENCES soccer_matches(id),
  event_type TEXT, -- 'goal', 'card', 'substitution', 'corner', 'foul'
  minute INTEGER,
  team TEXT,
  player_name TEXT,
  description TEXT,
  created_at TIMESTAMP DEFAULT now()
);

-- Match statistics
CREATE TABLE match_stats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id UUID REFERENCES soccer_matches(id),
  team TEXT,
  shots INTEGER DEFAULT 0,
  shots_on_target INTEGER DEFAULT 0,
  passes INTEGER DEFAULT 0,
  pass_accuracy FLOAT,
  tackles INTEGER DEFAULT 0,
  fouls INTEGER DEFAULT 0,
  yellow_cards INTEGER DEFAULT 0,
  red_cards INTEGER DEFAULT 0,
  updated_at TIMESTAMP DEFAULT now()
);
```

### Phase 2: Soccer-Specific Components

Create a soccer match component for live updates:

**File**: `src/components/mas/SoccerMatchBroadcast.tsx`
- Real-time scoreboard overlay
- Live event updates (goals, fouls, cards)
- Player stats and possession tracking
- Automatic ad triggering on key events (goals, halftime)

### Phase 3: Dynamic Ad Insertion Strategy

#### Trigger Points for Ads:
1. **Goal Scored**: Show sponsor ad immediately (15 seconds)
2. **Halftime Break**: Multiple ads in rotation (90+ seconds)
3. **Injury Timeout**: Short ads (10-15 seconds)
4. **Regular Intervals**: Every 8-10 minutes (30 seconds)

#### Implementation:
```typescript
// Ad trigger points
const AD_TRIGGER_EVENTS = {
  'goal': { duration: 15, priority: 'high' },
  'halftime': { duration: 90, priority: 'critical' },
  'injury_timeout': { duration: 12, priority: 'medium' },
  'interval': { duration: 30, priority: 'low', intervalMinutes: 8 }
};
```

---

## Recommended Tools & Integrations

### 1. **Soccer Data Provider** (Optional)
- **Recommended**: APIs.sports or Statscore
- **Purpose**: Real-time match data, stats, events
- **Use**: Auto-populate scoreboard, trigger context-aware ads

### 2. **Streaming Server**
- **Current**: LiveKit (excellent for this)
- **Enhancement**: Add OBS (Open Broadcaster Software) for professional streaming

### 3. **Ad Network Integration** (Optional)
- Connect Google Ad Manager for programmatic ad insertion
- Implement VAST protocol for video ads

---

## Enhanced ViewerPlayer Configuration for Soccer

The `ViewerPlayer.tsx` already has ad display logic. Enhance it:

### For Soccer Matches:
1. **Event-Based Ad Triggers**:
   ```typescript
   const soccerAdTriggers = [
     'goal_scored',
     'halftime_start',
     'second_half_start',
     'injury_timeout'
   ];
   ```

2. **Scoreboard Overlay**:
   ```typescript
   <SoccerScoreboard
     homeTeam={matchData.home_team}
     awayTeam={matchData.away_team}
     homeScore={matchData.score_home}
     awayScore={matchData.score_away}
     minute={matchData.current_minute}
     possession={{
       home: matchData.possession_home,
       away: matchData.possession_away
     }}
   />
   ```

3. **Live Stats Panel**:
   - Shots, passes, fouls
   - Yellow/red cards
   - Substitutions

---

## Ad Manager Configuration for Soccer

In `AdManager.tsx`, create presets:

### Soccer-Optimized Ad Schedule:
1. **Minute 5**: First ad opportunity (overlay, 15s)
2. **Minute 45**: Halftime ads (multiple rotations)
3. **Minute 50**: Second half kickoff ad (bottom banner)
4. **Minute 75**: Final push ads (squeeze-back)

### Pricing Model:
```typescript
const SOCCER_AD_SLOTS = {
  'pre_match': { duration: 30, price: 500 },
  'first_half': { duration: 15, price: 300 },
  'halftime': { duration: 90, price: 2000 }, // Premium
  'second_half': { duration: 15, price: 300 },
  'post_match': { duration: 60, price: 1500 }
};
```

---

## Testing Checklist

- [ ] Node.js installed and npm working
- [ ] Dependencies installed: `npm install`
- [ ] LiveKit token generation working
- [ ] Test live stream connection
- [ ] Ad impressions tracking
- [ ] Ad click-through recording
- [ ] Multiple ad display modes rendering
- [ ] Soccer match data flowing to overlay
- [ ] Ad scheduling (interval and event-based)
- [ ] Stream persists during ad playback

---

## Next Steps

1. **Install Node.js** (required first step)
2. **Run**: `npm install` in project directory
3. **Start dev server**: `npm run dev`
4. **Create soccer match schema** in Supabase
5. **Build SoccerMatchBroadcast component**
6. **Test ad insertion** during mock streams
7. **Configure AdManager** with soccer ad slots

---

## Key Files Reference

- `src/lib/livekit.ts` → LiveKit integration
- `src/components/mas/ViewerPlayer.tsx` → Ad display logic
- `src/components/mas/AdManager.tsx` → Ad management UI
- `src/lib/webrtc.ts` → WebRTC peer management
- `src/contexts/AppContext.tsx` → Stream state management

Add modules

Add educational tools to the project:
Student Account:
1. Project writer
2. Assignment writer
3. Revision 
4. Similarity check
5. AI Humanizer
6. Join a class, select from the drop down
7. Submit test

Tutor/Teachers Account:
1. Create a Class
2. Add students to class
3. Invite students
4. Host online class
5. Upload study materials
6. Share study materials with students enrolled to the class
6. Set test paper
7. Give feedback

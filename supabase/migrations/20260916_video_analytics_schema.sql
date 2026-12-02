-- VindiStream Video Analytics Database Schema
-- Phase 9: Database design for efficient analytics storage

-- ============================================================================
-- Match Analytics Tables
-- ============================================================================

CREATE TABLE IF NOT EXISTS match_analytics (
  id BIGSERIAL PRIMARY KEY,
  match_id UUID NOT NULL UNIQUE,
  home_team_id UUID NOT NULL,
  away_team_id UUID NOT NULL,
  home_team_metrics JSONB,
  away_team_metrics JSONB,
  total_frames INTEGER,
  analysis_status TEXT DEFAULT 'pending', -- pending, processing, completed, failed
  analyzed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- ============================================================================
-- Player Tracking Tables
-- ============================================================================

CREATE TABLE IF NOT EXISTS player_tracking (
  id BIGSERIAL PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES match_analytics(match_id),
  player_id INTEGER NOT NULL,
  track_id INTEGER NOT NULL,
  frame_number INTEGER NOT NULL,
  pixel_x REAL NOT NULL,
  pixel_y REAL NOT NULL,
  field_x REAL, -- meters (0-105)
  field_y REAL, -- meters (0-68)
  confidence REAL,
  created_at TIMESTAMP DEFAULT NOW(),
  
  UNIQUE(match_id, track_id, frame_number)
);

CREATE INDEX IF NOT EXISTS idx_player_tracking_match ON player_tracking(match_id);
CREATE INDEX IF NOT EXISTS idx_player_tracking_track ON player_tracking(match_id, track_id);

-- ============================================================================
-- Player Metrics Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS player_metrics (
  id BIGSERIAL PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES match_analytics(match_id),
  track_id INTEGER NOT NULL,
  player_id INTEGER,
  team TEXT, -- 'home' or 'away'
  jersey_number INTEGER,
  
  -- Physical metrics
  distance_covered REAL, -- meters
  max_speed REAL, -- m/s
  avg_speed REAL, -- m/s
  sprint_count INTEGER DEFAULT 0,
  sprint_distance REAL DEFAULT 0, -- meters
  acceleration REAL DEFAULT 0, -- m/s²
  decelerations INTEGER DEFAULT 0,
  
  -- Tactical metrics
  formation_zone TEXT, -- defensive, midfield, attack
  pressure_events INTEGER DEFAULT 0,
  compactness REAL, -- distance to nearest teammate
  
  -- Technical metrics
  touches INTEGER DEFAULT 0,
  passes INTEGER DEFAULT 0,
  pass_accuracy REAL DEFAULT 0, -- 0-1
  dribbles INTEGER DEFAULT 0,
  interceptions INTEGER DEFAULT 0,
  tackles INTEGER DEFAULT 0,
  
  -- Recovery metrics
  high_intensity_events INTEGER DEFAULT 0,
  recovery_periods INTEGER DEFAULT 0,
  fatigue_index REAL DEFAULT 0, -- 0-1
  
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(match_id, track_id)
);

CREATE INDEX IF NOT EXISTS idx_player_metrics_match ON player_metrics(match_id);

-- ============================================================================
-- Football Events Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS football_events (
  id BIGSERIAL PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES match_analytics(match_id),
  event_id TEXT UNIQUE,
  event_type TEXT NOT NULL, -- goal, shot, corner, foul, tackle, pass, etc.
  frame_number INTEGER NOT NULL,
  event_timestamp REAL, -- in match time (seconds)
  team TEXT, -- 'home' or 'away'
  player_id INTEGER,
  track_id INTEGER,
  confidence REAL,
  
  -- Position data
  ball_field_x REAL,
  ball_field_y REAL,
  player_field_x REAL,
  player_field_y REAL,
  
  -- Metadata
  metadata JSONB,
  
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_events_type ON football_events(event_type);
CREATE INDEX IF NOT EXISTS idx_events_match ON football_events(match_id);

-- ============================================================================
-- Ball Tracking Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS ball_tracking (
  id BIGSERIAL PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES match_analytics(match_id),
  frame_number INTEGER NOT NULL,
  pixel_x REAL NOT NULL,
  pixel_y REAL NOT NULL,
  field_x REAL, -- meters
  field_y REAL, -- meters
  ball_height REAL DEFAULT 0, -- meters (for aerial balls)
  velocity_x REAL,
  velocity_y REAL,
  confidence REAL,
  created_at TIMESTAMP DEFAULT NOW(),
  
  UNIQUE(match_id, frame_number)
);

CREATE INDEX IF NOT EXISTS idx_ball_tracking_match ON ball_tracking(match_id);

-- ============================================================================
-- Heatmaps Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS heatmaps (
  id BIGSERIAL PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES match_analytics(match_id),
  heatmap_type TEXT NOT NULL, -- movement, passing, attacking, defense
  player_id INTEGER,
  team TEXT, -- for team-level heatmaps
  grid_cols INTEGER DEFAULT 10,
  grid_rows INTEGER DEFAULT 7,
  heatmap_data REAL[][], -- 2D array of intensities
  created_at TIMESTAMP DEFAULT NOW(),
  
  UNIQUE(match_id, heatmap_type, player_id)
);

CREATE INDEX IF NOT EXISTS idx_heatmaps_match ON heatmaps(match_id);

-- ============================================================================
-- Pitch Calibration Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS pitch_calibrations (
  id BIGSERIAL PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES match_analytics(match_id),
  
  -- Corner points in pixels and field coordinates
  top_left_pixel_x REAL,
  top_left_pixel_y REAL,
  top_left_field_x REAL DEFAULT 0,
  top_left_field_y REAL DEFAULT 0,
  
  top_right_pixel_x REAL,
  top_right_pixel_y REAL,
  top_right_field_x REAL DEFAULT 105,
  top_right_field_y REAL DEFAULT 0,
  
  bottom_left_pixel_x REAL,
  bottom_left_pixel_y REAL,
  bottom_left_field_x REAL DEFAULT 0,
  bottom_left_field_y REAL DEFAULT 68,
  
  bottom_right_pixel_x REAL,
  bottom_right_pixel_y REAL,
  bottom_right_field_x REAL DEFAULT 105,
  bottom_right_field_y REAL DEFAULT 68,
  
  -- Homography matrix (3x3)
  homography_matrix REAL[],
  
  created_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(match_id)
);

-- ============================================================================
-- Video Processing Tasks Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS video_processing_tasks (
  id BIGSERIAL PRIMARY KEY,
  task_id TEXT UNIQUE,
  match_id UUID NOT NULL REFERENCES match_analytics(match_id),
  status TEXT DEFAULT 'queued', -- queued, processing, completed, failed
  phase INTEGER, -- 1-15
  progress INTEGER DEFAULT 0, -- 0-100
  
  error_message TEXT,
  result JSONB,
  
  created_at TIMESTAMP DEFAULT NOW(),
  started_at TIMESTAMP,
  completed_at TIMESTAMP,
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_tasks_match ON video_processing_tasks(match_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON video_processing_tasks(status);

-- ============================================================================
-- Highlight Segments Table
-- ============================================================================

CREATE TABLE IF NOT EXISTS highlight_segments (
  id BIGSERIAL PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES match_analytics(match_id),
  event_id BIGINT REFERENCES football_events(id),
  start_frame INTEGER NOT NULL,
  end_frame INTEGER NOT NULL,
  segment_title TEXT,
  segment_description TEXT,
  event_type TEXT,
  player_id INTEGER,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_highlights_match ON highlight_segments(match_id);

-- ============================================================================
-- Frame Storage Metadata
-- ============================================================================

CREATE TABLE IF NOT EXISTS frame_storage (
  id BIGSERIAL PRIMARY KEY,
  match_id UUID NOT NULL REFERENCES match_analytics(match_id),
  frame_number INTEGER NOT NULL,
  frame_timestamp REAL, -- seconds from start
  storage_path TEXT, -- S3 or local path
  storage_format TEXT, -- jpg, png, webp
  file_size INTEGER, -- bytes
  resolution_width INTEGER,
  resolution_height INTEGER,
  created_at TIMESTAMP DEFAULT NOW(),
  
  UNIQUE(match_id, frame_number)
);

CREATE INDEX IF NOT EXISTS idx_frames_match ON frame_storage(match_id);

-- ============================================================================
-- RLS Policies
-- ============================================================================

ALTER TABLE match_analytics ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_tracking ENABLE ROW LEVEL SECURITY;
ALTER TABLE player_metrics ENABLE ROW LEVEL SECURITY;
ALTER TABLE football_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE ball_tracking ENABLE ROW LEVEL SECURITY;
ALTER TABLE heatmaps ENABLE ROW LEVEL SECURITY;
ALTER TABLE pitch_calibrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE video_processing_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE highlight_segments ENABLE ROW LEVEL SECURITY;
ALTER TABLE frame_storage ENABLE ROW LEVEL SECURITY;

-- Allow authenticated users to view analytics
CREATE POLICY "authenticated_can_view_analytics"
  ON match_analytics FOR SELECT
  USING (auth.role() = 'authenticated');

CREATE POLICY "authenticated_can_view_events"
  ON football_events FOR SELECT
  USING (auth.role() = 'authenticated');

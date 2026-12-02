-- Drop and recreate schools table with complete schema
-- Safe to run since no schools are registered yet

-- Drop dependent tables first (in correct order)
DROP TABLE IF EXISTS school_admins CASCADE;
DROP TABLE IF EXISTS schools CASCADE;

-- Recreate schools table with complete schema
CREATE TABLE schools (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  name VARCHAR(255) NOT NULL UNIQUE,
  email VARCHAR(255) UNIQUE,
  phone VARCHAR(20),
  address TEXT,
  city VARCHAR(100),
  state VARCHAR(100),
  country VARCHAR(100),
  postal_code VARCHAR(20),
  location TEXT,
  logo_url VARCHAR(500),
  rep_name VARCHAR(255),
  rep_contact VARCHAR(255),
  website VARCHAR(500),
  description TEXT,
  established_year INT,
  principal_name VARCHAR(255),
  principal_email VARCHAR(255),
  status VARCHAR(50) DEFAULT 'active',
  subscription_plan VARCHAR(50) DEFAULT 'basic',
  max_students INT DEFAULT 500,
  max_classes INT DEFAULT 50,
  max_teachers INT DEFAULT 100,
  invite_code VARCHAR(50) UNIQUE,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Create school_admins table
CREATE TABLE school_admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id UUID NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role VARCHAR(50) NOT NULL DEFAULT 'admin',
  permissions JSONB DEFAULT '["read", "write", "delete"]'::jsonb,
  is_active BOOLEAN DEFAULT TRUE,
  invited_by UUID REFERENCES auth.users(id),
  invitation_token VARCHAR(255) UNIQUE,
  invitation_expires_at TIMESTAMP,
  joined_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  CONSTRAINT unique_school_admin UNIQUE(school_id, user_id)
);

-- Create indexes for performance
CREATE INDEX idx_schools_name ON schools(name);
CREATE INDEX idx_schools_email ON schools(email);
CREATE INDEX idx_schools_status ON schools(status);
CREATE INDEX idx_schools_invite_code ON schools(invite_code);
CREATE INDEX idx_schools_subscription_plan ON schools(subscription_plan);
CREATE INDEX idx_schools_owner_user_id ON schools(owner_user_id);
CREATE INDEX idx_school_admins_school_id ON school_admins(school_id);
CREATE INDEX idx_school_admins_user_id ON school_admins(user_id);
CREATE INDEX idx_school_admins_is_active ON school_admins(is_active);

-- Optional: Enable Row Level Security (if needed)
ALTER TABLE schools ENABLE ROW LEVEL SECURITY;
ALTER TABLE school_admins ENABLE ROW LEVEL SECURITY;

-- Verify schema
-- Run this after migration: SELECT column_name, data_type FROM information_schema.columns WHERE table_name='schools' ORDER BY ordinal_position;

-- Add invite_code column to schools table for joining existing schools

-- Add invite_code column if it doesn't exist
ALTER TABLE IF EXISTS schools 
ADD COLUMN IF NOT EXISTS invite_code VARCHAR(50) UNIQUE;

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_schools_invite_code ON schools(invite_code);

-- Add comment for documentation
COMMENT ON COLUMN schools.invite_code IS 'Unique invite code that allows new admins to join an existing school';

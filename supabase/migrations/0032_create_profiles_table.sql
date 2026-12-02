-- Create profiles table to store user profile information
-- Links to auth.users via foreign key

-- Create profiles table
CREATE TABLE IF NOT EXISTS profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email VARCHAR(255) NOT NULL UNIQUE,
  full_name VARCHAR(255),
  name VARCHAR(255),
  school_name VARCHAR(255),
  phone VARCHAR(20),
  role VARCHAR(50),
  avatar_url VARCHAR(500),
  occupation VARCHAR(100),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_profiles_email ON profiles(email);
CREATE INDEX IF NOT EXISTS idx_profiles_role ON profiles(role);
CREATE INDEX IF NOT EXISTS idx_profiles_created_at ON profiles(created_at);

-- Create function to auto-create profile when user signs up
CREATE OR REPLACE FUNCTION public.handle_new_profile()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email)
  VALUES (new.id, new.email)
  ON CONFLICT (id) DO NOTHING;
  RETURN new;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

-- Create trigger to auto-create profile
DROP TRIGGER IF EXISTS on_auth_user_profile_created ON auth.users;
CREATE TRIGGER on_auth_user_profile_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_profile();

-- Enable RLS
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "profiles_read_self" ON profiles FOR SELECT
  USING (auth.uid() = id);

CREATE POLICY "profiles_read_public_limited" ON profiles FOR SELECT
  USING (true);

CREATE POLICY "profiles_update_self" ON profiles FOR UPDATE
  USING (auth.uid() = id);

CREATE POLICY "profiles_insert_self" ON profiles FOR INSERT
  WITH CHECK (auth.uid() = id);

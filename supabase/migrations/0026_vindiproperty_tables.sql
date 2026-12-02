-- VindiProperty Module - Complete Schema
-- Property Deal Sourcing and Investment Marketplace

-- ============================================================================
-- ENUM TYPES
-- ============================================================================

CREATE TYPE property_type_enum AS ENUM (
  'house',
  'apartment',
  'townhouse',
  'farm',
  'commercial_building',
  'office_space',
  'warehouse',
  'industrial_property',
  'land',
  'student_accommodation',
  'holiday_home',
  'development_project'
);

CREATE TYPE listing_type_enum AS ENUM ('sale', 'rent');

CREATE TYPE property_status_enum AS ENUM (
  'available',
  'under_offer',
  'sold',
  'rented',
  'withdrawn'
);

CREATE TYPE user_role_enum AS ENUM (
  'property_owner',
  'property_agent',
  'deal_sourcer',
  'investor',
  'admin'
);

CREATE TYPE deal_status_enum AS ENUM (
  'available',
  'under_review',
  'approved',
  'sold',
  'expired'
);

CREATE TYPE inquiry_status_enum AS ENUM (
  'new',
  'responded',
  'closed'
);

CREATE TYPE subscription_plan_enum AS ENUM (
  'free',
  'investor',
  'pro_investor',
  'enterprise',
  'premium_listing',
  'featured_listing',
  'sponsored_listing'
);

CREATE TYPE subscription_status_enum AS ENUM (
  'active',
  'inactive',
  'expired',
  'cancelled'
);

CREATE TYPE commission_status_enum AS ENUM (
  'pending',
  'approved',
  'paid',
  'failed'
);

-- ============================================================================
-- USER ROLES AND VERIFICATION TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role user_role_enum NOT NULL,
  verified BOOLEAN DEFAULT FALSE,
  verification_date TIMESTAMP WITH TIME ZONE,
  documents_url TEXT[],
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  UNIQUE(user_id, role)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON public.user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON public.user_roles(role);
CREATE INDEX IF NOT EXISTS idx_user_roles_verified ON public.user_roles(verified);

-- ============================================================================
-- PROPERTY TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  agent_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  country TEXT NOT NULL,
  city TEXT NOT NULL,
  address TEXT NOT NULL,
  property_type property_type_enum NOT NULL,
  listing_type listing_type_enum NOT NULL,
  price DECIMAL(15, 2) NOT NULL,
  currency TEXT DEFAULT 'USD',
  bedrooms INTEGER,
  bathrooms INTEGER,
  land_size DECIMAL(10, 2), -- in square meters
  building_size DECIMAL(10, 2), -- in square meters
  latitude DECIMAL(10, 8),
  longitude DECIMAL(11, 8),
  status property_status_enum DEFAULT 'available',
  verified BOOLEAN DEFAULT FALSE,
  featured BOOLEAN DEFAULT FALSE,
  view_count INTEGER DEFAULT 0,
  contact_count INTEGER DEFAULT 0,
  is_investment_opportunity BOOLEAN DEFAULT FALSE,
  amenities TEXT[], -- JSON array of amenities
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT valid_price CHECK (price > 0)
);

CREATE INDEX IF NOT EXISTS idx_properties_owner_id ON public.properties(owner_id);
CREATE INDEX IF NOT EXISTS idx_properties_agent_id ON public.properties(agent_id);
CREATE INDEX IF NOT EXISTS idx_properties_country ON public.properties(country);
CREATE INDEX IF NOT EXISTS idx_properties_city ON public.properties(city);
CREATE INDEX IF NOT EXISTS idx_properties_property_type ON public.properties(property_type);
CREATE INDEX IF NOT EXISTS idx_properties_listing_type ON public.properties(listing_type);
CREATE INDEX IF NOT EXISTS idx_properties_status ON public.properties(status);
CREATE INDEX IF NOT EXISTS idx_properties_verified ON public.properties(verified);
CREATE INDEX IF NOT EXISTS idx_properties_featured ON public.properties(featured);
CREATE INDEX IF NOT EXISTS idx_properties_is_investment ON public.properties(is_investment_opportunity);
CREATE INDEX IF NOT EXISTS idx_properties_price_range ON public.properties(price);
CREATE INDEX IF NOT EXISTS idx_properties_created_at ON public.properties(created_at DESC);

-- Property Images
CREATE TABLE IF NOT EXISTS public.property_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  display_order INTEGER DEFAULT 0,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_property_images_property_id ON public.property_images(property_id);
CREATE INDEX IF NOT EXISTS idx_property_images_display_order ON public.property_images(display_order);

-- Property Videos
CREATE TABLE IF NOT EXISTS public.property_videos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  video_url TEXT NOT NULL,
  thumbnail TEXT,
  duration INTEGER, -- in seconds
  video_type TEXT DEFAULT 'walkthrough', -- 'walkthrough', 'drone', 'virtual_tour', 'construction', 'live_open_house'
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_property_videos_property_id ON public.property_videos(property_id);
CREATE INDEX IF NOT EXISTS idx_property_videos_video_type ON public.property_videos(video_type);

-- ============================================================================
-- INVESTMENT DEAL TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.investment_deals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  deal_sourcer_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  purchase_price DECIMAL(15, 2) NOT NULL,
  market_value DECIMAL(15, 2) NOT NULL,
  repair_cost DECIMAL(15, 2) DEFAULT 0,
  monthly_rent_estimate DECIMAL(15, 2),
  expected_profit DECIMAL(15, 2),
  expected_roi DECIMAL(5, 2), -- percentage
  rental_yield DECIMAL(5, 2), -- percentage
  investment_summary TEXT,
  risk_level TEXT DEFAULT 'medium', -- 'low', 'medium', 'high'
  documents_url TEXT[],
  status deal_status_enum DEFAULT 'available',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT valid_purchase_price CHECK (purchase_price > 0),
  CONSTRAINT valid_market_value CHECK (market_value > 0)
);

CREATE INDEX IF NOT EXISTS idx_investment_deals_property_id ON public.investment_deals(property_id);
CREATE INDEX IF NOT EXISTS idx_investment_deals_deal_sourcer_id ON public.investment_deals(deal_sourcer_id);
CREATE INDEX IF NOT EXISTS idx_investment_deals_status ON public.investment_deals(status);
CREATE INDEX IF NOT EXISTS idx_investment_deals_expected_roi ON public.investment_deals(expected_roi);
CREATE INDEX IF NOT EXISTS idx_investment_deals_rental_yield ON public.investment_deals(rental_yield);
CREATE INDEX IF NOT EXISTS idx_investment_deals_created_at ON public.investment_deals(created_at DESC);

-- ============================================================================
-- INQUIRY AND COMMUNICATION TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.property_inquiries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  status inquiry_status_enum DEFAULT 'new',
  response_text TEXT,
  response_date TIMESTAMP WITH TIME ZONE,
  responded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_property_inquiries_property_id ON public.property_inquiries(property_id);
CREATE INDEX IF NOT EXISTS idx_property_inquiries_user_id ON public.property_inquiries(user_id);
CREATE INDEX IF NOT EXISTS idx_property_inquiries_status ON public.property_inquiries(status);
CREATE INDEX IF NOT EXISTS idx_property_inquiries_created_at ON public.property_inquiries(created_at DESC);

-- ============================================================================
-- SAVED PROPERTIES TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.saved_properties (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  UNIQUE(user_id, property_id)
);

CREATE INDEX IF NOT EXISTS idx_saved_properties_user_id ON public.saved_properties(user_id);
CREATE INDEX IF NOT EXISTS idx_saved_properties_property_id ON public.saved_properties(property_id);

-- ============================================================================
-- SUBSCRIPTION TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.property_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  plan subscription_plan_enum NOT NULL,
  status subscription_status_enum DEFAULT 'active',
  start_date TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  end_date TIMESTAMP WITH TIME ZONE,
  auto_renew BOOLEAN DEFAULT TRUE,
  price DECIMAL(10, 2),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_property_subscriptions_user_id ON public.property_subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_property_subscriptions_plan ON public.property_subscriptions(plan);
CREATE INDEX IF NOT EXISTS idx_property_subscriptions_status ON public.property_subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_property_subscriptions_end_date ON public.property_subscriptions(end_date);

-- ============================================================================
-- COMMISSION AND PAYMENT TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.property_commissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  deal_id UUID NOT NULL REFERENCES public.investment_deals(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  buyer_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  commission_type TEXT NOT NULL, -- 'flat_fee', 'percentage', 'referral_fee'
  amount DECIMAL(15, 2) NOT NULL,
  percentage DECIMAL(5, 2), -- if percentage-based
  status commission_status_enum DEFAULT 'pending',
  payment_date TIMESTAMP WITH TIME ZONE,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT valid_amount CHECK (amount > 0)
);

CREATE INDEX IF NOT EXISTS idx_property_commissions_deal_id ON public.property_commissions(deal_id);
CREATE INDEX IF NOT EXISTS idx_property_commissions_agent_id ON public.property_commissions(agent_id);
CREATE INDEX IF NOT EXISTS idx_property_commissions_buyer_id ON public.property_commissions(buyer_id);
CREATE INDEX IF NOT EXISTS idx_property_commissions_status ON public.property_commissions(status);
CREATE INDEX IF NOT EXISTS idx_property_commissions_created_at ON public.property_commissions(created_at DESC);

-- Payment Records
CREATE TABLE IF NOT EXISTS public.property_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  related_id UUID, -- subscription_id or commission_id
  related_type TEXT NOT NULL, -- 'subscription', 'commission', 'listing_fee'
  amount DECIMAL(15, 2) NOT NULL,
  currency TEXT DEFAULT 'USD',
  payment_method TEXT NOT NULL, -- 'card', 'mobile_money', 'bank_transfer', 'vindipay'
  status TEXT DEFAULT 'pending', -- 'pending', 'completed', 'failed'
  transaction_id TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT valid_payment_amount CHECK (amount > 0)
);

CREATE INDEX IF NOT EXISTS idx_property_payments_user_id ON public.property_payments(user_id);
CREATE INDEX IF NOT EXISTS idx_property_payments_related_id ON public.property_payments(related_id);
CREATE INDEX IF NOT EXISTS idx_property_payments_status ON public.property_payments(status);
CREATE INDEX IF NOT EXISTS idx_property_payments_created_at ON public.property_payments(created_at DESC);

-- ============================================================================
-- LIVE STREAMS TABLE
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.property_live_streams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID REFERENCES public.properties(id) ON DELETE CASCADE,
  host_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  stream_type TEXT NOT NULL, -- 'property_tour', 'auction', 'developer_launch', 'investor_meeting'
  stream_url TEXT,
  thumbnail TEXT,
  status TEXT DEFAULT 'scheduled', -- 'scheduled', 'live', 'ended'
  scheduled_at TIMESTAMP WITH TIME ZONE,
  started_at TIMESTAMP WITH TIME ZONE,
  ended_at TIMESTAMP WITH TIME ZONE,
  viewer_count INTEGER DEFAULT 0,
  chat_enabled BOOLEAN DEFAULT TRUE,
  recording_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_property_live_streams_property_id ON public.property_live_streams(property_id);
CREATE INDEX IF NOT EXISTS idx_property_live_streams_host_id ON public.property_live_streams(host_id);
CREATE INDEX IF NOT EXISTS idx_property_live_streams_status ON public.property_live_streams(status);
CREATE INDEX IF NOT EXISTS idx_property_live_streams_scheduled_at ON public.property_live_streams(scheduled_at);

-- ============================================================================
-- AI CONTENT TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.property_ai_content (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  content_type TEXT NOT NULL, -- 'description', 'investment_analysis'
  generated_content TEXT NOT NULL,
  model_used TEXT DEFAULT 'gpt-4',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_property_ai_content_property_id ON public.property_ai_content(property_id);
CREATE INDEX IF NOT EXISTS idx_property_ai_content_type ON public.property_ai_content(content_type);

-- ============================================================================
-- FAVORITES AND WATCHLIST TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.agent_favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  investor_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  UNIQUE(investor_id, agent_id)
);

CREATE INDEX IF NOT EXISTS idx_agent_favorites_investor_id ON public.agent_favorites(investor_id);
CREATE INDEX IF NOT EXISTS idx_agent_favorites_agent_id ON public.agent_favorites(agent_id);

CREATE TABLE IF NOT EXISTS public.investment_watchlist (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  deal_id UUID NOT NULL REFERENCES public.investment_deals(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  UNIQUE(user_id, deal_id)
);

CREATE INDEX IF NOT EXISTS idx_investment_watchlist_user_id ON public.investment_watchlist(user_id);
CREATE INDEX IF NOT EXISTS idx_investment_watchlist_deal_id ON public.investment_watchlist(deal_id);

-- ============================================================================
-- STATISTICS AND ANALYTICS TABLES
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.property_views (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  property_id UUID NOT NULL REFERENCES public.properties(id) ON DELETE CASCADE,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  viewed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_property_views_property_id ON public.property_views(property_id);
CREATE INDEX IF NOT EXISTS idx_property_views_user_id ON public.property_views(user_id);
CREATE INDEX IF NOT EXISTS idx_property_views_viewed_at ON public.property_views(viewed_at DESC);

CREATE TABLE IF NOT EXISTS public.agent_statistics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  total_listings INTEGER DEFAULT 0,
  total_views INTEGER DEFAULT 0,
  deals_closed INTEGER DEFAULT 0,
  total_commission_earned DECIMAL(15, 2) DEFAULT 0,
  average_rating DECIMAL(3, 2),
  rating_count INTEGER DEFAULT 0,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_agent_statistics_agent_id ON public.agent_statistics(agent_id);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS) POLICIES
-- ============================================================================

-- Enable RLS on all tables
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.investment_deals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_inquiries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_properties ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_commissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_live_streams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_ai_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_favorites ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.investment_watchlist ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.property_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_statistics ENABLE ROW LEVEL SECURITY;

-- User Roles Policies
CREATE POLICY "Users can view their own roles"
  ON public.user_roles FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all roles"
  ON public.user_roles FOR SELECT
  USING (EXISTS(
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role = 'admin'
  ));

CREATE POLICY "Users can update their own roles"
  ON public.user_roles FOR UPDATE
  USING (auth.uid() = user_id);

-- Properties Policies
CREATE POLICY "Anyone can view verified properties"
  ON public.properties FOR SELECT
  USING (verified = true OR owner_id = auth.uid());

CREATE POLICY "Owners can manage their properties"
  ON public.properties FOR ALL
  USING (owner_id = auth.uid() OR agent_id = auth.uid());

CREATE POLICY "Admins can view all properties"
  ON public.properties FOR SELECT
  USING (EXISTS(
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role = 'admin'
  ));

-- Property Images Policies
CREATE POLICY "Anyone can view property images"
  ON public.property_images FOR SELECT
  USING (TRUE);

CREATE POLICY "Owners can manage property images"
  ON public.property_images FOR ALL
  USING (EXISTS(
    SELECT 1 FROM public.properties p
    WHERE p.id = property_id AND (p.owner_id = auth.uid() OR p.agent_id = auth.uid())
  ));

-- Property Videos Policies
CREATE POLICY "Anyone can view property videos"
  ON public.property_videos FOR SELECT
  USING (TRUE);

CREATE POLICY "Owners can manage property videos"
  ON public.property_videos FOR ALL
  USING (EXISTS(
    SELECT 1 FROM public.properties p
    WHERE p.id = property_id AND (p.owner_id = auth.uid() OR p.agent_id = auth.uid())
  ));

-- Investment Deals Policies
CREATE POLICY "Anyone can view approved deals"
  ON public.investment_deals FOR SELECT
  USING (status = 'approved' OR deal_sourcer_id = auth.uid());

CREATE POLICY "Deal sourcers can manage their deals"
  ON public.investment_deals FOR ALL
  USING (deal_sourcer_id = auth.uid());

CREATE POLICY "Admins can view all deals"
  ON public.investment_deals FOR SELECT
  USING (EXISTS(
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role = 'admin'
  ));

-- Property Inquiries Policies
CREATE POLICY "Users can view their own inquiries"
  ON public.property_inquiries FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Property owners can view inquiries on their properties"
  ON public.property_inquiries FOR SELECT
  USING (EXISTS(
    SELECT 1 FROM public.properties p
    WHERE p.id = property_id AND (p.owner_id = auth.uid() OR p.agent_id = auth.uid())
  ));

CREATE POLICY "Users can create inquiries"
  ON public.property_inquiries FOR INSERT
  WITH CHECK (user_id = auth.uid());

-- Saved Properties Policies
CREATE POLICY "Users can manage their saved properties"
  ON public.saved_properties FOR ALL
  USING (user_id = auth.uid());

-- Subscriptions Policies
CREATE POLICY "Users can view their own subscriptions"
  ON public.property_subscriptions FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Users can manage their own subscriptions"
  ON public.property_subscriptions FOR ALL
  USING (user_id = auth.uid());

-- Commissions Policies
CREATE POLICY "Users can view their own commissions"
  ON public.property_commissions FOR SELECT
  USING (agent_id = auth.uid() OR buyer_id = auth.uid());

CREATE POLICY "Admins can view all commissions"
  ON public.property_commissions FOR SELECT
  USING (EXISTS(
    SELECT 1 FROM public.user_roles ur
    WHERE ur.user_id = auth.uid() AND ur.role = 'admin'
  ));

-- Payments Policies
CREATE POLICY "Users can view their own payments"
  ON public.property_payments FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Users can manage their own payments"
  ON public.property_payments FOR ALL
  USING (user_id = auth.uid());

-- Live Streams Policies
CREATE POLICY "Anyone can view live streams"
  ON public.property_live_streams FOR SELECT
  USING (TRUE);

CREATE POLICY "Hosts can manage their streams"
  ON public.property_live_streams FOR ALL
  USING (host_id = auth.uid());

-- AI Content Policies
CREATE POLICY "Anyone can view AI content"
  ON public.property_ai_content FOR SELECT
  USING (TRUE);

CREATE POLICY "Property owners can manage AI content"
  ON public.property_ai_content FOR ALL
  USING (EXISTS(
    SELECT 1 FROM public.properties p
    WHERE p.id = property_id AND (p.owner_id = auth.uid() OR p.agent_id = auth.uid())
  ));

-- Agent Favorites Policies
CREATE POLICY "Users can manage their agent favorites"
  ON public.agent_favorites FOR ALL
  USING (investor_id = auth.uid());

-- Investment Watchlist Policies
CREATE POLICY "Users can manage their watchlist"
  ON public.investment_watchlist FOR ALL
  USING (user_id = auth.uid());

-- Property Views Policies
CREATE POLICY "Anyone can view property statistics"
  ON public.property_views FOR SELECT
  USING (TRUE);

CREATE POLICY "System can track property views"
  ON public.property_views FOR INSERT
  WITH CHECK (TRUE);

-- Agent Statistics Policies
CREATE POLICY "Anyone can view agent statistics"
  ON public.agent_statistics FOR SELECT
  USING (TRUE);

-- ============================================================================
-- STORAGE BUCKETS
-- ============================================================================

-- Create buckets if they don't exist (run separately if needed)
-- INSERT INTO storage.buckets (id, name, public) VALUES 
--   ('property-images', 'property-images', true),
--   ('property-videos', 'property-videos', false),
--   ('property-documents', 'property-documents', false),
--   ('property-livestream-recordings', 'property-livestream-recordings', false)
-- ON CONFLICT DO NOTHING;

-- ============================================================================
-- END OF MIGRATION
-- ============================================================================

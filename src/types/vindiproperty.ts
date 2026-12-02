/**
 * VindiProperty Module - TypeScript Types and Interfaces
 * Complete type definitions for the property deal sourcing module
 */

// ============================================================================
// ENUMS
// ============================================================================

export enum PropertyTypeEnum {
  HOUSE = 'house',
  APARTMENT = 'apartment',
  TOWNHOUSE = 'townhouse',
  FARM = 'farm',
  COMMERCIAL_BUILDING = 'commercial_building',
  OFFICE_SPACE = 'office_space',
  WAREHOUSE = 'warehouse',
  INDUSTRIAL_PROPERTY = 'industrial_property',
  LAND = 'land',
  STUDENT_ACCOMMODATION = 'student_accommodation',
  HOLIDAY_HOME = 'holiday_home',
  DEVELOPMENT_PROJECT = 'development_project',
}

export enum ListingTypeEnum {
  SALE = 'sale',
  RENT = 'rent',
}

export enum PropertyStatusEnum {
  AVAILABLE = 'available',
  UNDER_OFFER = 'under_offer',
  SOLD = 'sold',
  RENTED = 'rented',
  WITHDRAWN = 'withdrawn',
}

export enum UserRoleEnum {
  PROPERTY_OWNER = 'property_owner',
  PROPERTY_AGENT = 'property_agent',
  DEAL_SOURCER = 'deal_sourcer',
  INVESTOR = 'investor',
  ADMIN = 'admin',
}

export enum DealStatusEnum {
  AVAILABLE = 'available',
  UNDER_REVIEW = 'under_review',
  APPROVED = 'approved',
  SOLD = 'sold',
  EXPIRED = 'expired',
}

export enum InquiryStatusEnum {
  NEW = 'new',
  RESPONDED = 'responded',
  CLOSED = 'closed',
}

export enum SubscriptionPlanEnum {
  FREE = 'free',
  INVESTOR = 'investor',
  PRO_INVESTOR = 'pro_investor',
  ENTERPRISE = 'enterprise',
  PREMIUM_LISTING = 'premium_listing',
  FEATURED_LISTING = 'featured_listing',
  SPONSORED_LISTING = 'sponsored_listing',
}

export enum SubscriptionStatusEnum {
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  EXPIRED = 'expired',
  CANCELLED = 'cancelled',
}

export enum CommissionStatusEnum {
  PENDING = 'pending',
  APPROVED = 'approved',
  PAID = 'paid',
  FAILED = 'failed',
}

// ============================================================================
// USER AND ROLE TYPES
// ============================================================================

export interface UserRole {
  id: string;
  userId: string;
  role: UserRoleEnum;
  verified: boolean;
  verificationDate?: string;
  documentsUrl?: string[];
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserProfile {
  id: string;
  email: string;
  displayName?: string;
  avatar?: string;
  bio?: string;
  phone?: string;
  roles: UserRole[];
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// PROPERTY TYPES
// ============================================================================

export interface PropertyImage {
  id: string;
  propertyId: string;
  imageUrl: string;
  displayOrder: number;
  createdAt: string;
}

export interface PropertyVideo {
  id: string;
  propertyId: string;
  videoUrl: string;
  thumbnail?: string;
  duration?: number; // in seconds
  videoType: 'walkthrough' | 'drone' | 'virtual_tour' | 'construction' | 'live_open_house';
  createdAt: string;
  updatedAt: string;
}

export interface Property {
  id: string;
  ownerId: string;
  agentId?: string;
  title: string;
  description: string;
  country: string;
  city: string;
  address: string;
  propertyType: PropertyTypeEnum;
  listingType: ListingTypeEnum;
  price: number;
  currency: string;
  bedrooms?: number;
  bathrooms?: number;
  landSize?: number; // in square meters
  buildingSize?: number; // in square meters
  latitude?: number;
  longitude?: number;
  status: PropertyStatusEnum;
  verified: boolean;
  featured: boolean;
  viewCount: number;
  contactCount: number;
  isInvestmentOpportunity: boolean;
  amenities?: string[];
  images?: PropertyImage[];
  videos?: PropertyVideo[];
  createdAt: string;
  updatedAt: string;
}

export interface CreatePropertyInput {
  title: string;
  description: string;
  country: string;
  city: string;
  address: string;
  propertyType: PropertyTypeEnum;
  listingType: ListingTypeEnum;
  price: number;
  currency?: string;
  bedrooms?: number;
  bathrooms?: number;
  landSize?: number;
  buildingSize?: number;
  latitude?: number;
  longitude?: number;
  amenities?: string[];
  isInvestmentOpportunity?: boolean;
}

export interface UpdatePropertyInput {
  title?: string;
  description?: string;
  country?: string;
  city?: string;
  address?: string;
  price?: number;
  bedrooms?: number;
  bathrooms?: number;
  landSize?: number;
  buildingSize?: number;
  amenities?: string[];
  featured?: boolean;
  status?: PropertyStatusEnum;
}

// ============================================================================
// INVESTMENT DEAL TYPES
// ============================================================================

export interface InvestmentDeal {
  id: string;
  propertyId: string;
  dealSourcerId: string;
  purchasePrice: number;
  marketValue: number;
  repairCost: number;
  monthlyRentEstimate?: number;
  expectedProfit?: number;
  expectedRoi?: number; // percentage
  rentalYield?: number; // percentage
  investmentSummary?: string;
  riskLevel: 'low' | 'medium' | 'high';
  documentsUrl?: string[];
  status: DealStatusEnum;
  createdAt: string;
  updatedAt: string;
  property?: Property;
  dealSourcerProfile?: UserProfile;
}

export interface CreateInvestmentDealInput {
  propertyId: string;
  purchasePrice: number;
  marketValue: number;
  repairCost?: number;
  monthlyRentEstimate?: number;
  expectedProfit?: number;
  expectedRoi?: number;
  rentalYield?: number;
  investmentSummary?: string;
  riskLevel?: 'low' | 'medium' | 'high';
  documentsUrl?: string[];
}

export interface UpdateInvestmentDealInput {
  purchasePrice?: number;
  marketValue?: number;
  repairCost?: number;
  monthlyRentEstimate?: number;
  expectedProfit?: number;
  expectedRoi?: number;
  rentalYield?: number;
  investmentSummary?: string;
  riskLevel?: 'low' | 'medium' | 'high';
  status?: DealStatusEnum;
}

// ============================================================================
// INQUIRY AND COMMUNICATION TYPES
// ============================================================================

export interface PropertyInquiry {
  id: string;
  propertyId: string;
  userId: string;
  message: string;
  phone?: string;
  email?: string;
  status: InquiryStatusEnum;
  responseText?: string;
  responseDate?: string;
  respondedBy?: string;
  createdAt: string;
  updatedAt: string;
  userProfile?: UserProfile;
  property?: Property;
}

export interface CreatePropertyInquiryInput {
  propertyId: string;
  message: string;
  phone?: string;
  email?: string;
}

export interface RespondToInquiryInput {
  inquiryId: string;
  responseText: string;
}

// ============================================================================
// SAVED PROPERTIES AND FAVORITES
// ============================================================================

export interface SavedProperty {
  id: string;
  userId: string;
  propertyId: string;
  createdAt: string;
  property?: Property;
}

export interface AgentFavorite {
  id: string;
  investorId: string;
  agentId: string;
  createdAt: string;
  agent?: UserProfile;
}

export interface InvestmentWatchlist {
  id: string;
  userId: string;
  dealId: string;
  createdAt: string;
  deal?: InvestmentDeal;
}

// ============================================================================
// SUBSCRIPTION TYPES
// ============================================================================

export interface PropertySubscription {
  id: string;
  userId: string;
  plan: SubscriptionPlanEnum;
  status: SubscriptionStatusEnum;
  startDate: string;
  endDate?: string;
  autoRenew: boolean;
  price?: number;
  createdAt: string;
  updatedAt: string;
}

export interface SubscriptionPlan {
  plan: SubscriptionPlanEnum;
  name: string;
  description: string;
  price: number;
  currency: string;
  billingPeriod: 'monthly' | 'yearly';
  features: string[];
}

// ============================================================================
// PAYMENT AND COMMISSION TYPES
// ============================================================================

export interface PropertyCommission {
  id: string;
  dealId: string;
  agentId: string;
  buyerId?: string;
  commissionType: 'flat_fee' | 'percentage' | 'referral_fee';
  amount: number;
  percentage?: number;
  status: CommissionStatusEnum;
  paymentDate?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PropertyPayment {
  id: string;
  userId: string;
  relatedId?: string;
  relatedType: 'subscription' | 'commission' | 'listing_fee';
  amount: number;
  currency: string;
  paymentMethod: 'card' | 'mobile_money' | 'bank_transfer' | 'vindipay';
  status: 'pending' | 'completed' | 'failed';
  transactionId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreatePropertyPaymentInput {
  relatedId?: string;
  relatedType: 'subscription' | 'commission' | 'listing_fee';
  amount: number;
  paymentMethod: 'card' | 'mobile_money' | 'bank_transfer' | 'vindipay';
}

// ============================================================================
// LIVE STREAM TYPES
// ============================================================================

export interface PropertyLiveStream {
  id: string;
  propertyId?: string;
  hostId: string;
  title: string;
  description?: string;
  streamType: 'property_tour' | 'auction' | 'developer_launch' | 'investor_meeting';
  streamUrl?: string;
  thumbnail?: string;
  status: 'scheduled' | 'live' | 'ended';
  scheduledAt?: string;
  startedAt?: string;
  endedAt?: string;
  viewerCount: number;
  chatEnabled: boolean;
  recordingUrl?: string;
  createdAt: string;
  updatedAt: string;
  host?: UserProfile;
  property?: Property;
}

export interface CreatePropertyLiveStreamInput {
  propertyId?: string;
  title: string;
  description?: string;
  streamType: 'property_tour' | 'auction' | 'developer_launch' | 'investor_meeting';
  scheduledAt?: string;
  chatEnabled?: boolean;
}

// ============================================================================
// AI CONTENT TYPES
// ============================================================================

export interface PropertyAiContent {
  id: string;
  propertyId: string;
  contentType: 'description' | 'investment_analysis';
  generatedContent: string;
  modelUsed: string;
  createdAt: string;
  updatedAt: string;
}

export interface GenerateAiContentInput {
  propertyId: string;
  contentType: 'description' | 'investment_analysis';
  prompt?: string;
}

// ============================================================================
// STATISTICS TYPES
// ============================================================================

export interface AgentStatistics {
  id: string;
  agentId: string;
  totalListings: number;
  totalViews: number;
  dealsClosed: number;
  totalCommissionEarned: number;
  averageRating?: number;
  ratingCount: number;
  updatedAt: string;
}

export interface PropertyAnalytics {
  propertyId: string;
  viewCount: number;
  inquiryCount: number;
  saveCount: number;
  averageTimeViewed: number; // in seconds
  conversionRate: number; // percentage
  lastViewedAt?: string;
}

// ============================================================================
// SEARCH AND FILTER TYPES
// ============================================================================

export interface PropertySearchFilters {
  country?: string;
  city?: string;
  priceMin?: number;
  priceMax?: number;
  propertyType?: PropertyTypeEnum[];
  listingType?: ListingTypeEnum;
  bedrooms?: number;
  bathrooms?: number;
  isInvestmentDeal?: boolean;
  verifiedOnly?: boolean;
  featuredOnly?: boolean;
  roiMin?: number;
  roiMax?: number;
  rentalYieldMin?: number;
  rentalYieldMax?: number;
  sortBy?: 'newest' | 'price_asc' | 'price_desc' | 'roi_desc' | 'views' | 'rating';
  limit?: number;
  offset?: number;
}

export interface InvestmentDealSearchFilters {
  country?: string;
  city?: string;
  priceMin?: number;
  priceMax?: number;
  roiMin?: number;
  roiMax?: number;
  rentalYieldMin?: number;
  rentalYieldMax?: number;
  riskLevel?: ('low' | 'medium' | 'high')[];
  status?: DealStatusEnum[];
  sortBy?: 'newest' | 'roi_desc' | 'price_asc' | 'price_desc';
  limit?: number;
  offset?: number;
}

// ============================================================================
// DASHBOARD TYPES
// ============================================================================

export interface InvestorDashboard {
  savedDeals: InvestmentDeal[];
  investmentWatchlist: InvestmentWatchlist[];
  favoriteAgents: AgentFavorite[];
  upcomingLiveTours: PropertyLiveStream[];
  subscriptionStatus: PropertySubscription | null;
  roiCalculatorData?: RoiCalculatorData;
}

export interface AgentDashboard {
  myListings: Property[];
  myVideos: PropertyVideo[];
  propertyViews: number;
  leadsGenerated: number;
  dealsClosed: number;
  commissionEarned: number;
  statistics: AgentStatistics;
}

export interface DealSourcerDashboard {
  submittedDeals: InvestmentDeal[];
  approvedDeals: InvestmentDeal[];
  investorInterest: number;
  commissionStatus: PropertyCommission[];
  dealAnalytics: DealAnalytics[];
}

export interface AdminDashboard {
  totalUsers: number;
  totalProperties: number;
  totalDeals: number;
  pendingVerifications: number;
  fraudReports: number;
  revenueGenerated: number;
  activeSubscriptions: number;
}

// ============================================================================
// UTILITY TYPES
// ============================================================================

export interface RoiCalculatorData {
  purchasePrice: number;
  monthlyRent: number;
  monthlyExpenses: number;
  appreciationRate: number;
  yearsToCalculate: number;
  results: RoiCalculationResult[];
}

export interface RoiCalculationResult {
  year: number;
  rentalIncome: number;
  expenses: number;
  appreciation: number;
  totalReturn: number;
  roi: number;
  cumulative: number;
}

export interface DealAnalytics {
  dealId: string;
  views: number;
  inquiries: number;
  savedCount: number;
  conversionRate: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}

// ============================================================================
// FORM TYPES
// ============================================================================

export interface PropertyListingFormData {
  title: string;
  description: string;
  country: string;
  city: string;
  address: string;
  propertyType: PropertyTypeEnum;
  listingType: ListingTypeEnum;
  price: number;
  currency: string;
  bedrooms?: number;
  bathrooms?: number;
  landSize?: number;
  buildingSize?: number;
  latitude?: number;
  longitude?: number;
  amenities: string[];
  images: File[];
  videos: File[];
  isInvestmentOpportunity: boolean;
  investmentDetails?: InvestmentDealFormData;
}

export interface InvestmentDealFormData {
  purchasePrice: number;
  marketValue: number;
  repairCost: number;
  monthlyRentEstimate: number;
  expectedProfit: number;
  expectedRoi: number;
  rentalYield: number;
  investmentSummary: string;
  riskLevel: 'low' | 'medium' | 'high';
  documents: File[];
}

/**
 * VindiProperty API Service
 * Complete service layer for interacting with the VindiProperty backend API
 */

import { supabase } from '@/lib/supabase';
import * as types from '@/types/vindiproperty';

const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

// ============================================================================
// PROPERTY ENDPOINTS
// ============================================================================

export const propertyAPI = {
  // Create a new property
  async createProperty(data: types.CreatePropertyInput): Promise<types.Property> {
    try {
      const response = await fetch(`${API_BASE_URL}/properties`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify(data),
      });

      if (!response.ok) throw new Error('Failed to create property');
      return response.json();
    } catch (error) {
      console.error('Error creating property:', error);
      throw error;
    }
  },

  // Get all properties with filters
  async getProperties(filters?: types.PropertySearchFilters): Promise<types.PaginatedResponse<types.Property>> {
    try {
      const params = new URLSearchParams();
      if (filters) {
        if (filters.country) params.append('country', filters.country);
        if (filters.city) params.append('city', filters.city);
        if (filters.priceMin) params.append('price_min', filters.priceMin.toString());
        if (filters.priceMax) params.append('price_max', filters.priceMax.toString());
        if (filters.propertyType) params.append('property_type', filters.propertyType.join(','));
        if (filters.listingType) params.append('listing_type', filters.listingType);
        if (filters.bedrooms) params.append('bedrooms', filters.bedrooms.toString());
        if (filters.bathrooms) params.append('bathrooms', filters.bathrooms.toString());
        if (filters.isInvestmentDeal) params.append('is_investment_deal', 'true');
        if (filters.verifiedOnly) params.append('verified_only', 'true');
        if (filters.featuredOnly) params.append('featured_only', 'true');
        if (filters.sortBy) params.append('sort_by', filters.sortBy);
        if (filters.limit) params.append('limit', filters.limit.toString());
        if (filters.offset) params.append('offset', filters.offset.toString());
      }

      const response = await fetch(`${API_BASE_URL}/properties?${params.toString()}`);
      if (!response.ok) throw new Error('Failed to fetch properties');
      return response.json();
    } catch (error) {
      console.error('Error fetching properties:', error);
      throw error;
    }
  },

  // Get property by ID
  async getPropertyById(id: string): Promise<types.Property> {
    try {
      const response = await fetch(`${API_BASE_URL}/properties/${id}`);
      if (!response.ok) throw new Error('Property not found');
      return response.json();
    } catch (error) {
      console.error('Error fetching property:', error);
      throw error;
    }
  },

  // Update property
  async updateProperty(id: string, data: types.UpdatePropertyInput): Promise<types.Property> {
    try {
      const response = await fetch(`${API_BASE_URL}/properties/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify(data),
      });

      if (!response.ok) throw new Error('Failed to update property');
      return response.json();
    } catch (error) {
      console.error('Error updating property:', error);
      throw error;
    }
  },

  // Delete property
  async deleteProperty(id: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/properties/${id}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
      });

      if (!response.ok) throw new Error('Failed to delete property');
    } catch (error) {
      console.error('Error deleting property:', error);
      throw error;
    }
  },

  // Get user's properties
  async getMyProperties(): Promise<types.Property[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/my-properties`, {
        headers: {
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
      });

      if (!response.ok) throw new Error('Failed to fetch user properties');
      return response.json();
    } catch (error) {
      console.error('Error fetching user properties:', error);
      throw error;
    }
  },

  // Upload property images
  async uploadPropertyImages(propertyId: string, files: File[]): Promise<types.PropertyImage[]> {
    try {
      const formData = new FormData();
      files.forEach((file, index) => formData.append(`images`, file));

      const response = await fetch(`${API_BASE_URL}/properties/${propertyId}/images`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: formData,
      });

      if (!response.ok) throw new Error('Failed to upload images');
      return response.json();
    } catch (error) {
      console.error('Error uploading images:', error);
      throw error;
    }
  },

  // Upload property video
  async uploadPropertyVideo(propertyId: string, file: File, videoType: string): Promise<types.PropertyVideo> {
    try {
      const formData = new FormData();
      formData.append('video', file);
      formData.append('video_type', videoType);

      const response = await fetch(`${API_BASE_URL}/properties/${propertyId}/videos`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: formData,
      });

      if (!response.ok) throw new Error('Failed to upload video');
      return response.json();
    } catch (error) {
      console.error('Error uploading video:', error);
      throw error;
    }
  },
};

// ============================================================================
// INVESTMENT DEAL ENDPOINTS
// ============================================================================

export const investmentDealAPI = {
  // Create investment deal
  async createInvestmentDeal(data: types.CreateInvestmentDealInput): Promise<types.InvestmentDeal> {
    try {
      const response = await fetch(`${API_BASE_URL}/investment-deals`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify(data),
      });

      if (!response.ok) throw new Error('Failed to create investment deal');
      return response.json();
    } catch (error) {
      console.error('Error creating investment deal:', error);
      throw error;
    }
  },

  // Get all investment deals
  async getInvestmentDeals(filters?: types.InvestmentDealSearchFilters): Promise<types.PaginatedResponse<types.InvestmentDeal>> {
    try {
      const params = new URLSearchParams();
      if (filters) {
        if (filters.country) params.append('country', filters.country);
        if (filters.city) params.append('city', filters.city);
        if (filters.priceMin) params.append('price_min', filters.priceMin.toString());
        if (filters.priceMax) params.append('price_max', filters.priceMax.toString());
        if (filters.roiMin) params.append('roi_min', filters.roiMin.toString());
        if (filters.roiMax) params.append('roi_max', filters.roiMax.toString());
        if (filters.sortBy) params.append('sort_by', filters.sortBy);
        if (filters.limit) params.append('limit', filters.limit.toString());
        if (filters.offset) params.append('offset', filters.offset.toString());
      }

      const response = await fetch(`${API_BASE_URL}/investment-deals?${params.toString()}`);
      if (!response.ok) throw new Error('Failed to fetch investment deals');
      return response.json();
    } catch (error) {
      console.error('Error fetching investment deals:', error);
      throw error;
    }
  },

  // Get investment deal by ID
  async getInvestmentDealById(id: string): Promise<types.InvestmentDeal> {
    try {
      const response = await fetch(`${API_BASE_URL}/investment-deals/${id}`);
      if (!response.ok) throw new Error('Investment deal not found');
      return response.json();
    } catch (error) {
      console.error('Error fetching investment deal:', error);
      throw error;
    }
  },

  // Update investment deal
  async updateInvestmentDeal(id: string, data: types.UpdateInvestmentDealInput): Promise<types.InvestmentDeal> {
    try {
      const response = await fetch(`${API_BASE_URL}/investment-deals/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify(data),
      });

      if (!response.ok) throw new Error('Failed to update investment deal');
      return response.json();
    } catch (error) {
      console.error('Error updating investment deal:', error);
      throw error;
    }
  },

  // Get my investment deals (as sourcer)
  async getMyDeals(): Promise<types.InvestmentDeal[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/my-investment-deals`, {
        headers: {
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
      });

      if (!response.ok) throw new Error('Failed to fetch user deals');
      return response.json();
    } catch (error) {
      console.error('Error fetching user deals:', error);
      throw error;
    }
  },
};

// ============================================================================
// PROPERTY INQUIRY ENDPOINTS
// ============================================================================

export const inquiryAPI = {
  // Create property inquiry
  async createInquiry(data: types.CreatePropertyInquiryInput): Promise<types.PropertyInquiry> {
    try {
      const response = await fetch(`${API_BASE_URL}/property-inquiry`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify(data),
      });

      if (!response.ok) throw new Error('Failed to create inquiry');
      return response.json();
    } catch (error) {
      console.error('Error creating inquiry:', error);
      throw error;
    }
  },

  // Get inquiries for property
  async getPropertyInquiries(propertyId: string): Promise<types.PropertyInquiry[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/properties/${propertyId}/inquiries`, {
        headers: {
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
      });

      if (!response.ok) throw new Error('Failed to fetch inquiries');
      return response.json();
    } catch (error) {
      console.error('Error fetching inquiries:', error);
      throw error;
    }
  },

  // Get user inquiries
  async getMyInquiries(): Promise<types.PropertyInquiry[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/my-inquiries`, {
        headers: {
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
      });

      if (!response.ok) throw new Error('Failed to fetch user inquiries');
      return response.json();
    } catch (error) {
      console.error('Error fetching user inquiries:', error);
      throw error;
    }
  },

  // Respond to inquiry
  async respondToInquiry(inquiryId: string, responseText: string): Promise<types.PropertyInquiry> {
    try {
      const response = await fetch(`${API_BASE_URL}/inquiries/${inquiryId}/respond`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({ response_text: responseText }),
      });

      if (!response.ok) throw new Error('Failed to respond to inquiry');
      return response.json();
    } catch (error) {
      console.error('Error responding to inquiry:', error);
      throw error;
    }
  },
};

// ============================================================================
// SAVED PROPERTIES AND FAVORITES ENDPOINTS
// ============================================================================

export const favoritesAPI = {
  // Save property
  async saveProperty(propertyId: string): Promise<types.SavedProperty> {
    try {
      const response = await fetch(`${API_BASE_URL}/save-property`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({ property_id: propertyId }),
      });

      if (!response.ok) throw new Error('Failed to save property');
      return response.json();
    } catch (error) {
      console.error('Error saving property:', error);
      throw error;
    }
  },

  // Remove saved property
  async removeSavedProperty(propertyId: string): Promise<void> {
    try {
      const response = await fetch(`${API_BASE_URL}/saved-properties/${propertyId}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
      });

      if (!response.ok) throw new Error('Failed to remove saved property');
    } catch (error) {
      console.error('Error removing saved property:', error);
      throw error;
    }
  },

  // Get saved properties
  async getSavedProperties(): Promise<types.SavedProperty[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/saved-properties`, {
        headers: {
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
      });

      if (!response.ok) throw new Error('Failed to fetch saved properties');
      return response.json();
    } catch (error) {
      console.error('Error fetching saved properties:', error);
      throw error;
    }
  },

  // Add agent to favorites
  async addAgentFavorite(agentId: string): Promise<types.AgentFavorite> {
    try {
      const response = await fetch(`${API_BASE_URL}/agent-favorites`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({ agent_id: agentId }),
      });

      if (!response.ok) throw new Error('Failed to add agent favorite');
      return response.json();
    } catch (error) {
      console.error('Error adding agent favorite:', error);
      throw error;
    }
  },

  // Get favorite agents
  async getFavoriteAgents(): Promise<types.AgentFavorite[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/agent-favorites`, {
        headers: {
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
      });

      if (!response.ok) throw new Error('Failed to fetch favorite agents');
      return response.json();
    } catch (error) {
      console.error('Error fetching favorite agents:', error);
      throw error;
    }
  },

  // Add deal to watchlist
  async addToWatchlist(dealId: string): Promise<types.InvestmentWatchlist> {
    try {
      const response = await fetch(`${API_BASE_URL}/watchlist`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({ deal_id: dealId }),
      });

      if (!response.ok) throw new Error('Failed to add to watchlist');
      return response.json();
    } catch (error) {
      console.error('Error adding to watchlist:', error);
      throw error;
    }
  },

  // Get watchlist
  async getWatchlist(): Promise<types.InvestmentWatchlist[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/watchlist`, {
        headers: {
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
      });

      if (!response.ok) throw new Error('Failed to fetch watchlist');
      return response.json();
    } catch (error) {
      console.error('Error fetching watchlist:', error);
      throw error;
    }
  },
};

// ============================================================================
// DASHBOARD ENDPOINTS
// ============================================================================

export const dashboardAPI = {
  // Get investor dashboard
  async getInvestorDashboard(): Promise<types.InvestorDashboard> {
    try {
      const response = await fetch(`${API_BASE_URL}/investor-dashboard`, {
        headers: {
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
      });

      if (!response.ok) throw new Error('Failed to fetch investor dashboard');
      return response.json();
    } catch (error) {
      console.error('Error fetching investor dashboard:', error);
      throw error;
    }
  },

  // Get agent dashboard
  async getAgentDashboard(): Promise<types.AgentDashboard> {
    try {
      const response = await fetch(`${API_BASE_URL}/agent-dashboard`, {
        headers: {
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
      });

      if (!response.ok) throw new Error('Failed to fetch agent dashboard');
      return response.json();
    } catch (error) {
      console.error('Error fetching agent dashboard:', error);
      throw error;
    }
  },

  // Get deal sourcer dashboard
  async getDealSourcerDashboard(): Promise<types.DealSourcerDashboard> {
    try {
      const response = await fetch(`${API_BASE_URL}/deal-sourcer-dashboard`, {
        headers: {
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
      });

      if (!response.ok) throw new Error('Failed to fetch deal sourcer dashboard');
      return response.json();
    } catch (error) {
      console.error('Error fetching deal sourcer dashboard:', error);
      throw error;
    }
  },

  // Get admin dashboard
  async getAdminDashboard(): Promise<types.AdminDashboard> {
    try {
      const response = await fetch(`${API_BASE_URL}/admin-dashboard`, {
        headers: {
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
      });

      if (!response.ok) throw new Error('Failed to fetch admin dashboard');
      return response.json();
    } catch (error) {
      console.error('Error fetching admin dashboard:', error);
      throw error;
    }
  },
};

// ============================================================================
// AI ENDPOINTS
// ============================================================================

export const aiAPI = {
  // Generate AI property description
  async generatePropertyDescription(propertyId: string): Promise<string> {
    try {
      const response = await fetch(`${API_BASE_URL}/ai/generate-description`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({ property_id: propertyId }),
      });

      if (!response.ok) throw new Error('Failed to generate description');
      const data = await response.json();
      return data.content;
    } catch (error) {
      console.error('Error generating description:', error);
      throw error;
    }
  },

  // Generate AI investment analysis
  async generateInvestmentAnalysis(dealId: string): Promise<string> {
    try {
      const response = await fetch(`${API_BASE_URL}/ai/generate-analysis`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({ deal_id: dealId }),
      });

      if (!response.ok) throw new Error('Failed to generate analysis');
      const data = await response.json();
      return data.content;
    } catch (error) {
      console.error('Error generating analysis:', error);
      throw error;
    }
  },

  // AI chat assistant
  async chatWithAssistant(message: string, context?: any): Promise<string> {
    try {
      const response = await fetch(`${API_BASE_URL}/ai/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({ message, context }),
      });

      if (!response.ok) throw new Error('Failed to get chat response');
      const data = await response.json();
      return data.response;
    } catch (error) {
      console.error('Error in chat:', error);
      throw error;
    }
  },
};

// ============================================================================
// SUBSCRIPTION ENDPOINTS
// ============================================================================

export const subscriptionAPI = {
  // Get available subscription plans
  async getSubscriptionPlans(): Promise<types.SubscriptionPlan[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/subscription-plans`);
      if (!response.ok) throw new Error('Failed to fetch subscription plans');
      return response.json();
    } catch (error) {
      console.error('Error fetching subscription plans:', error);
      throw error;
    }
  },

  // Get user subscription
  async getUserSubscription(): Promise<types.PropertySubscription | null> {
    try {
      const response = await fetch(`${API_BASE_URL}/my-subscription`, {
        headers: {
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
      });

      if (response.status === 404) return null;
      if (!response.ok) throw new Error('Failed to fetch subscription');
      return response.json();
    } catch (error) {
      console.error('Error fetching subscription:', error);
      throw error;
    }
  },

  // Subscribe to plan
  async subscribeToPlan(plan: types.SubscriptionPlanEnum): Promise<types.PropertySubscription> {
    try {
      const response = await fetch(`${API_BASE_URL}/subscribe`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`,
        },
        body: JSON.stringify({ plan }),
      });

      if (!response.ok) throw new Error('Failed to subscribe');
      return response.json();
    } catch (error) {
      console.error('Error subscribing:', error);
      throw error;
    }
  },
};

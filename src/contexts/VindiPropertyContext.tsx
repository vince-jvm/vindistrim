/**
 * VindiProperty Context
 * Global state management for the VindiProperty module
 */

import React, { createContext, useContext, useState, useCallback, useEffect } from 'react';
import * as types from '@/types/vindiproperty';
import * as api from '@/services/vindiproperty/api';
import { useAuth } from '@/contexts/AuthContext';

interface VindiPropertyContextType {
  // Properties
  properties: types.Property[];
  selectedProperty: types.Property | null;
  loadingProperties: boolean;
  propertiesError: string | null;
  fetchProperties: (filters?: types.PropertySearchFilters) => Promise<void>;
  fetchPropertyById: (id: string) => Promise<void>;
  createProperty: (data: types.CreatePropertyInput) => Promise<types.Property>;
  updateProperty: (id: string, data: types.UpdatePropertyInput) => Promise<void>;
  deleteProperty: (id: string) => Promise<void>;
  setSelectedProperty: (property: types.Property | null) => void;

  // Investment Deals
  investmentDeals: types.InvestmentDeal[];
  selectedDeal: types.InvestmentDeal | null;
  loadingDeals: boolean;
  dealsError: string | null;
  fetchInvestmentDeals: (filters?: types.InvestmentDealSearchFilters) => Promise<void>;
  fetchInvestmentDealById: (id: string) => Promise<void>;
  createInvestmentDeal: (data: types.CreateInvestmentDealInput) => Promise<types.InvestmentDeal>;
  updateInvestmentDeal: (id: string, data: types.UpdateInvestmentDealInput) => Promise<void>;
  setSelectedDeal: (deal: types.InvestmentDeal | null) => void;

  // User's Own Data
  myProperties: types.Property[];
  myDeals: types.InvestmentDeal[];
  savedProperties: types.SavedProperty[];
  favoriteAgents: types.AgentFavorite[];
  watchlist: types.InvestmentWatchlist[];
  loadingUserData: boolean;
  fetchUserData: () => Promise<void>;

  // Saved/Favorites
  saveProperty: (propertyId: string) => Promise<void>;
  removeSavedProperty: (propertyId: string) => Promise<void>;
  addAgentFavorite: (agentId: string) => Promise<void>;
  addToWatchlist: (dealId: string) => Promise<void>;
  isPropertySaved: (propertyId: string) => boolean;
  isDealInWatchlist: (dealId: string) => boolean;

  // Dashboards
  investorDashboard: types.InvestorDashboard | null;
  agentDashboard: types.AgentDashboard | null;
  dealSourcerDashboard: types.DealSourcerDashboard | null;
  adminDashboard: types.AdminDashboard | null;
  fetchInvestorDashboard: () => Promise<void>;
  fetchAgentDashboard: () => Promise<void>;
  fetchDealSourcerDashboard: () => Promise<void>;
  fetchAdminDashboard: () => Promise<void>;

  // Subscriptions
  userSubscription: types.PropertySubscription | null;
  subscriptionPlans: types.SubscriptionPlan[];
  fetchSubscriptionPlans: () => Promise<void>;
  fetchUserSubscription: () => Promise<void>;
  subscribeToPlan: (plan: types.SubscriptionPlanEnum) => Promise<void>;

  // UI State
  filters: types.PropertySearchFilters;
  setFilters: (filters: types.PropertySearchFilters) => void;
  dealFilters: types.InvestmentDealSearchFilters;
  setDealFilters: (filters: types.InvestmentDealSearchFilters) => void;
}

const VindiPropertyContext = createContext<VindiPropertyContextType | undefined>(undefined);

export const VindiPropertyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();

  // Properties State
  const [properties, setProperties] = useState<types.Property[]>([]);
  const [selectedProperty, setSelectedProperty] = useState<types.Property | null>(null);
  const [loadingProperties, setLoadingProperties] = useState(false);
  const [propertiesError, setPropertiesError] = useState<string | null>(null);
  const [filters, setFilters] = useState<types.PropertySearchFilters>({});

  // Investment Deals State
  const [investmentDeals, setInvestmentDeals] = useState<types.InvestmentDeal[]>([]);
  const [selectedDeal, setSelectedDeal] = useState<types.InvestmentDeal | null>(null);
  const [loadingDeals, setLoadingDeals] = useState(false);
  const [dealsError, setDealsError] = useState<string | null>(null);
  const [dealFilters, setDealFilters] = useState<types.InvestmentDealSearchFilters>({});

  // User Data State
  const [myProperties, setMyProperties] = useState<types.Property[]>([]);
  const [myDeals, setMyDeals] = useState<types.InvestmentDeal[]>([]);
  const [savedProperties, setSavedProperties] = useState<types.SavedProperty[]>([]);
  const [favoriteAgents, setFavoriteAgents] = useState<types.AgentFavorite[]>([]);
  const [watchlist, setWatchlist] = useState<types.InvestmentWatchlist[]>([]);
  const [loadingUserData, setLoadingUserData] = useState(false);

  // Dashboard State
  const [investorDashboard, setInvestorDashboard] = useState<types.InvestorDashboard | null>(null);
  const [agentDashboard, setAgentDashboard] = useState<types.AgentDashboard | null>(null);
  const [dealSourcerDashboard, setDealSourcerDashboard] = useState<types.DealSourcerDashboard | null>(null);
  const [adminDashboard, setAdminDashboard] = useState<types.AdminDashboard | null>(null);

  // Subscription State
  const [userSubscription, setUserSubscription] = useState<types.PropertySubscription | null>(null);
  const [subscriptionPlans, setSubscriptionPlans] = useState<types.SubscriptionPlan[]>([]);

  // Properties Functions
  const fetchProperties = useCallback(async (currentFilters?: types.PropertySearchFilters) => {
    setLoadingProperties(true);
    setPropertiesError(null);
    try {
      const result = await api.propertyAPI.getProperties(currentFilters || filters);
      setProperties(result.data);
    } catch (error) {
      setPropertiesError(error instanceof Error ? error.message : 'Failed to fetch properties');
    } finally {
      setLoadingProperties(false);
    }
  }, [filters]);

  const fetchPropertyById = useCallback(async (id: string) => {
    try {
      const property = await api.propertyAPI.getPropertyById(id);
      setSelectedProperty(property);
    } catch (error) {
      setPropertiesError(error instanceof Error ? error.message : 'Failed to fetch property');
    }
  }, []);

  const createProperty = useCallback(async (data: types.CreatePropertyInput): Promise<types.Property> => {
    try {
      const newProperty = await api.propertyAPI.createProperty(data);
      setProperties([...properties, newProperty]);
      return newProperty;
    } catch (error) {
      throw error;
    }
  }, [properties]);

  const updateProperty = useCallback(async (id: string, data: types.UpdatePropertyInput) => {
    try {
      const updated = await api.propertyAPI.updateProperty(id, data);
      setProperties(properties.map((p) => (p.id === id ? updated : p)));
      if (selectedProperty?.id === id) {
        setSelectedProperty(updated);
      }
    } catch (error) {
      throw error;
    }
  }, [properties, selectedProperty]);

  const deleteProperty = useCallback(async (id: string) => {
    try {
      await api.propertyAPI.deleteProperty(id);
      setProperties(properties.filter((p) => p.id !== id));
      if (selectedProperty?.id === id) {
        setSelectedProperty(null);
      }
    } catch (error) {
      throw error;
    }
  }, [properties, selectedProperty]);

  // Investment Deals Functions
  const fetchInvestmentDeals = useCallback(async (currentFilters?: types.InvestmentDealSearchFilters) => {
    setLoadingDeals(true);
    setDealsError(null);
    try {
      const result = await api.investmentDealAPI.getInvestmentDeals(currentFilters || dealFilters);
      setInvestmentDeals(result.data);
    } catch (error) {
      setDealsError(error instanceof Error ? error.message : 'Failed to fetch investment deals');
    } finally {
      setLoadingDeals(false);
    }
  }, [dealFilters]);

  const fetchInvestmentDealById = useCallback(async (id: string) => {
    try {
      const deal = await api.investmentDealAPI.getInvestmentDealById(id);
      setSelectedDeal(deal);
    } catch (error) {
      setDealsError(error instanceof Error ? error.message : 'Failed to fetch investment deal');
    }
  }, []);

  const createInvestmentDeal = useCallback(async (data: types.CreateInvestmentDealInput): Promise<types.InvestmentDeal> => {
    try {
      const newDeal = await api.investmentDealAPI.createInvestmentDeal(data);
      setInvestmentDeals([...investmentDeals, newDeal]);
      return newDeal;
    } catch (error) {
      throw error;
    }
  }, [investmentDeals]);

  const updateInvestmentDeal = useCallback(async (id: string, data: types.UpdateInvestmentDealInput) => {
    try {
      const updated = await api.investmentDealAPI.updateInvestmentDeal(id, data);
      setInvestmentDeals(investmentDeals.map((d) => (d.id === id ? updated : d)));
      if (selectedDeal?.id === id) {
        setSelectedDeal(updated);
      }
    } catch (error) {
      throw error;
    }
  }, [investmentDeals, selectedDeal]);

  // User Data Functions
  const fetchUserData = useCallback(async () => {
    if (!user) return;

    setLoadingUserData(true);
    try {
      const [myProps, myD, saved, agents, watch] = await Promise.all([
        api.propertyAPI.getMyProperties(),
        api.investmentDealAPI.getMyDeals(),
        api.favoritesAPI.getSavedProperties(),
        api.favoritesAPI.getFavoriteAgents(),
        api.favoritesAPI.getWatchlist(),
      ]);

      setMyProperties(myProps);
      setMyDeals(myD);
      setSavedProperties(saved);
      setFavoriteAgents(agents);
      setWatchlist(watch);
    } catch (error) {
      console.error('Error fetching user data:', error);
    } finally {
      setLoadingUserData(false);
    }
  }, [user]);

  // Saved/Favorites Functions
  const saveProperty = useCallback(async (propertyId: string) => {
    try {
      const saved = await api.favoritesAPI.saveProperty(propertyId);
      setSavedProperties([...savedProperties, saved]);
    } catch (error) {
      throw error;
    }
  }, [savedProperties]);

  const removeSavedProperty = useCallback(async (propertyId: string) => {
    try {
      await api.favoritesAPI.removeSavedProperty(propertyId);
      setSavedProperties(savedProperties.filter((s) => s.propertyId !== propertyId));
    } catch (error) {
      throw error;
    }
  }, [savedProperties]);

  const addAgentFavorite = useCallback(async (agentId: string) => {
    try {
      const favorite = await api.favoritesAPI.addAgentFavorite(agentId);
      setFavoriteAgents([...favoriteAgents, favorite]);
    } catch (error) {
      throw error;
    }
  }, [favoriteAgents]);

  const addToWatchlist = useCallback(async (dealId: string) => {
    try {
      const watch = await api.favoritesAPI.addToWatchlist(dealId);
      setWatchlist([...watchlist, watch]);
    } catch (error) {
      throw error;
    }
  }, [watchlist]);

  const isPropertySaved = useCallback((propertyId: string) => {
    return savedProperties.some((s) => s.propertyId === propertyId);
  }, [savedProperties]);

  const isDealInWatchlist = useCallback((dealId: string) => {
    return watchlist.some((w) => w.dealId === dealId);
  }, [watchlist]);

  // Dashboard Functions
  const fetchInvestorDashboard = useCallback(async () => {
    try {
      const dashboard = await api.dashboardAPI.getInvestorDashboard();
      setInvestorDashboard(dashboard);
    } catch (error) {
      console.error('Error fetching investor dashboard:', error);
    }
  }, []);

  const fetchAgentDashboard = useCallback(async () => {
    try {
      const dashboard = await api.dashboardAPI.getAgentDashboard();
      setAgentDashboard(dashboard);
    } catch (error) {
      console.error('Error fetching agent dashboard:', error);
    }
  }, []);

  const fetchDealSourcerDashboard = useCallback(async () => {
    try {
      const dashboard = await api.dashboardAPI.getDealSourcerDashboard();
      setDealSourcerDashboard(dashboard);
    } catch (error) {
      console.error('Error fetching deal sourcer dashboard:', error);
    }
  }, []);

  const fetchAdminDashboard = useCallback(async () => {
    try {
      const dashboard = await api.dashboardAPI.getAdminDashboard();
      setAdminDashboard(dashboard);
    } catch (error) {
      console.error('Error fetching admin dashboard:', error);
    }
  }, []);

  // Subscription Functions
  const fetchSubscriptionPlans = useCallback(async () => {
    try {
      const plans = await api.subscriptionAPI.getSubscriptionPlans();
      setSubscriptionPlans(plans);
    } catch (error) {
      console.error('Error fetching subscription plans:', error);
    }
  }, []);

  const fetchUserSubscription = useCallback(async () => {
    if (!user) return;
    try {
      const subscription = await api.subscriptionAPI.getUserSubscription();
      setUserSubscription(subscription);
    } catch (error) {
      console.error('Error fetching user subscription:', error);
    }
  }, [user]);

  const subscribeToPlan = useCallback(async (plan: types.SubscriptionPlanEnum) => {
    try {
      const subscription = await api.subscriptionAPI.subscribeToPlan(plan);
      setUserSubscription(subscription);
    } catch (error) {
      throw error;
    }
  }, []);

  // Load data on mount and when user changes
  useEffect(() => {
    if (user) {
      fetchUserData();
      fetchUserSubscription();
      fetchSubscriptionPlans();
    }
  }, [user, fetchUserData, fetchUserSubscription, fetchSubscriptionPlans]);

  const value: VindiPropertyContextType = {
    // Properties
    properties,
    selectedProperty,
    loadingProperties,
    propertiesError,
    fetchProperties,
    fetchPropertyById,
    createProperty,
    updateProperty,
    deleteProperty,
    setSelectedProperty,

    // Investment Deals
    investmentDeals,
    selectedDeal,
    loadingDeals,
    dealsError,
    fetchInvestmentDeals,
    fetchInvestmentDealById,
    createInvestmentDeal,
    updateInvestmentDeal,
    setSelectedDeal,

    // User Data
    myProperties,
    myDeals,
    savedProperties,
    favoriteAgents,
    watchlist,
    loadingUserData,
    fetchUserData,

    // Saved/Favorites
    saveProperty,
    removeSavedProperty,
    addAgentFavorite,
    addToWatchlist,
    isPropertySaved,
    isDealInWatchlist,

    // Dashboards
    investorDashboard,
    agentDashboard,
    dealSourcerDashboard,
    adminDashboard,
    fetchInvestorDashboard,
    fetchAgentDashboard,
    fetchDealSourcerDashboard,
    fetchAdminDashboard,

    // Subscriptions
    userSubscription,
    subscriptionPlans,
    fetchSubscriptionPlans,
    fetchUserSubscription,
    subscribeToPlan,

    // UI State
    filters,
    setFilters,
    dealFilters,
    setDealFilters,
  };

  return (
    <VindiPropertyContext.Provider value={value}>
      {children}
    </VindiPropertyContext.Provider>
  );
};

export const useVindiProperty = () => {
  const context = useContext(VindiPropertyContext);
  if (context === undefined) {
    throw new Error('useVindiProperty must be used within VindiPropertyProvider');
  }
  return context;
};

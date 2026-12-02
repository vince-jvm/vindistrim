/**
 * VindiProperty Utility Functions and Helpers
 * Common utilities for formatting, calculations, and data handling
 */

import * as types from '@/types/vindiproperty';

// ============================================================================
// FORMATTING UTILITIES
// ============================================================================

/**
 * Format currency amount
 */
export const formatCurrency = (
  amount: number,
  currency: string = 'USD',
  locale: string = 'en-US'
): string => {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
};

/**
 * Format percentage
 */
export const formatPercentage = (value: number, decimals: number = 2): string => {
  return `${value.toFixed(decimals)}%`;
};

/**
 * Format area (square meters)
 */
export const formatArea = (area: number): string => {
  return `${area.toLocaleString()} m²`;
};

/**
 * Format property type for display
 */
export const formatPropertyType = (type: types.PropertyTypeEnum): string => {
  const typeMap: Record<types.PropertyTypeEnum, string> = {
    [types.PropertyTypeEnum.HOUSE]: 'House',
    [types.PropertyTypeEnum.APARTMENT]: 'Apartment',
    [types.PropertyTypeEnum.TOWNHOUSE]: 'Townhouse',
    [types.PropertyTypeEnum.FARM]: 'Farm',
    [types.PropertyTypeEnum.COMMERCIAL_BUILDING]: 'Commercial Building',
    [types.PropertyTypeEnum.OFFICE_SPACE]: 'Office Space',
    [types.PropertyTypeEnum.WAREHOUSE]: 'Warehouse',
    [types.PropertyTypeEnum.INDUSTRIAL_PROPERTY]: 'Industrial Property',
    [types.PropertyTypeEnum.LAND]: 'Land',
    [types.PropertyTypeEnum.STUDENT_ACCOMMODATION]: 'Student Accommodation',
    [types.PropertyTypeEnum.HOLIDAY_HOME]: 'Holiday Home',
    [types.PropertyTypeEnum.DEVELOPMENT_PROJECT]: 'Development Project',
  };

  return typeMap[type] || type;
};

/**
 * Format listing type
 */
export const formatListingType = (type: types.ListingTypeEnum): string => {
  return type === types.ListingTypeEnum.SALE ? 'For Sale' : 'For Rent';
};

/**
 * Format user role for display
 */
export const formatUserRole = (role: types.UserRoleEnum): string => {
  const roleMap: Record<types.UserRoleEnum, string> = {
    [types.UserRoleEnum.PROPERTY_OWNER]: 'Property Owner',
    [types.UserRoleEnum.PROPERTY_AGENT]: 'Property Agent',
    [types.UserRoleEnum.DEAL_SOURCER]: 'Deal Sourcer',
    [types.UserRoleEnum.INVESTOR]: 'Investor',
    [types.UserRoleEnum.ADMIN]: 'Administrator',
  };

  return roleMap[role] || role;
};

/**
 * Format deal status
 */
export const formatDealStatus = (status: types.DealStatusEnum): string => {
  const statusMap: Record<types.DealStatusEnum, string> = {
    [types.DealStatusEnum.AVAILABLE]: 'Available',
    [types.DealStatusEnum.UNDER_REVIEW]: 'Under Review',
    [types.DealStatusEnum.APPROVED]: 'Approved',
    [types.DealStatusEnum.SOLD]: 'Sold',
    [types.DealStatusEnum.EXPIRED]: 'Expired',
  };

  return statusMap[status] || status;
};

/**
 * Format date for display
 */
export const formatDate = (date: string | Date, locale: string = 'en-US'): string => {
  return new Date(date).toLocaleDateString(locale, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
};

/**
 * Format time for display
 */
export const formatTime = (date: string | Date, locale: string = 'en-US'): string => {
  return new Date(date).toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
  });
};

/**
 * Format date and time
 */
export const formatDateTime = (date: string | Date, locale: string = 'en-US'): string => {
  return new Date(date).toLocaleString(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

/**
 * Format relative time (e.g., "2 days ago")
 */
export const formatRelativeTime = (date: string | Date): string => {
  const now = new Date();
  const then = new Date(date);
  const diffMs = now.getTime() - then.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);
  const diffWeek = Math.floor(diffDay / 7);
  const diffMonth = Math.floor(diffDay / 30);
  const diffYear = Math.floor(diffMonth / 12);

  if (diffSec < 60) return 'Just now';
  if (diffMin < 60) return `${diffMin} minute${diffMin === 1 ? '' : 's'} ago`;
  if (diffHour < 24) return `${diffHour} hour${diffHour === 1 ? '' : 's'} ago`;
  if (diffDay < 7) return `${diffDay} day${diffDay === 1 ? '' : 's'} ago`;
  if (diffWeek < 4) return `${diffWeek} week${diffWeek === 1 ? '' : 's'} ago`;
  if (diffMonth < 12) return `${diffMonth} month${diffMonth === 1 ? '' : 's'} ago`;
  return `${diffYear} year${diffYear === 1 ? '' : 's'} ago`;
};

// ============================================================================
// CALCULATION UTILITIES
// ============================================================================

/**
 * Calculate ROI (Return on Investment)
 */
export const calculateROI = (
  purchasePrice: number,
  sellPrice: number,
  costs: number = 0
): number => {
  const totalCost = purchasePrice + costs;
  const profit = sellPrice - totalCost;
  return (profit / totalCost) * 100;
};

/**
 * Calculate rental yield
 */
export const calculateRentalYield = (
  monthlyRent: number,
  propertyValue: number
): number => {
  return (monthlyRent * 12) / propertyValue * 100;
};

/**
 * Calculate annual rental income
 */
export const calculateAnnualRentalIncome = (
  monthlyRent: number,
  expenses: number = 0
): number => {
  return monthlyRent * 12 - expenses;
};

/**
 * Calculate cash-on-cash return
 */
export const calculateCashOnCashReturn = (
  annualCashFlow: number,
  cashInvested: number
): number => {
  return (annualCashFlow / cashInvested) * 100;
};

/**
 * Calculate capitalization rate (Cap Rate)
 */
export const calculateCapRate = (
  netOperatingIncome: number,
  propertyValue: number
): number => {
  return (netOperatingIncome / propertyValue) * 100;
};

/**
 * Calculate amortization schedule
 */
export const calculateAmortization = (
  principal: number,
  annualRate: number,
  yearsToPayoff: number
): Array<{ month: number; payment: number; principal: number; interest: number; balance: number }> => {
  const monthlyRate = annualRate / 100 / 12;
  const numPayments = yearsToPayoff * 12;
  const monthlyPayment = principal * (monthlyRate * Math.pow(1 + monthlyRate, numPayments)) / (Math.pow(1 + monthlyRate, numPayments) - 1);

  const schedule = [];
  let balance = principal;

  for (let month = 1; month <= numPayments; month++) {
    const interestPayment = balance * monthlyRate;
    const principalPayment = monthlyPayment - interestPayment;
    balance -= principalPayment;

    schedule.push({
      month,
      payment: monthlyPayment,
      principal: principalPayment,
      interest: interestPayment,
      balance: Math.max(0, balance),
    });
  }

  return schedule;
};

/**
 * Calculate property appreciation
 */
export const calculateAppreciation = (
  initialValue: number,
  appreciationRate: number,
  years: number
): number => {
  return initialValue * Math.pow(1 + appreciationRate / 100, years);
};

/**
 * Calculate break-even point (months)
 */
export const calculateBreakEvenMonths = (
  downPayment: number,
  monthlyRent: number,
  monthlyExpenses: number
): number => {
  const monthlyProfit = monthlyRent - monthlyExpenses;
  if (monthlyProfit <= 0) return Infinity;
  return downPayment / monthlyProfit;
};

/**
 * Calculate maximum offer price
 */
export const calculateMaxOfferPrice = (
  targetROI: number,
  annualRentalIncome: number,
  annualExpenses: number
): number => {
  const netIncome = annualRentalIncome - annualExpenses;
  return netIncome / (targetROI / 100);
};

// ============================================================================
// INVESTMENT ANALYSIS UTILITIES
// ============================================================================

/**
 * Generate investment score (0-100)
 */
export const calculateInvestmentScore = (deal: types.InvestmentDeal): number => {
  let score = 50; // Base score

  // ROI scoring
  if (deal.expectedRoi) {
    if (deal.expectedRoi >= 20) score += 25;
    else if (deal.expectedRoi >= 15) score += 20;
    else if (deal.expectedRoi >= 10) score += 15;
    else if (deal.expectedRoi >= 5) score += 10;
  }

  // Rental yield scoring
  if (deal.rentalYield) {
    if (deal.rentalYield >= 10) score += 15;
    else if (deal.rentalYield >= 7) score += 12;
    else if (deal.rentalYield >= 5) score += 8;
  }

  // Risk level adjustment
  if (deal.riskLevel === 'low') score += 10;
  else if (deal.riskLevel === 'medium') score += 5;
  // high risk: no additional points

  // Repair cost impact
  if (deal.repairCost && deal.purchasePrice) {
    const repairRatio = deal.repairCost / deal.purchasePrice;
    if (repairRatio < 0.1) score += 5;
    else if (repairRatio > 0.3) score -= 10;
  }

  return Math.min(100, Math.max(0, score));
};

/**
 * Get investment score label
 */
export const getInvestmentScoreLabel = (score: number): string => {
  if (score >= 80) return 'Excellent';
  if (score >= 65) return 'Very Good';
  if (score >= 50) return 'Good';
  if (score >= 35) return 'Fair';
  return 'Poor';
};

/**
 * Get investment score color
 */
export const getInvestmentScoreColor = (score: number): string => {
  if (score >= 80) return '#10b981'; // Green
  if (score >= 65) return '#3b82f6'; // Blue
  if (score >= 50) return '#f59e0b'; // Amber
  if (score >= 35) return '#ef5350'; // Red
  return '#9e9e9e'; // Grey
};

// ============================================================================
// VALIDATION UTILITIES
// ============================================================================

/**
 * Validate email address
 */
export const isValidEmail = (email: string): boolean => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

/**
 * Validate phone number
 */
export const isValidPhoneNumber = (phone: string): boolean => {
  const phoneRegex = /^[\+]?[(]?[0-9]{1,4}[)]?[-\s\.]?[(]?[0-9]{1,4}[)]?[-\s\.]?[0-9]{1,9}$/;
  return phoneRegex.test(phone);
};

/**
 * Validate coordinates
 */
export const isValidCoordinates = (lat: number, lng: number): boolean => {
  return lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
};

/**
 * Validate property listing form
 */
export const validatePropertyListingForm = (
  data: Partial<types.PropertyListingFormData>
): { valid: boolean; errors: Record<string, string> } => {
  const errors: Record<string, string> = {};

  if (!data.title || data.title.trim().length < 5) {
    errors.title = 'Title must be at least 5 characters';
  }

  if (!data.description || data.description.trim().length < 20) {
    errors.description = 'Description must be at least 20 characters';
  }

  if (!data.country) errors.country = 'Country is required';
  if (!data.city) errors.city = 'City is required';
  if (!data.address) errors.address = 'Address is required';
  if (!data.propertyType) errors.propertyType = 'Property type is required';
  if (!data.listingType) errors.listingType = 'Listing type is required';

  if (!data.price || data.price <= 0) {
    errors.price = 'Price must be greater than 0';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
};

/**
 * Validate investment deal form
 */
export const validateInvestmentDealForm = (
  data: Partial<types.InvestmentDealFormData>
): { valid: boolean; errors: Record<string, string> } => {
  const errors: Record<string, string> = {};

  if (!data.purchasePrice || data.purchasePrice <= 0) {
    errors.purchasePrice = 'Purchase price must be greater than 0';
  }

  if (!data.marketValue || data.marketValue <= 0) {
    errors.marketValue = 'Market value must be greater than 0';
  }

  if (data.repairCost === undefined || data.repairCost < 0) {
    errors.repairCost = 'Repair cost cannot be negative';
  }

  if (data.expectedRoi === undefined || data.expectedRoi < 0) {
    errors.expectedRoi = 'Expected ROI cannot be negative';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
};

// ============================================================================
// FILTERING UTILITIES
// ============================================================================

/**
 * Filter properties by criteria
 */
export const filterProperties = (
  properties: types.Property[],
  filters: types.PropertySearchFilters
): types.Property[] => {
  return properties.filter((property) => {
    if (filters.country && property.country !== filters.country) return false;
    if (filters.city && property.city !== filters.city) return false;
    if (filters.priceMin && property.price < filters.priceMin) return false;
    if (filters.priceMax && property.price > filters.priceMax) return false;
    if (filters.propertyType && !filters.propertyType.includes(property.propertyType)) return false;
    if (filters.listingType && property.listingType !== filters.listingType) return false;
    if (filters.bedrooms && property.bedrooms !== filters.bedrooms) return false;
    if (filters.bathrooms && property.bathrooms !== filters.bathrooms) return false;
    if (filters.verifiedOnly && !property.verified) return false;
    if (filters.featuredOnly && !property.featured) return false;
    if (filters.isInvestmentDeal && !property.isInvestmentOpportunity) return false;

    return true;
  });
};

/**
 * Sort properties
 */
export const sortProperties = (
  properties: types.Property[],
  sortBy?: string
): types.Property[] => {
  const sorted = [...properties];

  switch (sortBy) {
    case 'price_asc':
      return sorted.sort((a, b) => a.price - b.price);
    case 'price_desc':
      return sorted.sort((a, b) => b.price - a.price);
    case 'views':
      return sorted.sort((a, b) => b.viewCount - a.viewCount);
    case 'newest':
      return sorted.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    default:
      return sorted;
  }
};

// ============================================================================
// STRING UTILITIES
// ============================================================================

/**
 * Truncate text to specified length
 */
export const truncateText = (text: string, length: number = 100): string => {
  return text.length > length ? `${text.substring(0, length)}...` : text;
};

/**
 * Capitalize first letter
 */
export const capitalizeFirstLetter = (text: string): string => {
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/**
 * Generate slug from text
 */
export const generateSlug = (text: string): string => {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
};

// ============================================================================
// ARRAY UTILITIES
// ============================================================================

/**
 * Group items by property
 */
export const groupBy = <T, K extends keyof T>(items: T[], key: K): Record<string, T[]> => {
  return items.reduce((acc, item) => {
    const groupKey = String(item[key]);
    if (!acc[groupKey]) acc[groupKey] = [];
    acc[groupKey].push(item);
    return acc;
  }, {} as Record<string, T[]>);
};

/**
 * Deduplicate array
 */
export const deduplicate = <T>(items: T[], key?: keyof T): T[] => {
  if (!key) return [...new Set(items)];

  const seen = new Set();
  return items.filter((item) => {
    const id = item[key];
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
};

// ============================================================================
// EXPORT UTILITIES
// ============================================================================

/**
 * Export data to CSV
 */
export const exportToCSV = (data: any[], filename: string = 'export.csv'): void => {
  if (data.length === 0) return;

  const headers = Object.keys(data[0]);
  const csvContent = [
    headers.join(','),
    ...data.map((row) =>
      headers.map((header) => {
        const value = row[header];
        return typeof value === 'string' && value.includes(',') ? `"${value}"` : value;
      }).join(',')
    ),
  ].join('\n');

  const element = document.createElement('a');
  element.setAttribute('href', `data:text/csv;charset=utf-8,${encodeURIComponent(csvContent)}`);
  element.setAttribute('download', filename);
  element.style.display = 'none';
  document.body.appendChild(element);
  element.click();
  document.body.removeChild(element);
};

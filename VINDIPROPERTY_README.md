# VindiProperty Module - Quick Reference

## 📋 Overview

VindiProperty is a comprehensive property deal sourcing and investment marketplace module for VindiStream. It provides:

- 🏠 Property listing and browsing
- 📊 Investment deal sourcing  
- 💰 ROI calculations and analysis
- 🎥 Property video integration
- 📡 Live property tours
- 🎯 AI-powered insights
- 👥 Multi-role user management
- 💳 Subscription and payment management

---

## 🗂️ Project Structure

```
vindiproperty/
├── Database Layer
│   └── supabase/migrations/0026_vindiproperty_tables.sql
│
├── Type Definitions
│   └── src/types/vindiproperty.ts (1000+ lines)
│
├── API Service
│   └── src/services/vindiproperty/
│       ├── api.ts (500+ lines - All endpoints)
│       └── utils.ts (700+ lines - Calculations & helpers)
│
├── State Management
│   └── src/contexts/VindiPropertyContext.tsx (400+ lines)
│
└── Components
    └── src/components/vindiproperty/
        ├── BrowseProperties.tsx ✓ (Complete)
        ├── CreateEditProperty.tsx ✓ (Complete)
        ├── BrowseInvestmentDeals.tsx ✓ (Complete)
        ├── PropertyDetail.tsx (To build)
        ├── DealDetail.tsx (To build)
        ├── InvestorDashboard.tsx (To build)
        ├── AgentDashboard.tsx (To build)
        ├── DealSourcerDashboard.tsx (To build)
        ├── AdminPanel.tsx (To build)
        └── VindiPropertyModule.tsx (Main entry point)
```

---

## 🚀 Quick Start

### 1. Setup Database

```sql
-- Run in Supabase SQL Editor
-- Copy entire 0026_vindiproperty_tables.sql migration

-- Create storage buckets
INSERT INTO storage.buckets (id, name, public) VALUES 
  ('property-images', 'property-images', true),
  ('property-videos', 'property-videos', false),
  ('property-documents', 'property-documents', false),
  ('property-livestream-recordings', 'property-livestream-recordings', false)
ON CONFLICT DO NOTHING;
```

### 2. Setup Context Provider

```tsx
// In App.tsx
import { VindiPropertyProvider } from '@/contexts/VindiPropertyContext';

function App() {
  return (
    <VindiPropertyProvider>
      {/* Your app content */}
    </VindiPropertyProvider>
  );
}
```

### 3. Use Components

```tsx
import BrowseProperties from '@/components/vindiproperty/BrowseProperties';
import CreateEditProperty from '@/components/vindiproperty/CreateEditProperty';
import BrowseInvestmentDeals from '@/components/vindiproperty/BrowseInvestmentDeals';

// In your page/layout
export default function PropertyPage() {
  return <BrowseProperties />;
}
```

---

## 📊 Database Schema

### Core Tables

| Table | Purpose | Key Fields |
|-------|---------|-----------|
| `properties` | Property listings | id, owner_id, title, price, country, city, status |
| `property_images` | Property images | id, property_id, image_url, display_order |
| `property_videos` | Property videos | id, property_id, video_url, video_type |
| `investment_deals` | Investment opportunities | id, property_id, deal_sourcer_id, expected_roi |
| `property_inquiries` | User inquiries | id, property_id, user_id, message, status |
| `saved_properties` | User favorites | id, user_id, property_id |
| `property_subscriptions` | User subscriptions | id, user_id, plan, status |
| `property_commissions` | Commission tracking | id, deal_id, agent_id, amount |
| `property_payments` | Payment records | id, user_id, amount, status |
| `user_roles` | User role management | id, user_id, role, verified |

---

## 🎯 User Roles

```
Property Owner
├── Create listings
├── Upload images/videos  
├── Edit listings
└── Receive inquiries

Property Agent
├── List client properties
├── Create deal packages
├── Manage investors
└── Schedule tours

Deal Sourcer
├── Add off-market deals
├── Submit opportunities
├── Attach analysis
└── Earn commissions

Investor
├── Browse deals
├── Save deals
├── Request contact
├── Buy subscriptions
└── Join auctions

Admin
├── Approve listings
├── Verify agents/sourcers
├── Manage commissions
├── Remove fraudulent items
└── Manage subscriptions
```

---

## 📝 Key Functions & Utilities

### Calculations
```typescript
calculateROI(purchasePrice, sellPrice, costs)
calculateRentalYield(monthlyRent, propertyValue)
calculateCapRate(netOperatingIncome, propertyValue)
calculateAmortization(principal, annualRate, yearsToPayoff)
calculateInvestmentScore(deal) // Returns 0-100 score
```

### Formatting
```typescript
formatCurrency(amount, currency)
formatPercentage(value, decimals)
formatPropertyType(type)
formatDealStatus(status)
formatRelativeTime(date)
```

### Validation
```typescript
validatePropertyListingForm(data)
validateInvestmentDealForm(data)
isValidEmail(email)
isValidCoordinates(lat, lng)
```

---

## 🔌 API Endpoints

### Properties
```
POST   /properties              Create property
GET    /properties              List properties with filters
GET    /properties/{id}         Get property details
PUT    /properties/{id}         Update property
DELETE /properties/{id}         Delete property
GET    /my-properties           Get user's properties
POST   /properties/{id}/images  Upload images
POST   /properties/{id}/videos  Upload video
```

### Investment Deals
```
POST   /investment-deals        Create deal
GET    /investment-deals        List deals with filters
GET    /investment-deals/{id}   Get deal details
PUT    /investment-deals/{id}   Update deal
GET    /my-investment-deals     Get user's deals
```

### Inquiries
```
POST   /property-inquiry                Create inquiry
GET    /properties/{id}/inquiries       Get property inquiries
GET    /my-inquiries                    Get user inquiries
POST   /inquiries/{id}/respond          Respond to inquiry
```

### Dashboards
```
GET    /investor-dashboard              Investor dashboard
GET    /agent-dashboard                 Agent dashboard
GET    /deal-sourcer-dashboard          Deal sourcer dashboard
GET    /admin-dashboard                 Admin dashboard
```

### AI
```
POST   /ai/generate-description         Generate property description
POST   /ai/generate-analysis            Generate investment analysis
POST   /ai/chat                         Chat with AI assistant
```

---

## 🎨 Component Props & Features

### BrowseProperties
- Displays grid of properties with cards
- Filters: country, city, price range, type, bedrooms, etc.
- Sort options: newest, price, views
- Save/favorite properties
- Contact button per property
- Pagination

### CreateEditProperty
- Title, description, location fields
- Property type and listing type selection
- Price and currency configuration
- Bedrooms, bathrooms, land/building size
- Amenities management
- Image and video uploads
- Investment opportunity flag
- Form validation

### BrowseInvestmentDeals
- Investment deal cards with scores (0-100)
- Metrics: purchase price, market value, ROI, yield
- Risk level badges (low/medium/high)
- Deal status filtering
- Expected profit display
- Watchlist functionality
- Pagination

---

## 🔒 Row Level Security (RLS)

All tables have RLS policies:

- Users can only see **verified** properties or their own
- Users can only manage their **own** data
- Admins can view **all** data
- Public read access for published properties/deals

---

## 📦 TypeScript Types

Over 50 TypeScript interfaces including:

```typescript
// Enums
PropertyTypeEnum
ListingTypeEnum
PropertyStatusEnum
UserRoleEnum
DealStatusEnum
SubscriptionPlanEnum

// Core Types
Property
PropertyImage
PropertyVideo
InvestmentDeal
PropertyInquiry
SavedProperty
PropertySubscription
PropertyCommission
PropertyPayment

// Dashboard Types
InvestorDashboard
AgentDashboard
DealSourcerDashboard
AdminDashboard

// Form Types
PropertyListingFormData
InvestmentDealFormData
```

---

## 🔄 State Management

The VindiPropertyContext provides:

```typescript
// Properties
properties, selectedProperty, loading, error
fetchProperties(), fetchPropertyById(), createProperty()

// Investment Deals
investmentDeals, selectedDeal, loading, error
fetchInvestmentDeals(), createInvestmentDeal()

// User Data
myProperties, myDeals, savedProperties, favoriteAgents
fetchUserData()

// Favorites
saveProperty(), addAgentFavorite(), addToWatchlist()

// Dashboards
investorDashboard, agentDashboard, dealSourcerDashboard
fetch[Role]Dashboard()

// Filters
filters, dealFilters, setFilters()
```

---

## 🎬 Video Integration

### Supported Video Types
- Walkthrough (property tour)
- Drone footage
- Virtual tour
- Construction updates
- Live open house

### Supported Formats
- MP4
- MOV
- WebM

### Storage
Videos stored in `property-videos` bucket (private by default)

---

## 💳 Subscription Plans

```
Free
├── Browse properties
├── Limited deal access
└── Basic inquiries

Investor
├── Early deal access
├── ROI calculator
└── Favorite agents

Pro Investor
├── All Investor benefits
├── AI reports
├── Exclusive properties
└── Live investor events

Enterprise
├── All Pro benefits
├── Custom solutions
├── Dedicated support
└── Priority access

Premium Listing
├── Featured badge
└── Higher visibility

Featured Listing
├── Top placement
├── Premium showcase
└── Analytics

Sponsored Listing
├── Paid placement
└── Targeted promotion
```

---

## 🚦 Feature Implementation Progress

### Phase 1: Core Foundation ✅
- [x] Database schema (50+ tables)
- [x] TypeScript types (1000+ LOC)
- [x] API service layer (500+ LOC)
- [x] Utility functions (700+ LOC)
- [x] State management context
- [x] Core components (3 complete)

### Phase 2: Components 🔄
- [x] BrowseProperties
- [x] CreateEditProperty
- [x] BrowseInvestmentDeals
- [ ] PropertyDetail
- [ ] DealDetail
- [ ] InvestorDashboard
- [ ] AgentDashboard
- [ ] DealSourcerDashboard
- [ ] AdminPanel

### Phase 3: Backend API ⏳
- [ ] FastAPI endpoints
- [ ] Database operations
- [ ] File uploads
- [ ] AI integration
- [ ] Payment processing
- [ ] Admin operations

### Phase 4: Features 📋
- [ ] Video uploads
- [ ] Live streaming
- [ ] AI features
- [ ] Payment integration
- [ ] Email notifications
- [ ] Admin dashboard
- [ ] Analytics

---

## 🛠️ Development Tips

### Debug Mode
```typescript
// In utils.ts
const DEBUG = process.env.VITE_DEBUG === 'true';

if (DEBUG) {
  console.log('VindiProperty Debug:', data);
}
```

### Performance Optimization
- Use React.memo for heavy components
- Implement pagination for large lists
- Use lazy loading for images
- Cache API responses
- Debounce search/filter inputs

### Error Handling
```typescript
try {
  const data = await fetchProperties();
} catch (error) {
  console.error('Error:', error);
  setError(error.message);
}
```

---

## 📞 Support Resources

- **Documentation**: See VINDIPROPERTY_IMPLEMENTATION_GUIDE.md
- **Database Schema**: supabase/migrations/0026_vindiproperty_tables.sql
- **Type Definitions**: src/types/vindiproperty.ts
- **Utilities**: src/services/vindiproperty/utils.ts

---

## 🎯 Next Steps

1. **Build remaining dashboard components** - Follow the component patterns in built components
2. **Create backend API** - Use FastAPI endpoints structure provided
3. **Add AI integration** - Connect to OpenAI for descriptions and analysis
4. **Implement video features** - Video upload and processing
5. **Add payment integration** - Stripe/payment gateway
6. **Create admin panel** - Verification and moderation tools
7. **Deploy to production** - Full testing and security review

---

**Module Status**: Core Foundation Complete ✅  
**Ready for**: Component Development & Backend Integration  
**Version**: 1.0.0  
**Last Updated**: 2026-06-15

import React, { useState, useEffect } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useAuth } from '@/contexts/AuthContext';
import { useLocation, useNavigate } from 'react-router-dom';
import Navbar from '@/components/mas/Navbar';
import HeroSection from '@/components/mas/HeroSection';
import BroadcasterDashboard from '@/components/mas/BroadcasterDashboard';
import PlayerDevelopment from '@/components/mas/PlayerDevelopment';
import AIEventPanel from '@/components/mas/AIEventPanel';
import ViewerPlayer from '@/components/mas/ViewerPlayer';
import AnalyticsDashboard from '@/components/mas/AnalyticsDashboard';
import AdminPanelEnhanced from '@/components/mas/AdminPanelEnhanced';
import AuthModal from '@/components/mas/AuthModal';
import Footer from '@/components/mas/Footer';
import ProtectedRoute from '@/components/mas/ProtectedRoute';
import MatchSchedule from '@/components/mas/MatchSchedule';
import AIHighlights from '@/components/mas/AIHighlights';
import GoLiveModal from '@/components/mas/GoLiveModal';
import LiveStreamsPage from '@/components/mas/LiveStreamsPage';
import TVChannels from '@/components/mas/TVChannels';
import RecordingsLibrary from '@/components/mas/RecordingsLibrary';
import ClipsGallery from '@/components/mas/ClipsGallery';
import PreviousStreamsPage from '@/components/mas/PreviousStreamsPage';
import ChannelViewer from '@/components/mas/ChannelViewer';
import TithesOfferings from '@/components/mas/TithesOfferings';
import InteractiveService from '@/components/mas/InteractiveService';
import PrayerRequests from '@/components/mas/PrayerRequests';
import SermonNotes from '@/components/mas/SermonNotes';
import MemberDirectory from '@/components/mas/MemberDirectory';
import DoList from '@/components/mas/DoList';
import VisionBoard from '@/components/mas/VisionBoard';
import AdManager from '@/components/mas/AdManager';
import EStore from '@/components/mas/EStore';
import CheckoutPage from '@/components/mas/CheckoutPage';
import GiveOnline from '@/components/mas/GiveOnline';
import EStoreAdmin from '@/components/mas/EStoreAdmin';
import MyOrders from '@/components/mas/MyOrders';
import StreamAnalytics from '@/components/mas/StreamAnalytics';
import NotificationCenter from '@/components/mas/NotificationCenter';
import SubscriptionModal from '@/components/moc/SubscriptionModal';
import MyChannels from '@/components/mas/MyChannels';
import AdAnalytics from '@/components/mas/AdAnalytics';
import AccountSettings from '@/components/mas/AccountSettings';
import EducationStudent from '@/components/mas/EducationStudent';
import EducationTeacher from '@/components/mas/EducationTeacher';
import EducationHub from '@/components/mas/EducationHub';
import TeacherAdminDashboard from '@/components/mas/TeacherAdminDashboard';
import AIAssistant from '@/components/mas/AIAssistant';
import AdminUsageDashboard from '@/components/mas/AdminUsageDashboard';
import AdminDonations from '@/components/mas/AdminDonations';
import StoreOffice from '@/components/mas/StoreOffice';
import HomeAdPopup from '@/components/mas/HomeAdPopup';
import AIMarketingDashboard from '@/components/mas/AIMarketingDashboard';
import MarketingStudio from '@/components/mas/MarketingStudio';
import MusicMaker from '@/components/mas/MusicMaker';
import AISellerHunterDashboard from '@/components/mas/AISellerHunterDashboard';
import VindiEducationWrapper from '@/components/VindiEducationWrapper';
import { initVisitorSessionTracking, setupAutoActionTracking, trackPageView } from '@/lib/site-visitor-tracking';
import { useBrandingSettings } from '@/lib/branding';
import NetworkStatusIndicator from '@/components/mas/NetworkStatusIndicator';

const AppLayout: React.FC = () => {
  const { currentView, setCurrentView, setActiveStreamId, setActiveClipId } = useAppContext();
  const { profile, user } = useAuth();
  const { branding } = useBrandingSettings();
  const location = useLocation();
  const navigate = useNavigate();
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);

  useEffect(() => {
    if (location.pathname === '/chat-room') {
      setCurrentView('interactive-service');
    }
  }, [location.pathname, setCurrentView]);

  useEffect(() => {
    const query = new URLSearchParams(location.search);
    const hasProductLink = /^\/products\/[^/]+\/?$/.test(location.pathname)
      || (query.get('view') === 'estore' && Boolean(query.get('product')));
    const streamId = location.pathname.match(/^\/watch\/([^/]+)\/?$/)?.[1];
    const clipId = query.get('clip');

    if (hasProductLink) setCurrentView('estore');
    if (streamId) {
      setActiveStreamId(streamId);
      setCurrentView('viewer');
    }
    if (clipId) {
      setActiveClipId(clipId);
      setCurrentView('clips');
    }
  }, [location.pathname, location.search, setActiveClipId, setActiveStreamId, setCurrentView]);

  useEffect(() => {
    if (currentView === 'vindi-edu' && !location.pathname.startsWith('/vindi-edu')) {
      navigate('/vindi-edu');
    } else if (location.pathname.startsWith('/vindi-edu') && currentView !== 'vindi-edu') {
      navigate('/', { replace: true });
    }
  }, [currentView, location.pathname, navigate]);

  // Open subscription modal when navigating to subscription view
  useEffect(() => {
    if (currentView === 'subscription') {
      setShowSubscriptionModal(true);
    }
  }, [currentView]);

  useEffect(() => {
    initVisitorSessionTracking(user?.id || null).catch(() => {});
    const cleanup = setupAutoActionTracking(() => user?.id || null);
    return cleanup;
  }, [user?.id]);

  useEffect(() => {
    trackPageView(currentView, user?.id || null).catch(() => {});
  }, [currentView, user?.id]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.title = `${branding.appName} - ${branding.tagline}`;
    }
  }, [branding.appName, branding.tagline]);

  const renderView = () => {
    switch (currentView) {
      case 'home':
      case 'subscription':
        return <HeroSection />;
      case 'live-streams':
        return <LiveStreamsPage />;
      case 'schedule':
        return <MatchSchedule />;
      case 'highlights':
        return <AIHighlights />;
      case 'channels':
      case 'tv-channels':
        return <TVChannels />;
      case 'recordings':
        return <RecordingsLibrary />;
      case 'clips':
        return <ClipsGallery />;
      case 'previous-streams':
        return (<ProtectedRoute requiredPlan="pro" featureName="Previous streams and highlight tools"><PreviousStreamsPage /></ProtectedRoute>);
      case 'channel-viewer':
        return <ChannelViewer />;
      case 'tithes':
        return <TithesOfferings />;
      case 'interactive-service':
        return <InteractiveService />;
      case 'prayer-requests':
        return <PrayerRequests />;
      case 'sermon-notes':
        return <SermonNotes />;
      case 'members':
        return <MemberDirectory />;
      case 'do-list':
        return (<ProtectedRoute><DoList /></ProtectedRoute>);
      case 'vision-board':
        return (<ProtectedRoute requiredPlan="pro" featureName="Vision Board"><VisionBoard /></ProtectedRoute>);
      case 'estore':
        return <EStore />;
      case 'checkout':
        return <CheckoutPage />;
      case 'give-online':
        return <GiveOnline />;
      case 'store-admin':
        return (<ProtectedRoute requiredRole="admin"><EStoreAdmin /></ProtectedRoute>);
      case 'my-orders':
        return (<ProtectedRoute><MyOrders /></ProtectedRoute>);
      case 'ad-manager':
        return (<ProtectedRoute requiredRole="admin"><AdManager /></ProtectedRoute>);
      case 'my-channels':
        return (<ProtectedRoute requiredPlan="pro" featureName="My Channels"><MyChannels /></ProtectedRoute>);
      case 'ad-analytics':
        return (<ProtectedRoute requiredRole="admin" requiredPlan="enterprise" featureName="Ad Analytics"><AdAnalytics /></ProtectedRoute>);
      case 'account-settings':
        return (<ProtectedRoute><AccountSettings /></ProtectedRoute>);
      case 'store-office':
        return (<ProtectedRoute><StoreOffice /></ProtectedRoute>);
      case 'dashboard':
        return (
          <ProtectedRoute>
            {profile?.role === 'admin' ? <AdminPanelEnhanced /> : <BroadcasterDashboard />}
          </ProtectedRoute>
        );
      case 'player-development':
        return (
          <ProtectedRoute>
            <PlayerDevelopment />
          </ProtectedRoute>
        );
      case 'education-student':
        return (
          <ProtectedRoute>
            <EducationStudent />
          </ProtectedRoute>
        );
      case 'education-teacher':
        return (
          <ProtectedRoute>
            <EducationTeacher />
          </ProtectedRoute>
        );
      case 'teacher-admin':
        return (
          <ProtectedRoute requiredRole="teacher">
            <TeacherAdminDashboard />
          </ProtectedRoute>
        );
      case 'ai-assistant':
        return (
          <ProtectedRoute>
            <AIAssistant />
          </ProtectedRoute>
        );
      case 'admin-usage':
        return <AdminUsageDashboard />;
      case 'events':
        return (<ProtectedRoute><AIEventPanel /></ProtectedRoute>);
      case 'viewer':
        return <ViewerPlayer />;
      case 'analytics':
        return (<ProtectedRoute requiredRole="admin" requiredPlan="pro" featureName="Analytics Dashboard"><AnalyticsDashboard /></ProtectedRoute>);
      case 'stream-analytics':
        return (<ProtectedRoute requiredRole="admin" requiredPlan="enterprise" featureName="Stream Analytics"><StreamAnalytics /></ProtectedRoute>);
      case 'ads':
        return (<ProtectedRoute requiredPlan="pro" featureName="Ad Manager"><AdManager /></ProtectedRoute>);
      case 'notifications':
        return (<ProtectedRoute><NotificationCenter /></ProtectedRoute>);
      case 'admin':
      case 'admin-dashboard':
        return (<ProtectedRoute requiredRole="admin"><AdminPanelEnhanced initialTab="dashboard" /></ProtectedRoute>);
      case 'admin-education':
        return (<ProtectedRoute requiredRole="admin"><AdminPanelEnhanced initialTab="education" /></ProtectedRoute>);
      case 'admin-ad-usage':
        return (<ProtectedRoute requiredRole="admin"><AdminPanelEnhanced initialTab="ad-usage" /></ProtectedRoute>);
      case 'admin-users':
        return (<ProtectedRoute requiredRole="admin"><AdminPanelEnhanced initialTab="users" /></ProtectedRoute>);
      case 'admin-subscriptions':
        return (<ProtectedRoute requiredRole="admin"><AdminPanelEnhanced initialTab="subscriptions" /></ProtectedRoute>);
      case 'admin-stores':
        return (<ProtectedRoute requiredRole="admin"><AdminPanelEnhanced initialTab="stores" /></ProtectedRoute>);
      case 'admin-channels':
        return (<ProtectedRoute requiredRole="admin"><AdminPanelEnhanced initialTab="channels" /></ProtectedRoute>);
      case 'admin-rooms':
        return (<ProtectedRoute requiredRole="admin"><AdminPanelEnhanced initialTab="rooms" /></ProtectedRoute>);
      case 'admin-orders':
        return (<ProtectedRoute requiredRole="admin"><AdminPanelEnhanced initialTab="orders" /></ProtectedRoute>);
      case 'admin-payments':
        return (<ProtectedRoute requiredRole="admin"><AdminPanelEnhanced initialTab="payments" /></ProtectedRoute>);
      case 'admin-donations':
        return (<ProtectedRoute requiredRole="admin"><AdminDonations /></ProtectedRoute>);
      case 'admin-billing':
        return (<ProtectedRoute requiredRole="admin"><AdminPanelEnhanced initialTab="billing" /></ProtectedRoute>);
      case 'admin-branding':
        return (<ProtectedRoute requiredRole="admin"><AdminPanelEnhanced initialTab="branding" /></ProtectedRoute>);
      case 'admin-privacy-policy':
        return (<ProtectedRoute requiredRole="admin"><AdminPanelEnhanced initialTab="privacy-policy" /></ProtectedRoute>);
      case 'admin-security':
        return (<ProtectedRoute requiredRole="admin"><AdminPanelEnhanced initialTab="security" /></ProtectedRoute>);
      case 'ai-marketing':
        return (<ProtectedRoute><MarketingStudio /></ProtectedRoute>);
      case 'ai-marketing-agent':
        return (<ProtectedRoute requiredRole="admin"><AIMarketingDashboard /></ProtectedRoute>);
      case 'music-maker':
        return (<ProtectedRoute requiredRole="admin"><MusicMaker /></ProtectedRoute>);
      case 'ai-seller-hunter':
        return (<ProtectedRoute requiredRole="admin"><AISellerHunterDashboard /></ProtectedRoute>);
      
      // VindiProperty Routes
      case 'vindi-property':
        return (
          <ProtectedRoute>
            <BrowseProperties />
          </ProtectedRoute>
        );
      case 'properties-list':
        return (
          <ProtectedRoute>
            <BrowseProperties />
          </ProtectedRoute>
        );
      case 'property-details':
        return (
          <ProtectedRoute>
            <PropertyDetail />
          </ProtectedRoute>
        );
      case 'agent-profiles':
        return (
          <ProtectedRoute>
            <AgentDashboard />
          </ProtectedRoute>
        );
      case 'investment-deals':
        return (
          <ProtectedRoute>
            <BrowseInvestmentDeals />
          </ProtectedRoute>
        );
      case 'my-favorites':
        return (
          <ProtectedRoute>
            <InvestorDashboard />
          </ProtectedRoute>
        );
      case 'watchlist':
        return (
          <ProtectedRoute>
            <InvestorDashboard />
          </ProtectedRoute>
        );
      case 'property-admin':
        return (
          <ProtectedRoute requiredRole="admin">
            <AdminPanel />
          </ProtectedRoute>
        );
      
      // Legacy VindiProperty Routes (for backwards compatibility)
      case 'browse-properties':
        return <BrowseProperties />;
      case 'create-property':
        return (<ProtectedRoute><CreateEditProperty /></ProtectedRoute>);
      case 'edit-property':
        return (<ProtectedRoute><CreateEditProperty /></ProtectedRoute>);
      case 'property-detail':
        return <PropertyDetail />;
      case 'browse-deals':
        return <BrowseInvestmentDeals />;
      case 'deal-detail':
        return <DealDetail />;
      case 'investor-dashboard':
        return (<ProtectedRoute><InvestorDashboard /></ProtectedRoute>);
      case 'agent-dashboard':
        return (<ProtectedRoute><AgentDashboard /></ProtectedRoute>);
      case 'deal-sourcer-dashboard':
        return (<ProtectedRoute><DealSourcerDashboard /></ProtectedRoute>);
      
      // VindiEducation
      case 'vindi-edu':
        return <VindiEducationWrapper />;
      
      // VindiProperty
      case 'vindi-property':
        return <VindiPropertyWrapper />;
      
      default:
        return <HeroSection />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-950 text-white">
      <NetworkStatusIndicator />
      <Navbar />
      <AuthModal />
      <GoLiveModal />
      <SubscriptionModal isOpen={showSubscriptionModal} onClose={() => setShowSubscriptionModal(false)} />
      <HomeAdPopup />
      <main>{renderView()}</main>
      {currentView !== 'estore' && currentView !== 'interactive-service' && <Footer />}
    </div>
  );
};

export default AppLayout;

import React, { useState, useEffect } from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useAuth } from '@/contexts/AuthContext';
import { useBrandingSettings } from '@/lib/branding';
import {
  Play, Radio, Zap, Eye, ArrowRight, Tv, Camera,
  Globe, ChevronRight, Users, Heart, Video, BookOpen, Monitor,
  GraduationCap, Store, CreditCard
} from 'lucide-react';

const stats = [
  { label: 'Live Services', value: '247', icon: <Radio className="w-5 h-5" /> },
  { label: 'Active Viewers', value: '15.6K', icon: <Eye className="w-5 h-5" /> },
  { label: 'Services Hosted', value: '8,940', icon: <Video className="w-5 h-5" /> },
  { label: 'Revenue Processed', value: '$124K', icon: <Heart className="w-5 h-5" /> },
];

const features = [
  { icon: <Camera className="w-6 h-6" />, title: 'Multi-Camera Streaming', desc: 'Stream from phone, webcam, or professional cameras for your business events' },
  { icon: <Video className="w-6 h-6" />, title: 'Chat Room', desc: 'Host Zoom-like interactive sessions where your global audience can join and participate' },
  { icon: <BookOpen className="w-6 h-6" />, title: 'Ads Overlays', desc: 'Display ad overlays, sponsor promos, and announcements during live streams' },
  { icon: <Globe className="w-6 h-6" />, title: 'Global Reach', desc: 'HLS adaptive streaming to reach your global audience worldwide, anywhere' },
  { icon: <Heart className="w-6 h-6" />, title: 'Payments & Billing', desc: 'Integrated payments via Mukuru, MTN MoMo, PayPal, and VindiPay for easy checkout and billing' },
  { icon: <Monitor className="w-6 h-6" />, title: 'TV Channels', desc: 'Create dedicated channels for business events, webinars, and product sessions' },
  { icon: <GraduationCap className="w-6 h-6" />, title: 'VindiEdu', desc: 'Power online classes, school management, and digital learning experiences for educators and institutions.' },
  { icon: <CreditCard className="w-6 h-6" />, title: 'VindiPay', desc: 'Offer secure payment gateway support for school fees, subscriptions, store purchases, and event access.' },
];

const showcaseItems = [
  {
    title: 'Online Classes',
    description: 'Create engaging virtual classrooms for students, teachers, and training sessions with VindiEdu.',
    image: 'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=900&q=80',
    accent: 'from-blue-500/20 to-cyan-500/10',
  },
  {
    title: 'Online Store',
    description: 'Sell products, memberships, or digital services while keeping your audience connected in one place.',
    image: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?auto=format&fit=crop&w=900&q=80',
    accent: 'from-emerald-500/20 to-teal-500/10',
  },
  {
    title: 'Live Streaming',
    description: 'Broadcast services, launches, classes, and events to a global audience with high-quality streaming.',
    image: 'https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=900&q=80',
    accent: 'from-purple-500/20 to-fuchsia-500/10',
  },
];

const liveServices = [
  { title: 'Quarterly Business Town Hall', type: 'Town Hall', viewers: '2.4K', status: 'live' },
  { title: 'New Product Launch', type: 'Product Launch', viewers: '1.8K', status: 'live' },
  { title: 'Customer Success Webinar', type: 'Webinar', viewers: '890', status: 'live' },
  { title: 'Weekly Leadership Sync', type: 'Team Meeting', viewers: '—', status: 'upcoming' },
];

const HeroSection: React.FC = () => {
  const { setCurrentView, setShowGoLiveModal, setShowAuthModal } = useAppContext();
  const { isAuthenticated } = useAuth();
  const { branding } = useBrandingSettings();
  const [activeService, setActiveService] = useState(0);
  const [viewerTick, setViewerTick] = useState(15632);

  useEffect(() => {
    const interval = setInterval(() => {
      setViewerTick(prev => prev + Math.floor(Math.random() * 10) - 3);
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  const handleGoLive = () => {
    if (!isAuthenticated) {
      setShowAuthModal(true);
      return;
    }
    setShowGoLiveModal(true);
  };

  const handleWatchLive = () => {
    setCurrentView('channels');
  };

  return (
    <div className="relative min-h-screen bg-gray-950 overflow-hidden">
      {/* Background Effects */}
      <div className="absolute inset-0">
        <div className="absolute top-0 left-1/4 w-[600px] h-[600px] bg-purple-500/10 rounded-full blur-[150px]" />
        <div className="absolute bottom-0 right-1/4 w-[500px] h-[500px] bg-indigo-600/10 rounded-full blur-[150px]" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-amber-500/5 rounded-full blur-[200px]" />
        <div className="absolute inset-0 bg-[linear-gradient(rgba(168,85,247,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(168,85,247,0.03)_1px,transparent_1px)] bg-[size:60px_60px]" />
      </div>

      {/* Hero Content */}
      <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-28 pb-16">
        <div className="grid lg:grid-cols-2 gap-12 items-center">
          {/* Left Column */}
          <div className="space-y-8">
            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-purple-500/10 border border-purple-500/20">
              <span className="w-2 h-2 bg-purple-400 rounded-full animate-pulse" />
              <span className="text-sm text-purple-400 font-medium">{branding.tagline}</span>
            </div>

            <h1 className="text-5xl sm:text-6xl lg:text-7xl font-bold leading-[1.05]">
              <span className="text-white">Global</span>
              <br />
              <span className="bg-gradient-to-r from-cyan-300 via-emerald-300 to-amber-300 bg-clip-text text-transparent">Marketplace.</span>
              <br />
              <span className="text-white">One platform.</span>
            </h1>

            <p className="text-lg text-gray-400 max-w-lg leading-relaxed">
              {branding.appName} brings live streaming, live chat rooms, school management, online stores, and an AI-powered marketing studio together for businesses and organizations to manage and run configurable autonomous marketing.
            </p>

            <div className="flex flex-wrap gap-4">
              <button
                onClick={handleGoLive}
                className="group flex items-center gap-3 px-8 py-4 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold text-lg hover:shadow-2xl hover:shadow-purple-500/25 transition-all duration-300 hover:-translate-y-0.5"
              >
                <Radio className="w-5 h-5" />
                Go Live Now
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </button>
              <button
                onClick={handleWatchLive}
                className="flex items-center gap-3 px-8 py-4 rounded-xl bg-white/5 border border-white/10 text-white font-semibold text-lg hover:bg-white/10 hover:border-white/20 transition-all duration-300"
              >
                <Play className="w-5 h-5" />
                Watch Services
              </button>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4">
              {stats.map((stat, i) => (
                <div key={i} className="text-center p-3 rounded-xl bg-white/[0.03] border border-white/[0.06]">
                  <div className="flex justify-center mb-2 text-purple-400">{stat.icon}</div>
                  <div className="text-xl font-bold text-white">{stat.value}</div>
                  <div className="text-xs text-gray-500">{stat.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Column - Live Services Preview */}
          <div className="relative">
            <div className="relative rounded-2xl bg-gray-900/80 border border-gray-800/50 backdrop-blur-xl overflow-hidden shadow-2xl">
              {/* Header */}
              <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800/50">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                  <span className="text-sm font-semibold text-white">Live Services</span>
                </div>
                <button
                  onClick={handleWatchLive}
                  className="text-xs text-purple-400 hover:text-purple-300 transition-colors flex items-center gap-1"
                >
                  View All <ChevronRight className="w-3 h-3" />
                </button>
              </div>

              {/* Service Display */}
              <div className="relative aspect-video bg-gradient-to-br from-purple-900/40 via-gray-900 to-indigo-900/40 flex items-center justify-center cursor-pointer" onClick={handleWatchLive}>
                <div className="text-center space-y-4">
                  <div className="w-20 h-20 rounded-full bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center mx-auto">
                    <BookOpen className="w-8 h-8 text-white" />
                  </div>
                  <div>
                    <div className="text-xl font-bold text-white">{liveServices[activeService].title}</div>
                    <div className="text-sm text-gray-400 mt-1">{liveServices[activeService].type}</div>
                  </div>
                  {liveServices[activeService].status === 'live' && (
                    <div className="flex items-center justify-center gap-3">
                      <span className="flex items-center gap-1 text-sm text-red-400">
                        <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" />
                        LIVE
                      </span>
                      <span className="text-sm text-gray-400">{liveServices[activeService].viewers} watching</span>
                    </div>
                  )}
                </div>

                {/* Overlays */}
                <div className="absolute top-3 right-3 flex flex-col gap-2">
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-purple-500/20 border border-purple-500/30 backdrop-blur-sm">
                    <BookOpen className="w-3.5 h-3.5 text-purple-400" />
                    <span className="text-xs font-medium text-purple-400">Scripture</span>
                  </div>
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-500/30 backdrop-blur-sm">
                    <Eye className="w-3.5 h-3.5 text-amber-400" />
                    <span className="text-xs font-medium text-amber-400">{liveServices[activeService].viewers}</span>
                  </div>
                </div>

                <div className="absolute bottom-3 left-3 flex items-center gap-2 px-3 py-1.5 rounded-lg bg-black/50 backdrop-blur-sm">
                  <Camera className="w-3.5 h-3.5 text-gray-400" />
                  <span className="text-xs text-gray-400">Multi-Camera</span>
                </div>

                <div className="absolute inset-0 flex items-center justify-center bg-black/0 hover:bg-black/20 transition-all">
                  <div className="w-14 h-14 rounded-full bg-white/10 backdrop-blur-sm flex items-center justify-center opacity-0 hover:opacity-100 transition-all border border-white/20">
                    <Play className="w-6 h-6 text-white ml-0.5" />
                  </div>
                </div>
              </div>

              {/* Service List */}
              <div className="divide-y divide-gray-800/50">
                {liveServices.map((service, i) => (
                  <button
                    key={i}
                    onClick={() => setActiveService(i)}
                    className={`w-full flex items-center justify-between px-5 py-3 transition-all ${
                      activeService === i ? 'bg-purple-500/5' : 'hover:bg-white/[0.02]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {service.status === 'live' ? (
                        <span className="w-2 h-2 bg-red-500 rounded-full animate-pulse" />
                      ) : (
                        <span className="w-2 h-2 bg-gray-600 rounded-full" />
                      )}
                      <div className="text-left">
                        <div className="text-sm font-medium text-white">{service.title}</div>
                        <div className="text-xs text-gray-500">{service.type}</div>
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      {service.status === 'live' && (
                        <span className="text-xs text-gray-500">{service.viewers}</span>
                      )}
                      <ChevronRight className={`w-4 h-4 transition-colors ${activeService === i ? 'text-purple-400' : 'text-gray-600'}`} />
                    </div>
                  </button>
                ))}
              </div>
            </div>

            {/* Floating badges */}
            <div className="absolute -top-4 -left-4 px-4 py-2 rounded-xl bg-gradient-to-r from-purple-500/20 to-indigo-600/20 border border-purple-500/30 backdrop-blur-sm">
              <div className="flex items-center gap-2">
                <Heart className="w-4 h-4 text-purple-400" />
                <span className="text-sm font-semibold text-purple-400">Collect Payments</span>
              </div>
            </div>
            <div className="absolute -bottom-4 -right-4 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-500/20 to-orange-600/20 border border-amber-500/30 backdrop-blur-sm">
              <div className="flex items-center gap-2">
                <Globe className="w-4 h-4 text-amber-400" />
                <span className="text-sm font-semibold text-amber-400">Worldwide</span>
              </div>
            </div>
          </div>
        </div>

        {/* Showcase Grid */}
        <div className="mt-24">
          <div className="text-center mb-10">
            <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">Built for Digital Schools, Stores, and Live Experiences</h2>
            <p className="text-gray-400 max-w-3xl mx-auto">VindiStream brings together online classes, ecommerce, and live events so your audience can learn, shop, and engage in one place.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {showcaseItems.map((item, i) => (
              <div key={i} className="overflow-hidden rounded-2xl border border-gray-800/70 bg-gray-900/60 backdrop-blur-sm">
                <img src={item.image} alt={item.title} className="h-48 w-full object-cover" />
                <div className={`h-1 w-full bg-gradient-to-r ${item.accent}`} />
                <div className="p-6">
                  <h3 className="text-xl font-semibold text-white mb-2">{item.title}</h3>
                  <p className="text-sm text-gray-400 leading-relaxed">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Features Grid */}
        <div className="mt-24">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">Everything You Need for your Business</h2>
            <p className="text-gray-400 max-w-2xl mx-auto">From camera to audience, {branding.appName} handles live streaming, engagement, and monetization with powerful tools built in.</p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <span className="rounded-full border border-purple-500/20 bg-purple-500/10 px-3 py-1 text-sm text-purple-300">VindiEdu for online classes</span>
              <span className="rounded-full border border-cyan-500/20 bg-cyan-500/10 px-3 py-1 text-sm text-cyan-300">VindiPay for secure payments</span>
              <span className="rounded-full border border-amber-500/20 bg-amber-500/10 px-3 py-1 text-sm text-amber-300">Live streaming + online store</span>
            </div>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {features.map((feat, i) => (
              <div
                key={i}
                className="group p-6 rounded-2xl bg-gray-900/50 border border-gray-800/50 hover:border-purple-500/30 hover:bg-gray-900/80 transition-all duration-300 cursor-pointer"
              >
                <div className="w-12 h-12 rounded-xl bg-purple-500/10 flex items-center justify-center text-purple-400 mb-4 group-hover:bg-purple-500/20 transition-colors">
                  {feat.icon}
                </div>
                <h3 className="text-lg font-semibold text-white mb-2">{feat.title}</h3>
                <p className="text-sm text-gray-400 leading-relaxed">{feat.desc}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Camera Sources */}
        <div className="mt-24">
          <div className="text-center mb-12">
            <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">Stream From Any Camera</h2>
            <p className="text-gray-400">Connect your preferred camera source and go live in seconds</p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {[
              { icon: <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="5" y="2" width="14" height="20" rx="3"/><circle cx="12" cy="18" r="1"/></svg>, title: 'Mobile Phone', desc: 'Stream via WebRTC from iPhone or Android. Switch front/back cameras instantly.', protocol: 'WebRTC', devices: ['iPhone 15 Pro', 'Samsung Galaxy S24', 'Google Pixel 8'] },
              { icon: <svg xmlns="http://www.w3.org/2000/svg" className="w-8 h-8" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>, title: 'Laptop Webcam', desc: 'Use your built-in or external webcam. Full HD support with device selection.', protocol: 'WebRTC', devices: ['Logitech C920 HD', 'Logitech Brio 4K', 'Built-in Webcam'] },
              { icon: <Camera className="w-8 h-8" />, title: 'External Camera', desc: 'Professional cameras via RTMP/SRT. Perfect for multi-camera production setups.', protocol: 'RTMP / SRT', devices: ['PTZ Camera', 'GoPro Hero 12', 'Sony Alpha'] },
            ].map((cam, i) => (
              <button
                key={i}
                onClick={handleGoLive}
                className="group text-left p-8 rounded-2xl bg-gradient-to-b from-gray-900/80 to-gray-900/40 border border-gray-800/50 hover:border-purple-500/40 transition-all duration-300 hover:-translate-y-1"
              >
                <div className="text-purple-400 mb-6">{cam.icon}</div>
                <h3 className="text-xl font-bold text-white mb-2">{cam.title}</h3>
                <p className="text-sm text-gray-400 mb-4">{cam.desc}</p>
                <div className="flex items-center gap-2 mb-4">
                  <span className="px-2 py-1 rounded text-xs font-mono bg-purple-500/10 text-purple-400 border border-purple-500/20">{cam.protocol}</span>
                </div>
                <div className="space-y-1">
                  {cam.devices.map((d, j) => (
                    <div key={j} className="text-xs text-gray-500 flex items-center gap-2">
                      <span className="w-1 h-1 bg-gray-600 rounded-full" />
                      {d}
                    </div>
                  ))}
                </div>
                <div className="mt-6 flex items-center gap-2 text-sm text-purple-400 font-medium group-hover:gap-3 transition-all">
                  Start Streaming <ArrowRight className="w-4 h-4" />
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

export default HeroSection;

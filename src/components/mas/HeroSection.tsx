import React from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useBrandingSettings } from '@/lib/branding';
import {
  Play, Radio, ArrowRight, Camera, Globe,
  Heart, Video, BookOpen, Monitor, GraduationCap,
  CreditCard, ShoppingBag, MessageCircle, ShieldCheck, Zap, Users
} from 'lucide-react';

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
    title: 'Marketplace',
    view: 'estore' as const,
    icon: <ShoppingBag className="h-5 w-5" />,
    image: 'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=1200&q=85',
  },
  {
    title: 'Live Streaming',
    view: 'tv-channels' as const,
    icon: <Radio className="h-5 w-5" />,
    image: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1200&q=85',
  },
  {
    title: 'Live Chat',
    view: 'interactive-service' as const,
    icon: <MessageCircle className="h-5 w-5" />,
    image: 'https://images.unsplash.com/photo-1521737711867-e3b97375f902?auto=format&fit=crop&w=1200&q=85',
  },
];

const educationPreviewImage = 'https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=900&q=85';

const landingBenefits = [
  { icon: <ShoppingBag className="h-5 w-5" />, mobileIcon: <ShoppingBag className="h-12 w-12" />, mobileIconStyle: 'text-violet-700', mobileIconBackground: 'bg-transparent', label: 'Shop Amazing Products', title: 'Online Marketplace', color: 'bg-cyan-100 text-cyan-700', view: 'estore' as const },
  { icon: <MessageCircle className="h-5 w-5" />, mobileIcon: <MessageCircle className="h-12 w-12" />, mobileIconStyle: 'text-blue-600', mobileIconBackground: 'bg-transparent', label: 'Chat Live with People', title: 'Live Chat', color: 'bg-teal-100 text-teal-700', view: 'interactive-service' as const },
  { icon: <Play className="h-5 w-5" />, mobileIcon: <Play className="h-8 w-8 fill-current" />, mobileIconStyle: 'text-white', mobileIconBackground: 'bg-red-500 shadow-lg shadow-red-200', label: 'Stream Your Favourite Content', title: 'Streaming', color: 'bg-violet-100 text-violet-700', view: 'live-streams' as const },
  { icon: <GraduationCap className="h-5 w-5" />, mobileIcon: <GraduationCap className="h-12 w-12" />, mobileIconStyle: 'text-blue-950', mobileIconBackground: 'bg-transparent', label: 'Learn New Skills Online', title: 'Online Education', color: 'bg-indigo-100 text-indigo-700', view: 'vindi-edu' as const },
];

const HeroSection: React.FC = () => {
  const { setCurrentView } = useAppContext();
  const { branding } = useBrandingSettings();

  return (
    <div className="relative min-h-screen overflow-hidden bg-[#f7f8ff] lg:bg-gray-950">
      <section className="relative isolate flex min-h-[calc(100svh-4rem)] flex-col overflow-hidden bg-[#f7f8ff] text-[#10194c] lg:hidden">
        <div aria-hidden="true" className="pointer-events-none absolute -left-28 -top-48 h-64 w-64 rounded-full bg-blue-700" />
        <div aria-hidden="true" className="pointer-events-none absolute -right-36 top-28 h-[30rem] w-[30rem] rounded-full bg-indigo-100/70 blur-3xl" />

        <div className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col items-center px-5 pb-36 pt-20 text-center">
          <h1 className="text-[2.55rem] font-black leading-[0.94] tracking-[-0.045em] text-[#0b174b]">
            Your Complete
            <span className="mt-1 block bg-gradient-to-r from-violet-700 to-purple-700 bg-clip-text text-transparent">Digital World</span>
          </h1>
          <p className="mt-4 max-w-sm text-[1.05rem] font-medium leading-snug text-slate-600">
            An all-in-one platform for shopping, communication, entertainment and education.
          </p>
          <span aria-hidden="true" className="my-4 h-1.5 w-20 rounded-full bg-violet-700" />

          <div className="grid w-full grid-cols-2 gap-3.5">
            {landingBenefits.map(benefit => (
              <button
                key={benefit.title}
                type="button"
                onClick={() => setCurrentView(benefit.view)}
                className="flex min-h-[120px] flex-col items-center justify-center rounded-[1.6rem] border border-indigo-100/90 bg-white/85 px-2 py-3 shadow-[0_12px_24px_rgba(47,77,184,0.14)] transition hover:-translate-y-0.5 hover:shadow-[0_16px_30px_rgba(47,77,184,0.2)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-600 focus-visible:ring-offset-2"
              >
                <span className={`mb-1 flex h-14 w-14 items-center justify-center rounded-full ${benefit.mobileIconBackground} ${benefit.mobileIconStyle}`}>
                  {benefit.mobileIcon}
                </span>
                <span className="max-w-[9rem] text-[0.98rem] font-extrabold leading-tight text-[#10194c]">{benefit.title}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setCurrentView('estore')}
            className="group mt-5 inline-flex w-full max-w-[320px] items-center justify-center gap-3 rounded-full bg-gradient-to-r from-violet-700 via-purple-700 to-blue-800 px-6 py-3.5 text-xl font-extrabold text-white shadow-[0_12px_24px_rgba(72,34,205,0.3)] transition hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-700 focus-visible:ring-offset-2"
          >
            Get Started
            <ArrowRight className="h-6 w-6 transition-transform group-hover:translate-x-1" />
          </button>
        </div>

        <div className="absolute inset-x-0 bottom-0 z-10 h-32 text-center text-white">
          <svg className="absolute inset-0 h-full w-full" viewBox="0 0 390 150" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 52 C65 20 105 27 160 55 C245 98 317 80 390 22 V150 H0 Z" fill="#4d1bd1" />
            <path d="M0 69 C72 37 114 50 177 79 C257 116 326 86 390 44 V150 H0 Z" fill="#071b78" />
          </svg>
          <div className="absolute inset-x-0 bottom-4 px-3">
            <p className="text-sm font-semibold tracking-wide sm:text-base">Shop Smarter. Learn More. Connect Better.</p>
            <p className="mt-2 text-xs text-white/85">Powered by <span className="font-bold text-white">{branding.appName}</span></p>
          </div>
        </div>
      </section>

      <section className="relative isolate overflow-hidden bg-[#f7f8ff] text-[#11184b] hidden lg:block">
        <div className="pointer-events-none absolute -right-40 -top-48 h-[600px] w-[600px] rounded-full bg-indigo-200/50 blur-[120px]" />
        <div className="pointer-events-none absolute -bottom-56 left-1/4 h-[500px] w-[500px] rounded-full bg-amber-100/70 blur-[120px]" />

        <div className="relative z-10 mx-auto grid max-w-[1600px] gap-8 px-4 pb-8 pt-8 sm:px-8 sm:pb-10 lg:grid-cols-[minmax(320px,0.78fr)_minmax(0,1.3fr)] lg:items-center lg:gap-6 lg:px-10 lg:py-10">
          <div className="flex flex-col items-start">
            <h1 className="max-w-xl text-[2.65rem] font-black leading-[0.98] tracking-[-0.045em] text-[#11184b] sm:text-5xl lg:text-[3.55rem] xl:text-6xl">
              Your Complete
              <span className="mt-1 block bg-gradient-to-r from-indigo-800 via-violet-700 to-purple-600 bg-clip-text text-transparent">Digital World</span>
            </h1>
            <p className="mt-5 max-w-lg text-base font-semibold leading-relaxed text-slate-700 sm:text-lg">
              An online marketplace, live chat, streaming and online education — all in one platform.
            </p>

            <ul className="mt-5 space-y-2.5">
              {landingBenefits.map(benefit => (
                <li key={benefit.label}>
                  <button
                    type="button"
                    onClick={() => setCurrentView(benefit.view)}
                    className="flex items-center gap-3 rounded-lg text-left text-sm font-semibold text-slate-800 transition hover:text-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-2 sm:text-base"
                  >
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${benefit.color}`}>{benefit.icon}</span>
                    {benefit.label}
                  </button>
                </li>
              ))}
            </ul>

            <button
              type="button"
              onClick={() => setCurrentView('estore')}
              className="group mt-6 inline-flex items-center gap-3 rounded-full bg-gradient-to-r from-indigo-700 to-violet-600 px-7 py-3.5 text-base font-bold text-white shadow-lg shadow-indigo-300/50 transition hover:-translate-y-0.5 hover:shadow-xl"
            >
              Start Exploring
              <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
            </button>
            <p className="mt-3 text-xs font-medium text-slate-600">Shop smarter. Learn more. Connect better.</p>
          </div>

          <div className="relative mx-auto h-[450px] w-full max-w-[850px] sm:h-[540px] lg:h-[610px]">
            <div className="absolute inset-x-0 top-0 grid h-[62%] grid-cols-3 gap-2.5 sm:gap-3">
              {showcaseItems.map((item, index) => (
                <button key={item.title} type="button" onClick={() => setCurrentView(item.view)} aria-label={`Explore ${item.title}`}
                  className={`group relative overflow-hidden rounded-2xl bg-slate-200 text-left shadow-lg transition hover:-translate-y-1 sm:rounded-3xl ${index === 1 ? 'translate-y-3' : ''}`}>
                  <img src={item.image} alt={`${item.title} on VindiStream`} className="h-full w-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-slate-950/10" />
                  <div className="absolute bottom-2 left-2 flex items-center gap-1 rounded-full border border-white/30 bg-slate-950/35 px-2 py-1 text-[9px] font-bold text-white backdrop-blur-sm sm:bottom-3 sm:left-3 sm:gap-1.5 sm:px-2.5 sm:text-[11px]">
                    {item.icon}{item.title}
                  </div>
                </button>
              ))}
            </div>

            <div className="absolute right-2 top-2 z-10 inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1.5 text-xs font-extrabold text-white shadow-lg sm:right-4 sm:top-4 sm:px-4 sm:py-2">
              <span className="h-2 w-2 animate-pulse rounded-full bg-white" /> LIVE
            </div>

            <button type="button" onClick={() => setCurrentView('estore')} aria-label="Open VindiStream marketplace"
              className="absolute bottom-7 left-[12%] right-[12%] z-20 overflow-hidden rounded-xl border-[5px] border-slate-900 bg-white text-left shadow-2xl shadow-slate-950/30 transition hover:-translate-y-1 sm:bottom-8 sm:rounded-2xl sm:border-[7px]">
              <div className="flex h-7 items-center gap-2 border-b border-slate-200 px-2.5 sm:h-9 sm:px-4">
                <span className="flex h-4 w-4 items-center justify-center rounded bg-indigo-700 text-[8px] font-black text-white sm:h-5 sm:w-5 sm:text-[10px]">V</span>
                <span className="text-[8px] font-bold text-indigo-950 sm:text-[10px]">{branding.appName}</span>
                <span className="ml-auto hidden h-4 w-[40%] items-center rounded-full bg-slate-100 px-2 text-[7px] text-slate-500 sm:flex">Search products, streams or courses...</span>
              </div>
              <div className="grid grid-cols-[1fr_auto] items-center gap-2 bg-gradient-to-r from-indigo-800 via-violet-700 to-purple-600 px-3 py-2.5 text-white sm:px-5 sm:py-4">
                <div>
                  <p className="text-[7px] font-bold uppercase tracking-[0.18em] text-violet-200 sm:text-[9px]">Marketplace</p>
                  <p className="mt-0.5 text-sm font-black sm:text-xl">Great Finds</p>
                  <p className="text-[8px] font-medium text-violet-100 sm:text-[10px]">Shop products from our community</p>
                </div>
                <div className="flex gap-1.5 text-xl sm:gap-3 sm:text-3xl" aria-hidden="true">
                  <span>🎧</span><span>👟</span><span>📱</span>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-1.5 bg-white p-2 sm:gap-3 sm:p-3">
                {['New arrivals', 'Everyday essentials', 'Digital picks'].map((label, index) => (
                  <div key={label} className="rounded-lg border border-slate-100 bg-slate-50 p-1.5 sm:p-2">
                    <span className={`mb-1 block h-8 rounded-md sm:h-12 ${index === 0 ? 'bg-amber-100' : index === 1 ? 'bg-indigo-100' : 'bg-cyan-100'}`} />
                    <span className="block truncate text-[7px] font-semibold text-slate-700 sm:text-[9px]">{label}</span>
                  </div>
                ))}
              </div>
            </button>
            <div className="absolute bottom-3 left-[21%] right-[21%] z-10 h-3 rounded-b-full bg-gradient-to-b from-slate-300 to-slate-500 shadow-lg sm:bottom-4 sm:h-4" />

            <div className="absolute bottom-2 left-0 z-30 w-[39%] rounded-2xl border border-slate-200 bg-white p-2.5 shadow-2xl shadow-slate-950/25 sm:bottom-5 sm:w-[34%] sm:rounded-3xl sm:p-3.5">
              <div className="flex items-center gap-1.5 border-b border-slate-100 pb-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span className="text-[10px] font-bold text-slate-800 sm:text-xs">Live Chat</span>
                <MessageCircle className="ml-auto h-3.5 w-3.5 text-indigo-600" />
              </div>
              <div className="space-y-1.5 pt-2">
                <p className="w-[90%] rounded-lg rounded-tl-none bg-slate-100 px-2 py-1.5 text-[8px] leading-tight text-slate-700 sm:text-[10px]">Hello! How can we help?</p>
                <p className="ml-auto w-[80%] rounded-lg rounded-tr-none bg-indigo-600 px-2 py-1.5 text-[8px] leading-tight text-white sm:text-[10px]">Is this available?</p>
                <p className="w-[90%] rounded-lg rounded-tl-none bg-slate-100 px-2 py-1.5 text-[8px] leading-tight text-slate-700 sm:text-[10px]">Let’s chat with a seller.</p>
              </div>
              <button type="button" onClick={() => setCurrentView('interactive-service')} className="mt-2 w-full rounded-lg bg-indigo-50 py-1.5 text-[8px] font-bold text-indigo-700 sm:text-[10px]">Join a chat room</button>
            </div>

            <button type="button" onClick={() => setCurrentView('vindi-edu')} aria-label="Explore online education"
              className="absolute bottom-4 right-0 z-30 w-[31%] overflow-hidden rounded-2xl border-4 border-white bg-slate-950 text-left shadow-2xl shadow-slate-950/30 transition hover:-translate-y-1 sm:bottom-7 sm:w-[29%] sm:rounded-3xl sm:border-[6px]">
              <div className="relative h-20 sm:h-28">
                <img src={educationPreviewImage} alt="Students learning together" className="h-full w-full object-cover" />
                <span className="absolute inset-0 flex items-center justify-center bg-slate-950/20">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-indigo-700"><Play className="ml-0.5 h-4 w-4 fill-current" /></span>
                </span>
              </div>
              <div className="px-2 py-1.5 sm:px-3 sm:py-2">
                <p className="text-[8px] font-bold text-white sm:text-[10px]">Learn Online</p>
                <p className="mt-0.5 truncate text-[7px] text-slate-300 sm:text-[9px]">Courses for your next skill</p>
              </div>
            </button>
          </div>
        </div>

        <div className="relative z-10 bg-[#071344] text-white">
          <div className="mx-auto grid max-w-[1600px] grid-cols-2 gap-3 px-4 py-4 sm:grid-cols-4 sm:gap-5 sm:px-8 lg:px-10">
            {[
              { icon: <ShieldCheck className="h-5 w-5 text-emerald-400" />, label: 'Secure & Reliable' },
              { icon: <Zap className="h-5 w-5 text-amber-400" />, label: 'Fast & Easy' },
              { icon: <Users className="h-5 w-5 text-blue-400" />, label: 'For Everyone' },
              { icon: <span className="text-lg font-black text-amber-400">V</span>, label: `Powered by ${branding.appName}` },
            ].map(benefit => (
              <div key={benefit.label} className="flex items-center justify-center gap-2 text-xs font-semibold text-white/90 sm:text-sm">
                {benefit.icon}<span>{benefit.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="relative z-10 mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 hidden lg:block">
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
      </div>
    </div>
  );
};

export default HeroSection;

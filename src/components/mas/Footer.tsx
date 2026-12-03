import React from 'react';
import { useAppContext } from '@/contexts/AppContext';
import { useBrandingSettings } from '@/lib/branding';
import { Radio, Globe, Twitter, Youtube, Instagram, Mail, MapPin, Heart, Video, BookOpen } from 'lucide-react';
import { toast } from '@/components/ui/use-toast';

const Footer: React.FC = () => {
  const { currentView, setCurrentView } = useAppContext();
  const { branding } = useBrandingSettings();

  const handleNewsletterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    toast({ title: 'Subscribed!', description: `You\'ll receive updates about ${branding.appName}` });
  };

  return (
    <footer className="bg-gray-950 border-t border-gray-800/50">
      {currentView !== 'home' && currentView !== 'subscription' && currentView !== 'vindi-edu' && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
          <div className="relative rounded-3xl bg-gradient-to-r from-purple-500/10 via-indigo-500/10 to-amber-500/10 border border-purple-500/20 p-8 sm:p-12 overflow-hidden">
            <div className="absolute top-0 right-0 w-64 h-64 bg-purple-500/10 rounded-full blur-[100px]" />
            <div className="relative z-10 text-center max-w-2xl mx-auto">
              <h2 className="text-3xl sm:text-4xl font-bold text-white mb-4">Ready to Go Live?</h2>
              <p className="text-gray-400 mb-8">Launch your live channel with powerful streaming tools and grow your audience worldwide.</p>
              <div className="flex flex-wrap justify-center gap-4">
                <button
                  onClick={() => setCurrentView('dashboard')}
                  className="px-8 py-3 rounded-xl bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-semibold hover:shadow-lg hover:shadow-purple-500/25 transition-all"
                >
                  Start Broadcasting
                </button>
                <button
                  onClick={() => setCurrentView('channels')}
                  className="px-8 py-3 rounded-xl bg-white/5 border border-white/10 text-white font-semibold hover:bg-white/10 transition-all"
                >
                  Browse TV Channels
                </button>
                <button
                  onClick={() => setCurrentView('tithes')}
                  className="px-8 py-3 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-400 font-semibold hover:bg-amber-500/20 transition-all"
                >
                  <span className="flex items-center gap-2"><Heart className="w-4 h-4" /> Business Payments</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Footer */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-12">
        <div className="grid min-w-0 grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-8 lg:grid-cols-5 mb-12">
          {/* Brand */}
          <div className="min-w-0 lg:col-span-2">
            <div className="flex items-center gap-3 mb-4">
              {branding.logoUrl ? (
                <img src={branding.logoUrl} alt={branding.appName} className="w-10 h-10 rounded-xl object-cover border border-purple-500/30" />
              ) : (
                <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-500 to-indigo-600 flex items-center justify-center">
                  <Radio className="w-5 h-5 text-white" />
                </div>
              )}
              <div>
                <h3 className="text-lg font-bold text-white">{branding.appName}</h3>
                <p className="text-[10px] text-purple-400 tracking-widest">{branding.tagline}</p>
              </div>
            </div>
            <p className="break-words text-sm text-gray-400 leading-relaxed mb-4 max-w-sm">
              {branding.description}
            </p>
            <form onSubmit={handleNewsletterSubmit} className="flex min-w-0 flex-col gap-2 sm:flex-row">
              <input
                type="email"
                placeholder="Enter your email"
                required
                className="w-full min-w-0 flex-1 px-4 py-2 rounded-lg bg-gray-900 border border-gray-800 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-purple-500"
              />
              <button type="submit" className="w-full flex-shrink-0 px-4 py-2 rounded-lg bg-purple-500 text-white text-sm font-medium hover:bg-purple-600 transition-colors sm:w-auto">
                Subscribe
              </button>
            </form>
          </div>

          {/* Links */}
          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-white mb-4">Platform</h4>
            <ul className="space-y-2">
              {[
                { label: 'TV Channels', view: 'channels' as const },
                { label: 'Marketplace', view: 'estore' as const },
                { label: 'Chat Room', view: 'interactive-service' as const },

                { label: 'Dashboard', view: 'dashboard' as const },
                { label: 'Payments & Billing', view: 'tithes' as const },
                { label: 'Pay Online', view: 'give-online' as const },
                { label: 'Schedule', view: 'schedule' as const },
              ].map(link => (
                <li key={link.label}>
                  <button
                    onClick={() => setCurrentView(link.view)}
                    className="text-sm text-gray-400 hover:text-purple-400 transition-colors"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>


          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-white mb-4">Payments</h4>
            <ul className="space-y-2">
              {[
                { label: 'Mukuru: Vincent Miyende', action: () => toast({ title: 'Mukuru', description: 'MTN +260 769 218 841' }) },
                { label: 'MTN MoMo: +260 769 218 841', action: () => { navigator.clipboard.writeText('+260 769 218 841'); toast({ title: 'Copied!', description: 'Phone number copied.' }); } },
                { label: 'PayPal: vincejvm1993@gmail.com', action: () => { navigator.clipboard.writeText('vincejvm1993@gmail.com'); toast({ title: 'Copied!', description: 'PayPal email copied.' }); } },
              ].map(link => (
                <li key={link.label}>
                  <button
                    onClick={link.action}
                    className="break-all text-left text-sm text-gray-400 hover:text-amber-400 transition-colors"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <div className="min-w-0">
            <h4 className="text-sm font-semibold text-white mb-4">Business Tools</h4>
            <ul className="space-y-2">
              {[
                { label: 'Support Requests', view: 'prayer-requests' as const },
                { label: 'Session Notes', view: 'sermon-notes' as const },
                { label: 'Team Directory', view: 'members' as const },
                { label: 'Chat Room', view: 'interactive-service' as const },
              ].map(link => (

                <li key={link.label}>
                  <button
                    onClick={() => setCurrentView(link.view)}
                    className="text-sm text-gray-400 hover:text-purple-400 transition-colors"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
              <li>
                <a
                  href="mailto:vincejvm1993@gmail.com?subject=Vindi%20Stream%20Customer%20Support"
                  className="text-sm text-gray-400 hover:text-purple-400 transition-colors"
                >
                  Contact Support
                </a>
              </li>
              <li>
                <a
                  href="mailto:vincejvm1993@gmail.com?subject=Vindi%20Stream%20Feedback"
                  className="text-sm text-gray-400 hover:text-purple-400 transition-colors"
                >
                  Send Feedback
                </a>
              </li>
            </ul>
          </div>

        </div>

        {/* Bottom Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-8 border-t border-gray-800/50">
          <p className="text-xs text-gray-500">&copy; 2026 {branding.appName}. All rights reserved.</p>
          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-4">
            {[
              { icon: <Twitter className="w-4 h-4" />, label: 'Twitter' },
              { icon: <Youtube className="w-4 h-4" />, label: 'YouTube' },
              { icon: <Instagram className="w-4 h-4" />, label: 'Instagram' },
            ].map(social => (
              <button
                key={social.label}
                onClick={() => toast({ title: social.label, description: 'Opening social media...' })}
                className="p-2 rounded-lg text-gray-500 hover:text-purple-400 hover:bg-purple-500/10 transition-all"
              >
                {social.icon}
              </button>
            ))}
            <a
              href="/privacy-policy"
              className="px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-300 border border-gray-700 hover:bg-gray-800 transition-colors"
            >
              Terms & Policy
            </a>
            <a
              href="/privacy-policy"
              className="text-xs text-gray-400 transition-colors hover:text-purple-400"
            >
              Privacy Policy
            </a>
          </div>
          <div className="flex min-w-0 flex-col items-center gap-2 text-center text-xs text-gray-500 sm:flex-row sm:text-left">
            <div className="flex items-center gap-1"><MapPin className="w-3 h-3 flex-shrink-0" /> Global Brand</div>
            <div className="flex min-w-0 items-center gap-1 break-all"><Mail className="w-3 h-3 flex-shrink-0" /> vincejvm1993@gmail.com</div>
          </div>
        </div>
      </div>

    </footer>
  );
};

export default Footer;

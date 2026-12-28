
import { useEffect } from 'react';
import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';
import { toast } from 'sonner';
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { ThemeProvider } from "@/components/theme-provider";
import ErrorBoundary from "@/components/ErrorBoundary";
import Index from "./pages/Index";
import NotFound from "./pages/NotFound";
import PrivacyPolicy from "./pages/PrivacyPolicy";
import EmbedStreamPlayer from "./components/mas/EmbedStreamPlayer";
import EmbedServicePlayer from "./components/mas/EmbedServicePlayer";
import LightChannelEmbed from "./components/mas/LightChannelEmbed";
import LocalCameraCapture from "./components/mas/LocalCameraCapture";

const queryClient = new QueryClient();

function getSafeNotificationUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let url: URL;
  try {
    url = new URL(value, window.location.origin);
  } catch {
    return null;
  }
  if (url.origin !== window.location.origin) return null;

  const joinMatch = url.pathname.match(/^\/join\/([a-z0-9-]+)\/?$/i);
  if (joinMatch) {
    const tab = url.searchParams.get('tab');
    return `/join/${joinMatch[1]}${tab === 'chat' || tab === 'prayers' ? `?tab=${tab}` : ''}`;
  }

  const watchMatch = url.pathname.match(/^\/watch\/([a-z0-9-]+)\/?$/i);
  if (watchMatch) return `/watch/${watchMatch[1]}`;
  const productMatch = url.pathname.match(/^\/products\/([a-z0-9._-]+)\/?$/i);
  if (productMatch) return `/products/${productMatch[1]}`;
  if (url.pathname !== '/') return null;

  const view = url.searchParams.get('view');
  if (view === 'viewer') {
    const streamId = url.searchParams.get('stream');
    return streamId && /^[a-z0-9-]+$/i.test(streamId)
      ? `/?view=viewer&stream=${encodeURIComponent(streamId)}`
      : null;
  }
  if (view === 'interactive-service') {
    const roomCode = url.searchParams.get('room');
    const tab = url.searchParams.get('tab');
    if (roomCode && /^[a-z0-9-]+$/i.test(roomCode)) {
      return `/join/${encodeURIComponent(roomCode)}${tab === 'chat' || tab === 'prayers' ? `?tab=${tab}` : ''}`;
    }
    if (tab === 'calls') return '/?view=interactive-service&tab=calls';
    if (tab === 'chats') {
      const directMessageUserId = url.searchParams.get('dm');
      return directMessageUserId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(directMessageUserId)
        ? `/?view=interactive-service&tab=chats&dm=${encodeURIComponent(directMessageUserId)}`
        : '/?view=interactive-service&tab=chats';
    }
    return null;
  }
  if (view === 'estore') {
    const product = url.searchParams.get('product');
    return product && /^[a-z0-9._-]+$/i.test(product)
      ? `/?view=estore&product=${encodeURIComponent(product)}`
      : '/?view=estore';
  }
  if (view === 'my-orders' || view === 'store-office' || view === 'live-streams') {
    return `/?view=${view}`;
  }
  return null;
}

const App = () => {
  useEffect(() => {
    const APP_VERSION = '3.9.0';
    const storedVersion = localStorage.getItem('vindi_app_version');
    const metaVersion = document.querySelector('meta[name="app-version"]')?.getAttribute('content');
    const targetVersion = metaVersion || APP_VERSION;

    if (storedVersion && storedVersion !== targetVersion) {
      localStorage.setItem('vindi_app_version', targetVersion);
      if ('caches' in window) {
        caches.keys().then((names) => {
          names.forEach((name) => caches.delete(name));
        }).catch(() => {});
      }
      window.location.reload();
    } else if (!storedVersion) {
      localStorage.setItem('vindi_app_version', targetVersion);
    }
  }, []);

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let disposed = false;
    let listeners: PluginListenerHandle[] = [];

    void Promise.all([
      PushNotifications.addListener('pushNotificationReceived', (notification) => {
        const roomCode = notification.data?.roomCode;
        const notificationUrl = getSafeNotificationUrl(notification.data?.url)
          || (typeof roomCode === 'string' && /^[a-z0-9-]+$/i.test(roomCode) ? `/join/${roomCode}` : null);
        toast(notification.title || 'VindiStream', {
          description: notification.body || 'A room you follow has new activity.',
          ...(notificationUrl
            ? { action: { label: 'Open', onClick: () => { window.location.assign(notificationUrl); } } }
            : {}),
        });
      }),
      PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
        const notificationUrl = getSafeNotificationUrl(notification.data?.url);
        if (notificationUrl) window.location.assign(notificationUrl);
      }),
    ]).then((registeredListeners) => {
      if (disposed) {
        registeredListeners.forEach((listener) => { void listener.remove(); });
        return;
      }
      listeners = registeredListeners;
    }).catch((error: unknown) => {
      console.error('Could not register mobile notification listeners:', error);
    });

    return () => {
      disposed = true;
      listeners.forEach((listener) => { void listener.remove(); });
    };
  }, []);

  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark">
        <QueryClientProvider client={queryClient}>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter
              future={{
                v7_startTransition: true,
                v7_relativeSplatPath: true,
              }}
            >
              <Routes>
                <Route path="/" element={<Index />} />
                <Route path="/register" element={<Index />} />
                <Route path="/join" element={<Index />} />
                <Route path="/chat-room" element={<Index />} />
                <Route path="/privacy-policy" element={<PrivacyPolicy />} />
                {/* Handle /join/:roomCode deep links for Interactive Service */}
                <Route path="/join/:roomCode" element={<Index />} />
                {/* Handle any other deep link paths */}
                <Route path="/watch/:streamId" element={<Index />} />
                <Route path="/products/:productHandle" element={<Index />} />
                <Route path="/channels/:channelSlug" element={<Index />} />
                {/* Embed player routes - lightweight, no navbar/footer */}
                <Route path="/embed/:streamId" element={<EmbedStreamPlayer />} />
                <Route path="/embed/service/:roomCode" element={<EmbedServicePlayer />} />
                <Route path="/light/channel/:channelSlug" element={<LightChannelEmbed />} />
                <Route path="/embed/channel/:channelSlug" element={<Index />} />
                {/* Local network camera capture — opened on camera device */}
                <Route path="/camera/:sessionId" element={<LocalCameraCapture />} />
                {/* Keep education routes inside the shared VindiStream app shell. */}
                <Route path="/vindi-edu/*" element={<Index />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </BrowserRouter>
          </TooltipProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
};

export default App;

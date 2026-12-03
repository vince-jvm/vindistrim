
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

const App = () => {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;

    let disposed = false;
    let listeners: PluginListenerHandle[] = [];

    void Promise.all([
      PushNotifications.addListener('pushNotificationReceived', (notification) => {
        const roomCode = notification.data?.roomCode;
        toast(notification.title || 'VindiStream', {
          description: notification.body || 'A room you follow is live.',
          ...(typeof roomCode === 'string' && /^[a-z0-9-]+$/i.test(roomCode)
            ? { action: { label: 'Join', onClick: () => { window.location.assign(`/join/${roomCode}`); } } }
            : {}),
        });
      }),
      PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
        const url = notification.data?.url;
        if (typeof url === 'string' && /^\/join\/[a-z0-9-]+\/?$/i.test(url)) {
          window.location.assign(url);
        }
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

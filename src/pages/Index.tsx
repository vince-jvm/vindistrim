import React, { useEffect } from 'react';
import AppLayout from '@/components/AppLayout';
import { AppProvider } from '@/contexts/AppContext';
import { ClassProvider } from '@/contexts/ClassContext';
import { AuthProvider } from '@/contexts/AuthContext';
import { CartProvider } from '@/contexts/CartContext';
import { NetworkProvider } from '@/contexts/NetworkContext';
const Index: React.FC = () => {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const referral = params.get('ref')?.trim();
    if (referral) {
      localStorage.setItem('vindistream_seller_referral', referral);
    }
  }, []);
  return (
    <AuthProvider>
      <NetworkProvider>
        <CartProvider>
          <ClassProvider>
            <AppProvider>
              <AppLayout />
            </AppProvider>
          </ClassProvider>
        </CartProvider>
      </NetworkProvider>
    </AuthProvider>
  );
};

export default Index;

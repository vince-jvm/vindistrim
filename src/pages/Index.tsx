import React from 'react';
import AppLayout from '@/components/AppLayout';
import { AppProvider } from '@/contexts/AppContext';
import { ClassProvider } from '@/contexts/ClassContext';
import { AuthProvider } from '@/contexts/AuthContext';
import { CartProvider } from '@/contexts/CartContext';
import { NetworkProvider } from '@/contexts/NetworkContext';
const Index: React.FC = () => {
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

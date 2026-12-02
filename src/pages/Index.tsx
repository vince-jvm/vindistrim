import React from 'react';
import AppLayout from '@/components/AppLayout';
import { AppProvider } from '@/contexts/AppContext';
import { ClassProvider } from '@/contexts/ClassContext';
import { AuthProvider } from '@/contexts/AuthContext';
import { CartProvider } from '@/contexts/CartContext';
const Index: React.FC = () => {
  return (
    <AuthProvider>
      <CartProvider>
        <ClassProvider>
          <AppProvider>
            <AppLayout />
          </AppProvider>
        </ClassProvider>
      </CartProvider>
    </AuthProvider>
  );
};

export default Index;

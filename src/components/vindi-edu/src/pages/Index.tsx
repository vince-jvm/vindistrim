
import React from 'react';
import AppLayout from '../components/AppLayout';
import { AppProvider } from '../contexts/AppContext';

const Index: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  return (
    <AppProvider>
      <AppLayout embedded={embedded} />
    </AppProvider>
  );
};

export default Index;

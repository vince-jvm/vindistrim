import { useContext } from 'react';
import { NetworkContext } from '@/contexts/networkContextValue';

export const useNetwork = () => {
  const context = useContext(NetworkContext);
  if (!context) throw new Error('useNetwork must be used within NetworkProvider.');
  return context;
};

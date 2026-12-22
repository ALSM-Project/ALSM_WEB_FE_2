import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NavigationProvider } from '@/context/NavigationContext';
import { Web3Provider } from '@/features/web3/context/Web3Context';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes cache
      refetchOnWindowFocus: false, // Prevent aggressive refetches on focus
      retry: 1,
    },
  },
});

export const AppProviders: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  return (
    <QueryClientProvider client={queryClient}>
      <NavigationProvider>
        {import.meta.env.VITEST ? <Web3Provider>{children}</Web3Provider> : children}
      </NavigationProvider>
    </QueryClientProvider>
  );
};

export default AppProviders;

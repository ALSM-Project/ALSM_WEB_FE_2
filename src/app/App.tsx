import React from 'react';
import { RouterProvider } from 'react-router-dom';
import { router } from './router';
import { AppProviders } from './providers';
import { GlobalToaster } from '@/shared/ui/Toast';
import { GlobalConfirmHost } from '@/shared/ui/ConfirmationDialog';
import { ErrorBoundary } from '@/shared/ui/error';

export const App: React.FC = () => {
  return (
    <ErrorBoundary fullPage>
      <AppProviders>
        <RouterProvider router={router} />
        <GlobalToaster />
        <GlobalConfirmHost />
      </AppProviders>
    </ErrorBoundary>
  );
};

export default App;

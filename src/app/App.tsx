import React, { Suspense } from 'react';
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
        <Suspense
          fallback={
            <div className="flex h-screen w-screen items-center justify-center bg-[#F6F8FB]">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#244A70] border-t-transparent" role="status" aria-label="Loading" />
            </div>
          }
        >
          <RouterProvider router={router} />
        </Suspense>
        <GlobalToaster />
        <GlobalConfirmHost />
      </AppProviders>
    </ErrorBoundary>
  );
};

export default App;

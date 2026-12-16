import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import { SITE } from '@stacknote/shared';
import '@stacknote/shared/styles/tokens.css';
import App from './App';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename={SITE.adminBase}><App /></BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);

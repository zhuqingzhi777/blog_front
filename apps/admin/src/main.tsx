import React from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter } from 'react-router-dom';
import { SITE } from '@stacknote/shared';
import '@stacknote/shared/styles/tokens.css';
import App from './App';

// 后台是独立 HTML 应用：在 html 上挂标记，让共用令牌表切换为常规博客后台配色，前台不受影响
document.documentElement.classList.add('adm-app');

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1 } } });
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename={SITE.adminBase}><App /></BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>,
);

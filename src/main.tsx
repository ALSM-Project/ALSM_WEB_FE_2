import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './app/App';
import './index.css';
import './theme/brand.css';
import './theme/portal.css';
import { apiClient } from './services/api/apiClient';
import { tokenStore } from './services/api/tokenStore';
import { env } from './shared/constants/env';
import { staffLoginUrl } from './app/handoffUrl';

apiClient.setAuthFailureHandler(() => {
  tokenStore.clear();
  const loginUrl = env.userPortalUrl;
  if (!window.location.pathname.includes('/login') && !window.location.pathname.includes('/auth')) {
    const destination = window.location.pathname + window.location.search + window.location.hash;
    window.location.href = staffLoginUrl(loginUrl, window.location.origin, destination) || `${loginUrl}/login`;
  }
});

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { applyAppearance, getAppearance } from './lib/theme';

// Apply saved light/dark + accent preference before first paint.
applyAppearance(getAppearance());

// The service worker is registered by <UpdateBanner /> (prompt-style updates).

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

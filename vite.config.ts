/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves project sites from /<repo-name>/. The deploy workflow sets BASE_PATH;
// locally we serve from the root.
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // Prompt rather than auto-reload, so an update never interrupts a live run or workout.
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: 'Hybrid — Fitness, Food & Cycle',
        short_name: 'Hybrid',
        description: 'Offline-first macro, habit, cycle and training tracker.',
        lang: 'en-GB',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#09090b',
        theme_color: '#09090b',
        shortcuts: [
          { name: 'Log food', short_name: 'Log food', url: './#/food?add=1', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
          { name: 'Scan a barcode', short_name: 'Scan', url: './#/food?add=scan', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
          { name: 'Start a run', short_name: 'Run', url: './#/train?tab=run', icons: [{ src: 'pwa-192x192.png', sizes: '192x192' }] },
        ],
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache the app shell, the zxing WASM (offline barcode scanning) and the exercise
        // demo photos (~1.6 MB WebP) so the gym works with zero signal.
        globPatterns: ['**/*.{js,css,html,svg,png,ico,wasm,webp,woff2,webmanifest}'],
        maximumFileSizeToCacheInBytes: 4 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: {
    chunkSizeWarningLimit: 900,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// `base: './'` keeps asset paths relative so the build works on GitHub Pages
// (served from /<repo-name>/) as well as locally.
export default defineConfig({
  base: './',
  // Build time, shown at the bottom of Settings so you can tell which version a phone is running.
  define: { 'import.meta.env.VITE_BUILD_TIME': JSON.stringify(new Date().toISOString()) },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // A new version is downloaded in the background and used on next launch.
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['favicon.ico', 'apple-touch-icon-180x180.png', 'icon.svg'],
      manifest: {
        name: "Guy's Workout Tracker",
        short_name: "Guy's Workouts",
        description: 'Log workouts, set targets and track progress.',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#0b0b0f',
        theme_color: '#0b0b0f',
        icons: [
          { src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Cache the whole app so it works fully offline.
        globPatterns: ['**/*.{js,css,html,ico,png,svg}'],
        // Opens the app when a timer notification is tapped.
        importScripts: ['sw-timer.js'],
      },
    }),
  ],
});

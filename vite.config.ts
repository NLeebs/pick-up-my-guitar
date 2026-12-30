import { alphaTab } from '@coderline/alphatab-vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [
    react(),
    alphaTab(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Pick Up My Guitar',
        short_name: 'Pick Up',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        background_color: '#fffded',
        theme_color: '#fffded',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,png,woff2,sf3}'],
        globIgnores: ['soundfont/sonivox*'],
        // The tab sound file is about 4.3 MB, over the default 2 MB limit.
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
      },
    }),
  ],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs'],
  },
});

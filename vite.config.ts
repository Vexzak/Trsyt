import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Tryst is online-only. The service worker precaches only the static app shell
// (HTML/JS/CSS/icons/fonts) and never caches Supabase responses or private data.
export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png', 'stickers/loopy.png', 'stickers/nailong.png'],
      manifest: {
        name: 'Tryst',
        short_name: 'Tryst',
        description: 'Two hearts. Countless places. One story.',
        theme_color: '#FFE9F0',
        background_color: '#FFE9F0',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/',
        scope: '/',
        icons: [
          { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      },
      injectManifest: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}']
      },
      devOptions: { enabled: false }
    })
  ],
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 }
});

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// IMPORTANT: if you deploy to https://<username>.github.io/<repo-name>/
// set base to '/<repo-name>/'. If you deploy to a custom domain or to
// https://<username>.github.io/ (a "user site" repo), set base to '/'.
export default defineConfig({
  base: '/True-Homes-CRM/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.js',
      injectManifest: {
        injectionPoint: 'self.__WB_MANIFEST',
        // include the font so the app looks right with no internet
        globPatterns: ['**/*.{js,css,html,woff2,png,svg,webmanifest}']
      },
      includeAssets: ['favicon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'True Homes',
        short_name: 'True Homes',
        description: 'True Homes — real estate lead & pipeline CRM',
        theme_color: '#EEF1F9',
        background_color: '#EEF1F9',
        display: 'standalone',
        orientation: 'portrait',
        start_url: '/True-Homes-CRM/',
        scope: '/True-Homes-CRM/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }
        ]
      }
    })
  ]
})

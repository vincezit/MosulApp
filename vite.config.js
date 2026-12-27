import { randomUUID } from 'node:crypto'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// Authorize the Vite React refresh preamble only on the local dev server.
const devNonce = randomUUID()

function resolveBasePath() {
  const raw = process.env.VITE_BASE_PATH?.trim()
  if (!raw || raw === '/') return '/'
  const withLeading = raw.startsWith('/') ? raw : `/${raw}`
  return withLeading.endsWith('/') ? withLeading : `${withLeading}/`
}

export default defineConfig(({ command }) => ({
  base: resolveBasePath(),
  html: command === 'serve' ? { cspNonce: devNonce } : {},
  plugins: [
    {
      name: 'exclude-dev-comparison-glbs',
      apply: 'build',
      enforce: 'pre',
      load(id) {
        if (id.replace(/\\/g, '/').includes('/avatar_pipeline/continuous/champion/packs/')) {
          return 'export default ""'
        }
      }
    },
    {
      name: 'gym-dev-refresh',
      apply: 'serve',
      transformIndexHtml(html) {
        return html.replace("script-src 'self'", "script-src 'self' 'nonce-" + devNonce + "'")
      }
    },
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'mask-icon.svg'],
      manifest: {
        name: 'StrengthOpti',
        short_name: 'StrengthOpti',
        description: 'Advanced Training Optimization App',
        theme_color: '#000000',
        background_color: '#000000',
        display: 'standalone',
        orientation: 'portrait',
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png'
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any maskable'
          }
        ]
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 3200000,
        // Capacitor embeds the hashed GLBs. On the web cache only visited packs.
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}', 'draco/**/*.wasm'],
        globIgnores: ['walkthrough.*', 'fatigue_sandbox.html'],
        navigateFallbackDenylist: [/\/(?:walkthrough|fatigue_sandbox)\.html(?:\?|$)/],
        runtimeCaching: [{
          urlPattern: /[.]glb$|\/assets\/(?:fe)?male-[\w-]+[.]bin$/i,
          handler: 'CacheFirst',
          options: { cacheName: 'gym-models-v1', expiration: { maxEntries: 60 } }
        }],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true
      }
    })
  ],
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'unsafe-none',
      'Cross-Origin-Embedder-Policy': 'unsafe-none',
    },
    proxy: {
      '/carto-tiles': {
        target: 'https://a.basemaps.cartocdn.com',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/carto-tiles/, '')
      },
      '/osm-tiles': {
        target: 'https://tile.openstreetmap.org',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/osm-tiles/, '')
      }
    }
  },
  esbuild: command === 'build' ? { drop: ['debugger'], pure: ['console.log', 'console.debug'] } : {},
  preview: {
    headers: {
      'Cross-Origin-Opener-Policy': 'unsafe-none',
      'Cross-Origin-Embedder-Policy': 'unsafe-none',
    },
  }
}))



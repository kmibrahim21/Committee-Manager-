import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import tsconfigPaths from 'vite-tsconfig-paths';
import { VitePWA } from 'vite-plugin-pwa';

// ESM environments do not have __dirname global variable. 
// We define it manually for compatibility with path.resolve.
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function vercelApiPlugin() {
  return {
    name: 'vercel-api-plugin',
    configureServer(server: any) {
      server.middlewares.use(async (req: any, res: any, next: any) => {
        if (req.url?.startsWith('/api/')) {
          try {
            const urlPath = req.url.split('?')[0];
            let filePath = path.join(__dirname, urlPath);
            let queryParams: Record<string, string> = {};
            
            // Resolve file path
            if (urlPath.startsWith('/api/teachers') || urlPath.startsWith('/api/executives')) {
              filePath = path.join(__dirname, '/api/executives.ts');
            } else if (urlPath.startsWith('/api/awaj')) {
              filePath = path.join(__dirname, '/api/awaj.ts');
            } else if (fs.existsSync(filePath + '.ts')) {
              filePath += '.ts';
            } else if (fs.existsSync(path.join(filePath, 'index.ts'))) {
              filePath = path.join(filePath, 'index.ts');
            } else {
              return next();
            }

            // Load the module using Vite's SSR loader
            const module = await server.ssrLoadModule(filePath);
            const handler = module.default;

            
            if (handler) {
              // Preserve body if Express middleware already parsed it, otherwise read stream
              let parsedBody = req.body;
              if (
                parsedBody === undefined &&
                (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH')
              ) {
                let body = '';
                for await (const chunk of req) {
                  body += chunk;
                }
                if (body) {
                  try {
                    parsedBody = JSON.parse(body);
                  } catch {
                    parsedBody = body;
                  }
                }
              }

              // Mock VercelRequest and VercelResponse
              const vercelReq = Object.assign(req, {
                body: parsedBody,
                query: {
                  ...Object.fromEntries(new URL(req.url, `http://${req.headers.host || 'localhost'}`).searchParams),
                  ...queryParams
                }
              });

              const vercelRes = Object.assign(res, {
                status: (code: number) => {
                  res.statusCode = code;
                  return vercelRes;
                },
                json: (data: any) => {
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify(data));
                },
                send: (data: any) => {
                  res.end(data);
                }
              });

              await handler(vercelReq, vercelRes);
              return;
            }
          } catch (e: any) {
            console.error('API Error:', e);
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ error: e?.message || String(e) || 'Internal server error' }));
            return;
          }
        }
        next();
      });
    }
  };
}

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
      },
      plugins: [
        react(), 
        tailwindcss(), 
        tsconfigPaths(), 
        vercelApiPlugin(),
        VitePWA({
          registerType: 'autoUpdate',
          injectRegister: 'inline',
          includeAssets: ['favicon.ico', 'favicon.png', 'apple-touch-icon.png', 'icon.svg', 'pwa-192x192.png', 'pwa-512x512.png'],
          manifest: {
            id: '/',
            name: 'Committee Manager',
            short_name: 'Committeer',
            description: 'Professional Committee and Organization Management SaaS Platform',
            theme_color: '#0F172A',
            background_color: '#FFFFFF',
            display: 'standalone',
            orientation: 'portrait',
            start_url: '/',
            scope: '/',
            icons: [
              {
                src: '/pwa-192x192.png',
                sizes: '192x192',
                type: 'image/png',
                purpose: 'any'
              },
              {
                src: '/pwa-512x512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'any'
              },
              {
                src: '/pwa-maskable-512x512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'maskable'
              },
              {
                src: '/icon-192.png',
                sizes: '192x192',
                type: 'image/png'
              },
              {
                src: '/icon-512.png',
                sizes: '512x512',
                type: 'image/png'
              }
            ]
          },
          devOptions: {
            enabled: false
          },
          workbox: {
            skipWaiting: true,
            clientsClaim: true,
            cleanupOutdatedCaches: true,
            navigateFallback: null,
            maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
            globPatterns: ['**/*.{js,css,ico,png,svg,woff2}'],
            runtimeCaching: [
              {
                urlPattern: ({ request }) => request.mode === 'navigate',
                handler: 'NetworkFirst',
                options: {
                  cacheName: 'pages-cache',
                  networkTimeoutSeconds: 3,
                  expiration: {
                    maxEntries: 10,
                    maxAgeSeconds: 60 * 60
                  },
                  cacheableResponse: {
                    statuses: [0, 200]
                  }
                }
              },
              {
                urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
                handler: 'CacheFirst',
                options: {
                  cacheName: 'google-fonts-cache',
                  expiration: {
                    maxEntries: 10,
                    maxAgeSeconds: 60 * 60 * 24 * 365 // <== 365 days
                  },
                  cacheableResponse: {
                    statuses: [0, 200]
                  }
                }
              },
              {
                urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
                handler: 'CacheFirst',
                options: {
                  cacheName: 'gstatic-fonts-cache',
                  expiration: {
                    maxEntries: 10,
                    maxAgeSeconds: 60 * 60 * 24 * 365 // <== 365 days
                  },
                  cacheableResponse: {
                    statuses: [0, 200]
                  }
                }
              },
              {
                urlPattern: /^https:\/\/img\.icons8\.com\/.*/i,
                handler: 'CacheFirst',
                options: {
                  cacheName: 'icons-cache',
                  expiration: {
                    maxEntries: 50,
                    maxAgeSeconds: 60 * 60 * 24 * 30 // <== 30 days
                  },
                  cacheableResponse: {
                    statuses: [0, 200]
                  }
                }
              }
            ]
          }
        })
      ],
      define: {
        'import.meta.env.VITE_VERCEL_URL': JSON.stringify(env.VERCEL_URL || env.VITE_VERCEL_URL),
        'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(env.SUPABASE_URL || env.VITE_SUPABASE_URL),
        'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY)
      },
      build: {
        chunkSizeWarningLimit: 500,
        rollupOptions: {
          output: {
            manualChunks(id) {
              if (id.includes('node_modules')) {
                if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/') || id.includes('react-router')) return 'vendor-react';
                if (id.includes('jspdf')) return 'vendor-jspdf';
                if (id.includes('html2canvas')) return 'vendor-html2canvas';
                if (id.includes('html-to-image')) return 'vendor-html-to-image';
                if (id.includes('recharts') || id.includes('d3-')) return 'vendor-recharts';
                if (id.includes('xlsx')) return 'vendor-xlsx';
                if (id.includes('@supabase')) return 'vendor-supabase';
                if (id.includes('lucide-react')) return 'vendor-icons';
                if (id.includes('motion') || id.includes('framer-motion')) return 'vendor-motion';
                if (id.includes('dexie')) return 'vendor-dexie';
                if (id.includes('date-fns')) return 'vendor-datefns';
              }
            }
          }
        }
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, './src'),
        }
      }
    };
});
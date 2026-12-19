import express from 'express';
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  getFirestoreBanners,
  getFirestoreProducts,
  getFirestoreStorefrontMeta,
} from './src/server/firestore-store.ts';
import { commerceRouter } from './src/server/routes-commerce.ts';
import { adminRouter } from './src/server/routes-admin.ts';
import { extrasRouter } from './src/server/routes-extras.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env['PORT'] ?? 3000);
const isProd = process.env['NODE_ENV'] === 'production';

// Lightweight sliding-window API rate limiter (240 req/min per IP)
const rateBuckets = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 240;

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  // Basic security headers (avoid X-Frame-Options so AI Studio preview iframe works)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '2mb' }));

  app.use('/api', (req, res, next) => {
    const key = req.ip || 'unknown';
    const now = Date.now();
    const hits = (rateBuckets.get(key) ?? []).filter((t) => now - t < RATE_WINDOW_MS);
    if (hits.length >= RATE_MAX) {
      res.status(429).json({ error: 'Too many requests. Please slow down briefly.' });
      return;
    }
    hits.push(now);
    rateBuckets.set(key, hits);
    next();
  });

  // Health endpoint (no eager DB ping)
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'zari-and-ivory' });
  });

  // Firestore-backed storefront routes (replaces PostgreSQL dependency for storefront)
  app.get('/api/storefront/meta', async (_req, res) => {
    res.json(await getFirestoreStorefrontMeta());
  });

  app.get('/api/products', async (_req, res) => {
    res.json({ products: await getFirestoreProducts() });
  });

  app.get('/api/products/:slug', async (req, res) => {
    const products = await getFirestoreProducts();
    const found = products.find((p: any) => p.slug === req.params.slug);
    if (!found) {
      res.status(404).json({ error: 'Product not found.' });
      return;
    }
    res.json(found);
  });

  app.get('/api/banners', async (_req, res) => {
    res.json(await getFirestoreBanners());
  });

  // Mount remaining API routes
  app.use('/api', extrasRouter);
  app.use('/api', commerceRouter);
  app.use('/api/admin', adminRouter);

  // Handle unknown /api routes cleanly
  app.use('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    const srcAssets = path.resolve(__dirname, 'src/assets');
    if (fs.existsSync(srcAssets)) {
      app.use('/src/assets', express.static(srcAssets));
    }
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Zari & Ivory server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server start error:', err);
  process.exit(1);
});

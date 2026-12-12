import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { initializeDatabase } from './server/db.ts';
import { seedDatabaseIfEmpty } from './server/seed.ts';
import { authRouter } from './server/routes/authRoutes.ts';
import { admissionRouter } from './server/routes/admissionRoutes.ts';
import { adminRouter } from './server/routes/adminRoutes.ts';
import { portalRouter } from './server/routes/portalRoutes.ts';

async function startServer() {
  initializeDatabase();
  seedDatabaseIfEmpty();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'SMART CAMPUS' });
  });

  // API routes
  app.use('/api', authRouter);
  app.use('/api', admissionRouter);
  app.use('/api', adminRouter);
  app.use('/api', portalRouter);

  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`SMART CAMPUS server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SMART CAMPUS server:', err);
  process.exit(1);
});

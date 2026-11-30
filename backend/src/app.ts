import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { db } from './db';
import { authenticate, authRouter } from './auth';
import { errorHandler } from './http';
import { securityHeaders, originGuard, createRateLimiter } from './security';
import {
  itemRouter,
  locationRouter,
  categoryRouter,
  careRouter,
  dashboardRouter,
  auditRouter,
  insights,
} from './resources';
const app = express(),
  root = path.resolve(process.cwd());
app.disable('x-powered-by');
app.set('trust proxy', false);
app.use(securityHeaders);
app.use(originGuard);
app.use(
  cors({
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type'],
    maxAge: 600,
  }),
);
app.use('/api', createRateLimiter({ max: 300, windowMs: 60000 }));
app.use(express.json({ limit: '64kb', inflate: false }));
app.get('/api/test-db', async (_req, res) => {
  await db.$queryRaw`SELECT 1`;
  res.json({ success: true, message: 'PostgreSQL connected successfully' });
});
app.use('/api/auth', authRouter);
app.get('/api/protected', authenticate, (req, res) => res.json({ success: true, user: req.user }));
for (const [route, router] of Object.entries({
  items: itemRouter,
  locations: locationRouter,
  categories: categoryRouter,
  dashboard: dashboardRouter,
  audit: auditRouter,
  warranties: careRouter('warranties'),
  maintenance: careRouter('maintenance'),
}))
app.use('/api/' + route, authenticate, router);
app.get('/api/ai/status', authenticate, (_req, res) =>
  res.json({
    success: true,
    data: {
      configured: false,
      provider: 'OpenAI',
      paused: true,
      model: process.env.OPENAI_MODEL || 'gpt-4.1-mini',
    },
  }),
);
app.get('/api/ai/insights', authenticate, async (req, res) =>
  res.json({ success: true, data: await insights(req.user.user_id) }),
);
app.post('/api/ai', authenticate, (_req, res) =>
  res.status(503).json({
    success: false,
    message: 'Online AI is paused. Collection facts are available locally.',
  }),
);
app.use('/assets', express.static(path.join(root, 'assets')));
app.get('/frontend/{*page}', (req, res) => {
  const oldPath = Array.isArray(req.params.page)
    ? req.params.page.join('/')
    : String(req.params.page || '');
  const raw =
    oldPath === 'workspace.html'
      ? String(req.query.page || 'dashboard.html')
      : oldPath + req.url.slice(req.url.indexOf('?') >= 0 ? req.url.indexOf('?') : req.url.length);
  let candidate: URL;
  try {
    candidate = new URL(raw, 'http://intelliasset.invalid/frontend/');
  } catch {
    return res.redirect('/app/dashboard');
  }
  const page = candidate.pathname.replace('/frontend/', '').replace(/\.html$/, '');
  const allowed = [
    'dashboard',
    'inventory',
    'categories',
    'locations',
    'warranty',
    'maintenance',
    'ai-assistant',
    'security',
    'item-detail',
    'login',
    'register',
  ];
  const valid = candidate.origin === 'http://intelliasset.invalid' && allowed.includes(page);
  res.redirect(valid ? '/app/' + page + candidate.search + candidate.hash : '/app/dashboard');
});
app.use('/app', express.static(path.join(root, 'dist/web')));
app.get(['/app', '/app/{*path}'], (_req, res) =>
  res.sendFile(path.join(root, 'dist/web/index.html')),
);
app.get('/', (_req, res) => res.redirect('/app/dashboard'));
app.use((_req, res) => res.status(404).json({ success: false, message: 'Not found' }));
app.use(errorHandler);
export default app;

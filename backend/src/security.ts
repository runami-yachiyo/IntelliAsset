import type { Request, Response, NextFunction } from 'express';
import { HttpError } from './http';

export function securityHeaders(req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  // React uses external scripts/styles. Only inline style attributes used by chart bars are allowed.
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self'",
      "style-src-attr 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self'",
      "media-src 'self'",
      "connect-src 'self'",
      "object-src 'none'",
      "base-uri 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
    ].join('; '),
  );
  if (req.secure) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
  next();
}

export function originGuard(req: Request, _res: Response, next: NextFunction) {
  const origin = req.headers.origin;
  if (!origin) return next(); // Bearer-authenticated CLI/server clients still need a valid token.
  let allowed = false;
  try {
    const url = new URL(origin);
    const configured = (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    const port = url.port || (url.protocol === 'https:' ? '443' : '80');
    const localApp = loopback && port === String(req.socket.localPort);
    const localDev = loopback && port === '5173' && process.env.NODE_ENV !== 'production';
    allowed =
      url.origin === origin &&
      ['http:', 'https:'].includes(url.protocol) &&
      (localApp || localDev || configured.includes(origin));
  } catch {
    /* Malformed and opaque origins are rejected. */
  }
  if (!allowed) throw new HttpError(403, 'This origin is not allowed.');
  next();
}

// Bounded per-process limiter. A shared store is required before running multiple API instances.
export function createRateLimiter(options: {
  max: number;
  windowMs: number;
  key?: (req: Request) => string;
  message?: string;
}) {
  const entries = new Map<string, { count: number; until: number }>();
  let nextSweep = 0;
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    if (now >= nextSweep) {
      for (const [key, entry] of entries) if (entry.until <= now) entries.delete(key);
      nextSweep = now + Math.min(60000, options.windowMs);
    }
    const key = options.key ? options.key(req) : req.ip || req.socket.remoteAddress || 'unknown';
    const saved = entries.get(key);
    const entry = saved && saved.until > now ? saved : { count: 0, until: now + options.windowMs };
    if (entry.count >= options.max || (!saved && entries.size >= 10000)) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((entry.until - now) / 1000))));
      throw new HttpError(429, options.message || 'Too many requests. Please try again later.');
    }
    entry.count++;
    entries.set(key, entry);
    next();
  };
}

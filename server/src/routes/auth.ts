import { Router } from 'express';
import type { Request, Response } from 'express';
import { requireAuth } from '../middleware/requireAuth.js';

export const authRouter = Router();

// Supabase Auth is the source of truth for user identity.
// Frontend uses @supabase/supabase-js directly for sign up/in/reset.
// This endpoint provides lightweight status for compatibility.
authRouter.get('/status', async (req: Request, res: Response) => {
  // Try to authenticate; if missing/invalid, return unauthenticated status.
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '')?.trim();
  if (!token) {
    res.json({ needsSetup: false, authenticated: false, email: null, hasLocalPassword: true });
    return;
  }
  try {
    await new Promise<void>((resolve, reject) => {
      const r = requireAuth(req, res, (err?: any) => err ? reject(err) : resolve());
      // requireAuth handles response on failure
      if (r && typeof (r as any).then === 'function') (r as Promise<void>).then(resolve).catch(reject);
    });
    if (res.headersSent) return;
    res.json({
      needsSetup: false,
      authenticated: true,
      email: req.user?.email ?? null,
      userId: req.user?.userId ?? null,
      hasLocalPassword: true,
    });
  } catch {
    if (!res.headersSent) res.json({ needsSetup: false, authenticated: false, email: null, hasLocalPassword: true });
  }
});

authRouter.post('/logout', (_req: Request, res: Response) => {
  // Supabase session is managed client-side; this endpoint is compatibility-only.
  res.json({ success: true });
});

authRouter.get('/me', requireAuth, (req: Request, res: Response) => {
  res.json({ user: req.user });
});

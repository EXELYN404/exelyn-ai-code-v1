import type { Request, Response, NextFunction } from 'express';
import { getSupabaseAdmin } from '../lib/supabase.js';

export interface AuthUser {
  userId: string; // Supabase auth.users.id (uuid)
  email: string | null;
  role?: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

// Dashboard/admin auth: Supabase access token Bearer.
export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '')?.trim()
    ?? (req.headers['x-dashboard-token'] as string | undefined)?.trim();
  if (!token) {
    res.status(401).json({ error: { message: 'Authentication required', type: 'authentication_error' } });
    return;
  }

  try {
    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data?.user) {
      res.status(401).json({ error: { message: 'Invalid or expired session', type: 'authentication_error' } });
      return;
    }
    req.user = {
      userId: data.user.id,
      email: data.user.email ?? null,
      role: (data.user.app_metadata as any)?.role,
    };
    next();
  } catch (err: any) {
    res.status(401).json({ error: { message: 'Authentication failed', type: 'authentication_error' } });
  }
}

// Optional auth: attaches user if valid token present, otherwise continues.
export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '')?.trim();
  if (!token) return next();
  try {
    const supabase = getSupabaseAdmin();
    const { data } = await supabase.auth.getUser(token);
    if (data?.user) {
      req.user = { userId: data.user.id, email: data.user.email ?? null, role: (data.user.app_metadata as any)?.role };
    }
  } catch {}
  next();
}

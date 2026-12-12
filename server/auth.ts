import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import type { NextFunction, Request, Response } from 'express';
import { db } from './db.ts';

const JWT_SECRET =
  process.env.JWT_SECRET && process.env.JWT_SECRET !== 'REPLACE_WITH_SECURE_RANDOM_SECRET'
    ? process.env.JWT_SECRET
    : crypto.randomBytes(32).toString('hex');

export const SESSION_COOKIE_NAME = 'sc_session';

export interface AuthUser {
  id: number;
  full_name: string;
  username: string;
  email: string;
  phone: string;
  role: 'admin' | 'faculty' | 'student';
  department_id: number | null;
  status: 'active' | 'pending' | 'inactive' | 'rejected';
}

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
  authSource?: 'bearer' | 'cookie';
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, originalHex] = parts;
  if (!salt || !originalHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function signAuthToken(user: AuthUser, expiresIn: '24h' | '7d' = '24h'): string {
  return jwt.sign(
    {
      sub: String(user.id),
      role: user.role,
      email: user.email,
    },
    JWT_SECRET,
    { expiresIn }
  );
}

export function verifyAuthToken(token: string): { sub: string; role: string; email: string } | null {
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    if (typeof payload === 'object' && payload !== null && 'sub' in payload) {
      return payload as { sub: string; role: string; email: string };
    }
    return null;
  } catch {
    return null;
  }
}

export function parseCookieHeader(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export function setRememberCookie(res: Response, token: string): void {
  const maxAgeSeconds = 7 * 24 * 60 * 60;
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAgeSeconds}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function clearRememberCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

export function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  let token: string | null = null;
  let source: 'bearer' | 'cookie' | undefined;

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
    source = 'bearer';
  } else {
    const cookieToken = parseCookieHeader(req.headers.cookie, SESSION_COOKIE_NAME);
    if (cookieToken) {
      token = cookieToken;
      source = 'cookie';
    }
  }

  if (!token) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }

  // CSRF defense for cookie-authenticated mutating requests
  if (source === 'cookie' && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.headers.origin;
    const expectedHost = (req.headers['x-forwarded-host'] as string) || req.headers.host;
    if (origin && expectedHost) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== expectedHost) {
          res.status(403).json({ error: 'Cross-origin request rejected.' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'Invalid origin header.' });
        return;
      }
    }
  }

  const decoded = verifyAuthToken(token);
  if (!decoded) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }

  const user = db
    .prepare(
      `SELECT id, full_name, username, email, phone, role, department_id, status FROM users WHERE id = ?`
    )
    .get(Number(decoded.sub)) as AuthUser | undefined;

  if (!user) {
    res.status(401).json({ error: 'Account no longer exists.' });
    return;
  }

  if (user.status !== 'active') {
    res.status(403).json({
      error:
        user.status === 'pending'
          ? 'Your account is pending Administrator approval.'
          : 'Your account is inactive. Contact administration.',
    });
    return;
  }

  req.user = user;
  req.authSource = source;
  next();
}

export function requireRole(...roles: Array<'admin' | 'faculty' | 'student'>) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Insufficient permissions for this action.' });
      return;
    }
    next();
  };
}

import fs from 'node:fs';
import path from 'node:path';
import type { NextFunction, Request, Response } from 'express';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const ADMIN_EMAIL = 'mekoogk@gmail.com';

export interface VerifiedRequestUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  isAdmin: boolean;
  name?: string;
}

export interface AuthenticatedRequest extends Request {
  authUser?: VerifiedRequestUser;
}

function resolveFirebaseProjectId(): string {
  if (process.env.FIREBASE_PROJECT_ID?.trim()) {
    return process.env.FIREBASE_PROJECT_ID.trim();
  }
  try {
    const raw = fs.readFileSync(path.resolve(process.cwd(), 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    if (parsed.projectId) return parsed.projectId;
  } catch {
    // fallback below
  }
  return 'reverberant-victor-8t3g1';
}

function getFirebaseAdminAuth() {
  if (getApps().length === 0) {
    initializeApp({ projectId: resolveFirebaseProjectId() });
  }
  return getAuth();
}

export async function verifyOptionalBearerAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    next();
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    next();
    return;
  }
  try {
    const decoded = await getFirebaseAdminAuth().verifyIdToken(token);
    const email = (decoded.email ?? '').toLowerCase();
    req.authUser = {
      uid: decoded.uid,
      email,
      emailVerified: Boolean(decoded.email_verified),
      isAdmin: Boolean(decoded.email_verified && email === ADMIN_EMAIL),
      name: typeof decoded.name === 'string' ? decoded.name : undefined,
    };
  } catch {
    // Leave authUser undefined if token invalid/expired
  }
  next();
}

export function requireVerifiedAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.authUser || !req.authUser.emailVerified) {
    res.status(401).json({
      error: 'Authentication required. Sign in with a verified Google account.',
    });
    return;
  }
  next();
}

export function requireAdminAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): void {
  if (!req.authUser || !req.authUser.isAdmin) {
    res.status(403).json({
      error: 'Admin access required for Fulani AI moderation and analytics.',
    });
    return;
  }
  next();
}

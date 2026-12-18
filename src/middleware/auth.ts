import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq, sql } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export type AppRole =
  | 'SUPER_ADMIN'
  | 'STORE_ADMIN'
  | 'MANAGER'
  | 'CASHIER'
  | 'INVENTORY_STAFF'
  | 'ACCOUNTANT'
  | 'CUSTOMER';

export const STAFF_ROLES: AppRole[] = [
  'SUPER_ADMIN',
  'STORE_ADMIN',
  'MANAGER',
  'CASHIER',
  'INVENTORY_STAFF',
  'ACCOUNTANT',
];

export const ADMIN_ROLES: AppRole[] = ['SUPER_ADMIN', 'STORE_ADMIN', 'MANAGER'];

export interface DbUser {
  id: number;
  uid: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: string;
  branchId: number | null;
  loyaltyPoints: number;
  birthday: string | null;
  anniversary: string | null;
  isActive: boolean;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: DbUser;
}

export async function syncFirebaseUser(decoded: DecodedIdToken): Promise<DbUser> {
  const uid = decoded.uid;
  const email = (decoded.email ?? '').toLowerCase();
  const fullName = decoded.name ?? (email ? email.split('@')[0] : 'Boutique Guest');

  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    if (existing.length > 0) {
      const current = existing[0];
      const updated = await db
        .update(users)
        .set({
          email: email || current.email,
          updatedAt: new Date(),
        })
        .where(eq(users.id, current.id))
        .returning();
      return updated[0];
    }

    // Bootstrap first SUPER_ADMIN atomically via env var OR if no SUPER_ADMIN exists yet
    const configuredAdmin = (process.env['INITIAL_ADMIN_EMAIL'] ?? '').trim().toLowerCase();
    const superAdminCountRes = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users)
      .where(eq(users.role, 'SUPER_ADMIN'));
    const hasSuperAdmin = (superAdminCountRes[0]?.count ?? 0) > 0;
    const shouldBeSuperAdmin =
      (configuredAdmin && email === configuredAdmin) || !hasSuperAdmin;

    const inserted = await db
      .insert(users)
      .values({
        uid,
        email,
        fullName,
        role: shouldBeSuperAdmin ? 'SUPER_ADMIN' : 'CUSTOMER',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, updatedAt: new Date() },
      })
      .returning();

    return inserted[0];
  } catch (error) {
    console.error('Failed to sync Firebase user:', error);
    throw new Error('Authentication profile sync failed.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please sign in to access this resource.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is missing.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    req.dbUser = await syncFirebaseUser(decoded);
    if (!req.dbUser.isActive) {
      res.status(403).json({ error: 'This account has been deactivated.' });
      return;
    }
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next();
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    req.dbUser = await syncFirebaseUser(decoded);
  } catch {
    // Ignore invalid optional token for public endpoints
  }
  next();
};

export const requireRole = (allowed: AppRole[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.dbUser) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    if (!allowed.includes(req.dbUser.role as AppRole)) {
      res.status(403).json({ error: 'You do not have permission for this action.' });
      return;
    }
    next();
  };
};

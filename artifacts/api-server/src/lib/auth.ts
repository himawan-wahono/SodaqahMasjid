import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import type { Request, Response, NextFunction } from "express";
import { db, usersTable, authSessionsTable, mosquesTable, type User } from "@workspace/db";
import { and, eq, gt } from "drizzle-orm";

export const SESSION_COOKIE = "sm_session";
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const a = Buffer.from(hash, "hex");
  const b = scryptSync(password, salt, 64);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function createLoginSession(res: Response, userId: number): Promise<void> {
  const token = randomBytes(32).toString("hex");
  await db.insert(authSessionsTable).values({
    token,
    userId,
    expiresAt: new Date(Date.now() + SESSION_TTL_MS),
  });
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    // The app preview runs inside an iframe, so the cookie must be allowed cross-site.
    sameSite: "none",
    secure: true,
    path: "/",
    maxAge: SESSION_TTL_MS,
  });
}

export async function destroyLoginSession(req: Request, res: Response): Promise<void> {
  const token = req.cookies?.[SESSION_COOKIE];
  if (token) await db.delete(authSessionsTable).where(eq(authSessionsTable.token, token));
  res.clearCookie(SESSION_COOKIE, { path: "/", sameSite: "none", secure: true });
}

export interface AuthedUser extends User {
  mosqueName: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthedUser;
    }
  }
}

export async function loadUser(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = req.cookies?.[SESSION_COOKIE];
  if (token) {
    const [row] = await db
      .select({ user: usersTable, mosqueName: mosquesTable.name })
      .from(authSessionsTable)
      .innerJoin(usersTable, eq(usersTable.id, authSessionsTable.userId))
      .innerJoin(mosquesTable, eq(mosquesTable.id, usersTable.mosqueId))
      .where(and(eq(authSessionsTable.token, token), gt(authSessionsTable.expiresAt, new Date())));
    if (row) req.user = { ...row.user, mosqueName: row.mosqueName };
  }
  next();
}

export function serializeUser(u: AuthedUser) {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    whatsapp: u.whatsapp,
    role: u.role as "owner" | "staff",
    mosqueId: u.mosqueId,
    mosqueName: u.mosqueName,
  };
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: "Please log in as Takmir", code: "unauthenticated" });
    return;
  }
  next();
}

/** Tenant isolation: the logged-in user must belong to the target mosque. */
export function assertMosqueAccess(
  req: Request,
  res: Response,
  mosqueId: number,
  opts: { ownerOnly?: boolean } = {},
): boolean {
  const u = req.user;
  if (!u) {
    res.status(401).json({ error: "Please log in as Takmir", code: "unauthenticated" });
    return false;
  }
  if (u.mosqueId !== mosqueId) {
    res.status(403).json({ error: "You do not manage this mosque", code: "forbidden_tenant" });
    return false;
  }
  if (opts.ownerOnly && u.role !== "owner") {
    res.status(403).json({ error: "Only the Ketua Takmir (owner) can do this", code: "owner_only" });
    return false;
  }
  return true;
}

export function generateInviteCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  const bytes = randomBytes(6);
  for (let i = 0; i < 6; i++) s += alphabet[bytes[i]! % alphabet.length];
  return `SM-${s}`;
}

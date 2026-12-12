import { cookies } from 'next/headers';
import type { NextResponse } from 'next/server';
import { getDb } from './db';
import { generateSessionToken, hashSessionToken } from './password';
import type { User } from './types';

export const SESSION_COOKIE_NAME = 'tf_session';
const SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export async function createSession(userId: string): Promise<{ token: string; expiresAt: Date }> {
  const db = await getDb();
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_DURATION_MS);

  await db.createSession(userId, tokenHash, expiresAt);
  return { token, expiresAt };
}

export async function deleteSessionByToken(token: string): Promise<void> {
  const db = await getDb();
  const tokenHash = hashSessionToken(token);
  await db.deleteSessionByTokenHash(tokenHash);
}

export async function getUserFromSessionToken(token: string | undefined | null): Promise<User | null> {
  if (!token || token.length < 32) return null;

  const db = await getDb();
  const tokenHash = hashSessionToken(token);
  const session = await db.findSessionByTokenHash(tokenHash);
  if (!session) return null;

  if (session.expiresAt.getTime() <= Date.now()) {
    await db.deleteSessionByTokenHash(tokenHash);
    return null;
  }

  const user = await db.findUserById(session.userId);
  if (!user) return null;

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

export async function getCurrentUser(): Promise<User | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return getUserFromSessionToken(token);
}

export function extractSessionTokenFromRequest(request: Request): string | null {
  const cookieHeader = request.headers.get('cookie');
  if (!cookieHeader) return null;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const [rawName, ...rest] = part.trim().split('=');
    if (rawName === SESSION_COOKIE_NAME) {
      return decodeURIComponent(rest.join('='));
    }
  }
  return null;
}

export async function getCurrentUserFromRequest(request: Request): Promise<User | null> {
  const headerToken = extractSessionTokenFromRequest(request);
  if (headerToken) {
    return getUserFromSessionToken(headerToken);
  }
  try {
    return await getCurrentUser();
  } catch {
    return null;
  }
}

export function setSessionCookie(response: NextResponse, token: string, expiresAt: Date): void {
  const isProd = process.env.NODE_ENV === 'production';
  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
    expires: expiresAt,
  });
}

export function clearSessionCookie(response: NextResponse): void {
  const isProd = process.env.NODE_ENV === 'production';
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
    maxAge: 0,
  });
}

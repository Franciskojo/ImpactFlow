import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import {
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  deleteSessionByToken,
  extractSessionTokenFromRequest,
} from '@/lib/auth';

export async function POST(request: Request) {
  let token = extractSessionTokenFromRequest(request);
  if (!token) {
    try {
      const cookieStore = await cookies();
      token = cookieStore.get(SESSION_COOKIE_NAME)?.value ?? null;
    } catch {
      token = null;
    }
  }

  if (token) {
    await deleteSessionByToken(token);
  }

  const response = NextResponse.json({ ok: true });
  clearSessionCookie(response);
  return response;
}

import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { hashPassword, hashSessionToken } from '@/lib/password';
import { validatePassword } from '@/lib/validation';
import { checkRateLimit } from '@/lib/rateLimit';

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const rate = checkRateLimit(`reset:${ip}`, 15, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Too many attempts. Please try again in ${rate.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const token = typeof body.token === 'string' ? body.token.trim() : '';
  if (!token || token.length < 32) {
    return NextResponse.json({ error: 'Invalid or expired reset link.' }, { status: 400 });
  }

  const passwordCheck = validatePassword(body.password, 'signup');
  if (!passwordCheck.ok) {
    return NextResponse.json({ error: passwordCheck.error }, { status: 400 });
  }

  const db = await getDb();
  const tokenHash = hashSessionToken(token);
  const userId = await db.consumePasswordResetToken(tokenHash);
  if (!userId) {
    return NextResponse.json(
      { error: 'This password reset link is invalid or has expired.' },
      { status: 400 }
    );
  }

  const newHash = await hashPassword(passwordCheck.value);
  await db.updateUserPassword(userId, newHash);

  return NextResponse.json({
    ok: true,
    message: 'Your password has been reset. You can now log in with your new password.',
  });
}

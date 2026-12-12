import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { generateSessionToken, hashSessionToken } from '@/lib/password';
import { validateEmail } from '@/lib/validation';
import { checkRateLimit } from '@/lib/rateLimit';
import { getAppBaseUrl, sendPasswordResetEmail } from '@/lib/email';

const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const rate = checkRateLimit(`forgot:${ip}`, 10, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Too many reset requests. Please try again in ${rate.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const emailCheck = validateEmail(body.email);
  if (!emailCheck.ok) {
    return NextResponse.json({ error: emailCheck.error }, { status: 400 });
  }

  const db = await getDb();
  const user = await db.findUserByEmail(emailCheck.value);

  if (user) {
    const rawToken = generateSessionToken();
    const tokenHash = hashSessionToken(rawToken);
    const expiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);

    await db.createPasswordResetToken(user.id, tokenHash, expiresAt);

    const baseUrl = getAppBaseUrl(request.url);
    const resetUrl = `${baseUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;
    await sendPasswordResetEmail(user.email, resetUrl);
  }

  // Always return generic success to prevent account enumeration
  return NextResponse.json({
    ok: true,
    message: 'If an account exists for that email, a password reset link has been sent.',
  });
}

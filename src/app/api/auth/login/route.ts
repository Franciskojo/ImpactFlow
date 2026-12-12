import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { verifyPassword } from '@/lib/password';
import { createSession, setSessionCookie } from '@/lib/auth';
import { validateEmail, validatePassword } from '@/lib/validation';
import { checkRateLimit } from '@/lib/rateLimit';

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const rate = checkRateLimit(`login:${ip}`, 25, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Too many login attempts. Please try again in ${rate.retryAfterSeconds}s.` },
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
    return NextResponse.json({ error: emailCheck.error, field: 'email' }, { status: 400 });
  }

  const passwordCheck = validatePassword(body.password, 'login');
  if (!passwordCheck.ok) {
    return NextResponse.json({ error: passwordCheck.error, field: 'password' }, { status: 400 });
  }

  const db = await getDb();
  const user = await db.findUserByEmail(emailCheck.value);
  if (!user) {
    return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
  }

  const valid = await verifyPassword(passwordCheck.value, user.passwordHash);
  if (!valid) {
    return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 });
  }

  const { token, expiresAt } = await createSession(user.id);
  const response = NextResponse.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      createdAt: user.createdAt,
    },
  });

  setSessionCookie(response, token, expiresAt);
  return response;
}

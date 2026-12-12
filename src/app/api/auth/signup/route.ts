import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { hashPassword } from '@/lib/password';
import { createSession, setSessionCookie } from '@/lib/auth';
import { validateEmail, validatePassword, validateUserName } from '@/lib/validation';
import { checkRateLimit } from '@/lib/rateLimit';
import { getAppBaseUrl, sendWelcomeEmail } from '@/lib/email';

export async function POST(request: Request) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local';
  const rate = checkRateLimit(`signup:${ip}`, 15, 60_000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Too many sign-up attempts. Please try again in ${rate.retryAfterSeconds}s.` },
      { status: 429 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const nameCheck = validateUserName(body.name);
  if (!nameCheck.ok) {
    return NextResponse.json({ error: nameCheck.error, field: 'name' }, { status: 400 });
  }

  const emailCheck = validateEmail(body.email);
  if (!emailCheck.ok) {
    return NextResponse.json({ error: emailCheck.error, field: 'email' }, { status: 400 });
  }

  const passwordCheck = validatePassword(body.password, 'signup');
  if (!passwordCheck.ok) {
    return NextResponse.json({ error: passwordCheck.error, field: 'password' }, { status: 400 });
  }

  const db = await getDb();
  const existing = await db.findUserByEmail(emailCheck.value);
  if (existing) {
    return NextResponse.json(
      { error: 'An account with this email already exists. Try logging in instead.', field: 'email' },
      { status: 409 }
    );
  }

  const passwordHash = await hashPassword(passwordCheck.value);
  let created;
  try {
    created = await db.createUser(emailCheck.value, passwordHash, nameCheck.value);
  } catch (err) {
    if (err && typeof err === 'object' && 'code' in err && (err as { code?: number }).code === 11000) {
      return NextResponse.json(
        { error: 'An account with this email already exists. Try logging in instead.', field: 'email' },
        { status: 409 }
      );
    }
    throw err;
  }
  const { token, expiresAt } = await createSession(created.id);

  // Send registration welcome email (best-effort; do not block signup if SMTP fails)
  await sendWelcomeEmail(created.email, getAppBaseUrl(request.url), created.name).catch(() => {});

  const response = NextResponse.json(
    {
      user: {
        id: created.id,
        name: created.name,
        email: created.email,
        createdAt: created.createdAt,
      },
    },
    { status: 201 }
  );

  setSessionCookie(response, token, expiresAt);
  return response;
}

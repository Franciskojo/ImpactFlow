import { NextResponse } from 'next/server';
import { getCurrentUserFromRequest } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { getAppBaseUrl, sendTodoReminderEmail } from '@/lib/email';
import { runAutomaticReminders } from '@/lib/reminderScheduler';

function isCronAuthorized(request: Request): boolean {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get('authorization');
  return Boolean(cronSecret) && authHeader === `Bearer ${cronSecret}`;
}

/**
 * GET /api/reminders/send
 * Triggered by external cron services (e.g. GitHub Actions, Render Cron, Vercel Cron)
 * with `Authorization: Bearer <CRON_SECRET>`.
 */
export async function GET(request: Request) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }
  const summary = await runAutomaticReminders(getAppBaseUrl(request.url));
  return NextResponse.json({ ok: true, mode: 'cron', ...summary });
}

/**
 * POST /api/reminders/send
 * - Cron with `Authorization: Bearer <CRON_SECRET>`: runs automatic reminders for all due users.
 * - Authenticated user: sends an immediate reminder for their own incomplete tasks.
 */
export async function POST(request: Request) {
  const appUrl = getAppBaseUrl(request.url);

  if (isCronAuthorized(request)) {
    const summary = await runAutomaticReminders(appUrl);
    return NextResponse.json({ ok: true, mode: 'cron', ...summary });
  }

  const user = await getCurrentUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  const db = await getDb();
  const incompleteLists = await db.getIncompleteTodosForUser(user.id);
  if (incompleteLists.length === 0) {
    return NextResponse.json({
      ok: true,
      sent: false,
      message: 'All caught up! You have no incomplete items to remind you about.',
    });
  }

  const result = await sendTodoReminderEmail(user.email, incompleteLists, appUrl);
  if (!result.sent) {
    return NextResponse.json(
      { error: result.error || 'Could not send reminder email.' },
      { status: 502 }
    );
  }

  await db.markReminderSent(user.id);

  const openCount = incompleteLists.reduce((sum, l) => sum + l.items.length, 0);
  return NextResponse.json({
    ok: true,
    sent: true,
    openCount,
    message: `Reminder email sent to ${user.email} (${openCount} open ${
      openCount === 1 ? 'task' : 'tasks'
    }).`,
  });
}

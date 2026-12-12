import { getDb } from './db';
import { getAppBaseUrl, sendTodoReminderEmail } from './email';

const DEFAULT_INTERVAL_MINUTES = 60;
const DEFAULT_COOLDOWN_HOURS = 24;

function getCooldownMs(): number {
  const hours = Number(process.env.REMINDER_COOLDOWN_HOURS || DEFAULT_COOLDOWN_HOURS);
  const safeHours = Number.isFinite(hours) && hours > 0 ? hours : DEFAULT_COOLDOWN_HOURS;
  return safeHours * 60 * 60 * 1000;
}

function getIntervalMs(): number {
  const minutes = Number(process.env.REMINDER_INTERVAL_MINUTES || DEFAULT_INTERVAL_MINUTES);
  const safeMinutes = Number.isFinite(minutes) && minutes >= 1 ? minutes : DEFAULT_INTERVAL_MINUTES;
  return safeMinutes * 60 * 1000;
}

/**
 * Automatically send reminder emails to users who have uncompleted tasks
 * and have not received a reminder within the cooldown window.
 * Skips the pre-seeded demo@taskflow.app account unless explicitly enabled.
 */
export async function runAutomaticReminders(appUrl?: string): Promise<{
  usersNotified: number;
  totalDue: number;
}> {
  const db = await getDb();
  const baseUrl = appUrl || getAppBaseUrl();
  const dueUsers = await db.getUsersDueForReminder(getCooldownMs());

  const recipients = dueUsers.filter(
    (u) => u.email !== 'demo@taskflow.app' || process.env.REMIND_DEMO_ACCOUNT === 'true'
  );

  let usersNotified = 0;
  for (const entry of recipients) {
    const result = await sendTodoReminderEmail(entry.email, entry.lists, baseUrl);
    if (result.sent) {
      await db.markReminderSent(entry.userId);
      usersNotified += 1;
    }
  }

  if (usersNotified > 0) {
    console.log(`[ImpactFlow] Automatic reminders sent to ${usersNotified} user(s).`);
  }

  return { usersNotified, totalDue: recipients.length };
}

declare global {
  // eslint-disable-next-line no-var
  var __taskflowReminderStarted: boolean | undefined;
}

/**
 * Starts a background interval in Node.js server runtimes (dev/start/Render)
 * to automatically send incomplete-task reminder emails.
 */
export function startReminderScheduler(): void {
  if (globalThis.__taskflowReminderStarted) return;
  if (process.env.VITEST || process.env.NODE_ENV === 'test') return;
  if (process.env.REMINDER_ENABLED === 'false') return;
  if (!process.env.MONGODB_URI?.trim()) return;

  globalThis.__taskflowReminderStarted = true;
  const intervalMs = getIntervalMs();

  console.log(
    `[ImpactFlow] Automatic todo reminder scheduler active (every ${Math.round(
      intervalMs / 60_000
    )} min, cooldown ${Math.round(getCooldownMs() / 3_600_000)}h).`
  );

  // Initial check 60 seconds after server boot, then on interval
  const initialTimer = setTimeout(() => {
    void runAutomaticReminders().catch((err) => {
      console.error('[ImpactFlow] Automatic reminder run failed:', err);
    });
  }, 60_000);
  initialTimer.unref?.();

  const recurringTimer = setInterval(() => {
    void runAutomaticReminders().catch((err) => {
      console.error('[ImpactFlow] Automatic reminder run failed:', err);
    });
  }, intervalMs);
  recurringTimer.unref?.();
}

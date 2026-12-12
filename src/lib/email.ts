import nodemailer, { type Transporter } from 'nodemailer';

export interface EmailPayload {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export interface SendEmailResult {
  sent: boolean;
  messageId?: string;
  error?: string;
}

export interface IncompleteListSummary {
  listName: string;
  items: Array<{
    text: string;
    dueDate: string | null;
    overdue: boolean;
  }>;
}

const sentEmailsInTest: EmailPayload[] = [];

export function getSentEmailsForTests(): EmailPayload[] {
  return [...sentEmailsInTest];
}

export function clearSentEmailsForTests(): void {
  sentEmailsInTest.length = 0;
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function resolveFromAddress(): string {
  const smtpEmail = process.env.SMTP_FROM_EMAIL?.trim();
  const smtpName = process.env.SMTP_FROM_NAME?.trim();
  if (smtpEmail && smtpName) {
    return `"${smtpName}" <${smtpEmail}>`;
  }
  if (smtpEmail) return smtpEmail;
  return process.env.EMAIL_FROM?.trim() || 'ImpactFlow <noreply@taskflow.app>';
}

export function getAppBaseUrl(requestUrl?: string): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  if (requestUrl) {
    try {
      const u = new URL(requestUrl);
      return u.origin;
    } catch {
      // fallback below
    }
  }
  return 'http://localhost:3000';
}

let cachedTransporter: Transporter | null = null;

function getSmtpTransporter(): Transporter | null {
  if (cachedTransporter) return cachedTransporter;

  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT || '465');
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();

  if (!host || !user || !pass) {
    return null;
  }

  cachedTransporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });

  return cachedTransporter;
}

/**
 * Reusable email sender configured via EMAIL_PROVIDER=smtp.
 * Captures emails in-memory during Vitest runs.
 */
export async function sendEmail(payload: EmailPayload): Promise<SendEmailResult> {
  if (process.env.VITEST || process.env.NODE_ENV === 'test') {
    sentEmailsInTest.push(payload);
    return { sent: true, messageId: `test-${sentEmailsInTest.length}` };
  }

  const provider = (process.env.EMAIL_PROVIDER || 'smtp').trim().toLowerCase();
  if (provider !== 'smtp') {
    return { sent: false, error: `Unsupported EMAIL_PROVIDER: ${provider}` };
  }

  const transporter = getSmtpTransporter();
  if (!transporter) {
    console.warn('[ImpactFlow] SMTP is not configured (missing SMTP_HOST/SMTP_USER/SMTP_PASS).');
    return { sent: false, error: 'SMTP is not configured on the server.' };
  }

  try {
    const info = await transporter.sendMail({
      from: resolveFromAddress(),
      to: payload.to,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to send email.';
    console.error('[ImpactFlow] Email send failed:', message);
    return { sent: false, error: message };
  }
}

function wrapEmailLayout(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
  <div style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
    <div style="background:#4f46e5;padding:20px 24px;color:#ffffff;">
      <strong style="font-size:18px;letter-spacing:-0.01em;">ImpactFlow</strong>
      <div style="font-size:13px;opacity:0.9;margin-top:2px;">${escapeHtml(title)}</div>
    </div>
    <div style="padding:24px;font-size:14px;line-height:1.6;">
      ${bodyHtml}
    </div>
    <div style="padding:14px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;font-size:12px;color:#64748b;">
      You received this email from ImpactFlow.
    </div>
  </div>
</body>
</html>`;
}

export async function sendWelcomeEmail(
  to: string,
  appUrl: string,
  name?: string
): Promise<SendEmailResult> {
  const safeUrl = escapeHtml(appUrl);
  const greeting = name ? `Hi ${name},` : 'Welcome!';
  const safeGreeting = name ? `Hi <strong>${escapeHtml(name)}</strong>,` : 'Welcome to <strong>ImpactFlow</strong>!';
  const subject = 'Welcome to ImpactFlow!';
  const text = [
    greeting,
    '',
    'Your ImpactFlow account has been created and your to-do lists are ready.',
    `Open ImpactFlow: ${appUrl}`,
  ].join('\n');

  const html = wrapEmailLayout(
    'Account Created',
    `<p style="margin:0 0 12px;">${safeGreeting}</p>
     <p style="margin:0 0 20px;">Your ImpactFlow account is ready. You can now create lists, track due dates, and sync your tasks across devices.</p>
     <a href="${safeUrl}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:600;padding:10px 18px;border-radius:10px;">Open ImpactFlow</a>`
  );

  return sendEmail({ to, subject, text, html });
}

export async function sendPasswordResetEmail(
  to: string,
  resetUrl: string
): Promise<SendEmailResult> {
  const safeUrl = escapeHtml(resetUrl);
  const subject = 'Reset your ImpactFlow password';
  const text = [
    'Reset your ImpactFlow password',
    '',
    'We received a request to reset your password. Use the link below within 1 hour:',
    resetUrl,
    '',
    'If you did not request this, you can safely ignore this email.',
  ].join('\n');

  const html = wrapEmailLayout(
    'Password Reset Request',
    `<p style="margin:0 0 12px;">We received a request to reset the password for your ImpactFlow account.</p>
     <p style="margin:0 0 20px;">Click the button below to choose a new password. This link expires in <strong>1 hour</strong>.</p>
     <a href="${safeUrl}" style="display:inline-block;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:600;padding:10px 18px;border-radius:10px;">Reset Password</a>
     <p style="margin:20px 0 0;font-size:12px;color:#64748b;">If you did not request a password reset, you can safely ignore this email.</p>`
  );

  return sendEmail({ to, subject, text, html });
}

export async function sendTodoReminderEmail(
  to: string,
  lists: IncompleteListSummary[],
  appUrl: string
): Promise<SendEmailResult> {
  const totalOpen = lists.reduce((sum, l) => sum + l.items.length, 0);
  const subject = `Reminder: You have ${totalOpen} incomplete ${totalOpen === 1 ? 'task' : 'tasks'} in ImpactFlow`;

  const textLines = [
    `Hi there,`,
    '',
    `You have ${totalOpen} incomplete ${totalOpen === 1 ? 'task' : 'tasks'} waiting in ImpactFlow:`,
    '',
  ];
  for (const list of lists) {
    textLines.push(`• ${list.listName} (${list.items.length})`);
    for (const item of list.items) {
      const due = item.dueDate ? ` [Due: ${item.dueDate}${item.overdue ? ' - OVERDUE' : ''}]` : '';
      textLines.push(`   - ${item.text}${due}`);
    }
    textLines.push('');
  }
  textLines.push(`Open ImpactFlow: ${appUrl}`);

  const listBlocks = lists
    .map((list) => {
      const itemsHtml = list.items
        .map((item) => {
          const dueBadge = item.dueDate
            ? `<span style="margin-left:8px;font-size:11px;padding:2px 6px;border-radius:6px;background:${
                item.overdue ? '#ffe4e6;color:#be123c' : '#f1f5f9;color:#475569'
              };">${item.overdue ? 'Overdue · ' : 'Due '}${escapeHtml(item.dueDate)}</span>`
            : '';
          return `<li style="margin:6px 0;">${escapeHtml(item.text)}${dueBadge}</li>`;
        })
        .join('');
      return `<div style="margin:0 0 16px;">
        <div style="font-weight:600;color:#1e293b;margin-bottom:6px;">${escapeHtml(list.listName)} (${list.items.length})</div>
        <ul style="margin:0;padding-left:18px;color:#334155;">${itemsHtml}</ul>
      </div>`;
    })
    .join('');

  const html = wrapEmailLayout(
    'Incomplete Tasks Reminder',
    `<p style="margin:0 0 16px;">You have <strong>${totalOpen}</strong> incomplete ${
      totalOpen === 1 ? 'task' : 'tasks'
    } across your lists:</p>
     ${listBlocks}
     <a href="${escapeHtml(appUrl)}" style="display:inline-block;margin-top:8px;background:#4f46e5;color:#ffffff;text-decoration:none;font-weight:600;padding:10px 18px;border-radius:10px;">View Your Lists</a>`
  );

  return sendEmail({ to, subject, text: textLines.join('\n'), html });
}

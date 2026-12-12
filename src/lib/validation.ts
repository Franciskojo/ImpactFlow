const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

export function normalizeEmail(raw: unknown): string {
  return typeof raw === 'string' ? raw.trim().toLowerCase() : '';
}

export function validateUserName(
  raw: unknown
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return { ok: false, error: 'User name is required.' };
  }
  const trimmed = raw.trim();
  if (trimmed.length < 2) {
    return { ok: false, error: 'User name must be at least 2 characters long.' };
  }
  if (trimmed.length > 60) {
    return { ok: false, error: 'User name must be 60 characters or fewer.' };
  }
  return { ok: true, value: trimmed };
}

export function validateEmail(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  const email = normalizeEmail(raw);
  if (!email) {
    return { ok: false, error: 'Email address is required.' };
  }
  if (email.length > 254 || !EMAIL_REGEX.test(email)) {
    return { ok: false, error: 'Please enter a valid email address.' };
  }
  return { ok: true, value: email };
}

export function validatePassword(
  raw: unknown,
  mode: 'signup' | 'login'
): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string' || raw.length === 0) {
    return { ok: false, error: 'Password is required.' };
  }
  if (mode === 'signup') {
    if (raw.length < 8) {
      return { ok: false, error: 'Password must be at least 8 characters long.' };
    }
    if (raw.length > 128) {
      return { ok: false, error: 'Password must be 128 characters or fewer.' };
    }
  }
  return { ok: true, value: raw };
}

export function validateListName(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return { ok: false, error: 'List name cannot be empty.' };
  }
  const trimmed = raw.trim();
  if (trimmed.length > 100) {
    return { ok: false, error: 'List name must be 100 characters or fewer.' };
  }
  return { ok: true, value: trimmed };
}

export function validateItemText(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    return { ok: false, error: 'Item text cannot be empty.' };
  }
  const trimmed = raw.trim();
  if (trimmed.length > 500) {
    return { ok: false, error: 'Item text must be 500 characters or fewer.' };
  }
  return { ok: true, value: trimmed };
}

export function validateDueDate(
  raw: unknown
): { ok: true; value: string | null } | { ok: false; error: string } {
  if (raw === null || raw === undefined || raw === '') {
    return { ok: true, value: null };
  }
  if (typeof raw !== 'string' || !ISO_DATE_REGEX.test(raw)) {
    return { ok: false, error: 'Due date must be in YYYY-MM-DD format.' };
  }
  const [y, m, d] = raw.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    return { ok: false, error: 'Please provide a valid calendar date.' };
  }
  return { ok: true, value: raw };
}

export function isValidEntityId(raw: unknown): raw is string {
  return typeof raw === 'string' && OBJECT_ID_REGEX.test(raw);
}

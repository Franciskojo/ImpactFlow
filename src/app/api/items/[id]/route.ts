import { NextResponse } from 'next/server';
import { getCurrentUserFromRequest } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { isValidEntityId, validateDueDate, validateItemText } from '@/lib/validation';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidEntityId(id)) {
    return NextResponse.json({ error: 'Invalid item ID.' }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const updates: { text?: string; done?: boolean; dueDate?: string | null } = {};

  if ('text' in body) {
    const textCheck = validateItemText(body.text);
    if (!textCheck.ok) {
      return NextResponse.json({ error: textCheck.error }, { status: 400 });
    }
    updates.text = textCheck.value;
  }

  if ('done' in body) {
    if (typeof body.done !== 'boolean') {
      return NextResponse.json({ error: 'done must be a boolean.' }, { status: 400 });
    }
    updates.done = body.done;
  }

  if ('dueDate' in body) {
    const dueDateCheck = validateDueDate(body.dueDate);
    if (!dueDateCheck.ok) {
      return NextResponse.json({ error: dueDateCheck.error }, { status: 400 });
    }
    updates.dueDate = dueDateCheck.value;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'No valid fields to update.' }, { status: 400 });
  }

  const db = await getDb();
  const updated = await db.updateItem(id, user.id, updates);
  if (!updated) {
    return NextResponse.json({ error: 'Item not found.' }, { status: 404 });
  }

  return NextResponse.json({ item: updated });
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidEntityId(id)) {
    return NextResponse.json({ error: 'Invalid item ID.' }, { status: 400 });
  }

  const db = await getDb();
  const deleted = await db.deleteItem(id, user.id);
  if (!deleted) {
    return NextResponse.json({ error: 'Item not found.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}

import { NextResponse } from 'next/server';
import { getCurrentUserFromRequest } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { isValidEntityId, validateDueDate, validateItemText } from '@/lib/validation';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidEntityId(id)) {
    return NextResponse.json({ error: 'Invalid list ID.' }, { status: 400 });
  }

  const db = await getDb();
  const items = await db.getItemsByList(id, user.id);
  if (items === null) {
    return NextResponse.json({ error: 'List not found.' }, { status: 404 });
  }

  return NextResponse.json({ items });
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUserFromRequest(request);
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidEntityId(id)) {
    return NextResponse.json({ error: 'Invalid list ID.' }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: 'Invalid JSON request body.' }, { status: 400 });
  }

  const textCheck = validateItemText(body.text);
  if (!textCheck.ok) {
    return NextResponse.json({ error: textCheck.error }, { status: 400 });
  }

  const dueDateCheck = validateDueDate(body.dueDate);
  if (!dueDateCheck.ok) {
    return NextResponse.json({ error: dueDateCheck.error }, { status: 400 });
  }

  const db = await getDb();
  const item = await db.createItem(id, user.id, textCheck.value, dueDateCheck.value);
  if (!item) {
    return NextResponse.json({ error: 'List not found.' }, { status: 404 });
  }

  return NextResponse.json({ item }, { status: 201 });
}

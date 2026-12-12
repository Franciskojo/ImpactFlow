import { NextResponse } from 'next/server';
import { getCurrentUserFromRequest } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { isValidEntityId } from '@/lib/validation';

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

  if (!Array.isArray(body.itemIds)) {
    return NextResponse.json({ error: 'itemIds must be an array of item IDs.' }, { status: 400 });
  }

  const itemIds: string[] = [];
  const seen = new Set<string>();
  for (const rawId of body.itemIds) {
    if (!isValidEntityId(rawId) || seen.has(rawId)) {
      return NextResponse.json({ error: 'Invalid itemIds list.' }, { status: 400 });
    }
    seen.add(rawId);
    itemIds.push(rawId);
  }

  const db = await getDb();
  const ok = await db.reorderItems(id, user.id, itemIds);
  if (!ok) {
    return NextResponse.json({ error: 'List not found.' }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}

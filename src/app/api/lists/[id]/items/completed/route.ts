import { NextResponse } from 'next/server';
import { getCurrentUserFromRequest } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { isValidEntityId } from '@/lib/validation';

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
    return NextResponse.json({ error: 'Invalid list ID.' }, { status: 400 });
  }

  const db = await getDb();
  const deletedCount = await db.clearCompletedItems(id, user.id);
  if (deletedCount === null) {
    return NextResponse.json({ error: 'List not found.' }, { status: 404 });
  }

  return NextResponse.json({ deletedCount });
}

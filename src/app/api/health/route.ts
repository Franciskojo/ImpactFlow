import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

export async function GET() {
  try {
    const db = await getDb();
    await db.ping();
    return NextResponse.json({ status: 'ok', database: db.mode });
  } catch (err) {
    console.error('[ImpactFlow] Health check failed:', err);
    return NextResponse.json({ status: 'error' }, { status: 503 });
  }
}

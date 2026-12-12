'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Database } from 'lucide-react';

type DbState =
  | { status: 'checking' }
  | { status: 'connected'; database: string }
  | { status: 'disconnected' };

export function DbStatusBadge({ className = '' }: { className?: string }) {
  const [state, setState] = useState<DbState>({ status: 'checking' });

  const checkHealth = useCallback(async () => {
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      const data = (await res.json().catch(() => ({}))) as {
        status?: string;
        database?: string;
      };
      if (res.ok && data.status === 'ok') {
        setState({ status: 'connected', database: data.database ?? 'mongodb' });
      } else {
        setState({ status: 'disconnected' });
      }
    } catch {
      setState({ status: 'disconnected' });
    }
  }, []);

  useEffect(() => {
    void checkHealth();
    const id = window.setInterval(() => {
      void checkHealth();
    }, 30_000);
    return () => window.clearInterval(id);
  }, [checkHealth]);

  const badgeStyle =
    state.status === 'connected'
      ? 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
      : state.status === 'disconnected'
      ? 'border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300'
      : 'border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300';

  const dotColor =
    state.status === 'connected'
      ? 'bg-emerald-500'
      : state.status === 'disconnected'
      ? 'bg-rose-500'
      : 'bg-slate-400 animate-pulse';

  const label =
    state.status === 'connected'
      ? 'DB Connected (MongoDB)'
      : state.status === 'disconnected'
      ? 'DB Disconnected'
      : 'Checking DB…';

  return (
    <button
      type="button"
      onClick={() => void checkHealth()}
      title="Click to re-check database connection"
      aria-live="polite"
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition hover:opacity-85 ${badgeStyle} ${className}`}
    >
      <span className={`h-2 w-2 rounded-full ${dotColor}`} aria-hidden="true" />
      <Database className="w-3 h-3" aria-hidden="true" />
      <span>{label}</span>
    </button>
  );
}

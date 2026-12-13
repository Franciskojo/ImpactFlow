'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Loader2, UserPlus, Users, X } from 'lucide-react';
import type { SharedUser, TodoList } from '@/lib/types';

interface ShareListModalProps {
  list: TodoList | null;
  onClose: () => void;
  onShare: (listId: string, email: string) => Promise<{ ok: true; sharedWith: SharedUser[] } | { ok: false; error: string }>;
  onUnshare: (listId: string, userId: string) => Promise<{ ok: true; sharedWith: SharedUser[] } | { ok: false; error: string }>;
}

export function ShareListModal({ list, onClose, onShare, onUnshare }: ShareListModalProps) {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!list) return;
    setEmail('');
    setError(null);
    inputRef.current?.focus();

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [list, onClose]);

  if (!list) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed) {
      setError('Please enter an email address.');
      return;
    }
    setSubmitting(true);
    setError(null);
    const res = await onShare(list.id, trimmed);
    setSubmitting(false);
    if (res.ok) {
      setEmail('');
    } else {
      setError(res.error);
    }
  };

  const handleRemove = async (userId: string) => {
    setRemovingId(userId);
    setError(null);
    const res = await onUnshare(list.id, userId);
    setRemovingId(null);
    if (!res.ok) {
      setError(res.error);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400">
              <Users className="w-4 h-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="share-modal-title"
                className="text-base font-semibold text-slate-900 dark:text-white"
              >
                Share &ldquo;{list.name}&rdquo;
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Collaborators can view and edit tasks in this list.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex gap-2">
          <label htmlFor="share-email-input" className="sr-only">
            User email to share with
          </label>
          <input
            id="share-email-input"
            ref={inputRef}
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="teammate@example.com"
            className="min-w-0 flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-indigo-500 outline-none"
          />
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-4 py-2 text-sm font-semibold text-white shrink-0 transition"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <UserPlus className="w-4 h-4" aria-hidden="true" />
            )}
            Share
          </button>
        </form>

        {error && (
          <p role="alert" className="mt-2.5 text-xs text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}

        <div className="mt-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500 mb-2">
            Shared with ({list.sharedWith.length})
          </p>

          {list.sharedWith.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
              Not shared with anyone yet.
            </p>
          ) : (
            <ul className="space-y-2 max-h-52 overflow-y-auto">
              {list.sharedWith.map((person) => (
                <li
                  key={person.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
                      {person.name}
                    </p>
                    <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                      {person.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRemove(person.id)}
                    disabled={removingId === person.id}
                    className="rounded-lg px-2.5 py-1 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 disabled:opacity-50 transition shrink-0"
                  >
                    {removingId === person.id ? 'Removing…' : 'Remove'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

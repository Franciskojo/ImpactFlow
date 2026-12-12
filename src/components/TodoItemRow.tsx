'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Calendar,
  Check,
  GripVertical,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import type { TodoItem } from '@/lib/types';
import { formatDueDate, isDueToday, isOverdue } from '@/lib/dates';

interface TodoItemRowProps {
  item: TodoItem;
  canMoveUp: boolean;
  canMoveDown: boolean;
  isDragging: boolean;
  isDragOver: boolean;
  onToggleDone: (item: TodoItem) => void;
  onUpdate: (itemId: string, updates: { text: string; dueDate: string | null }) => Promise<boolean>;
  onDelete: (itemId: string) => void;
  onMove: (itemId: string, direction: 'up' | 'down') => void;
  onDragStart: (itemId: string) => void;
  onDragOver: (e: React.DragEvent, itemId: string) => void;
  onDrop: (itemId: string) => void;
  onDragEnd: () => void;
}

export function TodoItemRow({
  item,
  canMoveUp,
  canMoveDown,
  isDragging,
  isDragOver,
  onToggleDone,
  onUpdate,
  onDelete,
  onMove,
  onDragStart,
  onDragOver,
  onDrop,
  onDragEnd,
}: TodoItemRowProps) {
  const [editing, setEditing] = useState(false);
  const [draftText, setDraftText] = useState(item.text);
  const [draftDueDate, setDraftDueDate] = useState(item.dueDate ?? '');
  const [saving, setSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [editing]);

  const startEditing = () => {
    setDraftText(item.text);
    setDraftDueDate(item.dueDate ?? '');
    setEditError(null);
    setEditing(true);
  };

  const cancelEditing = () => {
    setEditing(false);
    setEditError(null);
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftText.trim();
    if (!trimmed) {
      setEditError('Item text cannot be empty.');
      return;
    }
    setSaving(true);
    setEditError(null);
    const ok = await onUpdate(item.id, {
      text: trimmed,
      dueDate: draftDueDate || null,
    });
    setSaving(false);
    if (ok) {
      setEditing(false);
    }
  };

  const overdue = isOverdue(item.dueDate, item.done);
  const dueToday = !item.done && isDueToday(item.dueDate);

  if (editing) {
    return (
      <li className="rounded-xl border border-indigo-400 dark:border-indigo-500 bg-white dark:bg-slate-900 p-3 shadow-sm">
        <form onSubmit={saveEdit} className="space-y-2.5">
          <div>
            <label htmlFor={`edit-item-${item.id}`} className="sr-only">
              Edit task text
            </label>
            <input
              id={`edit-item-${item.id}`}
              ref={inputRef}
              type="text"
              value={draftText}
              onChange={(e) => setDraftText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') cancelEditing();
              }}
              maxLength={500}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-base sm:text-sm text-slate-900 dark:text-white outline-none focus:border-indigo-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <label
                htmlFor={`edit-date-${item.id}`}
                className="text-xs font-medium text-slate-600 dark:text-slate-400 flex items-center gap-1"
              >
                <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                Due date
              </label>
              <input
                id={`edit-date-${item.id}`}
                type="date"
                value={draftDueDate}
                onChange={(e) => setDraftDueDate(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1 text-xs text-slate-800 dark:text-slate-200"
              />
              {draftDueDate && (
                <button
                  type="button"
                  onClick={() => setDraftDueDate('')}
                  className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={cancelEditing}
                disabled={saving}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-3.5 h-3.5" />
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-3 py-1.5 text-xs font-semibold text-white"
              >
                <Check className="w-3.5 h-3.5" />
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>

          {editError && (
            <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">
              {editError}
            </p>
          )}
        </form>
      </li>
    );
  }

  return (
    <li
      draggable
      onDragStart={() => onDragStart(item.id)}
      onDragOver={(e) => onDragOver(e, item.id)}
      onDrop={() => onDrop(item.id)}
      onDragEnd={onDragEnd}
      className={`group flex items-start gap-2.5 rounded-xl border px-3 py-3 transition ${
        isDragOver
          ? 'border-indigo-500 ring-2 ring-indigo-500/30 bg-indigo-50/40 dark:bg-indigo-950/30'
          : item.done
          ? 'border-slate-200/70 dark:border-slate-800/70 bg-slate-100/70 dark:bg-slate-900/40'
          : overdue
          ? 'border-rose-200 dark:border-rose-900/80 bg-white dark:bg-slate-900'
          : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
      } ${isDragging ? 'opacity-40' : 'opacity-100'}`}
    >
      <div
        className="hidden sm:block mt-0.5 text-slate-300 dark:text-slate-600 group-hover:text-slate-400 dark:group-hover:text-slate-500 cursor-grab active:cursor-grabbing shrink-0"
        title="Drag to reorder"
        aria-hidden="true"
      >
        <GripVertical className="w-4 h-4" />
      </div>

      <button
        type="button"
        role="checkbox"
        aria-checked={item.done}
        aria-label={item.done ? `Mark "${item.text}" as not done` : `Mark "${item.text}" as done`}
        onClick={() => onToggleDone(item)}
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border transition ${
          item.done
            ? 'border-emerald-500 bg-emerald-500 text-white'
            : 'border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-950 hover:border-indigo-500'
        }`}
      >
        {item.done && <Check className="w-3.5 h-3.5 stroke-[3]" aria-hidden="true" />}
      </button>

      <div className="min-w-0 flex-1">
        <p
          onDoubleClick={startEditing}
          className={`text-sm leading-snug break-words ${
            item.done
              ? 'line-through text-slate-400 dark:text-slate-500'
              : 'text-slate-800 dark:text-slate-100'
          }`}
        >
          {item.text}
        </p>

        {item.dueDate && (
          <div className="mt-1.5 flex items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium ${
                overdue
                  ? 'bg-rose-100 dark:bg-rose-950/70 text-rose-700 dark:text-rose-300'
                  : dueToday
                  ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                  : item.done
                  ? 'bg-slate-200/70 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {overdue ? (
                <AlertCircle className="w-3 h-3" aria-hidden="true" />
              ) : (
                <Calendar className="w-3 h-3" aria-hidden="true" />
              )}
              {overdue ? `Overdue · ${formatDueDate(item.dueDate)}` : formatDueDate(item.dueDate)}
            </span>
          </div>
        )}
      </div>

      <div className="flex items-center gap-0.5 shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition">
        <button
          type="button"
          onClick={() => onMove(item.id, 'up')}
          disabled={!canMoveUp}
          aria-label={`Move "${item.text}" up`}
          title="Move up"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
        >
          <ArrowUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onMove(item.id, 'down')}
          disabled={!canMoveDown}
          aria-label={`Move "${item.text}" down`}
          title="Move down"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
        >
          <ArrowDown className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={startEditing}
          aria-label={`Edit "${item.text}"`}
          title="Edit item"
          className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800"
        >
          <Pencil className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onDelete(item.id)}
          aria-label={`Delete "${item.text}"`}
          title="Delete item"
          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </li>
  );
}

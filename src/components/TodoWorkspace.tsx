'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Calendar,
  Check,
  CheckCheck,
  FolderPlus,
  ListTodo,
  Loader2,
  LogOut,
  Menu,
  Moon,
  Pencil,
  Plus,
  Share2,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import type { FilterMode, SharedUser, TodoItem, TodoList, User } from '@/lib/types';
import { useTheme } from './ThemeProvider';
import { TodoItemRow } from './TodoItemRow';
import { ShareListModal } from './ShareListModal';
import { Logo } from './Logo';
import {
  confirmAction,
  showErrorAlert,
  showSuccessToast,
} from '@/lib/swal';

interface TodoWorkspaceProps {
  initialUser: User;
}

export function TodoWorkspace({ initialUser }: TodoWorkspaceProps) {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();

  const [lists, setLists] = useState<TodoList[]>([]);
  const [loadingLists, setLoadingLists] = useState(true);
  const [activeListId, setActiveListId] = useState<string | null>(null);

  const [items, setItems] = useState<TodoItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);

  const [filter, setFilter] = useState<FilterMode>('all');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Create list state
  const [newListName, setNewListName] = useState('');
  const [creatingList, setCreatingList] = useState(false);

  // Rename list state
  const [renamingListId, setRenamingListId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  // Share list modal state
  const [shareModalListId, setShareModalListId] = useState<string | null>(null);

  // Add item state
  const [newItemText, setNewItemText] = useState('');
  const [newItemDueDate, setNewItemDueDate] = useState('');
  const [addingItem, setAddingItem] = useState(false);

  // Drag-and-drop state
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  // Status / error feedback
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState('');

  const announce = (msg: string) => {
    setAnnouncement(msg);
  };

  const apiFetch = useCallback(
    async <T,>(url: string, init?: RequestInit): Promise<{ ok: true; data: T } | { ok: false; error: string }> => {
      try {
        const res = await fetch(url, {
          credentials: 'include',
          ...init,
          headers: {
            ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
            ...init?.headers,
          },
        });
        if (res.status === 401) {
          router.push('/login');
          router.refresh();
          return { ok: false, error: 'Session expired. Please log in again.' };
        }
        const json = (await res.json().catch(() => ({}))) as T & { error?: string };
        if (!res.ok) {
          return { ok: false, error: json.error || 'Request failed.' };
        }
        return { ok: true, data: json };
      } catch {
        return { ok: false, error: 'Network error. Please try again.' };
      }
    },
    [router]
  );

  // Load all lists on mount
  const fetchLists = useCallback(async () => {
    const res = await apiFetch<{ lists: TodoList[] }>('/api/lists');
    if (res.ok) {
      setLists(res.data.lists);
      setActiveListId((prev) => {
        if (prev && res.data.lists.some((l) => l.id === prev)) return prev;
        return res.data.lists[0]?.id ?? null;
      });
    } else {
      setErrorBanner(res.error);
    }
    setLoadingLists(false);
  }, [apiFetch]);

  useEffect(() => {
    void fetchLists();
  }, [fetchLists]);

  // Load items when active list changes
  useEffect(() => {
    if (activeListId === null) {
      setItems([]);
      return;
    }
    let cancelled = false;
    setLoadingItems(true);
    setErrorBanner(null);

    apiFetch<{ items: TodoItem[] }>(`/api/lists/${activeListId}/items`).then((res) => {
      if (cancelled) return;
      if (res.ok) {
        setItems(res.data.items);
      } else {
        setErrorBanner(res.error);
      }
      setLoadingItems(false);
    });

    return () => {
      cancelled = true;
    };
  }, [activeListId, apiFetch]);

  const activeList = useMemo(
    () => lists.find((l) => l.id === activeListId) ?? null,
    [lists, activeListId]
  );

  const shareModalList = useMemo(
    () => lists.find((l) => l.id === shareModalListId) ?? null,
    [lists, shareModalListId]
  );

  const handleShareList = async (listId: string, email: string) => {
    const res = await apiFetch<{ sharedWith: SharedUser[] }>(`/api/lists/${listId}/share`, {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    if (res.ok) {
      setLists((prev) =>
        prev.map((l) => (l.id === listId ? { ...l, sharedWith: res.data.sharedWith } : l))
      );
      void showSuccessToast(`Shared list with ${email}`);
      return { ok: true as const, sharedWith: res.data.sharedWith };
    }
    return { ok: false as const, error: res.error };
  };

  const handleUnshareList = async (listId: string, userId: string) => {
    const res = await apiFetch<{ sharedWith: SharedUser[] }>(`/api/lists/${listId}/share`, {
      method: 'DELETE',
      body: JSON.stringify({ userId }),
    });
    if (res.ok) {
      setLists((prev) =>
        prev.map((l) => (l.id === listId ? { ...l, sharedWith: res.data.sharedWith } : l))
      );
      void showSuccessToast('Removed collaborator');
      return { ok: true as const, sharedWith: res.data.sharedWith };
    }
    return { ok: false as const, error: res.error };
  };

  const syncListCounts = useCallback((listId: string, updatedItems: TodoItem[]) => {
    const openCount = updatedItems.filter((i) => !i.done).length;
    const totalCount = updatedItems.length;
    setLists((prev) =>
      prev.map((l) => (l.id === listId ? { ...l, openCount, totalCount } : l))
    );
  }, []);

  const handleCreateList = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newListName.trim();
    if (!trimmed) {
      setErrorBanner('Please enter a name for your new list.');
      return;
    }
    setCreatingList(true);
    setErrorBanner(null);
    const res = await apiFetch<{ list: TodoList }>('/api/lists', {
      method: 'POST',
      body: JSON.stringify({ name: trimmed }),
    });
    setCreatingList(false);

    if (res.ok) {
      setLists((prev) => [...prev, res.data.list]);
      setActiveListId(res.data.list.id);
      setNewListName('');
      setFilter('all');
      setMobileMenuOpen(false);
      announce(`Created list ${res.data.list.name}`);
      void showSuccessToast(`Created "${res.data.list.name}"`);
    } else {
      setErrorBanner(res.error);
      void showErrorAlert('Could not create list', res.error);
    }
  };

  const startRenameList = (list: TodoList) => {
    setRenamingListId(list.id);
    setRenameDraft(list.name);
  };

  const handleRenameList = async (e: React.FormEvent, listId: string) => {
    e.preventDefault();
    const trimmed = renameDraft.trim();
    if (!trimmed) {
      setErrorBanner('List name cannot be empty.');
      return;
    }
    setErrorBanner(null);
    const res = await apiFetch<{ list: TodoList }>(`/api/lists/${listId}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: trimmed }),
    });
    if (res.ok) {
      setLists((prev) => prev.map((l) => (l.id === listId ? res.data.list : l)));
      setRenamingListId(null);
      announce(`Renamed list to ${res.data.list.name}`);
      void showSuccessToast(`Renamed to "${res.data.list.name}"`);
    } else {
      setErrorBanner(res.error);
      void showErrorAlert('Could not rename list', res.error);
    }
  };

  const handleRequestDeleteList = async (list: TodoList) => {
    const confirmed = await confirmAction({
      title: `Delete "${list.name}"?`,
      text: 'This will permanently delete the list and all of its tasks. This action cannot be undone.',
      confirmButtonText: 'Delete list',
      danger: true,
    });
    if (!confirmed) return;

    setErrorBanner(null);
    const res = await apiFetch<{ ok: boolean }>(`/api/lists/${list.id}`, {
      method: 'DELETE',
    });

    if (res.ok) {
      setLists((prev) => {
        const remaining = prev.filter((l) => l.id !== list.id);
        if (activeListId === list.id) {
          setActiveListId(remaining[0]?.id ?? null);
        }
        return remaining;
      });
      announce(`Deleted list ${list.name}`);
      void showSuccessToast(`Deleted "${list.name}"`);
    } else {
      setErrorBanner(res.error);
      void showErrorAlert('Could not delete list', res.error);
    }
  };

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeListId) return;
    const trimmed = newItemText.trim();
    if (!trimmed) {
      setErrorBanner('Please enter a task description.');
      return;
    }

    setAddingItem(true);
    setErrorBanner(null);
    const res = await apiFetch<{ item: TodoItem }>(`/api/lists/${activeListId}/items`, {
      method: 'POST',
      body: JSON.stringify({
        text: trimmed,
        dueDate: newItemDueDate || null,
      }),
    });
    setAddingItem(false);

    if (res.ok) {
      const next = [...items, res.data.item];
      setItems(next);
      syncListCounts(activeListId, next);
      setNewItemText('');
      setNewItemDueDate('');
      announce(`Added task ${res.data.item.text}`);
    } else {
      setErrorBanner(res.error);
    }
  };

  const handleToggleDone = async (item: TodoItem) => {
    const nextDone = !item.done;
    setItems((prev) => {
      const next = prev.map((i) => (i.id === item.id ? { ...i, done: nextDone } : i));
      if (activeListId) syncListCounts(activeListId, next);
      return next;
    });

    const res = await apiFetch<{ item: TodoItem }>(`/api/items/${item.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ done: nextDone }),
    });
    if (res.ok) {
      setItems((prev) => {
        const next = prev.map((i) => (i.id === item.id ? res.data.item : i));
        if (activeListId) syncListCounts(activeListId, next);
        return next;
      });
      announce(nextDone ? `Marked ${item.text} as done` : `Marked ${item.text} as open`);
    } else {
      setItems((prev) => {
        const reverted = prev.map((i) => (i.id === item.id ? { ...i, done: item.done } : i));
        if (activeListId) syncListCounts(activeListId, reverted);
        return reverted;
      });
      setErrorBanner(res.error);
    }
  };

  const handleUpdateItem = async (
    itemId: string,
    updates: { text: string; dueDate: string | null }
  ): Promise<boolean> => {
    setErrorBanner(null);
    const res = await apiFetch<{ item: TodoItem }>(`/api/items/${itemId}`, {
      method: 'PATCH',
      body: JSON.stringify(updates),
    });
    if (res.ok) {
      setItems((prev) => prev.map((i) => (i.id === itemId ? res.data.item : i)));
      announce(`Updated task ${res.data.item.text}`);
      return true;
    }
    setErrorBanner(res.error);
    return false;
  };

  const handleDeleteItem = async (itemId: string) => {
    const target = items.find((i) => i.id === itemId);
    const confirmed = await confirmAction({
      title: 'Delete this task?',
      text: target
        ? `"${target.text}" will be permanently removed.`
        : 'This task will be permanently removed.',
      confirmButtonText: 'Delete task',
      danger: true,
    });
    if (!confirmed) return;

    const previous = items;
    const next = items.filter((i) => i.id !== itemId);
    setItems(next);
    if (activeListId) syncListCounts(activeListId, next);

    const res = await apiFetch<{ ok: boolean }>(`/api/items/${itemId}`, {
      method: 'DELETE',
    });
    if (res.ok) {
      announce('Deleted task');
      void showSuccessToast('Task deleted');
    } else {
      setItems(previous);
      if (activeListId) syncListCounts(activeListId, previous);
      setErrorBanner(res.error);
      void showErrorAlert('Could not delete task', res.error);
    }
  };

  const handleClearCompleted = async () => {
    if (!activeListId) return;
    const completedCount = items.filter((i) => i.done).length;
    if (completedCount === 0) return;

    const confirmed = await confirmAction({
      title: `Clear ${completedCount} completed ${completedCount === 1 ? 'task' : 'tasks'}?`,
      text: 'Completed tasks will be permanently removed from this list.',
      confirmButtonText: 'Clear completed',
      danger: true,
    });
    if (!confirmed) return;

    const previous = items;
    const next = items.filter((i) => !i.done);
    setItems(next);
    syncListCounts(activeListId, next);

    const res = await apiFetch<{ deletedCount: number }>(
      `/api/lists/${activeListId}/items/completed`,
      { method: 'DELETE' }
    );
    if (res.ok) {
      announce(`Cleared ${res.data.deletedCount} completed items`);
      void showSuccessToast(`Cleared ${res.data.deletedCount} completed`);
    } else {
      setItems(previous);
      syncListCounts(activeListId, previous);
      setErrorBanner(res.error);
      void showErrorAlert('Could not clear completed tasks', res.error);
    }
  };

  const persistOrder = async (orderedItems: TodoItem[]) => {
    if (!activeListId) return;
    const reindexed = orderedItems.map((item, idx) => ({ ...item, position: idx }));
    setItems(reindexed);
    const res = await apiFetch<{ ok: boolean }>(`/api/lists/${activeListId}/items/reorder`, {
      method: 'POST',
      body: JSON.stringify({ itemIds: reindexed.map((i) => i.id) }),
    });
    if (!res.ok) {
      setErrorBanner(res.error);
    }
  };

  const displayedItems = useMemo(() => {
    const sorted = [...items].sort((a, b) => a.position - b.position);
    if (filter === 'open') return sorted.filter((i) => !i.done);
    if (filter === 'done') return sorted.filter((i) => i.done);
    return [...sorted.filter((i) => !i.done), ...sorted.filter((i) => i.done)];
  }, [items, filter]);

  const handleDropOnItem = async (targetId: string) => {
    if (draggingId === null || draggingId === targetId) {
      setDraggingId(null);
      setDragOverId(null);
      return;
    }
    const currentOrder = [...displayedItems];
    const fromIndex = currentOrder.findIndex((i) => i.id === draggingId);
    const toIndex = currentOrder.findIndex((i) => i.id === targetId);
    if (fromIndex === -1 || toIndex === -1) return;

    const [moved] = currentOrder.splice(fromIndex, 1);
    currentOrder.splice(toIndex, 0, moved);

    const visibleIds = new Set(currentOrder.map((i) => i.id));
    const hiddenItems = items.filter((i) => !visibleIds.has(i.id));
    const fullOrder = [...currentOrder, ...hiddenItems];

    setDraggingId(null);
    setDragOverId(null);
    await persistOrder(fullOrder);
    announce(`Moved ${moved.text}`);
  };

  const handleMoveItem = async (itemId: string, direction: 'up' | 'down') => {
    const currentOrder = [...displayedItems];
    const index = currentOrder.findIndex((i) => i.id === itemId);
    const targetIndex = direction === 'up' ? index - 1 : index + 1;
    if (index === -1 || targetIndex < 0 || targetIndex >= currentOrder.length) return;

    const [moved] = currentOrder.splice(index, 1);
    currentOrder.splice(targetIndex, 0, moved);

    const visibleIds = new Set(currentOrder.map((i) => i.id));
    const hiddenItems = items.filter((i) => !visibleIds.has(i.id));
    await persistOrder([...currentOrder, ...hiddenItems]);
    announce(`Moved ${moved.text} ${direction}`);
  };

  const handleLogout = async () => {
    const confirmed = await confirmAction({
      title: 'Log out of ImpactFlow?',
      text: 'You will need to sign back in to access your lists.',
      confirmButtonText: 'Log out',
    });
    if (!confirmed) return;

    await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' });
    void showSuccessToast('Logged out');
    router.push('/');
    router.refresh();
  };

  const openCount = items.filter((i) => !i.done).length;
  const doneCount = items.length - openCount;

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800">
      <div className="flex items-center justify-between px-4 py-4 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <Logo size="sm" />
          <span className="text-base font-bold tracking-tight text-slate-900 dark:text-white">
            ImpactFlow
          </span>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 lg:hidden"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-3 border-b border-slate-100 dark:border-slate-800/70">
        <form onSubmit={handleCreateList} className="flex gap-1.5">
          <label htmlFor="new-list-input" className="sr-only">
            New list name
          </label>
          <input
            id="new-list-input"
            type="text"
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            placeholder="New list name…"
            maxLength={100}
            className="min-w-0 flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-indigo-500 outline-none"
          />
          <button
            type="submit"
            disabled={creatingList}
            aria-label="Create list"
            title="Create list"
            className="inline-flex items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-3 py-2 text-white shadow-sm transition"
          >
            {creatingList ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
          </button>
        </form>
      </div>

      <nav aria-label="Your to-do lists" className="flex-1 overflow-y-auto p-3 space-y-1">
        <div className="px-2 pb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          My Lists ({lists.length})
        </div>

        {loadingLists ? (
          <div className="flex items-center gap-2 px-3 py-4 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            Loading lists…
          </div>
        ) : lists.length === 0 ? (
          <p className="px-3 py-4 text-sm text-slate-500 dark:text-slate-400">
            No lists yet. Create your first list above.
          </p>
        ) : (
          <ul className="space-y-1">
            {lists.map((list) => {
              const isActive = list.id === activeListId;
              const isRenaming = renamingListId === list.id;

              if (isRenaming) {
                return (
                  <li key={list.id} className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800">
                    <form
                      onSubmit={(e) => handleRenameList(e, list.id)}
                      className="flex items-center gap-1"
                    >
                      <label htmlFor={`rename-list-${list.id}`} className="sr-only">
                        Rename list
                      </label>
                      <input
                        id={`rename-list-${list.id}`}
                        type="text"
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setRenamingListId(null);
                        }}
                        maxLength={100}
                        className="min-w-0 flex-1 rounded-lg border border-indigo-400 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-sm text-slate-900 dark:text-white outline-none"
                      />
                      <button
                        type="submit"
                        aria-label="Save list name"
                        className="p-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingListId(null)}
                        aria-label="Cancel rename"
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-700"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </form>
                  </li>
                );
              }

              return (
                <li key={list.id} className="group flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveListId(list.id);
                      setMobileMenuOpen(false);
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex min-w-0 flex-1 items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${
                      isActive
                        ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <ListTodo
                        className={`w-4 h-4 shrink-0 ${
                          isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-400'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{list.name}</span>
                      {!list.isOwner && (
                        <span className="shrink-0 rounded-md bg-violet-100 dark:bg-violet-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                          Shared
                        </span>
                      )}
                    </span>
                    <span
                      aria-label={`${list.openCount} open items`}
                      title={`${list.openCount} open`}
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold ${
                        isActive
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {list.openCount}
                    </span>
                  </button>

                  {list.isOwner && (
                    <div className="flex items-center shrink-0 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition">
                      <button
                        type="button"
                        onClick={() => startRenameList(list)}
                        aria-label={`Rename ${list.name}`}
                        title="Rename list"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleRequestDeleteList(list)}
                        aria-label={`Delete ${list.name}`}
                        title="Delete list"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </nav>

      <div className="p-3 border-t border-slate-200 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-950/70 px-3 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-200">
              {initialUser.name}
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {initialUser.email}
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Log out"
            title="Log out"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Log out
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex overflow-x-hidden bg-slate-50 dark:bg-slate-950">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-76 xl:w-80 shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-50 w-76 max-w-[85vw] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile Header */}
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 px-4 py-3 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open lists menu"
            className="p-2 -ml-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="truncate text-sm font-semibold text-slate-900 dark:text-white">
            {activeList ? activeList.name : 'ImpactFlow'}
          </span>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-2 -mr-2 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </header>

        <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {errorBanner && (
            <div
              role="alert"
              className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
            >
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={() => setErrorBanner(null)}
                aria-label="Dismiss error"
                className="p-1 rounded-lg hover:bg-rose-100 dark:hover:bg-rose-900/50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {!activeList ? (
            <div className="mt-10 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-8 sm:p-12 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-600 dark:text-indigo-400 mb-4">
                <FolderPlus className="w-7 h-7" aria-hidden="true" />
              </div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                Create your first list
              </h1>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 max-w-sm mx-auto">
                Organize work, errands, or projects into separate lists and check items off as you go.
              </p>
              <form
                onSubmit={handleCreateList}
                className="mt-6 flex flex-col sm:flex-row gap-2 max-w-md mx-auto"
              >
                <label htmlFor="empty-new-list" className="sr-only">
                  First list name
                </label>
                <input
                  id="empty-new-list"
                  type="text"
                  value={newListName}
                  onChange={(e) => setNewListName(e.target.value)}
                  placeholder="e.g., Today, Work, Groceries"
                  maxLength={100}
                  className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-4 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={creatingList}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition"
                >
                  <Plus className="w-4 h-4" />
                  Create list
                </button>
              </form>
            </div>
          ) : (
            <div>
              {/* List Header */}
              <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
                <div className="min-w-0 flex-1">
                  {renamingListId === activeList.id ? (
                    <form
                      onSubmit={(e) => handleRenameList(e, activeList.id)}
                      className="flex items-center gap-2 max-w-md"
                    >
                      <label htmlFor="header-rename-list" className="sr-only">
                        Rename list
                      </label>
                      <input
                        id="header-rename-list"
                        type="text"
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') setRenamingListId(null);
                        }}
                        maxLength={100}
                        className="min-w-0 flex-1 rounded-xl border border-indigo-400 bg-white dark:bg-slate-900 px-3 py-1.5 text-base sm:text-lg font-bold text-slate-900 dark:text-white outline-none"
                      />
                      <button
                        type="submit"
                        aria-label="Save list name"
                        className="rounded-xl bg-indigo-600 hover:bg-indigo-700 px-3 py-2 text-xs font-semibold text-white"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setRenamingListId(null)}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        Cancel
                      </button>
                    </form>
                  ) : (
                    <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white break-words">
                      {activeList.name}
                    </h1>
                  )}
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                    <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                      {openCount} open
                    </span>
                    {' · '}
                    <span>{doneCount} completed</span>
                    {!activeList.isOwner && activeList.ownerEmail && (
                      <>
                        {' · '}
                        <span className="text-violet-600 dark:text-violet-400 font-medium">
                          Shared by {activeList.ownerEmail}
                        </span>
                      </>
                    )}
                  </p>
                </div>

                {activeList.isOwner && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShareModalListId(activeList.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 dark:border-indigo-900/70 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition"
                    >
                      <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Share
                      {activeList.sharedWith.length > 0 && (
                        <span className="rounded-full bg-indigo-100 dark:bg-indigo-900/70 px-1.5 py-0.5 text-[10px] font-bold">
                          {activeList.sharedWith.length}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => startRenameList(activeList)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      Rename
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRequestDeleteList(activeList)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 dark:border-rose-900/70 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Delete list
                    </button>
                  </div>
                )}
              </div>

              {/* Add Item Form */}
              <form
                onSubmit={handleAddItem}
                className="mb-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-sm"
              >
                <div className="flex flex-col sm:flex-row gap-2">
                  <label htmlFor="add-item-input" className="sr-only">
                    Add a new task
                  </label>
                  <input
                    id="add-item-input"
                    type="text"
                    value={newItemText}
                    onChange={(e) => setNewItemText(e.target.value)}
                    placeholder={`Add a task to "${activeList.name}"…`}
                    maxLength={500}
                    className="flex-1 min-w-0 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2.5 text-base sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-indigo-500 outline-none"
                  />
                  <div className="flex gap-2">
                    <div className="relative flex-1 sm:flex-none">
                      <label htmlFor="add-item-date" className="sr-only">
                        Optional due date
                      </label>
                      <Calendar
                        className="pointer-events-none w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                      <input
                        id="add-item-date"
                        type="date"
                        value={newItemDueDate}
                        onChange={(e) => setNewItemDueDate(e.target.value)}
                        title="Optional due date"
                        className="w-full min-w-0 sm:w-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pl-9 pr-3 py-2.5 text-base sm:text-sm text-slate-700 dark:text-slate-200 outline-none focus:border-indigo-500"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={addingItem}
                      className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition shrink-0"
                    >
                      {addingItem ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Plus className="w-4 h-4" />
                      )}
                      Add
                    </button>
                  </div>
                </div>
              </form>

              {/* Filter Tabs & Clear Completed */}
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div
                  role="tablist"
                  aria-label="Filter items"
                  className="inline-flex rounded-xl bg-slate-200/70 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-800"
                >
                  {(
                    [
                      { id: 'all', label: 'All', count: items.length },
                      { id: 'open', label: 'Open', count: openCount },
                      { id: 'done', label: 'Done', count: doneCount },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={filter === tab.id}
                      onClick={() => setFilter(tab.id)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                        filter === tab.id
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {tab.label} ({tab.count})
                    </button>
                  ))}
                </div>

                {doneCount > 0 && (
                  <button
                    type="button"
                    onClick={handleClearCompleted}
                    className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
                  >
                    <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    Clear completed ({doneCount})
                  </button>
                )}
              </div>

              {/* Items List */}
              {loadingItems ? (
                <div className="flex items-center justify-center py-12 text-sm text-slate-500 gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Loading items…
                </div>
              ) : displayedItems.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 dark:border-slate-800 bg-white/60 dark:bg-slate-900/40 py-12 px-4 text-center">
                  <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                    {items.length === 0
                      ? 'This list is empty. Add your first task above!'
                      : filter === 'open'
                      ? 'All caught up! No open items left.'
                      : 'No completed items yet.'}
                  </p>
                </div>
              ) : (
                <ul className="space-y-2" aria-label={`Items in ${activeList.name}`}>
                  {displayedItems.map((item, idx) => (
                    <TodoItemRow
                      key={item.id}
                      item={item}
                      canMoveUp={idx > 0}
                      canMoveDown={idx < displayedItems.length - 1}
                      isDragging={draggingId === item.id}
                      isDragOver={dragOverId === item.id && draggingId !== item.id}
                      onToggleDone={handleToggleDone}
                      onUpdate={handleUpdateItem}
                      onDelete={handleDeleteItem}
                      onMove={handleMoveItem}
                      onDragStart={(id) => setDraggingId(id)}
                      onDragOver={(e, id) => {
                        e.preventDefault();
                        if (dragOverId !== id) setDragOverId(id);
                      }}
                      onDrop={handleDropOnItem}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOverId(null);
                      }}
                    />
                  ))}
                </ul>
              )}

              {displayedItems.length > 1 && (
                <p className="mt-4 text-center text-xs text-slate-400 dark:text-slate-500">
                  Tip: Drag items to reorder, double-click any task to edit, or use the arrow buttons.
                </p>
              )}
            </div>
          )}
        </main>
      </div>

      <ShareListModal
        list={shareModalList}
        onClose={() => setShareModalListId(null)}
        onShare={handleShareList}
        onUnshare={handleUnshareList}
      />
    </div>
  );
}

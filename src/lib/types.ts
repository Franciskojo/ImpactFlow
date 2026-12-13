export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface SharedUser {
  id: string;
  name: string;
  email: string;
}

export interface TodoList {
  id: string;
  userId: string;
  name: string;
  openCount: number;
  totalCount: number;
  isOwner: boolean;
  ownerEmail?: string;
  sharedWith: SharedUser[];
  createdAt: string;
  updatedAt: string;
}

export interface TodoItem {
  id: string;
  listId: string;
  text: string;
  done: boolean;
  dueDate: string | null; // YYYY-MM-DD or null
  position: number;
  createdAt: string;
  updatedAt: string;
}

export type FilterMode = 'all' | 'open' | 'done';

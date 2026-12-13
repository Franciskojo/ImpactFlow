import fs from 'node:fs';
import path from 'node:path';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';

// Load MONGODB_URI from .env.local if not already provided in env (e.g., CI)
if (!process.env.MONGODB_URI) {
  const envLocalPath = path.resolve(process.cwd(), '.env.local');
  if (fs.existsSync(envLocalPath)) {
    const lines = fs.readFileSync(envLocalPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const match = line.match(/^([^#=]+)=(.*)$/);
      if (match && match[1].trim() === 'MONGODB_URI') {
        process.env.MONGODB_URI = match[2].trim();
      }
    }
  }
}
// Always isolate automated tests into a dedicated test database
process.env.MONGODB_DB_NAME = 'taskflow_vitest';

import { getDb, resetDbForTests } from '@/lib/db';
import { clearSentEmailsForTests, getSentEmailsForTests } from '@/lib/email';
import { runAutomaticReminders } from '@/lib/reminderScheduler';
import { POST as signup } from '@/app/api/auth/signup/route';
import { POST as login } from '@/app/api/auth/login/route';
import { POST as logout } from '@/app/api/auth/logout/route';
import { GET as me } from '@/app/api/auth/me/route';
import { POST as forgotPassword } from '@/app/api/auth/forgot-password/route';
import { POST as resetPassword } from '@/app/api/auth/reset-password/route';
import { POST as sendReminder } from '@/app/api/reminders/send/route';
import { GET as getLists, POST as createList } from '@/app/api/lists/route';
import { PATCH as renameList, DELETE as deleteList } from '@/app/api/lists/[id]/route';
import { POST as shareList, DELETE as unshareList } from '@/app/api/lists/[id]/share/route';
import { GET as getItems, POST as addItem } from '@/app/api/lists/[id]/items/route';
import { POST as reorderItems } from '@/app/api/lists/[id]/items/reorder/route';
import { DELETE as clearCompleted } from '@/app/api/lists/[id]/items/completed/route';
import { PATCH as updateItem, DELETE as deleteItem } from '@/app/api/items/[id]/route';

function makeRequest(url: string, options: { method?: string; body?: unknown; cookie?: string } = {}) {
  const headers = new Headers();
  if (options.body !== undefined) {
    headers.set('content-type', 'application/json');
  }
  if (options.cookie) {
    headers.set('cookie', options.cookie);
  }
  return new Request(url, {
    method: options.method ?? 'GET',
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
}

function extractCookie(response: Response): string {
  const setCookie = response.headers.get('set-cookie');
  if (!setCookie) return '';
  return setCookie.split(';')[0] ?? '';
}

describe('ImpactFlow API (Next.js + MongoDB)', () => {
  beforeEach(async () => {
    clearSentEmailsForTests();
    await resetDbForTests();
  });

  afterAll(async () => {
    const db = await getDb();
    await db.close();
  });

  describe('Authentication', () => {
    it('signs up, persists session, logs out, and logs back in', async () => {
      const signupRes = await signup(
        makeRequest('http://localhost/api/auth/signup', {
          method: 'POST',
          body: { name: 'Alice', email: 'alice@example.com', password: 'Password123!' },
        })
      );
      expect(signupRes.status).toBe(201);
      const signupCookie = extractCookie(signupRes);
      expect(signupCookie).toMatch(/^tf_session=/);

      const meRes = await me(makeRequest('http://localhost/api/auth/me', { cookie: signupCookie }));
      expect(meRes.status).toBe(200);
      const meBody = (await meRes.json()) as { user: { name: string; email: string } };
      expect(meBody.user.name).toBe('Alice');
      expect(meBody.user.email).toBe('alice@example.com');

      const logoutRes = await logout(
        makeRequest('http://localhost/api/auth/logout', { method: 'POST', cookie: signupCookie })
      );
      expect(logoutRes.status).toBe(200);

      const meAfterLogout = await me(
        makeRequest('http://localhost/api/auth/me', { cookie: signupCookie })
      );
      expect(meAfterLogout.status).toBe(401);

      const loginRes = await login(
        makeRequest('http://localhost/api/auth/login', {
          method: 'POST',
          body: { email: 'alice@example.com', password: 'Password123!' },
        })
      );
      expect(loginRes.status).toBe(200);
      expect(extractCookie(loginRes)).toMatch(/^tf_session=/);
    });

    it('rejects duplicate emails, wrong credentials, and empty fields with clear errors', async () => {
      const emptySignup = await signup(
        makeRequest('http://localhost/api/auth/signup', {
          method: 'POST',
          body: { name: '', email: '', password: '' },
        })
      );
      expect(emptySignup.status).toBe(400);

      const shortPass = await signup(
        makeRequest('http://localhost/api/auth/signup', {
          method: 'POST',
          body: { name: 'Bob', email: 'bob@example.com', password: '123' },
        })
      );
      expect(shortPass.status).toBe(400);

      const first = await signup(
        makeRequest('http://localhost/api/auth/signup', {
          method: 'POST',
          body: { name: 'Bob', email: 'bob@example.com', password: 'Password123!' },
        })
      );
      expect(first.status).toBe(201);

      const duplicate = await signup(
        makeRequest('http://localhost/api/auth/signup', {
          method: 'POST',
          body: { name: 'Bob', email: 'BOB@example.com', password: 'Password123!' },
        })
      );
      expect(duplicate.status).toBe(409);

      const wrongPass = await login(
        makeRequest('http://localhost/api/auth/login', {
          method: 'POST',
          body: { email: 'bob@example.com', password: 'WrongPassword!' },
        })
      );
      expect(wrongPass.status).toBe(401);
    });

    it('blocks unauthenticated access to lists', async () => {
      const res = await getLists(makeRequest('http://localhost/api/lists'));
      expect(res.status).toBe(401);
    });
  });

  describe('Lists, items, due dates, reorder, and clear completed', () => {
    it('supports full list and item lifecycle with accurate open counts', async () => {
      const signupRes = await signup(
        makeRequest('http://localhost/api/auth/signup', {
          method: 'POST',
          body: { name: 'Carol', email: 'carol@example.com', password: 'Password123!' },
        })
      );
      const cookie = extractCookie(signupRes);

      const createRes = await createList(
        makeRequest('http://localhost/api/lists', {
          method: 'POST',
          cookie,
          body: { name: 'Sprint Tasks' },
        })
      );
      expect(createRes.status).toBe(201);
      const { list } = (await createRes.json()) as { list: { id: string; name: string } };
      expect(list.id).toMatch(/^[a-f0-9]{24}$/);

      const renameRes = await renameList(
        makeRequest(`http://localhost/api/lists/${list.id}`, {
          method: 'PATCH',
          cookie,
          body: { name: 'Launch Checklist' },
        }),
        { params: Promise.resolve({ id: list.id }) }
      );
      expect(renameRes.status).toBe(200);
      const renamed = (await renameRes.json()) as { list: { name: string } };
      expect(renamed.list.name).toBe('Launch Checklist');

      const item1Res = await addItem(
        makeRequest(`http://localhost/api/lists/${list.id}/items`, {
          method: 'POST',
          cookie,
          body: { text: 'Write tests', dueDate: '2026-12-20' },
        }),
        { params: Promise.resolve({ id: list.id }) }
      );
      expect(item1Res.status).toBe(201);
      const { item: item1 } = (await item1Res.json()) as { item: { id: string; dueDate: string } };
      expect(item1.dueDate).toBe('2026-12-20');

      const item2Res = await addItem(
        makeRequest(`http://localhost/api/lists/${list.id}/items`, {
          method: 'POST',
          cookie,
          body: { text: 'Deploy to production' },
        }),
        { params: Promise.resolve({ id: list.id }) }
      );
      const { item: item2 } = (await item2Res.json()) as { item: { id: string } };

      const patchRes = await updateItem(
        makeRequest(`http://localhost/api/items/${item1.id}`, {
          method: 'PATCH',
          cookie,
          body: { text: 'Write API tests', done: true },
        }),
        { params: Promise.resolve({ id: item1.id }) }
      );
      expect(patchRes.status).toBe(200);
      const patched = (await patchRes.json()) as { item: { text: string; done: boolean } };
      expect(patched.item.text).toBe('Write API tests');
      expect(patched.item.done).toBe(true);

      const listsRes = await getLists(makeRequest('http://localhost/api/lists', { cookie }));
      const listsBody = (await listsRes.json()) as {
        lists: Array<{ id: string; openCount: number; totalCount: number }>;
      };
      expect(listsBody.lists[0].openCount).toBe(1);
      expect(listsBody.lists[0].totalCount).toBe(2);

      const reorderRes = await reorderItems(
        makeRequest(`http://localhost/api/lists/${list.id}/items/reorder`, {
          method: 'POST',
          cookie,
          body: { itemIds: [item2.id, item1.id] },
        }),
        { params: Promise.resolve({ id: list.id }) }
      );
      expect(reorderRes.status).toBe(200);

      const itemsAfterReorder = await getItems(
        makeRequest(`http://localhost/api/lists/${list.id}/items`, { cookie }),
        { params: Promise.resolve({ id: list.id }) }
      );
      const reorderedBody = (await itemsAfterReorder.json()) as { items: Array<{ id: string }> };
      expect(reorderedBody.items.map((i) => i.id)).toEqual([item2.id, item1.id]);

      const clearRes = await clearCompleted(
        makeRequest(`http://localhost/api/lists/${list.id}/items/completed`, {
          method: 'DELETE',
          cookie,
        }),
        { params: Promise.resolve({ id: list.id }) }
      );
      expect(clearRes.status).toBe(200);
      const cleared = (await clearRes.json()) as { deletedCount: number };
      expect(cleared.deletedCount).toBe(1);

      const delItemRes = await deleteItem(
        makeRequest(`http://localhost/api/items/${item2.id}`, { method: 'DELETE', cookie }),
        { params: Promise.resolve({ id: item2.id }) }
      );
      expect(delItemRes.status).toBe(200);

      const delListRes = await deleteList(
        makeRequest(`http://localhost/api/lists/${list.id}`, { method: 'DELETE', cookie }),
        { params: Promise.resolve({ id: list.id }) }
      );
      expect(delListRes.status).toBe(200);
    });
  });

  describe('Strict cross-user data isolation', () => {
    it('prevents User B from reading or mutating User A lists and items', async () => {
      const userARes = await signup(
        makeRequest('http://localhost/api/auth/signup', {
          method: 'POST',
          body: { name: 'User A', email: 'usera@example.com', password: 'Password123!' },
        })
      );
      const cookieA = extractCookie(userARes);

      const userBRes = await signup(
        makeRequest('http://localhost/api/auth/signup', {
          method: 'POST',
          body: { name: 'User B', email: 'userb@example.com', password: 'Password123!' },
        })
      );
      const cookieB = extractCookie(userBRes);

      const listRes = await createList(
        makeRequest('http://localhost/api/lists', {
          method: 'POST',
          cookie: cookieA,
          body: { name: 'Secret List' },
        })
      );
      const { list } = (await listRes.json()) as { list: { id: string } };

      const itemRes = await addItem(
        makeRequest(`http://localhost/api/lists/${list.id}/items`, {
          method: 'POST',
          cookie: cookieA,
          body: { text: 'Confidential task' },
        }),
        { params: Promise.resolve({ id: list.id }) }
      );
      const { item } = (await itemRes.json()) as { item: { id: string } };

      const bListsRes = await getLists(makeRequest('http://localhost/api/lists', { cookie: cookieB }));
      const bLists = (await bListsRes.json()) as { lists: unknown[] };
      expect(bLists.lists).toHaveLength(0);

      const bReadItems = await getItems(
        makeRequest(`http://localhost/api/lists/${list.id}/items`, { cookie: cookieB }),
        { params: Promise.resolve({ id: list.id }) }
      );
      expect(bReadItems.status).toBe(404);

      const bRename = await renameList(
        makeRequest(`http://localhost/api/lists/${list.id}`, {
          method: 'PATCH',
          cookie: cookieB,
          body: { name: 'Hacked' },
        }),
        { params: Promise.resolve({ id: list.id }) }
      );
      expect(bRename.status).toBe(404);

      const bDeleteList = await deleteList(
        makeRequest(`http://localhost/api/lists/${list.id}`, { method: 'DELETE', cookie: cookieB }),
        { params: Promise.resolve({ id: list.id }) }
      );
      expect(bDeleteList.status).toBe(404);

      const bAddItem = await addItem(
        makeRequest(`http://localhost/api/lists/${list.id}/items`, {
          method: 'POST',
          cookie: cookieB,
          body: { text: 'Injected item' },
        }),
        { params: Promise.resolve({ id: list.id }) }
      );
      expect(bAddItem.status).toBe(404);

      const bEditItem = await updateItem(
        makeRequest(`http://localhost/api/items/${item.id}`, {
          method: 'PATCH',
          cookie: cookieB,
          body: { text: 'Tampered', done: true },
        }),
        { params: Promise.resolve({ id: item.id }) }
      );
      expect(bEditItem.status).toBe(404);

      const bDeleteItem = await deleteItem(
        makeRequest(`http://localhost/api/items/${item.id}`, { method: 'DELETE', cookie: cookieB }),
        { params: Promise.resolve({ id: item.id }) }
      );
      expect(bDeleteItem.status).toBe(404);
    });
  });

  describe('Reusable email service (welcome, password reset, incomplete reminders)', () => {
    it('sends welcome email on signup, handles forgot/reset password, and emails incomplete todo reminders', async () => {
      // 1. Signup triggers welcome email
      const signupRes = await signup(
        makeRequest('http://localhost/api/auth/signup', {
          method: 'POST',
          body: { name: 'Dana', email: 'dana@example.com', password: 'OldPassword123!' },
        })
      );
      expect(signupRes.status).toBe(201);
      const cookie = extractCookie(signupRes);

      let emails = getSentEmailsForTests();
      expect(emails).toHaveLength(1);
      expect(emails[0].to).toBe('dana@example.com');
      expect(emails[0].subject).toMatch(/Welcome/i);

      // 2. Create a list with one open item and one done item
      const listRes = await createList(
        makeRequest('http://localhost/api/lists', {
          method: 'POST',
          cookie,
          body: { name: 'Weekly Goals' },
        })
      );
      const { list } = (await listRes.json()) as { list: { id: string } };

      await addItem(
        makeRequest(`http://localhost/api/lists/${list.id}/items`, {
          method: 'POST',
          cookie,
          body: { text: 'Finish report', dueDate: '2026-12-01' },
        }),
        { params: Promise.resolve({ id: list.id }) }
      );

      const doneItemRes = await addItem(
        makeRequest(`http://localhost/api/lists/${list.id}/items`, {
          method: 'POST',
          cookie,
          body: { text: 'Already completed' },
        }),
        { params: Promise.resolve({ id: list.id }) }
      );
      const { item: doneItem } = (await doneItemRes.json()) as { item: { id: string } };
      await updateItem(
        makeRequest(`http://localhost/api/items/${doneItem.id}`, {
          method: 'PATCH',
          cookie,
          body: { done: true },
        }),
        { params: Promise.resolve({ id: doneItem.id }) }
      );

      // 3. Trigger incomplete-todo reminder email
      const reminderRes = await sendReminder(
        makeRequest('http://localhost/api/reminders/send', { method: 'POST', cookie })
      );
      expect(reminderRes.status).toBe(200);
      const reminderBody = (await reminderRes.json()) as { sent: boolean; openCount: number };
      expect(reminderBody.sent).toBe(true);
      expect(reminderBody.openCount).toBe(1);

      emails = getSentEmailsForTests();
      expect(emails).toHaveLength(2);
      expect(emails[1].text).toContain('Finish report');
      expect(emails[1].text).not.toContain('Already completed');

      // 4. Forgot password sends reset link, and reset password updates credentials
      const forgotRes = await forgotPassword(
        makeRequest('http://localhost/api/auth/forgot-password', {
          method: 'POST',
          body: { email: 'dana@example.com' },
        })
      );
      expect(forgotRes.status).toBe(200);

      emails = getSentEmailsForTests();
      expect(emails).toHaveLength(3);
      const tokenMatch = emails[2].text.match(/token=([a-f0-9]+)/);
      expect(tokenMatch).not.toBeNull();
      const resetToken = tokenMatch![1];

      const resetRes = await resetPassword(
        makeRequest('http://localhost/api/auth/reset-password', {
          method: 'POST',
          body: { token: resetToken, password: 'NewPassword456!' },
        })
      );
      expect(resetRes.status).toBe(200);

      // Old password no longer works; new password works
      const oldLogin = await login(
        makeRequest('http://localhost/api/auth/login', {
          method: 'POST',
          body: { name: 'Dana', email: 'dana@example.com', password: 'OldPassword123!' },
        })
      );
      expect(oldLogin.status).toBe(401);

      const newLogin = await login(
        makeRequest('http://localhost/api/auth/login', {
          method: 'POST',
          body: { email: 'dana@example.com', password: 'NewPassword456!' },
        })
      );
      expect(newLogin.status).toBe(200);
    });

    it('automatically emails users with uncompleted tasks and respects cooldown', async () => {
      const signupRes = await signup(
        makeRequest('http://localhost/api/auth/signup', {
          method: 'POST',
          body: { name: 'Evan', email: 'evan@example.com', password: 'Password123!' },
        })
      );
      const cookie = extractCookie(signupRes);

      const listRes = await createList(
        makeRequest('http://localhost/api/lists', {
          method: 'POST',
          cookie,
          body: { name: 'Errands' },
        })
      );
      const { list } = (await listRes.json()) as { list: { id: string } };

      await addItem(
        makeRequest(`http://localhost/api/lists/${list.id}/items`, {
          method: 'POST',
          cookie,
          body: { text: 'Submit project deliverables' },
        }),
        { params: Promise.resolve({ id: list.id }) }
      );

      clearSentEmailsForTests();

      // First automatic run sends reminder
      const firstRun = await runAutomaticReminders('http://localhost:3000');
      expect(firstRun.usersNotified).toBe(1);
      expect(getSentEmailsForTests()).toHaveLength(1);
      expect(getSentEmailsForTests()[0].text).toContain('Submit project deliverables');

      // Second automatic run within cooldown does not duplicate
      const secondRun = await runAutomaticReminders('http://localhost:3000');
      expect(secondRun.usersNotified).toBe(0);
      expect(getSentEmailsForTests()).toHaveLength(1);
    });
  });

  describe('List sharing', () => {
    it('allows owner to share/unshare a list with another user while protecting owner-only actions', async () => {
      const ownerRes = await signup(
        makeRequest('http://localhost/api/auth/signup', {
          method: 'POST',
          body: { name: 'Owner', email: 'owner@example.com', password: 'Password123!' },
        })
      );
      const ownerCookie = extractCookie(ownerRes);

      const collabRes = await signup(
        makeRequest('http://localhost/api/auth/signup', {
          method: 'POST',
          body: { name: 'Collab', email: 'collab@example.com', password: 'Password123!' },
        })
      );
      const collabCookie = extractCookie(collabRes);
      const collabUser = ((await collabRes.json()) as { user: { id: string } }).user;

      const strangerRes = await signup(
        makeRequest('http://localhost/api/auth/signup', {
          method: 'POST',
          body: { name: 'Stranger', email: 'stranger@example.com', password: 'Password123!' },
        })
      );
      const strangerCookie = extractCookie(strangerRes);

      const listRes = await createList(
        makeRequest('http://localhost/api/lists', {
          method: 'POST',
          cookie: ownerCookie,
          body: { name: 'Team Roadmap' },
        })
      );
      const { list } = (await listRes.json()) as { list: { id: string } };

      // Share with collaborator
      const shareRes = await shareList(
        makeRequest(`http://localhost/api/lists/${list.id}/share`, {
          method: 'POST',
          cookie: ownerCookie,
          body: { email: 'collab@example.com' },
        }),
        { params: Promise.resolve({ id: list.id }) }
      );
      expect(shareRes.status).toBe(200);
      const shareBody = (await shareRes.json()) as {
        sharedWith: Array<{ id: string; email: string }>;
      };
      expect(shareBody.sharedWith).toHaveLength(1);
      expect(shareBody.sharedWith[0].email).toBe('collab@example.com');

      // Collaborator sees shared list with isOwner=false
      const collabListsRes = await getLists(
        makeRequest('http://localhost/api/lists', { cookie: collabCookie })
      );
      const collabLists = (await collabListsRes.json()) as {
        lists: Array<{ id: string; isOwner: boolean; ownerEmail?: string }>;
      };
      expect(collabLists.lists).toHaveLength(1);
      expect(collabLists.lists[0].isOwner).toBe(false);
      expect(collabLists.lists[0].ownerEmail).toBe('owner@example.com');

      // Collaborator can add and toggle items in shared list
      const addRes = await addItem(
        makeRequest(`http://localhost/api/lists/${list.id}/items`, {
          method: 'POST',
          cookie: collabCookie,
          body: { text: 'Collaborator task' },
        }),
        { params: Promise.resolve({ id: list.id }) }
      );
      expect(addRes.status).toBe(201);

      // Collaborator CANNOT rename, delete, or re-share owner's list
      const collabRename = await renameList(
        makeRequest(`http://localhost/api/lists/${list.id}`, {
          method: 'PATCH',
          cookie: collabCookie,
          body: { name: 'Renamed by Collab' },
        }),
        { params: Promise.resolve({ id: list.id }) }
      );
      expect(collabRename.status).toBe(404);

      const collabDelete = await deleteList(
        makeRequest(`http://localhost/api/lists/${list.id}`, {
          method: 'DELETE',
          cookie: collabCookie,
        }),
        { params: Promise.resolve({ id: list.id }) }
      );
      expect(collabDelete.status).toBe(404);

      // Stranger still cannot read or touch the shared list
      const strangerRead = await getItems(
        makeRequest(`http://localhost/api/lists/${list.id}/items`, { cookie: strangerCookie }),
        { params: Promise.resolve({ id: list.id }) }
      );
      expect(strangerRead.status).toBe(404);

      // Owner unshares collaborator; collaborator immediately loses access
      const unshareRes = await unshareList(
        makeRequest(`http://localhost/api/lists/${list.id}/share`, {
          method: 'DELETE',
          cookie: ownerCookie,
          body: { userId: collabUser.id },
        }),
        { params: Promise.resolve({ id: list.id }) }
      );
      expect(unshareRes.status).toBe(200);

      const collabAfterUnshare = await getItems(
        makeRequest(`http://localhost/api/lists/${list.id}/items`, { cookie: collabCookie }),
        { params: Promise.resolve({ id: list.id }) }
      );
      expect(collabAfterUnshare.status).toBe(404);
    });
  });
});

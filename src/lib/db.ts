import { MongoClient, ObjectId, type Db } from 'mongodb';
import { hashPassword } from './password';
import type { IncompleteListSummary } from './email';
import type { SharedUser, TodoItem, TodoList } from './types';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: string;
}

export interface DatabaseStore {
  mode: 'mongodb';
  ping(): Promise<void>;
  clearForTests(): Promise<void>;
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  createUser(email: string, passwordHash: string, name: string): Promise<UserRecord>;
  createSession(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  findSessionByTokenHash(tokenHash: string): Promise<{ userId: string; expiresAt: Date } | null>;
  deleteSessionByTokenHash(tokenHash: string): Promise<void>;
  getListsByUser(userId: string): Promise<TodoList[]>;
  createList(userId: string, name: string): Promise<TodoList>;
  renameList(listId: string, userId: string, name: string): Promise<TodoList | null>;
  deleteList(listId: string, userId: string): Promise<boolean>;
  getItemsByList(listId: string, userId: string): Promise<TodoItem[] | null>;
  createItem(
    listId: string,
    userId: string,
    text: string,
    dueDate: string | null
  ): Promise<TodoItem | null>;
  updateItem(
    itemId: string,
    userId: string,
    updates: { text?: string; done?: boolean; dueDate?: string | null }
  ): Promise<TodoItem | null>;
  deleteItem(itemId: string, userId: string): Promise<boolean>;
  reorderItems(listId: string, userId: string, itemIds: string[]): Promise<boolean>;
  clearCompletedItems(listId: string, userId: string): Promise<number | null>;
  shareListWithEmail(
    listId: string,
    ownerId: string,
    targetEmail: string
  ): Promise<
    | { ok: true; sharedWith: SharedUser[] }
    | { ok: false; status: 400 | 404; error: string }
  >;
  unshareListWithUser(
    listId: string,
    ownerId: string,
    targetUserId: string
  ): Promise<SharedUser[] | null>;
  createPasswordResetToken(userId: string, tokenHash: string, expiresAt: Date): Promise<void>;
  consumePasswordResetToken(tokenHash: string): Promise<string | null>;
  updateUserPassword(userId: string, passwordHash: string): Promise<void>;
  getIncompleteTodosForUser(userId: string): Promise<IncompleteListSummary[]>;
  getUsersDueForReminder(
    cooldownMs: number
  ): Promise<Array<{ userId: string; email: string; lists: IncompleteListSummary[] }>>;
  markReminderSent(userId: string): Promise<void>;
  close(): Promise<void>;
}

interface MongoUserDoc {
  _id: ObjectId;
  name?: string;
  email: string;
  passwordHash: string;
  createdAt: Date;
  lastReminderSentAt?: Date | null;
}

interface MongoSessionDoc {
  _id: ObjectId;
  userId: ObjectId;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
}

interface MongoListDoc {
  _id: ObjectId;
  userId: ObjectId;
  name: string;
  sharedWith?: ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

interface MongoItemDoc {
  _id: ObjectId;
  listId: ObjectId;
  text: string;
  done: boolean;
  dueDate: string | null;
  position: number;
  createdAt: Date;
  updatedAt: Date;
}

interface MongoPasswordResetDoc {
  _id: ObjectId;
  userId: ObjectId;
  tokenHash: string;
  expiresAt: Date;
  createdAt: Date;
}

function toObjectId(id: string): ObjectId | null {
  return ObjectId.isValid(id) ? new ObjectId(id) : null;
}

async function createMongoStore(uri: string, dbName?: string): Promise<DatabaseStore> {
  const client = new MongoClient(uri);
  await client.connect();
  const db: Db = dbName ? client.db(dbName) : client.db();
  await db.command({ ping: 1 });
  console.log(`[ImpactFlow] DB connected (MongoDB: ${db.databaseName})`);

  const users = db.collection<MongoUserDoc>('users');
  const sessions = db.collection<MongoSessionDoc>('sessions');
  const lists = db.collection<MongoListDoc>('lists');
  const items = db.collection<MongoItemDoc>('items');
  const passwordResets = db.collection<MongoPasswordResetDoc>('password_resets');

  // Ensure indexes (idempotent)
  await Promise.all([
    users.createIndex({ email: 1 }, { unique: true }),
    sessions.createIndex({ tokenHash: 1 }, { unique: true }),
    sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    lists.createIndex({ userId: 1, createdAt: 1 }),
    lists.createIndex({ sharedWith: 1 }),
    items.createIndex({ listId: 1, position: 1 }),
    passwordResets.createIndex({ tokenHash: 1 }, { unique: true }),
    passwordResets.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]);

  const mapItem = (doc: MongoItemDoc): TodoItem => ({
    id: doc._id.toHexString(),
    listId: doc.listId.toHexString(),
    text: doc.text,
    done: doc.done,
    dueDate: doc.dueDate ?? null,
    position: doc.position,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  });

  const getCountsForLists = async (
    listObjectIds: ObjectId[]
  ): Promise<Map<string, { openCount: number; totalCount: number }>> => {
    const map = new Map<string, { openCount: number; totalCount: number }>();
    if (listObjectIds.length === 0) return map;

    const aggregated = await items
      .aggregate<{ _id: ObjectId; openCount: number; totalCount: number }>([
        { $match: { listId: { $in: listObjectIds } } },
        {
          $group: {
            _id: '$listId',
            totalCount: { $sum: 1 },
            openCount: { $sum: { $cond: [{ $eq: ['$done', false] }, 1, 0] } },
          },
        },
      ])
      .toArray();

    for (const row of aggregated) {
      map.set(row._id.toHexString(), {
        openCount: row.openCount,
        totalCount: row.totalCount,
      });
    }
    return map;
  };

  const getIncompleteTodosForUser = async (userId: string): Promise<IncompleteListSummary[]> => {
    const userOid = toObjectId(userId);
    if (!userOid) return [];

    const userLists = await lists.find({ userId: userOid }).sort({ createdAt: 1, _id: 1 }).toArray();
    if (userLists.length === 0) return [];

    const listIds = userLists.map((l) => l._id);
    const openItems = await items
      .find({ listId: { $in: listIds }, done: false })
      .sort({ position: 1, _id: 1 })
      .toArray();

    const todayIso = new Date().toISOString().slice(0, 10);
    const itemsByListId = new Map<string, IncompleteListSummary['items']>();
    for (const item of openItems) {
      const lid = item.listId.toHexString();
      const arr = itemsByListId.get(lid) ?? [];
      arr.push({
        text: item.text,
        dueDate: item.dueDate ?? null,
        overdue: Boolean(item.dueDate && item.dueDate < todayIso),
      });
      itemsByListId.set(lid, arr);
    }

    const summaries: IncompleteListSummary[] = [];
    for (const list of userLists) {
      const listItems = itemsByListId.get(list._id.toHexString());
      if (listItems && listItems.length > 0) {
        summaries.push({ listName: list.name, items: listItems });
      }
    }
    return summaries;
  };

  return {
    mode: 'mongodb',

    async ping() {
      await db.command({ ping: 1 });
    },

    async clearForTests() {
      if (!(process.env.VITEST || process.env.NODE_ENV === 'test')) {
        throw new Error('clearForTests can only be called in test mode');
      }
      await Promise.all([
        users.deleteMany({}),
        sessions.deleteMany({}),
        lists.deleteMany({}),
        items.deleteMany({}),
        passwordResets.deleteMany({}),
      ]);
    },

    async findUserByEmail(email) {
      const doc = await users.findOne({ email });
      if (!doc) return null;
      return {
        id: doc._id.toHexString(),
        name: doc.name || doc.email.split('@')[0],
        email: doc.email,
        passwordHash: doc.passwordHash,
        createdAt: doc.createdAt.toISOString(),
      };
    },

    async findUserById(id) {
      const oid = toObjectId(id);
      if (!oid) return null;
      const doc = await users.findOne({ _id: oid });
      if (!doc) return null;
      return {
        id: doc._id.toHexString(),
        name: doc.name || doc.email.split('@')[0],
        email: doc.email,
        passwordHash: doc.passwordHash,
        createdAt: doc.createdAt.toISOString(),
      };
    },

    async createUser(email, passwordHash, name) {
      const now = new Date();
      const doc: MongoUserDoc = {
        _id: new ObjectId(),
        name,
        email,
        passwordHash,
        createdAt: now,
        lastReminderSentAt: null,
      };
      await users.insertOne(doc);
      return {
        id: doc._id.toHexString(),
        name,
        email: doc.email,
        passwordHash: doc.passwordHash,
        createdAt: doc.createdAt.toISOString(),
      };
    },

    async createSession(userId, tokenHash, expiresAt) {
      const userOid = toObjectId(userId);
      if (!userOid) throw new Error('Invalid userId');
      await sessions.insertOne({
        _id: new ObjectId(),
        userId: userOid,
        tokenHash,
        expiresAt,
        createdAt: new Date(),
      });
    },

    async findSessionByTokenHash(tokenHash) {
      const doc = await sessions.findOne({ tokenHash });
      if (!doc) return null;
      return {
        userId: doc.userId.toHexString(),
        expiresAt: doc.expiresAt,
      };
    },

    async deleteSessionByTokenHash(tokenHash) {
      await sessions.deleteOne({ tokenHash });
    },

    async getListsByUser(userId) {
      const userOid = toObjectId(userId);
      if (!userOid) return [];
      const docs = await lists
        .find({ $or: [{ userId: userOid }, { sharedWith: userOid }] })
        .sort({ createdAt: 1, _id: 1 })
        .toArray();
      const counts = await getCountsForLists(docs.map((d) => d._id));

      // Batch-resolve owner & collaborator profiles
      const relatedUserIds = new Map<string, ObjectId>();
      for (const doc of docs) {
        relatedUserIds.set(doc.userId.toHexString(), doc.userId);
        for (const sw of doc.sharedWith ?? []) {
          relatedUserIds.set(sw.toHexString(), sw);
        }
      }
      const userDocs =
        relatedUserIds.size > 0
          ? await users
              .find(
                { _id: { $in: Array.from(relatedUserIds.values()) } },
                { projection: { name: 1, email: 1 } }
              )
              .toArray()
          : [];
      const userMap = new Map<string, SharedUser>();
      for (const u of userDocs) {
        const uid = u._id.toHexString();
        userMap.set(uid, {
          id: uid,
          name: u.name || u.email.split('@')[0],
          email: u.email,
        });
      }

      return docs.map((doc) => {
        const idHex = doc._id.toHexString();
        const ownerHex = doc.userId.toHexString();
        const isOwner = ownerHex === userId;
        const c = counts.get(idHex) ?? { openCount: 0, totalCount: 0 };
        const sharedWith = (doc.sharedWith ?? [])
          .map((oid) => userMap.get(oid.toHexString()))
          .filter((u): u is SharedUser => Boolean(u));

        return {
          id: idHex,
          userId: ownerHex,
          name: doc.name,
          openCount: c.openCount,
          totalCount: c.totalCount,
          isOwner,
          ownerEmail: isOwner ? undefined : userMap.get(ownerHex)?.email,
          sharedWith: isOwner ? sharedWith : [],
          createdAt: doc.createdAt.toISOString(),
          updatedAt: doc.updatedAt.toISOString(),
        };
      });
    },

    async createList(userId, name) {
      const userOid = toObjectId(userId);
      if (!userOid) throw new Error('Invalid userId');
      const now = new Date();
      const doc: MongoListDoc = {
        _id: new ObjectId(),
        userId: userOid,
        name,
        sharedWith: [],
        createdAt: now,
        updatedAt: now,
      };
      await lists.insertOne(doc);
      return {
        id: doc._id.toHexString(),
        userId: doc.userId.toHexString(),
        name: doc.name,
        openCount: 0,
        totalCount: 0,
        isOwner: true,
        sharedWith: [],
        createdAt: doc.createdAt.toISOString(),
        updatedAt: doc.updatedAt.toISOString(),
      };
    },

    async renameList(listId, userId, name) {
      const listOid = toObjectId(listId);
      const userOid = toObjectId(userId);
      if (!listOid || !userOid) return null;

      const now = new Date();
      const updated = await lists.findOneAndUpdate(
        { _id: listOid, userId: userOid },
        { $set: { name, updatedAt: now } },
        { returnDocument: 'after' }
      );
      if (!updated) return null;

      const counts = await getCountsForLists([listOid]);
      const c = counts.get(listOid.toHexString()) ?? { openCount: 0, totalCount: 0 };
      const sharedDocs =
        (updated.sharedWith ?? []).length > 0
          ? await users
              .find(
                { _id: { $in: updated.sharedWith } },
                { projection: { name: 1, email: 1 } }
              )
              .toArray()
          : [];
      return {
        id: updated._id.toHexString(),
        userId: updated.userId.toHexString(),
        name: updated.name,
        openCount: c.openCount,
        totalCount: c.totalCount,
        isOwner: true,
        sharedWith: sharedDocs.map((u) => ({
          id: u._id.toHexString(),
          name: u.name || u.email.split('@')[0],
          email: u.email,
        })),
        createdAt: updated.createdAt.toISOString(),
        updatedAt: updated.updatedAt.toISOString(),
      };
    },

    async deleteList(listId, userId) {
      const listOid = toObjectId(listId);
      const userOid = toObjectId(userId);
      if (!listOid || !userOid) return false;

      const res = await lists.deleteOne({ _id: listOid, userId: userOid });
      if (res.deletedCount === 0) return false;

      await items.deleteMany({ listId: listOid });
      return true;
    },

    async getItemsByList(listId, userId) {
      const listOid = toObjectId(listId);
      const userOid = toObjectId(userId);
      if (!listOid || !userOid) return null;

      const accessible = await lists.findOne(
        { _id: listOid, $or: [{ userId: userOid }, { sharedWith: userOid }] },
        { projection: { _id: 1 } }
      );
      if (!accessible) return null;

      const docs = await items.find({ listId: listOid }).sort({ position: 1, _id: 1 }).toArray();
      return docs.map(mapItem);
    },

    async createItem(listId, userId, text, dueDate) {
      const listOid = toObjectId(listId);
      const userOid = toObjectId(userId);
      if (!listOid || !userOid) return null;

      const accessible = await lists.findOne(
        { _id: listOid, $or: [{ userId: userOid }, { sharedWith: userOid }] },
        { projection: { _id: 1 } }
      );
      if (!accessible) return null;

      const last = await items
        .find({ listId: listOid }, { projection: { position: 1 } })
        .sort({ position: -1 })
        .limit(1)
        .toArray();
      const nextPos = last.length > 0 ? last[0].position + 1 : 0;

      const now = new Date();
      const doc: MongoItemDoc = {
        _id: new ObjectId(),
        listId: listOid,
        text,
        done: false,
        dueDate,
        position: nextPos,
        createdAt: now,
        updatedAt: now,
      };
      await items.insertOne(doc);
      await lists.updateOne({ _id: listOid }, { $set: { updatedAt: now } });
      return mapItem(doc);
    },

    async updateItem(itemId, userId, updates) {
      const itemOid = toObjectId(itemId);
      const userOid = toObjectId(userId);
      if (!itemOid || !userOid) return null;

      const existing = await items.findOne({ _id: itemOid });
      if (!existing) return null;

      const accessible = await lists.findOne(
        { _id: existing.listId, $or: [{ userId: userOid }, { sharedWith: userOid }] },
        { projection: { _id: 1 } }
      );
      if (!accessible) return null;

      const now = new Date();
      const setFields: Partial<MongoItemDoc> = { updatedAt: now };
      if (updates.text !== undefined) setFields.text = updates.text;
      if (updates.done !== undefined) setFields.done = updates.done;
      if (updates.dueDate !== undefined) setFields.dueDate = updates.dueDate;

      const updated = await items.findOneAndUpdate(
        { _id: itemOid },
        { $set: setFields },
        { returnDocument: 'after' }
      );
      if (!updated) return null;

      await lists.updateOne({ _id: existing.listId }, { $set: { updatedAt: now } });
      return mapItem(updated);
    },

    async deleteItem(itemId, userId) {
      const itemOid = toObjectId(itemId);
      const userOid = toObjectId(userId);
      if (!itemOid || !userOid) return false;

      const existing = await items.findOne({ _id: itemOid });
      if (!existing) return false;

      const accessible = await lists.findOne(
        { _id: existing.listId, $or: [{ userId: userOid }, { sharedWith: userOid }] },
        { projection: { _id: 1 } }
      );
      if (!accessible) return false;

      await items.deleteOne({ _id: itemOid });
      await lists.updateOne({ _id: existing.listId }, { $set: { updatedAt: new Date() } });
      return true;
    },

    async reorderItems(listId, userId, itemIds) {
      const listOid = toObjectId(listId);
      const userOid = toObjectId(userId);
      if (!listOid || !userOid) return false;

      const accessible = await lists.findOne(
        { _id: listOid, $or: [{ userId: userOid }, { sharedWith: userOid }] },
        { projection: { _id: 1 } }
      );
      if (!accessible) return false;

      const now = new Date();
      const ops = itemIds
        .map((id, index) => {
          const itemOid = toObjectId(id);
          if (!itemOid) return null;
          return {
            updateOne: {
              filter: { _id: itemOid, listId: listOid },
              update: { $set: { position: index, updatedAt: now } },
            },
          };
        })
        .filter((op): op is NonNullable<typeof op> => op !== null);

      if (ops.length > 0) {
        await items.bulkWrite(ops);
      }
      return true;
    },

    async clearCompletedItems(listId, userId) {
      const listOid = toObjectId(listId);
      const userOid = toObjectId(userId);
      if (!listOid || !userOid) return null;

      const accessible = await lists.findOne(
        { _id: listOid, $or: [{ userId: userOid }, { sharedWith: userOid }] },
        { projection: { _id: 1 } }
      );
      if (!accessible) return null;

      const res = await items.deleteMany({ listId: listOid, done: true });
      return res.deletedCount;
    },

    async shareListWithEmail(listId, ownerId, targetEmail) {
      const listOid = toObjectId(listId);
      const ownerOid = toObjectId(ownerId);
      if (!listOid || !ownerOid) {
        return { ok: false, status: 404, error: 'List not found.' };
      }

      const owned = await lists.findOne({ _id: listOid, userId: ownerOid });
      if (!owned) {
        return { ok: false, status: 404, error: 'List not found.' };
      }

      const targetUser = await users.findOne({ email: targetEmail });
      if (!targetUser) {
        return {
          ok: false,
          status: 404,
          error: 'No registered user found with that email address.',
        };
      }

      if (targetUser._id.equals(ownerOid)) {
        return { ok: false, status: 400, error: 'You already own this list.' };
      }

      const updated = await lists.findOneAndUpdate(
        { _id: listOid, userId: ownerOid },
        { $addToSet: { sharedWith: targetUser._id }, $set: { updatedAt: new Date() } },
        { returnDocument: 'after' }
      );

      const ids = updated?.sharedWith ?? [];
      const sharedDocs =
        ids.length > 0
          ? await users
              .find({ _id: { $in: ids } }, { projection: { name: 1, email: 1 } })
              .toArray()
          : [];

      return {
        ok: true,
        sharedWith: sharedDocs.map((u) => ({
          id: u._id.toHexString(),
          name: u.name || u.email.split('@')[0],
          email: u.email,
        })),
      };
    },

    async unshareListWithUser(listId, ownerId, targetUserId) {
      const listOid = toObjectId(listId);
      const ownerOid = toObjectId(ownerId);
      const targetOid = toObjectId(targetUserId);
      if (!listOid || !ownerOid || !targetOid) return null;

      const updated = await lists.findOneAndUpdate(
        { _id: listOid, userId: ownerOid },
        { $pull: { sharedWith: targetOid }, $set: { updatedAt: new Date() } },
        { returnDocument: 'after' }
      );
      if (!updated) return null;

      const ids = updated.sharedWith ?? [];
      const sharedDocs =
        ids.length > 0
          ? await users
              .find({ _id: { $in: ids } }, { projection: { name: 1, email: 1 } })
              .toArray()
          : [];

      return sharedDocs.map((u) => ({
        id: u._id.toHexString(),
        name: u.name || u.email.split('@')[0],
        email: u.email,
      }));
    },

    async createPasswordResetToken(userId, tokenHash, expiresAt) {
      const userOid = toObjectId(userId);
      if (!userOid) throw new Error('Invalid userId');
      await passwordResets.deleteMany({ userId: userOid });
      await passwordResets.insertOne({
        _id: new ObjectId(),
        userId: userOid,
        tokenHash,
        expiresAt,
        createdAt: new Date(),
      });
    },

    async consumePasswordResetToken(tokenHash) {
      const doc = await passwordResets.findOneAndDelete({
        tokenHash,
        expiresAt: { $gt: new Date() },
      });
      if (!doc) return null;
      return doc.userId.toHexString();
    },

    async updateUserPassword(userId, passwordHash) {
      const userOid = toObjectId(userId);
      if (!userOid) throw new Error('Invalid userId');
      await users.updateOne({ _id: userOid }, { $set: { passwordHash } });
      await sessions.deleteMany({ userId: userOid });
    },

    getIncompleteTodosForUser,

    async getUsersDueForReminder(cooldownMs) {
      const cutoff = new Date(Date.now() - cooldownMs);
      const dueUsers = await users
        .find({
          $or: [
            { lastReminderSentAt: { $exists: false } },
            { lastReminderSentAt: null },
            { lastReminderSentAt: { $lte: cutoff } },
          ],
        })
        .toArray();

      const results: Array<{ userId: string; email: string; lists: IncompleteListSummary[] }> = [];
      for (const u of dueUsers) {
        const uid = u._id.toHexString();
        const incomplete = await getIncompleteTodosForUser(uid);
        if (incomplete.length > 0) {
          results.push({ userId: uid, email: u.email, lists: incomplete });
        }
      }
      return results;
    },

    async markReminderSent(userId) {
      const userOid = toObjectId(userId);
      if (!userOid) return;
      await users.updateOne(
        { _id: userOid },
        { $set: { lastReminderSentAt: new Date() } }
      );
    },

    async close() {
      await client.close();
    },
  };
}

function isoDateOffset(daysFromToday: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromToday);
  return d.toISOString().slice(0, 10);
}

export const DEMO_EMAIL = 'demo@taskflow.app';
export const DEMO_PASSWORD = 'DemoPass123!';

async function seedDemoAccount(store: DatabaseStore): Promise<void> {
  if (process.env.SEED_DEMO_ACCOUNT === 'false') return;
  if (process.env.VITEST || process.env.NODE_ENV === 'test') return;

  const existing = await store.findUserByEmail(DEMO_EMAIL);
  if (existing) return;

  const passwordHash = await hashPassword(DEMO_PASSWORD);
  let user: UserRecord;
  try {
    user = await store.createUser(DEMO_EMAIL, passwordHash, 'Demo User');
  } catch (err) {
    // Handle concurrent cold-start race where another instance just seeded the demo user
    if (err && typeof err === 'object' && 'code' in err && (err as { code?: number }).code === 11000) {
      return;
    }
    throw err;
  }

  const workList = await store.createList(user.id, 'Product Launch');
  const personalList = await store.createList(user.id, 'Personal Errands');

  const workItems = [
    { text: 'Review deployment checklist and HTTPS settings', done: true, dueDate: isoDateOffset(-2) },
    { text: 'Send live URL and README to judges', done: false, dueDate: isoDateOffset(-1) },
    { text: 'Verify mobile responsive layout on phone', done: false, dueDate: isoDateOffset(0) },
    { text: 'Prepare 2-minute walkthrough demo', done: false, dueDate: isoDateOffset(3) },
    { text: 'Set up automated CI tests on GitHub', done: true, dueDate: null },
  ];

  for (const w of workItems) {
    const created = await store.createItem(workList.id, user.id, w.text, w.dueDate);
    if (created && w.done) {
      await store.updateItem(created.id, user.id, { done: true });
    }
  }

  const personalItems = [
    { text: 'Buy groceries for the week', done: false, dueDate: isoDateOffset(1) },
    { text: 'Renew library books', done: true, dueDate: null },
    { text: 'Schedule dentist checkup', done: false, dueDate: isoDateOffset(5) },
  ];

  for (const p of personalItems) {
    const created = await store.createItem(personalList.id, user.id, p.text, p.dueDate);
    if (created && p.done) {
      await store.updateItem(created.id, user.id, { done: true });
    }
  }
}

declare global {
  // eslint-disable-next-line no-var
  var __taskflowStorePromise: Promise<DatabaseStore> | undefined;
}

export function getDb(): Promise<DatabaseStore> {
  if (!globalThis.__taskflowStorePromise) {
    globalThis.__taskflowStorePromise = (async () => {
      const mongoUri = process.env.MONGODB_URI?.trim();
      const dbName = process.env.MONGODB_DB_NAME?.trim() || 'taskflow';

      if (!mongoUri) {
        throw new Error(
          'MONGODB_URI environment variable is required. Set it in .env.local (for local dev) or your hosting environment.'
        );
      }

      const store = await createMongoStore(mongoUri, dbName);
      await seedDemoAccount(store);
      return store;
    })().catch((err) => {
      console.error('[ImpactFlow] DB disconnected:', err instanceof Error ? err.message : err);
      globalThis.__taskflowStorePromise = undefined;
      throw err;
    });
  }
  return globalThis.__taskflowStorePromise;
}

export async function resetDbForTests(): Promise<void> {
  const store = await getDb();
  await store.clearForTests();
}

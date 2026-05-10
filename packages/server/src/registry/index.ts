import { eq, like, and, sql } from 'drizzle-orm';
import { getDb } from '../db/connection.js';
import { users, organizations, instances, sessions, queueItems, fileEntries, messages } from '../db/schema/index.js';
import { generateId } from '../auth/crypto.js';
import type { Organization, User, Instance, Session, QueueItem, FileEntry, Message, QueueStatusResponse } from '@openclaw/shared';
import { TIME } from '@openclaw/shared';

// === Organizations ===

export function createOrg(data: { name: string; slug: string }): Organization {
  const db = getDb();
  const now = new Date().toISOString();
  const org: Organization = {
    id: generateId('org'),
    name: data.name,
    slug: data.slug,
    status: 'active',
    maxMembers: 10,
    config: '{}',
    createdAt: now,
    updatedAt: now,
  };
  db.insert(organizations).values(org).run();
  return org;
}

export function listOrgs(): Organization[] {
  return getDb().select().from(organizations).all() as Organization[];
}

export function getOrg(id: string): Organization | undefined {
  return getDb().select().from(organizations).where(eq(organizations.id, id)).get() as Organization | undefined;
}

export function updateOrg(id: string, data: Partial<Organization>): void {
  getDb().update(organizations).set({ ...data, updatedAt: new Date().toISOString() }).where(eq(organizations.id, id)).run();
}

export function deleteOrg(id: string): void {
  getDb().delete(organizations).where(eq(organizations.id, id)).run();
}

// === Users ===

export function createUser(data: { orgId: string; email: string; passwordHash: string; role: string; displayName: string }): User {
  const db = getDb();
  const now = new Date().toISOString();
  const user: User = {
    id: generateId('user'),
    orgId: data.orgId,
    email: data.email,
    passwordHash: data.passwordHash,
    role: data.role as User['role'],
    displayName: data.displayName,
    status: 'active',
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  };
  db.insert(users).values(user).run();
  return user;
}

export function getUser(id: string): User | undefined {
  return getDb().select().from(users).where(eq(users.id, id)).get() as User | undefined;
}

export function getUserByEmail(email: string): User | undefined {
  return getDb().select().from(users).where(eq(users.email, email)).get() as User | undefined;
}

export function listUsers(orgId?: string): User[] {
  if (orgId) {
    return getDb().select().from(users).where(eq(users.orgId, orgId)).all() as User[];
  }
  return getDb().select().from(users).all() as User[];
}

export function updateUser(id: string, data: Partial<User>): void {
  getDb().update(users).set({ ...data, updatedAt: new Date().toISOString() }).where(eq(users.id, id)).run();
}

export function deleteUser(id: string): void {
  getDb().delete(users).where(eq(users.id, id)).run();
}

// === Instances ===

export function createInstance(data: { orgId: string; workspace: string }): Instance {
  const db = getDb();
  const now = new Date().toISOString();
  const inst: Instance = {
    id: generateId('inst'),
    orgId: data.orgId,
    status: 'creating',
    containerId: null,
    port: null,
    workspace: data.workspace,
    model: 'claude-sonnet-4-6',
    apiKeyEncrypted: null,
    cpuLimit: 1,
    memoryLimit: 512,
    lastActiveAt: null,
    tombstoneAt: null,
    totalSessions: 0,
    totalRuntime: 0,
    createdAt: now,
    updatedAt: now,
  };
  db.insert(instances).values(inst).run();
  return inst;
}

export function getInstance(id: string): Instance | undefined {
  return getDb().select().from(instances).where(eq(instances.id, id)).get() as Instance | undefined;
}

export function getInstanceByOrg(orgId: string): Instance | undefined {
  return getDb().select().from(instances).where(eq(instances.orgId, orgId)).get() as Instance | undefined;
}

export function listInstances(status?: string): Instance[] {
  if (status) {
    return getDb().select().from(instances).where(eq(instances.status, status as any)).all() as Instance[];
  }
  return getDb().select().from(instances).all() as Instance[];
}

export function updateInstance(id: string, data: Partial<Instance>): void {
  getDb().update(instances).set({ ...data, updatedAt: new Date().toISOString() }).where(eq(instances.id, id)).run();
}

export function deleteInstance(id: string): void {
  getDb().delete(instances).where(eq(instances.id, id)).run();
}

// === Sessions ===

export function createSession(data: { orgId: string; userId: string; title?: string }): Session {
  const db = getDb();
  const now = new Date().toISOString();
  const session: Session = {
    id: generateId('sess'),
    orgId: data.orgId,
    userId: data.userId,
    title: data.title || '新对话',
    messageCount: 0,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
  db.insert(sessions).values(session).run();
  return session;
}

export function getSession(id: string): Session | undefined {
  return getDb().select().from(sessions).where(eq(sessions.id, id)).get() as Session | undefined;
}

export function listSessions(userId: string): Session[] {
  return getDb().select().from(sessions).where(eq(sessions.userId, userId)).all() as Session[];
}

// === Queue ===

export function enqueueMessage(data: { orgId: string; userId: string; sessionId: string; message: string }): QueueItem {
  const db = getDb();
  const now = new Date().toISOString();
  const item: QueueItem = {
    id: generateId('q'),
    orgId: data.orgId,
    userId: data.userId,
    sessionId: data.sessionId,
    message: data.message,
    status: 'queued',
    queuedAt: now,
    startedAt: null,
    completedAt: null,
  };
  db.insert(queueItems).values(item).run();
  return item;
}

export function getNextQueuedItem(orgId: string): QueueItem | undefined {
  return getDb().select().from(queueItems)
    .where(and(eq(queueItems.orgId, orgId), eq(queueItems.status, 'queued' as any)))
    .orderBy(queueItems.queuedAt)
    .get() as QueueItem | undefined;
}

export function updateQueueItem(id: string, data: Partial<QueueItem>): void {
  getDb().update(queueItems).set(data).where(eq(queueItems.id, id)).run();
}

export function getQueueStatus(orgId: string): QueueStatusResponse {
  const db = getDb();
  const queued = db.select().from(queueItems)
    .where(and(eq(queueItems.orgId, orgId), eq(queueItems.status, 'queued' as any)))
    .all() as QueueItem[];
  const processing = db.select().from(queueItems)
    .where(and(eq(queueItems.orgId, orgId), eq(queueItems.status, 'processing' as any)))
    .get() as QueueItem | undefined;
  const allItems = db.select().from(queueItems)
    .where(eq(queueItems.orgId, orgId))
    .orderBy(queueItems.queuedAt)
    .all() as QueueItem[];

  const estimateMs = queued.length * (processing ? 15000 : 5000);

  return {
    orgId,
    queueLength: queued.length,
    currentProcessing: processing?.id ?? null,
    estimatedWaitMs: estimateMs,
    items: allItems.slice(0, 20),
  };
}

// === Files ===

export function upsertFileEntry(data: {
  orgId: string; userId: string; path: string; filename: string;
  size?: number; mimeType?: string; isDirectory?: boolean; permissions?: string;
}): FileEntry {
  const db = getDb();
  const existing = db.select().from(fileEntries)
    .where(and(eq(fileEntries.orgId, data.orgId), eq(fileEntries.path, data.path)))
    .get() as FileEntry | undefined;

  const now = new Date().toISOString();
  if (existing) {
    db.update(fileEntries).set({
      size: data.size ?? existing.size,
      mimeType: data.mimeType ?? existing.mimeType,
      updatedAt: now,
    } as any).where(eq(fileEntries.id, existing.id)).run();
    return { ...existing, size: data.size ?? existing.size, updatedAt: now };
  }

  const entry: FileEntry = {
    id: generateId('file'),
    orgId: data.orgId,
    userId: data.userId,
    path: data.path,
    filename: data.filename,
    size: data.size ?? 0,
    mimeType: data.mimeType ?? 'application/octet-stream',
    isDirectory: data.isDirectory ?? false,
    permissions: data.permissions ?? 'owner',
    createdAt: now,
    updatedAt: now,
  };
  db.insert(fileEntries).values(entry).run();
  return entry;
}

export function listFiles(orgId: string, userId?: string, prefix?: string): FileEntry[] {
  const db = getDb();
  const conditions = [eq(fileEntries.orgId, orgId)];
  if (prefix) {
    conditions.push(like(fileEntries.path, `${prefix}%`));
  }
  return db.select().from(fileEntries).where(and(...conditions)).all() as FileEntry[];
}

// === Messages ===

export function createMessage(data: { sessionId: string; role: string; content: string }): Message {
  const db = getDb();
  const now = new Date().toISOString();
  const msg: Message = { id: generateId('msg'), ...data, role: data.role as Message['role'], createdAt: now };
  db.insert(messages).values(msg).run();
  // Update session message count
  const count = db.select({ count: sql<number>`count(*)` }).from(messages).where(eq(messages.sessionId, data.sessionId)).get()?.count ?? 0;
  db.update(sessions).set({ messageCount: count, updatedAt: now } as any).where(eq(sessions.id, data.sessionId)).run();
  return msg;
}

export function getSessionMessages(sessionId: string): Message[] {
  return getDb().select().from(messages).where(eq(messages.sessionId, sessionId)).orderBy(messages.createdAt).all() as Message[];
}

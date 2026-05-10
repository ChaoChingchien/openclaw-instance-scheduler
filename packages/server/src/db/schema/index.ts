import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';

export const organizations = sqliteTable('organizations', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  status: text('status', { enum: ['active', 'disabled'] }).notNull().default('active'),
  maxMembers: integer('max_members').notNull().default(10),
  config: text('config').notNull().default('{}'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  orgId: text('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: text('role', { enum: ['super_admin', 'team_admin', 'member'] }).notNull().default('member'),
  displayName: text('display_name').notNull(),
  status: text('status', { enum: ['active', 'disabled'] }).notNull().default('active'),
  lastLoginAt: text('last_login_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const instances = sqliteTable('instances', {
  id: text('id').primaryKey(),
  orgId: text('org_id').notNull().unique().references(() => organizations.id, { onDelete: 'cascade' }),
  status: text('status', {
    enum: ['creating', 'running', 'paused', 'tombstone', 'archived', 'failed'],
  }).notNull().default('creating'),
  containerId: text('container_id'),
  port: integer('port'),
  workspace: text('workspace').notNull(),
  model: text('model').notNull().default('claude-sonnet-4-6'),
  apiKeyEncrypted: text('api_key_encrypted'),
  cpuLimit: real('cpu_limit').notNull().default(1),
  memoryLimit: integer('memory_limit').notNull().default(512),
  lastActiveAt: text('last_active_at'),
  tombstoneAt: text('tombstone_at'),
  totalSessions: integer('total_sessions').notNull().default(0),
  totalRuntime: integer('total_runtime').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey(),
  orgId: text('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: text('title').notNull().default('新对话'),
  messageCount: integer('message_count').notNull().default(0),
  status: text('status', { enum: ['active', 'archived'] }).notNull().default('active'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const queueItems = sqliteTable('queue_items', {
  id: text('id').primaryKey(),
  orgId: text('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  sessionId: text('session_id').notNull().references(() => sessions.id, { onDelete: 'cascade' }),
  message: text('message').notNull(),
  status: text('status', { enum: ['queued', 'processing', 'done', 'failed'] }).notNull().default('queued'),
  queuedAt: text('queued_at').notNull(),
  startedAt: text('started_at'),
  completedAt: text('completed_at'),
});

export const messages = sqliteTable('messages', {
  id: text('id').primaryKey(),
  sessionId: text('session_id').notNull().references(() => sessions.id, { onDelete: 'cascade' }),
  role: text('role', { enum: ['user', 'assistant', 'system'] }).notNull(),
  content: text('content').notNull(),
  createdAt: text('created_at').notNull(),
});

export const fileEntries = sqliteTable('file_entries', {
  id: text('id').primaryKey(),
  orgId: text('org_id').notNull().references(() => organizations.id, { onDelete: 'cascade' }),
  userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  path: text('path').notNull(),
  filename: text('filename').notNull(),
  size: integer('size').notNull().default(0),
  mimeType: text('mime_type').notNull().default('application/octet-stream'),
  isDirectory: integer('is_directory', { mode: 'boolean' }).notNull().default(false),
  permissions: text('permissions').notNull().default('owner'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

export const InstanceStatus = {
  CREATING: 'creating',
  RUNNING: 'running',
  PAUSED: 'paused',
  TOMBSTONE: 'tombstone',
  ARCHIVED: 'archived',
  FAILED: 'failed',
} as const;
export type InstanceStatus = (typeof InstanceStatus)[keyof typeof InstanceStatus];

export const UserRole = {
  SUPER_ADMIN: 'super_admin',
  TEAM_ADMIN: 'team_admin',
  MEMBER: 'member',
} as const;
export type UserRole = (typeof UserRole)[keyof typeof UserRole];

export const OrgStatus = {
  ACTIVE: 'active',
  DISABLED: 'disabled',
} as const;
export type OrgStatus = (typeof OrgStatus)[keyof typeof OrgStatus];

export const QueueStatus = {
  QUEUED: 'queued',
  PROCESSING: 'processing',
  DONE: 'done',
  FAILED: 'failed',
} as const;
export type QueueStatus = (typeof QueueStatus)[keyof typeof QueueStatus];

export const SessionStatus = {
  ACTIVE: 'active',
  ARCHIVED: 'archived',
} as const;
export type SessionStatus = (typeof SessionStatus)[keyof typeof SessionStatus];

export interface Organization {
  id: string;
  name: string;
  slug: string;
  status: OrgStatus;
  maxMembers: number;
  config: string;
  createdAt: string;
  updatedAt: string;
}

export interface User {
  id: string;
  orgId: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  displayName: string;
  status: 'active' | 'disabled';
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Instance {
  id: string;
  orgId: string;
  status: InstanceStatus;
  containerId: string | null;
  port: number | null;
  workspace: string;
  model: string;
  apiKeyEncrypted: string | null;
  cpuLimit: number;
  memoryLimit: number;
  lastActiveAt: string | null;
  tombstoneAt: string | null;
  totalSessions: number;
  totalRuntime: number;
  createdAt: string;
  updatedAt: string;
}

export interface QueueItem {
  id: string;
  orgId: string;
  userId: string;
  sessionId: string;
  message: string;
  status: QueueStatus;
  queuedAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

export interface Session {
  id: string;
  orgId: string;
  userId: string;
  title: string;
  messageCount: number;
  status: SessionStatus;
  createdAt: string;
  updatedAt: string;
}

export interface FileEntry {
  id: string;
  orgId: string;
  userId: string;
  path: string;
  filename: string;
  size: number;
  mimeType: string;
  isDirectory: boolean;
  permissions: string;
  createdAt: string;
  updatedAt: string;
}

export interface SystemMetrics {
  cpu: {
    totalPercent: number;
    perInstance: Record<string, number>;
  };
  memory: {
    totalMB: number;
    usedMB: number;
    percent: number;
    perInstance: Record<string, number>;
  };
  disk: {
    totalGB: number;
    usedGB: number;
    percent: number;
  };
  instances: {
    running: number;
    paused: number;
    tombstone: number;
    archived: number;
    total: number;
  };
}

export interface Message {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: string;
}

export interface QueueStatusResponse {
  orgId: string;
  queueLength: number;
  currentProcessing: string | null;
  estimatedWaitMs: number;
  items: QueueItem[];
}

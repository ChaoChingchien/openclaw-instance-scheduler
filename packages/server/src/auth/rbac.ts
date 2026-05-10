import type { UserRole } from '@openclaw/shared';

interface Permission {
  resource: string;
  action: 'create' | 'read' | 'update' | 'delete';
}

const rolePermissions: Record<UserRole, Permission[]> = {
  super_admin: [
    { resource: 'org', action: 'create' },
    { resource: 'org', action: 'read' },
    { resource: 'org', action: 'update' },
    { resource: 'org', action: 'delete' },
    { resource: 'user', action: 'create' },
    { resource: 'user', action: 'read' },
    { resource: 'user', action: 'update' },
    { resource: 'user', action: 'delete' },
    { resource: 'instance', action: 'create' },
    { resource: 'instance', action: 'read' },
    { resource: 'instance', action: 'update' },
    { resource: 'instance', action: 'delete' },
    { resource: 'file', action: 'read' },
    { resource: 'file', action: 'update' },
    { resource: 'file', action: 'delete' },
    { resource: 'settings', action: 'read' },
    { resource: 'settings', action: 'update' },
  ],
  team_admin: [
    { resource: 'org', action: 'read' },
    { resource: 'org', action: 'update' },
    { resource: 'user', action: 'create' },
    { resource: 'user', action: 'read' },
    { resource: 'user', action: 'update' },
    { resource: 'user', action: 'delete' },
    { resource: 'instance', action: 'read' },
    { resource: 'instance', action: 'update' },
    { resource: 'file', action: 'read' },
    { resource: 'file', action: 'update' },
    { resource: 'file', action: 'delete' },
    { resource: 'settings', action: 'read' },
  ],
  member: [
    { resource: 'user', action: 'read' },
    { resource: 'user', action: 'update' },
    { resource: 'instance', action: 'read' },
    { resource: 'file', action: 'read' },
    { resource: 'file', action: 'update' },
  ],
};

export function hasPermission(role: UserRole, resource: string, action: string): boolean {
  return rolePermissions[role]?.some(
    (p) => p.resource === resource && p.action === action
  ) ?? false;
}

export function requireRole(role: UserRole, allowedRoles: UserRole[]): boolean {
  return allowedRoles.includes(role);
}

export const SUPER_ADMIN_ONLY: UserRole[] = ['super_admin'];
export const ADMIN_ROLES: UserRole[] = ['super_admin', 'team_admin'];
export const ALL_ROLES: UserRole[] = ['super_admin', 'team_admin', 'member'];

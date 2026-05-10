import type { InstanceStatus } from '@openclaw/shared';

export type Transition = [InstanceStatus, InstanceStatus];

// All valid state transitions
export const ALLOWED_TRANSITIONS: Transition[] = [
  ['creating', 'running'],
  ['creating', 'failed'],
  ['running', 'paused'],       // task done → pause
  ['running', 'tombstone'],    // manual stop
  ['paused', 'running'],       // new message → resume
  ['paused', 'tombstone'],     // timeout → tombstone
  ['tombstone', 'running'],    // new message → cold start
  ['tombstone', 'archived'],   // long inactive → archive
  ['paused', 'archived'],      // manual archive
  ['archived', 'running'],     // manual restore
  ['failed', 'tombstone'],     // cleanup from failed
];

export function canTransition(from: InstanceStatus, to: InstanceStatus): boolean {
  return ALLOWED_TRANSITIONS.some(([f, t]) => f === from && t === to);
}

export function validateTransition(from: InstanceStatus, to: InstanceStatus): void {
  if (!canTransition(from, to)) {
    throw new Error(`Invalid state transition: ${from} → ${to}`);
  }
}

export function isActive(status: InstanceStatus): boolean {
  return status === 'running';
}

export function isPaused(status: InstanceStatus): boolean {
  return status === 'paused';
}

export function isStopped(status: InstanceStatus): boolean {
  return status === 'tombstone' || status === 'archived' || status === 'failed';
}

import type { Instance } from '@openclaw/shared';
import { MEMORY_THRESHOLDS } from '@openclaw/shared';
import type { InstanceStatus } from '@openclaw/shared';

export interface SystemMetrics {
  memoryPercent: number;
  cpuPercent: number;
  totalMemoryMB: number;
  usedMemoryMB: number;
}

export interface PolicyDecision {
  recommendedStatus: InstanceStatus;
  reason: string;
}

/**
 * Adaptive scheduling policy:
 * - < 60% memory: keep PAUSED (fast wakeup)
 * - 60-80%: active users keep PAUSED, inactive → TOMBSTONE
 * - > 80%: everyone → TOMBSTONE
 */
export function evaluate(
  instance: Instance,
  currentStatus: InstanceStatus,
  metrics: SystemMetrics,
): PolicyDecision | null {
  // Only evaluate PAUSED or RUNNING instances that should be candidates for change
  if (currentStatus === 'archived') return null;
  if (currentStatus === 'creating') return null;
  if (currentStatus === 'failed') return { recommendedStatus: 'tombstone', reason: 'Failed instance cleanup' };

  const now = Date.now();
  const lastActive = instance.lastActiveAt ? new Date(instance.lastActiveAt).getTime() : now;
  const inactiveMinutes = (now - lastActive) / (1000 * 60);

  // === RUNNING → PAUSED: idle timeout ===
  if (currentStatus === 'running') {
    // Check if task completed (no activity for 30s is a good proxy during dev)
    // In production, task_done webhook triggers this directly
    return null; // Let the task_done webhook handle this
  }

  // === PAUSED → evaluation ===
  if (currentStatus === 'paused') {
    const pausedTime = instance.tombstoneAt ? (now - new Date(instance.tombstoneAt).getTime()) / 1000 : 0;
    const isRecentlyActive = inactiveMinutes < 30;

    if (metrics.memoryPercent < MEMORY_THRESHOLDS.WATERMARK_LOW * 100) {
      // Memory is abundant, keep paused
      if (pausedTime > 30 * 60) {
        // 30min paused: tombstone even under low memory
        return { recommendedStatus: 'tombstone', reason: 'Long idle, freeing resources' };
      }
      return null;
    }

    if (metrics.memoryPercent < MEMORY_THRESHOLDS.WATERMARK_MID * 100) {
      // Moderate memory pressure
      if (!isRecentlyActive && pausedTime > 10 * 60) {
        return { recommendedStatus: 'tombstone', reason: `Inactive ${Math.round(inactiveMinutes)}min, moderate memory pressure` };
      }
      return null;
    }

    // High memory pressure — tombstone everyone paused
    return { recommendedStatus: 'tombstone', reason: `Memory at ${Math.round(metrics.memoryPercent)}%, freeing paused instances` };
  }

  // === TOMBSTONE → ARCHIVED: N days inactive ===
  if (currentStatus === 'tombstone') {
    const tombstoneTime = instance.tombstoneAt ? (now - new Date(instance.tombstoneAt).getTime()) : 0;
    const daysInactive = tombstoneTime / (1000 * 60 * 60 * 24);
    if (daysInactive >= 7) {
      return { recommendedStatus: 'archived', reason: `Inactive ${Math.round(daysInactive)} days, archiving` };
    }
    return null;
  }

  return null;
}

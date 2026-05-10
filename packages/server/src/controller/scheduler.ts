import { TIME } from '@openclaw/shared';
import type { Instance, InstanceStatus } from '@openclaw/shared';
import { validateTransition } from './state-machine.js';
import { evaluate, type SystemMetrics } from './policy.js';
import { DockerManager } from '../docker/manager.js';
import { getInstanceByOrg, updateInstance, listInstances } from '../registry/index.js';
import { decrypt } from '../auth/crypto.js';
import { config } from '../config.js';
import { metricsHistory } from './metrics-history.js';
import type pino from 'pino';

export class SchedulerController {
  private docker: DockerManager;
  private logger: pino.Logger;
  private tickTimer: ReturnType<typeof setInterval> | null = null;
  private broadcastFn: ((event: string, payload: any) => void) | null = null;

  constructor(logger: pino.Logger) {
    this.docker = DockerManager.getInstance();
    this.logger = logger.child({ module: 'scheduler' });
  }

  private resolveApiKey(inst: Instance): string | undefined {
    if (inst.apiKeyEncrypted) {
      try {
        return decrypt(inst.apiKeyEncrypted, config.authSecret);
      } catch (err) {
        this.logger.error({ instanceId: inst.id }, 'Failed to decrypt API key');
        return undefined;
      }
    }
    return undefined;
  }

  setBroadcast(fn: (event: string, payload: any) => void) {
    this.broadcastFn = fn;
  }

  start() {
    this.logger.info('Scheduler started');
    this.tickTimer = setInterval(() => this.tick(), TIME.SCHEDULER_TICK_MS);
    // Run first tick immediately
    this.tick();
  }

  stop() {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    this.logger.info('Scheduler stopped');
  }

  private async tick() {
    try {
      const dockerOk = await this.docker.isRunning();
      if (!dockerOk) {
        this.logger.warn('Docker not available, skipping tick');
        return;
      }

      const metrics = await this.collectSystemMetrics();
      const allInstances = listInstances();

      for (const inst of allInstances) {
        await this.evaluateAndTransition(inst, metrics);
      }

      // Push metrics to history (keep last 60 entries)
      metricsHistory.push({
        timestamp: Date.now(),
        memoryPercent: Math.round(metrics.memoryPercent * 10) / 10,
        cpuPercent: Math.round(metrics.cpuPercent * 10) / 10,
        memoryUsedMB: Math.round(metrics.usedMemoryMB * 10) / 10,
        memoryTotalMB: Math.round(metrics.totalMemoryMB * 10) / 10,
      });
      if (metricsHistory.length > 60) metricsHistory.shift();
    } catch (err) {
      this.logger.error({ err }, 'Scheduler tick error');
    }
  }

  private async collectSystemMetrics(): Promise<SystemMetrics> {
    const allInstances = listInstances();
    let totalMemoryMB = 0;
    let usedMemoryMB = 0;
    let cpuSum = 0;
    let cpuCount = 0;

    for (const inst of allInstances) {
      totalMemoryMB += inst.memoryLimit || 512;
      if (inst.containerId && (inst.status === 'running' || inst.status === 'paused')) {
        try {
          const stats = await this.docker.getStats(inst.containerId);
          if (stats) {
            usedMemoryMB += stats.memoryMb;
            cpuSum += stats.cpuPercent;
            cpuCount++;
          } else {
            usedMemoryMB += inst.memoryLimit * 0.5;
          }
        } catch {
          usedMemoryMB += inst.memoryLimit * 0.5;
        }
      }
    }

    const memoryPercent = totalMemoryMB > 0 ? (usedMemoryMB / totalMemoryMB) * 100 : 0;
    const cpuPercent = cpuCount > 0 ? cpuSum / cpuCount : 0;
    return { memoryPercent, cpuPercent, totalMemoryMB, usedMemoryMB };
  }

  private async evaluateAndTransition(inst: Instance, metrics: SystemMetrics) {
    const decision = evaluate(inst, inst.status as InstanceStatus, metrics);
    if (!decision) return;

    const fromStatus = inst.status as InstanceStatus;
    const toStatus = decision.recommendedStatus;

    try {
      validateTransition(fromStatus, toStatus);
      this.logger.info({ instanceId: inst.id, from: fromStatus, to: toStatus, reason: decision.reason }, 'Executing transition');

      // Execute Docker operations
      switch (toStatus) {
        case 'tombstone':
          if (inst.containerId) await this.docker.stop(inst.containerId);
          updateInstance(inst.id, {
            status: 'tombstone',
            tombstoneAt: new Date().toISOString(),
            containerId: null,
          });
          break;
        case 'archived':
          updateInstance(inst.id, { status: 'archived' });
          break;
        case 'running':
          // Cold start from TOMBSTONE
          if (fromStatus === 'tombstone' && inst.port) {
            const apiKey = this.resolveApiKey(inst);
            if (apiKey) this.logger.info({ orgId: inst.orgId }, 'apiKey configured');
            const result = await this.docker.createContainer({
              orgId: inst.orgId,
              workspace: inst.workspace,
              port: inst.port,
              cpuLimit: inst.cpuLimit,
              memoryLimitMb: inst.memoryLimit,
              apiKey,
              model: inst.model,
            });
            await this.docker.start(result.id);
            updateInstance(inst.id, {
              status: 'running',
              containerId: result.id,
              lastActiveAt: new Date().toISOString(),
            });
          }
          break;
      }

      // Broadcast status change
      if (this.broadcastFn) {
        this.broadcastFn('instance:status_change', {
          instanceId: inst.id,
          orgId: inst.orgId,
          from: fromStatus,
          to: toStatus,
          reason: decision.reason,
        });
      }
    } catch (err) {
      this.logger.error({ err, instanceId: inst.id, from: fromStatus, to: toStatus }, 'Transition failed');
      if (toStatus === 'tombstone') {
        // Force mark as tombstone even if Docker fails
        updateInstance(inst.id, { status: 'tombstone', tombstoneAt: new Date().toISOString() });
      }
    }
  }

  // Called by webhook when task is done
  async onTaskDone(orgId: string) {
    const inst = getInstanceByOrg(orgId);
    if (!inst || inst.status !== 'running') return;

    try {
      if (inst.containerId) await this.docker.pause(inst.containerId);
      updateInstance(inst.id, { status: 'paused', tombstoneAt: new Date().toISOString() });
      this.logger.info({ orgId }, 'Task done → paused');

      if (this.broadcastFn) {
        this.broadcastFn('instance:status_change', {
          instanceId: inst.id, orgId,
          from: 'running', to: 'paused', reason: 'Task completed',
        });
      }
    } catch (err) {
      this.logger.error({ err, orgId }, 'onTaskDone failed');
    }
  }

  // Called when new message arrives — wake up instance
  async onNewMessage(orgId: string) {
    const inst = getInstanceByOrg(orgId);
    if (!inst) return;

    try {
      if (inst.status === 'paused' && inst.containerId) {
        await this.docker.unpause(inst.containerId);
        updateInstance(inst.id, { status: 'running', lastActiveAt: new Date().toISOString() });
        this.logger.info({ orgId }, 'New message → unpaused');

        if (this.broadcastFn) {
          this.broadcastFn('instance:status_change', {
            instanceId: inst.id, orgId,
            from: 'paused', to: 'running', reason: 'New message',
          });
        }
      } else if (inst.status === 'tombstone') {
        // Cold start
        const port = inst.port || (18000 + Math.floor(Math.random() * 1000));
        const apiKey = this.resolveApiKey(inst);
        if (apiKey) this.logger.info({ orgId }, 'apiKey configured');
        const result = await this.docker.createContainer({
          orgId, workspace: inst.workspace, port,
          cpuLimit: inst.cpuLimit, memoryLimitMb: inst.memoryLimit,
          apiKey,
          model: inst.model,
        });
        await this.docker.start(result.id);
        updateInstance(inst.id, {
          status: 'running', containerId: result.id, port,
          lastActiveAt: new Date().toISOString(),
        });

        if (this.broadcastFn) {
          this.broadcastFn('instance:status_change', {
            instanceId: inst.id, orgId,
            from: 'tombstone', to: 'running', reason: 'New message (cold start)',
          });
        }
      }
    } catch (err) {
      this.logger.error({ err, orgId }, 'onNewMessage failed');
    }
  }
}


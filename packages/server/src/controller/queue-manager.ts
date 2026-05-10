import { eq } from 'drizzle-orm';
import { TIME } from '@openclaw/shared';
import type pino from 'pino';
import { getNextQueuedItem, updateQueueItem, getInstanceByOrg as getInstance, createMessage } from '../registry/index.js';
import { getDb } from '../db/connection.js';
import { queueItems } from '../db/schema/index.js';
import { SchedulerController } from './scheduler.js';

export class QueueManager {
  private logger: pino.Logger;
  private scheduler: SchedulerController;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private processingOrgs = new Set<string>();

  constructor(logger: pino.Logger, scheduler: SchedulerController) {
    this.logger = logger.child({ module: 'queue' });
    this.scheduler = scheduler;
  }

  start() {
    this.logger.info('Queue consumer started');
    this.pollTimer = setInterval(() => this.poll(), TIME.QUEUE_POLL_MS);
  }

  stop() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private async poll() {
    try {
      const db = getDb();
      const orgs = db
        .select({ orgId: queueItems.orgId })
        .from(queueItems)
        .where(eq(queueItems.status, 'queued' as any))
        .all() as { orgId: string }[];

      const uniqueOrgs = [...new Set(orgs.map(o => o.orgId))];

      for (const orgId of uniqueOrgs) {
        if (this.processingOrgs.has(orgId)) continue;
        const item = getNextQueuedItem(orgId);
        if (!item) continue;
        this.processingOrgs.add(orgId);
        this.processItem(orgId, item).finally(() => this.processingOrgs.delete(orgId));
      }
    } catch (err) {
      this.logger.error({ err }, 'Queue poll error');
    }
  }

  private async processItem(orgId: string, item: { id: string; message: string; sessionId: string }) {
    this.logger.info({ orgId, itemId: item.id }, 'Processing queue item');
    updateQueueItem(item.id, { status: 'processing', startedAt: new Date().toISOString() });

    try {
      await this.scheduler.onNewMessage(orgId);
      const inst = getInstance(orgId);
      if (!inst || !inst.port) throw new Error(`Instance not ready for org ${orgId}`);

      await this.forwardToOpenClaw(inst.port, item.message, item.sessionId);
      updateQueueItem(item.id, { status: 'done', completedAt: new Date().toISOString() });
      this.logger.info({ orgId, itemId: item.id }, 'Queue item processed');
    } catch (err) {
      this.logger.error({ err, orgId, itemId: item.id }, 'Queue item failed');
      updateQueueItem(item.id, { status: 'failed', completedAt: new Date().toISOString() });
    }
  }

  private async forwardToOpenClaw(port: number, message: string, sessionId: string): Promise<any> {
    const urls = [
      `http://host.docker.internal:${port}/api/chat`,
      `http://localhost:${port}/api/chat`,
    ];
    let lastError: Error | null = null;
    for (const url of urls) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ message, sessionId }),
        });
        if (res.ok) {
          const data = await res.json();
          // Store assistant response if present
          const responseText = data.response || data.content || data.message || '';
          if (responseText) {
            createMessage({ sessionId, role: 'assistant', content: responseText });
            this.logger.info({ sessionId }, 'Assistant response stored in messages');
          }
          return data;
        }
      } catch (err: any) {
        lastError = err;
      }
    }
    throw lastError || new Error(`Cannot reach OpenClaw on port ${port}`);
  }
}

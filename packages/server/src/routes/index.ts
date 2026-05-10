import { Router } from 'express';
import type pino from 'pino';
import os from 'os';
import { hashPassword, verifyPassword, encrypt, decrypt } from '../auth/crypto.js';
import { config } from '../config.js';
import { hasPermission } from '../auth/rbac.js';
import * as repo from '../registry/index.js';
import { FileManager } from '../files/file-manager.js';
import { SchedulerController } from '../controller/scheduler.js';
import { metricsHistory } from '../controller/metrics-history.js';

export function createRouter(logger: pino.Logger, scheduler?: SchedulerController) {
  const router = Router();
  const fileManager = new FileManager();

  // === Auth middleware ===
  function getUser(req: any) {
    const userId = req.headers['x-user-id'] as string;
    if (!userId) return null;
    return repo.getUser(userId) || null;
  }

  function requireAuth(req: any, res: any, next: any) {
    const user = getUser(req);
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    req.user = user;
    next();
  }

  function requirePermission(resource: string, action: string) {
    return (req: any, res: any, next: any) => {
      if (!hasPermission(req.user.role, resource, action)) {
        return res.status(403).json({ error: 'Forbidden' });
      }
      next();
    };
  }

  // === Auth Routes ===
  router.post('/auth/register', (req, res) => {
    const { orgName, email, password, displayName } = req.body;
    if (!orgName || !email || !password) {
      return res.status(400).json({ error: 'orgName, email, password required' });
    }
    const org = repo.createOrg({ name: orgName, slug: orgName.toLowerCase().replace(/\s+/g, '-') });
    const user = repo.createUser({
      orgId: org.id, email,
      passwordHash: hashPassword(password),
      role: 'team_admin',
      displayName: displayName || email.split('@')[0],
    });
    repo.createInstance({ orgId: org.id, workspace: `./data/workspaces/${org.id}` });
    res.json({ orgId: org.id, userId: user.id });
  });

  router.post('/auth/login', (req, res) => {
    const { email, password } = req.body;
    const user = repo.getUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }
    repo.updateUser(user.id, { lastLoginAt: new Date().toISOString() });
    res.json({ userId: user.id, orgId: user.orgId, role: user.role, displayName: user.displayName });
  });

  // === Org Routes ===
  router.get('/orgs', requireAuth, requirePermission('org', 'read'), (req, res) => {
    res.json(repo.listOrgs());
  });

  router.post('/orgs', requireAuth, requirePermission('org', 'create'), (req, res) => {
    const { name, slug } = req.body;
    res.json(repo.createOrg({ name, slug: slug || name.toLowerCase().replace(/\s+/g, '-') }));
  });

  router.get('/orgs/:id', requireAuth, (req, res) => {
    const org = repo.getOrg(req.params.id);
    if (!org) return res.status(404).json({ error: 'Not found' });
    if (req.user.role === 'team_admin' && req.user.orgId !== org.id) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    res.json(org);
  });

  router.put('/orgs/:id', requireAuth, requirePermission('org', 'update'), (req, res) => {
    const { name, maxMembers, status } = req.body;
    const updates: Record<string, any> = {};
    if (name !== undefined) updates.name = name;
    if (maxMembers !== undefined) updates.maxMembers = maxMembers;
    if (status !== undefined) updates.status = status;
    repo.updateOrg(req.params.id, updates);
    res.json({ success: true });
  });

  router.delete('/orgs/:id', requireAuth, requirePermission('org', 'delete'), (req, res) => {
    repo.deleteOrg(req.params.id);
    res.json({ success: true });
  });

  // === User Routes ===
  router.get('/orgs/:orgId/users', requireAuth, requirePermission('user', 'read'), (req, res) => {
    if (req.user.role === 'team_admin' && req.user.orgId !== req.params.orgId) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    res.json(repo.listUsers(req.params.orgId));
  });

  router.post('/orgs/:orgId/users', requireAuth, requirePermission('user', 'create'), (req, res) => {
    const { email, password, displayName, role } = req.body;
    const org = repo.getOrg(req.params.orgId);
    if (!org) return res.status(404).json({ error: 'Org not found' });
    const users = repo.listUsers(req.params.orgId);
    if (users.length >= org.maxMembers) {
      return res.status(400).json({ error: 'Member limit reached' });
    }
    const user = repo.createUser({
      orgId: req.params.orgId, email,
      passwordHash: hashPassword(password),
      role: role || 'member',
      displayName: displayName || email.split('@')[0],
    });
    // Ensure user workspace directories exist
    fileManager.ensureUserDirs(req.params.orgId, user.id);
    res.json(user);
  });

  router.delete('/users/:id', requireAuth, requirePermission('user', 'delete'), (req, res) => {
    repo.deleteUser(req.params.id);
    res.json({ success: true });
  });

  // === Instance Routes ===
  router.get('/orgs/:orgId/instance', requireAuth, (req, res) => {
    if (req.user.role === 'member' && req.user.orgId !== req.params.orgId) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    const inst = repo.getInstanceByOrg(req.params.orgId);
    if (!inst) return res.status(404).json({ error: 'No instance' });
    res.json(inst);
  });

  router.post('/orgs/:orgId/instance/pause', requireAuth, requirePermission('instance', 'update'), async (req, res) => {
    const inst = repo.getInstanceByOrg(req.params.orgId);
    if (!inst) return res.status(404).json({ error: 'No instance' });
    if (scheduler) await scheduler.onTaskDone(req.params.orgId);
    else {
      repo.updateInstance(inst.id, { status: 'paused' });
    }
    res.json({ status: 'paused' });
  });

  router.post('/orgs/:orgId/instance/resume', requireAuth, requirePermission('instance', 'update'), async (req, res) => {
    const inst = repo.getInstanceByOrg(req.params.orgId);
    if (!inst) return res.status(404).json({ error: 'No instance' });
    if (scheduler) await scheduler.onNewMessage(req.params.orgId);
    else {
      repo.updateInstance(inst.id, { status: 'running', lastActiveAt: new Date().toISOString() });
    }
    res.json({ status: 'running' });
  });

  router.post('/orgs/:orgId/instance/resources', requireAuth, requirePermission('instance', 'update'), async (req, res) => {
    const { cpuLimit, memoryLimit } = req.body;
    const inst = repo.getInstanceByOrg(req.params.orgId);
    if (!inst) return res.status(404).json({ error: 'No instance' });
    repo.updateInstance(inst.id, { cpuLimit, memoryLimit });
    // Also update the running container if it exists
    if (inst.containerId) {
      try {
        const { DockerManager } = await import('../docker/manager.js');
        await DockerManager.getInstance().updateResources(inst.containerId, cpuLimit, memoryLimit);
      } catch (err) {
        logger.warn({ err }, 'Failed to update container resources');
      }
    }
    res.json({ cpuLimit, memoryLimit });
  });

  // === BYOK Routes ===
  router.put('/orgs/:orgId/byok', requireAuth, requirePermission('settings', 'update'), (req, res) => {
    const { apiKey, model } = req.body;
    if (!apiKey) return res.status(400).json({ error: 'apiKey required' });
    const inst = repo.getInstanceByOrg(req.params.orgId);
    if (!inst) return res.status(404).json({ error: 'No instance found' });
    const encrypted = encrypt(apiKey, config.authSecret);
    repo.updateInstance(inst.id, { apiKeyEncrypted: encrypted, model: model || inst.model });
    logger.info({ orgId: req.params.orgId, model: model || inst.model }, 'BYOK API Key saved');
    res.json({ success: true });
  });

  router.get('/orgs/:orgId/byok', requireAuth, (req, res) => {
    const inst = repo.getInstanceByOrg(req.params.orgId);
    if (!inst) return res.status(404).json({ error: 'No instance found' });
    res.json({ configured: !!inst.apiKeyEncrypted, model: inst.model });
  });

  router.post('/orgs/:orgId/byok/verify', requireAuth, requirePermission('settings', 'update'), async (req, res) => {
    const inst = repo.getInstanceByOrg(req.params.orgId);
    if (!inst) return res.status(404).json({ error: 'No instance found' });
    if (!inst.apiKeyEncrypted) return res.status(400).json({ error: 'No API Key configured' });

    let apiKey: string;
    try {
      apiKey = decrypt(inst.apiKeyEncrypted, config.authSecret);
    } catch {
      return res.status(500).json({ error: 'Failed to decrypt API Key', valid: false });
    }

    // Verify by calling the Anthropic API
    try {
      const response = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model: inst.model || 'claude-sonnet-4-20250514',
          max_tokens: 1,
          messages: [{ role: 'user', content: 'ping' }],
        }),
      });
      const valid = response.ok;
      logger.info({ orgId: req.params.orgId, valid, status: response.status }, 'BYOK verification result');
      res.json({ valid, status: response.status });
    } catch (err: any) {
      logger.warn({ orgId: req.params.orgId, err }, 'BYOK verification network error');
      res.json({ valid: false, error: err.message });
    }
  });

  // === Skills / Webhook Routes ===
  router.post('/task/done', requireAuth, async (req, res) => {
    const orgId = req.body.orgId || req.user.orgId;
    if (scheduler) await scheduler.onTaskDone(orgId);
    res.json({ success: true });
  });

  router.post('/task/message', requireAuth, async (req, res) => {
    const orgId = req.body.orgId || req.user.orgId;
    if (scheduler) await scheduler.onNewMessage(orgId);
    res.json({ success: true });
  });

  // === Session Routes ===
  router.get('/sessions', requireAuth, (req, res) => {
    res.json(repo.listSessions(req.user.id));
  });

  router.post('/sessions', requireAuth, (req, res) => {
    const { title } = req.body;
    res.json(repo.createSession({ orgId: req.user.orgId, userId: req.user.id, title }));
  });

  router.get('/sessions/:id/messages', requireAuth, (req, res) => {
    const session = repo.getSession(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });
    if (session.userId !== req.user.id && req.user.role === 'member') {
      return res.status(403).json({ error: 'Forbidden' });
    }
    res.json(repo.getSessionMessages(req.params.id));
  });

  // SSE endpoint for polling new messages in a session
  router.get('/sessions/:id/stream', requireAuth, (req, res) => {
    const session = repo.getSession(req.params.id);
    if (!session) return res.status(404).json({ error: 'Session not found' });
    if (session.userId !== req.user.id && req.user.role === 'member') {
      return res.status(403).json({ error: 'Forbidden' });
    }

    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    });

    let lastCount = session.messageCount;
    const interval = setInterval(() => {
      const msgs = repo.getSessionMessages(req.params.id);
      if (msgs.length > lastCount) {
        const newMsgs = msgs.slice(lastCount);
        lastCount = msgs.length;
        res.write(`data: ${JSON.stringify({ newMessages: newMsgs })}\n\n`);
      }
    }, 2000);

    req.on('close', () => {
      clearInterval(interval);
    });
  });

  // === Queue / Message Routes ===
  router.post('/orgs/:orgId/messages', requireAuth, (req, res) => {
    const { sessionId, message } = req.body;
    if (!message) return res.status(400).json({ error: 'message required' });

    let sid = sessionId;
    if (!sid) {
      const session = repo.createSession({ orgId: req.params.orgId, userId: req.user.id });
      sid = session.id;
    }

    // Create user message record
    repo.createMessage({ sessionId: sid, role: 'user', content: message });

    // Enqueue for processing
    const item = repo.enqueueMessage({ orgId: req.params.orgId, userId: req.user.id, sessionId: sid, message });
    res.json({ sessionId: sid, queueItem: item });
  });

  router.get('/orgs/:orgId/queue', requireAuth, (req, res) => {
    res.json(repo.getQueueStatus(req.params.orgId));
  });

  // Callback: update queue item with response from OpenClaw
  router.put('/queue/:id/response', requireAuth, async (req, res) => {
    const { response, sessionId } = req.body;
    if (!response) return res.status(400).json({ error: 'response required' });

    // Find the queue item directly from DB
    const db = (await import('../db/connection.js')).getDb();
    const { queueItems: qi } = await import('../db/schema/index.js');
    const { eq } = await import('drizzle-orm');
    const item = db.select().from(qi).where(eq(qi.id, req.params.id)).get() as any;
    if (!item) return res.status(404).json({ error: 'Queue item not found' });

    // Store assistant response as message
    repo.createMessage({ sessionId: sessionId || item.sessionId, role: 'assistant', content: response });
    repo.updateQueueItem(req.params.id, { status: 'done', completedAt: new Date().toISOString() });

    // If scheduler is available, signal task done
    if (scheduler) {
      scheduler.onTaskDone(item.orgId).catch(() => {});
    }

    res.json({ success: true });
  });

  // === File Routes ===
  router.get('/orgs/:orgId/files', requireAuth, async (req, res) => {
    const dirPath = (req.query.path as string) || '/';
    const showAll = req.query.all === 'true' && req.user.role !== 'member';

    if (showAll) {
      // Super admin / team admin can see all user dirs
      const sharedFiles: any[] = await fileManager.listDir(req.params.orgId, '', '/shared').catch(() => [] as any[]);
      const userDirs = await fileManager.listAllOrgDirs(req.params.orgId);
      res.json({ shared: sharedFiles, users: userDirs });
    } else {
      const files = await fileManager.listDir(req.params.orgId, req.user.id, dirPath);
      // Also include shared directory
      const sharedFiles = dirPath === '/'
        ? await fileManager.listDir(req.params.orgId, '', '/shared')
        : [];
      res.json({ files, shared: sharedFiles });
    }
  });

  router.get('/orgs/:orgId/files/read', requireAuth, async (req, res) => {
    const filePath = req.query.path as string;
    if (!filePath) return res.status(400).json({ error: 'path required' });
    try {
      const content = await fileManager.readFile(req.params.orgId, req.user.id, filePath);
      const mime = filePath.startsWith('/shared')
        ? 'application/octet-stream'
        : await fileManager.listDir(req.params.orgId, req.user.id, '/')
          .then(() => 'application/octet-stream');
      res.set('Content-Type', mime);
      res.send(content);
    } catch (err: any) {
      res.status(404).json({ error: 'File not found' });
    }
  });

  router.post('/orgs/:orgId/files/upload', requireAuth, async (req, res) => {
    const { path: filePath, content, isShared } = req.body;
    if (!filePath || content === undefined) return res.status(400).json({ error: 'path and content required' });
    if (isShared && req.user.role === 'member') {
      return res.status(403).json({ error: 'Members cannot write to shared' });
    }
    if (isShared) {
      await fileManager.writeSharedFile(req.params.orgId, filePath, Buffer.from(content, 'base64'));
    } else {
      await fileManager.writeFile(req.params.orgId, req.user.id, filePath, Buffer.from(content, 'base64'));
    }
    res.json({ success: true });
  });

  router.delete('/orgs/:orgId/files', requireAuth, requirePermission('file', 'delete'), async (req, res) => {
    const filePath = req.query.path as string;
    if (!filePath) return res.status(400).json({ error: 'path required' });
    if (filePath.startsWith('/shared') && (req.user.role === 'member')) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    if (filePath.startsWith('/shared')) {
      await fileManager.deleteSharedFile(req.params.orgId, filePath);
    } else {
      await fileManager.deleteFile(req.params.orgId, req.user.id, filePath);
    }
    res.json({ success: true });
  });

  // === System Metrics ===
  router.get('/system/metrics', requireAuth, requirePermission('settings', 'read'), async (req, res) => {
    const instances = repo.listInstances();
    const running = instances.filter(i => i.status === 'running').length;
    const paused = instances.filter(i => i.status === 'paused').length;
    const tombstone = instances.filter(i => i.status === 'tombstone').length;

    // Get real disk usage from workspace directories
    let diskTotalGB = 100, diskUsedGB = 0;
    try {
      const orgs = repo.listOrgs();
      for (const org of orgs) {
        const usage = await fileManager.getDiskUsage(org.id);
        diskUsedGB += usage.totalBytes / (1024 * 1024 * 1024);
      }
    } catch { /* ignore */ }

    // Try Docker for real container-level metrics
    let memoryTotalMB = 8192;
    let memoryUsedMB = 2048;
    let cpuPercent = 30;

    try {
      const { DockerManager } = await import('../docker/manager.js');
      const dockerManager = DockerManager.getInstance();
      const dockerOk = await dockerManager.isRunning();

      if (dockerOk) {
        const containers = await dockerManager.listManagedContainers();
        let totalMem = 0;
        let usedMem = 0;
        let cpuSum = 0;
        let countWithStats = 0;

        for (const c of containers) {
          const stats = await dockerManager.getStats(c.id);
          if (stats) {
            usedMem += stats.memoryMb;
            cpuSum += stats.cpuPercent;
            countWithStats++;
          }
          // Use the container's memory limit from the instance registry
          const inst = repo.listInstances().find(i => i.containerId === c.id);
          if (inst) {
            totalMem += inst.memoryLimit || 512;
          }
        }

        if (totalMem > 0) {
          memoryTotalMB = totalMem;
          memoryUsedMB = usedMem;
        }
        if (countWithStats > 0) {
          cpuPercent = Math.round((cpuSum / countWithStats) * 10) / 10;
        }
      } else {
        // Fallback to OS-level info
        const totalMemMB = os.totalmem() / (1024 * 1024);
        const freeMemMB = os.freemem() / (1024 * 1024);
        memoryTotalMB = Math.round(totalMemMB);
        memoryUsedMB = Math.round(totalMemMB - freeMemMB);
        const cpuCount = os.cpus().length;
        const loadAvg = os.loadavg()[0];
        cpuPercent = Math.min(100, Math.round(((loadAvg / cpuCount) * 100) * 10) / 10);
      }
    } catch {
      // Fallback to OS-level info
      const totalMemMB = os.totalmem() / (1024 * 1024);
      const freeMemMB = os.freemem() / (1024 * 1024);
      memoryTotalMB = Math.round(totalMemMB);
      memoryUsedMB = Math.round(totalMemMB - freeMemMB);
      const cpuCount = os.cpus().length;
      const loadAvg = os.loadavg()[0];
      cpuPercent = Math.min(100, Math.round(((loadAvg / cpuCount) * 100) * 10) / 10);
    }

    const memoryPercent = memoryTotalMB > 0 ? Math.round((memoryUsedMB / memoryTotalMB) * 100) : 0;

    res.json({
      instances: { running, paused, tombstone, archived: 0, total: instances.length },
      memory: { totalMB: memoryTotalMB, usedMB: memoryUsedMB, percent: memoryPercent },
      cpu: { totalPercent: cpuPercent },
      disk: { totalGB: diskTotalGB, usedGB: Math.round(diskUsedGB * 100) / 100, percent: Math.round((diskUsedGB / diskTotalGB) * 100) },
    });
  });

  // === Metrics History ===
  router.get('/system/metrics/history', requireAuth, requirePermission('settings', 'read'), (req, res) => {
    res.json(metricsHistory);
  });

  // === Org-level Instance Metrics ===
  router.get('/orgs/:orgId/metrics', requireAuth, async (req, res) => {
    const inst = repo.getInstanceByOrg(req.params.orgId);
    if (!inst) return res.status(404).json({ error: 'No instance' });

    let cpuPercent = 0;
    let memoryUsedMB = 0;
    let status = inst.status;

    if (inst.containerId) {
      try {
        const { DockerManager } = await import('../docker/manager.js');
        const dockerManager = DockerManager.getInstance();
        const dockerOk = await dockerManager.isRunning();
        if (dockerOk) {
          const stats = await dockerManager.getStats(inst.containerId);
          if (stats) {
            cpuPercent = Math.round(stats.cpuPercent * 10) / 10;
            memoryUsedMB = Math.round(stats.memoryMb * 10) / 10;

            // Update running status based on Docker state as well
            const dockerStatus = await dockerManager.getStatus(inst.containerId);
            if (dockerStatus) {
              status = dockerStatus.status === 'running' ? 'running'
                : dockerStatus.status === 'paused' ? 'paused'
                : inst.status;
            }
          }
        }
      } catch { /* ignore - return what we have */ }
    }

    res.json({
      orgId: req.params.orgId,
      instanceId: inst.id,
      status,
      containerId: inst.containerId,
      cpuLimit: inst.cpuLimit,
      memoryLimit: inst.memoryLimit,
      cpuPercent,
      memoryUsedMB,
    });
  });

  return router;
}

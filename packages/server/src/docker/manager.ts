import Docker from 'dockerode';
import { config } from '../config.js';
import pino from 'pino';

const logger = pino({ level: config.logLevel });

export interface ContainerCreateOptions {
  orgId: string;
  workspace: string;
  port: number;
  cpuLimit: number;
  memoryLimitMb: number;
  apiKey?: string;
  model?: string;
  image?: string;
}

export interface ContainerStats {
  cpuPercent: number;
  memoryMb: number;
  memoryPercent: number;
  networkRx: number;
  networkTx: number;
}

export class DockerManager {
  private docker: Docker;
  private static instance: DockerManager;

  constructor() {
    this.docker = new Docker({
      socketPath: process.platform === 'win32' ? '//./pipe/docker_engine' : config.dockerSocket,
    });
  }

  static getInstance(): DockerManager {
    if (!DockerManager.instance) {
      DockerManager.instance = new DockerManager();
    }
    return DockerManager.instance;
  }

  async createContainer(opts: ContainerCreateOptions): Promise<{ id: string; port: number }> {
    const containerName = `openclaw-${opts.orgId}`;
    const image = opts.image || 'openclaw/openclaw:latest';
    const envVars = [
      `PORT=18789`,
      `WORKSPACE=/workspace`,
    ];
    if (opts.apiKey) envVars.push(`ANTHROPIC_API_KEY=${opts.apiKey}`);
    if (opts.model) envVars.push(`MODEL=${opts.model}`);

    logger.info({ orgId: opts.orgId, port: opts.port }, 'Creating container');

    try {
      const container = await this.docker.createContainer({
        name: containerName,
        Image: image,
        Env: envVars,
        HostConfig: {
          PortBindings: { '18789/tcp': [{ HostPort: String(opts.port) }] },
          Binds: [`${opts.workspace}:/workspace`],
          NanoCpus: Math.round(opts.cpuLimit * 1e9),
          Memory: opts.memoryLimitMb * 1024 * 1024,
          MemorySwap: opts.memoryLimitMb * 1024 * 1024, // no swap
          RestartPolicy: { Name: 'unless-stopped' },
        },
        Labels: {
          'openclaw.managed': 'true',
          'openclaw.org': opts.orgId,
        },
      });
      logger.info({ containerId: container.id }, 'Container created');
      return { id: container.id, port: opts.port };
    } catch (err: any) {
      if (err.statusCode === 409) {
        // Container name already exists, find it
        const list = await this.docker.listContainers({ all: true, filters: { name: [containerName] } });
        if (list.length > 0) {
          logger.info({ containerId: list[0].Id }, 'Reusing existing container');
          return { id: list[0].Id, port: opts.port };
        }
      }
      throw err;
    }
  }

  async start(id: string): Promise<void> {
    logger.info({ containerId: id }, 'Starting container');
    const container = this.docker.getContainer(id);
    await container.start();
  }

  async stop(id: string): Promise<void> {
    logger.info({ containerId: id }, 'Stopping container');
    const container = this.docker.getContainer(id);
    try { await container.stop({ t: 10 }); } catch (e: any) {
      if (e.statusCode !== 304 && e.statusCode !== 404) throw e;
    }
  }

  async pause(id: string): Promise<void> {
    logger.info({ containerId: id }, 'Pausing container');
    const container = this.docker.getContainer(id);
    try { await container.pause(); } catch (e: any) {
      if (e.statusCode !== 304 && e.statusCode !== 409) throw e;
    }
  }

  async unpause(id: string): Promise<void> {
    logger.info({ containerId: id }, 'Unpausing container');
    const container = this.docker.getContainer(id);
    try { await container.unpause(); } catch (e: any) {
      if (e.statusCode !== 304 && e.statusCode !== 409) throw e;
    }
  }

  async remove(id: string): Promise<void> {
    logger.info({ containerId: id }, 'Removing container');
    const container = this.docker.getContainer(id);
    try { await container.remove({ force: true }); } catch (e: any) {
      if (e.statusCode !== 404) throw e;
    }
  }

  async getStatus(id: string): Promise<{ status: string; state: string } | null> {
    try {
      const container = this.docker.getContainer(id);
      const info = await container.inspect();
      return { status: info.State.Status, state: info.State.Status };
    } catch (e: any) {
      if (e.statusCode === 404) return null;
      throw e;
    }
  }

  async getStats(id: string): Promise<ContainerStats | null> {
    try {
      const container = this.docker.getContainer(id);
      const stats = await container.stats({ stream: false });
      const cpuDelta = stats.cpu_stats.cpu_usage.total_usage - stats.precpu_stats.cpu_usage.total_usage;
      const systemDelta = stats.cpu_stats.system_cpu_usage - stats.precpu_stats.system_cpu_usage;
      const cpuPercent = systemDelta > 0 ? (cpuDelta / systemDelta) * (stats.cpu_stats.online_cpus || 1) * 100 : 0;
      const memoryMb = (stats.memory_stats.usage || 0) / (1024 * 1024);
      const memoryLimitMb = (stats.memory_stats.limit || 1) / (1024 * 1024);
      const memoryPercent = memoryLimitMb > 0 ? (memoryMb / memoryLimitMb) * 100 : 0;

      let networkRx = 0, networkTx = 0;
      if (stats.networks) {
        for (const iface of Object.values(stats.networks) as any[]) {
          networkRx += iface.rx_bytes || 0;
          networkTx += iface.tx_bytes || 0;
        }
      }

      return { cpuPercent, memoryMb, memoryPercent, networkRx, networkTx };
    } catch (e: any) {
      if (e.statusCode === 404) return null;
      throw e;
    }
  }

  async updateResources(id: string, cpuLimit: number, memoryLimitMb: number): Promise<void> {
    logger.info({ containerId: id, cpuLimit, memoryLimitMb }, 'Updating container resources');
    const container = this.docker.getContainer(id);
    await container.update({
      NanoCpus: Math.round(cpuLimit * 1e9),
      Memory: memoryLimitMb * 1024 * 1024,
      MemorySwap: memoryLimitMb * 1024 * 1024,
    });
  }

  async listManagedContainers(): Promise<{ id: string; orgId: string; status: string }[]> {
    const containers = await this.docker.listContainers({
      all: true,
      filters: { label: ['openclaw.managed=true'] },
    });
    return containers.map(c => ({
      id: c.Id,
      orgId: (c.Labels?.['openclaw.org'] || 'unknown'),
      status: c.State,
    }));
  }

  async isRunning(): Promise<boolean> {
    try {
      await this.docker.ping();
      return true;
    } catch {
      return false;
    }
  }
}

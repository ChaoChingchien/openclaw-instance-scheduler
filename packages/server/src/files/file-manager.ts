import fs from 'fs/promises';
import path from 'path';
import { config } from '../config.js';
import pino from 'pino';

const logger = pino({ level: config.logLevel });

export interface FileInfo {
  name: string;
  path: string;
  size: number;
  mimeType: string;
  isDirectory: boolean;
  modifiedAt: string;
}

export class FileManager {
  private workspaceBase: string;

  constructor() {
    this.workspaceBase = config.workspaceBase;
  }

  private getOrgDir(orgId: string): string {
    return path.join(this.workspaceBase, orgId);
  }

  private getUserDir(orgId: string, userId: string): string {
    return path.join(this.getOrgDir(orgId), 'users', userId);
  }

  private getSharedDir(orgId: string): string {
    return path.join(this.getOrgDir(orgId), 'shared');
  }

  private resolvePath(orgId: string, userId: string, filePath: string): string {
    // Sanitize: prevent path traversal
    const normalized = path.normalize(filePath).replace(/^(\.\.(\/|\\))+/g, '');
    return path.join(this.getUserDir(orgId, userId), normalized);
  }

  private resolveSharedPath(orgId: string, filePath: string): string {
    const normalized = path.normalize(filePath).replace(/^(\.\.(\/|\\))+/g, '');
    return path.join(this.getSharedDir(orgId), normalized);
  }

  async ensureUserDirs(orgId: string, userId: string): Promise<void> {
    const userDir = this.getUserDir(orgId, userId);
    const sharedDir = this.getSharedDir(orgId);
    await fs.mkdir(userDir, { recursive: true });
    await fs.mkdir(sharedDir, { recursive: true });
  }

  async listDir(orgId: string, userId: string, dirPath: string = '/'): Promise<FileInfo[]> {
    const results: FileInfo[] = [];
    const userDir = this.getUserDir(orgId, userId);
    const sharedDir = this.getSharedDir(orgId);
    const targetPath = dirPath.startsWith('/shared')
      ? path.join(sharedDir, dirPath.replace('/shared', ''))
      : path.join(userDir, dirPath);

    try {
      const entries = await fs.readdir(targetPath, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = path.join(targetPath, entry.name);
        const stat = await fs.stat(fullPath);
        const relativePath = dirPath === '/' ? `/${entry.name}` : `${dirPath}/${entry.name}`;
        results.push({
          name: entry.name,
          path: relativePath,
          size: entry.isFile() ? stat.size : 0,
          mimeType: entry.isFile() ? this.getMimeType(entry.name) : 'directory',
          isDirectory: entry.isDirectory(),
          modifiedAt: stat.mtime.toISOString(),
        });
      }
    } catch (err: any) {
      if (err.code !== 'ENOENT') throw err;
    }
    return results.sort((a, b) => {
      if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  }

  async listAllOrgDirs(orgId: string): Promise<{ userId: string; files: FileInfo[] }[]> {
    const orgDir = this.getOrgDir(orgId);
    const results: { userId: string; files: FileInfo[] }[] = [];
    try {
      const usersDir = path.join(orgDir, 'users');
      const userEntries = await fs.readdir(usersDir, { withFileTypes: true });
      for (const entry of userEntries) {
        if (entry.isDirectory()) {
          const files = await this.listDir(orgId, entry.name, '/');
          results.push({ userId: entry.name, files });
        }
      }
    } catch { /* no users dir yet */ }
    return results;
  }

  async readFile(orgId: string, userId: string, filePath: string): Promise<Buffer> {
    const fullPath = filePath.startsWith('/shared')
      ? this.resolveSharedPath(orgId, filePath)
      : this.resolvePath(orgId, userId, filePath);
    return fs.readFile(fullPath);
  }

  async writeFile(orgId: string, userId: string, filePath: string, content: Buffer | string): Promise<void> {
    const fullPath = this.resolvePath(orgId, userId, filePath);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, content);
  }

  async writeSharedFile(orgId: string, filePath: string, content: Buffer | string): Promise<void> {
    const fullPath = this.resolveSharedPath(orgId, filePath);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, content);
  }

  async deleteFile(orgId: string, userId: string, filePath: string): Promise<void> {
    const fullPath = this.resolvePath(orgId, userId, filePath);
    await fs.rm(fullPath, { recursive: true, force: true });
  }

  async deleteSharedFile(orgId: string, filePath: string): Promise<void> {
    const fullPath = this.resolveSharedPath(orgId, filePath);
    await fs.rm(fullPath, { recursive: true, force: true });
  }

  async copyToUserDir(orgId: string, fromUserId: string, toUserId: string, filePath: string): Promise<void> {
    const fromPath = this.resolvePath(orgId, fromUserId, filePath);
    const toPath = this.resolvePath(orgId, toUserId, filePath);
    await fs.mkdir(path.dirname(toPath), { recursive: true });
    await fs.cp(fromPath, toPath, { recursive: true });
  }

  async getDiskUsage(orgId: string): Promise<{ totalBytes: number; fileCount: number }> {
    const orgDir = this.getOrgDir(orgId);
    let totalBytes = 0;
    let fileCount = 0;

    try {
      const walk = async (dir: string) => {
        const entries = await fs.readdir(dir, { withFileTypes: true });
        for (const entry of entries) {
          const fullPath = path.join(dir, entry.name);
          if (entry.isDirectory()) {
            await walk(fullPath);
          } else {
            const stat = await fs.stat(fullPath);
            totalBytes += stat.size;
            fileCount++;
          }
        }
      };
      await walk(orgDir);
    } catch { /* dir might not exist */ }
    return { totalBytes, fileCount };
  }

  private getMimeType(filename: string): string {
    const ext = path.extname(filename).toLowerCase();
    const mime: Record<string, string> = {
      '.md': 'text/markdown',
      '.txt': 'text/plain',
      '.json': 'application/json',
      '.js': 'application/javascript',
      '.ts': 'application/typescript',
      '.py': 'text/x-python',
      '.html': 'text/html',
      '.css': 'text/css',
      '.png': 'image/png',
      '.jpg': 'image/jpeg',
      '.jpeg': 'image/jpeg',
      '.gif': 'image/gif',
      '.svg': 'image/svg+xml',
      '.pdf': 'application/pdf',
      '.csv': 'text/csv',
      '.yaml': 'text/yaml',
      '.yml': 'text/yaml',
      '.toml': 'text/toml',
    };
    return mime[ext] || 'application/octet-stream';
  }
}

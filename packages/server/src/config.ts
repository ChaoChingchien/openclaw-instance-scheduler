import 'dotenv/config';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '../../..');

export const config = {
  port: parseInt(process.env.SERVER_PORT || '3001', 10),
  wsPort: parseInt(process.env.WS_PORT || '3002', 10),
  databasePath: process.env.DATABASE_PATH || path.join(rootDir, 'data', 'scheduler.db'),
  workspaceBase: process.env.WORKSPACE_BASE || path.join(rootDir, 'data', 'workspaces'),
  dockerSocket: process.env.DOCKER_SOCKET || '/var/run/docker.sock',
  logLevel: process.env.LOG_LEVEL || 'info',
  authSecret: process.env.AUTH_SECRET || 'dev-secret-change-in-production',
};

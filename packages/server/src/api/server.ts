import express from 'express';
import cors from 'cors';
import http from 'http';
import { config } from '../config.js';
import { createRouter } from '../routes/index.js';
import { setupWebSocket } from '../ws/server.js';
import pino from 'pino';
import type { SchedulerController } from '../controller/scheduler.js';

const logger = pino({ level: config.logLevel });

export function createApp(scheduler?: SchedulerController) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '10mb' }));

  const router = createRouter(logger, scheduler);
  app.use('/api', router);

  const server = http.createServer(app);
  const wss = setupWebSocket(server, logger);

  return { app, server, wss, logger };
}

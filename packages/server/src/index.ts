import 'dotenv/config';
import { config } from './config.js';
import { createApp } from './api/server.js';
import { SchedulerController } from './controller/scheduler.js';
import { QueueManager } from './controller/queue-manager.js';
import pino from 'pino';
import { getDb } from './db/connection.js';

const logger = pino({ level: config.logLevel });

// Ensure DB exists first
getDb();

// Initialize scheduler
const scheduler = new SchedulerController(logger);

// Initialize app with scheduler wired in
const { app, server, wss } = createApp(scheduler);

// Wire up WebSocket broadcast
scheduler.setBroadcast((event, payload) => {
  wss.broadcast(event, payload, payload.orgId);
});

// Initialize queue consumer
const queueManager = new QueueManager(logger, scheduler);

// Start all services
scheduler.start();
queueManager.start();

server.listen(config.port, () => {
  logger.info(`Server listening on port ${config.port}`);
  logger.info(`WebSocket at ws://localhost:${config.port}/ws`);
});

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

function gracefulShutdown() {
  logger.info('Shutting down...');
  scheduler.stop();
  queueManager.stop();
  server.close(() => process.exit(0));
}

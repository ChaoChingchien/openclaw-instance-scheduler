export const TIME = {
  PAUSE_TIMEOUT_MS: 10 * 60 * 1000,       // 10min → TOMBSTONE
  TOMBSTONE_ARCHIVE_DAYS: 7,              // 7天 → ARCHIVED
  SCHEDULER_TICK_MS: 30 * 1000,           // 30s 扫描间隔
  QUEUE_POLL_MS: 1000,                    // 队列轮询间隔
  WARM_PAUSED_MS: 5,                      // PAUSED 唤醒 ~5ms
  COLD_TOMBSTONE_MS: 5000,               // TOMBSTONE 唤醒 ~5s
} as const;

export const MEMORY_THRESHOLDS = {
  WATERMARK_LOW: 0.6,    // < 60% → 全部 PAUSED
  WATERMARK_MID: 0.8,    // 60-80% → 分策略
  WATERMARK_HIGH: 0.85,  // > 85% → 全部 TOMBSTONE
} as const;

export const DEFAULT_RESOURCES = {
  CPU: 1,
  MEMORY_MB: 512,
} as const;

import { Queue, Worker, Job } from 'bullmq';
import { createRedisConnection, pingRedis } from '../config/redis';
import { env } from '../config/env';

export const QUEUE_NAMES = {
  WEBHOOK_PROCESSING: 'webhook-processing',
  PAYMENT_NOTIFICATIONS: 'payment-notifications',
  REFUND_PROCESSING: 'refund-processing',
  SUBSCRIPTION_TASKS: 'subscription-tasks',
} as const;

export type QueueName = (typeof QUEUE_NAMES)[keyof typeof QUEUE_NAMES];

export type JobHandler<T = any> = (data: T, jobId?: string) => Promise<void>;

const queues = new Map<QueueName, Queue>();
const workers = new Map<QueueName, Worker>();
const handlers = new Map<QueueName, JobHandler>();
let useBullMQ = false;
const processedInMemoryJobs = new Set<string>();

export async function initializeQueues(
  registeredHandlers: Record<QueueName, JobHandler>
): Promise<{ mode: 'bullmq' | 'in-memory' }> {
  Object.entries(registeredHandlers).forEach(([name, handler]) => {
    handlers.set(name as QueueName, handler);
  });

  if (env.USE_IN_MEMORY_QUEUE || env.NODE_ENV === 'test') {
    useBullMQ = false;
    return { mode: 'in-memory' };
  }

  const redisUp = await pingRedis();
  if (!redisUp) {
    console.warn(
      '[QueueManager] Redis not reachable at startup; using safe in-memory async queue fallback.'
    );
    useBullMQ = false;
    return { mode: 'in-memory' };
  }

  useBullMQ = true;

  for (const queueName of Object.values(QUEUE_NAMES)) {
    const connection = createRedisConnection();
    const queue = new Queue(queueName, {
      connection,
      defaultJobOptions: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 1000,
        },
        removeOnComplete: 200,
        removeOnFail: 200,
      },
    });
    queues.set(queueName, queue);

    const workerConnection = createRedisConnection();
    const worker = new Worker(
      queueName,
      async (job: Job) => {
        const handler = handlers.get(queueName);
        if (handler) {
          await handler(job.data, job.id);
        }
      },
      { connection: workerConnection, concurrency: 5 }
    );

    worker.on('failed', (job, err) => {
      console.error(`[Worker:${queueName}] Job ${job?.id} failed:`, err.message);
    });

    workers.set(queueName, worker);
  }

  return { mode: 'bullmq' };
}

export async function enqueueJob<T>(
  queueName: QueueName,
  jobName: string,
  data: T,
  options?: { jobId?: string }
): Promise<{ enqueued: boolean; mode: 'bullmq' | 'in-memory'; jobId: string }> {
  const jobId = options?.jobId ?? `${jobName}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  if (useBullMQ) {
    const queue = queues.get(queueName);
    if (queue) {
      await queue.add(jobName, data, { jobId });
      return { enqueued: true, mode: 'bullmq', jobId };
    }
  }

  // Safe in-memory fallback with deduplication by jobId
  if (options?.jobId && processedInMemoryJobs.has(`${queueName}:${options.jobId}`)) {
    return { enqueued: false, mode: 'in-memory', jobId };
  }
  if (options?.jobId) {
    processedInMemoryJobs.add(`${queueName}:${options.jobId}`);
  }

  const handler = handlers.get(queueName);
  if (handler) {
    // Run asynchronously off the request thread; in tests we can also call handlers directly if needed
    setImmediate(() => {
      handler(data, jobId).catch((err) => {
        if (env.NODE_ENV !== 'test') {
          console.error(`[InMemoryWorker:${queueName}] Job ${jobId} error:`, err);
        }
      });
    });
  }

  return { enqueued: true, mode: 'in-memory', jobId };
}

export async function getQueueHealth() {
  if (!useBullMQ) {
    return {
      mode: 'in-memory' as const,
      queues: Object.values(QUEUE_NAMES).map((name) => ({ name, status: 'in-memory' })),
    };
  }

  const stats = await Promise.all(
    Array.from(queues.entries()).map(async ([name, q]) => {
      const counts = await q.getJobCounts('waiting', 'active', 'completed', 'failed');
      return { name, status: 'connected', counts };
    })
  );

  return { mode: 'bullmq' as const, queues: stats };
}

export async function closeQueues(): Promise<void> {
  await Promise.all(Array.from(workers.values()).map((w) => w.close()));
  await Promise.all(Array.from(queues.values()).map((q) => q.close()));
  workers.clear();
  queues.clear();
  useBullMQ = false;
}

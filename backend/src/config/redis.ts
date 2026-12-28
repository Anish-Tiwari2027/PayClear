import Redis from 'ioredis';
import { env } from './env';

let sharedClient: Redis | null = null;
let redisConnected = false;

export function getRedisOptions() {
  if (env.REDIS_URL) {
    return {
      url: env.REDIS_URL,
    };
  }
  return {
    host: env.REDIS_HOST,
    port: env.REDIS_PORT,
    password: env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: null as null,
    enableReadyCheck: false,
    lazyConnect: true,
  };
}

export function createRedisConnection(): Redis {
  const opts = getRedisOptions();
  const client =
    'url' in opts && opts.url
      ? new Redis(opts.url, {
          maxRetriesPerRequest: null,
          enableReadyCheck: false,
          lazyConnect: true,
          retryStrategy: (times) => Math.min(times * 500, 5000),
        })
      : new Redis({
          host: env.REDIS_HOST,
          port: env.REDIS_PORT,
          password: env.REDIS_PASSWORD || undefined,
          maxRetriesPerRequest: null,
          enableReadyCheck: false,
          lazyConnect: true,
          retryStrategy: (times) => Math.min(times * 500, 5000),
        });

  client.on('ready', () => {
    redisConnected = true;
  });

  client.on('error', () => {
    redisConnected = false;
  });

  client.on('close', () => {
    redisConnected = false;
  });

  return client;
}

export function getRedisClient(): Redis | null {
  if (env.USE_IN_MEMORY_QUEUE || env.NODE_ENV === 'test') {
    return null;
  }
  if (!sharedClient) {
    sharedClient = createRedisConnection();
  }
  return sharedClient;
}

export async function pingRedis(): Promise<boolean> {
  if (env.USE_IN_MEMORY_QUEUE || env.NODE_ENV === 'test') {
    return false;
  }
  try {
    const client = getRedisClient();
    if (!client) return false;
    if (client.status === 'wait') {
      await client.connect();
    }
    const res = await Promise.race([
      client.ping(),
      new Promise<string>((_, reject) =>
        setTimeout(() => reject(new Error('Redis ping timeout')), 1500)
      ),
    ]);
    redisConnected = res === 'PONG';
    return redisConnected;
  } catch {
    redisConnected = false;
    return false;
  }
}

export function isRedisConnected(): boolean {
  return redisConnected;
}

export async function closeRedis(): Promise<void> {
  if (sharedClient) {
    try {
      await sharedClient.quit();
    } catch {
      sharedClient.disconnect();
    }
    sharedClient = null;
    redisConnected = false;
  }
}

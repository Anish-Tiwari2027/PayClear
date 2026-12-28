import app from './app';
import { env } from './config/env';
import { prisma } from './config/prisma';
import { closeRedis } from './config/redis';
import { closeQueues } from './queues/queueManager';
import { startWorkers } from './workers';

async function bootstrap() {
  try {
    await prisma.$connect();
    console.log('[PayClear] Connected to PostgreSQL');

    const queueStatus = await startWorkers();
    console.log(`[PayClear] Background workers initialized (mode: ${queueStatus.mode})`);

    const server = app.listen(env.PORT, () => {
      console.log(`[PayClear] API server listening on port ${env.PORT} (${env.NODE_ENV})`);
    });

    const shutdown = async (signal: string) => {
      console.log(`\n[PayClear] Received ${signal}, shutting down gracefully...`);
      server.close(async () => {
        await closeQueues();
        await closeRedis();
        await prisma.$disconnect();
        console.log('[PayClear] Shutdown complete');
        process.exit(0);
      });
    };

    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('SIGTERM', () => shutdown('SIGTERM'));
  } catch (err) {
    console.error('[PayClear] Failed to start server:', err);
    process.exit(1);
  }
}

bootstrap();

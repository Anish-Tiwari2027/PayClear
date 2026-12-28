import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { corsAllowedOrigins, env } from './config/env';
import { prisma } from './config/prisma';
import { isRedisConnected } from './config/redis';
import { apiRateLimiter } from './middleware/rateLimiter';
import { errorHandler } from './middleware/errorHandler';
import { handleRazorpayWebhook } from './controllers/webhook.controller';
import { getQueueHealth } from './queues/queueManager';
import { razorpayService } from './services/razorpay.service';
import apiRoutes from './routes';

const app = express();

app.set('trust proxy', 1);

app.use(helmet());
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || corsAllowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error('CORS origin not allowed'));
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Idempotency-Key',
      'X-Merchant-Id',
    ],
  })
);

if (env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Mount raw-body webhook receiver BEFORE express.json() so HMAC verification uses exact raw bytes
app.post(
  '/api/v1/webhooks/razorpay',
  express.raw({ type: 'application/json', limit: '2mb' }),
  handleRazorpayWebhook
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use(cookieParser());
app.use('/api', apiRateLimiter);

app.get('/health', async (_req, res) => {
  let dbStatus = 'disconnected';
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbStatus = 'connected';
  } catch {
    dbStatus = 'error';
  }

  const queueHealth = await getQueueHealth();

  res.status(dbStatus === 'connected' ? 200 : 503).json({
    success: true,
    status: dbStatus === 'connected' ? 'healthy' : 'degraded',
    service: 'payclear-api',
    environment: env.NODE_ENV,
    razorpayMode: razorpayService.getMode(),
    database: dbStatus,
    redis: isRedisConnected() ? 'connected' : 'fallback',
    queues: queueHealth,
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/v1', apiRoutes);

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: {
      code: 'ROUTE_NOT_FOUND',
      message: 'API endpoint not found',
    },
  });
});

app.use(errorHandler);

export default app;

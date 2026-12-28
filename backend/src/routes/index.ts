import { Router } from 'express';
import authRoutes from './auth.routes';
import merchantRoutes from './merchant.routes';
import customerRoutes from './customer.routes';
import paymentRoutes from './payment.routes';
import refundRoutes from './refund.routes';
import subscriptionRoutes from './subscription.routes';
import webhookRoutes from './webhook.routes';
import analyticsRoutes from './analytics.routes';

const router = Router();

router.use('/auth', authRoutes);
router.use('/merchants', merchantRoutes);
router.use('/customers', customerRoutes);
router.use('/payments', paymentRoutes);
router.use('/refunds', refundRoutes);
router.use('/subscriptions', subscriptionRoutes);
router.use('/webhooks', webhookRoutes);
router.use('/analytics', analyticsRoutes);

export default router;

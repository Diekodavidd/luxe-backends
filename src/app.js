import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import Stripe from 'stripe';
import { env } from './config/env.js';
import { errorHandler, notFound } from './middleware/error.js';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import orderRoutes, { markPaid, intentPaysOrder } from './routes/orders.js';
import adminRoutes from './routes/admin.js';
import { Order } from './models/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(cors({ origin: env.isProd ? env.clientUrl : true, credentials: true }));
  if (!env.isProd) app.use(morgan('dev'));

  // Stripe needs the raw body to verify webhook signatures, so this is mounted before express.json().
  app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
    if (!env.stripe.secretKey || !env.stripe.webhookSecret) return res.status(503).send('Stripe webhook not configured');
    try {
      const stripe = new Stripe(env.stripe.secretKey);
      const event = stripe.webhooks.constructEvent(req.body, req.headers['stripe-signature'], env.stripe.webhookSecret);
      if (event.type === 'payment_intent.succeeded') {
        const pi = event.data.object;
        const order = await Order.findOne({ number: pi.metadata?.number });
        if (order && intentPaysOrder(pi, order)) await markPaid(order, pi.id);
      } else if (event.type === 'payment_intent.payment_failed') {
        const pi = event.data.object;
        const order = await Order.findOne({ number: pi.metadata?.number });
        if (order && order.payment.status === 'pending') { order.payment.failure = (pi.last_payment_error?.message || 'Payment failed').slice(0, 300); await order.save(); }
      }
      res.json({ received: true });
    } catch (err) {
      res.status(400).send(`Webhook error: ${err.message}`);
    }
  });

  app.use(express.json({ limit: '1mb' }));
  app.get('/api/health', (_req, res) => res.json({ ok: true, name: 'luxe-gatherings-api', time: new Date().toISOString() }));
  app.use('/api/auth', authRoutes);
  app.use('/api/orders', orderRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', publicRoutes);
  app.use('/api', notFound);

  // In production the API also serves the built React site.
  const dist = path.resolve(__dirname, '../../client/dist');
  if (fs.existsSync(dist)) {
    app.use(express.static(dist, { maxAge: '1h' }));
    app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
  }
  app.use(errorHandler);
  return app;
}

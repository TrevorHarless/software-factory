import express, { type Express } from 'express';
import type { Db } from './db.js';
import { errorHandler } from './http.js';
import { authRouter, requireAuth } from './auth/index.js';
import { plantsRouter } from './plants/index.js';
import { remindersRouter } from './reminders/index.js';
import { billingRouter, billingWebhook } from './billing/index.js';

export interface AppConfig {
  webhookSecret: string;
}

export function createApp(db: Db, config: AppConfig): Express {
  const app = express();
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/auth', authRouter(db));
  // Registered before the authenticated /billing routes: the provider has no session.
  app.post('/billing/webhook', billingWebhook(db, config.webhookSecret));

  const auth = requireAuth(db);
  app.use('/plants', auth, plantsRouter(db));
  app.use('/reminders', auth, remindersRouter(db));
  app.use('/billing', auth, billingRouter(db));

  app.use(errorHandler);
  return app;
}

import { randomBytes, timingSafeEqual } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import type { Db } from '../db.js';
import { HttpError } from '../http.js';
import { copy } from '../copy/index.js';
import { currentUser } from '../auth/index.js';

/**
 * Fake payments. A real app would call a payment provider here; PlantPal hands
 * back a pretend checkout URL and trusts a shared-secret webhook to confirm it.
 */
export function billingRouter(db: Db): Router {
  const router = Router();

  router.post('/checkout', (_req, res) => {
    const user = currentUser(res);
    const id = `cs_test_${randomBytes(12).toString('hex')}`;
    db.prepare('INSERT INTO checkout_sessions (id, user_id) VALUES (?, ?)').run(id, user.id);
    res.status(201).json({ checkoutId: id, url: `https://checkout.example.test/${id}` });
  });

  return router;
}

function secretsMatch(given: string | undefined, expected: string): boolean {
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Called by the (fake) payment provider when a checkout completes. Idempotent. */
export function billingWebhook(db: Db, webhookSecret: string) {
  return (req: Request, res: Response): void => {
    if (!secretsMatch(req.get('x-plantpal-webhook-secret'), webhookSecret)) {
      throw new HttpError(401, copy.errors.badWebhookSecret);
    }
    const { checkoutId } = (req.body ?? {}) as Record<string, unknown>;
    const session =
      typeof checkoutId === 'string'
        ? (db.prepare('SELECT id, user_id, status FROM checkout_sessions WHERE id = ?').get(checkoutId) as
            | { id: string; user_id: number; status: string }
            | undefined)
        : undefined;
    if (!session) throw new HttpError(404, copy.errors.checkoutNotFound);

    if (session.status !== 'completed') {
      db.prepare("UPDATE checkout_sessions SET status = 'completed' WHERE id = ?").run(session.id);
      db.prepare("UPDATE users SET plan = 'premium' WHERE id = ?").run(session.user_id);
    }
    res.json({ ok: true });
  };
}

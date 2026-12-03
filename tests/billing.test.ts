import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { FREE_PLANT_LIMIT } from '../src/billing/limits.js';
import { WEBHOOK_SECRET, makeApp, signUp } from './helpers.js';

async function addPlants(app: Parameters<typeof request>[0], auth: string, n: number) {
  const statuses: number[] = [];
  for (let i = 0; i < n; i++) {
    const res = await request(app).post('/plants').set('authorization', auth).send({ name: `Plant ${i}`, waterEveryDays: 5 });
    statuses.push(res.status);
  }
  return statuses;
}

describe('billing', () => {
  it('limits free users, then unlocks after checkout completes', async () => {
    const { app } = makeApp();
    const auth = `Bearer ${await signUp(app)}`;

    const statuses = await addPlants(app, auth, FREE_PLANT_LIMIT + 1);
    expect(statuses.slice(0, FREE_PLANT_LIMIT).every((s) => s === 201)).toBe(true);
    expect(statuses.at(-1)).toBe(402);

    const checkout = await request(app).post('/billing/checkout').set('authorization', auth);
    expect(checkout.status).toBe(201);
    expect(checkout.body.checkoutId).toMatch(/^cs_test_/);

    const hook = await request(app)
      .post('/billing/webhook')
      .set('x-plantpal-webhook-secret', WEBHOOK_SECRET)
      .send({ checkoutId: checkout.body.checkoutId });
    expect(hook.status).toBe(200);

    expect(await addPlants(app, auth, 1)).toEqual([201]);
  });

  it('allows 5 plants on the free plan and rejects the 6th with a 402', async () => {
    const { app } = makeApp();
    const auth = `Bearer ${await signUp(app)}`;

    const statuses = await addPlants(app, auth, 6);
    expect(statuses).toEqual([201, 201, 201, 201, 201, 402]);

    const res = await request(app).post('/plants').set('authorization', auth).send({ name: 'Extra', waterEveryDays: 5 });
    expect(res.status).toBe(402);
    expect(res.body.error).toContain('up to 5 plants');
  });

  it('lets premium users add more than 5 plants', async () => {
    const { app } = makeApp();
    const auth = `Bearer ${await signUp(app)}`;

    const checkout = await request(app).post('/billing/checkout').set('authorization', auth);
    const hook = await request(app)
      .post('/billing/webhook')
      .set('x-plantpal-webhook-secret', WEBHOOK_SECRET)
      .send({ checkoutId: checkout.body.checkoutId });
    expect(hook.status).toBe(200);

    expect(await addPlants(app, auth, 7)).toEqual([201, 201, 201, 201, 201, 201, 201]);
  });

  it('rejects a webhook with the wrong secret', async () => {
    const { app } = makeApp();
    const auth = `Bearer ${await signUp(app)}`;
    const checkout = await request(app).post('/billing/checkout').set('authorization', auth);
    const hook = await request(app)
      .post('/billing/webhook')
      .set('x-plantpal-webhook-secret', 'guess')
      .send({ checkoutId: checkout.body.checkoutId });
    expect(hook.status).toBe(401);
  });

  it('404s an unknown checkout and is idempotent for a known one', async () => {
    const { app } = makeApp();
    const auth = `Bearer ${await signUp(app)}`;
    const unknown = await request(app).post('/billing/webhook').set('x-plantpal-webhook-secret', WEBHOOK_SECRET).send({ checkoutId: 'cs_test_nope' });
    expect(unknown.status).toBe(404);

    const checkout = await request(app).post('/billing/checkout').set('authorization', auth);
    for (let i = 0; i < 2; i++) {
      const res = await request(app).post('/billing/webhook').set('x-plantpal-webhook-secret', WEBHOOK_SECRET).send({ checkoutId: checkout.body.checkoutId });
      expect(res.status).toBe(200);
    }
  });

  it('requires sign-in to start checkout', async () => {
    const { app } = makeApp();
    expect((await request(app).post('/billing/checkout')).status).toBe(401);
  });
});

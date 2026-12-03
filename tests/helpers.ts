import request from 'supertest';
import { createApp } from '../src/app.js';
import { openDb, type Db } from '../src/db.js';

export const WEBHOOK_SECRET = 'test-webhook-secret';

export function makeApp(): { app: ReturnType<typeof createApp>; db: Db } {
  const db = openDb(':memory:');
  return { app: createApp(db, { webhookSecret: WEBHOOK_SECRET }), db };
}

let counter = 0;

/** Signs up a fresh user and returns their bearer token. */
export async function signUp(app: ReturnType<typeof createApp>): Promise<string> {
  counter += 1;
  const res = await request(app)
    .post('/auth/signup')
    .send({ email: `user${counter}@example.test`, password: 'correct-horse' });
  if (res.status !== 201) throw new Error(`signup failed: ${res.status} ${JSON.stringify(res.body)}`);
  return res.body.token as string;
}

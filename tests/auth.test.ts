import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { makeApp } from './helpers.js';

describe('auth', () => {
  it('signs up, logs in and logs out', async () => {
    const { app } = makeApp();
    const signup = await request(app)
      .post('/auth/signup')
      .send({ email: 'Fern@Example.test', password: 'photosynthesis' });
    expect(signup.status).toBe(201);
    expect(signup.body.user).toMatchObject({ email: 'fern@example.test', plan: 'free' });

    const login = await request(app)
      .post('/auth/login')
      .send({ email: 'fern@example.test', password: 'photosynthesis' });
    expect(login.status).toBe(200);
    const token = login.body.token as string;

    const logout = await request(app).post('/auth/logout').set('authorization', `Bearer ${token}`);
    expect(logout.status).toBe(204);

    const after = await request(app).get('/plants').set('authorization', `Bearer ${token}`);
    expect(after.status).toBe(401);
  });

  it('rejects a duplicate email', async () => {
    const { app } = makeApp();
    const body = { email: 'ivy@example.test', password: 'photosynthesis' };
    await request(app).post('/auth/signup').send(body);
    const again = await request(app).post('/auth/signup').send(body);
    expect(again.status).toBe(409);
  });

  it('rejects a wrong password', async () => {
    const { app } = makeApp();
    await request(app).post('/auth/signup').send({ email: 'moss@example.test', password: 'photosynthesis' });
    const res = await request(app)
      .post('/auth/login')
      .send({ email: 'moss@example.test', password: 'wrong-password' });
    expect(res.status).toBe(401);
  });

  it('validates email and password', async () => {
    const { app } = makeApp();
    expect((await request(app).post('/auth/signup').send({ email: 'nope', password: 'photosynthesis' })).status).toBe(400);
    expect((await request(app).post('/auth/signup').send({ email: 'a@b.test', password: 'short' })).status).toBe(400);
  });

  it('requires a session for protected routes', async () => {
    const { app } = makeApp();
    expect((await request(app).get('/plants')).status).toBe(401);
    expect((await request(app).get('/plants').set('authorization', 'Bearer nonsense')).status).toBe(401);
  });
});

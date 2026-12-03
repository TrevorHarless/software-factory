import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { makeApp, signUp } from './helpers.js';

describe('plants', () => {
  it('adds, lists, waters and deletes a plant', async () => {
    const { app } = makeApp();
    const auth = `Bearer ${await signUp(app)}`;

    const created = await request(app)
      .post('/plants')
      .set('authorization', auth)
      .send({ name: 'Monstera', waterEveryDays: 7, lastWateredAt: '2026-01-01T00:00:00.000Z' });
    expect(created.status).toBe(201);
    const id = created.body.plant.id as number;

    const list = await request(app).get('/plants').set('authorization', auth);
    expect(list.body.plants).toHaveLength(1);
    expect(list.body.plants[0]).toMatchObject({ name: 'Monstera', waterEveryDays: 7 });

    const watered = await request(app).post(`/plants/${id}/water`).set('authorization', auth);
    expect(watered.status).toBe(200);
    expect(new Date(watered.body.plant.lastWateredAt).getFullYear()).toBeGreaterThanOrEqual(2026);
    expect(watered.body.plant.lastWateredAt).not.toBe('2026-01-01T00:00:00.000Z');

    expect((await request(app).delete(`/plants/${id}`).set('authorization', auth)).status).toBe(204);
    expect((await request(app).delete(`/plants/${id}`).set('authorization', auth)).status).toBe(404);
  });

  it('rejects invalid plants', async () => {
    const { app } = makeApp();
    const auth = `Bearer ${await signUp(app)}`;
    for (const body of [{}, { name: '', waterEveryDays: 3 }, { name: 'Cactus', waterEveryDays: 0 }, { name: 'Cactus', waterEveryDays: 1.5 }]) {
      const res = await request(app).post('/plants').set('authorization', auth).send(body);
      expect(res.status).toBe(400);
    }
  });

  it("hides other users' plants", async () => {
    const { app } = makeApp();
    const alice = `Bearer ${await signUp(app)}`;
    const bob = `Bearer ${await signUp(app)}`;
    const created = await request(app).post('/plants').set('authorization', alice).send({ name: 'Fern', waterEveryDays: 3 });

    expect((await request(app).get('/plants').set('authorization', bob)).body.plants).toHaveLength(0);
    expect((await request(app).post(`/plants/${created.body.plant.id}/water`).set('authorization', bob)).status).toBe(404);
    expect((await request(app).delete(`/plants/${created.body.plant.id}`).set('authorization', bob)).status).toBe(404);
  });
});

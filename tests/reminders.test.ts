import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { dueReminders } from '../src/reminders/schedule.js';
import { makeApp, signUp } from './helpers.js';

const now = new Date('2026-06-10T12:00:00.000Z');

describe('dueReminders', () => {
  it('skips plants that are not due yet', () => {
    expect(dueReminders([{ id: 1, name: 'Fern', waterEveryDays: 3, lastWateredAt: '2026-06-09T12:00:00.000Z' }], now)).toEqual([]);
  });

  it('marks a plant due today', () => {
    const [r] = dueReminders([{ id: 1, name: 'Fern', waterEveryDays: 3, lastWateredAt: '2026-06-07T12:00:00.000Z' }], now);
    expect(r).toMatchObject({ plantId: 1, daysOverdue: 0, dueOn: '2026-06-10', message: 'Time to water Fern!' });
  });

  it('sorts the most overdue first', () => {
    const reminders = dueReminders(
      [
        { id: 1, name: 'Fern', waterEveryDays: 3, lastWateredAt: '2026-06-06T12:00:00.000Z' },
        { id: 2, name: 'Cactus', waterEveryDays: 14, lastWateredAt: '2026-05-01T12:00:00.000Z' },
      ],
      now,
    );
    expect(reminders.map((r) => r.plantName)).toEqual(['Cactus', 'Fern']);
    expect(reminders[0]?.message).toBe('Cactus is 26 day(s) overdue for water.');
  });
});

describe('GET /reminders', () => {
  it("returns the user's due plants", async () => {
    const { app } = makeApp();
    const auth = `Bearer ${await signUp(app)}`;
    await request(app).post('/plants').set('authorization', auth).send({ name: 'Thirsty', waterEveryDays: 1, lastWateredAt: '2020-01-01T00:00:00.000Z' });
    await request(app).post('/plants').set('authorization', auth).send({ name: 'Fresh', waterEveryDays: 30 });

    const res = await request(app).get('/reminders').set('authorization', auth);
    expect(res.status).toBe(200);
    expect(res.body.reminders.map((r: { plantName: string }) => r.plantName)).toEqual(['Thirsty']);
  });
});

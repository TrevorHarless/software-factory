import { Router } from 'express';
import type { Db } from '../db.js';
import { HttpError } from '../http.js';
import { copy, format } from '../copy/index.js';
import { currentUser } from '../auth/index.js';
import { FREE_PLANT_LIMIT, canAddPlant } from '../billing/limits.js';

export interface Plant {
  id: number;
  name: string;
  waterEveryDays: number;
  lastWateredAt: string;
}

const PLANT_COLUMNS =
  'id, name, water_every_days AS waterEveryDays, last_watered_at AS lastWateredAt';

export function listPlants(db: Db, userId: number): Plant[] {
  return db
    .prepare(`SELECT ${PLANT_COLUMNS} FROM plants WHERE user_id = ? ORDER BY id`)
    .all(userId) as unknown as Plant[];
}

function readPlantInput(body: unknown): { name: string; waterEveryDays: number; lastWateredAt: string } {
  const { name, waterEveryDays, lastWateredAt } = (body ?? {}) as Record<string, unknown>;
  const validName = typeof name === 'string' && name.trim().length > 0 && name.length <= 80;
  const validInterval =
    typeof waterEveryDays === 'number' &&
    Number.isInteger(waterEveryDays) &&
    waterEveryDays >= 1 &&
    waterEveryDays <= 60;
  const wateredAt = lastWateredAt === undefined ? new Date() : new Date(String(lastWateredAt));
  if (!validName || !validInterval || Number.isNaN(wateredAt.getTime())) {
    throw new HttpError(400, copy.errors.invalidPlant);
  }
  return { name: name.trim(), waterEveryDays, lastWateredAt: wateredAt.toISOString() };
}

export function plantsRouter(db: Db): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json({ plants: listPlants(db, currentUser(res).id) });
  });

  router.post('/', (req, res) => {
    const user = currentUser(res);
    const input = readPlantInput(req.body);
    const { count } = db
      .prepare('SELECT COUNT(*) AS count FROM plants WHERE user_id = ?')
      .get(user.id) as { count: number };
    if (!canAddPlant(user.plan, count)) {
      throw new HttpError(402, format(copy.errors.freePlanLimit, { limit: FREE_PLANT_LIMIT }));
    }
    const result = db
      .prepare(
        'INSERT INTO plants (user_id, name, water_every_days, last_watered_at) VALUES (?, ?, ?, ?)',
      )
      .run(user.id, input.name, input.waterEveryDays, input.lastWateredAt);
    res.status(201).json({ plant: { id: Number(result.lastInsertRowid), ...input } });
  });

  router.post('/:id/water', (req, res) => {
    const user = currentUser(res);
    const now = new Date().toISOString();
    const result = db
      .prepare('UPDATE plants SET last_watered_at = ? WHERE id = ? AND user_id = ?')
      .run(now, Number(req.params.id), user.id);
    if (result.changes === 0) throw new HttpError(404, copy.errors.plantNotFound);
    const plant = db
      .prepare(`SELECT ${PLANT_COLUMNS} FROM plants WHERE id = ?`)
      .get(Number(req.params.id)) as unknown as Plant;
    res.json({ plant });
  });

  router.delete('/:id', (req, res) => {
    const result = db
      .prepare('DELETE FROM plants WHERE id = ? AND user_id = ?')
      .run(Number(req.params.id), currentUser(res).id);
    if (result.changes === 0) throw new HttpError(404, copy.errors.plantNotFound);
    res.status(204).end();
  });

  return router;
}

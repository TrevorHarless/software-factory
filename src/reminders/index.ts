import { Router } from 'express';
import type { Db } from '../db.js';
import { currentUser } from '../auth/index.js';
import { listPlants } from '../plants/index.js';
import { dueReminders } from './schedule.js';

export function remindersRouter(db: Db): Router {
  const router = Router();
  router.get('/', (_req, res) => {
    res.json({ reminders: dueReminders(listPlants(db, currentUser(res).id)) });
  });
  return router;
}

import { randomBytes } from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import type { Db } from '../db.js';
import { HttpError } from '../http.js';
import { copy } from '../copy/index.js';
import { hashPassword, verifyPassword } from './passwords.js';

export type Plan = 'free' | 'premium';

export interface User {
  id: number;
  email: string;
  plan: Plan;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 8;

/** The signed-in user. Only valid on routes behind `requireAuth`. */
export function currentUser(res: Response): User {
  return res.locals.user as User;
}

function createSession(db: Db, userId: number): string {
  const token = randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)').run(token, userId);
  return token;
}

function readCredentials(body: unknown): { email: string; password: string } {
  const { email, password } = (body ?? {}) as Record<string, unknown>;
  if (typeof email !== 'string' || !EMAIL_RE.test(email)) {
    throw new HttpError(400, copy.errors.invalidEmail);
  }
  if (typeof password !== 'string' || password.length < MIN_PASSWORD_LENGTH) {
    throw new HttpError(400, copy.errors.weakPassword);
  }
  return { email: email.trim().toLowerCase(), password };
}

export function authRouter(db: Db): Router {
  const router = Router();

  router.post('/signup', (req, res) => {
    const { email, password } = readCredentials(req.body);
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (existing) throw new HttpError(409, copy.errors.emailTaken);

    const result = db
      .prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)')
      .run(email, hashPassword(password));
    const user: User = { id: Number(result.lastInsertRowid), email, plan: 'free' };
    res.status(201).json({ token: createSession(db, user.id), user });
  });

  router.post('/login', (req, res) => {
    const { email, password } = readCredentials(req.body);
    const row = db
      .prepare('SELECT id, email, plan, password_hash FROM users WHERE email = ?')
      .get(email) as (User & { password_hash: string }) | undefined;
    if (!row || !verifyPassword(password, row.password_hash)) {
      throw new HttpError(401, copy.errors.invalidCredentials);
    }
    const user: User = { id: row.id, email: row.email, plan: row.plan };
    res.json({ token: createSession(db, user.id), user });
  });

  router.post('/logout', requireAuth(db), (req, res) => {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(bearerToken(req));
    res.status(204).end();
  });

  return router;
}

function bearerToken(req: Request): string | null {
  const header = req.get('authorization');
  const match = header?.match(/^Bearer ([a-f0-9]{64})$/);
  return match?.[1] ?? null;
}

export function requireAuth(db: Db) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const token = bearerToken(req);
    const user = token
      ? (db
          .prepare(
            `SELECT u.id, u.email, u.plan FROM sessions s
             JOIN users u ON u.id = s.user_id WHERE s.token = ?`,
          )
          .get(token) as User | undefined)
      : undefined;
    if (!user) {
      next(new HttpError(401, copy.errors.unauthorized));
      return;
    }
    res.locals.user = { ...user };
    next();
  };
}

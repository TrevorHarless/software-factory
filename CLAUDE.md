# CLAUDE.md

PlantPal is a small plant-watering web API (Express 5 + Node's built-in `node:sqlite`, TypeScript, run with `tsx`). It exists to pilot an AI software factory: the app is deliberately small, but it has auth, billing and migrations so the factory's risk gate has real work to do.

## Commands

```bash
npm ci
npm run lint        # ESLint
npm run typecheck   # tsc --noEmit
npm test            # Vitest, single run
npm start           # needs PLANTPAL_WEBHOOK_SECRET
```

## Layout

- `src/app.ts` wires routers; `src/server.ts` starts it. `createApp(db, config)` is what tests use.
- `src/auth/` sign-up, login, sessions (`requireAuth`, `currentUser(res)`).
- `src/plants/` plant CRUD. `src/reminders/schedule.ts` is a pure function; keep it pure.
- `src/billing/` fake checkout + webhook; `limits.ts` holds the free-plan limit.
- `src/copy/strings.json` holds every user-facing message. Put new messages there, not inline.
- `migrations/NNN_name.sql` run in order at startup. Never edit a migration that has shipped; add a new one.
- `factory/` and `.github/` are the factory itself. See `factory/ORCHESTRATOR.md`.

## Conventions

- ESM with `.js` extensions in relative imports (`'./db.js'`).
- Throw `HttpError(status, copy.errors.x)` from handlers; `errorHandler` formats it.
- Every behavior change gets a test in `tests/`, using `makeApp()` and `signUp()` from `tests/helpers.ts`.
- Scope every query to `currentUser(res).id`. A user must never see another user's data.

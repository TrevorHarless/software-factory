# PlantPal API

All routes except `/health`, `/auth/*` and `/billing/webhook` need `Authorization: Bearer <token>`.

| Method | Path | What it does |
|---|---|---|
| GET | `/health` | Liveness check |
| POST | `/auth/signup` | `{ email, password }` → `{ token, user }` |
| POST | `/auth/login` | `{ email, password }` → `{ token, user }` |
| POST | `/auth/logout` | Ends the session |
| GET | `/plants` | Your plants |
| POST | `/plants` | `{ name, waterEveryDays, lastWateredAt? }`; free plan holds 3 |
| POST | `/plants/:id/water` | Marks a plant watered now |
| DELETE | `/plants/:id` | Removes a plant |
| GET | `/reminders` | Plants due or overdue for water |
| POST | `/billing/checkout` | Starts a fake Premium checkout |
| POST | `/billing/webhook` | Fake provider callback; header `x-plantpal-webhook-secret` |

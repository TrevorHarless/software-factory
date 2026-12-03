import { createApp } from './app.js';
import { openDb } from './db.js';

const port = Number(process.env.PORT ?? 3000);
const webhookSecret = process.env.PLANTPAL_WEBHOOK_SECRET;
if (!webhookSecret) {
  console.error('Set PLANTPAL_WEBHOOK_SECRET before starting PlantPal.');
  process.exit(1);
}

const db = openDb(process.env.DATABASE_PATH ?? 'plantpal.db');
createApp(db, { webhookSecret }).listen(port, () => {
  console.log(`PlantPal listening on http://localhost:${port}`);
});

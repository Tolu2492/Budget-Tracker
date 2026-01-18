import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import {initDb, getDb} from './connection.js';

const migrationsDir = path.resolve('./src/db/migrations');

await initDb();
const db = getDb();

await db.exec(`CREATE TABLE IF NOT EXISTS _migrations (
  id TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);`);

const files = fs.readdirSync(migrationsDir)
  .filter(f => f.endsWith('.sql'))
  .sort();

for (const file of files) {
  const id = file;
  const row = await db.get('SELECT id FROM _migrations WHERE id = ?', [id]);
  if (row) continue;

  const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf-8');
  console.log('Applying migration:', file);
  await db.exec('BEGIN;');
  try {
    await db.exec(sql);
    await db.run('INSERT INTO _migrations (id, applied_at) VALUES (?, ?)', [id, new Date().toISOString()]);
    await db.exec('COMMIT;');
  } catch (e) {
    await db.exec('ROLLBACK;');
    throw e;
  }
}

console.log('Migrations complete.');
process.exit(0);

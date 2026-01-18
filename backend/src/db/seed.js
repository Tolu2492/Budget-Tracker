import 'dotenv/config';
import {initDb, getDb} from './connection.js';
import {nanoid} from 'nanoid';
import bcrypt from 'bcryptjs';

await initDb();
const db = getDb();
//seed a demo user
const email = 'demo@example.com';
const password = 'password123';
const hash = await bcrypt.hash(password, 12);
const userId = nanoid();

//insert user if not exists
await db.run('INSERT OR IGNORE INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)',
  [userId, email, hash, new Date().toISOString()]
);

console.log('Seeded demo user:', email, password);
process.exit(0);

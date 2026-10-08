import 'dotenv/config';

import fs from 'fs';
import path from 'path';
import {spawnSync} from 'child_process';
import {fileURLToPath} from 'url';


const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const backendDir = path.resolve(__dirname, '../..');

const configuredPath = process.env.SQLITE_PATH || './data/app.sqlite';
let sqlitePath = configuredPath;

// convert relative SQLite path into an absolute path.
if (!path.isAbsolute(configuredPath)) {
  sqlitePath = path.resolve(backendDir, configuredPath);
}

// Remove the main SQLite database and any SQLite WAL-related files.
for (const suffix of ['', '-wal', '-shm']) {
  const target = sqlitePath + suffix;

  if (fs.existsSync(target)) {
    fs.rmSync(target, {force: true});
  }
}

function run(script) {
  const result = spawnSync(process.execPath, [script], {
    cwd: backendDir,
    env: process.env,
    stdio: 'inherit',
  });

  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

// rebuild the database from scratch.
console.log(`Reset database: ${sqlitePath}`);
// create the database schema and apply migrations.
run('src/db/migrate.js');
// add the initial seeded data.
run('src/db/seed.js');

console.log('Fresh database created and demo data seeded.');
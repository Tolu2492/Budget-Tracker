import {DatabaseSync} from 'node:sqlite';
import fs from 'fs';
import path from 'path';

let db;

function bind(statement, params) {
  if (Array.isArray(params)) {
    return params;
  }
  if (params === undefined || params === null) {
    return [];
  }
  return [params];
}

function createDatabaseAdapter(database) {
  return {
    async exec(sql) {
      database.exec(sql);
    },

    async get(sql, params = []) {
      const statement = database.prepare(sql);
      return statement.get(...bind(statement, params));
    },

    async all(sql, params = []) {
      const statement = database.prepare(sql);
      return statement.all(...bind(statement, params));
    },

    async run(sql, params = []) {
      const statement = database.prepare(sql);
      const result = statement.run(...bind(statement, params));
      return {
        changes: Number(result.changes),
        lastID: Number(result.lastInsertRowid),
      };
    },

    async close() {
      database.close();
    },
  };
}

// Init SQLite database connection
export async function initDb() {
  let sqlitePath = process.env.SQLITE_PATH;
  if (!sqlitePath) {
    sqlitePath = './data/app.sqlite';
  }

  const dir = path.dirname(sqlitePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, {recursive: true});
  }

  const database = new DatabaseSync(sqlitePath);
  db = createDatabaseAdapter(database);

  await db.exec('PRAGMA foreign_keys = ON;');
  await db.exec('PRAGMA journal_mode = WAL;');
  await db.exec('PRAGMA busy_timeout = 5000;');
}

// Get the initialized DB handle.
export function getDb() {
  if (!db) {
    throw new Error('DB not initialized');
  }
  return db;
}

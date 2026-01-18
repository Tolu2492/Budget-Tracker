import {open} from 'sqlite';
import sqlite3 from 'sqlite3';
import fs from 'fs';
import path from 'path';

let db;
//init the SQLite db connection.
export async function initDb() {
  let sqlitePath = process.env.SQLITE_PATH;
  if (!sqlitePath) {
    sqlitePath = './data/app.sqlite';
  }

  const dir = path.dirname(sqlitePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, {recursive: true});
  }

  db = await open({filename: sqlitePath, driver: sqlite3.Database});

  await db.exec('PRAGMA foreign_keys = ON;');
  await db.exec('PRAGMA journal_mode = WAL;');
  await db.exec('PRAGMA busy_timeout = 5000;');
}

 //get the initialized DB handle throws if initDb() hasn't been called
export function getDb() {
  if (!db) {
    throw new Error('DB not initialized');
  }
  return db;
}

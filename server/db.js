import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { SCHEMA, NEEDS_BUDGET_ROLE, ADD_BUDGET_ROLE } from './schema.js';

export function openDb(path = process.env.DB_PATH || 'data/hub.db') {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);
  if (db.prepare(NEEDS_BUDGET_ROLE).get()) db.exec(ADD_BUDGET_ROLE);
  return db;
}

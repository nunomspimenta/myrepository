import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS people (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  role TEXT NOT NULL CHECK (role IN ('member','manager')),
  start_date TEXT NOT NULL,
  end_date TEXT,
  seniority_override INTEGER CHECK (seniority_override IN (0,1)),
  password_hash TEXT,
  created_on TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS invites (
  token_hash TEXT PRIMARY KEY,
  person_id INTEGER NOT NULL REFERENCES people(id),
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  person_id INTEGER NOT NULL REFERENCES people(id),
  expires_at INTEGER NOT NULL
);
-- hours só é preenchido nos dias parciais de Motivos Particulares; NULL = dia completo
CREATE TABLE IF NOT EXISTS leave_days (
  person_id INTEGER NOT NULL REFERENCES people(id),
  date TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('vacation','tolerance','personal','seniority')),
  hours REAL,
  PRIMARY KEY (person_id, date)
);
CREATE INDEX IF NOT EXISTS leave_by_date ON leave_days(date);
-- Dias habituais de escritório, com histórico: uma alteração não reescreve semanas anteriores
CREATE TABLE IF NOT EXISTS schedules (
  person_id INTEGER NOT NULL REFERENCES people(id),
  effective_from TEXT NOT NULL,
  days TEXT NOT NULL,
  PRIMARY KEY (person_id, effective_from)
);
CREATE TABLE IF NOT EXISTS office_weeks (
  person_id INTEGER NOT NULL REFERENCES people(id),
  week_start TEXT NOT NULL,
  dates TEXT NOT NULL,
  justification TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (person_id, week_start)
);
CREATE TABLE IF NOT EXISTS holidays (date TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS holiday_years (year INTEGER PRIMARY KEY);
-- Dias transitados indicados pela gestão; sem linha, o valor é calculado a partir do ano anterior
CREATE TABLE IF NOT EXISTS carryovers (
  person_id INTEGER NOT NULL REFERENCES people(id),
  year INTEGER NOT NULL,
  days INTEGER NOT NULL,
  PRIMARY KEY (person_id, year)
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value REAL NOT NULL);
CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY,
  at TEXT NOT NULL,
  actor_id INTEGER REFERENCES people(id),
  action TEXT NOT NULL,
  detail TEXT NOT NULL
);
`;

export function openDb(path = process.env.DB_PATH || 'data/hub.db') {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(SCHEMA);
  return db;
}

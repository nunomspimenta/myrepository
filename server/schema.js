export const SCHEMA = `
CREATE TABLE IF NOT EXISTS people (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  role TEXT NOT NULL CHECK (role IN ('member','manager')),
  start_date TEXT NOT NULL,
  end_date TEXT,
  seniority_override INTEGER CHECK (seniority_override IN (0,1)),
  password_hash TEXT,
  budget_role TEXT NOT NULL DEFAULT 'none',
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
-- Direito anual indicado pela própria pessoa; sem linha, aplica-se o cálculo automático
CREATE TABLE IF NOT EXISTS entitlements (
  person_id INTEGER NOT NULL REFERENCES people(id),
  year INTEGER NOT NULL,
  type TEXT NOT NULL,
  amount REAL NOT NULL,
  PRIMARY KEY (person_id, year, type)
);
-- Gestão de budget (valores em cêntimos)
CREATE TABLE IF NOT EXISTS budget_lines (
  id INTEGER PRIMARY KEY,
  year INTEGER NOT NULL,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  amount INTEGER NOT NULL DEFAULT 0,
  extra INTEGER NOT NULL DEFAULT 0,
  UNIQUE (year, name)
);
CREATE TABLE IF NOT EXISTS budget_activities (
  id INTEGER PRIMARY KEY, code TEXT NOT NULL UNIQUE, name TEXT NOT NULL, department TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS budget_suppliers (id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE, nif TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS budget_cis (
  id INTEGER PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  year INTEGER NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  total INTEGER NOT NULL,
  approved_on TEXT
);
CREATE TABLE IF NOT EXISTS budget_ci_lines (
  ci_id INTEGER NOT NULL REFERENCES budget_cis(id) ON DELETE CASCADE,
  line_id INTEGER NOT NULL REFERENCES budget_lines(id),
  amount INTEGER NOT NULL,
  PRIMARY KEY (ci_id, line_id)
);
CREATE TABLE IF NOT EXISTS budget_projects (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  activity_id INTEGER REFERENCES budget_activities(id),
  manager_id INTEGER REFERENCES people(id),
  ci_id INTEGER REFERENCES budget_cis(id)
);
CREATE TABLE IF NOT EXISTS budget_orders (
  id INTEGER PRIMARY KEY,
  number TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  amount INTEGER NOT NULL,
  vat_rate REAL NOT NULL,
  date TEXT NOT NULL,
  line_id INTEGER NOT NULL REFERENCES budget_lines(id),
  ci_id INTEGER REFERENCES budget_cis(id),
  project_id INTEGER REFERENCES budget_projects(id),
  supplier_id INTEGER REFERENCES budget_suppliers(id),
  created_by INTEGER REFERENCES people(id)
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

/** Bases de dados criadas antes de existir a gestão de budget: quem já era da gestão fica com acesso completo. */
export const NEEDS_BUDGET_ROLE = "SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM pragma_table_info('people') WHERE name = 'budget_role')";
export const ADD_BUDGET_ROLE = "ALTER TABLE people ADD COLUMN budget_role TEXT NOT NULL DEFAULT 'none'; UPDATE people SET budget_role = 'manager' WHERE role = 'manager';";

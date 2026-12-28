// Base de dados SQLite dentro do browser, com a mesma interface que o servidor usa (node:sqlite).
import initSqlJs from 'sql.js/dist/sql-wasm.js';
import wasm from 'sql.js/dist/sql-wasm.wasm';
import { SCHEMA, NEEDS_BUDGET_ROLE, ADD_BUDGET_ROLE } from '../server/schema.js';

const KEY = 'hub-departamento';
const toBase64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 8192) s += String.fromCharCode(...bytes.subarray(i, i + 8192)); return btoa(s); };
const fromBase64 = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export async function openLocalDb() {
  const SQL = await initSqlJs({ wasmBinary: wasm });
  let raw, stored;

  function open(bytes) {
    const next = bytes ? new SQL.Database(bytes) : new SQL.Database();
    try {
      next.exec('PRAGMA foreign_keys = ON;');
      next.exec(SCHEMA);
      if (next.exec(NEEDS_BUDGET_ROLE).length) next.exec(ADD_BUDGET_ROLE);
    } catch (e) { next.close(); throw e; }
    raw?.close();
    raw = next;
  }
  const query = (sql, args, once) => {
    const st = raw.prepare(sql);
    try {
      st.bind(args);
      const rows = [];
      while (st.step()) { rows.push(st.getAsObject()); if (once) break; }
      return rows;
    } finally { st.free(); }
  };
  const db = {
    exec: (sql) => raw.exec(sql),
    prepare: (sql) => ({
      all: (...a) => query(sql, a),
      get: (...a) => query(sql, a, true)[0],
      run: (...a) => {
        query(sql, a);
        return { changes: raw.getRowsModified(), lastInsertRowid: raw.exec('SELECT last_insert_rowid()')[0].values[0][0] };
      },
    }),
  };
  /** Relê os dados se outro separador os tiver alterado. */
  const sync = () => {
    const now = localStorage.getItem(KEY);
    if (raw && now === stored) return;
    open(now ? fromBase64(now) : null);
    stored = now;
  };
  sync();
  return {
    db, sync,
    save() {
      const text = toBase64(raw.export());
      raw.exec('PRAGMA foreign_keys = ON;'); // export() reabre a base de dados
      try { localStorage.setItem(KEY, text); } catch {
        open(stored ? fromBase64(stored) : null);
        throw new Error('O browser não conseguiu guardar os dados. Guarde uma cópia e liberte espaço.');
      }
      stored = text;
    },
    file: () => { const bytes = raw.export(); raw.exec('PRAGMA foreign_keys = ON;'); return bytes; },
    load(bytes) {
      const check = new SQL.Database(bytes);
      let valid;
      try { valid = check.exec("SELECT COUNT(*) FROM people WHERE role = 'manager'")[0].values[0][0] > 0; } finally { check.close(); }
      if (!valid) throw new Error('Sem pessoas');
      open(bytes);
      this.save();
    },
    clear() { localStorage.removeItem(KEY); sync(); },
  };
}

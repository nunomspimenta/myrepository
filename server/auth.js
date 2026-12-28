import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { AppError } from './hub.js';

const scryptAsync = promisify(scrypt);
const HOUR = 3600000;
const SESSION_MS = 12 * HOUR;
const INVITE_MS = 7 * 24 * HOUR;
const MAX_FAILURES = 8;
const LOCK_MS = HOUR / 4;

const sha = (t) => createHash('sha256').update(String(t)).digest('hex');
const newToken = () => randomBytes(32).toString('base64url');

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  const [salt, key] = stored.split(':').map((x) => Buffer.from(x, 'hex'));
  return timingSafeEqual(key, await scryptAsync(password, salt, 64));
}

export function createAuth(db, hub) {
  const failures = new Map(); // email -> { count, until }
  const decoy = hashPassword(newToken()); // iguala o tempo de resposta quando o email não existe

  function openSession(personId) {
    const token = newToken();
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(Date.now());
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(sha(token), personId, Date.now() + SESSION_MS);
    return token;
  }

  function inviteRow(token) {
    const row = db.prepare(`SELECT p.* FROM invites i JOIN people p ON p.id = i.person_id
      WHERE i.token_hash = ? AND i.expires_at > ?`).get(sha(token), Date.now());
    if (!row || !hub.isActive(row)) throw new AppError(404, 'Este convite já não é válido. Peça um novo à gestão.');
    return row;
  }

  return {
    maxAge: SESSION_MS / 1000,

    createInvite(personId) {
      const token = newToken();
      db.prepare('DELETE FROM invites WHERE person_id = ? OR expires_at < ?').run(personId, Date.now());
      db.prepare('INSERT INTO invites VALUES (?,?,?)').run(sha(token), personId, Date.now() + INVITE_MS);
      return token;
    },

    inviteInfo(token) {
      const { name, email } = inviteRow(token);
      return { name, email };
    },

    async acceptInvite(token, password) {
      if (typeof password !== 'string' || password.length < 10 || password.length > 200) {
        throw new AppError(400, 'A palavra-passe tem de ter pelo menos 10 caracteres.');
      }
      inviteRow(token);
      const hash = await hashPassword(password);
      const person = inviteRow(token); // pode ter sido usado durante o cálculo
      db.prepare('UPDATE people SET password_hash = ? WHERE id = ?').run(hash, person.id);
      db.prepare('DELETE FROM invites WHERE person_id = ?').run(person.id);
      db.prepare('DELETE FROM sessions WHERE person_id = ?').run(person.id);
      failures.delete(person.email.toLowerCase());
      return openSession(person.id);
    },

    async login(email, password) {
      const key = String(email ?? '').trim().toLowerCase().slice(0, 200);
      for (const [k, v] of failures) if (v.until < Date.now()) failures.delete(k);
      const entry = failures.get(key) ?? { count: 0, until: Date.now() + LOCK_MS };
      if (entry.count >= MAX_FAILURES) {
        throw new AppError(429, 'Demasiadas tentativas. Tente novamente daqui a 15 minutos.');
      }
      entry.count++; // conta antes de verificar, para que pedidos simultâneos não contornem o limite
      failures.set(key, entry);
      const person = db.prepare('SELECT * FROM people WHERE email = ?').get(key);
      const ok = await verifyPassword(String(password ?? '').slice(0, 200), person?.password_hash ?? (await decoy));
      if (!ok || !person?.password_hash || !hub.isActive(person)) {
        throw new AppError(401, 'Email ou palavra-passe incorretos.');
      }
      failures.delete(key);
      return openSession(person.id);
    },

    logout: (token) => db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha(token)),

    /** Pessoa autenticada, ou null. Quem saiu do departamento perde o acesso de imediato. */
    personFor(token) {
      if (!token) return null;
      const p = db.prepare(`SELECT p.* FROM sessions s JOIN people p ON p.id = s.person_id
        WHERE s.token_hash = ? AND s.expires_at > ?`).get(sha(token), Date.now());
      return p && hub.isActive(p) ? p : null;
    },
  };
}

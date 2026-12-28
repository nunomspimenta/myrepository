// Cria a primeira pessoa com perfil de gestão, ou uma nova ligação de acesso se já existir.
import { openDb } from '../server/db.js';
import { createHub } from '../server/hub.js';
import { createAuth } from '../server/auth.js';

const [name, email, startDate] = process.argv.slice(2);
if (!name || !email || !startDate) {
  console.error('Uso: npm run setup -- "Nome Apelido" email@empresa.pt AAAA-MM-DD   (data de admissão)');
  process.exit(1);
}
const db = openDb();
const hub = createHub(db);
try {
  const existing = hub.listPeople().find((p) => p.email === email.toLowerCase());
  if (existing && (existing.role !== 'manager' || !existing.active)) throw new Error('Essa pessoa já existe, mas não tem perfil de gestão ativo.');
  const id = existing?.id ?? hub.savePerson(null, null, { name, email, startDate, role: 'manager' });
  const base = process.env.PUBLIC_URL || `http://localhost:${process.env.PORT || 3000}`;
  console.log(`Abra esta ligação para definir a palavra-passe (válida durante 7 dias):\n${base}/#/convite/${createAuth(db, hub).createInvite(id)}`);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}

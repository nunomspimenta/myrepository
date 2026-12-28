// Arranca a aplicação com uma equipa fictícia, numa base de dados à parte (data/demo.db).
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';
import { createHub } from '../server/hub.js';
import { hashPassword } from '../server/auth.js';
import { seedDemo } from '../server/demo-data.js';

const PASSWORD = 'demonstracao';
const db = openDb('data/demo.db');
const hub = createHub(db);
if (!hub.listPeople().length) seedDemo(db, hub, await hashPassword(PASSWORD));
const port = Number(process.env.PORT || 3000);
createApp(db).listen(port, '127.0.0.1', () => console.log(`Demonstração em http://localhost:${port}
Entre com ana@exemplo.pt (gestão) ou bruno@exemplo.pt (equipa). Palavra-passe: ${PASSWORD}`));

// Versão local: a mesma aplicação, sem servidor. Não tem palavras-passe porque os dados estão no computador de quem a usa.
import { start } from '../public/app.js';
import { h, act, toast, useLocal, field } from '../public/ui.js';
import { createHub, AppError } from '../server/hub.js';
import { createBudget } from '../server/budget.js';
import { hubRoutes, budgetRoutes, checkAccess } from '../server/routes.js';
import { seedDemo } from '../server/demo-data.js';
import { openLocalDb } from './sqlite.js';

const store = await openLocalDb();
const hub = createHub(store.db);
const routes = new Map([...hubRoutes(hub), ...budgetRoutes(createBudget(store.db, hub))].map(([m, p, access, fn]) => [`${m} ${p}`, { access, fn }]));
const PERSON = 'hub-pessoa';

useLocal(async (path, body) => {
  const url = new URL(`/api${path}`, 'http://local');
  store.sync();
  if (url.pathname === '/api/logout') { sessionStorage.removeItem(PERSON); return {}; }
  const id = Number(sessionStorage.getItem(PERSON));
  const me = id ? store.db.prepare('SELECT * FROM people WHERE id = ?').get(id) : null;
  if (!me || !hub.isActive(me)) throw Object.assign(new Error('Escolha quem vai usar a aplicação.'), { status: 401 });
  const route = routes.get(`${body === undefined ? 'GET' : 'POST'} ${url.pathname}`);
  if (!route) throw new Error('Não encontrado.');
  checkAccess(route.access, me);
  let result;
  try { result = route.fn({ me, body, query: url.searchParams }); } catch (e) {
    if (e instanceof AppError) throw e;
    console.error(e);
    throw new Error('Ocorreu um erro. Tente novamente.');
  }
  if (body !== undefined) store.save();
  return url.pathname === '/api/me' ? { ...result, local: true } : result ?? {};
});

const enter = (id) => { sessionStorage.setItem(PERSON, id); return start(); };

function download() {
  const link = h('a', { href: URL.createObjectURL(new Blob([store.file()])), download: `hub-departamento-${hub.today()}.db` });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}
const openFile = h('input', { type: 'file', accept: '.db', hidden: true, onchange: async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file || (hub.listPeople().length && !confirm('Os dados atuais deste browser serão substituídos pelos da cópia. Continuar?'))) return;
  try { store.load(new Uint8Array(await file.arrayBuffer())); toast('Cópia aberta.'); start(); } catch (err) { console.error(err); toast('Este ficheiro não é uma cópia válida do hub.', true); }
} });

function entry() {
  store.sync();
  const people = hub.listPeople().filter((p) => p.active);
  const openButton = h('button', { type: 'button', onclick: () => openFile.click() }, 'Abrir cópia');
  if (people.length) {
    return h('div', null, h('h2', null, 'Quem é?'),
      h('div', { class: 'people-list' }, people.map((p) => h('button', { type: 'button', onclick: () => enter(p.id) }, p.name, h('small', { class: 'muted' }, p.role === 'manager' ? 'Gestão' : 'Equipa')))),
      h('button', { type: 'button', onclick: download }, 'Guardar cópia dos dados'), openButton,
      h('button', { type: 'button', class: 'danger', onclick: () => { if (confirm('Apagar todos os dados guardados neste browser? Esta ação não pode ser anulada.')) { store.clear(); start(); } } }, 'Apagar tudo e recomeçar'), openFile);
  }
  const name = h('input', { required: true, maxlength: 100 }), email = h('input', { type: 'email', required: true }), startDate = h('input', { type: 'date', required: true });
  const create = h('button', { class: 'primary' }, 'Começar');
  return h('div', null, h('form', { onsubmit: (e) => { e.preventDefault(); act(create, async () => {
    const id = hub.savePerson(null, null, { name: name.value, email: email.value, startDate: startDate.value, role: 'manager' });
    store.save();
    await enter(id);
  }); } }, h('p', null, 'Indique os seus dados. Fica com o perfil de gestão e pode depois adicionar a equipa.'),
  field('Nome', name), field('Email', email), field('Data de admissão', startDate), create),
  h('button', { type: 'button', onclick: (e) => act(e.target, async () => { seedDemo(store.db, hub); store.save(); await start(); }) }, 'Experimentar com dados fictícios'), openButton, openFile);
}

start({ entry });

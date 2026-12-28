import { h, api, toast, act, field } from './ui.js';
import { homePage, todayPage } from './home.js';
import { calendarPage } from './calendar.js';
import { leavePage } from './leave.js';
import { officePage } from './office.js';
import { adminPage, hubAdminPage } from './admin.js';
import { budgetPages } from './budget.js';
import { profilePage } from './profile.js';

// As aplicações do hub, cada uma com as suas páginas. Para acrescentar uma, basta juntá-la a esta lista.
const APPS = [
  {
    id: 'equipa', name: 'Férias e escritório', text: 'Marcar férias, registar as idas ao escritório e ver a ocupação da equipa.',
    pages: [
      { path: 'hoje', name: 'Hoje', page: todayPage },
      { path: 'calendario', name: 'Calendário', page: calendarPage },
      { path: 'ferias', name: 'As minhas férias', page: leavePage },
      { path: 'escritorio', name: 'As minhas idas ao escritório', page: officePage },
      { path: 'gestao', name: 'Gestão', page: adminPage, allowed: (p) => p.role === 'manager' },
    ],
  },
  {
    id: 'budget', name: 'Gestão de budget', text: 'Acompanhar o orçamento, as CIs, os projetos e as ordens de compra.',
    allowed: (p) => p.budgetRole !== 'none', pages: budgetPages,
  },
];
// Páginas comuns a todas as aplicações
const COMMON = [
  { path: 'perfil', name: 'O meu perfil', page: profilePage },
  { path: 'administracao', name: 'Pessoas e acessos', page: hubAdminPage, allowed: (p) => p.role === 'manager' },
];
const allowed = (x) => !x.allowed || x.allowed(me);
const appsFor = () => APPS.filter(allowed).map((a) => ({ ...a, pages: a.pages.filter(allowed) }));

const root = document.getElementById('app');
let me = null;
let local = null; // só na versão local: { entry() } devolve o ecrã para escolher a pessoa
let renderId = 0;

function shell(app, page, content) {
  root.replaceChildren(...[
    h('header', { class: 'top' },
      h('a', { class: 'brand', href: '#/', title: 'Voltar à página inicial' }, h('img', { src: '/icon.svg', alt: '', width: 26, height: 26 }), 'Hub do Departamento'),
      app && h('strong', { class: 'app-name' }, app.name),
      h('div', { class: 'who' }, h('a', { href: '#/perfil', title: 'O meu perfil', 'aria-current': page?.path === 'perfil' ? 'page' : null }, me.name), h('button', { type: 'button', class: 'link', onclick: (e) => act(e.target, async () => { await api('/logout', {}); me = null; location.hash = '#/'; render(); }) }, local ? 'Mudar de pessoa' : 'Sair'))),
    app && h('nav', { 'aria-label': app.name }, h('a', { href: '#/' }, '‹ Aplicações'), app.pages.map((p) => h('a', { href: `#/${p.path}`, 'aria-current': p === page ? 'page' : null }, p.name))),
    h('main', null, content),
  ].filter(Boolean));
}

function authCard(title, text, form) {
  root.replaceChildren(h('main', { class: 'auth' }, h('div', { class: 'card' }, h('img', { src: '/icon.svg', alt: '', width: 40, height: 40 }), h('h1', null, title), h('p', { class: 'muted' }, text), form)));
}

function loginPage() {
  const email = h('input', { type: 'email', autocomplete: 'username', required: true });
  const password = h('input', { type: 'password', autocomplete: 'current-password', required: true });
  const button = h('button', { class: 'primary' }, 'Entrar');
  authCard('Hub do Departamento', 'Acesso reservado às pessoas do departamento.', h('form', {
    onsubmit: (e) => { e.preventDefault(); act(button, async () => { await api('/login', { email: email.value, password: password.value }); await start(); }); },
  }, field('Email', email), field('Palavra-passe', password), button, h('p', { class: 'muted small' }, 'Ainda não tem acesso, ou esqueceu-se da palavra-passe? Peça uma ligação de acesso à gestão do departamento.')));
  email.focus();
}

async function invitePage(token) {
  let info;
  try { info = await api('/invite/info', { token }); } catch (e) { return authCard('Convite inválido', e.message, h('a', { href: '#/' }, 'Ir para a página de entrada')); }
  const password = h('input', { type: 'password', autocomplete: 'new-password', minlength: 10, required: true });
  const again = h('input', { type: 'password', autocomplete: 'new-password', required: true });
  const button = h('button', { class: 'primary' }, 'Guardar e entrar');
  authCard(`Olá, ${info.name}`, `Defina a palavra-passe para entrar com ${info.email}.`, h('form', {
    onsubmit: (e) => {
      e.preventDefault();
      if (password.value !== again.value) return toast('As palavras-passe não são iguais.', true);
      act(button, async () => { await api('/invite/accept', { token, password: password.value }); history.replaceState(null, '', '#/'); await start(); });
    },
  }, h('input', { type: 'email', value: info.email, autocomplete: 'username', hidden: true }), field('Nova palavra-passe', password, 'Pelo menos 10 caracteres.'), field('Repita a palavra-passe', again), button));
}

async function render() {
  const id = ++renderId;
  const [path, query] = location.hash.replace(/^#\/?/, '').split('?');
  const [name, ...rest] = path.split('/');
  if (name === 'convite' && !local) return invitePage(rest[0]);
  if (!me) return local ? authCard('Hub do Departamento', 'Versão local: os dados ficam guardados apenas neste browser.', await local.entry()) : loginPage();
  const apps = appsFor();
  const find = (list) => list.find((p) => p.path === `${name}/${rest[0]}`) ?? list.find((p) => p.path === name);
  const app = apps.find((a) => find(a.pages));
  const page = find(app?.pages ?? COMMON.filter(allowed));
  const params = page?.path.includes('/') ? rest.slice(1) : rest;
  try {
    const content = await (page?.page ?? homePage)({ me, rest: params, query: new URLSearchParams(query), refresh: render, apps });
    if (id !== renderId) return; // entretanto o utilizador mudou de página
    const key = page?.path ?? '';
    const samePage = document.querySelector('main')?.dataset.page === key;
    const y = window.scrollY;
    shell(app, page, content);
    document.querySelector('main').dataset.page = key;
    document.title = page ? `${page.name} · ${app?.name ?? 'Hub do Departamento'}` : 'Hub do Departamento';
    window.scrollTo(0, samePage ? y : 0);
  } catch (e) {
    if (id !== renderId || !me) return;
    console.error(e);
    shell(app, page, h('div', { class: 'card' }, h('h1', null, 'Não foi possível abrir esta página'), h('p', null, e.message), h('button', { type: 'button', onclick: render }, 'Tentar novamente')));
  }
}

export async function start(localMode) {
  if (localMode) local = localMode;
  try { me = await api('/me'); } catch (e) { me = null; if (e.status !== 401) toast(e.message, true); }
  render();
}

window.addEventListener('hashchange', render);
window.addEventListener('session-ended', () => { if (me) { me = null; toast('A sua sessão terminou. Entre novamente.', true); render(); } });

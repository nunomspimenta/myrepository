import { h, api, toast, act, field } from './ui.js';
import { homePage } from './home.js';
import { calendarPage } from './calendar.js';
import { leavePage } from './leave.js';
import { officePage } from './office.js';
import { adminPage } from './admin.js';
import { profilePage } from './profile.js';

// As aplicações do hub. Para acrescentar uma, basta criar a página e juntá-la a esta lista.
export const APPS = [
  { path: 'calendario', name: 'Calendário da equipa', short: 'Calendário', text: 'Quem está de férias e no escritório em cada dia.', page: calendarPage },
  { path: 'ferias', name: 'As minhas férias', short: 'Férias', text: 'Marcar, alterar e ver o saldo.', page: leavePage },
  { path: 'escritorio', name: 'As minhas idas ao escritório', short: 'Escritório', text: 'Registar a semana e definir os dias habituais.', page: officePage },
  { path: 'gestao', name: 'Gestão do departamento', short: 'Gestão', text: 'Cobertura, pessoas, feriados e regras.', page: adminPage, manager: true },
];

const root = document.getElementById('app');
const PROFILE = { path: 'perfil', name: 'O meu perfil', page: profilePage };
let me = null;
let local = null; // só na versão local: { entry() } devolve o ecrã para escolher a pessoa
let renderId = 0;

function shell(active, content) {
  const link = (path, text) => h('a', { href: `#/${path}`, 'aria-current': active === path ? 'page' : null }, text);
  root.replaceChildren(
    h('header', { class: 'top' },
      h('a', { class: 'brand', href: '#/' }, h('img', { src: '/icon.svg', alt: '', width: 26, height: 26 }), 'Hub do Departamento'),
      h('nav', { 'aria-label': 'Principal' }, link('', 'Início'), APPS.filter((a) => !a.manager || me.role === 'manager').map((a) => link(a.path, a.short))),
      h('div', { class: 'who' }, h('a', { href: '#/perfil', title: 'O meu perfil', 'aria-current': active === 'perfil' ? 'page' : null }, me.name), h('button', { type: 'button', class: 'link', onclick: (e) => act(e.target, async () => { await api('/logout', {}); me = null; location.hash = '#/'; render(); }) }, local ? 'Mudar de pessoa' : 'Sair'))),
    h('main', null, content));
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
  const app = [...APPS, PROFILE].find((a) => a.path === name && (!a.manager || me.role === 'manager'));
  try {
    const content = await (app?.page ?? homePage)({ me, rest, query: new URLSearchParams(query), refresh: render, apps: APPS.filter((a) => !a.manager || me.role === 'manager') });
    if (id !== renderId) return; // entretanto o utilizador mudou de página
    const samePage = document.querySelector('main')?.dataset.page === name;
    const y = window.scrollY;
    shell(app?.path ?? '', content);
    document.querySelector('main').dataset.page = name;
    document.title = app ? `${app.name} · Hub do Departamento` : 'Hub do Departamento';
    window.scrollTo(0, samePage ? y : 0);
  } catch (e) {
    if (id !== renderId || !me) return;
    shell(name, h('div', { class: 'card' }, h('h1', null, 'Não foi possível abrir esta página'), h('p', null, e.message), h('button', { type: 'button', onclick: render }, 'Tentar novamente')));
  }
}

export async function start(localMode) {
  if (localMode) local = localMode;
  try { me = await api('/me'); } catch (e) { me = null; if (e.status !== 401) toast(e.message, true); }
  render();
}

window.addEventListener('hashchange', render);
window.addEventListener('session-ended', () => { if (me) { me = null; toast('A sua sessão terminou. Entre novamente.', true); render(); } });

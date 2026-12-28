/** Cria um elemento. O texto entra sempre como texto, nunca como HTML. */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k === 'vars') for (const [n, x] of Object.entries(v)) el.style.setProperty(n, x);
    else if (['value', 'checked', 'disabled', 'selected', 'required'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...children.flat(3).filter((c) => c !== null && c !== undefined && c !== false));
  return el;
}

let localHandler = null;
/** Na versão local, os pedidos são respondidos no próprio browser. */
export const useLocal = (handler) => { localHandler = handler; };

export async function api(path, body) {
  if (localHandler) return localHandler(path, body);
  let res;
  try {
    res = await fetch(`/api${path}`, body === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
  } catch {
    throw new Error('Sem ligação ao servidor. Verifique a rede e tente novamente.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== '/login' && path !== '/me') window.dispatchEvent(new Event('session-ended'));
  if (!res.ok) throw Object.assign(new Error(data.error ?? 'Ocorreu um erro. Tente novamente.'), { status: res.status });
  return data;
}

let toastTimer;
export function toast(message, isError = false) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.className = isError ? 'show error' : 'show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, isError ? 7000 : 4000);
}

/** Executa uma ação de um botão: evita cliques repetidos e mostra o erro, se houver. */
export async function act(button, fn) {
  if (button) button.disabled = true;
  try { await fn(); } catch (e) { toast(e.message, true); } finally { if (button) button.disabled = false; }
}

// ---------- Datas ----------
const DAY = 86400000;
export const addDays = (iso, n) => new Date(Date.parse(iso) + n * DAY).toISOString().slice(0, 10);
export const weekday = (iso) => new Date(iso).getUTCDay() || 7;
export const weekStart = (iso) => addDays(iso, 1 - weekday(iso));
export const eachDay = (a, b) => { const out = []; for (let d = a; d <= b; d = addDays(d, 1)) out.push(d); return out; };
export const monthStart = (y, m) => `${y}-${String(m).padStart(2, '0')}-01`;
export const monthEnd = (y, m) => addDays(m === 12 ? `${y + 1}-01-01` : monthStart(y, m + 1), -1);

const dateFmt = (o) => { const f = new Intl.DateTimeFormat('pt-PT', { timeZone: 'UTC', ...o }); return (iso) => f.format(new Date(iso)); };
export const fmtDay = dateFmt({ day: 'numeric', month: 'long' });
export const fmtLong = dateFmt({ weekday: 'long', day: 'numeric', month: 'long' });
export const fmtFull = dateFmt({ day: 'numeric', month: 'long', year: 'numeric' });
export const fmtShort = (iso) => `${iso.slice(8)}/${iso.slice(5, 7)}`;
export const fmtStamp = (s) => new Intl.DateTimeFormat('pt-PT', { timeZone: 'Europe/Lisbon', dateStyle: 'short', timeStyle: 'short' }).format(new Date(s));
export const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const WEEKDAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta'];
export const dayNames = (dates) => dates.map((d) => WEEKDAYS[weekday(d) - 1].slice(0, 3).toLowerCase()).join(', ') || 'nenhum dia';
export const num = (n) => String(n).replace('.', ',');
export const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many}`;

/** Frase sobre os dias transitados, ou null se já não interessam. */
export function carryText(carry, year, today) {
  if (!carry || carry.until < today) return null;
  if (!carry.confirmed) return `Dias de ${year - 1}: por confirmar pela gestão.`;
  if (!carry.left) return null;
  const provisional = !carry.manual && Number(today.slice(0, 4)) < year;
  return `${provisional ? 'Até ' : 'Mais '}${plural(carry.left, 'dia', 'dias')} de ${year - 1}, para usar até ${fmtDay(carry.until)}${provisional ? ' (provisório)' : ''}.`;
}

export const LEVEL_TEXT = { warn: 'Atenção', critical: 'Crítico' };

export const field = (label, control, hint) => h('label', { class: 'field' }, h('span', null, label), control, hint && h('small', null, hint));
export const pageHead = (title, sub, ...actions) => h('header', { class: 'page-head' }, h('div', null, h('h1', null, title), sub && h('p', null, sub)), h('div', { class: 'actions' }, actions));
export const stepper = (label, prev, next) => h('div', { class: 'stepper' },
  h('button', { type: 'button', 'aria-label': 'Anterior', onclick: prev, disabled: !prev }, '‹'), h('strong', null, label),
  h('button', { type: 'button', 'aria-label': 'Seguinte', onclick: next, disabled: !next }, '›'));
export const segmented = (label, options, current, onpick) => h('div', { class: 'segmented', role: 'group', 'aria-label': label },
  options.map(([key, text]) => h('button', { type: 'button', 'aria-pressed': String(key === current), onclick: () => onpick(key) }, text)));
export const nameList = (names, empty) => (names.length ? h('ul', { class: 'names' }, names.map((n) => h('li', null, n))) : h('p', { class: 'muted' }, empty));

// ---------- Valores ----------
const EUR = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
export const eur = (n) => EUR.format(n);
export const fmtDate = (iso) => (iso ? iso.split('-').reverse().join('/') : '–');

export const table = (heads, rows, empty, foot) => (rows.length
  ? h('div', { class: 'scroll' }, h('table', { class: 'data' }, h('thead', null, h('tr', null, heads.map((x) => (typeof x === 'string' ? h('th', { scope: 'col' }, x) : h('th', { scope: 'col', class: 'r' }, x[0]))))), h('tbody', null, rows), foot && h('tfoot', null, foot)))
  : h('p', { class: 'muted' }, empty));
export const bar = (value, level = '') => h('span', { class: `bar ${level}` }, h('i', { vars: { '--w': `${Math.max(0, Math.min(100, value))}%` } }));

/** Janela com um formulário. onsave só fecha a janela se não houver erro. */
export function formDialog(title, content, onsave, { saveLabel = 'Guardar', extra } = {}) {
  const save = h('button', { class: 'primary' }, saveLabel);
  const dialog = h('dialog', { onclose: () => dialog.remove() }, h('form', { onsubmit: (e) => {
    e.preventDefault();
    act(save, async () => { await onsave(); dialog.close(); });
  } }, h('h2', null, title), content, h('div', { class: 'actions' }, save, h('button', { type: 'button', onclick: () => dialog.close() }, 'Cancelar'))));
  if (extra) dialog.querySelector('form > .actions:last-child').append(extra(dialog));
  document.body.append(dialog);
  dialog.showModal();
}

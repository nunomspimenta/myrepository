import { h, api, act, toast, eur, num, plural, fmtDate, field, pageHead, stepper, segmented, table, bar, formDialog } from './ui.js';
import { downloadXlsx } from './xlsx.js';

const view = { year: null, from: '', to: '', search: '', tab: 'rubricas' };
const isLead = (me) => ['lead', 'manager'].includes(me.budgetRole);
const level = (pct) => (pct >= 100 ? 'critical' : pct >= 80 ? 'warn' : '');
const money = (n) => h('span', { class: n < 0 ? 'negative' : null }, eur(n));
const right = (...c) => h('td', { class: 'r' }, c);
const pctCell = (pct) => h('td', { class: 'pct' }, `${num(pct)}%`, bar(pct, level(pct)));
const stat = (title, value, note, pct) => h('div', { class: 'card' }, h('h2', null, title), h('p', { class: 'figure' }, value), pct !== undefined && bar(pct, level(pct)), note && h('p', { class: 'muted small' }, note));
const button = (label, onclick, cls) => h('button', { type: 'button', class: cls, onclick }, label);
const excel = (make) => button('Exportar Excel', () => downloadXlsx(...make()));

function years(ctx) {
  const now = Number(ctx.me.today.slice(0, 4));
  view.year ??= now;
  const set = (y) => (y >= now - 5 && y <= now + 2 ? () => { Object.assign(view, { year: y, from: '', to: '' }); ctx.refresh(); } : null);
  return stepper(String(view.year), set(view.year - 1), set(view.year + 1));
}

// ---------- Formulários ----------
const input = (value, props) => h('input', { value: value ?? '', ...props });
const amountInput = (value, props) => input(value, { type: 'number', step: '0.01', required: true, ...props });
const select = (items, value, empty, props) => h('select', props, empty !== undefined && h('option', { value: '' }, empty), items.map((x) => h('option', { value: x.id, selected: x.id === value }, x.label ?? x.name)));
const idOf = (el) => (el.value ? Number(el.value) : null);

/** Botão para eliminar dentro de uma janela de edição. */
const remover = (question, path, id, after) => (dialog) => h('button', { type: 'button', class: 'danger', onclick: (e) => {
  if (confirm(question)) act(e.target, async () => { await api(path, { id }); dialog.close(); toast('Eliminado.'); after(); });
} }, 'Eliminar');

async function orderDialog(ctx, order, preset = {}) {
  const refs = await api('/budget/refs');
  const o = order ?? { vatRate: 0.23, date: ctx.me.today, ...preset };
  const projects = refs.projects.map((p) => ({ ...p }));
  if (o.projectId && !projects.some((p) => p.id === o.projectId)) projects.push({ id: o.projectId, name: o.project });
  const f = {
    number: input(o.number, { required: true, maxlength: 50, placeholder: 'Número no SAP' }), date: input(o.date, { type: 'date', required: true, onchange: () => sync(true) }),
    description: input(o.description, { maxlength: 500 }), amount: amountInput(o.amount, { oninput: () => sync() }),
    vat: h('select', null, [[0.23, '23%'], [0.13, '13%'], [0.06, '6%'], [0, '0%']].map(([v, t]) => h('option', { value: v, selected: v === o.vatRate }, t))),
    line: h('select', { required: true, onchange: () => sync() }), ci: select(refs.cis.map((c) => ({ id: c.id, label: `${c.code}${c.description ? ` · ${c.description}` : ''}` })), o.ciId, 'Sem CI', { onchange: () => sync() }),
    project: select(projects, o.projectId, 'Sem projeto', { onchange: () => { const p = refs.projects.find((x) => x.id === idOf(f.project)); if (p?.ciId && !f.ci.value) { f.ci.value = p.ciId; sync(); } } }),
    supplier: select(refs.suppliers, o.supplierId, 'Sem fornecedor'),
  };
  const note = h('div', { class: 'note warn' });
  function fillLines(keep) {
    const year = Number(f.date.value.slice(0, 4));
    const items = refs.lines.filter((l) => l.year === year || l.id === keep);
    f.line.replaceChildren(h('option', { value: '' }, items.length ? 'Escolher rubrica' : `Sem rubricas em ${year}`), ...items.map((l) => h('option', { value: l.id, selected: l.id === keep }, l.year === year ? l.name : `${l.name} (${l.year})`)));
  }
  function sync(dateChanged) {
    if (dateChanged && f.date.value) fillLines(order?.lineId);
    const ci = refs.cis.find((c) => c.id === idOf(f.ci)), line = idOf(f.line), notes = [];
    if (ci && line && ci.lineIds.length && !ci.lineIds.includes(line)) notes.push(`Esta rubrica não faz parte da repartição da CI ${ci.code}. O valor não será descontado na rubrica.`);
    const left = ci && ci.left + (order?.ciId === ci.id ? order.amount : 0);
    if (ci && f.amount.valueAsNumber > left) notes.push(`O valor ultrapassa o disponível da CI ${ci.code} (${eur(left)}).`);
    note.hidden = !notes.length;
    note.replaceChildren(...notes.map((n) => h('p', null, n)));
  }
  fillLines(o.lineId);
  sync();
  formDialog(order ? `Ordem de compra ${order.number}` : 'Nova ordem de compra', [
    h('div', { class: 'pair' }, field('Nº OC (SAP)', f.number), field('Data', f.date), field('Valor com IVA (€)', f.amount), field('Taxa de IVA', f.vat)),
    field('Descrição', f.description), field('Projeto', f.project),
    h('div', { class: 'pair' }, field('Rubrica', f.line), field('CI associada', f.ci)), field('Fornecedor', f.supplier), note,
  ], async () => {
    await api('/budget/orders', { id: order?.id, number: f.number.value, date: f.date.value, description: f.description.value, amount: f.amount.valueAsNumber, vatRate: Number(f.vat.value), lineId: idOf(f.line), ciId: idOf(f.ci), projectId: idOf(f.project), supplierId: idOf(f.supplier) });
    toast('Ordem de compra guardada.');
    ctx.refresh();
  }, { extra: order && remover(`Eliminar a ordem de compra ${order.number}?`, '/budget/orders/delete', order.id, ctx.refresh) });
}

async function projectDialog(ctx, project) {
  const refs = await api('/budget/refs');
  const people = [...refs.people];
  if (project?.managerId && !people.some((p) => p.id === project.managerId)) people.push({ id: project.managerId, name: project.manager });
  const f = {
    name: input(project?.name, { required: true, maxlength: 200 }), description: input(project?.description, { maxlength: 500 }),
    activity: select(refs.activities.map((a) => ({ id: a.id, label: `${a.code} · ${a.name}` })), project?.activityId, 'Sem atividade'),
    manager: select(people, project?.managerId ?? ctx.me.id), ci: select(refs.cis.map((c) => ({ id: c.id, label: c.code })), project?.ciId, 'Sem CI'),
  };
  formDialog(project ? 'Editar projeto' : 'Novo projeto', [field('Nome', f.name), field('Descrição', f.description), field('Atividade', f.activity), isLead(ctx.me) && field('Responsável', f.manager), field('CI associada', f.ci)], async () => {
    const { id } = await api('/budget/projects', { id: project?.id, name: f.name.value, description: f.description.value, activityId: idOf(f.activity), managerId: idOf(f.manager), ciId: idOf(f.ci) });
    toast('Projeto guardado.');
    if (project) ctx.refresh(); else location.hash = `#/budget/projetos/${id}`;
  }, { extra: project && remover(`Eliminar o projeto "${project.name}"?`, '/budget/projects/delete', project.id, () => { location.hash = '#/budget/projetos'; }) });
}

async function ciDialog(ctx, ci) {
  const refs = await api('/budget/refs');
  const f = {
    code: input(ci?.code ?? `${view.year}-`, { required: true, pattern: '\\d{4}-\\d{3}-[A-Z]+', title: 'Formato: 2026-001-BC', oninput: () => sync() }), description: input(ci?.description, { maxlength: 500 }),
    total: amountInput(ci?.total, { min: 0.01, oninput: () => sync() }), approved: input(ci?.approvedOn, { type: 'date' }),
  };
  const rows = h('div'), note = h('p', { class: 'muted' });
  const parts = () => [...rows.children].map((r) => ({ lineId: idOf(r.children[0]), amount: r.children[1].valueAsNumber })).filter((x) => x.lineId || x.amount);
  function addRow(part) {
    const year = Number(f.code.value.slice(0, 4));
    const r = h('div', { class: 'split-line' }, select(refs.lines.filter((l) => l.year === year && !l.extra || l.id === part?.lineId), part?.lineId, 'Escolher rubrica', { required: true, 'aria-label': 'Rubrica' }),
      amountInput(part?.amount, { min: 0, 'aria-label': 'Valor', oninput: () => sync() }), h('button', { type: 'button', 'aria-label': 'Retirar rubrica', onclick: () => { r.remove(); sync(); } }, '×'));
    rows.append(r);
    sync();
  }
  function sync() {
    const sum = parts().reduce((n, x) => n + (x.amount || 0), 0), total = f.total.valueAsNumber || 0, off = Math.abs(sum - total) > 0.005;
    note.textContent = `Repartido: ${eur(sum)} de ${eur(total)}.${off ? ' A repartição não totaliza o valor da CI.' : ''}`;
    note.className = off && total ? 'note warn' : 'muted';
  }
  (ci?.lines ?? []).forEach(addRow);
  sync();
  formDialog(ci ? `CI ${ci.code}` : 'Nova CI', [
    h('div', { class: 'pair' }, field('Designação', f.code, 'Formato: 2026-001-BC'), field('Data de aprovação', f.approved)), field('Descrição', f.description), field('Valor total (€)', f.total),
    h('h3', null, 'Repartição por rubrica'), rows, h('p', null, button('Adicionar rubrica', () => addRow())), note,
  ], async () => {
    const { id } = await api('/budget/cis', { id: ci?.id, code: f.code.value, description: f.description.value, total: f.total.valueAsNumber, approvedOn: f.approved.value || null, lines: parts() });
    toast('CI guardada.');
    if (ci) ctx.refresh(); else location.hash = `#/budget/cis/${id}`;
  }, { extra: ci && remover(`Eliminar a CI ${ci.code}?`, '/budget/cis/delete', ci.id, () => { location.hash = '#/budget/cis'; }) });
}

// ---------- Tabelas ----------
function ordersTable(ctx, list, { hide = [], empty = 'Sem ordens de compra.', total = true } = {}) {
  const cols = [
    ['number', 'Nº OC', (o) => h('td', { class: 'nowrap' }, o.canEdit ? h('button', { type: 'button', class: 'link', title: 'Editar', onclick: (e) => act(e.target, () => orderDialog(ctx, o)) }, o.number) : o.number)],
    ['description', 'Descrição', (o) => h('td', null, o.description || '–')],
    ['project', 'Projeto', (o) => h('td', null, o.canOpenProject ? h('a', { href: `#/budget/projetos/${o.projectId}` }, o.project) : o.project ?? '–')],
    ['supplier', 'Fornecedor', (o) => h('td', null, o.supplier ?? '–')],
    ['line', 'Rubrica', (o) => h('td', null, o.line)],
    ['ci', 'CI', (o) => h('td', { class: 'nowrap' }, o.ci ? h('a', { href: `#/budget/cis/${o.ciId}` }, o.ci) : 'Sem CI')],
    ['date', 'Data', (o) => h('td', null, fmtDate(o.date))],
  ].filter(([k]) => !hide.includes(k));
  return table([...cols.map((c) => c[1]), ['Valor c/ IVA']], list.map((o) => h('tr', null, cols.map((c) => c[2](o)), right(money(o.amount)))), empty,
    total && h('tr', null, h('td', { colspan: cols.length }, 'Total'), right(money(list.reduce((n, o) => n + o.amount, 0)))));
}
const orderRows = (list) => [{ bold: ['Nº OC', 'Descrição', 'Fornecedor', 'Projeto', 'Rubrica', 'CI', 'Data', 'Valor (c/ IVA)'] },
  ...list.map((o) => [o.number, o.description, o.supplier, o.project, o.line, o.ci, fmtDate(o.date), o.amount]), { bold: ['Total', '', '', '', '', '', '', list.reduce((n, o) => n + o.amount, 0)] }];

const noBudget = (ctx) => h('section', { class: 'card' }, h('h2', null, `Ainda não há rubricas em ${view.year}`), ctx.me.budgetRole === 'manager'
  ? [h('p', { class: 'muted' }, 'Crie as rubricas do ano, ou comece com uma cópia das do ano anterior.'), h('div', { class: 'actions' }, copyButton(ctx), h('a', { class: 'button', href: '#/budget/configuracao' }, 'Abrir configuração'))]
  : h('p', { class: 'muted' }, 'O manager ainda não definiu o orçamento deste ano.'));
const copyButton = (ctx) => h('button', { type: 'button', onclick: (e) => act(e.target, async () => { const { copied } = await api('/budget/lines/copy', { year: view.year }); toast(`${plural(copied, 'rubrica copiada', 'rubricas copiadas')}. Reveja os valores.`); ctx.refresh(); }) }, `Copiar rubricas de ${view.year - 1}`);

// ---------- Páginas ----------
async function summary(ctx) {
  const nav = years(ctx), d = await api(`/budget/overview?year=${view.year}`), t = d.total;
  return [
    pageHead('Resumo do budget', null, button('Nova OC', (e) => act(e.target, () => orderDialog(ctx)), 'primary'), nav),
    !d.lines.length && noBudget(ctx),
    h('section', { class: 'stats' }, stat('Orçamento global', eur(t.amount)), stat('Consumido ou cativo', eur(t.used), `${num(t.pct)}% utilizado`, t.pct), stat('Disponível', money(t.left)),
      stat(isLead(ctx.me) ? 'Projetos' : 'Os meus projetos', String(d.projects), plural(d.cis, `CI em ${view.year}`, `CIs em ${view.year}`))),
    d.lines.length > 0 && h('section', { class: 'card' }, h('h2', null, 'Estado por rubrica'), table(['Rubrica', ['Orçamento'], ['Consumido ou cativo'], ['Disponível'], 'Utilizado'],
      d.lines.map((l) => h('tr', null, h('td', null, l.name), right(eur(l.amount)), right(eur(l.used)), right(money(l.left)), pctCell(l.pct)))),
    isLead(ctx.me) && h('p', null, h('a', { href: '#/budget/orcamento' }, 'Ver o orçamento completo'))),
    h('section', { class: 'card' }, h('h2', null, 'Últimas ordens de compra'), ordersTable(ctx, d.orders, { hide: ['description', 'supplier'], empty: `Sem ordens de compra em ${view.year}.`, total: false }), h('p', null, h('a', { href: '#/budget/ordens' }, 'Ver todas'))),
  ];
}

const period = (ctx) => ['from', 'to'].map((k) => field(k === 'from' ? 'De' : 'Até', input(view[k], { type: 'date', onchange: (e) => { view[k] = e.target.value; ctx.refresh(); } })));
const clear = (ctx) => (view.from || view.to || view.search) && button('Limpar', () => { Object.assign(view, { from: '', to: '', search: '' }); ctx.refresh(); });

async function budget(ctx) {
  const nav = years(ctx), d = await api(`/budget/lines?year=${view.year}&from=${view.from}&to=${view.to}`), t = d.total;
  const cells = (l) => [right(eur(l.amount)), right(eur(l.ci)), right(eur(l.direct)), right(eur(l.used)), right(money(l.left)), pctCell(l.pct)];
  return [
    pageHead('Orçamento por rubrica', null, excel(() => [`orcamento-${view.year}`, 'Orçamento por rubrica', [
      { bold: ['Rubrica', 'Orçamento', 'CIs alocadas', 'OC sem CI', 'Consumido ou cativo', 'Disponível', '% utilizado'] },
      ...d.lines.map((l) => [l.name, l.extra ? 'Extra budget' : l.amount, l.ci, l.direct, l.used, l.extra ? '' : l.left, l.extra ? '' : `${num(l.pct)}%`]),
      { bold: ['Total', t.amount, t.ci, t.direct, t.used, t.left, `${num(t.pct)}%`] }]]), nav),
    !d.lines.length ? noBudget(ctx) : [
      h('div', { class: 'filters' }, period(ctx), clear(ctx)),
      (view.from || view.to) && h('p', { class: 'muted' }, 'O período filtra as ordens de compra sem CI. As CIs contam sempre pelo valor total.'),
      h('section', { class: 'card' }, table(['Rubrica', ['Orçamento'], ['CIs alocadas'], ['OC sem CI'], ['Consumido ou cativo'], ['Disponível'], 'Utilizado'],
        d.lines.map((l) => h('tr', null, h('td', null, l.name, l.extra && ' ', l.extra && h('span', { class: 'tag' }, 'Extra')), l.extra ? [right('–'), right(eur(l.ci)), right(eur(l.direct)), right(eur(l.used)), right('–'), h('td', null, '–')] : cells(l))), '',
        h('tr', null, h('td', null, 'Total sem extra budget'), cells(t)))),
      h('p', { class: 'muted small' }, 'As ordens de compra com CI já estão cobertas pelo valor da CI e não são somadas outra vez.')],
  ];
}

async function projects(ctx) {
  if (ctx.rest[0]) return projectDetail(ctx, Number(ctx.rest[0]));
  const list = await api('/budget/projects');
  return [
    pageHead('Projetos', isLead(ctx.me) ? null : 'Vê apenas os projetos de que é responsável.', button('Novo projeto', (e) => act(e.target, () => projectDialog(ctx)), 'primary')),
    h('section', { class: 'card' }, table(['Projeto', 'Atividade', 'Responsável', 'CI', ['Nº de OC'], ['Total das OC']], list.map((p) => h('tr', null,
      h('td', null, h('a', { href: `#/budget/projetos/${p.id}` }, p.name), p.description && h('div', { class: 'muted small' }, p.description)), h('td', null, p.activity ?? '–'), h('td', null, p.manager ?? '–'),
      h('td', { class: 'nowrap' }, p.ci ?? 'Sem CI'), right(String(p.orders)), right(money(p.used)))), 'Ainda não há projetos.')),
  ];
}
const back = (path, label) => h('a', { class: 'back', href: `#/budget/${path}` }, `‹ ${label}`);
const splitCard = (c) => h('section', { class: 'card' }, h('h2', null, `Repartição da CI ${c.code}`), table(['Rubrica', ['Valor']], c.lines.map((l) => h('tr', null, h('td', null, l.name), right(eur(l.amount)))), 'Sem repartição por rubrica.',
  h('tr', null, h('td', null, 'Valor da CI'), right(eur(c.total)))));

async function projectDetail(ctx, id) {
  const p = await api(`/budget/project?id=${id}`), c = p.ciDetail;
  return [
    back('projetos', 'Projetos'),
    pageHead(p.name, [p.activity, p.manager && `Responsável: ${p.manager}`, p.description].filter(Boolean).join(' · '),
      excel(() => [`projeto-${p.name}`, p.name, [{ bold: ['Projeto', p.name] }, ['Atividade', p.activity ?? '–'], ['CI', p.ci ?? '–'], ...(c ? [['Valor da CI', c.total]] : []), [], ...orderRows(p.orders)]]),
      button('Editar', (e) => act(e.target, () => projectDialog(ctx, p))), button('Nova OC', (e) => act(e.target, () => orderDialog(ctx, null, { projectId: p.id, ciId: p.ciId })), 'primary')),
    h('section', { class: 'stats' }, stat('Total das OC do projeto', eur(p.used)), c && [stat(`Valor da CI ${c.code}`, eur(c.total)), stat('Disponível na CI', money(c.left), `${num(c.pct)}% utilizado por todos os projetos da CI`, c.pct)]),
    h('section', { class: 'card' }, h('h2', null, 'Ordens de compra'), ordersTable(ctx, p.orders, { hide: ['project'], empty: 'Este projeto ainda não tem ordens de compra.' })),
    c && splitCard(c),
  ];
}

async function cis(ctx) {
  if (ctx.rest[0]) return ciDetail(ctx, Number(ctx.rest[0]));
  const nav = years(ctx), list = await api(`/budget/cis?year=${view.year}`), sum = (k) => list.reduce((n, c) => n + c[k], 0);
  return [
    pageHead('CIs', null, button('Nova CI', (e) => act(e.target, () => ciDialog(ctx)), 'primary'), nav),
    list.length > 0 && h('section', { class: 'stats' }, stat('Valor total', eur(sum('total')), plural(list.length, 'CI', 'CIs')), stat('Consumido', eur(sum('used')), null, (sum('used') / sum('total')) * 100), stat('Disponível', money(sum('left')))),
    h('section', { class: 'card' }, table(['CI', 'Descrição', 'Aprovada em', ['Valor total'], ['Consumido'], ['Disponível'], 'Utilizado'], list.map((c) => h('tr', null, h('td', { class: 'nowrap' }, h('a', { href: `#/budget/cis/${c.id}` }, c.code)),
      h('td', null, c.description || '–'), h('td', null, fmtDate(c.approvedOn)), right(eur(c.total)), right(eur(c.used)), right(money(c.left)), pctCell(c.pct))), `Sem CIs em ${view.year}.`)),
  ];
}
async function ciDetail(ctx, id) {
  const c = await api(`/budget/ci?id=${id}`);
  return [
    back('cis', 'CIs'),
    pageHead(`CI ${c.code}`, [c.description, c.approvedOn && `Aprovada em ${fmtDate(c.approvedOn)}`].filter(Boolean).join(' · '),
      excel(() => [`ci-${c.code}`, c.code, [{ bold: ['CI', c.code] }, ['Descrição', c.description || '–'], ['Aprovada em', fmtDate(c.approvedOn)], ['Valor total', c.total], ['Consumido', c.used], ['Disponível', c.left], [],
        { bold: ['Repartição por rubrica', 'Valor'] }, ...c.lines.map((l) => [l.name, l.amount]), [], ...orderRows(c.orders)]]),
      c.canEdit && button('Editar', () => ciDialog(ctx, c)), button('Nova OC', (e) => act(e.target, () => orderDialog(ctx, null, { ciId: c.id })), 'primary')),
    h('section', { class: 'stats' }, stat('Valor total', eur(c.total)), stat('Consumido', eur(c.used), `${num(c.pct)}% utilizado`, c.pct), stat('Disponível', money(c.left))),
    h('div', { class: 'grid two' }, splitCard(c), h('section', { class: 'card' }, h('h2', null, 'Projetos associados'), table(['Projeto', 'Responsável'], c.projects.map((p) => h('tr', null, h('td', null, p.canOpen ? h('a', { href: `#/budget/projetos/${p.id}` }, p.name) : p.name), h('td', null, p.manager ?? '–'))), 'Sem projetos associados.'))),
    h('section', { class: 'card' }, h('h2', null, 'Ordens de compra'), ordersTable(ctx, c.orders, { hide: ['ci'], empty: 'Esta CI ainda não tem ordens de compra.' })),
  ];
}

async function orders(ctx) {
  const nav = years(ctx);
  const list = await api(`/budget/orders?from=${view.from || `${view.year}-01-01`}&to=${view.to || `${view.year}-12-31`}`);
  const shown = () => { const q = view.search.trim().toLowerCase(); return q ? list.filter((o) => [o.number, o.description, o.project, o.supplier, o.line, o.ci].some((v) => v?.toLowerCase().includes(q))) : list; };
  const box = h('section', { class: 'card' });
  const draw = () => box.replaceChildren(ordersTable(ctx, shown(), { empty: 'Sem resultados.' }));
  draw();
  return [
    pageHead('Ordens de compra', null, excel(() => [`ordens-de-compra-${view.year}`, 'Ordens de compra', orderRows(shown())]), button('Nova OC', (e) => act(e.target, () => orderDialog(ctx)), 'primary'), nav),
    h('div', { class: 'filters' }, field('Pesquisar', input(view.search, { type: 'search', placeholder: 'Nº, projeto, fornecedor, rubrica ou CI', oninput: (e) => { view.search = e.target.value; draw(); } })), period(ctx), clear(ctx)),
    box,
  ];
}

const CONFIG = [['rubricas', 'Rubricas'], ['atividades', 'Atividades'], ['fornecedores', 'Fornecedores']];
async function config(ctx) {
  const nav = years(ctx), refs = await api('/budget/refs');
  const tab = CONFIG.some(([k]) => k === ctx.rest[0]) ? ctx.rest[0] : 'rubricas';
  const done = (text) => { toast(text); ctx.refresh(); };
  const edit = (label, open) => h('td', { class: 'r' }, h('button', { type: 'button', 'aria-label': `Editar ${label}`, onclick: open }, 'Editar'));
  const card = (title, add, ...content) => h('section', { class: 'card' }, h('div', { class: 'row' }, h('h2', null, title), button('Adicionar', add, 'primary')), content);
  const lineDialog = (l) => {
    const name = input(l?.name, { required: true }), description = input(l?.description), amount = amountInput(l?.amount, { min: 0 });
    const extra = h('input', { type: 'checkbox', checked: l?.extra, onchange: () => { amount.disabled = extra.checked; } });
    amount.disabled = !!l?.extra;
    formDialog(l ? 'Editar rubrica' : `Nova rubrica de ${view.year}`, [field('Nome', name), field('Descrição', description), field('Orçamento (€)', amount), h('div', { class: 'checks' }, h('label', null, extra, 'Extra budget, sem valor definido à partida'))], async () => {
      await api('/budget/lines', { id: l?.id, year: view.year, name: name.value, description: description.value, amount: amount.valueAsNumber || 0, extra: extra.checked });
      done('Rubrica guardada.');
    });
  };
  const activityDialog = (a) => {
    const code = input(a?.code, { required: true, placeholder: 'ACT-001' }), name = input(a?.name, { required: true }), department = input(a?.department);
    formDialog(a ? 'Editar atividade' : 'Nova atividade', [field('Código', code), field('Nome', name), field('Departamento', department)], async () => { await api('/budget/activities', { id: a?.id, code: code.value, name: name.value, department: department.value }); done('Atividade guardada.'); });
  };
  const supplierDialog = (s) => {
    const name = input(s?.name, { required: true }), nif = input(s?.nif, { maxlength: 20 });
    formDialog(s ? 'Editar fornecedor' : 'Novo fornecedor', [field('Nome', name), field('NIF', nif)], async () => { await api('/budget/suppliers', { id: s?.id, name: name.value, nif: nif.value }); done('Fornecedor guardado.'); });
  };
  const lines = refs.lines.filter((l) => l.year === view.year);
  const body = {
    rubricas: () => card(`Rubricas de ${view.year}`, () => lineDialog(), !lines.length && h('p', null, copyButton(ctx)), table(['Rubrica', 'Descrição', ['Orçamento'], ''], lines.map((l) => h('tr', null, h('td', null, l.name), h('td', null, l.description || '–'), right(l.extra ? 'Extra budget' : eur(l.amount)), edit(l.name, () => lineDialog(l)))),
      `Sem rubricas em ${view.year}.`, h('tr', null, h('td', { colspan: 2 }, 'Total'), right(eur(lines.reduce((n, l) => n + l.amount, 0))), h('td')))),
    atividades: () => card('Atividades', () => activityDialog(), table(['Código', 'Nome', 'Departamento', ['Projetos'], ''], refs.activities.map((a) => h('tr', null, h('td', null, a.code), h('td', null, a.name), h('td', null, a.department || '–'), right(String(a.projects)), edit(a.name, () => activityDialog(a)))), 'Sem atividades.')),
    fornecedores: () => card('Fornecedores', () => supplierDialog(), table(['Nome', 'NIF', ''], refs.suppliers.map((s) => h('tr', null, h('td', null, s.name), h('td', null, s.nif || '–'), edit(s.name, () => supplierDialog(s)))), 'Sem fornecedores.')),
  }[tab]();
  return [pageHead('Configuração do budget', null, tab === 'rubricas' && nav), segmented('Secções', CONFIG, tab, (k) => { location.hash = `#/budget/configuracao/${k}`; }), body];
}

export const budgetPages = [
  { path: 'budget', name: 'Resumo', page: summary },
  { path: 'budget/orcamento', name: 'Orçamento', page: budget, allowed: isLead },
  { path: 'budget/projetos', name: 'Projetos', page: projects },
  { path: 'budget/cis', name: 'CIs', page: cis },
  { path: 'budget/ordens', name: 'Ordens de compra', page: orders },
  { path: 'budget/configuracao', name: 'Configuração', page: config, allowed: (me) => me.budgetRole === 'manager' },
];

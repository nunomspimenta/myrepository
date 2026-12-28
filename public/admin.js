import { h, api, act, toast, field, pageHead, segmented, stepper, MONTHS, WEEKDAYS, addDays, weekday, fmtFull, fmtDay, fmtShort, fmtStamp, num, dayNames, plural, table, bar } from './ui.js';

const TABS = [['cobertura', 'Cobertura'], ['escritorio', 'Escritório'], ['feriados', 'Feriados'], ['regras', 'Regras']];
const BUDGET_ROLES = { none: 'Sem acesso', project: 'Gestor de projeto', lead: 'Team leader', manager: 'Manager' };
const view = { year: null };

export async function adminPage(ctx) {
  const tab = TABS.some(([k]) => k === ctx.rest[0]) ? ctx.rest[0] : 'cobertura';
  const thisYear = Number(ctx.me.today.slice(0, 4));
  view.year ??= thisYear;
  const y = view.year;
  const go = (n) => (n >= thisYear - 1 && n <= thisYear + 2 ? () => { view.year = n; ctx.refresh(); } : null);
  const years = stepper(String(y), go(y - 1), go(y + 1));
  const body = await { cobertura: coverage, escritorio: office, feriados: holidays, regras: rules }[tab](ctx, y);
  return [
    pageHead('Gestão de férias e escritório', null, ['cobertura', 'feriados'].includes(tab) && years),
    segmented('Secções da gestão', TABS, tab, (k) => { location.hash = `#/gestao/${k}`; }),
    body,
  ];
}

function carryDialog(p, year, refresh) {
  const c = p.balances[0].carry;
  const days = h('input', { type: 'number', min: 0, max: 60, step: 1, value: c.manual ? c.total : '' });
  const save = h('button', { class: 'primary' }, 'Guardar');
  const dialog = h('dialog', { onclose: () => dialog.remove() }, h('form', { onsubmit: (e) => {
    e.preventDefault();
    act(save, async () => {
      await api('/admin/carryover', { id: p.id, year, days: days.value === '' ? null : Number(days.value) });
      dialog.close();
      toast('Dias transitados guardados.');
      refresh();
    });
  } }, h('h2', null, `${p.name}: férias de ${year - 1} por gozar`),
  field('Dias que transitam', days, `Podem ser usados até ${fmtFull(c.until)}. Deixe vazio para a aplicação calcular, quando tiver o ano anterior completo.`),
  h('div', { class: 'actions' }, save, h('button', { type: 'button', onclick: () => dialog.close() }, 'Cancelar'))));
  document.body.append(dialog);
  dialog.showModal();
}

export async function hubAdminPage(ctx) {
  const tab = ctx.rest[0] === 'historico' ? 'historico' : 'pessoas';
  return [
    pageHead('Pessoas e acessos', 'As contas servem para todas as aplicações do hub.'),
    segmented('Secções', [['pessoas', 'Pessoas'], ['historico', 'Histórico']], tab, (k) => { location.hash = `#/administracao/${k}`; }),
    await (tab === 'historico' ? history : people)(ctx),
  ];
}

async function coverage({ me, refresh }, y) {
  const m = await api(`/admin/monitor?year=${y}`);
  const r = me.rules;
  const left = (p, t) => { const b = p.balances.find((x) => x.type === t); return b.total || b.used || b.declared ? `${num(b.used)} / ${num(b.total)}${b.unit === 'h' ? 'h' : ''}${b.declared ? ' *' : ''}` : '–'; };
  const carryCell = (p) => {
    const c = p.balances[0].carry;
    if (!c) return '–';
    const text = c.confirmed ? `${c.used} / ${c.total}` : 'Por confirmar';
    return h('button', { type: 'button', class: 'link', 'aria-label': `${p.name}, dias de ${y - 1}: ${text}. Alterar`, onclick: () => carryDialog(p, y, refresh) }, text);
  };
  return [
    h('section', { class: 'card' }, h('h2', null, `Semanas com menos de ${num(r.warnPct)}% a trabalhar`),
      table(['Semana', 'Mínimo a trabalhar', 'Dias'], m.problemWeeks.map((w) => h('tr', null,
        h('td', null, h('a', { href: `#/calendario?mes=${w.days[0].date.slice(0, 7)}&dia=${w.days[0].date}` }, `${fmtDay(w.week)} a ${fmtDay(addDays(w.week, 4))}`)),
        h('td', null, h('span', { class: `tag ${w.days.some((d) => d.level === 'critical') ? 'critical' : 'warn'}` }, `${num(w.lowest)}%`)),
        h('td', null, w.days.map((d) => h('span', { class: `chip ${d.level}`, title: `${d.away} de ${d.team} pessoas de férias` }, `${WEEKDAYS[weekday(d.date) - 1].slice(0, 3)} ${fmtShort(d.date)}: ${Math.round(d.workingPct)}%`))))), `Nenhuma semana de ${y} desce abaixo do limite.`)),
    h('section', { class: 'card' }, h('h2', null, 'Férias por mês'),
      table(['Mês', 'Dias de ausência', '', 'Mínimo a trabalhar', 'Dias de atenção', 'Dias críticos'], m.months.map((x) => h('tr', null, h('td', null, MONTHS[x.month - 1]), h('td', { class: 'n' }, String(x.absences)),
        h('td', { class: 'wide' }, bar((x.absences / Math.max(1, ...m.months.map((z) => z.absences))) * 100)), h('td', { class: 'n' }, `${num(x.lowest)}%`), h('td', { class: 'n' }, String(x.warn)), h('td', { class: 'n' }, String(x.critical)))))),
    h('section', { class: 'card' }, h('h2', null, `Saldos de ${y}`), h('p', { class: 'muted' }, `Marcado / total de cada pessoa. Escolha o valor na coluna "De ${y - 1}" para indicar os dias que transitaram. O asterisco (*) assinala os valores indicados pela própria pessoa no perfil.`),
      table(['Pessoa', `De ${y - 1}`, 'Férias', 'Tolerância', 'Motivos Particulares', 'Antiguidade', 'Férias por marcar'], m.people.map((p) => h('tr', null, h('td', null, p.name), h('td', { class: 'n' }, carryCell(p)),
        ['vacation', 'tolerance', 'personal', 'seniority'].map((t) => h('td', { class: 'n' }, left(p, t))), h('td', { class: 'n' }, num(p.balances[0].left)))))),
  ];
}

async function office({ me }) {
  const m = await api(`/admin/monitor?year=${me.today.slice(0, 4)}`);
  const missing = m.people.filter((p) => p.overdue || !p.hasSchedule);
  const rows = (list, name) => list.map((x) => h('tr', null, h('td', null, name(x)), h('td', { class: 'n' }, num(x.people)), h('td', { class: 'n' }, `${x.pct}%`), h('td', { class: 'wide' }, bar(x.pct))));
  return [
    h('p', { class: 'muted' }, 'Últimas 8 semanas e semana atual. Nas semanas por registar contam os dias habituais.'),
    h('div', { class: 'grid two' },
      h('section', { class: 'card' }, h('h2', null, 'Média por dia da semana'), table(['Dia', 'Pessoas', '%', ''], rows(m.officeByWeekday, (x) => WEEKDAYS[x.weekday - 1]))),
      h('section', { class: 'card' }, h('h2', null, 'Média por semana'), table(['Semana de', 'Pessoas', '%', ''], rows(m.officeByWeek, (x) => fmtDay(x.week))))),
    h('section', { class: 'card' }, h('h2', null, 'Registos em falta'), table(['Pessoa', 'Situação'], missing.map((p) => h('tr', null, h('td', null, p.name),
      h('td', null, [!p.hasSchedule && 'sem dias habituais definidos', p.overdue && `${plural(p.overdue, 'semana', 'semanas')} por registar ou rever`].filter(Boolean).join(' · ')))), 'Está tudo em dia.')),
    h('section', { class: 'card' }, h('h2', null, 'Alterações aos dias habituais'), table(['Semana de', 'Pessoa', 'Habitual', 'Registado', 'Justificação'], m.deviations.map((d) => h('tr', null,
      h('td', null, fmtDay(d.week)), h('td', null, d.name), h('td', null, dayNames(d.expected)), h('td', null, dayNames(d.office)), h('td', null, d.justification || h('em', null, 'Por justificar')))), 'Sem alterações neste período.')),
  ];
}

function inviteDialog(name, token) {
  const link = `${location.origin}/#/convite/${token}`;
  const input = h('input', { type: 'text', readonly: true, value: link, 'aria-label': 'Ligação de acesso', onfocus: (e) => e.target.select() });
  const dialog = h('dialog', { onclose: () => dialog.remove() }, h('h2', null, `Ligação de acesso para ${name}`),
    h('p', null, 'Envie esta ligação à pessoa, em privado, para que defina a palavra-passe. É válida durante 7 dias, só funciona uma vez e não volta a ser mostrada.'), input,
    h('div', { class: 'actions' }, h('button', { type: 'button', class: 'primary', onclick: async () => {
      try { await navigator.clipboard.writeText(link); toast('Ligação copiada.'); } catch { input.select(); toast('Copie a ligação selecionada com Ctrl+C.'); }
    } }, 'Copiar ligação'), h('button', { type: 'button', onclick: () => dialog.close() }, 'Fechar')));
  document.body.append(dialog);
  dialog.showModal();
}

function personDialog(p, refresh, local) {
  const f = {
    name: h('input', { required: true, maxlength: 100, value: p?.name ?? '' }),
    email: h('input', { type: 'email', required: true, value: p?.email ?? '' }),
    role: h('select', null, h('option', { value: 'member' }, 'Equipa'), h('option', { value: 'manager', selected: p?.role === 'manager' }, 'Gestão')),
    budgetRole: h('select', null, Object.entries(BUDGET_ROLES).map(([v, t]) => h('option', { value: v, selected: v === (p?.budgetRole ?? 'none') }, t))),
    startDate: h('input', { type: 'date', required: true, value: p?.startDate ?? '' }),
    endDate: h('input', { type: 'date', value: p?.endDate ?? '' }),
    seniority: h('select', null, [['', 'Automático, pela data de admissão'], ['1', 'Tem direito'], ['0', 'Não tem direito']].map(([v, t]) => h('option', { value: v, selected: v === String(p?.seniorityOverride ?? '') }, t))),
  };
  const save = h('button', { class: 'primary' }, 'Guardar');
  const dialog = h('dialog', { onclose: () => dialog.remove() }, h('form', { onsubmit: (e) => {
    e.preventDefault();
    act(save, async () => {
      const body = { name: f.name.value, email: f.email.value, role: f.role.value, budgetRole: f.budgetRole.value, startDate: f.startDate.value, endDate: f.endDate.value || null, seniorityOverride: f.seniority.value === '' ? null : Number(f.seniority.value) };
      const res = await api(p ? '/admin/people/update' : '/admin/people', p ? { id: p.id, ...body } : body);
      dialog.close();
      refresh();
      if (p || local) toast('Dados guardados.'); else inviteDialog(body.name, res.invite);
    });
  } }, h('h2', null, p ? p.name : 'Adicionar pessoa'), field('Nome', f.name), field('Email', f.email), field('Férias e escritório', f.role, 'A gestão vê a monitorização e altera pessoas, feriados e regras.'), field('Gestão de budget', f.budgetRole, 'Os gestores de projeto veem apenas os seus projetos. Só o manager altera rubricas, atividades e fornecedores.'),
  h('div', { class: 'pair' }, field('Data de admissão', f.startDate), field('Data de saída', f.endDate, 'Último dia. Depois perde o acesso.')), field('Dias de antiguidade', f.seniority),
  h('div', { class: 'actions' }, save, h('button', { type: 'button', onclick: () => dialog.close() }, 'Cancelar'))));
  document.body.append(dialog);
  dialog.showModal();
}

async function people({ me, refresh }) {
  const list = await api('/admin/people');
  return h('section', { class: 'card' }, h('div', { class: 'row' }, h('h2', null, `${plural(list.filter((p) => p.active).length, 'pessoa ativa', 'pessoas ativas')}`), h('button', { type: 'button', class: 'primary', onclick: () => personDialog(null, refresh, me.local) }, 'Adicionar pessoa')),
    table(['Nome', 'Email', 'Férias e escritório', 'Budget', 'Admissão', 'Acesso', ''], list.map((p) => h('tr', { class: p.active ? null : 'faded' }, h('td', null, p.name), h('td', null, p.email), h('td', null, p.role === 'manager' ? 'Gestão' : 'Equipa'), h('td', null, BUDGET_ROLES[p.budgetRole]), h('td', null, fmtFull(p.startDate)),
      h('td', null, p.active ? (me.local || p.hasAccess ? 'Ativo' : 'Por ativar') : p.endDate ? `Saiu a ${fmtFull(p.endDate)}` : 'Ainda não entrou'),
      h('td', { class: 'actions' }, h('button', { type: 'button', onclick: () => personDialog(p, refresh, me.local) }, 'Editar'), p.active && !me.local && h('button', { type: 'button', onclick: (e) => act(e.target, async () => inviteDialog(p.name, (await api('/admin/people/invite', { id: p.id })).invite)) }, p.hasAccess ? 'Repor palavra-passe' : 'Nova ligação'))))));
}

async function holidays({ refresh }, y) {
  const list = await api(`/admin/holidays?year=${y}`);
  const date = h('input', { type: 'date', required: true, min: `${y}-01-01`, max: `${y}-12-31` }), name = h('input', { required: true, maxlength: 80 });
  const add = h('button', { class: 'primary' }, 'Adicionar');
  return h('div', { class: 'split' }, h('section', { class: 'card' }, h('h2', null, `Feriados de ${y}`), table(['Data', 'Feriado', ''], list.map((x) => h('tr', null, h('td', null, `${fmtFull(x.date)}`), h('td', null, x.name),
    h('td', { class: 'actions' }, h('button', { type: 'button', 'aria-label': `Remover ${x.name}`, onclick: (e) => act(e.target, async () => { await api('/admin/holidays/remove', { date: x.date }); toast(`${x.name} removido.`); refresh(); }) }, 'Remover')))), 'Sem feriados.')),
  h('div', { class: 'side' }, h('section', { class: 'card' }, h('h2', null, 'Adicionar feriado'), h('p', { class: 'muted' }, 'Os feriados nacionais já estão incluídos. Adicione aqui o feriado municipal, o Carnaval ou outros dias em que não se trabalha.'),
    h('form', { onsubmit: (e) => { e.preventDefault(); act(add, async () => {
      const res = await api('/admin/holidays', { date: date.value, name: name.value });
      toast(res.refunded.length ? `Feriado adicionado. Ausência nesse dia devolvida a: ${res.refunded.join(', ')}.` : 'Feriado adicionado.');
      refresh();
    }); } }, field('Data', date), field('Nome', name), h('p', { class: 'muted small' }, 'Se alguém tiver férias nesse dia, a marcação é retirada e o dia volta ao saldo.'), add))));
}

const RULES = [
  ['vacationDays', 'Dias de férias base', 'por ano'], ['toleranceDays', 'Dias de tolerância', 'por ano'], ['personalHours', 'Horas de Motivos Particulares', 'por ano'], ['hoursPerDay', 'Horas de um dia completo', ''],
  ['seniorityYears', 'Anos de casa para a antiguidade', ''], ['seniorityDays', 'Dias adicionais de antiguidade', 'por ano'],
  ['admissionDaysPerMonth', 'Férias no ano de admissão', 'dias por mês completo de trabalho'], ['admissionMaxDays', 'Máximo no ano de admissão', 'dias'],
  ['carryoverMonth', 'Mês limite para usar férias do ano anterior', '4 = até ao fim de abril; 0 = não transitam.'],
  ['warnPct', 'Limite de atenção (%)', 'Assinala os dias com menos pessoas a trabalhar do que isto.'], ['criticalPct', 'Limite crítico (%)', 'Mínimo de pessoas a trabalhar em qualquer altura.'], ['minOfficeDays', 'Mínimo de dias habituais no escritório', 'por semana'],
];
async function rules({ me }) {
  const inputs = RULES.map(([k, label, hint]) => [k, h('input', { type: 'number', required: true, min: 0, step: k === 'hoursPerDay' ? 0.5 : 1, value: me.rules[k] }), label, hint]);
  const save = h('button', { class: 'primary' }, 'Guardar regras');
  return h('section', { class: 'card narrow' }, h('h2', null, 'Regras do departamento'), h('p', { class: 'muted' }, 'As alterações aplicam-se de imediato a todas as pessoas e a todos os anos.'),
    h('form', { onsubmit: (e) => { e.preventDefault(); act(save, async () => { me.rules = await api('/admin/rules', Object.fromEntries(inputs.map(([k, i]) => [k, i.valueAsNumber]))); toast('Regras guardadas.'); }); } },
      h('div', { class: 'pair' }, inputs.map(([, input, label, hint]) => field(label, input, hint || null))), save));
}

async function history() {
  const box = h('tbody');
  const more = h('button', { type: 'button', onclick: (e) => act(e.target, load) }, 'Mostrar mais');
  let last;
  async function load() {
    const list = await api(`/admin/audit${last ? `?before=${last}` : ''}`);
    box.append(...list.map((a) => h('tr', null, h('td', { class: 'nowrap' }, fmtStamp(a.at)), h('td', null, a.actor ?? 'Sistema'), h('td', null, a.action), h('td', null, a.detail))));
    last = list.at(-1)?.id;
    more.hidden = list.length < 100;
  }
  await load();
  return h('section', { class: 'card' }, h('h2', null, 'Histórico de alterações'), h('div', { class: 'scroll' }, h('table', { class: 'data' }, h('thead', null, h('tr', null, ['Quando', 'Quem', 'O quê', 'Detalhe'].map((x) => h('th', { scope: 'col' }, x)))), box)), more);
}

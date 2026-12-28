import { h, api, act, toast, MONTHS, addDays, eachDay, weekday, monthStart, monthEnd, fmtFull, fmtShort, fmtDay, num, plural, carryText, stepper, pageHead, field, LEVEL_TEXT } from './ui.js';
import { levelLegend } from './calendar.js';

const view = { year: null, from: null, to: null, type: 'vacation', hours: null };
const amount = (n, unit) => (unit === 'h' ? `${num(n)}h` : plural(n, 'dia', 'dias'));

export async function leavePage({ me, query, refresh }) {
  const thisYear = Number(me.today.slice(0, 4));
  const asked = query.get('dia');
  if (/^\d{4}-\d{2}-\d{2}$/.test(asked ?? '')) {
    Object.assign(view, { year: Number(asked.slice(0, 4)), from: asked, to: asked });
    history.replaceState(null, '', '#/ferias');
  }
  view.year ??= thisYear;
  const y = view.year;
  const [mine, cal] = await Promise.all([api(`/leave?year=${y}`), api(`/calendar?from=${y}-01-01&to=${y}-12-31`)]);
  const booked = new Map(mine.days.map((d) => [d.date, d]));
  const days = new Map(cal.days.map((d) => [d.date, d]));
  const inactive = cal.people.find((p) => p.id === me.id)?.cells ?? {};
  const label = Object.fromEntries(mine.balances.map((b) => [b.type, b.label]));
  const go = (n) => (n >= thisYear - 1 && n <= thisYear + 2 ? () => { Object.assign(view, { year: n, from: null, to: null }); refresh(); } : null);

  const panel = h('aside', { class: 'card panel', 'aria-live': 'polite' });
  const buttons = new Map();

  function pick(date, extend) {
    if (view.from && view.from === view.to && (date > view.from || extend)) [view.from, view.to] = [view.from, date].sort();
    else view.from = view.to = date;
    update();
  }

  function update() {
    for (const [d, b] of buttons) b.setAttribute('aria-pressed', String(!!view.from && d >= view.from && d <= view.to));
    const range = view.from ? eachDay(view.from, view.to) : [];
    const work = range.filter((d) => days.get(d) && !days.get(d).weekend && !days.get(d).holiday && !inactive[d]?.inactive);
    const taken = work.filter((d) => booked.has(d));
    const holidays = range.filter((d) => days.get(d)?.holiday && weekday(d) < 6);

    const dateInput = (key, value) => h('input', { type: 'date', value: value ?? '', min: `${y}-01-01`, max: `${y}-12-31`, onchange: (e) => {
      const v = e.target.value;
      if (!v || !days.has(v)) return toast(`Escolha uma data de ${y}.`, true);
      if (key === 'from') { view.from = v; if (!view.to || view.to < v) view.to = v; } else { view.to = v; if (!view.from || view.from > v) view.from = v; }
      update();
    } });
    const type = h('select', { onchange: (e) => { view.type = e.target.value; view.hours = null; update(); } },
      mine.balances.filter((b) => b.total || b.used).map((b) => h('option', { value: b.type, selected: b.type === view.type }, `${b.label} (${num(Math.max(0, b.left))}${b.unit === 'h' ? 'h' : ''} por marcar${b.carry?.left && b.carry.until >= me.today ? ` + ${b.carry.left} de ${y - 1}` : ''})`)));

    // Efeito desta marcação na cobertura da equipa
    const r = cal.rules;
    const risky = view.type === 'personal' && view.hours ? [] : work.map((date) => {
      const d = days.get(date);
      const already = booked.get(date) && booked.get(date).hours === null;
      const pct = ((d.team - d.away - (already ? 0 : 1)) / d.team) * 100;
      return { date, pct, level: pct < r.criticalPct ? 'critical' : pct < r.warnPct ? 'warn' : 'ok' };
    }).filter((d) => d.level !== 'ok');

    const save = h('button', { type: 'button', class: 'primary', disabled: !work.length, onclick: (e) => act(e.target, async () => {
      await api('/leave', { dates: work, type: view.type, ...(view.type === 'personal' && view.hours && { hours: view.hours }) });
      toast(`${plural(work.length, 'dia marcado', 'dias marcados')}.`);
      view.from = view.to = null;
      refresh();
    }) }, !work.length ? 'Marcar' : taken.length === work.length ? `Alterar ${plural(work.length, 'dia', 'dias')}` : `Marcar ${plural(work.length, 'dia', 'dias')}`);

    panel.replaceChildren(
      h('h2', null, 'Marcar ou alterar'),
      h('p', { class: 'muted' }, 'Escolha o primeiro e o último dia no calendário, ou indique as datas aqui.'),
      h('div', { class: 'pair' }, field('De', dateInput('from', view.from)), field('Até', dateInput('to', view.to))),
      field('Tipo', type),
      ...(view.type === 'personal' ? [field('Horas por dia', h('select', { onchange: (e) => { view.hours = Number(e.target.value) || null; update(); } },
        h('option', { value: '' }, `Dia completo (${num(r.hoursPerDay)}h)`),
        Array.from({ length: Math.ceil(r.hoursPerDay * 2) - 1 }, (_, i) => (i + 1) / 2).map((n) => h('option', { value: n, selected: n === view.hours }, `${num(n)}h`))), 'Parte do dia não conta como ausência da equipa.')] : []),
      ...(range.length ? [h('p', null, `${plural(work.length, 'dia útil', 'dias úteis')}${taken.length ? `, dos quais ${taken.length} já ${taken.length === 1 ? 'marcado' : 'marcados'}` : ''}.${holidays.length ? ` Feriados não contam: ${holidays.map((d) => `${fmtShort(d)} ${days.get(d).holiday}`).join(', ')}.` : ''}`)] : []),
      ...(risky.length ? [h('div', { class: `note ${risky.some((d) => d.level === 'critical') ? 'critical' : 'warn'}` },
        h('strong', null, 'Cobertura da equipa reduzida'), h('p', null, 'Pode marcar na mesma, mas fale com a equipa sobre estes dias:'),
        h('ul', null, risky.slice(0, 8).map((d) => h('li', null, `${fmtShort(d.date)}: ${Math.round(d.pct)}% a trabalhar (${LEVEL_TEXT[d.level].toLowerCase()})`)), risky.length > 8 && h('li', null, `e mais ${risky.length - 8}`)))] : []),
      h('div', { class: 'actions' }, save,
        taken.length > 0 && h('button', { type: 'button', class: 'danger', onclick: (e) => act(e.target, async () => {
          await api('/leave/cancel', { dates: taken });
          toast(`${plural(taken.length, 'dia desmarcado', 'dias desmarcados')}.`);
          view.from = view.to = null;
          refresh();
        }) }, `Desmarcar ${plural(taken.length, 'dia', 'dias')}`)));
  }

  const month = (m) => {
    const first = monthStart(y, m), last = monthEnd(y, m);
    return h('section', { class: 'mini' }, h('h3', null, MONTHS[m - 1]), h('div', { class: 'mini-grid' },
      ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'].map((d) => h('span', { class: 'wd', 'aria-hidden': 'true' }, d)),
      Array.from({ length: weekday(first) - 1 }, () => h('span')),
      eachDay(first, last).map((date) => {
        const d = days.get(date), b = booked.get(date);
        if (d.weekend || d.holiday || inactive[date]?.inactive) return h('span', { class: d.holiday ? 'holiday' : 'weekend', title: d.holiday }, String(Number(date.slice(8))));
        const text = `${fmtFull(date)}${b ? `, ${label[b.type]}${b.hours ? ` ${num(b.hours)}h` : ''}` : ''}, ${num(d.awayPct)}% da equipa de férias`;
        const btn = h('button', { type: 'button', class: `${d.level}${b ? ` booked ${b.type}${b.hours ? ' partial' : ''}` : ''}${date === me.today ? ' today' : ''}`, title: text, 'aria-label': text, 'aria-pressed': 'false', onclick: (e) => pick(date, e.shiftKey) }, String(Number(date.slice(8))));
        buttons.set(date, btn);
        return btn;
      })));
  };

  // Períodos seguidos do mesmo tipo (fins de semana e feriados pelo meio não os separam)
  const periods = [];
  for (const d of mine.days) {
    const last = periods.at(-1);
    const joined = last && last.type === d.type && last.hours === d.hours &&
      eachDay(addDays(last.to, 1), d.date).slice(0, -1).every((x) => days.get(x)?.weekend || days.get(x)?.holiday);
    if (joined) { last.to = d.date; last.n++; } else periods.push({ ...d, from: d.date, to: d.date, n: 1 });
  }

  const content = [
    pageHead('As minhas férias', 'Marque e altere os seus dias sempre que precisar; mais ninguém o pode fazer por si. A marcação oficial continua a ser feita no sistema da empresa.', h('a', { class: 'button', href: '#/perfil' }, 'Dias a que tenho direito'), stepper(String(y), go(y - 1), go(y + 1))),
    h('section', { class: 'balances' }, mine.balances.map((b) => h('div', { class: 'card balance' },
      h('h2', null, h('i', { class: `key ${b.type}` }), b.label),
      b.total || b.used ? [
        h('p', { class: 'figure' }, num(b.left), b.unit === 'h' && 'h', h('small', null, 'por marcar')),
        h('p', { class: 'muted small' }, `Marcado: ${num(b.used)} de ${amount(b.total, b.unit)}`),
        b.type === 'vacation' && carryText(b.carry, y, me.today) && h('p', { class: 'small' }, carryText(b.carry, y, me.today)),
        b.type === 'seniority' && b.eligibleFrom > `${y}-01-01` && h('p', { class: 'muted small' }, `Disponíveis a partir de ${fmtFull(b.eligibleFrom)}`),
      ] : h('p', { class: 'muted small' }, b.eligibleFrom ? `Disponíveis a partir de ${fmtFull(b.eligibleFrom)}.` : 'Não aplicável.')))),
    h('div', { class: 'legend' }, levelLegend(cal.rules)),
    h('div', { class: 'split' }, h('div', { class: 'months' }, MONTHS.map((_, i) => month(i + 1))),
      h('div', { class: 'side' }, panel, h('section', { class: 'card' }, h('h2', null, `Marcações de ${y}`), periods.length ? h('ul', { class: 'periods' }, periods.map((p) => h('li', null,
        h('button', { type: 'button', class: 'link', onclick: () => { Object.assign(view, { from: p.from, to: p.to, type: p.type, hours: p.hours }); update(); } }, p.from === p.to ? fmtDay(p.from) : `${fmtDay(p.from)} a ${fmtDay(p.to)}`),
        h('span', { class: 'muted small' }, `${label[p.type]} · ${p.hours ? `${num(p.hours)}h por dia` : plural(p.n, 'dia', 'dias')}`)))) : h('p', { class: 'muted' }, 'Ainda não tem dias marcados.')))),
  ];
  if (!mine.balances.some((b) => b.type === view.type && (b.total || b.used))) view.type = 'vacation';
  update();
  return content;
}

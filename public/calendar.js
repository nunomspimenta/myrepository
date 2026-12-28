import { h, api, MONTHS, monthStart, monthEnd, weekday, fmtLong, fmtShort, num, stepper, segmented, pageHead, nameList, LEVEL_TEXT } from './ui.js';

const view = { mode: 'month', layer: 'both', year: null, month: null, day: null };
const WD = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
const TYPE = { vacation: 'Férias', tolerance: 'Tolerância', personal: 'Motivos Particulares', seniority: 'Antiguidade' };

const levelMark = (level) => level !== 'ok' && h('span', { class: `mark ${level}`, 'aria-hidden': 'true' }, level === 'critical' ? '!!' : '!');
export const dayLabel = (d) => `${fmtLong(d.date)}${d.holiday ? `, feriado: ${d.holiday}` : d.weekend ? '' : `: ${d.away} de férias (${num(d.awayPct)}%), ${num(d.workingPct)}% a trabalhar, ${d.office} no escritório (${num(d.officePct)}%)${d.level !== 'ok' ? `. ${LEVEL_TEXT[d.level]}` : ''}`}`;

export const levelLegend = (r) => [
  h('span', null, h('i', { class: 'key warn' }, '!'), `Menos de ${num(r.warnPct)}% a trabalhar`),
  h('span', null, h('i', { class: 'key critical' }, '!!'), `Menos de ${num(r.criticalPct)}% a trabalhar`),
  h('span', null, h('i', { class: 'key holiday' }), 'Feriado'),
];

export async function calendarPage({ me, query, refresh }) {
  const thisYear = Number(me.today.slice(0, 4));
  if (query.get('mes')) {
    const [y, m] = query.get('mes').split('-').map(Number);
    if (y && m) Object.assign(view, { mode: 'month', year: y, month: m, day: query.get('dia') });
    history.replaceState(null, '', '#/calendario');
  }
  view.year ??= thisYear;
  view.month ??= Number(me.today.slice(5, 7));
  const set = (change) => { Object.assign(view, change); refresh(); };
  const inRange = (y) => y >= thisYear - 1 && y <= thisYear + 2;

  const modes = segmented('Vista', [['month', 'Mês'], ['year', 'Ano']], view.mode, (mode) => set({ mode }));
  if (view.mode === 'year') {
    const data = await api(`/calendar?from=${view.year}-01-01&to=${view.year}-12-31`);
    const y = view.year;
    return [
      pageHead('Calendário da equipa', 'O número em cada dia indica quantas pessoas estão de férias. Escolha um dia para ver o mês.', modes,
        stepper(String(y), inRange(y - 1) ? () => set({ year: y - 1 }) : null, inRange(y + 1) ? () => set({ year: y + 1 }) : null)),
      h('div', { class: 'legend' }, levelLegend(data.rules)),
      h('div', { class: 'card scroll' }, h('table', { class: 'year' }, h('tbody', null, MONTHS.map((name, i) => h('tr', null, h('th', { scope: 'row' }, name),
        data.days.filter((d) => Number(d.date.slice(5, 7)) === i + 1).map((d) => h('td', null, h('button', {
          type: 'button', class: `yday ${d.holiday ? 'holiday' : d.weekend ? 'weekend' : d.level}${d.away ? ' some' : ''}${d.date === me.today ? ' today' : ''}`,
          title: dayLabel(d), 'aria-label': dayLabel(d), onclick: () => set({ mode: 'month', month: i + 1, day: d.date }),
        }, h('small', null, String(Number(d.date.slice(8)))), d.away ? String(d.away) : '')))))))),
    ];
  }

  const from = monthStart(view.year, view.month), to = monthEnd(view.year, view.month);
  const data = await api(`/calendar?from=${from}&to=${to}`);
  const move = (n) => {
    const m = view.month + n;
    const next = m < 1 ? { year: view.year - 1, month: 12 } : m > 12 ? { year: view.year + 1, month: 1 } : { month: m };
    return inRange(next.year ?? view.year) ? () => set({ ...next, day: null }) : null;
  };
  const showLeave = view.layer !== 'office', showOffice = view.layer !== 'leave';
  if (!view.day || view.day < from || view.day > to) {
    view.day = me.today >= from && me.today <= to ? me.today : (data.days.find((d) => d.level === 'critical') ?? data.days.find((d) => d.level === 'warn') ?? data.days.find((d) => !d.weekend && !d.holiday)).date;
  }
  const people = [...data.people].sort((a, b) => (b.id === me.id) - (a.id === me.id));
  const off = (d) => (d.holiday ? ' holiday' : d.weekend ? ' weekend' : '');
  const dayClass = (d) => `${off(d)}${d.date === me.today ? ' today' : ''}`;

  const detail = h('section', { class: 'card', 'aria-live': 'polite' });
  function pickDay(date) {
    view.day = date;
    const d = data.days.find((x) => x.date === date);
    const names = (test) => data.people.filter((p) => test(p.cells[date] ?? {})).map((p) => p.name);
    const withType = data.people.filter((p) => p.cells[date]?.leave).map((p) => {
      const c = p.cells[date];
      const extra = [c.type && TYPE[c.type], c.leave === 'partial' && (c.hours ? `${num(c.hours)}h` : 'parte do dia')].filter(Boolean).join(', ');
      return extra ? `${p.name} (${extra})` : p.name;
    });
    detail.replaceChildren(
      h('h2', null, fmtLong(date), levelMark(d.level), d.level !== 'ok' && h('span', { class: `tag ${d.level}` }, `${num(d.workingPct)}% a trabalhar`)),
      ...(d.holiday ? [h('p', null, `Feriado: ${d.holiday}.`)] : d.weekend ? [h('p', null, 'Fim de semana.')] : [h('div', { class: 'grid two' },
        h('div', null, h('h3', null, `De férias: ${d.away} (${num(d.awayPct)}%)`), nameList(withType, 'Ninguém.')),
        h('div', null, h('h3', null, `No escritório: ${d.office} (${num(d.officePct)}%)`),
          nameList([...names((c) => c.office === 'registered'), ...names((c) => c.office === 'expected').map((n) => `${n} (previsto)`)], 'Ninguém.')))]));
    for (const b of document.querySelectorAll('.dayhead')) b.setAttribute('aria-pressed', String(b.dataset.day === date));
  }

  const totals = (label, key, unit = '', level) => h('tr', { class: 'totals' }, h('th', { scope: 'row' }, label), data.days.map((d) =>
    h('td', { class: `${dayClass(d)}${level ? ` ${d.level}` : ''}` }, d.weekend || d.holiday ? '' : `${Math.round(d[key])}${unit}`)));

  function cell(p, d) {
    const c = p.cells[d.date] ?? {};
    const leave = showLeave && c.leave, office = showOffice && c.office;
    const text = c.inactive ? 'Fora do departamento' : [leave && (c.type ? TYPE[c.type] : 'Férias') + (c.leave === 'partial' ? ` (${c.hours ? `${num(c.hours)}h` : 'parte do dia'})` : ''), office && (c.office === 'registered' ? 'No escritório' : 'Previsto no escritório')].filter(Boolean).join(' · ');
    const inner = [leave && h('span', { class: `leave ${c.leave}` }), office && h('span', { class: `office ${c.office}` }), text && h('span', { class: 'sr' }, text)];
    const own = p.id === me.id && !d.weekend && !d.holiday && !c.inactive;
    return h('td', { class: `cell${dayClass(d)}${c.inactive ? ' inactive' : ''}`, title: text ? `${p.name}: ${text}` : null },
      own ? h('a', { href: `#/ferias?dia=${d.date}`, 'aria-label': `${fmtShort(d.date)}: ${text || 'sem marcação'}. Alterar as minhas férias` }, inner) : inner);
  }

  const table = h('table', { class: 'month' },
    h('thead', null, h('tr', null, h('th', { scope: 'col' }, 'Equipa'), data.days.map((d) => h('th', { scope: 'col', class: `${dayClass(d)}${showLeave ? ` ${d.level}` : ''}` },
      h('button', { type: 'button', class: 'dayhead', 'data-day': d.date, title: dayLabel(d), 'aria-label': dayLabel(d), 'aria-pressed': 'false', onclick: () => pickDay(d.date) },
        h('small', null, WD[weekday(d.date) - 1]), String(Number(d.date.slice(8)))))))),
    h('tbody', null,
      showLeave && [totals('De férias', 'away', '', true), totals('% de férias', 'awayPct', '%', true)],
      showOffice && [totals('No escritório', 'office'), totals('% no escritório', 'officePct', '%')]),
    h('tbody', null, people.map((p) => h('tr', { class: p.id === me.id ? 'me' : null }, h('th', { scope: 'row' }, p.name, p.id === me.id && h('small', null, ' (eu)')), data.days.map((d) => cell(p, d))))));

  queueMicrotask(() => pickDay(view.day));
  setTimeout(() => {
    const scroller = table.parentElement, head = table.querySelector(`[data-day="${view.day}"]`);
    if (head && scroller.scrollWidth > scroller.clientWidth) scroller.scrollLeft = head.parentElement.offsetLeft - scroller.clientWidth / 2;
    for (const b of table.querySelectorAll('.dayhead')) b.setAttribute('aria-pressed', String(b.dataset.day === view.day));
  });
  return [
    pageHead('Calendário da equipa', null,
      segmented('Mostrar', [['both', 'Tudo'], ['leave', 'Férias'], ['office', 'Escritório']], view.layer, (layer) => set({ layer })), modes,
      stepper(`${MONTHS[view.month - 1]} ${view.year}`, move(-1), move(1))),
    h('div', { class: 'legend' },
      showLeave && [h('span', null, h('i', { class: 'key leave' }), 'Férias'), h('span', null, h('i', { class: 'key leave partial' }), 'Parte do dia')],
      showOffice && [h('span', null, h('i', { class: 'office registered' }), 'Escritório registado'), h('span', null, h('i', { class: 'office expected' }), 'Escritório previsto')],
      levelLegend(data.rules)),
    h('div', { class: 'card scroll flush' }, table),
    detail,
  ];
}

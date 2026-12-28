import { h, api, act, toast, addDays, weekStart, fmtDay, fmtShort, fmtFull, stepper, pageHead, field, WEEKDAYS, dayNames, plural } from './ui.js';

const STATUS = { pending: 'Por registar', done: 'Registada', review: 'Precisa de revisão' };

export async function officePage({ me, query, refresh }) {
  const current = weekStart(me.today);
  const week = /^\d{4}-\d{2}-\d{2}$/.test(query.get('semana') ?? '') ? weekStart(query.get('semana')) : current;
  const d = await api(`/office?week=${week}`);
  const go = (w) => () => { location.hash = `#/escritorio?semana=${w}`; };
  const min = me.rules.minOfficeDays;

  // ----- Semana -----
  const chosen = new Set(d.office);
  const reason = h('textarea', { rows: 3, maxlength: 500, value: d.justification, placeholder: 'Por exemplo: reunião presencial na quinta-feira' });
  const reasonBox = h('div', { class: 'note warn' }, field('Justificação da alteração aos dias habituais', reason, 'Fica registada e é visível para a gestão.'));
  const summary = h('p', { class: 'muted' });
  const sync = () => {
    const now = [...chosen].sort();
    reasonBox.hidden = now.join() === d.expected.join();
    summary.textContent = `${plural(now.length, 'dia', 'dias')} no escritório. Dias habituais nesta semana: ${dayNames(d.expected)}.`;
  };
  const weekCard = h('section', { class: 'card' },
    h('div', { class: 'row' }, h('h2', null, `Semana de ${fmtDay(week)} a ${fmtDay(addDays(week, 4))}`), h('span', { class: `tag ${d.status}` }, STATUS[d.status])),
    d.status === 'review' && h('p', { class: 'note warn' }, 'As suas férias ou dias habituais mudaram depois deste registo. Confirme os dias e guarde novamente.'),
    h('div', { class: 'week', role: 'group', 'aria-label': 'Dias no escritório' }, d.days.map((x, i) => h('button', {
      type: 'button', class: 'office-day', disabled: !!x.blocked || !d.standard, 'aria-pressed': String(chosen.has(x.date)),
      onclick: (e) => {
        chosen.has(x.date) ? chosen.delete(x.date) : chosen.add(x.date);
        const on = chosen.has(x.date);
        e.currentTarget.setAttribute('aria-pressed', String(on));
        e.currentTarget.querySelector('.state').textContent = on ? 'Escritório' : 'Fora do escritório';
        sync();
      },
    }, h('strong', null, WEEKDAYS[i]), h('span', null, fmtShort(x.date)), h('span', { class: 'state' }, x.blocked ?? (chosen.has(x.date) ? 'Escritório' : 'Fora do escritório')),
    d.standard?.includes(i + 1) && h('small', null, 'Dia habitual')))),
    d.standard ? [summary, reasonBox, h('button', { type: 'button', class: 'primary', onclick: (e) => act(e.target, async () => {
      await api('/office/week', { week, dates: [...chosen], justification: reason.value });
      toast('Semana registada.');
      refresh();
    }) }, d.status === 'pending' ? 'Registar semana' : 'Guardar alterações')] : h('p', { class: 'note warn' }, 'Defina primeiro os seus dias habituais.'));
  sync();

  // ----- Dias habituais -----
  const now = d.schedules.findLast((s) => s.from <= current) ?? d.schedules[0];
  const later = d.schedules.filter((s) => s.from > current && s !== now);
  const std = new Set((later.at(-1) ?? now)?.days ?? []);
  const from = h('select', null, Array.from({ length: 9 }, (_, i) => addDays(current, 7 * i)).map((w, i) => h('option', { value: w }, i === 0 ? `Esta semana (${fmtShort(w)})` : fmtFull(w))));
  const schedule = h('section', { class: 'card' }, h('h2', null, 'Dias habituais'),
    h('p', { class: 'muted' }, now ? `Atualmente: ${now.days.map((n) => WEEKDAYS[n - 1].toLowerCase()).join(', ')}.` : `Escolha pelo menos ${min} dias por semana.`),
    later.map((s) => h('p', { class: 'muted' }, `A partir de ${fmtFull(s.from)}: ${s.days.map((n) => WEEKDAYS[n - 1].toLowerCase()).join(', ')}.`)),
    h('div', { class: 'checks', role: 'group', 'aria-label': 'Dias habituais' }, WEEKDAYS.map((n, i) => h('label', null, h('input', { type: 'checkbox', checked: std.has(i + 1), onchange: (e) => { e.target.checked ? std.add(i + 1) : std.delete(i + 1); } }), n))),
    field('Em vigor a partir de', from, `Mínimo de ${min} dias por semana.`),
    h('button', { type: 'button', class: now ? null : 'primary', onclick: (e) => act(e.target, async () => {
      await api('/office/schedule', { days: [...std], from: from.value });
      toast('Dias habituais guardados.');
      refresh();
    }) }, 'Guardar dias habituais'));

  return [
    pageHead('As minhas idas ao escritório', 'Registe cada semana, antes ou depois. Os dias de férias e os feriados ficam bloqueados.',
      week !== current && h('button', { type: 'button', onclick: go(current) }, 'Semana atual'),
      stepper(`${fmtShort(week)} – ${fmtShort(addDays(week, 4))}`, go(addDays(week, -7)), go(addDays(week, 7)))),
    h('div', { class: 'split' }, weekCard, h('div', { class: 'side' }, schedule,
      h('section', { class: 'card' }, h('h2', null, 'Semanas'), h('ul', { class: 'periods' }, d.recent.map((r) => h('li', null,
        h('a', { href: `#/escritorio?semana=${r.week}`, 'aria-current': r.week === week ? 'true' : null }, `${fmtDay(r.week)}${r.week === current ? ' (atual)' : ''}`),
        h('span', { class: `tag ${r.status}` }, STATUS[r.status]))))))),
  ];
}

import { h, api, fmtLong, fmtFull, fmtDay, nameList, num, plural, carryText, addDays, dayNames } from './ui.js';

export async function homePage({ me, apps }) {
  const d = await api('/home');
  const off = d.day.weekend || d.day.holiday;
  const vacation = d.balances.find((b) => b.type === 'vacation');
  const carry = carryText(vacation.carry, Number(d.today.slice(0, 4)), d.today);
  const tasks = [];
  if (!d.hasSchedule) tasks.push(['Defina os seus dias habituais de escritório', '#/escritorio']);
  for (const w of d.overdue) {
    tasks.push([`${w.status === 'review' ? 'Reveja' : 'Registe'} a semana de ${fmtDay(w.week)} a ${fmtDay(addDays(w.week, 4))}`, `#/escritorio?semana=${w.week}`]);
  }
  return [
    h('header', { class: 'page-head' }, h('div', null, h('h1', null, `Olá, ${me.name.split(' ')[0]}`), h('p', null, `Hoje é ${fmtLong(d.today)}${d.day.holiday ? `, feriado: ${d.day.holiday}` : ''}.`))),
    tasks.length > 0 && h('section', { class: 'card attention' }, h('h2', null, 'Por fazer'), h('ul', { class: 'tasks' }, tasks.map(([text, href]) => h('li', null, h('a', { href }, text))))),
    h('section', { class: 'grid three' },
      h('div', { class: 'card' }, h('h2', null, 'De férias hoje'),
        off ? h('p', { class: 'muted' }, 'Hoje não é dia de trabalho.') : [
          h('p', { class: 'figure' }, String(d.day.away), h('small', null, `${num(d.day.awayPct)}% da equipa`)),
          nameList(d.away, 'Ninguém está de férias.')]),
      h('div', { class: 'card' }, h('h2', null, 'No escritório hoje'),
        off ? h('p', { class: 'muted' }, 'Hoje não é dia de trabalho.') : [
          h('p', { class: 'figure' }, String(d.day.office), h('small', null, `${num(d.day.officePct)}% da equipa`)),
          nameList(d.office, 'Ninguém prevê ir ao escritório.')]),
      h('div', { class: 'card' }, h('h2', null, 'As minhas férias'),
        h('p', { class: 'figure' }, num(vacation.left), h('small', null, `de ${plural(vacation.total, 'dia', 'dias')} por marcar em ${d.today.slice(0, 4)}`)),
        carry && h('p', null, carry),
        h('p', { class: 'muted' }, d.nextLeave ? `Próxima ausência: ${fmtFull(d.nextLeave)}` : 'Não tem ausências marcadas.'),
        d.hasSchedule && h('p', { class: 'muted' }, `Escritório esta semana: ${dayNames(d.week.office)}`))),
    h('h2', { class: 'section' }, 'Aplicações'),
    h('section', { class: 'apps' }, apps.map((a) => h('a', { class: 'card app', href: `#/${a.path}` }, h('strong', null, a.name), h('span', null, a.text)))),
  ];
}

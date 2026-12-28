import { h, api, eur, pageHead, fmtLong, fmtFull, fmtDay, nameList, num, plural, carryText, addDays, dayNames } from './ui.js';

export async function todayPage() {
  const d = await api('/home');
  const off = d.day.weekend || d.day.holiday;
  const vacation = d.balances.find((b) => b.type === 'vacation');
  const carry = carryText(vacation.carry, Number(d.today.slice(0, 4)), d.today);
  return [
    pageHead('Hoje', `${fmtLong(d.today)}${d.day.holiday ? `, feriado: ${d.day.holiday}` : ''}`),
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
  ];
}

/** Página inicial: escolher a aplicação e ver o que está por fazer. */
export async function homePage({ me, apps }) {
  const year = Number(me.today.slice(0, 4));
  const budget = apps.some((a) => a.id === 'budget');
  const [d, b] = await Promise.all([api('/home'), budget ? api(`/budget/overview?year=${year}`) : null]);
  const tasks = [];
  if (!d.hasSchedule) tasks.push(['Defina os seus dias habituais de escritório', '#/escritorio']);
  for (const w of d.overdue) {
    tasks.push([`${w.status === 'review' ? 'Reveja' : 'Registe'} a semana de ${fmtDay(w.week)} a ${fmtDay(addDays(w.week, 4))}`, `#/escritorio?semana=${w.week}`]);
  }
  const facts = {
    equipa: d.day.weekend || d.day.holiday ? ['Hoje não é dia de trabalho'] : [`${plural(d.day.away, 'pessoa', 'pessoas')} de férias hoje`, `${d.day.office} no escritório`],
    budget: b && (b.lines.length ? [`${eur(b.total.left)} disponíveis em ${year}`, `${num(b.total.pct)}% utilizado`] : [`Ainda sem orçamento para ${year}`]),
  };
  return [
    pageHead(`Olá, ${me.name.split(' ')[0]}`, 'Escolha a aplicação que quer usar.'),
    h('section', { class: 'apps' }, apps.map((a) => h('a', { class: 'card app', href: `#/${a.pages[0].path}` },
      h('strong', null, a.name), h('span', null, a.text), h('span', { class: 'facts' }, facts[a.id].map((f) => h('b', null, f)))))),
    tasks.length > 0 && h('section', { class: 'card attention' }, h('h2', null, 'Por fazer'), h('ul', { class: 'tasks' }, tasks.map(([text, href]) => h('li', null, h('a', { href }, text))))),
    h('p', { class: 'home-links' }, h('a', { href: '#/perfil' }, 'O meu perfil'), me.role === 'manager' && h('a', { href: '#/administracao/pessoas' }, 'Pessoas e acessos')),
  ];
}

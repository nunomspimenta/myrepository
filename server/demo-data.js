// Equipa fictícia para experimentar a aplicação numa base de dados vazia.
import { createBudget } from './budget.js';
import { addDays, eachDay, isWeekend, weekStart, yearOf } from './dates.js';

export function seedDemo(db, hub, hash = null) {
  const today = hub.today(), current = weekStart(today), year = yearOf(today) + (today.slice(5) > '10-01' ? 1 : 0);
  const team = [
    ['Ana Exemplo', 'manager', '2014-03-03', [1, 2, 3]], ['Bruno Exemplo', 'member', '2017-09-04', [2, 3, 4]],
    ['Carla Exemplo', 'member', '2023-01-09', [1, 3, 5]], ['Diogo Exemplo', 'member', '2019-05-06', [1, 2, 4]],
    ['Eva Exemplo', 'member', '2024-02-05', [2, 3, 4, 5]], ['Filipe Exemplo', 'manager', '2011-11-07', [1, 2, 3]],
    ['Gabriela Exemplo', 'member', '2022-06-13', [3, 4, 5]], ['Hugo Exemplo', 'member', '2020-10-19', [1, 2, 5]],
  ];
  const people = team.map(([name, role, startDate, days], i) => {
    const email = `${name.split(' ')[0].toLowerCase()}@exemplo.pt`;
    const id = hub.savePerson(null, null, { name, email, role, startDate });
    db.prepare('UPDATE people SET password_hash = ?, created_on = ? WHERE id = ?').run(hash, addDays(today, -70), id);
    const p = hub.person(id);
    hub.saveSchedule(p, { days, from: current });
    return { p, i };
  });
  const book = (n, from, to, type = 'vacation', hours) => {
    const hol = new Set(hub.listHolidays(yearOf(from)).map((h) => h.date));
    const dates = eachDay(from, to).filter((d) => !isWeekend(d) && !hol.has(d));
    if (dates.length) hub.bookLeave(people[n].p, { dates, type, hours });
  };
  const y = (md) => `${year}-${md}`;
  [[0, '08-02', '08-13'], [1, '08-09', '08-20'], [2, '08-09', '08-27'], [3, '08-11', '08-20'], [4, '08-09', '08-13'], [5, '08-16', '08-27'],
    [6, '07-19', '07-30'], [7, '07-26', '08-06'], [1, '12-20', '12-31'], [2, '12-20', '12-24'], [4, '12-20', '12-31'], [6, '12-22', '12-31'],
    [0, '04-05', '04-09'], [3, '06-07', '06-11']].forEach(([n, a, b]) => book(n, y(a), y(b)));
  [5, 2, 0, 0, 3, 0, 1].forEach((days, n) => hub.setCarryover(people[0].p, { id: people[n].p.id, year, days }));
  book(0, y('09-10'), y('09-10'), 'personal', 3);
  book(5, addDays(current, 7), addDays(current, 11));
  people.forEach(({ p, i }) => {
    for (let k = i === 0 ? 2 : 1; k <= 8; k++) {
      const week = addDays(current, -7 * k);
      const { expected } = hub.myOffice(p, week);
      const swap = (i + k) % 6 === 0 && expected.length > 1;
      hub.saveWeek(p, week, swap ? { dates: expected.slice(1), justification: 'Reunião com fornecedor fora do escritório' } : { dates: expected });
    }
  });
  seedBudget(db, hub, people.map(({ p }) => p.id), yearOf(today));
}

function seedBudget(db, hub, ids, year) {
  const b = createBudget(db, hub);
  ['manager', 'project', 'project', 'lead', 'none', 'manager', 'none', 'none'].forEach((role, i) => db.prepare('UPDATE people SET budget_role = ? WHERE id = ?').run(role, ids[i]));
  const [ana, bruno, carla] = ids.map((id) => hub.person(id));
  const line = Object.fromEntries([['digital', 'Publicidade Digital', 'Campanhas digitais e redes sociais', 50000], ['events', 'Eventos', 'Organização e produção de eventos', 80000],
    ['print', 'Produção Gráfica', 'Materiais gráficos e impressão', 30000], ['pr', 'Relações Públicas', 'PR e assessoria de imprensa', 40000],
    ['content', 'Marketing de Conteúdos', 'Produção de conteúdos e copywriting', 25000], ['extra', 'Extra Budget', 'Custos aprovados pela Comissão Executiva', 0]]
    .map(([key, name, description, amount]) => [key, b.saveLine(ana, { year, name, description, amount, extra: key === 'extra' }).id]));
  const summer = b.saveActivity(ana, { code: 'ACT-001', name: 'Campanha Verão', department: 'Branding' }).id;
  const launch = b.saveActivity(ana, { code: 'ACT-002', name: 'Lançamento Produto X', department: 'Comunicação' }).id;
  const agency = b.saveSupplier(ana, { name: 'Agência Criativa (exemplo)' }).id, media = b.saveSupplier(ana, { name: 'Media House (exemplo)' }).id, printer = b.saveSupplier(ana, { name: 'Gráfica (exemplo)' }).id;
  const ci1 = b.saveCi(ana, { code: `${year}-001-BC`, description: 'Campanha Verão, budget global', total: 45000, approvedOn: `${year}-01-15`, lines: [{ lineId: line.digital, amount: 25000 }, { lineId: line.events, amount: 20000 }] }).id;
  const ci2 = b.saveCi(ana, { code: `${year}-002-BC`, description: 'Lançamento Produto X', total: 38000, approvedOn: `${year}-03-02`, lines: [{ lineId: line.events, amount: 18000 }, { lineId: line.pr, amount: 20000 }] }).id;
  const p1 = b.saveProject(bruno, { name: 'Campanha Verão Digital', description: 'Componente digital da campanha de verão', activityId: summer, ciId: ci1 }).id;
  const p2 = b.saveProject(carla, { name: 'Evento de lançamento', description: 'Evento de apresentação do Produto X', activityId: launch, ciId: ci2 }).id;
  [[bruno, '00101', 'Criação de assets digitais para a campanha', 12300, '02-10', line.digital, ci1, p1, agency], [bruno, '00215', 'Espaço publicitário digital, 1.º trimestre', 6150, '03-05', line.digital, ci1, p1, media],
    [carla, '00302', 'Aluguer de espaço e produção do evento', 16850.5, '04-12', line.events, ci2, p2, agency], [carla, '00340', 'Assessoria de imprensa do lançamento', 9840, '04-28', line.pr, ci2, p2, media],
    [ana, '00388', 'Impressão de materiais institucionais', 25830, '05-19', line.print, null, null, printer], [ana, '00417', 'Copywriting para o site', 26100, '06-08', line.content, null, null, agency],
    [ana, '00450', 'Estudo de mercado extraordinário', 7380, '09-14', line.extra, null, null, media]]
    .forEach(([who, n, description, amount, date, lineId, ciId, projectId, supplierId]) => b.saveOrder(who, { number: `OC-${year}-${n}`, description, amount, vatRate: 0.23, date: `${year}-${date}`, lineId, ciId, projectId, supplierId }));
}

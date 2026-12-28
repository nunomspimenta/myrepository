// Arranca a aplicação com uma equipa fictícia, numa base de dados à parte (data/demo.db).
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';
import { createHub } from '../server/hub.js';
import { hashPassword } from '../server/auth.js';
import { addDays, eachDay, isWeekend, weekStart, yearOf } from '../server/dates.js';

const PASSWORD = 'demonstracao';
const db = openDb('data/demo.db');
const hub = createHub(db);
async function seed() {
  const today = hub.today(), current = weekStart(today), year = yearOf(today) + (today.slice(5) > '10-01' ? 1 : 0);
  const team = [
    ['Ana Exemplo', 'manager', '2014-03-03', [1, 2, 3]], ['Bruno Exemplo', 'member', '2017-09-04', [2, 3, 4]],
    ['Carla Exemplo', 'member', '2023-01-09', [1, 3, 5]], ['Diogo Exemplo', 'member', '2019-05-06', [1, 2, 4]],
    ['Eva Exemplo', 'member', '2024-02-05', [2, 3, 4, 5]], ['Filipe Exemplo', 'manager', '2011-11-07', [1, 2, 3]],
    ['Gabriela Exemplo', 'member', '2022-06-13', [3, 4, 5]], ['Hugo Exemplo', 'member', '2020-10-19', [1, 2, 5]],
  ];
  const hash = await hashPassword(PASSWORD);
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
}

if (!hub.listPeople().length) await seed();
const port = Number(process.env.PORT || 3000);
createApp(db).listen(port, '127.0.0.1', () => console.log(`Demonstração em http://localhost:${port}
Entre com ana@exemplo.pt (gestão) ou bruno@exemplo.pt (equipa). Palavra-passe: ${PASSWORD}`));

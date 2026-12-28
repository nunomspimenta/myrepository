import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { createHub } from '../server/hub.js';
import { eachDay, easter, isWeekend, nationalHolidays } from '../server/dates.js';

function setup(n = 5, date = '2027-03-10') {
  const clock = { now: date };
  const hub = createHub(openDb(':memory:'), { today: () => clock.now });
  const people = Array.from({ length: n }, (_, i) =>
    hub.person(hub.savePerson(null, null, { name: `P${i}`, email: `p${i}@x.pt`, role: i ? 'member' : 'manager', startDate: '2024-01-01' })));
  return { hub, people, clock };
}
const week = ['2027-07-05', '2027-07-06', '2027-07-07', '2027-07-08', '2027-07-09'];
const balance = (hub, p, type, year = 2027) => hub.myLeave(p, year).balances.find((b) => b.type === type);

test('Páscoa e 13 feriados nacionais', () => {
  assert.equal(easter(2025), '2025-04-20');
  assert.equal(easter(2027), '2027-03-28');
  const h = nationalHolidays(2027);
  assert.equal(h.length, 13);
  assert.ok(h.some((x) => x.date === '2027-05-27' && x.name === 'Corpo de Deus'));
});

test('saldos: 25 dias + 1 tolerância + 14h; antiguidade só depois de 5 anos', () => {
  const { hub, people: [m, p] } = setup();
  assert.deepEqual(hub.myLeave(p, 2027).balances.map((b) => b.total), [25, 1, 14, 0]);
  hub.savePerson(m, p.id, { name: 'P1', email: 'p1@x.pt', role: 'member', startDate: '2022-06-15' });
  const senior = hub.person(p.id);
  assert.equal(balance(hub, senior, 'seniority').total, 2);
  assert.throws(() => hub.bookLeave(senior, { dates: ['2027-06-14'], type: 'seniority' }), /a partir de 15\/06\/2027/);
  hub.bookLeave(senior, { dates: ['2027-06-15'], type: 'seniority' });
  hub.savePerson(m, p.id, { name: 'P1', email: 'p1@x.pt', role: 'member', startDate: '2010-01-01', seniorityOverride: 0 });
  assert.throws(() => hub.bookLeave(hub.person(p.id), { dates: ['2027-06-16'], type: 'seniority' }), /Não tem direito/);
});

test('não deixa marcar em feriados, fins de semana ou acima do saldo, e não grava nada pela metade', () => {
  const { hub, people: [, p] } = setup();
  assert.throws(() => hub.bookLeave(p, { dates: ['2027-06-10'], type: 'vacation' }), /feriado/);
  assert.throws(() => hub.bookLeave(p, { dates: ['2027-07-10'], type: 'vacation' }), /fim de semana/);
  const days = eachDay('2027-07-01', '2027-08-05').filter((d) => !isWeekend(d));
  assert.equal(days.length, 26);
  assert.throws(() => hub.bookLeave(p, { dates: days, type: 'vacation' }), /Excede o saldo/);
  assert.equal(hub.myLeave(p, 2027).days.length, 0);
  hub.bookLeave(p, { dates: days.slice(0, 25), type: 'vacation' });
  assert.equal(balance(hub, p, 'vacation').left, 0);
  hub.cancelLeave(p, { dates: [days[0]] });
  assert.equal(balance(hub, p, 'vacation').left, 1);
});

test('Motivos Particulares em horas: parcial não conta como ausência', () => {
  const { hub, people: [m, p] } = setup();
  hub.bookLeave(p, { dates: [week[0]], type: 'personal', hours: 3 });
  assert.equal(balance(hub, p, 'personal').left, 11);
  assert.equal(hub.calendar(m, week[0], week[0]).days[0].away, 0);
  hub.bookLeave(p, { dates: [week[1]], type: 'personal' });
  assert.equal(hub.calendar(m, week[1], week[1]).days[0].away, 1);
  assert.throws(() => hub.bookLeave(p, { dates: [week[2]], type: 'personal' }), /Excede/);
});

test('limites de cobertura: <60% atenção, <50% crítico', () => {
  const { hub, people } = setup(10);
  const level = (n) => {
    if (n) hub.bookLeave(people[n - 1], { dates: [week[0]], type: 'vacation' });
    return hub.calendar(people[0], week[0], week[0]).days[0];
  };
  const seen = [0, 1, 2, 3, 4, 5, 6].map(level);
  assert.deepEqual(seen.map((d) => d.level), ['ok', 'ok', 'ok', 'ok', 'ok', 'warn', 'critical']);
  assert.equal(seen[4].workingPct, 60);
  assert.equal(seen[4].awayPct, 40);
});

test('o motivo da ausência só é visível para o próprio e para a gestão', () => {
  const { hub, people: [m, p, other] } = setup();
  hub.bookLeave(p, { dates: [week[0]], type: 'personal' });
  const cell = (viewer) => hub.calendar(viewer, week[0], week[0]).people.find((x) => x.id === p.id).cells[week[0]];
  assert.equal(cell(m).type, 'personal');
  assert.equal(cell(p).type, 'personal');
  assert.deepEqual(cell(other), { leave: 'full' });
});

test('escritório: mínimo de 3 dias, justificação nas alterações e férias bloqueadas', () => {
  const { hub, people: [, p] } = setup();
  assert.throws(() => hub.saveSchedule(p, { days: [1, 2], from: '2027-03-08' }), /pelo menos 3/);
  hub.saveSchedule(p, { days: [1, 2, 3], from: '2027-03-08' });
  hub.saveWeek(p, week[0], { dates: week.slice(0, 3) });
  assert.throws(() => hub.saveWeek(p, week[0], { dates: week.slice(1, 4) }), /justificação/);
  hub.saveWeek(p, week[0], { dates: week.slice(1, 4), justification: 'Reunião na quinta' });
  assert.equal(hub.myOffice(p, week[0]).justification, 'Reunião na quinta');
  hub.bookLeave(p, { dates: [week[1]], type: 'vacation' });
  assert.deepEqual(hub.myOffice(p, week[0]).office, [week[2], week[3]]);
  assert.throws(() => hub.saveWeek(p, week[0], { dates: week.slice(1, 4), justification: 'x' }), /bloqueado/);
});

test('desmarcar férias numa semana já registada pede revisão', () => {
  const { hub, people: [, p] } = setup();
  hub.saveSchedule(p, { days: [1, 2, 3], from: '2027-03-08' });
  hub.bookLeave(p, { dates: [week[0]], type: 'vacation' });
  hub.saveWeek(p, week[0], { dates: [week[1], week[2]] });
  assert.equal(hub.myOffice(p, week[0]).status, 'done');
  hub.cancelLeave(p, { dates: [week[0]] });
  assert.equal(hub.myOffice(p, week[0]).status, 'review');
});

test('mudar os dias habituais não altera semanas anteriores', () => {
  const { hub, people: [, p], clock } = setup();
  hub.saveSchedule(p, { days: [1, 2, 3], from: '2027-03-08' });
  clock.now = '2027-04-07';
  hub.saveSchedule(p, { days: [3, 4, 5], from: '2027-04-05' });
  assert.deepEqual(hub.myOffice(p, '2027-03-29').standard, [1, 2, 3]);
  assert.deepEqual(hub.myOffice(p, '2027-04-05').standard, [3, 4, 5]);
  assert.throws(() => hub.saveSchedule(p, { days: [1, 2, 3], from: '2027-03-29' }), /semana atual/);
});

test('contagem no escritório e percentagem da equipa', () => {
  const { hub, people } = setup(4);
  hub.saveSchedule(people[0], { days: [1, 2, 3], from: '2027-03-08' });
  hub.saveSchedule(people[1], { days: [1, 2, 3], from: '2027-03-08' });
  hub.saveWeek(people[0], week[0], { dates: week.slice(0, 3) });
  const cal = hub.calendar(people[0], week[0], week[4]);
  assert.equal(cal.days[0].office, 2);
  assert.equal(cal.days[0].officePct, 50);
  assert.equal(cal.people[0].cells[week[0]].office, 'registered');
  assert.equal(cal.people[1].cells[week[0]].office, 'expected');
});

test('novo feriado devolve as férias marcadas; feriado apagado não reaparece', () => {
  const { hub, people: [m, p] } = setup();
  hub.bookLeave(p, { dates: [week[0]], type: 'vacation' });
  assert.deepEqual(hub.addHoliday(m, { date: week[0], name: 'Municipal' }).refunded, ['P1']);
  assert.equal(balance(hub, p, 'vacation').left, 25);
  hub.removeHoliday(m, '2027-06-10');
  assert.ok(!hub.listHolidays(2027).some((h) => h.date === '2027-06-10'));
});

test('fica sempre pelo menos uma pessoa na gestão', () => {
  const { hub, people: [m] } = setup();
  assert.throws(() => hub.savePerson(m, m.id, { name: 'P0', email: 'p0@x.pt', role: 'member', startDate: '2024-01-01' }), /pelo menos uma/);
  assert.throws(() => hub.savePerson(m, m.id, { name: 'P0', email: 'p0@x.pt', role: 'manager', startDate: '2024-01-01', endDate: '2027-12-31' }), /pelo menos uma/);
});

test('monitorização identifica semanas problemáticas e registos em falta', () => {
  const { hub, people, clock } = setup(4);
  people.slice(0, 3).forEach((p) => hub.bookLeave(p, { dates: week, type: 'vacation' }));
  clock.now = '2027-04-07';
  const m = hub.monitor(people[0], 2027);
  assert.equal(m.problemWeeks.length, 1);
  assert.equal(m.problemWeeks[0].lowest, 25);
  assert.equal(m.months[6].critical, 5);
  assert.equal(m.people[0].overdue, 4);
});

const workdays = (hub, from, n) => {
  const hol = new Set(hub.listHolidays(Number(from.slice(0, 4))).map((h) => h.date));
  return eachDay(from, `${from.slice(0, 4)}-12-31`).filter((d) => !isWeekend(d) && !hol.has(d)).slice(0, n);
};

test('férias por gozar transitam até 30 de abril e são gastas primeiro', () => {
  const { hub, people: [, p], clock } = setup();
  hub.bookLeave(p, { dates: workdays(hub, '2027-07-01', 20), type: 'vacation' });
  clock.now = '2028-01-10';
  const b = () => balance(hub, p, 'vacation', 2028);
  assert.deepEqual([b().carry.total, b().carry.until, b().left], [5, '2028-04-30', 25]);
  hub.bookLeave(p, { dates: workdays(hub, '2028-02-01', 3), type: 'vacation' });
  assert.deepEqual([b().carry.left, b().left], [2, 25]);
  // depois de abril os dias transitados já não contam
  assert.throws(() => hub.bookLeave(p, { dates: workdays(hub, '2028-05-02', 26), type: 'vacation' }), /só podem ser usados até 30\/04\/2028/);
  hub.bookLeave(p, { dates: workdays(hub, '2028-05-02', 25), type: 'vacation' });
  assert.deepEqual([b().carry.left, b().left], [2, 0]);
  // os 2 que expiraram não passam para 2029
  assert.equal(balance(hub, p, 'vacation', 2029).carry.total, 0);
});

test('não se pode usar o mesmo dia nos dois anos', () => {
  const { hub, people: [, p] } = setup();
  hub.bookLeave(p, { dates: workdays(hub, '2028-01-03', 30), type: 'vacation' });
  hub.bookLeave(p, { dates: workdays(hub, '2027-07-01', 20), type: 'vacation' });
  assert.throws(() => hub.bookLeave(p, { dates: ['2027-09-01'], type: 'vacation' }), /início de 2028/);
  assert.equal(balance(hub, p, 'vacation').used, 20);
});

test('sem histórico, os dias transitados são indicados pela gestão', () => {
  const { hub, people: [m, p] } = setup();
  const carry = () => balance(hub, p, 'vacation').carry;
  assert.deepEqual([carry().confirmed, carry().total], [false, 0]);
  hub.setCarryover(m, { id: p.id, year: 2027, days: 4 });
  assert.deepEqual([carry().confirmed, carry().total], [true, 4]);
  assert.throws(() => hub.setCarryover(m, { id: p.id, year: 2027, days: -1 }), /entre 0 e 60/);
  hub.saveRules(m, { carryoverMonth: 0 });
  assert.equal(carry(), null);
});

test('ano de admissão: 2 dias por mês completo, até 20', () => {
  const { hub, people: [m, p] } = setup();
  const total = (startDate, year = 2027) => {
    hub.savePerson(m, p.id, { name: 'P1', email: 'p1@x.pt', role: 'member', startDate });
    return balance(hub, hub.person(p.id), 'vacation', year).total;
  };
  assert.deepEqual(['2027-01-01', '2027-02-01', '2027-03-01', '2027-03-15', '2027-09-01', '2027-12-01', '2027-12-02'].map((d) => total(d)), [20, 20, 20, 18, 8, 2, 0]);
  assert.equal(total('2027-09-01', 2028), 25);
  assert.equal(total('2026-09-01', 2027), 25);
});

test('cada pessoa indica no perfil os dias a que tem direito', () => {
  const { hub, people: [, p] } = setup();
  hub.saveEntitlement(p, { year: 2027, values: { vacation: 22, tolerance: 0, personal: 7, seniority: 2 } });
  assert.deepEqual(hub.myLeave(p, 2027).balances.map((b) => b.total), [22, 0, 7, 2]);
  assert.equal(balance(hub, p, 'vacation', 2028).total, 25);
  hub.bookLeave(p, { dates: [week[0], week[1]], type: 'seniority' });
  assert.throws(() => hub.saveEntitlement(p, { year: 2027, values: { seniority: 1 } }), /já tem mais marcado/);
  assert.throws(() => hub.saveEntitlement(p, { year: 2027, values: { vacation: -1, seniority: 2 } }), /entre 0 e 60/);
  hub.cancelLeave(p, { dates: [week[0], week[1]] });
  hub.saveEntitlement(p, { year: 2027, values: {} });
  assert.deepEqual(hub.myLeave(p, 2027).balances.map((b) => b.total), [25, 1, 14, 0]);
});

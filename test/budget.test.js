import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { openDb } from '../server/db.js';
import { createHub } from '../server/hub.js';
import { createBudget } from '../server/budget.js';
import { SCHEMA, NEEDS_BUDGET_ROLE, ADD_BUDGET_ROLE } from '../server/schema.js';

function setup() {
  const db = openDb(':memory:');
  const hub = createHub(db, { today: () => '2026-06-10' });
  const b = createBudget(db, hub);
  const add = (name, budgetRole) => hub.person(hub.savePerson(null, null, { name, email: `${name}@x.pt`, role: 'member', budgetRole, startDate: '2020-01-01' }));
  const boss = add('boss', 'manager'), lead = add('lead', 'lead'), pm = add('pm', 'project'), other = add('other', 'project');
  const digital = b.saveLine(boss, { year: 2026, name: 'Digital', amount: 1000 }).id;
  const events = b.saveLine(boss, { year: 2026, name: 'Eventos', amount: 500 }).id;
  const order = (me, x) => b.saveOrder(me, { number: `OC-${Math.random()}`, amount: 100, vatRate: 0.23, date: '2026-03-01', lineId: digital, ...x }).id;
  return { db, hub, b, boss, lead, pm, other, digital, events, order };
}

test('consumido = CIs alocadas + OC sem CI; as OC com CI não contam duas vezes', () => {
  const { b, boss, digital, events, order } = setup();
  const ci = b.saveCi(boss, { code: '2026-001-BC', total: 600, lines: [{ lineId: digital, amount: 400 }, { lineId: events, amount: 200 }] }).id;
  order(boss, { ciId: ci, amount: 150.1 });
  order(boss, { amount: 50.2 });
  const { lines, total } = b.lines(2026);
  assert.deepEqual([lines[0].ci, lines[0].direct, lines[0].used, lines[0].left, lines[0].pct], [400, 50.2, 450.2, 549.8, 45]);
  assert.deepEqual([total.amount, total.used, total.left], [1500, 650.2, 849.8]);
  assert.deepEqual([b.ci(boss, ci).used, b.ci(boss, ci).left], [150.1, 449.9]);
  assert.equal(b.lines(2026, '2026-04-01', '2026-12-31').lines[0].direct, 0);
});

test('extra budget fica fora do total', () => {
  const { b, boss, order } = setup();
  const extra = b.saveLine(boss, { year: 2026, name: 'Extra', extra: true }).id;
  order(boss, { lineId: extra, amount: 999 });
  assert.equal(b.lines(2026).total.used, 0);
  assert.equal(b.lines(2026).lines.at(-1).used, 999);
});

test('CI: formato, repetição, ano das rubricas e eliminação', () => {
  const { b, boss, pm, digital, order } = setup();
  assert.throws(() => b.saveCi(boss, { code: '2026-1-BC', total: 1 }), /formato/);
  assert.throws(() => b.saveCi(boss, { code: '2027-001-BC', total: 1, lines: [{ lineId: digital, amount: 1 }] }), /é de 2026/);
  const id = b.saveCi(pm, { code: '2026-001-BC', total: 100 }).id;
  assert.throws(() => b.saveCi(boss, { code: '2026-001-BC', total: 1 }), /Já existe/);
  assert.throws(() => b.saveCi(pm, { id, code: '2026-001-BC', total: 1 }), /Só team leaders/);
  const oc = order(boss, { ciId: id });
  assert.throws(() => b.deleteCi(boss, id), /associados/);
  b.deleteOrder(boss, oc);
  b.deleteCi(boss, id);
  assert.equal(b.cis(2026).length, 0);
});

test('quem gere projetos só vê e altera os seus', () => {
  const { b, lead, pm, other, order } = setup();
  const mine = b.saveProject(pm, { name: 'Meu', managerId: other.id }).id;
  const theirs = b.saveProject(lead, { name: 'Outro', managerId: other.id }).id;
  assert.deepEqual(b.projects(pm).map((p) => p.name), ['Meu']);
  assert.equal(b.projects(lead).length, 2);
  assert.throws(() => b.project(pm, theirs), /seus projetos/);
  assert.throws(() => b.saveProject(pm, { id: theirs, name: 'x' }), /seus projetos/);
  assert.throws(() => order(pm, { projectId: theirs }), /seus projetos/);
  const oc = order(lead, { projectId: mine });
  assert.throws(() => b.deleteOrder(other, oc), /Só pode alterar/);
  assert.throws(() => b.deleteProject(pm, mine), /ordens de compra/);
  b.deleteOrder(pm, oc);
  b.deleteProject(pm, mine);
});

test('OC: número único e campos obrigatórios', () => {
  const { b, boss, digital, order } = setup();
  order(boss, { number: 'OC-1' });
  assert.throws(() => order(boss, { number: 'OC-1' }), /Já existe/);
  for (const bad of [{ amount: 0 }, { amount: NaN }, { vatRate: 0.5 }, { date: '2026-02-30' }, { lineId: null }, { lineId: 99 }, { ciId: 99 }]) assert.throws(() => order(boss, bad));
  assert.equal(b.orders(boss).length, 1);
  assert.equal(b.orders(boss)[0].lineId, digital);
});

test('copiar rubricas para o ano seguinte', () => {
  const { b, boss } = setup();
  assert.equal(b.copyLines(boss, 2027).copied, 2);
  assert.equal(b.lines(2027).total.amount, 1500);
  assert.throws(() => b.copyLines(boss, 2027), /Já existem/);
  assert.throws(() => b.copyLines(boss, 2030), /Não há rubricas/);
});

test('bases de dados anteriores ganham o perfil de budget', () => {
  const db = new DatabaseSync(':memory:');
  db.exec(SCHEMA.replace("  budget_role TEXT NOT NULL DEFAULT 'none',\n", ''));
  db.exec("INSERT INTO people (name,email,role,start_date,created_on) VALUES ('A','a','manager','2020-01-01','2020-01-01'),('B','b','member','2020-01-01','2020-01-01')");
  assert.ok(db.prepare(NEEDS_BUDGET_ROLE).get());
  db.exec(ADD_BUDGET_ROLE);
  assert.ok(!db.prepare(NEEDS_BUDGET_ROLE).get());
  assert.deepEqual(db.prepare('SELECT budget_role AS r FROM people ORDER BY id').all().map((x) => x.r), ['manager', 'none']);
});

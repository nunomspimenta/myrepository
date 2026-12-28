import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.js';
import { createApp } from '../server/app.js';
import { createHub } from '../server/hub.js';
import { createAuth } from '../server/auth.js';

const today = () => '2027-03-10';

test('acesso por HTTP', async (t) => {
  const db = openDb(':memory:');
  const hub = createHub(db, { today });
  const auth = createAuth(db, hub);
  const add = (name, role) => hub.savePerson(null, null, { name, email: `${name}@x.pt`, role, startDate: '2024-01-01' });
  const managerId = add('gestora', 'manager'), memberId = add('membro', 'member');
  const server = createApp(db, { today });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (path, { body, cookie, headers } = {}) => fetch(base + path, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
    headers: { ...(body && { 'Content-Type': 'application/json' }), ...(cookie && { Cookie: cookie }), ...headers },
  });
  const accept = async (id) => {
    const res = await call('/api/invite/accept', { body: { token: auth.createInvite(id), password: 'palavra-passe-longa' } });
    assert.equal(res.status, 200);
    return res.headers.get('set-cookie').split(';')[0];
  };
  const manager = await accept(managerId), member = await accept(memberId);

  await t.test('sem sessão não há dados', async () => {
    for (const p of ['/api/me', '/api/home', '/api/calendar?from=2027-01-01&to=2027-01-31', '/api/leave?year=2027', '/api/admin/people']) {
      assert.equal((await call(p)).status, 401, p);
    }
  });
  await t.test('um convite só pode ser usado uma vez', async () => {
    const token = auth.createInvite(memberId);
    const body = { token, password: 'palavra-passe-longa' };
    const res = await call('/api/invite/accept', { body });
    assert.equal(res.status, 200);
    assert.equal((await call('/api/invite/accept', { body })).status, 404);
  });
  const session = (await call('/api/login', { body: { email: 'MEMBRO@x.pt', password: 'palavra-passe-longa' } })).headers.get('set-cookie').split(';')[0];
  await t.test('redefinir a palavra-passe termina as sessões anteriores', async () => {
    assert.equal((await call('/api/me', { cookie: member })).status, 401);
    assert.equal((await call('/api/me', { cookie: session })).status, 200);
  });
  await t.test('a área de gestão é reservada', async () => {
    assert.equal((await call('/api/admin/people', { cookie: session })).status, 403);
    assert.equal((await call('/api/admin/people', { cookie: manager })).status, 200);
  });
  await t.test('o budget exige perfil próprio', async () => {
    assert.equal((await call('/api/budget/overview?year=2027', { cookie: session })).status, 403);
    assert.equal((await call('/api/budget/overview?year=2027', { cookie: manager })).status, 200);
    db.prepare("UPDATE people SET budget_role = 'project' WHERE id = ?").run(memberId);
    assert.equal((await call('/api/budget/overview?year=2027', { cookie: session })).status, 200);
    assert.equal((await call('/api/budget/lines?year=2027', { cookie: session })).status, 403);
    assert.equal((await call('/api/budget/lines', { cookie: session, body: { year: 2027, name: 'x', amount: 1 } })).status, 403);
    assert.equal((await call('/api/budget/orders', { cookie: session, body: {} })).status, 400);
  });
  await t.test('ninguém marca férias por outra pessoa, nem a gestão', async () => {
    const res = await call('/api/leave', { cookie: manager, body: { dates: ['2027-07-05'], type: 'vacation', personId: memberId, person_id: memberId, id: memberId } });
    assert.equal(res.status, 200);
    assert.equal(hub.myLeave(hub.person(memberId), 2027).days.length, 0);
    assert.equal(hub.myLeave(hub.person(managerId), 2027).days.length, 1);
  });
  await t.test('recusa pedidos vindos de outro site', async () => {
    const body = { dates: ['2027-07-06'], type: 'vacation' };
    assert.equal((await call('/api/leave', { cookie: session, body, headers: { Origin: 'https://outro.example' } })).status, 403);
    assert.equal((await call('/api/leave', { cookie: session, body, headers: { Origin: base } })).status, 200);
  });
  await t.test('pedidos malformados dão erro claro, não erro interno', async () => {
    for (const body of [{}, { dates: 'x' }, { dates: [1] }, { dates: ['2027-02-30'], type: 'vacation' }, { dates: ['2027-07-07'], type: 'toString' }]) {
      assert.equal((await call('/api/leave', { cookie: session, body })).status, 400);
    }
    for (const q of ['/api/leave?year=abc', '/api/calendar', '/api/calendar?from=2027-01-01&to=2099-01-01', '/api/office']) {
      assert.equal((await call(q, { cookie: session })).status, 400, q);
    }
    assert.equal((await call('/../package.json')).status, 404);
  });
  await t.test('quem sai do departamento perde o acesso', async () => {
    const body = { id: memberId, name: 'membro', email: 'membro@x.pt', role: 'member', startDate: '2024-01-01', endDate: '2027-03-09' };
    assert.equal((await call('/api/admin/people/update', { cookie: manager, body })).status, 200);
    assert.equal((await call('/api/me', { cookie: session })).status, 401);
  });
  await t.test('bloqueia tentativas repetidas', async () => {
    let status;
    for (let i = 0; i < 9; i++) status = (await call('/api/login', { body: { email: 'gestora@x.pt', password: 'errada' } })).status;
    assert.equal(status, 429);
  });
});

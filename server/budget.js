import { AppError } from './hub.js';
import { isIsoDate } from './dates.js';

const fail = (message, status = 400) => { throw new AppError(status, message); };
const VAT = [0.23, 0.13, 0.06, 0];
export const CI_CODE = /^\d{4}-\d{3}-[A-Z]+$/;
const euros = (cents) => cents / 100;
const percent = (part, total) => (total > 0 ? Math.round((part / total) * 1000) / 10 : 0);

/** Gestão de budget: rubricas, CIs, projetos e ordens de compra. Os valores guardam-se em cêntimos e saem em euros. */
export function createBudget(db, hub) {
  const all = (sql, ...a) => db.prepare(sql).all(...a);
  const get = (sql, ...a) => db.prepare(sql).get(...a);
  const run = (sql, ...a) => db.prepare(sql).run(...a);
  const { tx, audit } = hub;
  const isLead = (p) => p.budget_role === 'lead' || p.budget_role === 'manager';

  // ---------- Validação ----------
  const text = (v, label, { max = 200, required = false } = {}) => {
    const s = String(v ?? '').trim();
    if (required && !s) fail(`Preencha o campo "${label}".`);
    if (s.length > max) fail(`${label}: use até ${max} caracteres.`);
    return s;
  };
  const cents = (v, label, { negative = false } = {}) => {
    if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > 1e9 || (!negative && v < 0)) fail(`${label}: indique um valor válido.`);
    return Math.round(v * 100);
  };
  const checkYear = (y) => (Number.isInteger(y) && y >= 2000 && y <= 2100 ? y : fail('Ano inválido.'));
  const TABLES = { lines: 'Rubrica', activities: 'Atividade', suppliers: 'Fornecedor', cis: 'CI', projects: 'Projeto', orders: 'Ordem de compra' };
  const row = (table, id) => (Number.isInteger(id) && get(`SELECT * FROM budget_${table} WHERE id = ?`, id)) || fail(`${TABLES[table]}: não foi possível encontrar este registo.`, 404);
  const optional = (table, id) => (id === null || id === undefined || id === '' ? null : row(table, id).id);
  const unique = (table, column, value, id) => {
    if (get(`SELECT 1 FROM budget_${table} WHERE ${column} = ? AND id IS NOT ?`, value, id ?? null)) fail(`Já existe um registo com "${value}".`);
  };
  const money = (c) => `${(c / 100).toFixed(2).replace('.', ',')} €`;

  // ---------- Consultas ----------
  /** Consumido/cativo de uma rubrica = CIs alocadas + ordens de compra sem CI. As OC com CI já estão cobertas pela CI. */
  function lines(year, from, to) {
    checkYear(year);
    for (const d of [from, to]) if (d && !isIsoDate(d)) fail('Período inválido.');
    const rows = all(`SELECT l.*,
        (SELECT COALESCE(SUM(amount), 0) FROM budget_ci_lines WHERE line_id = l.id) AS ci,
        (SELECT COALESCE(SUM(amount), 0) FROM budget_orders WHERE line_id = l.id AND ci_id IS NULL AND date BETWEEN ? AND ?) AS direct
      FROM budget_lines l WHERE year = ? ORDER BY extra, name COLLATE NOCASE`, from || '0000', to || '9999', year);
    const sum = (key) => rows.filter((l) => !l.extra).reduce((n, l) => n + l[key], 0);
    const total = sum('amount'), used = sum('ci') + sum('direct');
    return {
      year,
      lines: rows.map((l) => ({
        id: l.id, name: l.name, description: l.description, extra: !!l.extra, amount: euros(l.amount), ci: euros(l.ci), direct: euros(l.direct),
        used: euros(l.ci + l.direct), left: euros(l.amount - l.ci - l.direct), pct: percent(l.ci + l.direct, l.amount),
      })),
      total: { amount: euros(total), ci: euros(sum('ci')), direct: euros(sum('direct')), used: euros(used), left: euros(total - used), pct: percent(used, total) },
    };
  }

  const canEditOrder = (me, o) => isLead(me) || o.created_by === me.id || (o.project_manager !== null && o.project_manager === me.id);
  function orderList(me, where = '1', args = []) {
    return all(`SELECT o.*, l.name AS line, l.year AS line_year, c.code AS ci, p.name AS project, p.manager_id AS project_manager, s.name AS supplier, u.name AS author
      FROM budget_orders o JOIN budget_lines l ON l.id = o.line_id LEFT JOIN budget_cis c ON c.id = o.ci_id
      LEFT JOIN budget_projects p ON p.id = o.project_id LEFT JOIN budget_suppliers s ON s.id = o.supplier_id LEFT JOIN people u ON u.id = o.created_by
      WHERE ${where} ORDER BY o.date DESC, o.id DESC`, ...args).map((o) => ({
      id: o.id, number: o.number, description: o.description, amount: euros(o.amount), vatRate: o.vat_rate, date: o.date,
      lineId: o.line_id, line: o.line, lineYear: o.line_year, ciId: o.ci_id, ci: o.ci, projectId: o.project_id, project: o.project,
      supplierId: o.supplier_id, supplier: o.supplier, author: o.author,
      canEdit: canEditOrder(me, o), canOpenProject: !!o.project_id && (isLead(me) || o.project_manager === me.id),
    }));
  }
  function orders(me, from, to) {
    for (const d of [from, to]) if (d && !isIsoDate(d)) fail('Período inválido.');
    return orderList(me, 'o.date BETWEEN ? AND ?', [from || '0000', to || '9999']);
  }

  const CI_SQL = `SELECT c.*, (SELECT COALESCE(SUM(amount), 0) FROM budget_orders WHERE ci_id = c.id) AS used FROM budget_cis c`;
  const ciView = (c) => ({
    id: c.id, code: c.code, year: c.year, description: c.description, approvedOn: c.approved_on,
    total: euros(c.total), used: euros(c.used), left: euros(c.total - c.used), pct: percent(c.used, c.total),
  });
  const ciLines = (id) => all('SELECT x.line_id AS lineId, l.name, x.amount FROM budget_ci_lines x JOIN budget_lines l ON l.id = x.line_id WHERE x.ci_id = ? ORDER BY l.name', id)
    .map((x) => ({ ...x, amount: euros(x.amount) }));
  const cis = (year) => all(`${CI_SQL} WHERE c.year = ? ORDER BY c.code`, checkYear(year)).map(ciView);
  function ci(me, id) {
    row('cis', id);
    return {
      ...ciView(get(`${CI_SQL} WHERE c.id = ?`, id)), lines: ciLines(id), canEdit: isLead(me),
      projects: all('SELECT p.id, p.name, p.manager_id, u.name AS manager FROM budget_projects p LEFT JOIN people u ON u.id = p.manager_id WHERE p.ci_id = ? ORDER BY p.name', id)
        .map(({ manager_id: owner, ...p }) => ({ ...p, canOpen: isLead(me) || owner === me.id })),
      orders: orderList(me, 'o.ci_id = ?', [id]),
    };
  }

  /** Quem gere projetos vê apenas os seus; team leaders e managers veem todos. */
  const visible = (me) => (isLead(me) ? ['1', []] : ['p.manager_id = ?', [me.id]]);
  function projects(me) {
    const [where, args] = visible(me);
    return all(`SELECT p.*, a.code AS activity_code, a.name AS activity, u.name AS manager, c.code AS ci,
        (SELECT COALESCE(SUM(amount), 0) FROM budget_orders WHERE project_id = p.id) AS used,
        (SELECT COUNT(*) FROM budget_orders WHERE project_id = p.id) AS orders
      FROM budget_projects p LEFT JOIN budget_activities a ON a.id = p.activity_id LEFT JOIN people u ON u.id = p.manager_id
      LEFT JOIN budget_cis c ON c.id = p.ci_id WHERE ${where} ORDER BY p.id DESC`, ...args).map((p) => ({
      id: p.id, name: p.name, description: p.description, activityId: p.activity_id, activity: p.activity_code && `${p.activity_code} · ${p.activity}`,
      managerId: p.manager_id, manager: p.manager, ciId: p.ci_id, ci: p.ci, used: euros(p.used), orders: p.orders,
    }));
  }
  function ownProject(me, id) {
    const p = row('projects', id);
    if (!isLead(me) && p.manager_id !== me.id) fail('Só pode aceder aos seus projetos.', 403);
    return p;
  }
  function project(me, id) {
    ownProject(me, id);
    const p = projects(me).find((x) => x.id === id);
    const c = p.ciId ? get(`${CI_SQL} WHERE c.id = ?`, p.ciId) : null;
    return { ...p, ciDetail: c && { ...ciView(c), lines: ciLines(c.id) }, orders: orderList(me, 'o.project_id = ?', [id]) };
  }

  function overview(me, year) {
    const { lines: list, total } = lines(year);
    const [where, args] = visible(me);
    return {
      year, total, lines: list.filter((l) => !l.extra),
      projects: get(`SELECT COUNT(*) AS n FROM budget_projects p WHERE ${where}`, ...args).n,
      cis: get('SELECT COUNT(*) AS n FROM budget_cis WHERE year = ?', year).n,
      orders: orderList(me, 'o.date BETWEEN ? AND ?', [`${year}-01-01`, `${year}-12-31`]).slice(0, 5),
    };
  }

  const refs = (me) => ({
    lines: all('SELECT id, year, name, description, amount, extra FROM budget_lines ORDER BY year DESC, extra, name COLLATE NOCASE').map((l) => ({ ...l, amount: euros(l.amount), extra: !!l.extra })),
    activities: all('SELECT a.*, (SELECT COUNT(*) FROM budget_projects WHERE activity_id = a.id) AS projects FROM budget_activities a ORDER BY code'),
    suppliers: all('SELECT * FROM budget_suppliers ORDER BY name COLLATE NOCASE'),
    cis: all(`${CI_SQL} ORDER BY c.code DESC`).map((c) => ({ ...ciView(c), lineIds: ciLines(c.id).map((l) => l.lineId) })),
    projects: projects(me).map(({ id, name, ciId }) => ({ id, name, ciId })),
    people: all("SELECT * FROM people WHERE budget_role != 'none' ORDER BY name COLLATE NOCASE").filter((p) => hub.isActive(p)).map(({ id, name }) => ({ id, name })),
  });

  // ---------- Alterações ----------
  /** Insere ou atualiza uma linha; devolve o id. */
  function store(table, id, values) {
    const keys = Object.keys(values);
    if (id) {
      run(`UPDATE budget_${table} SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, ...Object.values(values), id);
      return id;
    }
    return Number(run(`INSERT INTO budget_${table} (${keys.join(', ')}) VALUES (${keys.map(() => '?').join(', ')})`, ...Object.values(values)).lastInsertRowid);
  }
  const existing = (table, id) => (id ? row(table, id) : null);

  function saveLine(me, b) {
    const old = existing('lines', b.id);
    const name = text(b.name, 'Nome', { required: true });
    const year = old?.year ?? checkYear(b.year);
    if (get('SELECT 1 FROM budget_lines WHERE year = ? AND name = ? AND id IS NOT ?', year, name, b.id ?? null)) fail(`Já existe a rubrica "${name}" em ${year}.`);
    const amount = b.extra ? 0 : cents(b.amount, 'Orçamento');
    return tx(() => {
      const id = store('lines', b.id, { year, name, description: text(b.description, 'Descrição', { max: 500 }), amount, extra: b.extra ? 1 : 0 });
      audit(me, old ? 'Rubrica alterada' : 'Rubrica criada', `${name} (${year}) · ${b.extra ? 'extra budget' : `${old && old.amount !== amount ? `${money(old.amount)} → ` : ''}${money(amount)}`}`);
      return { id };
    });
  }
  function copyLines(me, year) {
    checkYear(year);
    if (get('SELECT 1 FROM budget_lines WHERE year = ?', year)) fail(`Já existem rubricas em ${year}.`);
    return tx(() => {
      const copied = run('INSERT INTO budget_lines (year, name, description, amount, extra) SELECT ?, name, description, amount, extra FROM budget_lines WHERE year = ?', year, year - 1).changes;
      if (!copied) fail(`Não há rubricas em ${year - 1} para copiar.`);
      audit(me, 'Rubricas copiadas', `${copied} rubricas de ${year - 1} para ${year}`);
      return { copied };
    });
  }
  function saveActivity(me, b) {
    const old = existing('activities', b.id);
    const code = text(b.code, 'Código', { required: true, max: 30 }), name = text(b.name, 'Nome', { required: true });
    unique('activities', 'code', code, b.id);
    return tx(() => {
      const id = store('activities', b.id, { code, name, department: text(b.department, 'Departamento') });
      audit(me, old ? 'Atividade alterada' : 'Atividade criada', `${code} · ${name}`);
      return { id };
    });
  }
  function saveSupplier(me, b) {
    const old = existing('suppliers', b.id);
    const name = text(b.name, 'Nome', { required: true }), nif = text(b.nif, 'NIF', { max: 20 });
    unique('suppliers', 'name', name, b.id);
    return tx(() => {
      const id = store('suppliers', b.id, { name, nif });
      audit(me, old ? 'Fornecedor alterado' : 'Fornecedor criado', name);
      return { id };
    });
  }

  function saveCi(me, b) {
    const old = existing('cis', b.id);
    if (old && !isLead(me)) fail('Só team leaders e managers podem alterar uma CI.', 403);
    const code = text(b.code, 'Designação', { required: true, max: 40 });
    if (!CI_CODE.test(code)) fail('Designação inválida. Use o formato ANO-NNN-DEPT, por exemplo 2026-001-BC.');
    unique('cis', 'code', code, b.id);
    const year = checkYear(Number(code.slice(0, 4)));
    const total = cents(b.total, 'Valor total');
    if (!total) fail('Indique o valor total da CI.');
    if (b.approvedOn && !isIsoDate(b.approvedOn)) fail('Data de aprovação inválida.');
    if (!Array.isArray(b.lines ?? [])) fail('Repartição inválida.');
    const parts = new Map();
    for (const x of b.lines ?? []) {
      const line = row('lines', x?.lineId);
      if (line.year !== year) fail(`A rubrica "${line.name}" é de ${line.year} e a CI é de ${year}.`);
      if (parts.has(line.id)) fail(`A rubrica "${line.name}" está repetida.`);
      parts.set(line.id, cents(x.amount, line.name));
    }
    return tx(() => {
      const id = store('cis', b.id, { code, year, description: text(b.description, 'Descrição', { max: 500 }), total, approved_on: b.approvedOn || null });
      run('DELETE FROM budget_ci_lines WHERE ci_id = ?', id);
      for (const [line, amount] of parts) run('INSERT INTO budget_ci_lines VALUES (?,?,?)', id, line, amount);
      audit(me, old ? 'CI alterada' : 'CI criada', `${code} · ${old && old.total !== total ? `${money(old.total)} → ` : ''}${money(total)}`);
      return { id };
    });
  }
  function deleteCi(me, id) {
    const c = row('cis', id);
    if (get('SELECT 1 FROM budget_orders WHERE ci_id = ? UNION SELECT 1 FROM budget_projects WHERE ci_id = ?', id, id)) fail('Esta CI tem projetos ou ordens de compra associados. Retire-os primeiro.');
    tx(() => { run('DELETE FROM budget_cis WHERE id = ?', id); audit(me, 'CI eliminada', `${c.code} · ${money(c.total)}`); });
  }

  function saveProject(me, b) {
    const old = b.id ? ownProject(me, b.id) : null;
    const name = text(b.name, 'Nome', { required: true });
    // Quem gere projetos só os pode criar em seu nome
    const manager = isLead(me) ? (b.managerId ?? me.id) : me.id;
    if (manager !== old?.manager_id && !refs(me).people.some((p) => p.id === manager)) fail('A pessoa responsável tem de ter acesso à gestão de budget.');
    return tx(() => {
      const id = store('projects', b.id, { name, description: text(b.description, 'Descrição', { max: 500 }), activity_id: optional('activities', b.activityId), manager_id: manager, ci_id: optional('cis', b.ciId) });
      audit(me, old ? 'Projeto alterado' : 'Projeto criado', name);
      return { id };
    });
  }
  function deleteProject(me, id) {
    const p = ownProject(me, id);
    if (get('SELECT 1 FROM budget_orders WHERE project_id = ?', id)) fail('Este projeto tem ordens de compra. Elimine-as ou mude-as de projeto primeiro.');
    tx(() => { run('DELETE FROM budget_projects WHERE id = ?', id); audit(me, 'Projeto eliminado', p.name); });
  }

  function editableOrder(me, id) {
    const o = row('orders', id);
    const owner = o.project_id ? row('projects', o.project_id).manager_id : null;
    if (!canEditOrder(me, { ...o, project_manager: owner })) fail('Só pode alterar as ordens de compra que registou ou dos seus projetos.', 403);
    return o;
  }
  function saveOrder(me, b) {
    const old = b.id ? editableOrder(me, b.id) : null;
    const number = text(b.number, 'Nº OC', { required: true, max: 50 });
    unique('orders', 'number', number, b.id);
    const amount = cents(b.amount, 'Valor', { negative: true }); // notas de crédito são negativas
    if (!amount) fail('Indique o valor da ordem de compra.');
    if (!VAT.includes(b.vatRate)) fail('Taxa de IVA inválida.');
    if (!isIsoDate(b.date)) fail('Indique a data da ordem de compra.');
    const projectId = optional('projects', b.projectId);
    if (projectId && projectId !== old?.project_id) ownProject(me, projectId);
    if (!b.lineId) fail('Escolha a rubrica.');
    const line = row('lines', b.lineId);
    const values = { number, description: text(b.description, 'Descrição', { max: 500 }), amount, vat_rate: b.vatRate, date: b.date, line_id: line.id, ci_id: optional('cis', b.ciId), project_id: projectId, supplier_id: optional('suppliers', b.supplierId) };
    return tx(() => {
      const id = store('orders', b.id, old ? values : { ...values, created_by: me.id });
      audit(me, old ? 'OC alterada' : 'OC registada', `${number} · ${line.name} · ${old && old.amount !== amount ? `${money(old.amount)} → ` : ''}${money(amount)}`);
      return { id };
    });
  }
  function deleteOrder(me, id) {
    const o = editableOrder(me, id);
    tx(() => { run('DELETE FROM budget_orders WHERE id = ?', id); audit(me, 'OC eliminada', `${o.number} · ${money(o.amount)}`); });
  }

  return { overview, lines, refs, orders, projects, project, cis, ci, saveLine, copyLines, saveActivity, saveSupplier, saveCi, deleteCi, saveProject, deleteProject, saveOrder, deleteOrder };
}

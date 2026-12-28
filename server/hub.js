import {
  addDays, addYears, eachDay, isIsoDate, isWeekend, nationalHolidays, todayInLisbon, weekStart, weekday, yearOf,
} from './dates.js';

export class AppError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (message, status = 400) => { throw new AppError(status, message); };

export const DEFAULT_RULES = {
  vacationDays: 25,
  toleranceDays: 1,
  personalHours: 14,
  hoursPerDay: 7,
  seniorityYears: 5,
  seniorityDays: 2,
  warnPct: 60,
  criticalPct: 50,
  minOfficeDays: 3,
  admissionDaysPerMonth: 2, // no ano de admissão, por cada mês completo de trabalho
  admissionMaxDays: 20,
  carryoverMonth: 4, // as férias por gozar podem ser usadas até ao fim deste mês; 0 = não transitam
};
const RULE_LIMITS = {
  vacationDays: [0, 60], toleranceDays: [0, 30], personalHours: [0, 200], hoursPerDay: [1, 12],
  seniorityYears: [0, 50], seniorityDays: [0, 30], warnPct: [0, 100], criticalPct: [0, 100], minOfficeDays: [0, 5], carryoverMonth: [0, 12],
  admissionDaysPerMonth: [0, 5], admissionMaxDays: [0, 60],
};
export const LEAVE_TYPES = {
  vacation: 'Férias', tolerance: 'Dia de tolerância', personal: 'Motivos Particulares', seniority: 'Dias de antiguidade',
};
export const BUDGET_ROLES = { none: 'sem acesso', project: 'gestor de projeto', lead: 'team leader', manager: 'manager' };
const DAY_NAMES = ['', 'seg', 'ter', 'qua', 'qui', 'sex'];
const pct = (n, total) => (total ? Math.round((n / total) * 1000) / 10 : 0);
const fmt = (iso) => iso.split('-').reverse().join('/');
const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

/** "03/08/2027 a 07/08/2027, 12/08/2027" */
function describeDates(dates) {
  const runs = [];
  for (const d of dates) {
    const last = runs.at(-1);
    if (last && addDays(last[1], 1) === d) last[1] = d;
    else runs.push([d, d]);
  }
  return runs.map(([a, b]) => (a === b ? fmt(a) : `${fmt(a)} a ${fmt(b)}`)).join(', ');
}

export function createHub(db, { today = todayInLisbon } = {}) {
  const all = (sql, ...a) => db.prepare(sql).all(...a);
  const get = (sql, ...a) => db.prepare(sql).get(...a);
  const run = (sql, ...a) => db.prepare(sql).run(...a);

  function tx(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  const audit = (actor, action, detail) =>
    run('INSERT INTO audit (at, actor_id, action, detail) VALUES (?,?,?,?)', new Date().toISOString(), actor?.id ?? null, action, detail);

  // ---------- Regras e feriados ----------
  function rules() {
    const r = { ...DEFAULT_RULES };
    for (const { key, value } of all('SELECT key, value FROM settings')) if (key in r) r[key] = value;
    return r;
  }

  function saveRules(actor, input) {
    const next = rules();
    const changes = [];
    for (const [key, [min, max]] of Object.entries(RULE_LIMITS)) {
      if (input[key] === undefined) continue;
      const v = input[key];
      if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max || (!Number.isInteger(v) && key !== 'hoursPerDay')) {
        fail('Há um valor inválido nas regras. Reveja os campos.');
      }
      if (next[key] !== v) changes.push(`${key}: ${next[key]} → ${v}`);
      next[key] = v;
    }
    if (next.criticalPct > next.warnPct) fail('O limite crítico não pode ser superior ao limite de atenção.');
    if (changes.length) {
      tx(() => {
        for (const [k, v] of Object.entries(next)) run('INSERT OR REPLACE INTO settings VALUES (?,?)', k, v);
        audit(actor, 'Regras alteradas', changes.join('; '));
      });
    }
    return next;
  }

  /** Cria os feriados nacionais de um ano uma única vez; o que a gestão apagar depois não volta a aparecer. */
  function ensureHolidays(year) {
    if (get('SELECT 1 FROM holiday_years WHERE year = ?', year)) return;
    tx(() => {
      run('INSERT INTO holiday_years VALUES (?)', year);
      for (const h of nationalHolidays(year)) run('INSERT OR IGNORE INTO holidays VALUES (?,?)', h.date, h.name);
    });
  }
  function holidays(from, to) {
    for (let y = yearOf(from); y <= yearOf(to); y++) ensureHolidays(y);
    return new Map(all('SELECT date, name FROM holidays WHERE date BETWEEN ? AND ? ORDER BY date', from, to).map((h) => [h.date, h.name]));
  }

  function addHoliday(actor, { date, name }) {
    checkDate(date);
    name = String(name ?? '').trim().slice(0, 80);
    if (!name) fail('Indique o nome do feriado.');
    if (holidays(date, date).has(date)) fail('Já existe um feriado nesse dia.');
    return tx(() => {
      run('INSERT INTO holidays VALUES (?,?)', date, name);
      const affected = all('SELECT p.name FROM leave_days l JOIN people p ON p.id = l.person_id WHERE l.date = ?', date).map((x) => x.name);
      run('DELETE FROM leave_days WHERE date = ?', date);
      audit(actor, 'Feriado adicionado', `${fmt(date)} · ${name}${affected.length ? ` · ausências devolvidas a: ${affected.join(', ')}` : ''}`);
      return { refunded: affected };
    });
  }
  function removeHoliday(actor, date) {
    checkDate(date);
    const name = holidays(date, date).get(date) ?? fail('Feriado não encontrado.', 404);
    tx(() => {
      run('DELETE FROM holidays WHERE date = ?', date);
      audit(actor, 'Feriado removido', `${fmt(date)} · ${name}`);
    });
  }

  function checkDate(date) {
    const y = yearOf(today());
    if (!isIsoDate(date)) fail('Data inválida.');
    if (yearOf(date) < y - 1 || yearOf(date) > y + 2) fail(`Só pode usar datas entre ${y - 1} e ${y + 2}.`);
  }

  // ---------- Pessoas ----------
  const isActive = (p, date = today()) => p.start_date <= date && (!p.end_date || p.end_date >= date);
  const person = (id) => get('SELECT * FROM people WHERE id = ?', id) ?? fail('Pessoa não encontrada.', 404);
  const publicPerson = (p) => ({ id: p.id, name: p.name, email: p.email, role: p.role, budgetRole: p.budget_role, startDate: p.start_date });

  function listPeople() {
    return all('SELECT * FROM people ORDER BY name COLLATE NOCASE').map((p) => ({
      ...publicPerson(p), endDate: p.end_date, seniorityOverride: p.seniority_override,
      hasAccess: !!p.password_hash, active: isActive(p),
    }));
  }

  function savePerson(actor, id, input) {
    const name = String(input.name ?? '').trim();
    const email = String(input.email ?? '').trim().toLowerCase();
    const { role, startDate } = input;
    const endDate = input.endDate || null;
    const override = input.seniorityOverride ?? null;
    const budgetRole = input.budgetRole ?? (id ? person(id).budget_role : role === 'manager' ? 'manager' : 'none');
    if (!name || name.length > 100) fail('Indique o nome da pessoa.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) fail('Indique um email válido.');
    if (!['member', 'manager'].includes(role)) fail('Perfil inválido.');
    if (!['none', 'project', 'lead', 'manager'].includes(budgetRole)) fail('Perfil de budget inválido.');
    if (!isIsoDate(startDate)) fail('Indique a data de admissão.');
    if (endDate !== null && (!isIsoDate(endDate) || endDate < startDate)) fail('A data de saída tem de ser posterior à admissão.');
    if (![null, 0, 1].includes(override)) fail('Opção de antiguidade inválida.');
    if (get('SELECT 1 FROM people WHERE email = ? AND id IS NOT ?', email, id ?? null)) fail('Já existe uma pessoa com esse email.');
    return tx(() => {
      if (id) {
        person(id);
        run('UPDATE people SET name=?, email=?, role=?, start_date=?, end_date=?, seniority_override=?, budget_role=? WHERE id=?',
          name, email, role, startDate, endDate, override, budgetRole, id);
      } else {
        id = Number(run('INSERT INTO people (name,email,role,start_date,end_date,seniority_override,budget_role,created_on) VALUES (?,?,?,?,?,?,?,?)',
          name, email, role, startDate, endDate, override, budgetRole, today()).lastInsertRowid);
      }
      // Exige um gestor sem data de saída, para que ninguém fique sem acesso à gestão
      if (actor && !all("SELECT * FROM people WHERE role='manager' AND end_date IS NULL").some((p) => isActive(p))) {
        fail('Tem de existir pelo menos uma pessoa ativa com perfil de gestão.');
      }
      audit(actor, actor ? 'Pessoa guardada' : 'Pessoa criada na instalação', `${name} · ${role === 'manager' ? 'Gestão' : 'Equipa'} · budget: ${BUDGET_ROLES[budgetRole]} · admissão ${fmt(startDate)}${endDate ? ` · saída ${fmt(endDate)}` : ''}`);
      return id;
    });
  }

  // ---------- Férias ----------
  /** Primeiro dia em que a pessoa pode usar os dias de antiguidade; null = sem direito. */
  function seniorityFrom(p, r) {
    if (p.seniority_override === 0) return null;
    return p.seniority_override === 1 ? p.start_date : addYears(p.start_date, r.seniorityYears);
  }

  /** Direito anual de cada tipo: o valor automático e o que a pessoa indicou no perfil (se indicou). */
  function entitlement(p, year, r = rules()) {
    const joined = yearOf(p.start_date);
    const month = Number(p.start_date.slice(5, 7));
    const fullMonths = p.start_date.endsWith('-01') ? 13 - month : 12 - month;
    const senior = seniorityFrom(p, r);
    const auto = {
      vacation: year < joined ? 0 : year === joined ? Math.min(r.admissionMaxDays, fullMonths * r.admissionDaysPerMonth) : r.vacationDays,
      tolerance: r.toleranceDays,
      personal: r.personalHours,
      seniority: senior !== null && senior <= `${year}-12-31` ? r.seniorityDays : 0,
    };
    const declared = new Map(all('SELECT type, amount FROM entitlements WHERE person_id = ? AND year = ?', p.id, year).map((x) => [x.type, x.amount]));
    return Object.fromEntries(Object.keys(LEAVE_TYPES).map((t) => [t, { auto: auto[t], declared: declared.get(t) ?? null, total: declared.get(t) ?? auto[t] }]));
  }

  const profile = (me, year) => {
    checkDate(`${year}-01-01`);
    const e = entitlement(me, year);
    return { ...publicPerson(me), year, admissionYear: yearOf(me.start_date) === year, entitlement: Object.keys(e).map((type) => ({ type, label: LEAVE_TYPES[type], unit: type === 'personal' ? 'h' : 'd', ...e[type] })) };
  };

  /** A pessoa indica os dias a que tem direito num ano; null repõe o cálculo automático. */
  function saveEntitlement(me, { year, values }) {
    checkDate(`${year}-01-01`);
    if (!values || typeof values !== 'object') fail('Pedido inválido.');
    const limits = { vacation: 'vacationDays', tolerance: 'toleranceDays', personal: 'personalHours', seniority: 'seniorityDays' };
    for (const [type, rule] of Object.entries(limits)) {
      const v = values[type] ?? null, [min, max] = RULE_LIMITS[rule];
      if (v !== null && (typeof v !== 'number' || !(v >= min && v <= max) || !Number.isInteger(type === 'personal' ? v * 2 : v))) {
        fail(`${LEAVE_TYPES[type]}: indique um valor entre ${min} e ${max}.`);
      }
    }
    // Inclui os anos seguintes, porque baixar o direito também reduz os dias que transitam
    const snapshot = () => [0, 1, 2, 3].flatMap((n) => balances(me, year + n).map((b) => ({ label: b.label, year: year + n, left: b.left })));
    const before = snapshot(), old = entitlement(me, year);
    tx(() => {
      const changes = [];
      for (const type of Object.keys(limits)) {
        const v = values[type] ?? null;
        if (v === old[type].declared) continue;
        if (v === null) run('DELETE FROM entitlements WHERE person_id = ? AND year = ? AND type = ?', me.id, year, type);
        else run('INSERT OR REPLACE INTO entitlements VALUES (?,?,?,?)', me.id, year, type, v);
        const unit = type === 'personal' ? 'h' : '';
        changes.push(`${LEAVE_TYPES[type]}: ${old[type].total}${unit} → ${v === null ? `automático (${old[type].auto}${unit})` : `${v}${unit}`}`);
      }
      snapshot().forEach((b, i) => {
        if (b.left < 0 && b.left < before[i].left) fail(`${b.label} de ${b.year}: já tem mais marcado do que isso. Desmarque primeiro.`);
      });
      if (changes.length) audit(me, 'Direito a férias alterado', `${year} · ${changes.join('; ')}`);
    });
  }

  /** Dias de férias vindos do ano anterior. confirmed = false quando o hub não tem dados para os calcular. */
  function carryover(p, year, r) {
    if (!r.carryoverMonth) return null;
    const until = addDays(r.carryoverMonth === 12 ? `${year + 1}-01-01` : `${year}-${String(r.carryoverMonth + 1).padStart(2, '0')}-01`, -1);
    const manual = get('SELECT days FROM carryovers WHERE person_id = ? AND year = ?', p.id, year);
    if (manual) return { total: manual.days, manual: true, confirmed: true, until };
    if (yearOf(p.start_date) >= year) return { total: 0, manual: false, confirmed: true, until };
    // Só há histórico fiável se a pessoa já usava o hub no início do ano anterior (ou desde a admissão)
    const known = [`${year - 1}-04-30`, p.start_date].sort()[1];
    if (p.created_on > known) return { total: 0, manual: false, confirmed: false, until };
    return { total: Math.max(0, vacation(p, year - 1, r).left), manual: false, confirmed: true, until };
  }

  /** Férias base de um ano. Até à data limite, gastam-se primeiro os dias transitados. */
  function vacation(p, year, r) {
    const count = (to) => get("SELECT COUNT(*) AS n FROM leave_days WHERE person_id = ? AND type = 'vacation' AND date BETWEEN ? AND ?", p.id, `${year}-01-01`, to).n;
    const carry = carryover(p, year, r);
    const fromCarry = carry ? Math.min(carry.total, count(carry.until)) : 0;
    const used = count(`${year}-12-31`) - fromCarry;
    const { total } = entitlement(p, year, r).vacation;
    return { total, used, left: total - used, carry: carry && { ...carry, used: fromCarry, left: carry.total - fromCarry } };
  }

  function setCarryover(actor, { id, year, days }) {
    const p = person(Number(id));
    checkDate(`${year}-01-01`);
    if (days !== null && (!Number.isInteger(days) || days < 0 || days > 60)) fail('Indique um número de dias entre 0 e 60.');
    tx(() => {
      if (days === null) run('DELETE FROM carryovers WHERE person_id = ? AND year = ?', p.id, year);
      else run('INSERT OR REPLACE INTO carryovers VALUES (?,?,?)', p.id, year, days);
      audit(actor, 'Dias transitados alterados', `${p.name} · ${year - 1} para ${year}: ${days === null ? 'cálculo automático' : `${days} ${days === 1 ? 'dia' : 'dias'}`}`);
    });
  }

  function balances(p, year) {
    const r = rules();
    const from = seniorityFrom(p, r);
    const right = entitlement(p, year, r);
    const used = { vacation: 0, tolerance: 0, personal: 0, seniority: 0 };
    for (const l of all('SELECT type, hours FROM leave_days WHERE person_id = ? AND date BETWEEN ? AND ?', p.id, `${year}-01-01`, `${year}-12-31`)) {
      used[l.type] += l.type === 'personal' ? (l.hours ?? r.hoursPerDay) : 1;
    }
    return Object.keys(LEAVE_TYPES).map((type) => ({
      type, label: LEAVE_TYPES[type], unit: type === 'personal' ? 'h' : 'd',
      total: right[type].total, used: used[type], left: right[type].total - used[type], declared: right[type].declared !== null,
      ...(type === 'seniority' && { eligibleFrom: right.seniority.declared === null ? from : null }),
      ...(type === 'vacation' && vacation(p, year, r)),
    }));
  }

  function checkDates(dates) {
    if (!Array.isArray(dates) || !dates.length || dates.length > 366) fail('Escolha pelo menos um dia.');
    dates.forEach(checkDate);
    return [...new Set(dates)].sort();
  }

  /** Marca (ou altera) as férias do próprio. É tudo ou nada. */
  function bookLeave(me, { dates, type, hours }) {
    dates = checkDates(dates);
    if (!Object.hasOwn(LEAVE_TYPES, type)) fail('Tipo de ausência inválido.');
    const r = rules();
    let partial = null;
    if (hours !== undefined && hours !== null) {
      if (type !== 'personal') fail('Só os Motivos Particulares podem ser marcados em horas.');
      if (typeof hours !== 'number' || !(hours > 0) || hours > r.hoursPerDay || !Number.isInteger(hours * 2)) {
        fail(`Indique entre 0,5 e ${r.hoursPerDay} horas, em blocos de meia hora.`);
      }
      if (hours < r.hoursPerDay) partial = hours;
    }
    const hol = holidays(dates[0], dates.at(-1));
    const senFrom = seniorityFrom(me, r);
    for (const d of dates) {
      if (isWeekend(d)) fail(`${fmt(d)} é fim de semana.`);
      if (hol.has(d)) fail(`${fmt(d)} é feriado (${hol.get(d)}). Não é preciso marcar férias.`);
      if (!isActive(me, d)) fail(`${fmt(d)} está fora do seu período no departamento.`);
      // Quem indicou o direito no perfil pode usá-lo em qualquer altura do ano
      if (type === 'seniority' && entitlement(me, yearOf(d), r).seniority.declared === null && (senFrom === null || d < senFrom)) {
        fail(senFrom ? `Só pode usar os dias de antiguidade a partir de ${fmt(senFrom)}.` : 'Não tem direito a dias de antiguidade.');
      }
    }
    // Marcar férias num ano pode reduzir os dias que transitam para os seguintes
    const years = [...new Set(dates.map(yearOf))];
    const later = type !== 'vacation' ? [] : [1, 2, 3].map((n) => years[0] + n).filter((y) => !years.includes(y))
      .map((year) => ({ year, left: vacation(me, year, r).left }));
    tx(() => {
      for (const d of dates) run('INSERT OR REPLACE INTO leave_days VALUES (?,?,?,?)', me.id, d, type, partial);
      for (const year of years) {
        const b = balances(me, year).find((x) => x.type === type);
        if (b.left < 0) {
          const unit = b.unit === 'h' ? 'h' : b.left === -1 ? ' dia' : ' dias';
          fail(`Excede o saldo de ${b.label} de ${year} em ${String(-b.left).replace('.', ',')}${unit}.${b.carry?.left > 0 ? ` Os dias de ${year - 1} só podem ser usados até ${fmt(b.carry.until)}.` : ''}`);
        }
      }
      for (const { year, left } of later) {
        const after = vacation(me, year, r).left;
        if (after < 0 && after < left) fail(`Já contou com estes dias para as férias marcadas no início de ${year}. Desmarque-as primeiro.`);
      }
      audit(me, 'Férias marcadas', `${LEAVE_TYPES[type]}${partial ? ` (${partial}h por dia)` : ''} · ${describeDates(dates)}`);
    });
  }

  function cancelLeave(me, { dates }) {
    dates = checkDates(dates);
    tx(() => {
      const removed = dates.filter((d) => run('DELETE FROM leave_days WHERE person_id = ? AND date = ?', me.id, d).changes);
      if (!removed.length) fail('Não tem férias marcadas nesses dias.');
      audit(me, 'Férias desmarcadas', describeDates(removed));
    });
  }

  const myLeave = (me, year) => ({
    year,
    balances: balances(me, year),
    days: all('SELECT date, type, hours FROM leave_days WHERE person_id = ? AND date BETWEEN ? AND ? ORDER BY date', me.id, `${year}-01-01`, `${year}-12-31`),
  });

  // ---------- Escritório ----------
  const parseDays = (s) => s.split(',').filter(Boolean).map(Number);

  /** Dias habituais em vigor numa semana. Antes do primeiro registo, assume-se esse primeiro. */
  function scheduleAt(schedules, week) {
    return (schedules.findLast((s) => s.effective_from <= week) ?? schedules[0])?.days ?? null;
  }

  /** Carrega de uma vez tudo o que é preciso para calcular um intervalo. */
  function load(from, to) {
    const group = (rows) => {
      const m = new Map();
      for (const x of rows) (m.get(x.person_id) ?? m.set(x.person_id, []).get(x.person_id)).push(x);
      return m;
    };
    const leave = new Map();
    for (const l of all('SELECT * FROM leave_days WHERE date BETWEEN ? AND ?', from, to)) leave.set(`${l.person_id}|${l.date}`, l);
    const weeks = new Map();
    for (const w of all('SELECT * FROM office_weeks WHERE week_start BETWEEN ? AND ?', weekStart(from), to)) {
      weeks.set(`${w.person_id}|${w.week_start}`, { ...w, dates: JSON.parse(w.dates) });
    }
    const schedules = group(all('SELECT * FROM schedules ORDER BY effective_from').map((s) => ({ ...s, days: parseDays(s.days) })));
    return { holidays: holidays(from, to), leave, weeks, schedules };
  }
  const isAway = (data, id, d) => { const l = data.leave.get(`${id}|${d}`); return !!l && l.hours === null; };

  /** Estado de uma semana. O bloqueio e o desvio são sempre recalculados, por isso refletem alterações posteriores às férias. */
  function weekState(p, week, data) {
    const days = eachDay(week, addDays(week, 4)).map((date) => {
      const holiday = data.holidays.get(date);
      const blocked = holiday ?? (isAway(data, p.id, date) ? 'Férias' : isActive(p, date) ? null : 'Fora do departamento');
      return { date, blocked };
    });
    const free = new Set(days.filter((d) => !d.blocked).map((d) => d.date));
    const standard = scheduleAt(data.schedules.get(p.id) ?? [], week);
    const expected = days.filter((d) => free.has(d.date) && standard?.includes(weekday(d.date))).map((d) => d.date);
    const rec = data.weeks.get(`${p.id}|${week}`);
    const office = rec ? rec.dates.filter((d) => free.has(d)) : expected;
    const deviates = !!rec && !sameList(office, expected);
    return {
      week, standard, days, expected, office, deviates,
      justification: rec?.justification ?? '',
      // 'review': as férias ou os dias habituais mudaram depois do registo e falta justificar a diferença
      status: !rec ? 'pending' : deviates && !rec.justification ? 'review' : 'done',
    };
  }

  function checkWeek(week) {
    checkDate(week);
    if (weekday(week) !== 1) fail('A semana tem de começar numa segunda-feira.');
  }

  function saveSchedule(me, { days, from }) {
    const r = rules();
    if (!Array.isArray(days) || days.some((d) => ![1, 2, 3, 4, 5].includes(d))) fail('Dias inválidos.');
    days = [...new Set(days)].sort();
    if (days.length < r.minOfficeDays) fail(`Escolha pelo menos ${r.minOfficeDays} dias por semana.`);
    checkWeek(from);
    if (from < weekStart(today())) fail('Os dias habituais só podem mudar a partir da semana atual.');
    tx(() => {
      run('DELETE FROM schedules WHERE person_id = ? AND effective_from >= ?', me.id, from);
      run('INSERT INTO schedules VALUES (?,?,?)', me.id, from, days.join(','));
      audit(me, 'Dias habituais alterados', `${days.map((d) => DAY_NAMES[d]).join(', ')} · a partir de ${fmt(from)}`);
    });
  }

  function saveWeek(me, week, { dates, justification }) {
    checkWeek(week);
    if (!Array.isArray(dates)) fail('Dias inválidos.');
    dates = [...new Set(dates)].sort();
    justification = String(justification ?? '').trim();
    if (justification.length > 500) fail('A justificação pode ter até 500 caracteres.');
    const state = weekState(me, week, load(week, addDays(week, 6)));
    if (!state.standard) fail('Defina primeiro os seus dias habituais de escritório.');
    for (const d of dates) {
      const day = state.days.find((x) => x.date === d) ?? fail('Há um dia que não pertence a esta semana.');
      if (day.blocked) fail(`${fmt(d)} está bloqueado: ${day.blocked}.`);
    }
    const deviates = !sameList(dates, state.expected);
    if (deviates && !justification) fail('Alterou os seus dias habituais. Indique a justificação.');
    if (!deviates) justification = '';
    tx(() => {
      run('INSERT OR REPLACE INTO office_weeks VALUES (?,?,?,?,?)', me.id, week, JSON.stringify(dates), justification, new Date().toISOString());
      audit(me, 'Semana registada', `Semana de ${fmt(week)} · ${dates.map((d) => DAY_NAMES[weekday(d)]).join(', ') || 'sem idas ao escritório'}${justification ? ` · ${justification}` : ''}`);
    });
  }

  function myOffice(me, week) {
    checkWeek(week);
    const current = weekStart(today());
    const from = addDays(current, -56), to = addDays(current, 34);
    const data = load(from, to);
    const first = weekStart(me.start_date > me.created_on ? me.start_date : me.created_on);
    const recent = [];
    for (let w = addDays(current, 28); w >= from; w = addDays(w, -7)) {
      const s = weekState(me, w, data);
      if (s.status === 'pending' && w < first) continue;
      recent.push({ week: w, status: s.status, office: s.office, deviates: s.deviates });
    }
    const schedules = data.schedules.get(me.id) ?? [];
    return {
      ...weekState(me, week, load(week, addDays(week, 6))),
      currentWeek: current,
      schedules: schedules.map((s) => ({ from: s.effective_from, days: s.days })),
      recent,
    };
  }

  /** Semanas já terminadas que faltam registar ou rever (últimas 8). */
  function overdueWeeks(p, data) {
    const current = weekStart(today());
    const first = weekStart(p.start_date > p.created_on ? p.start_date : p.created_on);
    const out = [];
    for (let w = addDays(current, -56); w < current; w = addDays(w, 7)) {
      if (w < first) continue;
      const s = weekState(p, w, data);
      if (s.status !== 'done' && s.days.some((d) => !d.blocked)) out.push({ week: w, status: s.status });
    }
    return out;
  }

  // ---------- Calendário ----------
  function calendar(viewer, from, to) {
    if (!isIsoDate(from) || !isIsoDate(to) || to < from || to > addDays(from, 370)) fail('Período inválido.');
    checkDate(from); checkDate(to);
    const r = rules();
    const data = load(from, to);
    const people = all('SELECT * FROM people WHERE start_date <= ? AND (end_date IS NULL OR end_date >= ?) ORDER BY name COLLATE NOCASE', to, from);
    const rows = people.map((p) => ({ id: p.id, name: p.name, cells: {} }));
    const states = new Map();
    const days = eachDay(from, to).map((date) => {
      const holiday = data.holidays.get(date) ?? null;
      const off = isWeekend(date) || !!holiday;
      const day = { date, holiday, weekend: isWeekend(date), team: 0, away: 0, office: 0 };
      people.forEach((p, i) => {
        if (!isActive(p, date)) { rows[i].cells[date] = { inactive: true }; return; }
        day.team++;
        if (off) return;
        const cell = {};
        const l = data.leave.get(`${p.id}|${date}`);
        if (l) {
          cell.leave = l.hours === null ? 'full' : 'partial';
          // O motivo da ausência só é visível para o próprio e para a gestão
          if (viewer.id === p.id || viewer.role === 'manager') Object.assign(cell, { type: l.type, hours: l.hours });
          if (l.hours === null) day.away++;
        }
        const key = `${p.id}|${weekStart(date)}`;
        const week = states.get(key) ?? states.set(key, weekState(p, weekStart(date), data)).get(key);
        if (week.office.includes(date)) {
          cell.office = week.status === 'pending' ? 'expected' : 'registered';
          day.office++;
        }
        if (cell.leave || cell.office) rows[i].cells[date] = cell;
      });
      const workingPct = day.team ? ((day.team - day.away) / day.team) * 100 : 100;
      return {
        ...day, awayPct: pct(day.away, day.team), workingPct: day.team ? pct(day.team - day.away, day.team) : 100, officePct: pct(day.office, day.team),
        level: off || !day.away ? 'ok' : workingPct < r.criticalPct ? 'critical' : workingPct < r.warnPct ? 'warn' : 'ok',
      };
    });
    return { from, to, days, people: rows, rules: r };
  }

  // ---------- Resumos ----------
  function home(me) {
    const t = today();
    const cal = calendar(me, t, t);
    const day = cal.days[0];
    const names = (test) => cal.people.filter((p) => test(p.cells[t] ?? {})).map((p) => p.name);
    const current = weekStart(t);
    const data = load(addDays(current, -56), addDays(current, 6));
    const next = get('SELECT date FROM leave_days WHERE person_id = ? AND date >= ? AND hours IS NULL ORDER BY date LIMIT 1', me.id, t);
    return {
      today: t, day,
      away: names((c) => c.leave === 'full'), office: names((c) => c.office),
      balances: balances(me, yearOf(t)), nextLeave: next?.date ?? null,
      hasSchedule: !!data.schedules.get(me.id), overdue: overdueWeeks(me, data),
      week: weekState(me, current, data),
    };
  }

  function monitor(viewer, year) {
    checkDate(`${year}-01-01`);
    const { days } = calendar(viewer, `${year}-01-01`, `${year}-12-31`);
    const work = days.filter((d) => !d.weekend && !d.holiday);
    const months = Array.from({ length: 12 }, (_, m) => {
      const list = work.filter((d) => Number(d.date.slice(5, 7)) === m + 1);
      return {
        month: m + 1,
        absences: list.reduce((n, d) => n + d.away, 0),
        lowest: Math.min(100, ...list.map((d) => d.workingPct)),
        warn: list.filter((d) => d.level === 'warn').length,
        critical: list.filter((d) => d.level === 'critical').length,
      };
    });
    const problemWeeks = [];
    for (const d of work) {
      if (d.level === 'ok') continue;
      const w = weekStart(d.date);
      let entry = problemWeeks.at(-1);
      if (entry?.week !== w) problemWeeks.push(entry = { week: w, lowest: 100, days: [] });
      entry.days.push({ date: d.date, level: d.level, workingPct: d.workingPct, away: d.away, team: d.team });
      entry.lowest = Math.min(entry.lowest, d.workingPct);
    }

    const t = today(), current = weekStart(t);
    const from = addDays(current, -56);
    const recent = calendar(viewer, from < `${yearOf(t) - 1}-01-01` ? `${yearOf(t) - 1}-01-01` : from, addDays(current, 6)).days.filter((d) => !d.weekend && !d.holiday);
    const avg = (list) => ({ people: list.length ? Math.round((list.reduce((n, d) => n + d.office, 0) / list.length) * 10) / 10 : 0, pct: list.length ? Math.round(list.reduce((n, d) => n + d.officePct, 0) / list.length) : 0 });
    const officeByWeekday = [1, 2, 3, 4, 5].map((n) => ({ weekday: n, ...avg(recent.filter((d) => weekday(d.date) === n)) }));
    const officeByWeek = [...new Set(recent.map((d) => weekStart(d.date)))].map((w) => ({ week: w, ...avg(recent.filter((d) => weekStart(d.date) === w)) }));

    const data = load(from, addDays(current, 34));
    const team = all('SELECT * FROM people ORDER BY name COLLATE NOCASE').filter((p) => isActive(p));
    const deviations = [];
    for (const p of team) {
      for (const w of data.weeks.values()) {
        if (w.person_id !== p.id) continue;
        const s = weekState(p, w.week_start, data);
        if (s.deviates) deviations.push({ name: p.name, week: s.week, expected: s.expected, office: s.office, justification: s.justification });
      }
    }
    deviations.sort((a, b) => (a.week < b.week ? 1 : a.week > b.week ? -1 : a.name.localeCompare(b.name, 'pt')));
    return {
      year, months, problemWeeks, officeByWeekday, officeByWeek, deviations,
      people: team.map((p) => ({
        id: p.id, name: p.name, balances: balances(p, year),
        hasSchedule: !!data.schedules.get(p.id), overdue: overdueWeeks(p, data).length,
      })),
    };
  }

  const auditLog = (before) => all(`SELECT a.id, a.at, a.action, a.detail, p.name AS actor FROM audit a
    LEFT JOIN people p ON p.id = a.actor_id WHERE a.id < ? ORDER BY a.id DESC LIMIT 100`, before ?? Number.MAX_SAFE_INTEGER);

  return {
    today, isActive, person, publicPerson, rules, saveRules,
    listHolidays: (year) => { checkDate(`${year}-01-01`); return [...holidays(`${year}-01-01`, `${year}-12-31`)].map(([date, name]) => ({ date, name })); },
    addHoliday, removeHoliday, listPeople, savePerson,
    myLeave: (me, year) => { checkDate(`${year}-01-01`); return myLeave(me, year); },
    profile, saveEntitlement, setCarryover, bookLeave, cancelLeave, myOffice, saveSchedule, saveWeek, calendar, home, monitor, auditLog, audit, tx,
  };
}

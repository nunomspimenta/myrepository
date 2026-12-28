// Rotas comuns à versão com servidor e à versão local (sem dependências do Node).
import { AppError } from './hub.js';

const LEVELS = {
  member: () => true,
  manager: (p) => p.role === 'manager',
  budget: (p) => p.budget_role !== 'none',
  'budget-lead': (p) => ['lead', 'manager'].includes(p.budget_role),
  'budget-manager': (p) => p.budget_role === 'manager',
};
export function checkAccess(access, me) {
  if (!LEVELS[access](me)) throw new AppError(403, 'Não tem permissão para aceder a esta área.');
}

export function hubRoutes(hub, onCreated = (id) => ({ id })) {
  // [método, caminho, acesso, função]
  return [
    ['GET', '/api/me', 'member', ({ me }) => ({ ...hub.publicPerson(me), today: hub.today(), rules: hub.rules() })],
    ['GET', '/api/home', 'member', ({ me }) => hub.home(me)],
    ['GET', '/api/calendar', 'member', ({ me, query }) => hub.calendar(me, query.get('from'), query.get('to'))],
    // Férias e escritório: a pessoa é sempre a da sessão, nunca um parâmetro do pedido
    ['GET', '/api/leave', 'member', ({ me, query }) => hub.myLeave(me, Number(query.get('year')))],
    ['POST', '/api/leave', 'member', ({ me, body }) => hub.bookLeave(me, body)],
    ['POST', '/api/leave/cancel', 'member', ({ me, body }) => hub.cancelLeave(me, body)],
    ['GET', '/api/profile', 'member', ({ me, query }) => hub.profile(me, Number(query.get('year')))],
    ['POST', '/api/profile/entitlement', 'member', ({ me, body }) => hub.saveEntitlement(me, { ...body, year: Number(body.year) })],
    ['GET', '/api/office', 'member', ({ me, query }) => hub.myOffice(me, query.get('week'))],
    ['POST', '/api/office/week', 'member', ({ me, body }) => hub.saveWeek(me, body.week, body)],
    ['POST', '/api/office/schedule', 'member', ({ me, body }) => hub.saveSchedule(me, body)],

    ['GET', '/api/admin/monitor', 'manager', ({ me, query }) => hub.monitor(me, Number(query.get('year')))],
    ['GET', '/api/admin/people', 'manager', () => hub.listPeople()],
    ['POST', '/api/admin/people', 'manager', ({ me, body }) => onCreated(hub.savePerson(me, null, body))],
    ['POST', '/api/admin/people/update', 'manager', ({ me, body }) => { hub.savePerson(me, hub.person(Number(body.id)).id, body); }],
    ['POST', '/api/admin/carryover', 'manager', ({ me, body }) => hub.setCarryover(me, body)],
    ['GET', '/api/admin/holidays', 'manager', ({ query }) => hub.listHolidays(Number(query.get('year')))],
    ['POST', '/api/admin/holidays', 'manager', ({ me, body }) => hub.addHoliday(me, body)],
    ['POST', '/api/admin/holidays/remove', 'manager', ({ me, body }) => hub.removeHoliday(me, body.date)],
    ['POST', '/api/admin/rules', 'manager', ({ me, body }) => hub.saveRules(me, body)],
    ['GET', '/api/admin/audit', 'manager', ({ query }) => hub.auditLog(query.has('before') ? Number(query.get('before')) : undefined)],
  ];
}

export function budgetRoutes(b) {
  return [
    ['GET', '/api/budget/overview', 'budget', ({ me, query }) => b.overview(me, Number(query.get('year')))],
    ['GET', '/api/budget/lines', 'budget-lead', ({ query }) => b.lines(Number(query.get('year')), query.get('from'), query.get('to'))],
    ['GET', '/api/budget/refs', 'budget', ({ me }) => b.refs(me)],
    ['GET', '/api/budget/orders', 'budget', ({ me, query }) => b.orders(me, query.get('from'), query.get('to'))],
    ['POST', '/api/budget/orders', 'budget', ({ me, body }) => b.saveOrder(me, body)],
    ['POST', '/api/budget/orders/delete', 'budget', ({ me, body }) => b.deleteOrder(me, body.id)],
    ['GET', '/api/budget/projects', 'budget', ({ me }) => b.projects(me)],
    ['GET', '/api/budget/project', 'budget', ({ me, query }) => b.project(me, Number(query.get('id')))],
    ['POST', '/api/budget/projects', 'budget', ({ me, body }) => b.saveProject(me, body)],
    ['POST', '/api/budget/projects/delete', 'budget', ({ me, body }) => b.deleteProject(me, body.id)],
    ['GET', '/api/budget/cis', 'budget', ({ query }) => b.cis(Number(query.get('year')))],
    ['GET', '/api/budget/ci', 'budget', ({ me, query }) => b.ci(me, Number(query.get('id')))],
    ['POST', '/api/budget/cis', 'budget', ({ me, body }) => b.saveCi(me, body)],
    ['POST', '/api/budget/cis/delete', 'budget-lead', ({ me, body }) => b.deleteCi(me, body.id)],
    ['POST', '/api/budget/lines', 'budget-manager', ({ me, body }) => b.saveLine(me, body)],
    ['POST', '/api/budget/lines/copy', 'budget-manager', ({ me, body }) => b.copyLines(me, body.year)],
    ['POST', '/api/budget/activities', 'budget-manager', ({ me, body }) => b.saveActivity(me, body)],
    ['POST', '/api/budget/suppliers', 'budget-manager', ({ me, body }) => b.saveSupplier(me, body)],
  ];
}

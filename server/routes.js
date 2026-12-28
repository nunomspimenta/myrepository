// Rotas comuns à versão com servidor e à versão local (sem dependências do Node).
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

import { h, api, act, toast, field, fmtFull, num, pageHead, stepper } from './ui.js';

const view = { year: null };

export async function profilePage({ me, refresh }) {
  const thisYear = Number(me.today.slice(0, 4));
  view.year ??= thisYear;
  const y = view.year;
  const d = await api(`/profile?year=${y}`);
  const go = (n) => (n >= thisYear - 1 && n <= thisYear + 2 ? () => { view.year = n; refresh(); } : null);
  const inputs = d.entitlement.map((e) => [e, h('input', { type: 'number', min: 0, step: e.unit === 'h' ? 0.5 : 1, value: e.declared ?? '', placeholder: String(e.auto) })]);
  const save = h('button', { class: 'primary' }, 'Guardar');
  const send = (values) => async () => {
    await api('/profile/entitlement', { year: y, values });
    toast('Perfil guardado.');
    refresh();
  };
  return [
    pageHead('O meu perfil', `${d.email} · Admissão a ${fmtFull(d.startDate)}`, stepper(String(y), go(y - 1), go(y + 1))),
    h('section', { class: 'card narrow' }, h('h2', null, `Dias a que tenho direito em ${y}`),
      h('p', { class: 'muted' }, 'Os valores são calculados a partir da sua data de admissão. Se algum não estiver certo, indique aqui o valor correto. A gestão vê os valores que alterar.'),
      d.admissionYear && h('p', { class: 'muted' }, `${y} é o seu ano de admissão: recebe ${num(me.rules.admissionDaysPerMonth)} dias úteis por cada mês completo de trabalho, até ${num(me.rules.admissionMaxDays)} dias.`),
      h('form', { onsubmit: (e) => { e.preventDefault(); act(save, send(Object.fromEntries(inputs.map(([x, i]) => [x.type, i.value === '' ? null : i.valueAsNumber])))); } },
        h('div', { class: 'pair' }, inputs.map(([e, input]) => {
          const unit = e.unit === 'h' ? 'h' : ' dias';
          const days = e.type === 'personal' ? ` (1 dia = ${num(me.rules.hoursPerDay)}h)` : '';
          return field(`${e.label}${e.type === 'personal' ? ' com retribuição, em horas' : e.type === 'vacation' ? ' do ano' : ''}`, input, `${e.declared === null ? 'Valor automático' : 'Alterado por si. Automático'}: ${num(e.auto)}${unit}${days}`);
        })),
        h('div', { class: 'actions' }, save, d.entitlement.some((e) => e.declared !== null) && h('button', { type: 'button', onclick: (e) => act(e.target, send({})) }, 'Repor valores automáticos')))),
  ];
}

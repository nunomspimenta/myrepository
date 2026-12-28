// Datas de calendário como texto 'AAAA-MM-DD'; aritmética sempre em UTC para evitar mudanças de hora.
const DAY = 86400000;

export const isIsoDate = (s) =>
  typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

export const addDays = (iso, n) => new Date(Date.parse(iso) + n * DAY).toISOString().slice(0, 10);

/** 1 = segunda … 7 = domingo */
export const weekday = (iso) => new Date(iso).getUTCDay() || 7;
export const isWeekend = (iso) => weekday(iso) > 5;
export const weekStart = (iso) => addDays(iso, 1 - weekday(iso));
export const yearOf = (iso) => Number(iso.slice(0, 4));

export function eachDay(from, to) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function addYears(iso, n) {
  const result = `${yearOf(iso) + n}${iso.slice(4)}`;
  return isIsoDate(result) ? result : `${yearOf(iso) + n}-03-01`; // 29 de fevereiro
}

export const todayInLisbon = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Lisbon' }).format(new Date());

/** Domingo de Páscoa (algoritmo gregoriano anónimo). */
export function easter(year) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Os 13 feriados nacionais obrigatórios (art. 234.º do Código do Trabalho). */
export function nationalHolidays(year) {
  const e = easter(year);
  return [
    [`${year}-01-01`, 'Ano Novo'],
    [addDays(e, -2), 'Sexta-feira Santa'],
    [e, 'Páscoa'],
    [`${year}-04-25`, 'Dia da Liberdade'],
    [`${year}-05-01`, 'Dia do Trabalhador'],
    [addDays(e, 60), 'Corpo de Deus'],
    [`${year}-06-10`, 'Dia de Portugal'],
    [`${year}-08-15`, 'Assunção de Nossa Senhora'],
    [`${year}-10-05`, 'Implantação da República'],
    [`${year}-11-01`, 'Dia de Todos os Santos'],
    [`${year}-12-01`, 'Restauração da Independência'],
    [`${year}-12-08`, 'Imaculada Conceição'],
    [`${year}-12-25`, 'Natal'],
  ].map(([date, name]) => ({ date, name }));
}

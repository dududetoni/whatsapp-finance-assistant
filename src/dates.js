// Dates are plain 'YYYY-MM-DD' strings. They sort correctly and never shift with the time zone.
const parse = s => new Date(s + 'T00:00:00Z');
const format = d => d.toISOString().slice(0, 10);

export const addDays = (s, n) => {
  const d = parse(s);
  d.setUTCDate(d.getUTCDate() + n);
  return format(d);
};
export const dayOfMonth = s => Number(s.slice(8));
export const monthStart = (s, shift = 0) => {
  const [y, m] = s.split('-').map(Number);
  return format(new Date(Date.UTC(y, m - 1 + shift, 1)));
};
export const monthEnd = s => addDays(monthStart(s, 1), -1);
export const localToday = (now = new Date()) =>
  [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
export const pretty = s => parse(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export const PERIODS = ['today', 'yesterday', 'last_7_days', 'this_month', 'last_month'];
export function range(period, today) {
  switch (period) {
    case 'today': return [today, today];
    case 'yesterday': return [addDays(today, -1), addDays(today, -1)];
    case 'last_7_days': return [addDays(today, -6), today];
    case 'this_month': return [monthStart(today), today];
    case 'last_month': return [monthStart(today, -1), addDays(monthStart(today), -1)];
    default: throw new Error(`Unknown period "${period}". Use one of: ${PERIODS.join(', ')}`);
  }
}

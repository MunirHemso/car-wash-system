export const periods = ['day', 'week', 'month', 'year'];

export function localDay(d = new Date()) {
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
}

// All stored days are local calendar dates. Use half-open intervals, including across DST.
export function bounds(day, period, offset = 0) {
  if (period === 'all') return ['0001-01-01', '9999-12-31'];
  const [y, m, d] = day.split('-').map(Number);
  const weekday = (new Date(y, m-1, d).getDay()+6)%7;
  const start = n => {
    if (period === 'year') return new Date(y+n, 0, 1);
    if (period === 'month') return new Date(y, m-1+n, 1);
    if (period === 'week') return new Date(y, m-1, d-weekday+7*n);
    return new Date(y, m-1, d+n);
  };
  return [localDay(start(offset)), localDay(start(offset+1))];
}

const inRange = ([a,b]) => ({date}) => date >= a && date < b;
const number = value => Number.isFinite(Number(value)) ? Number(value) : 0;
const price = row => number(row.price ?? row.amount);
const amount = row => number(row.amount);
const cash = row => ['كاش', 'Cash', 'Nakit'].includes(row.method);
const sum = (rows, value) => rows.reduce((n, row) => n + value(row), 0);

function summary(data, filter) {
  const washes = data.washes.filter(filter);
  const expenses = data.expenses.filter(filter);
  const repayments = data.repayments.filter(filter);
  const spent = sum(expenses, amount);
  const receipts = sum(washes.filter(cash), row => number(row.paid ?? row.price))
    + sum(repayments.filter(cash), amount);
  return {
    washes, expenses, repayments, count: washes.length, spent, receipts, net: receipts-spent,
    debt: sum(data.debts.filter(filter), amount), revenue: sum(washes, price)
  };
}

function timeOf(row) {
  const time = String(row.recordedAt || row.time || row.startTime || '').trim();
  const match = time.replace(/[٠-٩]/g, c => String(c.charCodeAt(0)-1632)).match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM|ص|م)?/i);
  if (!match) return '';
  const [,h,m,s,half] = match;
  const hour = half ? Number(h)%12 + (/pm|م/i.test(half)?12:0) : Number(h);
  return String(hour).padStart(2,'0')+':'+m+':'+(s || '00');
}

export function dashboardData(data, day, period) {
  const range = bounds(day, period);
  const selected = summary(data, inRange(range));
  const previous = summary(data, inRange(bounds(day, period, -1)));
  const revenue = Object.fromEntries(periods.map(key => [
    key, key === period ? selected.revenue : sum(data.washes.filter(inRange(bounds(day,key))), price)
  ]));
  const byService = new Map();
  for (const row of selected.washes) {
    const key = row.service || '';
    const group = byService.get(key) || {name:key, count:0, revenue:0};
    group.count++;
    group.revenue += price(row);
    byService.set(key, group);
  }
  const services = [...byService.values()].sort((a,b) => b.count-a.count || b.revenue-a.revenue);
  const items = [
    ...selected.washes.map(row => ({row, kind:'washes', value:price(row)})),
    ...selected.expenses.map(row => ({row, kind:'expenses', value:-amount(row)})),
    ...selected.repayments.map(row => ({row, kind:'repayments', value:amount(row)}))
  ].map(item => ({...item, time:timeOf(item.row)}));
  items.sort((a,b) => b.row.date.localeCompare(a.row.date) || b.time.localeCompare(a.time));
  return {selected, previous, revenue, services, items, range};
}

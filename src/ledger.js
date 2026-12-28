// Every figure the assistant gives comes from here. Amounts are integer cents, so sums are exact.
// There is no function that moves money or edits a record.
import { range, monthEnd, monthStart, addDays, dayOfMonth } from './dates.js';

export const money = cents =>
  (cents < 0 ? '-' : '') + '$' + (Math.abs(cents) / 100).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function createLedger(data, today) {
  const categories = Object.keys(data.budgets);
  const billNames = data.bills.map(b => b.name);
  const findCategory = name => {
    const found = categories.find(c => c.toLowerCase() === String(name).toLowerCase());
    if (!found) throw new Error(`Unknown category "${name}". Use one of: ${categories.join(', ')}`);
    return found;
  };
  const sum = list => list.reduce((total, t) => total + t.amount, 0);

  // Day-to-day spending. Rent and other bills are reported on their own.
  const purchases = (period, category) => {
    const [from, to] = range(period, today);
    return data.transactions.filter(t =>
      t.date >= from && t.date <= to && categories.includes(t.category) && (!category || t.category === category));
  };

  function spending({ period = 'this_month', category } = {}) {
    const name = category ? findCategory(category) : null;
    const list = purchases(period, name);
    const [from, to] = range(period, today);
    const byCategory = name ? undefined : categories
      .map(c => ({ category: c, total: 0 - sum(list.filter(t => t.category === c)) }))
      .filter(c => c.total)
      .sort((a, b) => b.total - a.total);
    return { period, from, to, category: name, total: 0 - sum(list), purchases: list.length, byCategory };
  }

  function budget({ category } = {}) {
    const names = category ? [findCategory(category)] : categories;
    const rows = names.map(c => {
      const spent = spending({ category: c }).total;
      return { category: c, limit: data.budgets[c], spent, left: data.budgets[c] - spent };
    });
    const total = key => rows.reduce((n, r) => n + r[key], 0);
    return {
      rows,
      limit: total('limit'),
      spent: total('spent'),
      left: total('left'),
      daysLeft: dayOfMonth(monthEnd(today)) - dayOfMonth(today) + 1,
    };
  }

  // Due day 31 becomes the last day in shorter months.
  const dueDate = (bill, shift) => {
    const first = monthStart(today, shift);
    return addDays(first, Math.min(bill.day, dayOfMonth(monthEnd(first))) - 1);
  };
  // A bill due today is already in the transactions, so the list starts tomorrow.
  function bills() {
    const rows = [0, 1]
      .flatMap(shift => data.bills.map(b => ({ name: b.name, amount: b.amount, due: dueDate(b, shift) })))
      .filter(b => b.due > today && b.due <= addDays(today, 30))
      .sort((a, b) => (a.due < b.due ? -1 : 1));
    return { rows, total: rows.reduce((n, b) => n + b.amount, 0) };
  }

  const balances = () => ({ accounts: data.accounts, total: data.accounts.reduce((n, a) => n + a.balance, 0) });

  const largest = ({ period = 'this_month' } = {}) => ({
    period,
    purchases: purchases(period)
      .sort((a, b) => a.amount - b.amount)
      .slice(0, 5)
      .map(t => ({ date: t.date, place: t.place, category: t.category, amount: 0 - t.amount })),
  });

  return { today, categories, billNames, spending, budget, bills, balances, largest };
}

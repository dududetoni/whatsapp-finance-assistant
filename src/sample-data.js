// Made-up household data. The same date always gives the same data, so tests are repeatable.
import { addDays, monthStart, dayOfMonth } from './dates.js';

const SHOPS = {
  Groceries: [['Green Market', 3200, 14800], ['Corner Bakery', 450, 1900]],
  'Dining out': [['Pasta House', 2800, 7600], ['Taco Stand', 1100, 2600]],
  Transport: [['City Metro', 300, 900], ['Fuel Stop', 3500, 6200]],
  Leisure: [['Cinema Nine', 1400, 3800], ['Book Nook', 1200, 4500]],
  Health: [['Main St Pharmacy', 900, 5400]],
};

const BUDGETS = { Groceries: 60000, 'Dining out': 25000, Transport: 18000, Leisure: 15000, Health: 12000 };

const BILLS = [
  { name: 'Rent', amount: 145000, day: 5 },
  { name: 'Internet', amount: 5990, day: 12 },
  { name: 'Electricity', amount: 8420, day: 18 },
  { name: 'Credit card', amount: 61275, day: 25 },
];

export function sampleData(today) {
  let seed = 20250;
  const rand = n => {
    seed = (seed * 48271) % 2147483647;
    return seed % n;
  };
  const transactions = [];
  for (let day = monthStart(today, -2); day <= today; day = addDays(day, 1)) {
    if (dayOfMonth(day) === 1) transactions.push({ date: day, place: 'Salary', category: 'Income', amount: 480000 });
    for (const bill of BILLS) {
      if (dayOfMonth(day) === bill.day) transactions.push({ date: day, place: bill.name, category: 'Bills', amount: -bill.amount });
    }
    for (const [category, shops] of Object.entries(SHOPS)) {
      if (rand(100) >= (category === 'Groceries' ? 30 : 16)) continue;
      const [place, min, max] = shops[rand(shops.length)];
      transactions.push({ date: day, place, category, amount: -(min + rand(max - min)) });
    }
  }
  return {
    accounts: [{ name: 'Checking', balance: 231840 }, { name: 'Savings', balance: 1250000 }],
    budgets: BUDGETS,
    bills: BILLS,
    transactions,
  };
}

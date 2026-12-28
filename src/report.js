// Monthly report as a single HTML file that opens anywhere and prints to PDF: npm run report
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLedger } from './assistant.js';
import { money } from './ledger.js';
import { pretty } from './dates.js';

const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const row = cells => `<tr>${cells.map((c, i) => `<td${i ? ' class="n"' : ''}>${c}</td>`).join('')}</tr>`;

const STYLE = `
body{font:16px/1.5 system-ui,sans-serif;color:#17231d;background:#fff;max-width:760px;margin:40px auto;padding:0 20px}
h1{font-size:30px;margin:0}h2{font-size:19px;margin:36px 0 8px}p{margin:4px 0;color:#4d5b54}
.big{font-size:42px;font-weight:700;color:#17231d;margin-top:18px;line-height:1.1}
table{width:100%;border-collapse:collapse}td{padding:9px 6px;border-top:1px solid #dfe6e2}
.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.bar{width:32%}.bar i{display:block;height:10px;background:#1f7a55}.bar .over{background:#b3361e}
.red{color:#b3361e;font-weight:600}
@media(max-width:560px){.bar{display:none}.n{white-space:normal}}`;

function budgetRow(r) {
  const percent = Math.round((r.spent / r.limit) * 100);
  const over = r.left < 0;
  return `<tr><td>${esc(r.category)}</td>
<td class="bar"><i class="${over ? 'over' : ''}" style="width:${Math.min(percent, 100)}%"></i></td>
<td class="n">${money(r.spent)} of ${money(r.limit)}</td>
<td class="n ${over ? 'red' : ''}">${over ? `${money(-r.left)} over` : `${money(r.left)} left`}</td></tr>`;
}

export function reportHtml(ledger) {
  const budget = ledger.budget();
  const bills = ledger.bills();
  const top = ledger.largest().purchases;
  const month = new Date(ledger.today + 'T00:00:00Z').toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const headline = budget.left < 0 ? `${money(-budget.left)} over budget` : `${money(budget.left)} left`;
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${month} report</title>
<style>${STYLE}</style>
<h1>${month}</h1>
<p>Up to ${pretty(ledger.today)}. Sample data.</p>
<p class="big">${headline}</p>
<p>${money(budget.spent)} spent of ${money(budget.limit)}. ${budget.daysLeft} ${budget.daysLeft === 1 ? 'day' : 'days'} to go, counting today.</p>
<h2>Budget by category</h2>
<table>${budget.rows.map(budgetRow).join('')}</table>
<h2>Bills in the next 30 days</h2>
<table>${bills.rows.map(b => row([esc(b.name), pretty(b.due), money(b.amount)])).join('')}${row(['<b>Total</b>', '', `<b>${money(bills.total)}</b>`])}</table>
<h2>Largest purchases this month</h2>
<table>${top.map(p => row([esc(p.place), pretty(p.date), money(p.amount)])).join('')}</table>
</html>
`;
}

export function writeReport(ledger = loadLedger()) {
  const file = path.resolve('out', `report-${ledger.today.slice(0, 7)}.html`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, reportHtml(ledger));
  return file;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) console.log(writeReport());

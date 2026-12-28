// Free-form questions. Claude picks the read-only function to call; the ledger does the maths.
import Anthropic from '@anthropic-ai/sdk';
import { betaTool } from '@anthropic-ai/sdk/helpers/beta/json-schema';
import { money } from './ledger.js';
import { PERIODS } from './dates.js';

// "$1,450", "$59.90" and also "59.90" without the sign
const AMOUNT = /\$\s?\d[\d,]*(?:\.\d+)?|\d[\d,]*\.\d{2}(?!\d)/g;
const MONEY_FIELDS = ['total', 'limit', 'spent', 'left', 'amount', 'balance'];
const toCents = s => Math.round(Number(s.replace(/[$,\s]/g, '')) * 100);

// Every amount in the reply must have come from a tool or from the question itself.
export function unknownAmounts(reply, sources) {
  const known = new Set((sources.join('\n').match(AMOUNT) || []).map(toCents));
  return (reply.match(AMOUNT) || []).filter(a => !known.has(toCents(a)));
}

const withMoney = value =>
  JSON.stringify(value, (key, v) => (MONEY_FIELDS.includes(key) && typeof v === 'number' ? money(v) : v));

export function readOnlyTools(ledger, seen = []) {
  const period = { type: 'string', enum: PERIODS };
  const category = { type: 'string', enum: ledger.categories };
  const tool = (name, description, properties, run) => betaTool({
    name,
    description,
    strict: true,
    inputSchema: { type: 'object', properties, required: [], additionalProperties: false },
    run: input => {
      const out = withMoney(run(input));
      seen.push(out);
      return out;
    },
  });
  return [
    tool('get_spending', 'Total spent on day-to-day purchases in a period, for one category or split by category. Bills are not included.', { period, category }, ledger.spending),
    tool('get_budget', 'Budget limit, amount spent and amount left this month, for one category or all of them. A negative amount left means over budget.', { category }, ledger.budget),
    tool('get_bills', 'Bills due in the next 30 days.', {}, ledger.bills),
    tool('get_balances', 'Current balance of each account.', {}, ledger.balances),
    tool('get_largest_purchases', 'The five largest purchases in a period.', { period }, ledger.largest),
  ];
}

export async function answerWithClaude(text, ledger, client = new Anthropic()) {
  const seen = [text];
  const message = await client.beta.messages.toolRunner({
    model: 'claude-opus-5-6',
    max_tokens: 16000,
    max_iterations: 6,
    thread: false,
    output_config: { effort: 'low' },
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: [
      'You answer questions about a household budget in a chat. Reply in the language of the question, in at most three short sentences, in plain text.',
      `Today is ${ledger.today}. Get every figure from the tools and repeat it exactly as given. Do not add, subtract or estimate amounts yourself.`,
      'You can only read data. If asked to pay, transfer or change something, say you cannot. If the tools do not cover the question, say so.',
    ].join('\n'),
    tools: readOnlyTools(ledger, seen),
    messages: [{ role: 'user', content: text }],
  });
  if (message.stop_reason !== 'end_turn') throw new Error(`Stopped early: ${message.stop_reason}`);
  const reply = message.content.filter(b => b.type === 'text').map(b => b.text).join('').trim();
  if (!reply) throw new Error('Empty reply');
  const wrong = unknownAmounts(reply, seen);
  if (wrong.length) throw new Error(`Reply had figures that no tool returned: ${wrong.join(', ')}`);
  return reply;
}

import test from 'node:test';
import assert from 'node:assert/strict';
import Anthropic from '@anthropic-ai/sdk';
import { answer, loadLedger } from '../src/assistant.js';
import { createLedger, money } from '../src/ledger.js';
import { unknownAmounts, readOnlyTools } from '../src/claude.js';
import { reportHtml } from '../src/report.js';
import { range } from '../src/dates.js';

const ledger = createLedger({
  accounts: [{ name: 'Checking', balance: 100050 }],
  budgets: { Groceries: 60000, Leisure: 1000 },
  bills: [{ name: 'Rent', amount: 145000, day: 5 }, { name: 'Internet', amount: 5990, day: 28 }],
  transactions: [
    { date: '2026-02-28', place: 'Old shop', category: 'Groceries', amount: -9900 },
    { date: '2026-03-01', place: 'Salary', category: 'Income', amount: 480000 },
    { date: '2026-03-05', place: 'Rent', category: 'Bills', amount: -145000 },
    { date: '2026-03-10', place: 'Green Market', category: 'Groceries', amount: -10010 },
    { date: '2026-03-20', place: 'Corner Bakery', category: 'Groceries', amount: -1020 },
    { date: '2026-03-20', place: 'Cinema Nine', category: 'Leisure', amount: -1500 },
  ],
}, '2026-03-20');
const ask = async (text, options = {}) => (await answer(text, { ledger, useClaude: false, log: () => {}, ...options })).text;

test('money keeps cents and signs', () => {
  assert.equal(money(123456), '$1,234.56');
  assert.equal(money(-5), '-$0.05');
});

test('periods cross month and year ends', () => {
  assert.deepEqual(range('last_month', '2026-01-15'), ['2025-12-01', '2025-12-31']);
  assert.deepEqual(range('last_month', '2028-03-31'), ['2028-02-01', '2028-02-29']);
});

test('spending leaves out income, bills and other months', async () => {
  assert.match(await ask('How much did I spend this month?'), /\$125\.30/);
  assert.match(await ask('What did I spend on groceries last month?'), /\$99\.00.*last month/);
  assert.match(await ask('groceries today'), /\$10\.20.*1 purchase\./);
});

test('budget says what is left and what is over', async () => {
  assert.match(await ask('How much is left for groceries?'), /^\$489\.70 left/);
  assert.match(await ask('How is my budget?'), /Over the limit: Leisure by \$5\.00/);
  assert.match(await ask('budget for leisure'), /\$5\.00 over/);
});

test('bills include the ones due next month', async () => {
  assert.equal(await ask('Which bills are due?'),
    'Bills due in the next 30 days:\nMar 28: Internet, $59.90\nApr 5: Rent, $1,450.00\nTotal: $1,509.90');
});

test('a bill due on day 31 falls on the last day of a short month', () => {
  const l = createLedger({ accounts: [], budgets: {}, transactions: [], bills: [{ name: 'Gym', amount: 100, day: 31 }] }, '2026-02-10');
  assert.equal(l.bills().rows[0].due, '2026-02-28');
});

test('refuses to move money, even with the AI on', async () => {
  const client = { beta: { messages: { toolRunner: () => assert.fail('must not be called') } } };
  for (const q of ['Transfer $50 to Ana', 'pay the rent', 'please delete the last purchase', 'I want to move $30 to savings']) {
    assert.match(await ask(q, { useClaude: true, client }), /only read/);
  }
});

test('report has the budget and the bills', async () => {
  const reply = await answer('monthly report', { ledger, useClaude: false });
  assert.ok(reply.report);
  assert.match(reply.text, /\$484\.70 left[^]*Total: \$1,509\.90/);
});

test('unknown question gets help, not a guess', async () => {
  assert.match(await ask('What is the weather?'), /You can ask/);
});

test('says which periods it knows instead of answering for the wrong one', async () => {
  for (const q of ['How much did I spend this year?', 'groceries in October', 'spending in the last 3 months', 'biggest purchases in the last 30 days']) {
    assert.match(await ask(q), /Which one do you want/, q);
  }
});

test('works with categories and bills that are not in the sample data', async () => {
  const own = createLedger({
    accounts: [], budgets: { Pets: 5000 }, bills: [{ name: 'Vet plan', amount: 3000, day: 25 }],
    transactions: [{ date: '2026-03-02', place: 'Vet', category: 'Pets', amount: -1200 }],
  }, '2026-03-20');
  assert.match(await ask('How much did I spend on pets?', { ledger: own }), /\$12\.00 on pets/);
  assert.match(await ask('How much is the vet plan?', { ledger: own }), /Mar 25: Vet plan, \$30\.00/);
  assert.match(await ask('pharmacy spending', { ledger: own }), /\$12\.00 this month/);
});

test('sample data works on any date', async () => {
  for (const day of ['2026-01-01', '2026-01-31', '2028-02-29', '2026-12-31']) {
    const l = loadLedger(day);
    assert.equal(l.budget().spent, l.spending().total);
    for (const q of ['spent this month', 'budget', 'bills', 'balance', 'biggest purchases', 'spent yesterday']) {
      assert.doesNotMatch((await answer(q, { ledger: l, useClaude: false })).text, /undefined|NaN/);
    }
    assert.doesNotMatch(reportHtml(l), /undefined|NaN/);
  }
});

// The real SDK with a fake network, so the whole tool loop runs without a key or a charge.
function fakeClaude(turns) {
  const sent = [];
  const headers = { 'content-type': 'application/json' };
  const client = new Anthropic({
    apiKey: 'test',
    maxRetries: 0,
    fetch: async (url, init) => {
      sent.push(JSON.parse(init.body));
      const turn = turns[sent.length - 1];
      if (!turn) return new Response('{"type":"error","error":{"type":"api_error","message":"down"}}', { status: 500, headers });
      const base = { id: 'msg_' + sent.length, type: 'message', role: 'assistant', model: 'claude-opus-5-6', stop_sequence: null };
      return new Response(JSON.stringify({ ...base, usage: { input_tokens: 1, output_tokens: 1 }, ...turn }), { headers });
    },
  });
  return { client, sent };
}
const callTool = (name, input) => ({ stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'toolu_1', name, input }] });
const say = text => ({ stop_reason: 'end_turn', content: [{ type: 'text', text }] });

test('AI answer uses the tool result', async () => {
  const { client, sent } = fakeClaude([callTool('get_budget', { category: 'Groceries' }), say('You still have $489.70 for groceries.')]);
  assert.equal(await ask('Can we do a big shop?', { useClaude: true, client }), 'You still have $489.70 for groceries.');
  assert.match(JSON.stringify(sent[1].messages.at(-1)), /\$489\.70/);
});

test('AI answer with an invented figure is thrown away', async () => {
  const { client } = fakeClaude([callTool('get_budget', { category: 'Groceries' }), say('You still have $900.00.')]);
  assert.match(await ask('How much is left for groceries?', { useClaude: true, client }), /^\$489\.70 left/);
});

test('falls back to the rules when the AI is down or stops early', async () => {
  const down = fakeClaude([]);
  assert.match(await ask('How much is left for groceries?', { useClaude: true, client: down.client }), /^\$489\.70 left/);
  const cut = fakeClaude([{ stop_reason: 'max_tokens', content: [{ type: 'text', text: 'You' }] }]);
  assert.match(await ask('How much is left for groceries?', { useClaude: true, client: cut.client }), /^\$489\.70 left/);
});

test('figure check ignores formatting', () => {
  assert.deepEqual(unknownAmounts('About $1,450 and $3.00', ['{"amount":"$1,450.00"}']), ['$3.00']);
  assert.deepEqual(unknownAmounts('You have 900.00 dollars left', ['$489.70']), ['900.00']);
});

test('the AI only gets functions that read', () => {
  assert.ok(readOnlyTools(ledger).every(t => t.name.startsWith('get_')));
});

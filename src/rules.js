// Answers the common questions without any AI. Also the safety net when the AI is off, fails or gets a figure wrong.
import { money } from './ledger.js';
import { pretty } from './dates.js';

const WORDS = {
  Groceries: /grocer|supermarket|food shop/,
  'Dining out': /dining|restaurant|eat(ing)? out|takeaway|takeout/,
  Transport: /transport|fuel|\bgas\b|metro|commut/,
  Leisure: /leisure|\bfun\b|cinema|movies?|\bbooks?\b/,
  Health: /health|pharmacy|medicine/,
};
const LABEL = {
  today: 'today',
  yesterday: 'yesterday',
  last_7_days: 'in the last 7 days',
  this_month: 'this month',
  last_month: 'last month',
};
const ORDER = /^(please |can you |could you )?(send|transfer|pay|move|delete|remove|change|edit)\b/;
const MOVE_AMOUNT = /\b(send|transfer|pay|move)\b.*\d/;
const QUESTION = /^(how|what|which|when|where|did|do|does|is|are)\b/;
const OTHER_PERIOD = /\byear\b|\b(january|february|march|april|june|july|august|september|october|november|december)\b|\b(in|of|last|since) may\b|\d+ (days|weeks|months)|\bmonths\b/;

function findTopic(t, category, billNames) {
  if (ORDER.test(t) || (MOVE_AMOUNT.test(t) && !QUESTION.test(t))) return 'refuse';
  if (/\breport\b/.test(t)) return 'report';
  if (/\bbills?\b|\bdue\b/.test(t) || billNames.some(name => t.includes(name.toLowerCase()))) return 'bills';
  if (/balance|in (the|my) (account|bank)|savings|money do (i|we) have/.test(t)) return 'balances';
  if (/\bleft\b|remain|budget|can (i|we) (still )?spend|afford/.test(t)) return 'budget';
  if (/biggest|largest|most expensive|\btop \d/.test(t)) return 'largest';
  if (category || /spen[dt]|expens|cost/.test(t)) return 'spending';
  return 'help';
}

function findPeriod(t) {
  if (/yesterday/.test(t)) return 'yesterday';
  if (/today/.test(t)) return 'today';
  if (/last month|previous month/.test(t)) return 'last_month';
  if (/week|\b7 days/.test(t)) return /\d+ weeks/.test(t) ? null : 'last_7_days';
  return OTHER_PERIOD.test(t) ? null : 'this_month'; // null: say so instead of answering for the wrong dates
}

export function readQuestion(text, ledger) {
  const t = text.toLowerCase().trim();
  const category = ledger.categories.find(c => t.includes(c.toLowerCase()) || WORDS[c]?.test(t));
  const topic = findTopic(t, category, ledger.billNames);
  const period = findPeriod(t);
  return { topic: !period && ['spending', 'largest'].includes(topic) ? 'otherPeriod' : topic, category, period };
}

const answers = {
  refuse: () => 'I can only read the figures. I cannot pay, transfer or change anything.',

  report: ledger => ({ report: true, text: [answers.budget(ledger, {}), answers.bills(ledger)].join('\n\n') }),

  bills(ledger) {
    const { rows, total } = ledger.bills();
    if (!rows.length) return 'No bills due in the next 30 days.';
    const lines = rows.map(b => `${pretty(b.due)}: ${b.name}, ${money(b.amount)}`);
    return ['Bills due in the next 30 days:', ...lines, `Total: ${money(total)}`].join('\n');
  },

  balances(ledger) {
    const { accounts, total } = ledger.balances();
    return [...accounts.map(a => `${a.name}: ${money(a.balance)}`), `Total: ${money(total)}`].join('\n');
  },

  budget(ledger, { category }) {
    const b = ledger.budget({ category });
    const where = category ? `for ${category.toLowerCase()}` : 'across all categories';
    const head = b.left >= 0
      ? `${money(b.left)} left ${where} this month, out of ${money(b.limit)}.`
      : `You are ${money(-b.left)} over the ${money(b.limit)} budget ${where} this month.`;
    const over = b.rows.filter(r => r.left < 0).map(r => `${r.category} by ${money(-r.left)}`);
    return !category && over.length ? `${head}\nOver the limit: ${over.join(', ')}.` : head;
  },

  largest(ledger, { period }) {
    const { purchases } = ledger.largest({ period });
    if (!purchases.length) return `No purchases ${LABEL[period]}.`;
    return [`Largest purchases ${LABEL[period]}:`, ...purchases.map(p => `${pretty(p.date)}: ${p.place}, ${money(p.amount)}`)].join('\n');
  },

  spending(ledger, { period, category }) {
    const s = ledger.spending({ period, category });
    const on = category ? ` on ${category.toLowerCase()}` : '';
    if (!s.purchases) return `No spending${on} ${LABEL[period]}.`;
    const head = `You spent ${money(s.total)}${on} ${LABEL[period]}, in ${s.purchases} ${s.purchases === 1 ? 'purchase' : 'purchases'}.`;
    return category ? head : [head, ...s.byCategory.map(c => `${c.category}: ${money(c.total)}`)].join('\n');
  },

  otherPeriod: () => 'I can look at today, yesterday, the last 7 days, this month or last month. Which one do you want?',

  help: () => 'You can ask what you spent, how much budget is left, which bills are due, your balances, your largest purchases, or for the monthly report.',
};

export function answerWithRules(text, ledger) {
  const question = readQuestion(text, ledger);
  return answers[question.topic](ledger, question);
}

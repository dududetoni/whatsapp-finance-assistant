import { answerWithRules, readQuestion } from './rules.js';
import { answerWithClaude } from './claude.js';
import { createLedger } from './ledger.js';
import { sampleData } from './sample-data.js';
import { localToday } from './dates.js';

// To use real data, replace sampleData with a read-only connection that returns the same shape.
export const loadLedger = (today = localToday()) => createLedger(sampleData(today), today);

export async function answer(text, options = {}) {
  const {
    ledger = loadLedger(),
    useClaude = Boolean(process.env.ANTHROPIC_API_KEY),
    client,
    log = console.error,
  } = options;
  const question = String(text).trim().slice(0, 500);
  // The report and the refusal to move money never depend on the AI.
  if (useClaude && !['report', 'refuse'].includes(readQuestion(question, ledger).topic)) {
    try {
      return { text: await answerWithClaude(question, ledger, client) };
    } catch (error) {
      log(`AI answer discarded, using the rules instead. ${error.message}`);
    }
  }
  const result = answerWithRules(question, ledger);
  return typeof result === 'string' ? { text: result } : result;
}

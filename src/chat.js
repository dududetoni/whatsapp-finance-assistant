// Try it in the terminal: npm run chat
import readline from 'node:readline/promises';
import { answer } from './assistant.js';
import { writeReport } from './report.js';

const rl = readline.createInterface({ input: process.stdin, output: process.stdout, prompt: '\nYou: ' });
console.log('Ask about your spending. Try "How much is left for groceries?" or "report". Press Ctrl+C to leave.');
rl.prompt();
for await (const line of rl) {
  if (line.trim()) {
    const reply = await answer(line);
    console.log(`Assistant: ${reply.text}${reply.report ? `\n\nFull report: ${writeReport()}` : ''}`);
  }
  rl.prompt();
}

# Finance assistant for WhatsApp

Ask "how much is left for groceries?" in a chat and get the figure back, without opening a banking app or a spreadsheet.

I use a private version of this at home. This one is a clean rewrite with made-up data, so you can read it and run it.

![Monthly report](report.png)

```
You: How much is left for groceries?
Assistant: You are $21.12 over the $600.00 budget for groceries this month.

You: Which bills are due?
Assistant: Bills due in the next 30 days:
Jan 5: Rent, $1,450.00
Jan 12: Internet, $59.90
...

You: Send $20 to Bob
Assistant: I can only read the figures. I cannot pay, transfer or change anything.
```

## Try it

You need Node.js 20 or newer. No account or key.

```bash
npm install
npm run chat     # talk to it in the terminal
npm run report   # monthly report as an HTML file
npm test
```

## How it stays reliable

- **The code does the maths.** Claude only chooses which function to call. Amounts are stored in cents and added up by `src/ledger.js`.
- **Made-up figures are thrown away.** Every amount written with `$` or cents is checked. If it is neither in the question nor in a function result, the built-in answer is used instead.
- **It keeps working without AI.** Common questions in English are answered by plain rules when there is no key or the service is down.
- **It cannot move money.** There is no function for it, and requests to pay or transfer are refused before reaching the AI.
- **Only your numbers get an answer.** The WhatsApp webhook checks the signature, the allowed numbers and repeated deliveries.

## Connect it

Copy `.env.example` to `.env`, fill in what you need and run `node --env-file=.env src/server.js`.

- `ANTHROPIC_API_KEY` turns on free-form questions in any language. Questions and the figures needed to answer them are then sent to the Claude API.
- The `WHATSAPP_*` values come from the WhatsApp Cloud API. Without a token, replies are printed instead of sent.
- For real data, replace `sampleData` in `src/assistant.js` with a read-only connection that returns the same shape.

## Tests

The tests cover dates, budgets, bills, the webhook and the full AI loop. The AI tests use the real SDK with a fake network, so they need no key and cost nothing.

## License

MIT

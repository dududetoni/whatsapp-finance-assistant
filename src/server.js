// Webhook for the WhatsApp Cloud API: npm start
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { answer } from './assistant.js';
import { validSignature, readMessages, sendText } from './whatsapp.js';

const MAX_BODY = 256 * 1024;

export function createServer({ env = process.env, reply = answer, send = sendText } = {}) {
  const allowed = new Set((env.ALLOWED_NUMBERS || '').split(',').map(n => n.replace(/\D/g, '')).filter(Boolean));
  const done = new Set(); // WhatsApp repeats a delivery when it gets no quick answer

  async function handle(message) {
    if (!allowed.has(message.from) || done.has(message.id)) return;
    done.add(message.id);
    if (done.size > 1000) done.delete(done.values().next().value);
    try {
      const { text } = await reply(message.text);
      await send(message.from, text, env);
    } catch (error) {
      console.error(`Could not answer: ${error.message}`);
    }
  }

  function receive(req, end) {
    const parts = [];
    let size = 0;
    req.on('data', part => {
      size += part.length;
      if (size <= MAX_BODY) parts.push(part);
    });
    req.on('end', () => {
      if (size > MAX_BODY) return end(413);
      const raw = Buffer.concat(parts);
      if (!validSignature(raw, req.headers['x-hub-signature-256'], env.WHATSAPP_APP_SECRET)) return end(401);
      let messages;
      try {
        messages = readMessages(JSON.parse(raw));
      } catch {
        return end(400);
      }
      end(200); // answer WhatsApp first, then work on the reply
      messages.forEach(handle);
    });
  }

  return http.createServer((req, res) => {
    const end = (status, text = '') => {
      res.writeHead(status, { 'content-type': 'text/plain' });
      res.end(text);
    };
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== '/webhook') return end(404);
    if (req.method === 'POST') return receive(req, end);
    if (req.method !== 'GET') return end(405);
    const known = env.WHATSAPP_VERIFY_TOKEN && url.searchParams.get('hub.verify_token') === env.WHATSAPP_VERIFY_TOKEN;
    return known ? end(200, url.searchParams.get('hub.challenge') || '') : end(403);
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  createServer().listen(port, () => console.log(`Webhook at http://localhost:${port}/webhook`));
}

// WhatsApp Cloud API: check who is calling, read the message, send the reply.
import crypto from 'node:crypto';

export function validSignature(rawBody, header, secret) {
  if (!secret || !header) return false;
  const expected = Buffer.from('sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex'));
  const received = Buffer.from(header);
  return expected.length === received.length && crypto.timingSafeEqual(expected, received);
}

export function readMessages(body) {
  return (body?.entry ?? [])
    .flatMap(e => e.changes ?? [])
    .flatMap(c => c.value?.messages ?? [])
    .filter(m => m.type === 'text' && m.id && m.from && m.text?.body)
    .map(m => ({ id: m.id, from: m.from, text: m.text.body }));
}

export async function sendText(to, text, env = process.env, request = fetch) {
  if (!env.WHATSAPP_TOKEN) {
    console.log(`[not sent, no WHATSAPP_TOKEN] ${text}`);
    return false;
  }
  const url = `https://graph.facebook.com/${env.WHATSAPP_GRAPH_VERSION || 'v23.0'}/${env.WHATSAPP_PHONE_ID}/messages`;
  const response = await request(url, {
    method: 'POST',
    headers: { authorization: `Bearer ${env.WHATSAPP_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'text', text: { body: text } }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`WhatsApp answered ${response.status}`);
  return true;
}

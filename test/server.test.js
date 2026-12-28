import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { once } from 'node:events';
import { createServer } from '../src/server.js';
import { sendText } from '../src/whatsapp.js';

const env = { WHATSAPP_APP_SECRET: 'test-secret', WHATSAPP_VERIFY_TOKEN: 'hello', ALLOWED_NUMBERS: '15550001111' };
const sign = body => 'sha256=' + crypto.createHmac('sha256', env.WHATSAPP_APP_SECRET).update(body).digest('hex');
const delivery = (id, from = '15550001111') => JSON.stringify({
  entry: [{ changes: [{ value: { messages: [{ id, from, type: 'text', text: { body: 'budget' } }] } }] }],
});
const settle = () => new Promise(r => setTimeout(r, 30));

async function withServer(run, options = {}) {
  const sent = [];
  const server = createServer({
    env,
    reply: async t => ({ text: 'echo ' + t }),
    send: async (to, text) => sent.push([to, text]),
    ...options,
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}/webhook`;
  const post = async (body, signature = sign(body)) =>
    (await fetch(url, { method: 'POST', body, headers: { 'x-hub-signature-256': signature } })).status;
  try {
    await run({ url, post, sent });
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

test('answers an allowed number once, even if the delivery repeats', () => withServer(async ({ post, sent }) => {
  assert.equal(await post(delivery('a')), 200);
  assert.equal(await post(delivery('a')), 200);
  await settle();
  assert.deepEqual(sent, [['15550001111', 'echo budget']]);
}));

test('ignores numbers that are not on the list', () => withServer(async ({ post, sent }) => {
  assert.equal(await post(delivery('b', '15559999999')), 200);
  await settle();
  assert.equal(sent.length, 0);
}));

test('rejects a wrong signature, a broken body and a huge body', () => withServer(async ({ post, sent }) => {
  assert.equal(await post(delivery('c'), 'sha256=00'), 401);
  assert.equal(await post(delivery('c'), ''), 401);
  assert.equal(await post('{oops'), 400);
  assert.equal(await post('null'), 200);
  assert.equal(await post('x'.repeat(300 * 1024)), 413);
  assert.equal(sent.length, 0);
}));

test('webhook check needs the right token', () => withServer(async ({ url }) => {
  const get = token => fetch(`${url}?hub.verify_token=${token}&hub.challenge=42`);
  assert.equal(await (await get('hello')).text(), '42');
  assert.equal((await get('nope')).status, 403);
}));

test('a failed reply does not take the server down', t => {
  t.mock.method(console, 'error', () => {});
  return withServer(async ({ post }) => {
    assert.equal(await post(delivery('d')), 200);
    await settle();
    assert.equal(await post(delivery('e')), 200);
  }, { reply: async () => { throw new Error('boom'); } });
});

test('prints instead of sending when there is no token', async t => {
  t.mock.method(console, 'log', () => {});
  assert.equal(await sendText('1', 'hi', {}, () => assert.fail('must not be called')), false);
});

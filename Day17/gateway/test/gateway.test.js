import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createGateway } from '../src/gateway.js';

const UPSTREAM = 'https://quotes-api.example';

// Runs one request against a fake QuotesAPI and records what it received.
async function send(path, init = {}, { reply, getToken } = {}) {
  const calls = [];
  const handle = createGateway({
    upstream: UPSTREAM,
    getToken: getToken ?? (async () => 'identity-token'),
    fetch: async (url, options) => {
      calls.push({ url: String(url), ...options });
      return reply ? reply() : Response.json([]);
    },
  });
  const request = new Request(`https://gateway.example${path}`, init);
  const response = await handle(request, { error() {} });
  return { response, calls };
}

test('forwards method, path, query and the user token, and adds its own token', async () => {
  const { response, calls } = await send('/api/quotes?page=2&search=a%26b', {
    headers: { Authorization: 'Bearer user-token' },
  });

  assert.equal(response.status, 200);
  assert.equal(calls[0].url, `${UPSTREAM}/api/quotes?page=2&search=a%26b`);
  assert.equal(calls[0].method, 'GET');
  assert.equal(calls[0].headers.get('authorization'), 'Bearer user-token');
  assert.equal(calls[0].headers.get('x-gateway-authorization'), 'Bearer identity-token');
});

for (const name of ['x-gateway-authorization', 'X-Gateway-Authorization', 'X-GATEWAY-AUTHORIZATION']) {
  test(`replaces a client-supplied ${name}`, async () => {
    const headers = new Headers();
    headers.append(name, 'Bearer forged-1');
    headers.append(name, 'Bearer forged-2');
    const { calls } = await send('/api/quotes', { headers });

    assert.equal(calls[0].headers.get('x-gateway-authorization'), 'Bearer identity-token');
    assert.ok(!JSON.stringify([...calls[0].headers]).includes('forged'));
  });
}

test('never forwards a client gateway token when its own is unavailable', async () => {
  const { response, calls } = await send(
    '/api/quotes',
    { headers: { 'X-Gateway-Authorization': 'Bearer forged' } },
    { getToken: () => Promise.reject(new Error('no identity')) },
  );
  assert.equal(response.status, 502);
  assert.equal(calls.length, 0);
});

test('drops headers that are not on the allowlist', async () => {
  const { calls } = await send('/api/quotes', {
    headers: { Cookie: 'a=b', 'X-Forwarded-Host': 'evil.example' },
  });
  assert.deepEqual([...calls[0].headers.keys()], ['x-gateway-authorization']);
});

test('forwards a JSON body and returns the API status and body unchanged', async () => {
  const { response, calls } = await send(
    '/api/auth/register',
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"email":"é"}' },
    { reply: () => Response.json('A user with this email already exists.', { status: 409 }) },
  );
  assert.equal(new TextDecoder().decode(calls[0].body), '{"email":"é"}');
  assert.equal(response.status, 409);
  assert.equal(new TextDecoder().decode(response.body), '"A user with this email already exists."');
  assert.match(response.headers['content-type'], /application\/json/);
});

test('returns 204 without a body', async () => {
  const { response } = await send(
    '/api/quotes/1',
    { method: 'DELETE' },
    { reply: () => new Response(null, { status: 204 }) },
  );
  assert.equal(response.status, 204);
  assert.equal(response.body, undefined);
});

for (const path of ['/api/other', '/api/quotesx', '/health', '/api/quotes/../../health', '/api/quotes/%2e%2e/other']) {
  test(`refuses ${path}`, async () => {
    const { response, calls } = await send(path);
    assert.equal(response.status, 404);
    assert.equal(calls.length, 0);
  });
}

test('maps an unreachable or slow API to 502 and 504', async () => {
  const failed = await send('/api/quotes', {}, { reply: () => { throw new TypeError('fetch failed'); } });
  assert.equal(failed.response.status, 502);
  const slow = await send('/api/quotes', {}, {
    reply: () => { throw new DOMException('timed out', 'TimeoutError'); },
  });
  assert.equal(slow.response.status, 504);
});

test('refuses an upstream without https', () => {
  assert.throws(() => createGateway({ upstream: 'http://quotes-api.example', getToken: async () => '' }));
});

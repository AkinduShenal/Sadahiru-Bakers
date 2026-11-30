import {test} from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/cloudflare-entry.mjs';
import {localDB} from '../scripts/local-db.mjs';

// Test-only generated credential. Never use this password for deployment.
const password = crypto.randomUUID() + crypto.randomUUID();
const origin = 'https://bakery.test';
const authorization = value => 'Basic ' + btoa(value);
const headers = {authorization: authorization(`owner:${password}`)};
const paths = ['/', '/app.js', '/styles.css', '/domain.mjs', '/seed.mjs', '/api/state', '/api/backup', '/api/commands'];

test('unconfigured or weak owner secrets keep all public assets and APIs closed', async () => {
  for (const secret of [undefined, '', 'short', ' '.repeat(40)]) {
    for (const path of paths) {
      const response = await worker.fetch(new Request(origin + path, {headers}), {BAKERY_OWNER_PASSWORD: secret, LOCAL_DEV: true});
      assert.equal(response.status, 503);
      assert.equal(response.headers.get('cache-control'), 'private, no-store');
      assert.equal(response.headers.has('www-authenticate'), false);
    }
  }
});

test('anonymous requests and forged identity headers cannot access assets or financial routes', async () => {
  for (const path of paths) {
    const request = new Request(origin + path, {headers: {
      'oai-authenticated-user-id': 'forged-owner',
      'oai-authenticated-user-email': 'attacker@example.test',
    }});
    const response = await worker.fetch(request, {BAKERY_OWNER_PASSWORD: password, LOCAL_DEV: true});
    assert.equal(response.status, 401);
    assert.match(response.headers.get('www-authenticate'), /^Basic realm="Sadahiru Bakers"/);
  }
});

test('incorrect, malformed and oversized login credentials are rejected', async () => {
  for (const value of ['Bearer xyz', 'Basic !!!', 'Basic /w==', 'Basic ' + 'A'.repeat(2000), authorization('owner:wrong'), authorization(`other:${password}`)]) {
    const response = await worker.fetch(new Request(origin, {headers: {authorization: value}}), {BAKERY_OWNER_PASSWORD: password});
    assert.equal(response.status, 401);
    assert.ok(!(await response.text()).includes(password));
  }
});

test('unencrypted requests do not receive a password challenge', async () => {
  const response = await worker.fetch(new Request('http://bakery.test/'), {BAKERY_OWNER_PASSWORD: password});
  assert.equal(response.status, 426);
  assert.equal(response.headers.has('www-authenticate'), false);
});

test('owner login serves the real dashboard assets with private caching', async () => {
  for (const path of ['/', '/app.js', '/styles.css', '/domain.mjs', '/seed.mjs']) {
    const response = await worker.fetch(new Request(origin + path, {headers}), {BAKERY_OWNER_PASSWORD: password});
    assert.equal(response.status, 200);
    assert.ok((await response.text()).length > 100);
    assert.equal(response.headers.get('cache-control'), 'private, no-store');
    assert.equal(response.headers.get('vary'), 'Authorization');
    assert.ok(response.headers.has('content-security-policy'));
  }
});

test('verified login supplies cloud identity and overrides client headers and local bypass', async () => {
  const DB = localDB();
  try {
    const response = await worker.fetch(new Request(origin + '/api/state', {headers: {
      ...headers, 'oai-authenticated-user-id': 'forged', 'oai-authenticated-user-email': 'forged@example.test',
    }}), {DB, BAKERY_OWNER_PASSWORD: password, LOCAL_DEV: true});
    assert.equal(response.status, 200);
    const state = await response.json();
    assert.equal(state.storage, 'cloud');
    assert.equal(state.user, 'Owner');
    assert.equal(state.employees.filter(employee => employee.active).length, 9);
  } finally { DB.sqlite.close(); }
});

test('authenticated saves remain atomic and origin-protected and record the verified actor', async () => {
  const DB = localDB();
  const env = {DB, BAKERY_OWNER_PASSWORD: password};
  const body = JSON.stringify({
    kind: 'payment', revision: 0, idempotencyKey: crypto.randomUUID(),
    payload: {date: '2026-01-01', direction: 'in', category: 'Sales collection', party: 'Test shop', reference: 'AUTH-TEST', account: 'cash', amountCents: 10001},
  });
  const post = (auth, requestOrigin = origin) => worker.fetch(new Request(origin + '/api/commands', {
    method: 'POST', headers: {...auth, origin: requestOrigin, 'content-type': 'application/json', 'oai-authenticated-user-id': 'forged'}, body,
  }), env);
  try {
    assert.equal((await post({})).status, 401);
    assert.equal((await post(headers, 'https://other.test')).status, 403);
    assert.equal((await post(headers)).status, 201);
    assert.equal((await post(headers)).status, 200);
    const backup = await worker.fetch(new Request(origin + '/api/backup', {headers}), env);
    const saved = await backup.json();
    assert.equal(saved.events.length, 1);
    assert.equal(saved.events[0].actor, 'cloudflare-owner');
    assert.equal(saved.events[0].data.amountCents, 10001);
  } finally { DB.sqlite.close(); }
});

test('changing the secret immediately rejects the previous password', async () => {
  const response = await worker.fetch(new Request(origin, {headers}), {BAKERY_OWNER_PASSWORD: crypto.randomUUID() + crypto.randomUUID()});
  assert.equal(response.status, 401);
});

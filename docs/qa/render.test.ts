import assert from 'node:assert/strict';
import { get } from 'node:https';
import { createRequire } from 'node:module';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';

const { RulesResponseSchema, UnauthenticatedErrorSchema }: typeof import('../../packages/shared/src/index.js') =
  createRequire(import.meta.url)('../../packages/shared/src/index.ts');

// A fixed host, no redirects, cookies, credentials or writes. Using https.get keeps
// conditional requests free of the Cache-Control: no-cache added by Node fetch.
function read(path: string, etag?: string, timeout = 15_000) {
  return new Promise<{ status: number; type: string; etag?: string; body: string }>((resolve, reject) => {
    const request = get({
      hostname: 'warnly.onrender.com',
      path,
      signal: AbortSignal.timeout(timeout),
      headers: etag ? { 'If-None-Match': etag } : {},
    }, response => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', chunk => { body += chunk; });
      response.on('error', reject);
      response.on('end', () => resolve({
        status: response.statusCode ?? 0, type: response.headers['content-type'] ?? '',
        etag: response.headers.etag, body,
      }));
    });
    request.on('error', reject);
  });
}

type Reply = Awaited<ReturnType<typeof read>>;

function json(reply: Reply, status: number): unknown {
  assert.equal(reply.status, status);
  assert.match(reply.type, /^application\/json\b/i);
  return JSON.parse(reply.body);
}

test('GET /health confirms the app and database are ready', async () => {
  // A sleeping Render instance can take about a minute to wake up.
  for (let attempt = 1; ; attempt++) {
    const reply = await read('/health', undefined, 40_000).catch(error => {
      if (attempt === 3 || error.name !== 'AbortError') throw error;
    });
    if (reply && (attempt === 3 || ![502, 503, 504].includes(reply.status))) {
      assert.deepEqual(json(reply, 200), { status: 'ok' });
      return;
    }
    await delay(3000);
  }
});

test('GET /rules returns valid active rules and honors If-None-Match', async t => {
  const reply = await read('/rules');
  const rules = RulesResponseSchema.parse(json(reply, 200));
  assert.ok(rules.items.length > 0, 'No active rules');
  t.diagnostic(`${rules.items.length} active rules, version ${rules.rulesVersion}`);
  const tag = `"${rules.rulesVersion}"`;
  assert.equal(reply.etag?.replace(/^W\//, ''), tag);
  const cached = await read('/rules', tag);
  assert.equal(cached.status, 304);
  assert.equal(cached.body, '');
});

test('Dashboard serves its HTML, JavaScript and CSS', async () => {
  const page = await read('/app/');
  assert.equal(page.status, 200);
  assert.match(page.type, /^text\/html\b/i);
  assert.match(page.body, /id="root"/);
  for (const [pattern, mime] of [
    [/src="(\/app\/assets\/[\w.-]+\.js)"/, /^(application|text)\/javascript\b/i],
    [/href="(\/app\/assets\/[\w.-]+\.css)"/, /^text\/css\b/i],
  ] as const) {
    const asset = page.body.match(pattern)?.[1];
    assert.ok(asset, `Missing asset matching ${pattern}`);
    const file = await read(asset);
    assert.equal(file.status, 200, asset);
    assert.match(file.type, mime);
    assert.ok(file.body.trim().length > 0, asset);
  }
});

test('Reloading /app/rules serves the dashboard', async () => {
  const page = await read('/app/rules');
  assert.equal(page.status, 200);
  assert.match(page.type, /^text\/html\b/i);
  assert.match(page.body, /id="root"/);
});

for (const path of ['/admin/session', '/admin/rules']) {
  test(`GET ${path} requires an admin session`, async () => {
    UnauthenticatedErrorSchema.parse(json(await read(path), 401));
  });
}

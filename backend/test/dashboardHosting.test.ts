import { strict as assert } from 'node:assert';
import { after, before, test } from 'node:test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import express from 'express';
import request from 'supertest';
import { registerDashboard } from '../src/dashboard';
import { createAdminTestApp } from './helpers/adminApp';
import { testPassword } from './helpers/adminSettings';

// A fake build: a page, hashed assets, a favicon, a dot-file, and a secret NEXT TO the build folder.
const INDEX = '<!doctype html><title>fake dashboard</title><div id="root"></div>';
const SECRET = 'outside-the-build-folder';
const root = mkdtempSync(join(tmpdir(), 'besafe-dashboard-'));
const dist = join(root, 'dist');

let t: Awaited<ReturnType<typeof createAdminTestApp>>;
let cookie = '';
let registered = false;

before(async () => {
    mkdirSync(join(dist, 'assets'), { recursive: true });
    writeFileSync(join(dist, 'index.html'), INDEX);
    writeFileSync(join(dist, 'assets', 'index-abc123.js'), 'console.log("fake");');
    writeFileSync(join(dist, 'assets', 'index-abc123.css'), 'body{margin:0}');
    writeFileSync(join(dist, 'favicon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
    writeFileSync(join(dist, '.env'), 'DOT_FILE_SECRET=1');
    writeFileSync(join(root, 'secret.txt'), SECRET);

    // Same position as in src/app.ts: after the admin routes, before the 404.
    t = await createAdminTestApp({
        trustProxy: 1,
        extraRoutes: app => { registered = registerDashboard(app, dist); }
    });
    const login = await request(t.app).post('/admin/session').set('X-Forwarded-For', '198.51.100.30')
        .send({ password: testPassword }).expect(204);
    cookie = String(login.headers['set-cookie'][0]).split(';')[0];
});
after(async () => {
    await t.close();
    rmSync(root, { recursive: true, force: true });
});

const notFound = { error: { code: 'NOT_FOUND', message: 'Rule not found.' } };

test('The dashboard is registered when a build exists', () => {
    assert.equal(registered, true);
});

test('/app redirects to /app/ and keeps the query', async () => {
    const plain = await request(t.app).get('/app').expect(302);
    assert.equal(plain.headers.location, '/app/');
    const withQuery = await request(t.app).get('/app?x=1').expect(302);
    assert.equal(withQuery.headers.location, '/app/?x=1');
});

test('/app/ serves the page with no-cache and protective headers', async () => {
    const response = await request(t.app).get('/app/').expect(200);
    assert.equal(response.text, INDEX);
    assert.match(response.headers['content-type'], /text\/html/);
    assert.equal(response.headers['cache-control'], 'no-cache');
    assert.equal(response.headers['x-content-type-options'], 'nosniff');
    assert.equal(response.headers['x-frame-options'], 'DENY');
    assert.equal(response.headers['referrer-policy'], 'same-origin');
    await request(t.app).head('/app/').expect(200);
    await request(t.app).get('/app/?x=1').expect(200);
});

test('Browser routes get the page, so a reload on /app/rules works', async () => {
    for (const path of ['/app/login', '/app/rules', '/app/rules/rule_12', '/app/reports', '/app/statistics',
        '/app/rules/', '/app/some/deep/unknown/page', '/app/rules?scenario=demo']) {
        const response = await request(t.app).get(path).expect(200);
        assert.equal(response.text, INDEX, path);
        assert.equal(response.headers['cache-control'], 'no-cache', path);
        assert.equal(response.headers['x-frame-options'], 'DENY', path);
    }
    await request(t.app).head('/app/reports').expect(200);
});

test('Assets are served with the right type and a long cache; the favicon is a plain file', async () => {
    const js = await request(t.app).get('/app/assets/index-abc123.js').expect(200);
    assert.match(js.headers['content-type'], /javascript/);
    assert.equal(js.headers['cache-control'], 'public, max-age=31536000, immutable');
    assert.equal(js.headers['x-content-type-options'], 'nosniff');
    const css = await request(t.app).get('/app/assets/index-abc123.css').expect(200);
    assert.match(css.headers['content-type'], /css/);
    assert.equal(css.headers['cache-control'], 'public, max-age=31536000, immutable');
    const icon = await request(t.app).get('/app/favicon.svg').expect(200);
    assert.match(icon.headers['content-type'], /svg/);
    assert.notEqual(icon.headers['cache-control'], 'public, max-age=31536000, immutable');
    assert.equal((await request(t.app).get('/app/index.html').expect(200)).headers['cache-control'], 'no-cache');
});

test('A missing file is a real 404 (JSON), never the page', async () => {
    for (const path of ['/app/assets/missing.js', '/app/assets/', '/app/assets/deeper/x.css',
        '/app/missing.png', '/app/favicon.ico', '/app/rules.json']) {
        const response = await request(t.app).get(path).expect(404);
        assert.deepEqual(response.body, notFound, path);
        assert.ok(!response.text.includes('fake dashboard'), path);
    }
});

test('The assets folder itself is not a page: the folder redirect leads to a 404', async () => {
    // express.static adds the slash to a folder name; the folder has no index, so it is a miss.
    const redirect = await request(t.app).get('/app/assets').expect(301);
    assert.equal(redirect.headers.location, '/app/assets/');
    assert.deepEqual((await request(t.app).get('/app/assets/').expect(404)).body, notFound);
});

test('Nothing outside the build folder can be read', async () => {
    const attempts = ['/app/..%2fsecret.txt', '/app/%2e%2e/secret.txt', '/app/%2e%2e%2fsecret.txt',
        '/app/assets/..%2f..%2fsecret.txt', '/app/..%5csecret.txt', '/app/%2e%2e/secret', '/app/%00', '/app/.env',
        '/app/assets/.env', '/app/%2e%2e%2f%2e%2e%2fpackage.json'];
    for (const path of attempts) {
        const response = await request(t.app).get(path);
        assert.ok(!response.text.includes(SECRET), path);
        assert.ok(!response.text.includes('DOT_FILE_SECRET'), path);
        assert.ok(response.status === 404 || response.text === INDEX, `${path} -> ${response.status}`);
    }
    // Raw (unencoded) dot segments are not normalized away by the client here.
    const raw = await request(t.app).get('/app/../secret.txt');
    assert.ok(!raw.text.includes(SECRET));
});

test('A malformed URL is answered like any unknown path, not with an error page', async () => {
    for (const path of ['/app/%E0%A4%A', '/app/%', '/app/assets/%zz.js']) {
        const response = await request(t.app).get(path);
        assert.ok([200, 404].includes(response.status), `${path} -> ${response.status}`);
        assert.ok(!/stack|at \w+/i.test(response.text.replace(INDEX, '')), path);
    }
});

test('Only GET and HEAD reach the page; other methods are the normal JSON 404', async () => {
    for (const method of ['post', 'put', 'patch', 'delete'] as const) {
        for (const path of ['/app', '/app/', '/app/rules', '/app/assets/index-abc123.js']) {
            const response = await request(t.app)[method](path).send({});
            assert.equal(response.status, 404, `${method} ${path}`);
            assert.deepEqual(response.body, notFound);
        }
    }
});

test('Look-alike prefixes are not the dashboard', async () => {
    for (const path of ['/application', '/apps', '/app2/rules', '/appx/']) {
        const response = await request(t.app).get(path).expect(404);
        assert.deepEqual(response.body, notFound, path);
    }
    // Express matches mount paths without regard to case: "/App/rules" is the page too, which is
    // harmless; what matters is that the same rule keeps "/ADMIN/..." behind the gate.
    await request(t.app).get('/App/rules').expect(200);
    assert.equal((await request(t.app).get('/ADMIN/rules')).status, 401);
    assert.equal((await request(t.app).get('/Admin/Session')).status, 401);
});

test('The existing API is unchanged next to the dashboard', async () => {
    const rules = await request(t.app).get('/rules').expect(200);
    assert.match(rules.headers['content-type'], /json/);
    assert.ok(rules.headers.etag);
    await request(t.app).get('/rules').set('If-None-Match', rules.headers.etag).expect(304);
    // GET /reports is not the dashboard's route and not an API route either.
    assert.deepEqual((await request(t.app).get('/reports').expect(404)).body, notFound);
    await request(t.app).post('/events').send({}).expect(400);
    await request(t.app).post('/reports').send({}).expect(400);
    assert.deepEqual((await request(t.app).get('/nothing').expect(404)).body, notFound);
});

test('The admin gate still protects /admin, with or without the dashboard', async () => {
    for (const path of ['/admin', '/admin/', '/admin/rules', '/admin/reports', '/admin/stats', '/admin/anything',
        '/admin/app', '/admin/../app/']) {
        const response = await request(t.app).get(path);
        // A client may normalize "/admin/../app/" itself; then it is the page, never an admin answer.
        if (path === '/admin/../app/') continue;
        assert.equal(response.status, 401, path);
        assert.equal(response.headers['cache-control'], 'no-store', path);
    }
    const rules = await request(t.app).get('/admin/rules').set('Cookie', cookie).expect(200);
    assert.match(rules.headers['content-type'], /json/);
    assert.equal(rules.headers['cache-control'], 'no-store');
    assert.equal(rules.headers['x-frame-options'], undefined);
    // The page itself is public (it only holds the sign-in screen and code, no data).
    await request(t.app).get('/app/rules').expect(200);
});

test('The page request never sets or needs a session cookie', async () => {
    const response = await request(t.app).get('/app/').expect(200);
    assert.equal(response.headers['set-cookie'], undefined);
});

test('Without a build nothing is registered and /app is a plain 404', async () => {
    const empty = mkdtempSync(join(tmpdir(), 'besafe-nodist-'));
    try {
        const app = express();
        assert.equal(registerDashboard(app, join(empty, 'dist')), false);
        // A folder without index.html is no build either.
        mkdirSync(join(empty, 'dist'));
        assert.equal(registerDashboard(app, join(empty, 'dist')), false);
        for (const path of ['/app', '/app/', '/app/rules']) {
            await request(app).get(path).expect(404);
        }
        // The app of this test file, with the dashboard registered nowhere, behaves the same.
        const bare = await createAdminTestApp({ trustProxy: 1 });
        try {
            assert.deepEqual((await request(bare.app).get('/app/').expect(404)).body, notFound);
            await request(bare.app).get('/admin/rules').expect(401);
        } finally {
            await bare.close();
        }
    } finally {
        rmSync(empty, { recursive: true, force: true });
    }
});

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { migrate, seed } from './database.mjs';
import { createApp } from './server.mjs';

test('LINE authorization binds a verified identity to an existing account and reuses its role', async t => {
  const db = new PGlite();
  const client = {
    query: (text, args) => args ? db.query(text, args) : db.exec(text).then(result => result[0]),
  };
  await migrate(client);
  await seed(client, {
    SEED_STUDENT_PASSWORD: 'student-for-line-test', SEED_TEACHER_PASSWORD: 'teacher-for-line-test',
  });
  const origin = 'http://focusflow.test';
  const settings = { channelId: '123456789', channelSecret: 'test-secret', callbackUrl: 'https://focusflow.example/api/v1/auth/line/callback' };
  let authorized;
  let lineSubject = 'U' + 'a'.repeat(32);
  let exchanges = 0;
  const lineFetcher = async (url, options) => {
    const body = options.body;
    assert.equal(options.method, 'POST');
    assert.equal(body.get('client_id'), settings.channelId);
    if (url === 'https://api.line.me/oauth2/v2.1/token') {
      assert.equal(body.get('code'), 'test-code');
      assert.equal(body.get('client_secret'), settings.channelSecret);
      assert.equal(body.get('redirect_uri'), settings.callbackUrl);
      assert.equal(createHash('sha256').update(body.get('code_verifier')).digest('base64url'),
        authorized.searchParams.get('code_challenge'));
      exchanges++;
      return Response.json({ id_token: 'mock-provider-id-token' });
    }
    assert.equal(url, 'https://api.line.me/oauth2/v2.1/verify');
    assert.equal(body.get('id_token'), 'mock-provider-id-token');
    assert.equal(body.get('nonce'), authorized.searchParams.get('nonce'));
    return Response.json({ iss: 'https://access.line.me', aud: settings.channelId, sub: lineSubject,
      exp: Math.floor(Date.now() / 1000) + 300 });
  };
  const server = createApp({ db, origin, lineSettings: settings, lineFetcher });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await db.close();
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  const line = '/api/v1/auth/line';
  function call(path, cookie, body) {
    return fetch(base + path, { redirect: 'manual', method: body ? 'POST' : 'GET',
      headers: {
        ...(cookie && { Cookie: cookie }),
        ...(body && { Origin: origin, 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
    });
  }
  function cookie(response, name) {
    return response.headers.getSetCookie().find(value => value.startsWith(name + '='))?.split(';')[0];
  }
  async function begin() {
    const response = await call(line + '/start');
    assert.equal(response.status, 303);
    authorized = new URL(response.headers.get('location'));
    assert.equal(authorized.origin, 'https://access.line.me');
    assert.equal(authorized.searchParams.get('scope'), 'openid');
    assert.equal(authorized.searchParams.get('code_challenge_method'), 'S256');
    return [line + '/callback?code=test-code&state=' + authorized.searchParams.get('state'),
      cookie(response, 'focusflow_line_state')];
  }

  const [callback, state] = await begin();
  const rejected = await call(callback);
  assert.match(rejected.headers.get('location'), /line=failed$/);
  assert.equal(exchanges, 0);
  const first = await call(callback, state);
  assert.match(first.headers.get('location'), /line=link$/);
  const ticket = cookie(first, 'focusflow_line_ticket');
  assert.match(ticket, /^focusflow_line_ticket=[a-f0-9]{64}$/);
  assert.equal((await (await call(line + '/status', ticket)).json()).data.pending, true);
  assert.match((await call(callback, state)).headers.get('location'), /line=failed$/);
  assert.equal(exchanges, 1);

  const body = { email: 'student@test.com', password: 'student-for-line-test', linkLine: true };
  assert.equal((await call('/api/v1/auth/login', ticket, { ...body, password: 'wrong' })).status, 401);
  assert.equal((await (await call(line + '/status', ticket)).json()).data.pending, true);
  const linked = await call('/api/v1/auth/login', ticket, body);
  assert.equal(linked.status, 200);
  const user = (await linked.json()).data;
  assert.equal(user.role, 'student');
  assert.equal((await call('/api/v1/auth/login', ticket, body)).status, 409);

  const [repeat, repeatState] = await begin();
  const direct = await call(repeat, repeatState);
  assert.equal(direct.headers.get('location'), '/index.html?line=welcome');
  const profile = await call('/api/v1/auth/me', cookie(direct, 'focusflow_session'));
  assert.equal((await profile.json()).data.id, user.id);
  assert.equal((await call('/api/v1/teacher/session', cookie(direct, 'focusflow_session'))).status, 403);

  lineSubject = 'U' + 'b'.repeat(32);
  const [other, otherState] = await begin();
  const otherTicket = cookie(await call(other, otherState), 'focusflow_line_ticket');
  assert.equal((await call('/api/v1/auth/login', otherTicket, body)).status, 409);
  assert.equal((await db.query('SELECT subject FROM line_identities')).rows.length, 1);
});

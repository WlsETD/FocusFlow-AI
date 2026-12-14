import assert from 'node:assert/strict';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { migrate, seed } from './database.mjs';
import { createApp } from './server.mjs';

test('LINE sign-in creates a separate student even when an email account links the same LINE', async t => {
  const db = new PGlite();
  const client = {
    query: (text, args) => args ? db.query(text, args) : db.exec(text).then(result => result[0]),
  };
  await migrate(client);
  await seed(client, {
    SEED_ADMIN_PASSWORD: 'admin-for-line-test', SEED_STUDENT_PASSWORD: 'student-for-line-test', SEED_TEACHER_PASSWORD: 'teacher-for-line-test',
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
  const botSettings = { loginChannelId: settings.channelId, origin: 'https://focusflow.example', secret: 'bot-test-secret', token: 'bot-test-token' };
  const replies = [];
  let rejectProbe = false;
  const botFetcher = async (url, options) => {
    if (url === botSettings.origin + '/api/v1/line/webhook') {
      assert.equal(options.headers['X-Line-Signature'], createHmac('sha256', botSettings.secret).update(options.body).digest('base64'));
      assert.deepEqual(JSON.parse(options.body), { events: [] });
      return new Response(null, { status: 200 });
    }
    if (url.endsWith('/webhook/test')) {
      if (rejectProbe) return Response.json({ success: false, statusCode: 401 });
      assert.equal(options.method, 'POST');
      assert.equal(JSON.parse(options.body).endpoint, botSettings.origin + '/api/v1/line/webhook');
      return Response.json({ success: true, statusCode: 200, detail: 'private' });
    }
    if (url.endsWith('/bot/info')) return Response.json({ basicId: '@testbot', displayName: 'Test' });
    if (url.endsWith('/webhook/endpoint')) return Response.json({ active: true, endpoint: botSettings.origin + '/api/v1/line/webhook' });
    assert.equal(url, 'https://api.line.me/v2/bot/message/reply');
    assert.equal(options.headers.Authorization, 'Bearer bot-test-token');
    replies.push(JSON.parse(options.body).messages[0].text);
    return new Response(null, { status: 200 });
  };
  const aiRequests = [];
  const aiClient = { responses: { create: async request => {
    aiRequests.push(request);
    return { output_text: '變數可以用來儲存資料。' };
  } } };
  const server = createApp({ db, origin, lineSettings: settings, lineFetcher, botSettings, botFetcher, aiClient });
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
  assert.equal(first.headers.get('location'), '/login-page/index.html?line=name');
  const session = cookie(first, 'focusflow_session');
  const user = (await (await call('/api/v1/auth/me', session)).json()).data;
  assert.equal(user.role, 'student');
  assert.equal(user.email, null);
  assert.equal((await (await call(line + '/connect', session)).json()).data.linked, true);
  assert.match((await call(callback, state)).headers.get('location'), /line=failed$/);
  assert.equal(exchanges, 1);
  const body = { email: 'student@test.com', password: 'student-for-line-test' };
  const emailUser = (await (await call('/api/v1/auth/login', null, body)).json()).data;
  assert.notEqual(emailUser.id, user.id);

  const namePath = line + '/name';
  assert.equal((await call(namePath, null, { name: '小安' })).status, 401);
  assert.match((await call('/index.html', session)).headers.get('location'), /line=name/);
  await db.query("UPDATE users SET display_name='LINE 學生 27f0fbb5' WHERE id=$1", [user.id]);
  assert.match((await call('/learn.html', session)).headers.get('location'), /line=name/);
  for (const name of ['  ', '字'.repeat(25), '\u200b', 'LINE 學生 27f0fbb5']) {
    assert.equal((await call(namePath, session, {name})).status, 400);
  }
  assert.equal((await call(namePath, session, {name: ' 小安 '})).status, 200);
  assert.equal((await call(namePath, session, {name: '小華'})).status, 403);
  assert.equal((await call('/index.html', session)).status, 200);
  assert.equal((await (await call('/api/v1/auth/me', session)).json()).data.name, '小安');

  assert.equal((await call('/api/v1/student/profile', session, {name:'小明',email:'other@example.com'})).status, 403);
  assert.equal((await call('/api/v1/student/profile', session, {name:'小明',newPassword:'new-password'})).status, 403);
  assert.equal((await call('/api/v1/student/profile', session, {name:'小明'})).status, 200);
  assert.equal((await (await call('/api/v1/auth/me', session)).json()).data.name, '小明');

  const testPath = '/api/v1/admin/line-webhook-test';
  assert.equal((await call(testPath, session, {})).status, 403);
  const adminLogin = await call('/api/v1/auth/login', null, { email: 'admin@test.com', password: 'admin-for-line-test' });
  const probe = await call(testPath, cookie(adminLogin, 'focusflow_session'), { endpoint: 'https://example.org' });
  assert.deepEqual((await probe.json()).data, { success: true, statusCode: 200 });

  rejectProbe = true;
  const failedProbe = await call(testPath, cookie(adminLogin, 'focusflow_session'), {});
  assert.deepEqual((await failedProbe.json()).data, { success: false, statusCode: 401, localStatus: 200 });

  const [repeat, repeatState] = await begin();
  const direct = await call(repeat, repeatState);
  assert.equal(direct.headers.get('location'), '/index.html?line=welcome');
  const profile = await call('/api/v1/auth/me', cookie(direct, 'focusflow_session'));
  assert.equal((await profile.json()).data.id, user.id);
  assert.equal((await call('/api/v1/teacher/session', cookie(direct, 'focusflow_session'))).status, 403);

  const owner = (await db.query("SELECT id FROM users WHERE role = 'teacher'")).rows[0].id;
  const lesson = randomUUID();
  const enrollment = randomUUID();
  await db.query("INSERT INTO courses(id,owner_id,slug,title,status) VALUES($1,$2,'line-course','LINE 測試課程','published')",[lesson,owner]);
  await db.query("INSERT INTO enrollments(id,course_id,student_id,status) VALUES($1,$2,$3,'active')",[enrollment,lesson,user.id]);
  await db.query('INSERT INTO lessons(id,course_id,payload,segments) VALUES($1,$2,$3,$4)',
    [randomUUID(),lesson,{title:'變數練習'}, JSON.stringify([[65,72,'本節示範如何宣告變數。']])]);
  function webhook(eventId, valid = true, text = '課程') {
    const body = JSON.stringify({ events: [{
      type: text === null ? 'follow' : 'message', mode: 'active', source: { type: 'user', userId: lineSubject },
      message: text === null ? undefined : { type: 'text', text }, webhookEventId: eventId, replyToken: 'test-reply',
    }] });
    const signature = createHmac('sha256', valid ? botSettings.secret : 'wrong-key').update(body).digest('base64');
    return fetch('http://127.0.0.1:' + server.address().port + '/api/v1/line/webhook', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Line-Signature': signature }, body,
    });
  }
  const status = async session => (await (await call(line + '/connect', session)).json()).data;
  assert.equal((await status(session)).bot.state, 'ready');
  await webhook('follow-linked', true, null);
  await webhook('follow-linked', true, null);
  assert.equal(replies.length, 1);
  assert.match(replies.pop(), /已連結.*啟用 AI 問答/);
  await webhook('before', true, 'Python');
  assert.match(replies.pop(), /請傳送/);
  await webhook('fake', false, '啟用 AI 問答');
  assert.equal((await status(session)).active, false);
  await webhook('activate', true, '啟用 AI 問答');
  assert.match(replies.pop(), /已啟用/);
  assert.equal((await status(session)).active, true);
  assert.equal((await webhook('event-1', false)).status, 401);
  assert.equal((await db.query('SELECT event_id FROM line_bot_events')).rows.length, 3);
  assert.equal((await webhook('event-1')).status, 200);
  assert.equal((await webhook('event-1')).status, 200);
  assert.equal(replies.length, 1);
  assert.match(replies[0], /LINE 測試課程/);
  assert.equal((await webhook('event-search', true, '變數是什麼？')).status, 200);
  assert.match(replies.at(-1), /變數可以用來儲存資料/);
  assert.equal(aiRequests.length, 1);
  assert.match(replies.at(-1), /episode=1&t=65/);
  await db.query("UPDATE enrollments SET status='revoked' WHERE id=$1",[enrollment]);
  assert.equal((await webhook('event-2')).status, 200);
  assert.equal(replies.at(-1), '目前沒有可學習的課程。');
  assert.equal((await webhook('event-revoked-search', true, '變數')).status, 200);
  assert.match(replies.at(-1), /找不到相關逐字稿/);
  assert.equal(aiRequests.length, 1);

  lineSubject = 'U' + 'b'.repeat(32);
  await webhook('follow-new', true, null);
  assert.match(replies.pop(), /歡迎加入[\s\S]*Email[\s\S]*login-page[\s\S]*啟用 AI 問答/);
  assert.equal((await webhook('event-3')).status, 200);
  assert.match(replies.at(-1), /用 LINE 登入/);
  const email = body.email;
  const signIn = await call('/api/v1/auth/login', null, { email, password: body.password });
  const secondSession = cookie(signIn, 'focusflow_session');
  assert.equal((await call(namePath, secondSession, {name:'測試'})).status, 403);
  assert.equal((await (await call(line + '/connect', secondSession)).json()).data.linked, false);
  assert.equal((await call('/line-questions.html', secondSession)).status, 200);
  const connect = await call(line + '/connect', secondSession, {});
  assert.equal(connect.status, 303);
  authorized = new URL(connect.headers.get('location'));
  const bindingCallback = line + '/callback?code=test-code&state=' + authorized.searchParams.get('state');
  const bindingCookie = cookie(connect, 'focusflow_line_state');
  const completed = await call(bindingCallback, secondSession + '; ' + bindingCookie);
  assert.equal(completed.headers.get('location'), '/line-questions.html?line=linked');
  assert.equal((await (await call(line + '/connect', secondSession)).json()).data.linked, true);
  assert.equal((await status(secondSession)).active, false);
  await webhook('activate-email', true, '啟用AI問答');
  assert.equal((await status(secondSession)).active, true);
  assert.doesNotMatch(await (await call('/line-questions.html', secondSession)).text(), /<textarea/);

  async function signInLine() {
    const [path, state] = await begin();
    const result = await call(path, state);
    assert.equal(result.headers.get('location'), '/login-page/index.html?line=name');
    return (await (await call('/api/v1/auth/me', cookie(result, 'focusflow_session'))).json()).data;
  }
  const independent = await signInLine();
  assert.notEqual(independent.id, emailUser.id);
  assert.notEqual(independent.id, user.id);
  assert.equal(independent.email, null);
  await db.query("UPDATE users SET deleted_at=now(), disabled_at=now() WHERE email=$1", [email]);
  assert.equal((await db.query('SELECT subject FROM line_identities')).rows.length, 0);
  assert.equal((await signInLine()).id, independent.id);
  await db.query("UPDATE users SET disabled_at=now() WHERE id=$1", [independent.id]);
  const [blocked, blockedState] = await begin();
  assert.match((await call(blocked, blockedState)).headers.get('location'), /line=disabled$/);

});

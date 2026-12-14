import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { migrate, seed } from './database.mjs';
import { createApp } from './server.mjs';

test('migrates an empty database and enforces account roles and logout', async t => {
  const db = new PGlite();
  t.after(async () => db.close());
  // PGlite executes the same SQL over an embedded PostgreSQL engine.
  // exec accepts the migration's multi-statement SQL file.
  const client = {
    query: (text, params) => params ? db.query(text, params) : db.exec(text).then(results => results[0]),
  };
  await migrate(client);
  await migrate(client);
  const env = {
    NODE_ENV: 'test',
    SEED_STUDENT_PASSWORD: 'student-test-only-password',
    SEED_TEACHER_PASSWORD: 'teacher-test-only-password',
  };
  await seed(client, env);
  await seed(client, env);
  const { rows } = await db.query('SELECT email, role, password_hash FROM users ORDER BY role');
  assert.deepEqual(rows.map(row => row.role), ['student', 'teacher']);
  assert.ok(rows.every(row => row.password_hash !== env.SEED_STUDENT_PASSWORD
    && row.password_hash !== env.SEED_TEACHER_PASSWORD));
  assert.equal((await db.query('SELECT version FROM schema_migrations')).rows.length, 23);

  // Bind to a port selected by the OS. Construct the app with the actual origin.
  const messages = [];
  const listener = createApp({ db, origin: 'http://focusflow.test', sendAuthMail: async message => messages.push(message) });
  listener.listen(0, '127.0.0.1');
  await once(listener, 'listening');
  t.after(() => new Promise(resolve => listener.close(resolve)));

  const url = 'http://127.0.0.1:' + listener.address().port;
  const api = '/api/v1';
  const origin = 'http://focusflow.test';
  const post = (path, body, cookie, requestOrigin = origin) => fetch(url + api + path, {
    method: 'POST',
    headers: {
      Origin: requestOrigin,
      ...(body && { 'Content-Type': 'application/json' }),
      ...(cookie && { Cookie: cookie }),
    },
    body: body && JSON.stringify(body),
  });
  const get = (path, cookie) => fetch(url + path, {
    redirect: 'manual', headers: cookie ? { Cookie: cookie } : {},
  });

  const homepage = await get('/');
  assert.equal(homepage.status, 200);
  assert.ok((await homepage.text()).includes('<a class="action primary" href="../login-page/index.html">立即開始'));
  assert.equal((await get('/Homepage/')).status, 200);
  assert.equal((await get('/login-page/index.html')).status, 200);
  assert.equal((await get('/index.html')).status, 303);
  assert.equal((await get(api + '/auth/me')).status, 401);
  const anonymousPage = await get('/Teacher/index.html');
  assert.equal(anonymousPage.status, 303);
  assert.equal(anonymousPage.headers.get('location'), '/login-page/index.html');
  assert.equal((await get('/.env')).status, 404);

  const studentBody = {
    email: ' Student@test.com ',
    password: env.SEED_STUDENT_PASSWORD,
    role: 'teacher',
  };
  assert.equal((await post('/auth/login', studentBody, null, 'https://other.test')).status, 403);
  assert.equal((await post('/auth/login', { ...studentBody, password: 'wrong' })).status, 401);

  const student = await post('/auth/login', studentBody);
  assert.equal(student.status, 200);
  const studentCookieHeader = student.headers.get('set-cookie');
  assert.match(studentCookieHeader, /HttpOnly; SameSite=Lax/);
  const studentCookie = studentCookieHeader.split(';')[0];
  assert.equal((await student.json()).data.role, 'student');
  assert.equal((await get(api + '/teacher/session', studentCookie)).status, 403);
  assert.equal((await get('/Teacher/', studentCookie)).status, 403);
  assert.equal((await get('/index.html', studentCookie)).status, 200);

  const teacher = await post('/auth/login', { email: 'teacher@test.com', password: env.SEED_TEACHER_PASSWORD });
  assert.equal(teacher.status, 200);
  const teacherCookie = teacher.headers.get('set-cookie').split(';')[0];
  const teacherMe = await get(api + '/teacher/session', teacherCookie);
  assert.equal(teacherMe.status, 200);
  assert.equal((await teacherMe.json()).data.role, 'teacher');
  assert.equal((await get('/Teacher/', teacherCookie)).status, 200);
  assert.equal((await get('/index.html', teacherCookie)).status, 403);

  const profile = '/student/profile';
  assert.equal((await post(profile, { name: '小林' })).status, 401);
  assert.equal((await post(profile, { name: '小林' }, teacherCookie)).status, 403);
  assert.equal((await post(profile, { name: '小林', email:'x@example.com' }, studentCookie)).status, 403);
  assert.equal((await post(profile, { name: '小林', avatar:'data:image/svg+xml;base64,AAAA' }, studentCookie)).status, 400);
  const avatar = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMAAAADACAIAAADdvvtQAAAAgklEQVR4nO3BMQEAAADCoPVPbQsvoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA6GCwzwAB/51dNAAAAABJRU5ErkJggg==';
  const saved = await post(profile, { name:'小林', avatar, role:'admin' }, studentCookie);
  assert.equal(saved.status, 200);
  const stored = (await (await get(api + profile, studentCookie)).json()).data;
  assert.equal(stored.name, '小林');
  assert.equal(stored.role, 'student');
  assert.equal(stored.avatar, avatar);
  assert.equal((await post(profile, {name:'小林',avatar:null}, studentCookie)).status, 200);
  assert.equal((await (await get(api + profile, studentCookie)).json()).data.avatar, null);
  await db.query("UPDATE users SET email='private@example.com' WHERE email='student@test.com'");
  const changes = { name:'阿明', email:'updated@example.com', newPassword:'new-strong-password', currentPassword:'invalid' };
  assert.equal((await post(profile, changes, studentCookie)).status, 403);
  changes.currentPassword = studentBody.password;
  assert.equal((await post(profile, changes, studentCookie)).status, 200);
  assert.equal((await (await get(api + profile, studentCookie)).json()).data.email, 'private@example.com');
  assert.equal(messages.length, 1);
  assert.equal(messages[0].email, changes.email);
  const token = messages[0].link.split('#verify=')[1];
  assert.equal((await post('/auth/verify', {token})).status, 200);
  assert.equal((await post('/auth/verify', {token})).status, 400);
  const again = await post('/auth/login', {email:changes.email,password:changes.newPassword});
  assert.equal(again.status, 200);
  assert.equal((await again.json()).data.name, changes.name);

  assert.equal((await post('/auth/logout', null, teacherCookie, 'https://other.test')).status, 403);
  assert.equal((await get(api + '/auth/me', teacherCookie)).status, 200);
  const loggedOut = await post('/auth/logout', null, teacherCookie);
  assert.equal(loggedOut.status, 204);
  assert.match(loggedOut.headers.get('set-cookie'), /Max-Age=0/);
  assert.equal((await get(api + '/auth/me', teacherCookie)).status, 401);
  const revoked = await db.query('SELECT token_hash FROM sessions WHERE revoked_at IS NOT NULL');
  assert.equal(revoked.rows.length, 1);
  assert.ok(!teacherCookie.endsWith(revoked.rows[0].token_hash));
});

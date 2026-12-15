import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { hashPassword } from './credentials.mjs';
import { migrate, seed } from './database.mjs';
import { createApp } from './server.mjs';

test('teacher publication and enrollment gate student lessons and share progress', async t => {
  const db = new PGlite();
  const setup = {
    query: (sql, args) => args ? db.query(sql, args) : db.exec(sql).then(results => results[0]),
  };
  await migrate(setup);
  await seed(setup, { SEED_STUDENT_PASSWORD: 'student-integration-test', SEED_TEACHER_PASSWORD: 'teacher-integration-test' });
  await db.query(
    "INSERT INTO users(id,email,display_name,role,password_hash) VALUES($1,$2,'另一位教師','teacher',$3)",
    [randomUUID(), 'other@focusflow.test', await hashPassword('other-integration-test')],
  );
  const origin = 'http://focusflow.test';
  const directory = await mkdtemp(join(tmpdir(), 'focusflow-media-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const questions = Array.from({ length: 5 }, (_, index) => ({
    prompt: 'Practice ' + index, choices: ['A', 'B', 'Correct', 'D'], explanation: 'Explanation', answerIndex: 2,
  }));
  const aiClient = { responses: { async create({ input }) {
    const settings = JSON.parse(input);
    assert.equal(settings.transcript, 'Test transcript');
    assert.equal(settings.outputFormat, 'JSON');
    if (settings.count === 3) {
      assert.equal(settings.difficulty, 'advanced');
      assert.equal(settings.focus, '比較變數指定與取值');
    } else {
      assert.equal(settings.count, 2);
      assert.equal(settings.difficulty, 'intermediate');
      assert.equal(settings.focus, '');
    }
    return { output_text: JSON.stringify({ questions: questions.slice(0, settings.count) }) };
  } } };
  const server = createApp({ db, origin, mediaDirectory: pathToFileURL(directory + sep), aiClient });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await db.close();
  });

  const base = 'http://127.0.0.1:' + server.address().port;
  const request = (path, { method = 'GET', cookie, body, requestOrigin = origin } = {}) => fetch(base + path, {
    method, redirect: 'manual',
    headers: {
      ...(cookie && { Cookie: cookie }), ...(method !== 'GET' && { Origin: requestOrigin }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
  });
  async function signIn(email, password) {
    const result = await request('/api/v1/auth/login', { method: 'POST', body: { email, password } });
    assert.equal(result.status, 200);
    return result.headers.get('set-cookie').split(';')[0];
  }
  async function data(res, status = 200) {
    const response = await res;
    const result = await response.json();
    assert.equal(response.status, status, JSON.stringify(result));
    return result.data;
  }
  const teacher = await signIn('teacher@test.com', 'teacher-integration-test');
  const other = await signIn('other@focusflow.test', 'other-integration-test');
  const student = await signIn('student@test.com', 'student-integration-test');
  const courses = '/api/v1/courses';
  const visible = '/api/v1/student/courses';
  const course = await data(request(courses, {
    method: 'POST', cookie: teacher, body: { name: '基礎 Python', desc: '練習題', status: 'draft' },
  }), 201);
  const path = courses + '/' + course.id;
  const enroll = path + '/enrollments';
  const page = '/learn.html?course=' + course.slug;
  assert.equal((await request(path + '/videos', { cookie: other })).status, 404);
  assert.deepEqual(await data(request(courses, { cookie: other })), []);
  assert.equal((await request(courses, { cookie: student })).status, 403);
  assert.equal((await request('/courses.js')).status, 403);

  const roster = await data(request(enroll, {
    method: 'POST', cookie: teacher, body: { email: 'STUDENT@test.com' },
  }), 201);
  assert.equal(roster.length, 1);
  assert.deepEqual(await data(request(visible, { cookie: student })), []);
  assert.equal((await request(page, { cookie: student })).status, 404);

  const teacherVideos = await data(request(path + '/videos', {
    method: 'POST', cookie: teacher, body: { title: '開始寫程式', url: 'https://youtu.be/zD7dXqE-VVA' },
  }), 201);
  assert.equal(teacherVideos[0].thumbnailUrl, 'https://i.ytimg.com/vi/zD7dXqE-VVA/mqdefault.jpg');
  assert.equal((await request('/outputs/python-drinks-thumbnail.jpg', { cookie: student })).status, 403);
  const publish = { name: '基礎 Python', desc: '練習題', status: 'published' };
  assert.equal((await request(path, {
    method: 'PATCH', cookie: teacher, body: publish, requestOrigin: 'https://other.test',
  })).status, 403);
  await data(request(path, { method: 'PATCH', cookie: teacher, body: publish }));
  const lessonId = teacherVideos[0].id;
  const practice = '/api/v1/studio/lessons/' + lessonId + '/practice';
  await db.query('UPDATE lessons SET segments = $2::jsonb WHERE id = $1',
    [lessonId, JSON.stringify([[0, 10, 'Test transcript']])]);
  assert.equal((await request(practice, { cookie: other })).status, 404);
  assert.equal((await request(practice, { cookie: student })).status, 403);
  assert.deepEqual(await data(request(practice + '/generate', {
    method: 'POST', cookie: teacher, body: {},
  })), questions.slice(0, 2));
  assert.deepEqual(await data(request(practice + '/generate', {
    method: 'POST', cookie: teacher, body: { count: 3, difficulty: 'advanced', focus: ' 比較變數指定與取值 ' },
  })), questions.slice(0, 3));
  assert.equal((await request(practice + '/generate', {
    method: 'POST', cookie: teacher, body: { count: 21 },
  })).status, 400);
  assert.deepEqual(await data(request(practice, { cookie: teacher })), []);
  assert.equal((await request(practice, { method: 'POST', cookie: teacher, body: { questions: [{}] } })).status, 400);
  const revised = questions.map(item => ({ ...item, explanation: 'Reviewed explanation' }));
  await data(request(practice, { method: 'POST', cookie: teacher, body: { questions: revised } }));
  assert.deepEqual(await data(request(practice, { cookie: teacher })), revised);
  const practiceCatalog = await data(request(visible, { cookie: student }));
  assert.deepEqual(practiceCatalog.find(item => item.id === course.slug).episodes[0].practiceQuestions, revised);
  const reduced = revised.filter((_, index) => index !== 1);
  const savePractice = (questions, previousQuestions) =>
    request(practice, { method: 'POST', cookie: teacher, body: { questions, previousQuestions } });
  assert.deepEqual(await data(savePractice(reduced, revised)), reduced);
  assert.equal((await request(practice, { method: 'POST', cookie: other, body: { questions: [] } })).status, 404);
  assert.equal((await savePractice([], revised)).status, 409);
  assert.deepEqual(await data(savePractice([], reduced)), []);
  assert.deepEqual(await data(request(practice, { cookie: teacher })), []);
  const afterRemoval = await data(request(visible, { cookie: student }));
  assert.deepEqual(afterRemoval.find(item => item.id === course.slug).episodes[0].practiceQuestions, []);
  const [lessonAfterRemoval] = await data(request(path + '/videos', { cookie: teacher }));
  assert.equal(lessonAfterRemoval.practiceCount, 0);
  const reels = '/api/v1/student/reels';
  const drafts = '/api/v1/studio/scripts';
  const draft = await data(request(drafts, {
    method: 'POST', cookie: teacher, body: { courseId: course.id, title: 'Python 短片', body: '先示範變數。' },
  }), 201);
  const script = drafts + '/' + draft.id;
  assert.deepEqual(await data(request(drafts, { cookie: other })), []);
  await data(request(script + '/submit', {
    method: 'POST', cookie: teacher, body: { url: 'https://www.youtube.com/shorts/zD7dXqE-VVA' },
  }));
  assert.deepEqual(await data(request(reels, { cookie: student })), []);
  assert.equal((await request(script + '/review', {
    method: 'POST', cookie: other, body: { decision: 'approved' },
  })).status, 409);
  assert.equal((await request(script + '/review', {
    method: 'POST', cookie: teacher, body: { decision: 'rejected' },
  })).status, 400);
  await data(request(script + '/review', {
    method: 'POST', cookie: teacher, body: { decision: 'rejected', note: '補充範例' },
  }));
  assert.deepEqual(await data(request(reels, { cookie: student })), []);
  await data(request(drafts, { method: 'POST', cookie: teacher, body: { id: draft.id, title: 'Python 入門', body: '示範兩個變數。' } }));
  await data(request(script + '/submit', { method: 'POST', cookie: teacher, body: { url: 'https://youtu.be/zD7dXqE-VVA' } }));
  await data(request(script + '/review', { method: 'POST', cookie: teacher, body: { decision: 'approved' } }));
  assert.equal((await data(request(reels, { cookie: student })))[0].title, 'Python 入門');

  const mp4Header = Buffer.from([0,0,0,12,102,116,121,112,105,115,111,109]);
  const upload = (cookie, body) => fetch(base + '/api/v1/studio/upload?' + new URLSearchParams({ course: course.id, title: '實體影片' }), {
    method: 'POST', headers: { Cookie: cookie, Origin: origin, 'Content-Type': 'video/mp4' }, body,
  });
  assert.equal((await upload(other, mp4Header)).status, 404);
  assert.equal((await upload(teacher, Buffer.alloc(12))).status, 400);
  const uploaded = await data(upload(teacher, mp4Header), 201);
  const media = '/media/' + uploaded.id + '.mp4';
  assert.equal((await request(media)).status, 404);
  assert.equal((await request(media, { cookie: other })).status, 404);
  const range = await fetch(base + media, { headers: { Cookie: student, Range: 'bytes=4-7' } });
  assert.equal(range.status, 206);
  assert.equal(await range.text(), 'ftyp');
  const results = await data(request(enroll + '/import', {
    method: 'POST', cookie: teacher, body: { rows: [
      { email: 'student@test.com' }, { email: 'student@test.com' }, { email: 'unknown@focusflow.test' }, {},
    ] },
  }));
  assert.deepEqual(results.results.map(row => row.status), ['unchanged', 'duplicate', 'account_not_found', 'invalid_email']);
  const catalog = await data(request(visible, { cookie: student }));
  assert.equal(catalog[0].title, '基礎 Python');
  assert.equal(catalog[0].episodes[0].youtubeId, 'zD7dXqE-VVA');
  assert.equal((await request(page, { cookie: student })).status, 200);

  const saved = '/api/v1/student/saved-courses/' + course.slug;
  assert.equal((await request(saved, { method: 'PUT', cookie: teacher, body: {} })).status, 403);
  for (let repeat = 0; repeat < 2; repeat++) {
    assert.equal((await request(saved, { method: 'PUT', cookie: student, body: {} })).status, 204);
  }
  assert.equal((await data(request(visible, { cookie: student })))[0].saved, true);
  assert.equal((await request(saved, { method: 'DELETE', cookie: student })).status, 204);
  assert.equal((await data(request(visible, { cookie: student })))[0].saved, false);
  assert.equal((await request(saved, { method: 'PUT', cookie: student, body: {} })).status, 204);

  const progress = '/api/v1/student/lessons/' + catalog[0].episodes[0].lessonId + '/progress';
  for (const completed of [true, false]) {
    assert.equal((await request(progress, {
      method: 'PUT', cookie: student, body: { completed },
    })).status, 204);
  }
  const newSession = await signIn('student@test.com', 'student-integration-test');
  const resumed = (await data(request(visible, { cookie: newSession })))[0];
  assert.deepEqual(resumed.progress.completed, [1]);
  assert.equal(resumed.saved, true);
  assert.equal((await data(request(enroll, { cookie: teacher })))[0].completed, 1);

  const deleteLesson = path + '/videos/' + catalog[0].episodes[0].lessonId;
  assert.equal((await request(deleteLesson, { method: 'DELETE', cookie: other })).status, 404);
  assert.equal((await request(deleteLesson, { method: 'DELETE', cookie: student })).status, 403);
  assert.equal((await request(deleteLesson, { method: 'DELETE', cookie: teacher })).status, 204);
  assert.equal((await request(deleteLesson, { method: 'DELETE', cookie: teacher })).status, 404);
  assert.deepEqual((await data(request(visible, { cookie: student })))[0].episodes.map(episode => episode.lessonId), [uploaded.id]);
  const updatedRoster = await data(request(enroll, { cookie: teacher }));
  assert.equal(updatedRoster[0].completed, 0);
  assert.equal(updatedRoster[0].total, 1);

  await data(request(enroll + '/' + roster[0].id, { method: 'DELETE', cookie: teacher }));
  assert.equal((await request(page, { cookie: student })).status, 404);
  assert.equal((await request(media, { cookie: student })).status, 404);
  assert.deepEqual(await data(request(reels, { cookie: student })), []);
  assert.equal((await request(progress, { method: 'PUT', cookie: student, body: { completed: true } })).status, 404);
  assert.equal((await (await request('/courses.js', { cookie: student })).text()).trim(), 'const courses = [];');
  assert.equal((await request(saved, { method: 'PUT', cookie: student, body: {} })).status, 404);
  const audit = await db.query('SELECT status FROM enrollment_events ORDER BY id');
  assert.deepEqual(audit.rows.map(row => row.status), ['active', 'revoked']);
});

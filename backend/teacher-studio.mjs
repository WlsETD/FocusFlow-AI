import { randomUUID } from 'node:crypto';
import { createWriteStream } from 'node:fs';
import { mkdir, open, rm } from 'node:fs/promises';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { youtubeId } from './courses.mjs';

export const mediaRoot = new URL('../.focusflow-media/', import.meta.url);
export const uploadLimit = 500 * 1024 * 1024;
const idFormat = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const data = (data, status = 200) => ({ data, status });
const problem = (status, message) => ({ status, message });

async function ownsCourse(db, user, id) {
  if (!idFormat.test(id || '')) return false;
  return (await db.query('SELECT 1 FROM courses WHERE id = $1 AND owner_id = $2 AND deleted_at IS NULL', [id,user.id])).rows.length > 0;
}

export async function uploadLesson(db, user, req, url, storage = mediaRoot) {
  if (user.role !== 'teacher') return problem(403, '此功能僅供教師使用。');
  const courseId = url.searchParams.get('course');
  const title = url.searchParams.get('title')?.trim();
  if (!title || title.length > 100) return problem(400, '請輸入 1 到 100 字的課節名稱。');
  if (!(await ownsCourse(db,user,courseId))) return problem(404, '找不到可管理的課程。');
  const length = Number(req.headers['content-length']);
  if (!Number.isSafeInteger(length) || length < 12 || length > uploadLimit) {
    return problem(413, '請選擇一支小於或等於 500 MB 的 MP4 影片。');
  }
  const id = randomUUID();
  const route = '/media/' + id + '.mp4';
  const file = new URL(id + '.mp4', storage);
  await mkdir(storage, { recursive:true });
  let completed = false;
  try {
    let received = 0;
    const limit = new Transform({
      transform(chunk, encoding, done) {
        received += chunk.length;
        done(received > length || received > uploadLimit ? new Error('Invalid upload size') : null, chunk);
      },
    });
    await pipeline(req, limit, createWriteStream(file, { flags:'wx' }));
    const handle = await open(file,'r');
    try {
      const prefix = Buffer.alloc(12);
      await handle.read(prefix,0,prefix.length,0);
      if (received !== length || prefix.toString('ascii',4,8) !== 'ftyp') return problem(400, '檔案格式無法辨識，請選擇 MP4。');
    } finally { await handle.close(); }
    const { rows } = await db.query(`
      INSERT INTO lessons(id,course_id,payload)
      SELECT $1,id,$4::jsonb FROM courses WHERE id=$2 AND owner_id=$3 AND deleted_at IS NULL AND status <> 'archived'
      RETURNING id
    `, [id,courseId,user.id,{ title, video:route }]);
    completed = Boolean(rows[0]);
    return completed ? data({ id, title },201) : problem(404,'課程已封存或移除。');
  } finally {
    if (!completed) await rm(file,{force:true});
  }
}

export async function studioApi(db, user, method, url, body) {
  const path = url.pathname;
  if (path === '/api/v1/student/reels' && method === 'GET') {
    if (user.role !== 'student') return problem(403,'此功能僅供學生使用。');
    return data((await db.query(`
      SELECT s.id,s.title,s.youtube_id,c.title AS course_title
      FROM short_scripts s JOIN courses c ON c.id=s.course_id JOIN enrollments e ON e.course_id=c.id
      WHERE s.status='approved' AND c.status='published' AND c.deleted_at IS NULL
        AND e.student_id=$1 AND e.status='active' ORDER BY s.reviewed_at DESC
    `,[user.id])).rows);
  }
  if (user.role !== 'teacher') return problem(403,'此功能僅供教師使用。');
  if (path === '/api/v1/studio/scripts' && method === 'GET') {
    return data((await db.query(`
      SELECT s.*, c.title AS course_title FROM short_scripts s JOIN courses c ON c.id=s.course_id
      WHERE c.owner_id=$1 AND c.deleted_at IS NULL ORDER BY s.updated_at DESC
    `,[user.id])).rows);
  }
  if (path === '/api/v1/studio/scripts' && method === 'POST') {
    const title = typeof body?.title === 'string' ? body.title.trim() : '';
    const script = typeof body?.body === 'string' ? body.body.trim() : '';
    if (!title || title.length > 100 || !script || script.length > 12000) return problem(400,'請檢查標題與腳本內容。');
    if (body.id) {
      if (!idFormat.test(body.id)) return problem(400,'腳本識別碼不正確。');
      const updated = await db.query(`
        UPDATE short_scripts s SET title=$3,body=$4,updated_at=now()
        FROM courses c WHERE s.id=$1 AND s.course_id=c.id AND c.owner_id=$2 AND c.deleted_at IS NULL
          AND s.status IN ('draft','rejected') RETURNING s.id
      `,[body.id,user.id,title,script]);
      return updated.rows.length ? data(updated.rows[0]) : problem(409,'腳本不在可編輯狀態。');
    }
    if (!(await ownsCourse(db,user,body.courseId))) return problem(404,'找不到可管理的課程。');
    const id = randomUUID();
    await db.query('INSERT INTO short_scripts(id,course_id,title,body) VALUES($1,$2,$3,$4)',[id,body.courseId,title,script]);
    return data({id},201);
  }
  const match = /^\/api\/v1\/studio\/scripts\/([^/]+)\/(submit|review)$/.exec(path);
  if (method !== 'POST' || !match || !idFormat.test(match[1])) return problem(404,'找不到這項功能。');
  const [, id, action] = match;
  if (action === 'submit') {
    const video = youtubeId(body?.url);
    if (!video) return problem(400,'請提供有效的 YouTube 短影片連結。');
    const result = await db.query(`
      UPDATE short_scripts s SET status='pending_review',youtube_id=$3,updated_at=now()
      FROM courses c WHERE s.id=$1 AND s.course_id=c.id AND c.owner_id=$2 AND c.deleted_at IS NULL
        AND s.status IN ('draft','rejected') RETURNING s.id
    `,[id,user.id,video]);
    return result.rows.length ? data(result.rows[0]) : problem(409,'腳本不在可送審狀態。');
  }
  const note = typeof body?.note === 'string' ? body.note.trim() : '';
  if (!['approved','rejected'].includes(body?.decision) || note.length > 500 || (body.decision === 'rejected' && !note)) {
    return problem(400,'請選擇審核結果，退回時請填寫理由。');
  }
  const result = await db.query(`
    UPDATE short_scripts s SET status=$3,review_note=$4,reviewed_by=$2,reviewed_at=now(),updated_at=now()
    FROM courses c WHERE s.id=$1 AND s.course_id=c.id AND c.owner_id=$2 AND c.deleted_at IS NULL
      AND s.status='pending_review' RETURNING s.id
  `,[id,user.id,body.decision,note]);
  return result.rows.length ? data(result.rows[0]) : problem(409,'這部短片已處理或無權審核。');
}

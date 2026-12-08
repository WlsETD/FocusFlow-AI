import { randomUUID, randomInt } from 'node:crypto';

export const tutorialVideo = '/outputs/Python入門－用變數計算飲料總價.mp4';
export const tutorialThumbnail = '/outputs/python-drinks-thumbnail.jpg';

function lessonThumbnail(payload) {
  if (/^[\w-]{11}$/.test(payload.youtubeId || '')) {
    return 'https://i.ytimg.com/vi/' + payload.youtubeId + '/mqdefault.jpg';
  }
  return payload.video === tutorialVideo.slice(1) ? tutorialThumbnail : null;
}

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const statuses = new Set(['draft', 'published', 'archived']);
const allowed = `c.deleted_at IS NULL AND (
  ($2 = 'teacher' AND c.owner_id = $1)
  OR ($2 = 'student' AND c.status = 'published' AND (c.access_mode = 'open' OR EXISTS (
    SELECT 1 FROM enrollments e WHERE e.course_id = c.id AND e.student_id = $1 AND e.status = 'active'
  )))
)`;

const error = (status, code, message) => ({ status, code, message });
const ok = (data, status = 200) => ({ status, data });
const missing = () => error(404, 'COURSE_NOT_FOUND', '找不到這門課程或沒有存取權限。');

function courseSummary(row) {
  return {
    id: row.id, slug: row.slug, name: row.title, desc: row.description, status: row.status,
    created: new Date(row.created_at).toISOString().slice(0, 10),
    lessonCount: Number(row.lesson_count ?? 0), hiddenFromCatalog: row.hidden_from_catalog, thumbnail: row.thumbnail, accessMode: row.access_mode, inviteCode: row.invite_code,
  };
}

export async function accessibleCourse(db, user, slug) {
  const result = await db.query(
    `SELECT c.id FROM courses c WHERE ${allowed} AND c.slug = $3`, [user.id, user.role, slug],
  );
  return result.rows[0] || null;
}

export async function canWatchFile(db, user, source) {
  const result = await db.query(`
    SELECT 1 FROM lessons l JOIN courses c ON c.id = l.course_id
    WHERE ${allowed} AND l.deleted_at IS NULL AND l.payload->>'video' = $3 LIMIT 1
  `, [user.id, user.role, source]);
  return result.rows.length > 0;
}

export async function studentCatalog(db, user, slug = null) {
  const { rows } = await db.query(`
    SELECT c.id, c.slug, c.title, c.description, c.category, c.provider, c.hidden_from_catalog, c.thumbnail,
      l.id AS lesson_id, l.payload, l.segments, l.estimated, p.last_played_at, p.completed_at, f.course_id IS NOT NULL AS saved
    FROM courses c LEFT JOIN lessons l ON l.course_id = c.id AND l.deleted_at IS NULL
    LEFT JOIN lesson_progress p ON p.lesson_id = l.id AND p.student_id = $1
    LEFT JOIN saved_courses f ON f.course_id = c.id AND f.student_id = $1
    WHERE ${allowed} AND ($3::text IS NULL OR c.slug = $3)
    ORDER BY c.catalog_order, l.position
  `, [user.id, user.role, slug]);
  const catalog = new Map();
  for (const row of rows) {
    if (!catalog.has(row.id)) {
      catalog.set(row.id, { id: row.slug, title: row.title, description: row.description,
        category: row.category, provider: row.provider, hiddenFromCatalog: row.hidden_from_catalog, thumbnail: row.thumbnail,
        episodes: [], progress: null, saved: row.saved });
    }
    if (row.lesson_id) {
      const course = catalog.get(row.id);
      course.episodes.push({ ...row.payload, lessonId: row.lesson_id,
        transcript: row.segments, estimatedTranscript: row.estimated });
      if (row.last_played_at) {
        const updated = new Date(row.last_played_at).getTime();
        const episode = course.episodes.length;
        const progress = course.progress ||= { episode, updated, completed: [] };
        if (row.completed_at) progress.completed.push(episode);
        if (updated > progress.updated) Object.assign(progress, { episode, updated });
      }
    }
  }
  return [...catalog.values()];
}

async function teacherCourse(db, user, courseId) {
  if (!uuid.test(courseId)) return null;
  const { rows } = await db.query(
    'SELECT * FROM courses WHERE id = $1 AND owner_id = $2 AND deleted_at IS NULL', [courseId, user.id],
  );
  return rows[0] || null;
}

async function listing(db, user) {
  const { rows } = await db.query(`
    SELECT c.*, (SELECT count(*) FROM lessons WHERE deleted_at IS NULL AND course_id = c.id) AS lesson_count
    FROM courses c WHERE owner_id = $1 AND deleted_at IS NULL ORDER BY created_at DESC, id
  `, [user.id]);
  return rows.map(courseSummary);
}

async function saveCourse(db, user, body, course = null) {
  const title = typeof body?.name === 'string' ? body.name.trim() : '';
  const description = typeof body?.desc === 'string' ? body.desc.trim() : '';
  if (!title || title.length > 60 || description.length > 200 || !statuses.has(body?.status)) {
    return error(400, 'INVALID_COURSE', '請檢查課程名稱、說明和狀態。');
  }
  const thumbnail = body.thumbnail === undefined ? course?.thumbnail || null : body.thumbnail;
  if (thumbnail !== null && (typeof thumbnail !== 'string' || thumbnail.length > 700000 ||
      !/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(thumbnail))) {
    return error(400, 'INVALID_THUMBNAIL', '請上傳 500 KB 以下的 JPG、PNG 或 WebP 圖片。');
  }
  const accessMode = body.accessMode ?? course?.access_mode ?? 'assigned';
  if (!['open', 'assigned', 'invite'].includes(accessMode)) return error(400, 'INVALID_COURSE', '請選擇課程開放方式。');
  const id = course?.id || randomUUID();
  const values = [id, user.id, title, description, body.status, thumbnail, accessMode];
  const { rows } = course
    ? await db.query(`
        UPDATE courses SET title = $3, description = $4, status = $5, thumbnail = $6, access_mode = $7
        WHERE id = $1 AND owner_id = $2 AND deleted_at IS NULL
        RETURNING *, (SELECT count(*) FROM lessons WHERE deleted_at IS NULL AND course_id = courses.id) AS lesson_count
      `, values)
    : await db.query(`
        INSERT INTO courses(id, owner_id, slug, title, description, status, thumbnail, access_mode, provider)
        VALUES ($1, $2, $1::uuid::text, $3, $4, $5, $6, $7, $8) RETURNING *
      `, [...values, user.display_name]);
  if (!rows[0]) return missing();
  if (accessMode === 'invite' && !rows[0].invite_code) {
    for (let attempt = 0; attempt < 20; attempt++) {
      const code = String(randomInt(1000000)).padStart(6, '0');
      try {
        const result = await db.query('UPDATE courses SET invite_code=$2 WHERE id=$1 AND invite_code IS NULL RETURNING invite_code', [id, code]);
        rows[0].invite_code = result.rows[0]?.invite_code || (await db.query('SELECT invite_code FROM courses WHERE id=$1', [id])).rows[0]?.invite_code;
        break;
      } catch (error) {
        if (error.code !== '23505') throw error;
      }
    }
    if (!rows[0].invite_code) return error(503, 'INVITE_UNAVAILABLE', '無法產生邀請碼，請重新儲存課程。');
  }
  return ok(courseSummary(rows[0]), course ? 200 : 201);
}

async function teacherLessons(db, courseId) {
  const { rows } = await db.query(`
    SELECT id, payload, jsonb_array_length(segments) AS segment_count, created_at
    FROM lessons WHERE deleted_at IS NULL AND course_id = $1 ORDER BY position
  `, [courseId]);
  return rows.map(row => ({
    id: row.id, title: row.payload.title, own: courseId, on: [courseId],
    yt: row.payload.youtubeId ? 'ok' : 'off', status: 'completed',
    dur: '—', segments: row.segment_count, cited: 0,
    practiceCount: Array.isArray(row.payload.practiceQuestions) ? row.payload.practiceQuestions.length : 0,
    thumbnailUrl: lessonThumbnail(row.payload),
    at: new Date(row.created_at).toISOString().slice(0, 10),
  }));
}

export function youtubeId(value) {
  if (typeof value !== 'string' || value.length > 500) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
    if (!['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be'].includes(url.hostname)) return null;
    const id = url.hostname === 'youtu.be' ? url.pathname.slice(1)
      : url.pathname === '/watch' ? url.searchParams.get('v')
      : /^\/(?:shorts|embed)\/([\w-]+)$/.exec(url.pathname)?.[1];
    return /^[\w-]{11}$/.test(id || '') ? id : null;
  } catch {
    return null;
  }
}

async function addLesson(db, course, body) {
  const source = youtubeId(body?.url);
  const title = typeof body?.title === 'string' ? body.title.trim() : '';
  if (!source || !title || title.length > 100) {
    return error(400, 'INVALID_LESSON', '請輸入課節名稱與有效的 YouTube 連結。');
  }
  const id = randomUUID();
  const result = await db.query(`
    INSERT INTO lessons(id, course_id, payload)
    SELECT $1, id, $3::jsonb FROM courses WHERE id = $2 AND deleted_at IS NULL
    RETURNING id
  `, [id, course.id, { title, youtubeId: source }]);
  if (!result.rows.length) return missing();
  return ok(await teacherLessons(db, course.id), 201);
}

async function roster(db, courseId) {
  const { rows } = await db.query(`
    SELECT e.id, e.status, u.email, u.display_name AS name,
      (SELECT count(*) FROM lessons WHERE deleted_at IS NULL AND course_id = e.course_id) AS total,
      (SELECT count(*) FROM lesson_progress p JOIN lessons l ON l.id = p.lesson_id AND l.deleted_at IS NULL
       WHERE l.course_id = e.course_id AND p.student_id = e.student_id AND p.completed_at IS NOT NULL) AS completed
    FROM enrollments e JOIN users u ON u.id = e.student_id
    WHERE e.course_id = $1 ORDER BY e.status, u.display_name, e.id
  `, [courseId]);
  return rows.map(row => ({ ...row, courseId, sid: '—',
    total: Number(row.total), completed: Number(row.completed) }));
}

function normalizeEmail(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return email.length <= 254 && emailPattern.test(email) ? email : null;
}

async function assign(db, user, courseId, email) {
  const { rows } = await db.query(`
    WITH target AS (
      SELECT id FROM users WHERE email = $1 AND role = 'student' AND disabled_at IS NULL
    ), change AS (
      INSERT INTO enrollments(id, course_id, student_id, status)
      SELECT $2, c.id, target.id, 'active' FROM courses c CROSS JOIN target
      WHERE c.id = $3 AND c.owner_id = $4 AND c.deleted_at IS NULL
      ON CONFLICT(course_id, student_id) DO UPDATE SET status = 'active', updated_at = now()
      WHERE enrollments.status <> 'active' RETURNING id
    ), audit AS (
      INSERT INTO enrollment_events(enrollment_id, actor_id, status)
      SELECT id, $4, 'active' FROM change
    )
    SELECT EXISTS(SELECT 1 FROM target) AS found, EXISTS(SELECT 1 FROM change) AS changed
  `, [email, randomUUID(), courseId, user.id]);
  return rows[0].changed ? 'assigned' : rows[0].found ? 'unchanged' : 'account_not_found';
}

async function revoke(db, user, courseId, enrollmentId) {
  if (!uuid.test(enrollmentId)) return error(404, 'ENROLLMENT_NOT_FOUND', '找不到修課紀錄。');
  await db.query(`
    WITH change AS (
      UPDATE enrollments e SET status = 'revoked', updated_at = now()
      FROM courses c WHERE e.id = $1 AND e.course_id = $2 AND c.id = e.course_id
        AND c.owner_id = $3 AND c.deleted_at IS NULL AND e.status = 'active' RETURNING e.id
    )
    INSERT INTO enrollment_events(enrollment_id, actor_id, status)
    SELECT id, $3, 'revoked' FROM change
  `, [enrollmentId, courseId, user.id]);
  return ok(await roster(db, courseId));
}

async function importRoster(db, user, courseId, body) {
  if (!Array.isArray(body?.rows) || !body.rows.length || body.rows.length > 200) {
    return error(400, 'INVALID_ROSTER', '每批請提供 1 到 200 筆學生名單。');
  }
  const results = [];
  const seen = new Set();
  for (const [index, row] of body.rows.entries()) {
    const email = normalizeEmail(row?.email);
    const status = !email ? 'invalid_email' : seen.has(email) ? 'duplicate'
      : await assign(db, user, courseId, email);
    if (email) seen.add(email);
    results.push({ row: index + 1, email, status });
  }
  return ok({ results, roster: await roster(db, courseId) });
}

export async function courseApi(db, user, method, path, body, url) {
  if (path === '/api/v1/student/join-course' && method === 'POST') {
    if (user.role !== 'student') return error(403, 'FORBIDDEN', '此功能僅供學生使用。');
    const code = typeof body?.code === 'string' ? body.code.trim() : '';
    if (!/^\d{6}$/.test(code)) return error(400, 'INVALID_CODE', '請輸入六位數邀請碼。');
    const result = await db.query(`
      WITH target AS (
        SELECT id, title, slug FROM courses WHERE invite_code=$1 AND access_mode='invite'
          AND status='published' AND deleted_at IS NULL
      ), changed AS (
        INSERT INTO enrollments(id,course_id,student_id,status)
        SELECT $2,id,$3,'active' FROM target
        ON CONFLICT(course_id,student_id) DO UPDATE SET status='active', updated_at=now()
          WHERE enrollments.status <> 'active'
        RETURNING id
      ), audit AS (
        INSERT INTO enrollment_events(enrollment_id,actor_id,status)
        SELECT id,$3,'active' FROM changed
      )
      SELECT title,slug FROM target
    `, [code, randomUUID(), user.id]);
    return result.rows[0] ? ok(result.rows[0]) : error(404, 'INVALID_CODE', '邀請碼無效或課程尚未開放。');
  }
  const saved = /^\/api\/v1\/student\/saved-courses\/([a-z0-9-]+)$/.exec(path);
  if (saved && ['PUT', 'DELETE'].includes(method)) {
    if (user.role !== 'student') return error(403, 'FORBIDDEN', '此功能僅供學生使用。');
    if (method === 'DELETE') {
      await db.query('DELETE FROM saved_courses WHERE student_id = $1 AND course_id = (SELECT id FROM courses WHERE slug = $2)',
        [user.id, saved[1]]);
      return { status: 204 };
    }
    const result = await db.query(`
      WITH eligible AS (
        SELECT c.id FROM courses c WHERE ${allowed} AND c.slug = $3 AND NOT c.hidden_from_catalog
      ), write AS (
        INSERT INTO saved_courses(student_id, course_id) SELECT $1, id FROM eligible
        ON CONFLICT (student_id, course_id) DO NOTHING
      )
      SELECT EXISTS(SELECT 1 FROM eligible) AS valid
    `, [user.id, user.role, saved[1]]);
    return result.rows[0].valid ? { status: 204 } : missing();
  }
  const progress = /^\/api\/v1\/student\/lessons\/([^/]+)\/progress$/.exec(path);
  if (progress && method === 'PUT') {
    if (user.role !== 'student') return error(403, 'FORBIDDEN', '此功能僅供學生使用。');
    if (!uuid.test(progress[1]) || typeof body?.completed !== 'boolean') {
      return error(400, 'INVALID_PROGRESS', '學習進度格式不正確。');
    }
    const written = await db.query(`
      INSERT INTO lesson_progress(student_id, lesson_id, completed_at)
      SELECT $1, l.id, CASE WHEN $4 THEN now() END
      FROM courses c JOIN lessons l ON l.course_id = c.id AND l.deleted_at IS NULL
      WHERE ${allowed} AND l.id = $3
      ON CONFLICT(student_id, lesson_id) DO UPDATE
      SET last_played_at = now(), completed_at = COALESCE(lesson_progress.completed_at, EXCLUDED.completed_at)
      RETURNING lesson_id
    `, [user.id, user.role, progress[1], body.completed]);
    return written.rows.length ? { status: 204 } : missing();
  }
  if (path === '/api/v1/student/courses' && method === 'GET') {
    if (user.role !== 'student') return error(403, 'FORBIDDEN', '此功能僅供學生使用。');
    const slug = url.searchParams.get('course');
    const data = await studentCatalog(db, user, slug);
    return slug && !data.length ? missing() : ok(data);
  }
  if (user.role !== 'teacher') return error(403, 'FORBIDDEN', '此功能僅供教師使用。');
  if (path === '/api/v1/courses') {
    if (method === 'GET') return ok(await listing(db, user));
    if (method === 'POST') return saveCourse(db, user, body);
  }
  const match = /^\/api\/v1\/courses\/([^/]+)(?:\/(videos|enrollments)(?:\/([^/]+))?)?$/.exec(path);
  if (!match) return error(404, 'NOT_FOUND', '找不到這項 API。');
  const [, courseId, section, itemId] = match;
  const course = await teacherCourse(db, user, courseId);
  if (!course) return missing();
  if (!section && method === 'PATCH') return saveCourse(db, user, body, course);
  if (!section && method === 'DELETE') {
    await db.query('UPDATE courses SET deleted_at = now() WHERE id = $1 AND owner_id = $2 AND deleted_at IS NULL',
      [courseId, user.id]);
    return { status: 204 };
  }
  if (section === 'videos' && itemId && method === 'DELETE') {
    if (!uuid.test(itemId)) return error(404, 'LESSON_NOT_FOUND', '找不到這個課節。');
    const result = await db.query(
      `UPDATE lessons l SET deleted_at = now()
       FROM courses c WHERE l.id = $1 AND l.course_id = c.id AND c.id = $2
         AND c.owner_id = $3 AND c.deleted_at IS NULL AND l.deleted_at IS NULL RETURNING l.id`,
      [itemId, courseId, user.id],
    );
    return result.rows.length ? { status: 204 } : error(404, 'LESSON_NOT_FOUND', '找不到這個課節。');
  }
  if (section === 'videos' && !itemId) {
    if (method === 'GET') return ok(await teacherLessons(db, courseId));
    if (method === 'POST') return addLesson(db, course, body);
  }
  if (section === 'enrollments') {
    if (method === 'GET' && !itemId) return ok(await roster(db, courseId));
    if (method === 'DELETE' && itemId && itemId !== 'import') return revoke(db, user, courseId, itemId);
    if (method === 'POST' && itemId === 'import') return importRoster(db, user, courseId, body);
    if (method === 'POST' && !itemId) {
      const email = normalizeEmail(body?.email);
      if (!email) return error(400, 'INVALID_EMAIL', '請輸入完整的學生 Email。');
      const status = await assign(db, user, courseId, email);
      if (status === 'account_not_found') return error(404, 'STUDENT_NOT_FOUND', '找不到啟用中的學生帳號。');
      return ok(await roster(db, courseId), status === 'assigned' ? 201 : 200);
    }
  }
  return error(404, 'NOT_FOUND', '找不到這項 API。');
}

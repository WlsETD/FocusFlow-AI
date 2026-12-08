import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { createPool } from './database.mjs';

async function readLegacy(file, expression) {
  const contents = await readFile(new URL('../' + file, import.meta.url), 'utf8');
  return vm.runInNewContext(contents + '\n' + expression, Object.create(null), {
    filename: file, timeout: 1500, contextCodeGeneration: { strings: false, wasm: false },
  });
}

async function importLegacy(client, { restoreTeacherCatalog = false } = {}) {
  const catalog = await readLegacy('courses.js', 'courses');
  const [transcripts, estimated] = await readLegacy(
    'transcripts.js', '[lessonTranscripts, [...estimatedTranscriptIds]]',
  );
  const { rows } = await client.query(`
    SELECT id, role FROM users WHERE disabled_at IS NULL AND (
      (email = 'teacher@test.com' AND role = 'teacher') OR
      (email = 'student@test.com' AND role = 'student')
    )
  `);
  const owner = rows.find(row => row.role === 'teacher')?.id;
  const student = rows.find(row => row.role === 'student')?.id;
  if (!owner) throw new Error('An active teacher@test.com account is required.');
  if (!restoreTeacherCatalog && !student) throw new Error('Run npm run db:seed before importing the demo catalog.');

  await client.query('BEGIN');
  try {
    await client.query('SELECT pg_advisory_xact_lock(733148291)');
    const restoreVersion = 'teacher-catalog-restore-2026-12-09';
    if (restoreTeacherCatalog) {
      const previous = await client.query('SELECT 1 FROM schema_migrations WHERE version = $1', [restoreVersion]);
      if (previous.rowCount) {
        await client.query('COMMIT');
        return;
      }
    }
    let imported = 0;
    let lessons = 0;
    for (const course of catalog) {
      const id = randomUUID();
      const created = await client.query(`
        INSERT INTO courses(id, owner_id, slug, title, description, category, provider, hidden_from_catalog, status)
        VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT(slug) DO NOTHING RETURNING id
      `, [id, owner, course.id, course.title, course.description, course.category,
        course.provider || '', Boolean(course.hiddenFromCatalog), restoreTeacherCatalog ? 'draft' : 'published']);
      // Seed only a new course so a rerun preserves teacher edits and revoked memberships.
      if (!created.rowCount) continue;
      const entries = course.episodes?.length ? course.episodes : course.video ? [course] : [];
      for (const [index, item] of entries.entries()) {
        const payload = Object.fromEntries(['title', 'youtubeId', 'video', 'captionLanguage', 'questions', 'chapters']
          .filter(key => item[key] !== undefined).map(key => [key, item[key]]));
        const key = item.youtubeId || course.id;
        await client.query(`
          INSERT INTO lessons(id, course_id, legacy_number, payload, segments, estimated)
          VALUES($1,$2,$3,$4,$5,$6)
        `, [randomUUID(), id, index + 1, payload, JSON.stringify(transcripts[key] || []), estimated.includes(key)]);
        lessons++;
      }
      if (!restoreTeacherCatalog) {
        await client.query(`
          WITH enrollment AS (
            INSERT INTO enrollments(id, course_id, student_id, status)
            VALUES($1,$2,$3,'active') RETURNING id
          )
          INSERT INTO enrollment_events(enrollment_id, actor_id, status)
          SELECT id, $4, 'active' FROM enrollment
        `, [randomUUID(), id, student, owner]);
      }
      imported++;
    }
    if (restoreTeacherCatalog) {
      await client.query('INSERT INTO schema_migrations(version) VALUES($1)', [restoreVersion]);
    }
    await client.query('COMMIT');
    console.log('Imported courses:', imported, 'lessons:', lessons);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function main() {
  const restoreTeacherCatalog = process.argv[2] === '--restore-teacher-catalog';
  if (restoreTeacherCatalog) {
    if (process.env.CONTEXT !== 'production') throw new Error('Teacher catalog restore requires a production build.');
  } else {
    const target = new URL(process.env.DATABASE_URL || '');
    if (process.env.NODE_ENV === 'production' || !['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname)) {
      throw new Error('The demo catalog importer is for local development only.');
    }
  }
  const pool = createPool(process.env.DATABASE_URL || (restoreTeacherCatalog ? process.env.NETLIFY_DB_URL : undefined));
  try {
    const client = await pool.connect();
    try { await importLegacy(client, { restoreTeacherCatalog }); } finally { client.release(); }
  } finally {
    await pool.end();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

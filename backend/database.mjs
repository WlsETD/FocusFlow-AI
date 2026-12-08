import { randomUUID } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { hashPassword } from './credentials.mjs';

const migrations = new URL('./migrations/', import.meta.url);

export function createPool(connectionString = process.env.DATABASE_URL) {
  if (!connectionString) throw new Error('DATABASE_URL is required');
  return new pg.Pool({ connectionString, connectionTimeoutMillis: 5000 });
}

export async function migrate(client) {
  const filenames = (await readdir(migrations)).filter(name => /^\d+_.+\.sql$/.test(name)).sort();
  await client.query('BEGIN');
  try {
    await client.query('SELECT pg_advisory_xact_lock(733148290)');
    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )
    `);
    const applied = new Set((await client.query('SELECT version FROM schema_migrations')).rows.map(row => row.version));
    for (const filename of filenames) {
      if (applied.has(filename)) continue;
      await client.query(await readFile(new URL(filename, migrations), 'utf8'));
      await client.query('INSERT INTO schema_migrations(version) VALUES ($1)', [filename]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

export async function seed(client, env = process.env) {
  if (env.NODE_ENV === 'production') throw new Error('Seed accounts are for development only');
  const accounts = [
    ['student@test.com', '測試學生', 'student', env.SEED_STUDENT_PASSWORD],
    ['teacher@test.com', '測試教師', 'teacher', env.SEED_TEACHER_PASSWORD],
  ];
  const databaseHost = env.DATABASE_URL ? new URL(env.DATABASE_URL).hostname : '';
  const localDatabase = ['127.0.0.1', 'localhost', '[::1]'].includes(databaseHost);
  if (accounts.some(([, , role, password]) =>
    !(localDatabase && password === role) && (!password || password.length < 12 || password.length > 128))
      || accounts[0][3] === accounts[1][3]) {
    throw new Error('Set two different seed passwords of 12–128 characters, or use the local demo passwords on loopback');
  }

  if (env.SEED_ADMIN_PASSWORD) {
    const password = env.SEED_ADMIN_PASSWORD;
    if (!(localDatabase && password === 'admin') && (password.length < 12 || password.length > 128)) {
      throw new Error('Admin seed password must be 12–128 characters');
    }
    accounts.push(['admin@test.com', '管理員', 'admin', password]);
  }
  const rows = await Promise.all(accounts.map(async ([email, name, role, password]) =>
    [randomUUID(), email, name, role, await hashPassword(password)]));
  await client.query('BEGIN');
  try {
    for (const row of rows) {
      await client.query(`
        INSERT INTO users(id, email, display_name, role, password_hash)
        VALUES ($1, $2, $3, $4, $5) ON CONFLICT (email) DO NOTHING
      `, row);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

async function run() {
  const command = process.argv[2];
  const operation = { migrate, seed }[command];
  if (!operation) throw new Error('Expected migrate or seed');
  const connectionString = process.env.DATABASE_URL ||
    (command === 'migrate' ? process.env.NETLIFY_DB_URL : undefined);
  const pool = createPool(connectionString);
  try {
    const client = await pool.connect();
    try {
      await operation(client);
      console.log('Database operation complete:', process.argv[2]);
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

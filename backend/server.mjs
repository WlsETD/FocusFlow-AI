import { saveProfile } from './student-profile.mjs';
import { createServer } from 'node:http';
import nodemailer from 'nodemailer';
import { createHmac, randomUUID } from 'node:crypto';
import { open, readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createPool } from './database.mjs';
import { handleLineWebhook, createBotStatus, readBotSettings, webhookPath } from './line-bot.mjs';
import { practiceApi, practicePath } from './practice-api.mjs';
import { answerCourseQuestion, openAIClient } from './openai-qa.mjs';
import { needsLineName, createLineLogin, lineAuthPath, lineQuestionsPage, readLineSettings } from './line-login.mjs';
import { accessibleCourse, canWatchFile, courseApi, studentCatalog, tutorialVideo, tutorialThumbnail } from './courses.mjs';
import { mediaRoot, studioApi, uploadLesson } from './teacher-studio.mjs';
import { hashPassword, sessionToken, tokenHash, verifyPassword } from './credentials.mjs';

const root = new URL('../', import.meta.url);
const protectedAccounts = ['teacher@test.com', 'student@test.com', 'admin@test.com'];
const sessionAge = 8 * 60 * 60;
const cookieName = 'focusflow_session';
const tutorialVideoPath = encodeURI(tutorialVideo);
const assets = new Set([
  '/Teacher/reels.css', '/Teacher/reels.js', '/Teacher/clapper.webp',
  lineQuestionsPage, '/Admin/index.html', '/Homepage/index.html', '/index.html', '/learn.html', '/Teacher/index.html', '/login-page/index.html',
  '/courses.js', '/transcripts.js', '/progress.js', '/practice.js',
  '/student-profile.js', '/student-profile.css', '/issue-report.js', '/issue-report.css', '/site-font.css', '/student-menu.js', '/student-menu.css',
  '/auth-client.js', '/studio.js', '/preview-play.svg', '/login-page/bg.webp', '/login-page/bg-sunset.webp',
  '/login-page/f00c3321-5b0c-464d-81a1-53fde91054e1.png',
  tutorialVideo, tutorialThumbnail,
]);
const mediaTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
};
const pageRoles = new Map([
  [lineQuestionsPage, 'student'],
  ['/Admin/index.html', 'admin'], ['/index.html', 'student'], ['/learn.html', 'student'], ['/Teacher/index.html', 'teacher'],
  [tutorialVideo, 'student'], [tutorialThumbnail, 'teacher'],
]);

async function sendVideo(req, res, file) {
  const handle = await open(file);
  try {
    const { size } = await handle.stat();
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
    const headers = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes' };
    let start = 0;
    let end = size - 1;
    if (range) {
      start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
      end = range[1] && range[2] ? Math.min(end, Number(range[2])) : end;
      if (start > end) {
        res.writeHead(416, { ...headers, 'Content-Range': 'bytes */' + size });
        return res.end();
      }
      headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + size;
    }
    res.writeHead(range ? 206 : 200, { ...headers, 'Content-Length': end - start + 1 });
    if (req.method === 'HEAD' || size === 0) return res.end();
    const stream = handle.createReadStream({ start, end });
    stream.on('error', () => res.destroy());
    res.once('close', () => stream.destroy());
    stream.pipe(res);
    await new Promise(resolve => stream.once('close', resolve));
  } finally {
    await handle.close();
  }
}

function sessionHash(req) {
  const match = (req.headers.cookie || '').match(/(?:^|;\s*)focusflow_session=([a-f0-9]{64})(?:;|$)/);
  return match ? tokenHash(match[1]) : null;
}

function cookie(token, age, secure) {
  const attributes = [cookieName + '=' + token, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=' + age];
  if (secure) attributes.push('Secure');
  return attributes.join('; ');
}

function respond(res, status, body, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
  res.end(JSON.stringify(body));
}

function failure(res, status, code, message) {
  respond(res, status, { code, message });
}

async function readJson(req, limit) {
  if (req.headers['content-type']?.split(';')[0]?.trim() !== 'application/json') return null;
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit) {
      req.resume();
      return null;
    }
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { return null; }
}

async function readLogin(req) {
  const body = await readJson(req, 4096);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body?.password;
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      || typeof password !== 'string' || password.length < 1 || password.length > 128) return null;
  return { email, password };
}

function publicUser(row) {
  return { id: row.id, email: row.email, name: row.display_name, role: row.role };
}

async function currentUser(db, req) {
  const hash = sessionHash(req);
  if (!hash) return null;
  const { rows } = await db.query(`
    SELECT u.id, u.email, u.display_name, u.role
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = $1 AND s.revoked_at IS NULL
      AND s.expires_at > now() AND u.disabled_at IS NULL
  `, [hash]);
  return rows[0] || null;
}

export function createApp({ db, origin, assetRoot = root, lineSettings = readLineSettings(origin), lineFetcher = fetch, mediaDirectory = mediaRoot, botSettings = readBotSettings(origin), botFetcher = fetch, aiClient = openAIClient(), sendAuthMail = null }) {
  const smtpConfigured = process.env.SMTP_USER && process.env.SMTP_PASSWORD;
  const transport = smtpConfigured ? nodemailer.createTransport({
    host: 'smtp.gmail.com', port: 465, secure: true,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD.replace(/\s/g, '') },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 20000,
  }) : null;
  const smtpMailer = transport ? async ({ email, subject, link }) => {
    await transport.sendMail({ from: process.env.SMTP_USER, to: email, subject, text: subject + '\n\n' + link });
  } : null;
  const mailer = sendAuthMail || smtpMailer || (process.env.RESEND_API_KEY && process.env.AUTH_MAIL_FROM
    ? async ({ email, subject, link }) => {
      const result = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + process.env.RESEND_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.AUTH_MAIL_FROM, to: [email], subject, text: subject + '\n\n' + link }),
      });
      if (!result.ok) throw new Error('Mail delivery failed');
    } : null);
  async function sendLink(user, purpose) {
    const token = sessionToken();
    await db.query("INSERT INTO auth_tokens(token_hash,user_id,purpose,expires_at) VALUES($1,$2,$3,now()+interval '30 minutes')",
      [tokenHash(token), user.id, purpose]);
    const link = origin + '/login-page/index.html#' + purpose + '=' + token;
    try { await mailer({ email: user.email, subject: purpose === 'verify' ? '驗證 FocusFlow 信箱' : '重設 FocusFlow 密碼', link }); }
    catch (error) {
      await db.query('DELETE FROM auth_tokens WHERE token_hash=$1', [tokenHash(token)]);
      throw error;
    }
  }
  const secure = new URL(origin).protocol === 'https:';
  const lineLogin = createLineLogin({ db, settings: lineSettings, secure, fetcher: lineFetcher });
  const botStatus = createBotStatus(botSettings, botFetcher);
  const limits = new Map();
  let nextSweep = 0;
  let activeChecks = 0;

  function admitLogin(ip, maximum = 10) {
    const now = Date.now();
    if (now >= nextSweep) {
      for (const [address, entry] of limits) {
        if (entry.expires <= now) limits.delete(address);
      }
      nextSweep = now + 60_000;
    }
    const previous = limits.get(ip);
    if (previous?.expires > now) {
      if (previous.count >= maximum) return false;
      previous.count++;
      return true;
    }
    if (limits.size >= 5000) return false;
    limits.set(ip, { count: 1, expires: now + 60_000 });
    return true;
  }

  async function establishSession(req, user) {
    const token = sessionToken();
    await db.query(`
      WITH revoke_existing AS (
        UPDATE sessions SET revoked_at = now()
        WHERE token_hash = $4 AND revoked_at IS NULL
      )
      INSERT INTO sessions(token_hash, user_id, expires_at)
      VALUES ($1, $2, now() + $3 * interval '1 second')
    `, [tokenHash(token), user.id, sessionAge, sessionHash(req)]);
    return cookie(token, sessionAge, secure);
  }

  async function login(req, res) {
    if (!admitLogin('login:' + req.socket.remoteAddress, 5)) {
      return failure(res, 429, 'TOO_MANY_ATTEMPTS', '每分鐘最多嘗試登入 5 次，請等待 1 分鐘後再試。');
    }
    const input = await readLogin(req);
    if (!input) return failure(res, 400, 'INVALID_LOGIN', '請輸入有效的 Email 與密碼。');
    if (activeChecks >= 4) return failure(res, 429, 'TOO_MANY_ATTEMPTS', '登入忙碌，請稍後再試。');

    activeChecks++;
    try {
      const { rows } = await db.query(
        'SELECT * FROM users WHERE email = $1 AND disabled_at IS NULL', [input.email],
      );
      const user = rows[0];
      const valid = await verifyPassword(input.password, user?.password_hash);
      if (!user || !valid) return failure(res, 401, 'INVALID_CREDENTIALS', 'Email 或密碼不正確。');
      if (!user.email_verified) return failure(res, 403, 'EMAIL_UNVERIFIED', '請先驗證信箱。可透過忘記密碼重新寄送驗證信。');

      const session = await establishSession(req, user);
      respond(res, 200, { data: publicUser(user) }, { 'Set-Cookie': session });
    } finally {
      activeChecks--;
    }
  }

  async function api(req, res, url) {
    const { pathname } = url;
    if (!['GET', 'HEAD'].includes(req.method) && req.headers.origin !== origin) {
      return failure(res, 403, 'INVALID_ORIGIN', '請從 FocusFlow 網頁送出這個請求。');
    }
    if (pathname === '/api/v1/student/profile' && ['GET', 'POST'].includes(req.method)) {
      const user = await currentUser(db, req);
      if (!user) return failure(res, 401, 'UNAUTHENTICATED', '請先登入。');
      if (user.role !== 'student') return failure(res, 403, 'FORBIDDEN', '請使用學生帳號。');
      const locked = protectedAccounts.includes(user.email);
      if (req.method === 'GET') {
        const { rows } = await db.query('SELECT avatar FROM users WHERE id=$1', [user.id]);
        return respond(res, 200, { data: { ...publicUser(user), avatar: rows[0].avatar, locked } });
      }
      if (!admitLogin('profile:' + user.id, 10)) return failure(res, 429, 'RATE_LIMIT', '請稍後再試。');
      const input = await readJson(req, 360 * 1024);
      const result = await saveProfile({ db, user, input, session: sessionHash(req), mailer, origin, locked });
      if (!result.data) return failure(res, result.status, 'PROFILE_ERROR', result.message);
      return respond(res, 200, { data: result.data });
    }
    if (pathname === lineAuthPath + '/name' && req.method === 'POST') {
      const user = await currentUser(db, req);
      if (!user) return failure(res, 401, 'UNAUTHENTICATED', '請重新使用 LINE 登入。');
      if (!needsLineName(user)) return failure(res, 403, 'FORBIDDEN', '此帳號不需要設定 LINE 暱稱。');
      const body = await readJson(req, 4096);
      const name = typeof body?.name === 'string' ? body.name.normalize('NFC').trim() : '';
      if (!/[^\p{C}\p{Z}\p{M}]/u.test(name) || /[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(name)
          || [...name].length > 24 || needsLineName({ ...user, display_name: name })) {
        return failure(res, 400, 'INVALID_NAME', '請輸入 1 至 24 字的個人暱稱。');
      }
      const result = await db.query(`
        UPDATE users SET display_name=$2 WHERE id=$1 AND display_name=$3 AND line_subject IS NOT NULL
          AND email IS NULL AND role='student' AND disabled_at IS NULL AND deleted_at IS NULL RETURNING id
      `, [user.id, name, user.display_name]);
      if (!result.rows.length) return failure(res, 409, 'NAME_SET', '暱稱已更新，請重新整理。');
      return respond(res, 200, { message: '暱稱已儲存。' });
    }
    if (pathname === lineAuthPath + '/connect') {
      const user = await currentUser(db, req);
      if (!user) return failure(res, 401, 'UNAUTHENTICATED', '請先登入。');
      if (user.role !== 'student') return failure(res, 403, 'FORBIDDEN', '請使用學生帳號。');

      const connected = lineSettings && await db.query(`
        WITH identity AS (
          SELECT subject FROM line_identities WHERE channel_id=$1 AND user_id=$2
          UNION ALL SELECT line_subject FROM users WHERE line_channel=$1 AND id=$2
        )
        SELECT EXISTS(SELECT 1 FROM line_chat_activation WHERE channel_id=$1 AND subject=i.subject AND user_id=$2) AS active,
               EXISTS(SELECT 1 FROM line_identities WHERE channel_id=$1 AND subject=i.subject AND user_id<>$2) AS email_priority
        FROM identity i`, [lineSettings.channelId, user.id]);
      const link = connected?.rows[0];
      const linked = Boolean(link);
      if (req.method === 'GET') {
        return respond(res, 200, { data: { enabled: lineLogin.enabled, linked, active: Boolean(link?.active),
          emailPriority: Boolean(link?.email_priority), bot: await botStatus(), ai: Boolean(aiClient) } });
      }
      if (req.method !== 'POST') return failure(res, 405, 'METHOD_NOT_ALLOWED', '不支援這項操作。');
      if (!admitLogin('student-line:' + user.id)) {
        return failure(res, 429, 'TOO_MANY_ATTEMPTS', '操作過於頻繁，請稍後再試。');
      }
      if (!lineLogin.enabled || linked || !user.email) {
        res.writeHead(303, { Location: lineQuestionsPage + '?line=' + (linked ? 'linked' : 'unavailable') });
        return res.end();
      }
      return lineLogin.start(req, res, user);
    }
    if (req.method === 'GET' && pathname === lineAuthPath + '/status') {
      return respond(res, 200, { data: { enabled: lineLogin.enabled, pending: false } });
    }
    if (req.method === 'GET' && [lineAuthPath + '/start', lineAuthPath + '/callback'].includes(pathname)) {
      if (!lineLogin.enabled) {
        res.writeHead(303, { Location: '/login-page/index.html?line=unavailable' });
        return res.end();
      }
      if (pathname.endsWith('/callback')) return lineLogin.callback(req, res, url, establishSession, () => currentUser(db, req));
      if (!admitLogin(req.socket.remoteAddress)) {
        return failure(res, 429, 'TOO_MANY_ATTEMPTS', '登入嘗試過多，請稍後再試。');
      }
      return lineLogin.start(req, res);
    }
    if (req.method === 'POST' && ['/api/v1/auth/recovery', '/api/v1/auth/verify', '/api/v1/auth/reset'].includes(pathname)) {
      if (!admitLogin('recovery:' + req.socket.remoteAddress)) return failure(res, 429, 'TOO_MANY_ATTEMPTS', '操作過於頻繁，請稍後再試。');
      const input = await readJson(req, 4096);
      if (pathname.endsWith('/recovery')) {
        if (!mailer) return failure(res, 503, 'MAIL_UNAVAILABLE', '電子郵件服務尚未設定，請稍後再試。');
        const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : '';
        if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return failure(res, 400, 'INVALID_EMAIL', '請輸入有效的 Email。');
        const { rows } = await db.query('SELECT id,email,email_verified FROM users WHERE email=$1 AND disabled_at IS NULL', [email]);
        if (rows[0]) {
          try { await sendLink(rows[0], rows[0].email_verified ? 'reset' : 'verify'); }
          catch { return failure(res, 503, 'MAIL_FAILED', '信件目前無法寄送，請稍後再試。'); }
        }
        return respond(res, 200, { message: '若信箱已註冊，將收到驗證或重設密碼信。' });
      }
      const token = typeof input?.token === 'string' && /^[a-f0-9]{64}$/.test(input.token) ? input.token : '';
      if (!token) return failure(res, 400, 'INVALID_TOKEN', '連結無效或已過期。');
      if (pathname.endsWith('/verify')) {
        let result;
        try {
          result = await db.query(`
            WITH used AS (
              DELETE FROM auth_tokens WHERE token_hash=$1 AND purpose='verify' AND expires_at>now()
              RETURNING user_id,pending_email
            ), updated AS (
              UPDATE users SET email_verified=true, email=COALESCE(used.pending_email,users.email)
              FROM used WHERE users.id=used.user_id AND users.disabled_at IS NULL AND users.deleted_at IS NULL
              RETURNING users.id,used.pending_email
            ), invalidated AS (
              DELETE FROM auth_tokens USING updated WHERE user_id=updated.id AND updated.pending_email IS NOT NULL AND purpose='reset'
            ) SELECT id FROM updated
          `, [tokenHash(token)]);
        } catch (err) {
          if (err.code === '23505') return failure(res, 409, 'EMAIL_EXISTS', '此 Email 已有人使用，請重新設定。');
          throw err;
        }
        if (!result.rows.length) return failure(res, 400, 'INVALID_TOKEN', '連結無效或已過期。');
        return respond(res, 200, { message: '信箱驗證完成，請登入。' });
      }
      const password = input?.password;
      if (typeof password !== 'string' || password.length < 8 || password.length > 128 || Buffer.byteLength(password, 'utf8') > 256) return failure(res, 400, 'INVALID_PASSWORD', '密碼須為 8 至 128 字。');
      const hash = await hashPassword(password);
      const result = await db.query(`
        WITH used AS (DELETE FROM auth_tokens WHERE token_hash=$1 AND purpose='reset' AND expires_at>now() RETURNING user_id),
        updated AS (UPDATE users SET password_hash=$2 FROM used WHERE users.id=used.user_id AND users.disabled_at IS NULL RETURNING users.id),
        revoked AS (UPDATE sessions SET revoked_at=now() FROM updated WHERE sessions.user_id=updated.id AND sessions.revoked_at IS NULL)
        SELECT id FROM updated
      `, [tokenHash(token), hash]);
      if (!result.rows.length) return failure(res, 400, 'INVALID_TOKEN', '連結無效或已過期。');
      await db.query("DELETE FROM auth_tokens WHERE user_id=$1 AND (purpose='reset' OR pending_email IS NOT NULL)", [result.rows[0].id]);
      return respond(res, 200, { message: '密碼已更新，請使用新密碼登入。' });
    }
    if (req.method === 'POST' && pathname === '/api/v1/auth/register') {
      if (!mailer) return failure(res, 503, 'MAIL_UNAVAILABLE', '電子郵件服務尚未設定，暫時無法註冊。');
      if (!admitLogin('register:' + req.socket.remoteAddress) || activeChecks >= 4) {
        return failure(res, 429, 'TOO_MANY_ATTEMPTS', '註冊嘗試過多，請稍後再試。');
      }
      const input = await readJson(req, 4096);
      const name = typeof input?.name === 'string' ? input.name.trim() : '';
      const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : '';
      const password = input?.password;
      if (!name || name.length > 60 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
          || typeof password !== 'string' || password.length < 8 || password.length > 128 || Buffer.byteLength(password, 'utf8') > 256) {
        return failure(res, 400, 'INVALID_REGISTRATION', '請填寫有效的暱稱與 Email，密碼需至少 8 字。');
      }
      activeChecks++;
      try {
        const hash = await hashPassword(password);
        const result = await db.query(`
          INSERT INTO users(id,email,display_name,role,password_hash,email_verified)
          VALUES($1,$2,$3,'student',$4,false) ON CONFLICT(email) WHERE deleted_at IS NULL DO NOTHING RETURNING *
        `, [randomUUID(), email, name, hash]);
        if (!result.rows.length) return failure(res, 409, 'EMAIL_EXISTS', '此 Email 已註冊，請直接登入。');
        const user = result.rows[0];
        try { await sendLink(user, 'verify'); }
        catch { return failure(res, 503, 'MAIL_FAILED', '驗證信無法寄送，請使用忘記密碼重新寄送。'); }
        return respond(res, 201, { message: '請至信箱點擊驗證連結，再登入帳號。' });
      } finally { activeChecks--; }
    }
    if (req.method === 'POST' && pathname === '/api/v1/auth/login') return login(req, res);
    if (req.method === 'POST' && pathname === '/api/v1/auth/logout') {
      await db.query(
        'UPDATE sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL',
        [sessionHash(req)],
      );
      res.writeHead(204, { 'Set-Cookie': cookie('', 0, secure) });
      return res.end();
    }
    if (pathname === '/api/v1/admin/line-webhook-test' && req.method === 'POST') {
      const admin = await currentUser(db, req);
      if (admin?.role !== 'admin') return failure(res, 403, 'FORBIDDEN', '請使用管理員帳號。');
      if (!botSettings) return failure(res, 503, 'BOT_UNAVAILABLE', 'LINE 官方帳號尚未設定。');
      if (!admitLogin('line-webhook-test', 2)) return failure(res, 429, 'RATE_LIMIT', '請稍後再試。');
      // Use only the configured origin. Never forward an endpoint supplied by a caller.
      try {
        const reply = await botFetcher('https://api.line.me/v2/bot/channel/webhook/test', {
          method: 'POST', redirect: 'error', signal: AbortSignal.timeout(12000),
          headers: { Authorization: 'Bearer ' + botSettings.token, 'Content-Type': 'application/json' },
          body: JSON.stringify({ endpoint: botSettings.origin + webhookPath }),
        });
        if (!reply.ok) return failure(res, 502, 'LINE_TEST_FAILED', 'LINE 無法執行測試。');
        const result = await reply.json();
        let localStatus;
        if (result.statusCode === 401) {
          const body = JSON.stringify({ events: [] });
          const signature = createHmac('sha256', botSettings.secret).update(body).digest('base64');
          const check = await botFetcher(botSettings.origin + webhookPath, {
            method: 'POST', body, redirect: 'error', signal: AbortSignal.timeout(6000),
            headers: { 'Content-Type': 'application/json', 'X-Line-Signature': signature },
          });
          localStatus = check.status;
        }
        return respond(res, 200, { data: {
          localStatus,
          success: result.success === true && result.statusCode === 200,
          statusCode: Number.isInteger(result.statusCode) ? result.statusCode : null,
        } });
      } catch {
        return failure(res, 502, 'LINE_TEST_FAILED', 'LINE 驗證請求未完成。');
      }
    }
    const adminAccount = /^\/api\/v1\/admin\/accounts(?:\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}))?$/.exec(pathname);
    if (adminAccount) {
      const admin = await currentUser(db, req);
      if (admin?.role !== 'admin') return failure(res, 403, 'FORBIDDEN', '請使用管理員帳號。');
      const id = adminAccount[1];
      if (!id && req.method === 'GET') {
        const { rows } = await db.query(
          'SELECT id, email, display_name, role, disabled_at FROM users WHERE deleted_at IS NULL ORDER BY email',
        );
        return respond(res, 200, { data: rows.map(user => ({
          ...user, protected: protectedAccounts.includes(user.email),
        })) });
      }
      if (id && req.method === 'DELETE') {
        const { rows } = await db.query(`
          WITH removed AS (
            UPDATE users SET deleted_at=now(), disabled_at=COALESCE(disabled_at,now())
            WHERE id=$1 AND deleted_at IS NULL AND (email IS NULL OR NOT (email=ANY($2::text[]))) RETURNING id
          ), revoked AS (
            UPDATE sessions SET revoked_at=now() FROM removed
            WHERE sessions.user_id=removed.id AND sessions.revoked_at IS NULL
          )
          SELECT id FROM removed
        `, [id, protectedAccounts]);
        if (rows.length) return respond(res, 200, { message: '已刪除帳號。', self: id === admin.id });
        const target = await db.query('SELECT email FROM users WHERE id=$1 AND deleted_at IS NULL', [id]);
        if (protectedAccounts.includes(target.rows[0]?.email)) return failure(res, 403, 'PROTECTED_ACCOUNT', '測試帳號受到保護。');
        return failure(res, 404, 'ACCOUNT_NOT_FOUND', '找不到帳號。');
      }
      return failure(res, 405, 'METHOD_NOT_ALLOWED', '不支援這項操作。');
    }
    const adminReport = /^\/api\/v1\/admin\/reports(?:\/([1-9]\d{0,17}))?$/.exec(pathname);
    if (adminReport || ['/api/v1/reports', '/api/v1/reports/unread', '/api/v1/reports/read'].includes(pathname)) {
      const user = await currentUser(db, req);
      if (!user) return failure(res, 401, 'UNAUTHENTICATED', '請先登入。');
      if (pathname === '/api/v1/reports/unread' && req.method === 'GET') {
        const { rows } = await db.query(
          'SELECT count(*)::int AS count FROM issue_reports WHERE user_id=$1 AND reply IS NOT NULL AND (reply_read_at IS NULL OR reply_read_at < replied_at)', [user.id],
        );
        return respond(res, 200, { data: rows[0] });
      }
      if (pathname === '/api/v1/reports/read' && req.method === 'POST') {
        const body = await readJson(req, 8192);
        if (!Array.isArray(body?.reports) || body.reports.length > 20 || body.reports.some(item =>
          !/^[1-9]\d{0,17}$/.test(String(item?.id)) || typeof item.replied_at !== 'string' || Number.isNaN(Date.parse(item.replied_at)))) {
          return failure(res, 400, 'INVALID_REPORTS', '回覆資料格式不正確。');
        }
        for (const item of body.reports) {
          await db.query('UPDATE issue_reports SET reply_read_at=now() WHERE id=$1 AND user_id=$2 AND replied_at=$3 AND reply IS NOT NULL', [item.id, user.id, item.replied_at]);
        }
        return respond(res, 200, { ok: true });
      }
      if (adminReport) {
        if (user.role !== 'admin') return failure(res, 403, 'FORBIDDEN', '僅管理員可操作。');
        if (!adminReport[1] && req.method === 'GET') {
          const before = url.searchParams.get('before');
          if (before && !/^[1-9]\d{0,17}$/.test(before)) return failure(res, 400, 'INVALID_CURSOR', '分頁參數無效。');
          const { rows } = await db.query(
            'SELECT r.id,r.category,r.impact,r.description,r.reply,r.created_at,u.email FROM issue_reports r JOIN users u ON u.id=r.user_id WHERE ($1::bigint IS NULL OR r.id < $1) ORDER BY r.id DESC LIMIT 50', [before || null],
          );
          return respond(res, 200, { data: rows });
        }
        if (adminReport[1] && req.method === 'PATCH') {
          const body = await readJson(req, 16384);
          const reply = typeof body?.reply === 'string' ? body.reply.trim() : '';
          if (!reply || reply.length > 2000) return failure(res, 400, 'INVALID_REPLY', '請輸入 1 至 2000 字的回覆。');
          const result = await db.query('UPDATE issue_reports SET reply=$2,replied_by=$3,replied_at=now() WHERE id=$1 RETURNING id', [adminReport[1],reply,user.id]);
          if (!result.rows.length) return failure(res, 404, 'REPORT_NOT_FOUND', '找不到回報。');
          return respond(res, 200, { ok: true });
        }
      } else if (req.method === 'GET') {
        const { rows } = await db.query('SELECT id,description,reply,created_at,replied_at FROM issue_reports WHERE user_id=$1 ORDER BY id DESC LIMIT 20', [user.id]);
        return respond(res, 200, { data: rows });
      } else if (req.method === 'POST') {
        const body = await readJson(req, 16384);
        const fields = [body?.category,body?.impact,body?.description].map(value => typeof value === 'string' ? value.trim() : '');
        if (fields.some((value,index) => !value || value.length > (index === 2 ? 2000 : 100))) {
          return failure(res, 400, 'INVALID_REPORT', '請檢查回報類型、影響程度與描述。');
        }
        const { rows } = await db.query('INSERT INTO issue_reports(user_id,category,impact,description) VALUES($1,$2,$3,$4) RETURNING id', [user.id,...fields]);
        return respond(res, 201, { ok: true, id: rows[0].id });
      }
      return failure(res, 405, 'METHOD_NOT_ALLOWED', '不支援這個操作。');
    }
    const isProfile = pathname === '/api/v1/auth/me';
    const isTeacherSession = pathname === '/api/v1/teacher/session';
    const isStudioApi = pathname.startsWith('/api/v1/studio/') || pathname === '/api/v1/student/reels';
    const isCourseApi = pathname === '/api/v1/courses' || pathname.startsWith('/api/v1/courses/') || pathname.startsWith('/api/v1/student/');
    if (!isStudioApi && !isCourseApi && (req.method !== 'GET' || (!isProfile && !isTeacherSession))) {
      return failure(res, 404, 'NOT_FOUND', '找不到這項 API。');
    }
    const user = await currentUser(db, req);
    if (!user) return failure(res, 401, 'UNAUTHENTICATED', '請先登入。');
    if (pathname === '/api/v1/student/join-course' && req.method === 'POST' && !admitLogin('invite:' + req.socket.remoteAddress)) {
      return failure(res, 429, 'TOO_MANY_ATTEMPTS', '嘗試次數過多，請稍後再試。');
    }
    const aiRoute = /^\/api\/v1\/student\/courses\/([a-z0-9-]+)\/questions$/.exec(pathname);
    if (aiRoute && ['GET', 'POST'].includes(req.method)) {
      if (user.role !== 'student') return failure(res, 403, 'FORBIDDEN', '請使用學生帳號。');
      const course = await accessibleCourse(db, user, aiRoute[1]);
      if (!course) return failure(res, 404, 'COURSE_NOT_FOUND', '找不到課程或沒有修課權限。');
      if (req.method === 'GET') {
        const { rows } = await db.query(
          'SELECT question, answer, citations, created_at FROM course_question_history WHERE student_id = $1 AND course_id = $2 ORDER BY id DESC LIMIT 20',
          [user.id, course.id],
        );
        return respond(res, 200, { data: rows });
      }
      const body = await readJson(req, 4096);
      const result = await answerCourseQuestion(db, user, aiRoute[1], body?.question, aiClient);
      if (result.status !== 200) return failure(res, result.status, 'AI_QUESTION_FAILED', result.message);
      await db.query(
        'INSERT INTO course_question_history(student_id, course_id, question, answer, citations) VALUES ($1,$2,$3,$4,$5)',
        [user.id, course.id, body.question.trim(), result.data.answer, JSON.stringify(result.data.citations)],
      );
      return respond(res, 200, { data: result.data });
    }
    if (isStudioApi) {
      let result;
      if (pathname === '/api/v1/studio/upload' && req.method === 'POST') {
        result = await uploadLesson(db, user, req, url, mediaDirectory);
      } else {
        const practice = practicePath.exec(pathname);
        const body = req.method === 'POST' ? await readJson(req, (practice ? 192 : 64) * 1024) : null;
        if (req.method === 'POST' && (!body || typeof body !== 'object' || Array.isArray(body))) {
          return failure(res, 400, 'INVALID_JSON', '請提供有效的 JSON 資料。');
        }
        result = practice
          ? await practiceApi(db, user, req.method, practice, body, aiClient)
          : await studioApi(db, user, req.method, url, body, aiClient);
      }
      if (result.status >= 400) return failure(res, result.status, 'STUDIO_ERROR', result.message);
      return respond(res, result.status, { data: result.data });
    }
    if (isCourseApi) {
      const hasBody = ['POST', 'PATCH', 'PUT'].includes(req.method);
      const body = hasBody ? await readJson(req, pathname === '/api/v1/courses' || /^\/api\/v1\/courses\/[a-f0-9-]+$/i.test(pathname) ? 720 * 1024 : 64 * 1024) : null;
      if (hasBody && (!body || typeof body !== 'object' || Array.isArray(body))) {
        return failure(res, 400, 'INVALID_JSON', '請提供有效的 JSON 資料。');
      }
      const result = await courseApi(db, user, req.method, pathname, body, url);
      if (result.status === 204) { res.writeHead(204); return res.end(); }
      if (result.code) return failure(res, result.status, result.code, result.message);
      return respond(res, result.status, { data: result.data });
    }
    if (isTeacherSession && user.role !== 'teacher') {
      return failure(res, 403, 'FORBIDDEN', '此功能僅供教師使用。');
    }
    return respond(res, 200, { data: publicUser(user) });
  }

  async function page(req, res, requestedPath, url) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return failure(res, 405, 'METHOD_NOT_ALLOWED', '此頁面只接受 GET 與 HEAD。');
    }
    if (requestedPath === '/runtime-config.js') {
      res.writeHead(200, { 'Content-Type': mediaTypes['.js'] });
      return res.end(req.method === 'HEAD' ? undefined : 'window.focusFlowBackend = true;');
    }
    const uploadedVideo = /^\/media\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\.mp4)$/.exec(requestedPath);
    if (uploadedVideo) {
      const user = await currentUser(db, req);
      if (!user || !(await canWatchFile(db, user, requestedPath))) {
        return failure(res, 404, 'VIDEO_NOT_FOUND', '找不到這部影片或沒有存取權限。');
      }
      return sendVideo(req, res, new URL(uploadedVideo[1], mediaDirectory));
    }
    const aliases = new Map([
      ['/', '/Homepage/index.html'], ['/homepage', '/Homepage/index.html'],
      ['/homepage/index.html', '/Homepage/index.html'],
      ['/teacher', '/Teacher/index.html'], ['/teacher/index.html', '/Teacher/index.html'],
      ['/admin', '/Admin/index.html'], ['/admin/index.html', '/Admin/index.html'],
      ['/login-page', '/login-page/index.html'],
    ]);
    const routeKey = requestedPath.toLowerCase().replace(/\/$/, '') || '/';
    const pathname = aliases.get(routeKey) || requestedPath;
    if (!assets.has(pathname)) return failure(res, 404, 'NOT_FOUND', '找不到頁面。');

    if (pathname === '/transcripts.js' || pathname === '/courses.js') {
      const user = await currentUser(db, req);
      if (user?.role !== 'student') return failure(res, 403, 'FORBIDDEN', '請用學生帳號登入。');
      const body = pathname === '/courses.js'
        ? 'const courses = ' + JSON.stringify(await studentCatalog(db, user)) + ';'
        : 'const lessonTranscripts = {}; const estimatedTranscriptIds = new Set();';
      res.writeHead(200, { 'Content-Type': mediaTypes['.js'], 'Cross-Origin-Resource-Policy': 'same-origin' });
      return res.end(req.method === 'HEAD' ? undefined : body);
    }
    const role = pageRoles.get(pathname);
    if (role) {
      const user = await currentUser(db, req);
      if (!user) {
        res.writeHead(303, { Location: '/login-page/index.html' });
        return res.end();
      }
      if (user.role !== role) return failure(res, 403, 'FORBIDDEN', '目前帳號無法開啟此頁面。');
      if (pathname.endsWith('.html') && needsLineName(user)) {
        const next = encodeURIComponent(pathname + url.search);
        res.writeHead(303, { Location: '/login-page/index.html?line=name&next=' + next });
        return res.end();
      }
      if (pathname === '/learn.html') {
        const slug = url.searchParams.get('course');
        if (slug && !(await accessibleCourse(db, user, slug))) {
          return failure(res, 404, 'COURSE_NOT_FOUND', '找不到這門課程或沒有存取權限。');
        }
      }
      if ((pathname === tutorialVideo || pathname === tutorialThumbnail) &&
          !(await canWatchFile(db, user, tutorialVideo.slice(1)))) {
        return failure(res, 404, 'VIDEO_NOT_FOUND', '找不到這部影片或沒有存取權限。');
      }
    }
    const file = new URL('.' + pathname, assetRoot);
    if (pathname === tutorialVideo) return sendVideo(req, res, file);
    const content = await readFile(file);
    res.writeHead(200, { 'Content-Type': mediaTypes[extname(pathname)], 'Content-Length': content.length });
    return res.end(req.method === 'HEAD' ? undefined : content);
  }

  return createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const url = new URL(req.url, origin);
      const { pathname } = url;
      if (pathname === webhookPath) {
        const status = await handleLineWebhook(req, db, botSettings, botFetcher, aiClient);
        res.writeHead(status);
        res.end();
      } else if (pathname === '/api/v1' || pathname.startsWith('/api/v1/')) await api(req, res, url);
      else if (pathname === tutorialVideoPath) {
        await page(req, res, tutorialVideo, url);
      } else await page(req, res, pathname, url);
    } catch (error) {
      if (error.code === 'ENOENT') return failure(res, 404, 'NOT_FOUND', '找不到頁面。');
      console.error('FocusFlow request failed:', error.code || error.name);
      if (!res.headersSent) failure(res, 500, 'SERVER_ERROR', '服務暫時無法使用。');
      else res.destroy();
    }
  });
}

export async function main({ publicOrigin = process.env.PUBLIC_ORIGIN, assetRoot = root } = {}) {
  const port = Number(process.env.PORT || 8732);
  const host = process.env.HOST || '127.0.0.1';
  const origin = new URL(publicOrigin || `http://${host}:${port}`).origin;
  if (process.env.NODE_ENV === 'production' && !origin.startsWith('https://')) {
    throw new Error('Production PUBLIC_ORIGIN must use HTTPS');
  }
  const db = createPool(process.env.DATABASE_URL || process.env.NETLIFY_DB_URL);
  try {
    await db.query('SELECT id FROM users LIMIT 0');
    await db.query('SELECT token_hash FROM sessions LIMIT 0');
    await db.query('SELECT id FROM courses LIMIT 0');
    await db.query('SELECT lesson_id FROM lesson_progress LIMIT 0');
    await db.query('SELECT course_id FROM saved_courses LIMIT 0');
    await db.query('SELECT id FROM short_scripts LIMIT 0');
    if (readBotSettings(origin)) await db.query('SELECT event_id FROM line_bot_events LIMIT 0');
    if (readLineSettings(origin)) {
      await db.query('SELECT subject FROM line_identities LIMIT 0');
      await db.query('SELECT state_hash FROM line_login_attempts LIMIT 0');
      await db.query('SELECT token_hash FROM line_link_tickets LIMIT 0');
    }
  } catch (error) {
    await db.end();
    throw new Error('Cannot open the database. Verify DATABASE_URL and run npm run db:migrate.', { cause: error });
  }
  const server = createApp({ db, origin, assetRoot });
  server.on('error', error => {
    console.error(error.message);
    process.exitCode = 1;
    void db.end();
  });
  server.listen(port, host, () => console.log(`FocusFlow AI listening at ${origin}/`));
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => server.close(() => void db.end()));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

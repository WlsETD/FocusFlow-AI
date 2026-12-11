import { createHash, randomUUID } from 'node:crypto';
import { sessionToken, tokenHash } from './credentials.mjs';

export const lineAuthPath = '/api/v1/auth/line';
export const lineQuestionsPage = '/line-questions.html';
const loginPage = '/login-page/index.html';
const stateName = 'focusflow_line_state';
const ticketName = 'focusflow_line_ticket';
const age = 600;

export function needsLineName(user) {
  return user.role === 'student' && user.email == null && /^LINE 學生(?: [a-f0-9]{8})?$/i.test(user.display_name);
}

export function readLineSettings(origin, env = process.env) {
  const channelId = env.LINE_LOGIN_CHANNEL_ID?.trim();
  const channelSecret = env.LINE_LOGIN_CHANNEL_SECRET?.trim();
  if (!channelId || !channelSecret || !origin.startsWith('https://')) return null;
  return { channelId, channelSecret, callbackUrl: origin + lineAuthPath + '/callback' };
}

export function readCookie(req, name) {
  const value = req.headers.cookie?.split(/;\s*/)
    .find(part => part.startsWith(name + '='))?.slice(name.length + 1);
  return /^[a-f0-9]{64}$/.test(value || '') ? value : null;
}

function transientCookie(name, value, maxAge, secure) {
  return name + '=' + value + '; Path=/api/v1/auth; HttpOnly; SameSite=Lax; Max-Age=' + maxAge
    + (secure ? '; Secure' : '');
}

function redirect(res, location, cookies = []) {
  res.writeHead(303, { Location: location, 'Referrer-Policy': 'no-referrer', 'Set-Cookie': cookies });
  res.end();
}

async function linePost(fetcher, endpoint, values) {
  const response = await fetcher('https://api.line.me/oauth2/v2.1/' + endpoint, {
    method: 'POST',
    body: new URLSearchParams(values),
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('LINE rejected the request');
  return response.json();
}

export function createLineLogin({ db, settings, secure, fetcher = fetch }) {
  const stateCookie = (value = '', maxAge = 0) => transientCookie(stateName, value, maxAge, secure);
  const ticketCookie = (value = '', maxAge = 0) => transientCookie(ticketName, value, maxAge, secure);

  function hashFor(req, name) {
    const token = readCookie(req, name);
    return token ? tokenHash(token) : null;
  }

  async function start(req, res, bindUser = null) {
    await db.query('DELETE FROM line_login_attempts WHERE expires_at <= now() OR state_hash = $1', [hashFor(req, stateName)]);
    await db.query('DELETE FROM line_link_tickets WHERE expires_at <= now() OR token_hash = $1', [hashFor(req, ticketName)]);
    const state = sessionToken();
    const verifier = sessionToken();
    const nonce = sessionToken();
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    await db.query(
      "INSERT INTO line_login_attempts(state_hash, verifier, nonce, expires_at, bind_user_id) VALUES ($1, $2, $3, now() + $4 * interval '1 second', $5)",
      [tokenHash(state), verifier, nonce, age, bindUser?.id ?? null],
    );
    const url = new URL('https://access.line.me/oauth2/v2.1/authorize');
    url.search = new URLSearchParams({
      response_type: 'code', client_id: settings.channelId, redirect_uri: settings.callbackUrl,
      state, scope: 'openid', nonce, code_challenge: challenge, code_challenge_method: 'S256',
    });
    if (bindUser) url.searchParams.set('bot_prompt', 'normal');
    redirect(res, url.toString(), [stateCookie(state, age), ticketCookie()]);
  }

  async function resolveIdentity(code, attempt) {
    const result = await linePost(fetcher, 'token', {
      grant_type: 'authorization_code', code, redirect_uri: settings.callbackUrl,
      client_id: settings.channelId, client_secret: settings.channelSecret, code_verifier: attempt.verifier,
    });
    if (typeof result.id_token !== 'string' || result.id_token.length > 16384) throw new Error('Missing LINE identity token');
    const identity = await linePost(fetcher, 'verify', {
      id_token: result.id_token, client_id: settings.channelId, nonce: attempt.nonce,
    });
    if (identity.iss !== 'https://access.line.me' || identity.aud !== settings.channelId
        || !(identity.exp > Date.now() / 1000) || !/^U[a-f0-9]{32}$/i.test(identity.sub || '')) {
      throw new Error('Invalid LINE identity');
    }
    return identity.sub;
  }

  async function callback(req, res, url, establishSession, currentUser) {
    let returnPage = loginPage;
    const fail = (status = 'failed') => redirect(res, returnPage + '?line=' + status, [stateCookie(), ticketCookie()]);
    const state = url.searchParams.get('state');
    if (!state || state !== readCookie(req, stateName)) return fail();
    const { rows } = await db.query(
      'DELETE FROM line_login_attempts WHERE state_hash = $1 AND expires_at > now() RETURNING verifier, nonce, bind_user_id',
      [tokenHash(state)],
    );
    if (!rows[0]) return fail();
    const bindUserId = rows[0].bind_user_id;
    if (bindUserId) returnPage = lineQuestionsPage;
    if (url.searchParams.has('error')) return fail('cancelled');
    const code = url.searchParams.get('code');
    if (!code || code.length > 2048) return fail();

    let subject;
    try { subject = await resolveIdentity(code, rows[0]); } catch { return fail(); }
    if (bindUserId) {
      const student = await currentUser();
      if (student?.id !== bindUserId || student.role !== 'student') return fail();
      const result = await db.query(`
        INSERT INTO line_identities(channel_id, subject, user_id)
        SELECT $1, $2, id FROM users
        WHERE id = $3 AND email IS NOT NULL AND disabled_at IS NULL AND deleted_at IS NULL
        FOR UPDATE
        ON CONFLICT DO NOTHING RETURNING user_id
      `, [settings.channelId, subject, student.id]);
      return fail(result.rows.length ? 'linked' : 'conflict');
    }
    // Concurrent callbacks for the same verified identity must share one account.
    const id = randomUUID();
    const { rows: [user] } = await db.query(`
      INSERT INTO users(id, display_name, role, email_verified, line_channel, line_subject)
      VALUES ($1, $2, 'student', false, $3, $4)
      ON CONFLICT (line_channel, line_subject) WHERE deleted_at IS NULL
      DO UPDATE SET line_subject = EXCLUDED.line_subject
      RETURNING id, role, disabled_at, display_name, email
    `, [id, 'LINE 學生', settings.channelId, subject]);
    if (user.disabled_at) return fail('disabled');
    const session = await establishSession(req, user);
    return redirect(res, needsLineName(user) ? loginPage + '?line=name' : '/index.html?line=welcome', [stateCookie(), ticketCookie(), session]);
  }

  return { enabled: Boolean(settings), start, callback };
}

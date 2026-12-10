import { createHash } from 'node:crypto';
import { sessionToken, tokenHash } from './credentials.mjs';

export const lineAuthPath = '/api/v1/auth/line';
export const lineQuestionsPage = '/line-questions.html';
const loginPage = '/login-page/index.html';
const stateName = 'focusflow_line_state';
const ticketName = 'focusflow_line_ticket';
const age = 600;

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

  async function status(req) {
    if (!settings) return { enabled: false, pending: false };
    const hash = hashFor(req, ticketName);
    if (!hash) return { enabled: true, pending: false };
    const result = await db.query(
      'SELECT 1 FROM line_link_tickets WHERE token_hash = $1 AND expires_at > now() AND channel_id = $2',
      [hash, settings.channelId],
    );
    return { enabled: true, pending: result.rows.length > 0 };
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
        WHERE id = $3 AND disabled_at IS NULL AND deleted_at IS NULL
        FOR UPDATE
        ON CONFLICT DO NOTHING RETURNING user_id
      `, [settings.channelId, subject, student.id]);
      return fail(result.rows.length ? 'linked' : 'conflict');
    }
    const { rows: [user] } = await db.query(
      'SELECT u.id, u.role, u.disabled_at FROM line_identities i JOIN users u ON u.id = i.user_id WHERE i.channel_id = $1 AND i.subject = $2',
      [settings.channelId, subject],
    );
    if (user?.disabled_at) return fail('disabled');
    if (user) {
      const session = await establishSession(req, user);
      const destination = user.role === 'teacher' ? '/Teacher/index.html' : '/index.html?line=welcome';
      return redirect(res, destination, [stateCookie(), ticketCookie(), session]);
    }

    const ticket = sessionToken();
    await db.query(
      "INSERT INTO line_link_tickets(token_hash, channel_id, subject, expires_at) VALUES ($1, $2, $3, now() + $4 * interval '1 second')",
      [tokenHash(ticket), settings.channelId, subject, age],
    );
    redirect(res, loginPage + '?line=link', [stateCookie(), ticketCookie(ticket, age)]);
  }

  async function link(req, user) {
    const hash = hashFor(req, ticketName);
    if (!settings || !hash) return 'expired';
    const { rows: [result] } = await db.query(`
      WITH ticket AS (
        DELETE FROM line_link_tickets WHERE token_hash = $1 AND expires_at > now() AND channel_id = $2
        RETURNING channel_id, subject
      ), linked AS (
        INSERT INTO line_identities(channel_id, subject, user_id)
        SELECT ticket.channel_id, ticket.subject, users.id
        FROM ticket CROSS JOIN users
        WHERE users.id = $3 AND users.disabled_at IS NULL AND users.deleted_at IS NULL
        FOR UPDATE OF users
        ON CONFLICT DO NOTHING RETURNING user_id
      )
      SELECT EXISTS (SELECT 1 FROM ticket) AS valid, EXISTS (SELECT 1 FROM linked) OR EXISTS (
        SELECT 1 FROM ticket t JOIN line_identities i ON i.channel_id = t.channel_id AND i.subject = t.subject
        WHERE i.user_id = $3
      ) AS linked
    `, [hash, settings.channelId, user.id]);
    return !result.valid ? 'expired' : result.linked ? 'linked' : 'conflict';
  }

  return { enabled: Boolean(settings), status, start, callback, link, clearTicket: ticketCookie };
}

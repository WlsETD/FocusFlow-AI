import { createHmac, timingSafeEqual } from 'node:crypto';
import { answerCourseQuestion } from './openai-qa.mjs';
export const webhookPath = '/api/v1/line/webhook';

export function readBotSettings(origin, env = process.env) {
  const loginChannelId = env.LINE_LOGIN_CHANNEL_ID?.trim();
  const secret = env.LINE_BOT_CHANNEL_SECRET?.trim();
  const token = env.LINE_BOT_CHANNEL_ACCESS_TOKEN?.trim();
  if (!origin.startsWith('https://') || !loginChannelId || !env.LINE_LOGIN_CHANNEL_SECRET?.trim() || !secret || !token) return null;
  return { origin, loginChannelId, secret, token };
}

export function createBotStatus(settings, fetcher) {
  let cached, until = 0;
  async function get(path) {
    const response = await fetcher('https://api.line.me/v2/bot/' + path, {
      headers: { Authorization: 'Bearer ' + settings.token },
      redirect: 'error', signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) throw new Error('LINE configuration unavailable');
    return response.json();
  }
  return async () => {
    if (!settings) return { state: 'missing' };
    if (Date.now() < until) return cached;
    until = Date.now() + 30000;
    cached = Promise.all([get('info'), get('channel/webhook/endpoint')]).then(([info, hook]) => {
      if (!/^@[a-z0-9._-]+$/i.test(info.basicId)) return { state: 'invalid' };
      const state = !hook.endpoint ? 'unset' : hook.endpoint !== settings.origin + webhookPath
        ? 'different' : hook.active ? 'ready' : 'inactive';
      return { state, id: info.basicId, name: info.displayName };
    }).catch(() => ({ state: 'unavailable' }));
    return cached;
  };
}

async function readWebhook(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 1024 * 1024) {
      req.resume();
      return null;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function signatureMatches(raw, signature, secret) {
  if (typeof signature !== 'string' || !/^[A-Za-z0-9+/]{43}=$/.test(signature)) return false;
  const expected = createHmac('sha256', secret).update(raw).digest();
  return timingSafeEqual(expected, Buffer.from(signature, 'base64'));
}

function timestamp(seconds) {
  const minute = Math.floor(seconds / 60);
  return minute + ':' + String(seconds % 60).padStart(2,'0');
}

async function searchReply(db, origin, user, text, aiClient) {
  const userId = user.id;
  const keyword = text.replace(/^(?:搜尋|找)\s+/, '').replace(/[？?。]+$/, '').trim();
  if (keyword.length < 2 || keyword.length > 80) return '請輸入 2 至 80 字的教材關鍵字，或輸入「課程」查看課程。';
  const terms = [...new Set([keyword, ...(keyword.toLowerCase().match(/[a-z0-9_+#]{2,}|[一-鿿]{2,}/g) || [])
    .map(term => term.replace(/^(請問|什麼是|如何使用)|(?:是什麼|怎麼用|的用法|如何使用)$/g, ''))
    .filter(term => term.length >= 2)])].slice(0, 8);
  const { rows } = await db.query(`
    WITH readable AS (
      SELECT c.slug, c.title AS course_title, l.payload->>'title' AS lesson_title, l.segments,
             row_number() OVER (PARTITION BY c.id ORDER BY l.position) AS episode
      FROM courses c
      JOIN lessons l ON l.course_id = c.id AND l.deleted_at IS NULL
      WHERE (c.access_mode = 'open' OR EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id=c.id AND e.student_id=$1 AND e.status='active'))
        AND c.status = 'published' AND c.deleted_at IS NULL
    )
    SELECT r.slug, r.course_title, r.lesson_title, r.episode,
           segment->>0 AS seconds, left(segment->>2, 180) AS excerpt
    FROM readable r CROSS JOIN LATERAL jsonb_array_elements(r.segments) WITH ORDINALITY s(segment, position)
    WHERE EXISTS (SELECT 1 FROM unnest($2::text[]) term WHERE strpos(lower(segment->>2), lower(term)) > 0)
      AND jsonb_typeof(segment->0) = 'number'
    ORDER BY r.slug, r.episode, s.position
    LIMIT 3
  `, [userId, terms]);
  if (!rows.length) return '在你可學習的課程中找不到相關逐字稿。可以試試更短的關鍵字，或輸入「課程」。';
  if (aiClient) {
    const answer = await answerCourseQuestion(db, user, rows[0].slug, text, aiClient, terms);
    if (answer.status === 200 && answer.data.citations.length) {
      const links = answer.data.citations.slice(0, 3).map(citation => {
        const query = new URLSearchParams({ course: rows[0].slug, episode: String(citation.episode), t: String(citation.seconds) });
        return citation.title + '・' + timestamp(citation.seconds) + '\n' + origin + '/learn.html?' + query;
      });
      return (answer.data.answer.slice(0, 2500) + '\n\n參考片段\n' + links.join('\n')).slice(0, 5000);
    }
  }
  const matches = rows.map(row => {
    const seconds = Math.floor(Number(row.seconds));
    const query = new URLSearchParams({ course: row.slug, episode: String(row.episode), t: String(seconds) });
    return row.course_title + '｜' + row.lesson_title + '・' + timestamp(seconds) + '\n' +
      row.excerpt + '\n' + origin + '/learn.html?' + query;
  });
  return '找到相關教材片段\n\n' + matches.join('\n\n');
}

async function replyFor(db, settings, event, aiClient) {
  const result = await db.query(`
    WITH binding AS (
      SELECT user_id FROM line_identities WHERE channel_id=$1 AND subject=$2
    )
    SELECT id, role FROM users
    WHERE role='student' AND disabled_at IS NULL AND deleted_at IS NULL AND (
      id IN (SELECT user_id FROM binding) OR
      (line_channel=$1 AND line_subject=$2 AND NOT EXISTS (SELECT 1 FROM binding))
    )
  `, [settings.loginChannelId, event.source.userId]);
  const user = result.rows[0];
  const welcome = event.type === 'follow' ? '歡迎加入 FocusFlow！\n\n' : '';
  if (!user) return welcome + '請先用 LINE 登入 FocusFlow 建立獨立學生帳號。\n'
    + '如果想使用原有課程，請用 Email 登入，進入「LINE 問答」並點選「連結我的 LINE」。\n'
    + settings.origin + '/login-page/index.html\n\n完成後回到這個聊天室，傳送「啟用 AI 問答」。';
  const text = event.type === 'follow' ? '' : event.message.text.trim();
  const identity = [settings.loginChannelId, event.source.userId, user.id];
  if (text.replace(/\s/g, '').toUpperCase() === '啟用AI問答') {
    if (!aiClient) return 'AI 問答尚未設定，請聯絡管理員。';
    await db.query(`INSERT INTO line_chat_activation(channel_id,subject,user_id) VALUES($1,$2,$3)
      ON CONFLICT(channel_id,subject) DO UPDATE SET user_id=EXCLUDED.user_id, activated_at=now()`, identity);
    return '已啟用 LINE AI 問答！請直接在這裡輸入教材關鍵字，例如「Python」或「變數」，也可以傳送「課程」查看清單。';
  }
  const active = await db.query('SELECT 1 FROM line_chat_activation WHERE channel_id=$1 AND subject=$2 AND user_id=$3', identity);
  if (!active.rows.length) return welcome + '你的 LINE 已連結 FocusFlow。請傳送「啟用 AI 問答」，收到確認後就能直接提問，例如「Python 是什麼？」';
  if (event.type === 'follow') return welcome + 'AI 問答已啟用。傳送「課程」查看清單，或直接問「Python 是什麼？」';
  return lineQuestionReply(db, settings.origin, user, text, aiClient);
}

export async function lineQuestionReply(db, origin, user, text, aiClient) {
  if (['說明', '幫助', 'help'].includes(text.toLowerCase())) {
    return '輸入「課程」查看可學習的課程，或直接輸入教材關鍵字，例如「變數」，搜尋逐字稿與時間點。';
  }
  if (text !== '課程') return searchReply(db, origin, user, text, aiClient);
  const { rows: courses } = await db.query(`
    SELECT c.slug, c.title
    FROM courses c
    WHERE (c.access_mode = 'open' OR EXISTS (SELECT 1 FROM enrollments e WHERE e.course_id=c.id AND e.student_id=$1 AND e.status='active'))
      AND c.status = 'published' AND c.deleted_at IS NULL AND NOT c.hidden_from_catalog
    ORDER BY c.catalog_order LIMIT 4
  `, [user.id]);
  if (!courses.length) return '目前沒有可學習的課程。';
  const list = courses.map(course =>
    course.title + '\n' + origin + '/learn.html?course=' + encodeURIComponent(course.slug),
  );
  return '你的課程\n\n' + list.join('\n\n') + '\n\n全部課程：' + origin + '/index.html';
}

export async function handleLineWebhook(req, db, settings, fetcher, aiClient = null) {
  if (!settings) return 404;
  if (req.method !== 'POST') return 405;
  const raw = await readWebhook(req);
  if (!raw) return 413;
  if (!signatureMatches(raw, req.headers['x-line-signature'], settings.secret)) return 401;
  let payload;
  try { payload = JSON.parse(raw.toString('utf8')); } catch { return 400; }
  if (!Array.isArray(payload?.events)) return 400;

  for (const event of payload.events) {
    if (event?.type === 'unfollow' && event.mode === 'active' && event.source?.type === 'user' && Number.isSafeInteger(event.timestamp)) {
      await db.query('DELETE FROM line_chat_activation WHERE channel_id=$1 AND subject=$2 AND activated_at <= to_timestamp($3::double precision / 1000)', [settings.loginChannelId, event.source.userId, event.timestamp]);
      continue;
    }
    const isText = event?.type === 'message' && event.message?.type === 'text' && typeof event.message.text === 'string';
    if ((!isText && event?.type !== 'follow') || event.mode !== 'active' || event.source?.type !== 'user'
        || !/^U[a-f0-9]{32}$/.test(event.source.userId || '')
        || typeof event.replyToken !== 'string'
        || !event.replyToken || typeof event.webhookEventId !== 'string'
        || !event.webhookEventId || event.webhookEventId.length > 128) continue;
    try {
      const claimed = await db.query(`
        INSERT INTO line_bot_events(event_id) VALUES($1)
        ON CONFLICT DO NOTHING RETURNING event_id
      `, [event.webhookEventId]);
      if (!claimed.rows.length) continue;
      const text = await replyFor(db, settings, event, aiClient);
      const reply = await fetcher('https://api.line.me/v2/bot/message/reply', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + settings.token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ replyToken: event.replyToken, messages: [{ type: 'text', text }] }),
        signal: AbortSignal.timeout(4000),
        redirect: 'error',
      });
      if (!reply.ok) console.error('LINE Bot reply failed:', reply.status);
    } catch (error) {
      console.error('LINE Bot event failed:', error.code || error.name);
    }
  }
  return 200;
}

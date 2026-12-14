import { hashPassword, verifyPassword, sessionToken, tokenHash } from './credentials.mjs';
import { needsLineName } from './line-login.mjs';

function validAvatar(value) {
  if (value === null) return true;
  if (typeof value !== 'string' || !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value)) return false;
  const png = Buffer.from(value.split(',')[1], 'base64');
  return png.length > 44 && png.length <= 256 * 1024
    && png.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
    && png.toString('ascii', 12, 16) === 'IHDR'
    && png.readUInt32BE(16) === 192 && png.readUInt32BE(20) === 192
    && png.toString('ascii', png.length - 8, png.length - 4) === 'IEND';
}

export async function saveProfile({ db, user, input, session, mailer, origin, locked }) {
  const error = (message, status = 400) => ({ message, status });
  const name = typeof input?.name === 'string' ? input.name.normalize('NFC').trim() : '';
  if (!/[^\p{C}\p{Z}\p{M}]/u.test(name) || /[\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(name)
      || [...name].length > (user.email ? 60 : 24) || needsLineName({ ...user, display_name: name })) {
    return error('請輸入有效的姓名，最多 ' + (user.email ? 60 : 24) + ' 字。');
  }
  const changeAvatar = input.avatar !== undefined;
  if (changeAvatar && !validAvatar(input.avatar)) return error('頭像格式無效，請重新選擇圖片。');
  const email = input.email === undefined ? user.email :
    typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const changeEmail = email !== user.email;
  const password = input.newPassword ?? '';
  if (typeof password !== 'string') return error('請確認新密碼。');
  if ((changeEmail || password) && (!user.email || locked)) return error('此帳號無法修改登入資料。', 403);
  if (changeEmail && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) return error('請輸入有效的 Email。');
  if (password && (password.length < 8 || password.length > 128 || Buffer.byteLength(password) > 256)) return error('新密碼須為 8 至 128 字。');
  const old = (await db.query('SELECT password_hash FROM users WHERE id=$1', [user.id])).rows[0];
  if (password || changeEmail) {
    if (typeof input.currentPassword !== 'string' || !input.currentPassword || input.currentPassword.length > 128
        || !await verifyPassword(input.currentPassword, old.password_hash)) return error('目前密碼不正確。', 403);
  }
  if (changeEmail) {
    if (!mailer) return error('驗證信服務尚未設定。', 503);
    if ((await db.query('SELECT 1 FROM users WHERE email=$1 AND deleted_at IS NULL', [email])).rows.length) return error('此 Email 已有人使用。', 409);
  }
  const hash = password ? await hashPassword(password) : null;
  const token = changeEmail ? sessionToken() : null;
  const result = await db.query(`
    WITH updated AS (
      UPDATE users SET display_name=$2, avatar=CASE WHEN $3 THEN $4 ELSE avatar END,
        password_hash=COALESCE($5,password_hash)
      WHERE id=$1 AND role='student' AND disabled_at IS NULL AND deleted_at IS NULL
        AND password_hash IS NOT DISTINCT FROM $6 AND email IS NOT DISTINCT FROM $7
      RETURNING id, display_name, email, avatar
    ), revoked AS (
      UPDATE sessions SET revoked_at=now() FROM updated WHERE sessions.user_id=updated.id
        AND $5 IS NOT NULL AND token_hash<>$8 AND revoked_at IS NULL
    ), invalidated AS (
      DELETE FROM auth_tokens USING updated WHERE auth_tokens.user_id=updated.id
        AND $5 IS NOT NULL AND (purpose='reset' OR ($9::text IS NULL AND pending_email IS NOT NULL))
    ), pending AS (
      INSERT INTO auth_tokens(token_hash,user_id,purpose,expires_at,pending_email)
      SELECT $9,id,'verify',now()+interval '30 minutes',$10 FROM updated WHERE $9 IS NOT NULL
      ON CONFLICT (user_id) WHERE pending_email IS NOT NULL DO UPDATE SET
        token_hash=EXCLUDED.token_hash,expires_at=EXCLUDED.expires_at,pending_email=EXCLUDED.pending_email
    ) SELECT * FROM updated
  `, [user.id,name,changeAvatar,input.avatar ?? null,hash,old.password_hash,user.email,session,token && tokenHash(token),changeEmail ? email : null]);
  const row = result.rows[0];
  if (!row) return error('帳號狀態已變更，請重新登入。', 409);
  let message = '個人資料已更新。';
  if (token) {
    try {
      await mailer({ email, subject: '確認變更 FocusFlow 登入信箱', link: origin + '/login-page/index.html#verify=' + token });
      message = '請在 30 分鐘內到新信箱完成驗證，驗證前仍使用原信箱登入。';
    } catch {
      await db.query('DELETE FROM auth_tokens WHERE token_hash=$1', [tokenHash(token)]);
      message = '其他修改已儲存。驗證信無法寄送，登入信箱仍維持原設定。';
    }
  }
  return { status: 200, data: { name:row.display_name, email:row.email, avatar:row.avatar, locked, message } };
}

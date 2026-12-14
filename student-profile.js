(() => {
  const card = document.querySelector('.sidebar-student');
  const endpoint = '/api/v1/student/profile';
  const dialog = document.createElement('dialog');
  dialog.id = 'student-profile';
  dialog.setAttribute('aria-labelledby', 'student-profile-title');
  dialog.innerHTML = `
    <form>
      <div class="pf-head">
        <div><h2 id="student-profile-title">個人資料</h2><p id="pf-summary"></p></div>
        <button type="button" class="pf-close" aria-label="關閉個人資料" data-close>×</button>
      </div>
      <div class="pf-body">
        <div class="pf-picture">
          <span class="sidebar-avatar" aria-hidden="true"></span>
          <div>
            <button type="button" id="pf-upload"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V3m-5 5 5-5 5 5M3 15v5h18v-5"/></svg>更換頭像</button>
            <input type="file" name="photo" accept="image/jpeg,image/png,image/webp" hidden>
            <button type="button" id="pf-remove" hidden>移除</button>
            <p>JPEG、PNG、WebP，1 MiB 以內</p>
          </div>
        </div>
        <label>姓名<input name="display" required autocomplete="nickname"></label>
        <div id="pf-email">
          <label>Email<input name="email" type="email" required maxlength="254" autocomplete="username"></label>
          <p id="pf-locked" hidden>共用測試帳號可修改姓名與頭像，登入信箱及密碼固定。</p>
          <fieldset>
            <label>目前密碼<input name="currentPassword" type="password" maxlength="128" autocomplete="current-password"></label>
            <p>變更 Email 或密碼時必填。新信箱驗證後才會生效。</p>
            <label>新密碼（至少 8 字元）<input name="newPassword" type="password" minlength="8" maxlength="128" autocomplete="new-password"></label>
            <label>再輸入一次新密碼<input name="confirm" type="password" maxlength="128" autocomplete="new-password"></label>
          </fieldset>
        </div>
      </div>
      <div class="pf-foot">
        <span role="alert"></span>
        <button type="button" data-close>取消</button>
        <button type="submit">儲存</button>
      </div>
    </form>`;
  const notice = document.createElement('div');
  notice.id = 'pf-notice';
  notice.setAttribute('role', 'status');
  document.body.append(dialog, notice);
  const find = selector => dialog.querySelector(selector);
  const form = find('form');
  const fields = form.elements;
  const save = find('[type=submit]');
  const error = find('[role=alert]');
  let user, avatar, timer, version = 0, saving = false;
  function notify(message) {
    clearTimeout(timer);
    notice.textContent = message;
    timer = setTimeout(() => { notice.textContent = ''; }, 6500);
  }
  function paint(target, name, image) {
    target.textContent = [...name.trim()][0] || '生';
    if (image) {
      const img = new Image();
      img.alt = '';
      img.src = image;
      target.replaceChildren(img);
    }
  }
  function renderCard() {
    card.querySelector('strong').textContent = user.name;
    paint(card.querySelector('.sidebar-avatar'), user.name, user.avatar);
  }
  function preview() {
    paint(find('.sidebar-avatar'), fields.display.value, avatar);
    find('#pf-remove').hidden = !avatar;
  }
  async function request(body) {
    const response = await fetch(endpoint, body ? {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body)
    } : {cache:'no-store'});
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || '無法更新個人資料。');
    return result.data;
  }
  async function load() {
    user = await request();
    renderCard();
  }
  const ready = load().catch(() => {});
  card.addEventListener('click', async () => {
    await ready;
    if (!user) {
      try { await load(); } catch (err) { notify(err.message); return; }
    }
    if (dialog.open) return;
    form.reset();
    fields.display.value = user.name;
    fields.display.maxLength = user.email ? 60 : 48;
    fields.email.value = user.email || '';
    fields.email.disabled = !user.email;
    fields.email.readOnly = user.locked;
    find('#pf-email').hidden = !user.email;
    find('#pf-locked').hidden = !user.locked;
    find('fieldset').disabled = find('fieldset').hidden = !user.email || user.locked;
    find('#pf-summary').textContent = !user.email ? '修改 LINE 學生帳號的姓名與頭像' :
      user.locked ? '修改姓名與頭像' : '修改姓名、Email、密碼與頭像';
    avatar = user.avatar;
    preview();
    error.textContent = '';
    save.disabled = false;
    dialog.showModal();
    find('.pf-body').scrollTop = 0;
  });
  dialog.querySelectorAll('[data-close]').forEach(b => b.onclick = () => { if (!saving) dialog.close(); });
  dialog.oncancel = event => { if (saving) event.preventDefault(); };
  dialog.onclose = () => { version++; form.reset(); avatar = null; };
  fields.display.oninput = preview;
  find('#pf-upload').onclick = () => fields.photo.click();
  find('#pf-remove').onclick = () => {
    version++;
    avatar = null;
    fields.photo.value = '';
    error.textContent = '';
    save.disabled = false;
    preview();
  };
  fields.photo.onchange = async () => {
    const file = fields.photo.files[0];
    if (!file) return;
    const current = ++version;
    fields.photo.value = '';
    save.disabled = true;
    error.textContent = '';
    try {
      if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 1048576) {
        throw new Error('請選擇 1 MiB 以內的 JPEG、PNG 或 WebP。');
      }
      const image = await createImageBitmap(file).catch(() => { throw new Error('無法讀取圖片，請換一張。'); });
      try {
        if (current !== version) return;
        const side = Math.min(image.width, image.height);
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 192;
        canvas.getContext('2d').drawImage(image, (image.width-side)/2, (image.height-side)/2, side, side, 0, 0, 192, 192);
        avatar = canvas.toDataURL('image/png');
        preview();
      } finally { image.close(); }
    } catch (err) { if (current === version) error.textContent = err.message; }
    finally { if (current === version) save.disabled = false; }
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (save.disabled || saving) return;
    const body = { name:fields.display.value.trim() };
    if (user.email && !user.locked) {
      body.email = fields.email.value.trim();
      if (fields.newPassword.value !== fields.confirm.value) {
        error.textContent = '兩次輸入的新密碼不一致。'; return;
      }
      if (body.email.toLowerCase() !== user.email || fields.newPassword.value) {
        if (!fields.currentPassword.value) { error.textContent = '請輸入目前密碼。'; fields.currentPassword.focus(); return; }
        body.currentPassword = fields.currentPassword.value;
        body.newPassword = fields.newPassword.value;
      }
    }
    if (avatar !== user.avatar) body.avatar = avatar;
    saving = save.disabled = true;
    find('.pf-body').inert = true;
    save.textContent = '儲存中…';
    error.textContent = '';
    try {
      user = await request(body);
      renderCard();
      dialog.close();
      notify(user.message);
    } catch (err) { error.textContent = err.message; }
    finally {
      saving = save.disabled = false;
      find('.pf-body').inert = false;
      save.textContent = '儲存';
    }
  };
})();

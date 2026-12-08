(() => {
  // 填入收件 API 網址。以 multipart/form-data 接收 POST，成功時回傳 { "ok": true }。
  // 跨網域 API 須允許網站來源的 CORS。
  const reportEndpoint = window.focusFlowBackend ? '/api/v1/reports' : '';
  const triggers = document.querySelectorAll('.report-trigger, [data-report-open]');
  const dialog = document.createElement('dialog');
  dialog.className = 'report-dialog';
  dialog.setAttribute('aria-labelledby', 'report-title');
  dialog.setAttribute('aria-describedby', 'report-intro');
  dialog.innerHTML = `
    <div class="report-dialog-heading">
      <h2 id="report-title">回報問題</h2>
      <button class="report-button-secondary report-close" type="button" data-report-close aria-label="關閉回報表單">×</button>
    </div>
    <p id="report-intro" class="report-dialog-intro">描述你遇到的狀況。</p>
    <form enctype="multipart/form-data" method="post">
      <fieldset class="report-fields">
        <div class="report-field">
          <label for="report-category">回報類型</label>
          <select id="report-category" name="category" required autofocus>
            <option value="" disabled selected>請選擇類型</option>
            <option value="account">登入／帳號</option>
            <option value="course-video">課程或影片</option>
            <option value="ai-qa">AI 問答</option>
            <option value="line">LINE 提問</option>
            <option value="short-video">教學短片</option>
            <option value="practice">自我評量</option>
            <option value="interface">畫面操作</option>
            <option value="other">其他</option>
          </select>
        </div>
        <div class="report-field">
          <label for="report-impact">對使用的影響程度</label>
          <select id="report-impact" name="impact" required>
            <option value="" disabled selected>請選擇影響程度</option>
            <option value="blocked">完全無法繼續使用</option>
            <option value="partial">部分功能有問題，但仍可繼續使用</option>
            <option value="minor">不影響使用，屬於小問題或建議</option>
          </select>
        </div>
        <div class="report-field">
          <label for="report-description">問題描述</label>
          <textarea id="report-description" name="description" rows="4" maxlength="2000" required placeholder="例如：我在第 2 集點了逐字稿的時間，影片卻沒有跳到該段。"></textarea>
        </div>
        <div class="report-field">
          <label for="report-attachments">附上截圖（選填）</label>
          <p class="report-help" id="report-attachment-help">最多 3 張 JPEG、PNG 或 WebP，每張限 10 MB。</p>
          <input id="report-attachments" name="attachments" type="file" accept="image/jpeg,image/png,image/webp" multiple
            aria-describedby="report-attachment-help report-attachment-error">
          <p id="report-attachment-error" class="report-attachment-error" role="alert"></p>
          <ul class="report-files" aria-label="已選的截圖" hidden></ul>
          <button class="report-button-secondary report-clear" type="button" hidden>清除附件</button>
        </div>
      </fieldset>
      <p class="report-status" id="report-status" role="status"></p>
      <div class="report-actions">
        <button class="report-button-secondary" type="button" data-report-close>取消</button>
        <button class="report-submit" type="submit" aria-describedby="report-status" disabled>送出回報</button>
      </div>
    </form>
  `;
  document.body.append(dialog);

  const form = dialog.querySelector('form');
  const fields = form.querySelector('fieldset');
  const description = form.querySelector('#report-description');
  const attachments = form.querySelector('#report-attachments');
  const attachmentError = form.querySelector('#report-attachment-error');
  const fileList = form.querySelector('.report-files');
  const clearAttachments = form.querySelector('.report-clear');
  const status = form.querySelector('#report-status');
  const submit = form.querySelector('.report-submit');
  const closeButtons = dialog.querySelectorAll('[data-report-close]');
  const imageTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
  let sending = false;

  submit.disabled = !reportEndpoint;
  if (!reportEndpoint) status.textContent = '回報功能尚未開放送出。';

  const history = document.createElement('ul');
  history.setAttribute('aria-label', '最近的回報與管理員回覆');
  form.after(history);
  if (reportEndpoint) {
    const fileField = attachments.closest('.report-field');
    if (fileField) fileField.hidden = true;
    attachments.disabled = true;
  }
  async function refreshUnread() {
    if (!reportEndpoint || document.hidden) return;
    try {
      const response = await fetch(reportEndpoint + '/unread');
      if (!response.ok) return;
      const { data } = await response.json();
      for (const trigger of triggers) {
        let badge = trigger.querySelector('.report-unread');
        if (!badge) {
          badge = document.createElement('span');
          badge.className = 'report-unread';
          trigger.append(badge);
        }
        badge.textContent = data.count ? ' (' + data.count + ')' : '';
      }
    } catch {}
  }
  if (reportEndpoint) {
    void refreshUnread();
    window.addEventListener('focus', refreshUnread);
    document.addEventListener('visibilitychange', refreshUnread);
    setInterval(refreshUnread, 30000);
  }
  for (const trigger of triggers) {
    trigger.addEventListener('click', async () => {
      dialog.showModal();
      if (!reportEndpoint) return;
      try {
        const response = await fetch(reportEndpoint);
        if (!response.ok) throw new Error();
        const { data } = await response.json();
        const displayedReplies = data.filter(report => report.reply && report.replied_at)
          .map(report => ({ id: report.id, replied_at: report.replied_at }));
        history.replaceChildren(...data.map(report => {
          const item = document.createElement('li');
          item.textContent = '#' + report.id + ' ' + report.description + ' · ' + (report.reply || '待回覆');
          return item;
        }));
        if (displayedReplies.length) {
          const marked = await fetch(reportEndpoint + '/read', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ reports: displayedReplies }),
          });
          if (!marked.ok) throw new Error();
        }
        void refreshUnread();
      } catch { history.textContent = '暫時無法載入回報紀錄。'; }
    });
  }
  for (const button of closeButtons) {
    button.addEventListener('click', () => dialog.close());
  }
  dialog.addEventListener('cancel', event => {
    if (sending) event.preventDefault();
  });

  function updateAttachments() {
    const files = Array.from(attachments.files);
    let error = '';
    if (files.length > 3) {
      error = '最多可附上 3 張截圖，請重新選擇。';
    } else if (files.some(file => !imageTypes.has(file.type))) {
      error = '請選擇 JPEG、PNG 或 WebP 圖片。';
    } else if (files.some(file => file.size > 10 * 1024 * 1024)) {
      error = '每張截圖需在 10 MB 以內，請重新選擇。';
    }
    attachments.setCustomValidity(error);
    attachmentError.textContent = error;
    clearAttachments.hidden = files.length === 0;
    fileList.hidden = files.length === 0 || Boolean(error);
    fileList.replaceChildren();
    if (fileList.hidden) return;

    for (const file of files) {
      const item = document.createElement('li');
      item.textContent = file.name;
      fileList.append(item);
    }
  }

  attachments.addEventListener('change', updateAttachments);
  clearAttachments.addEventListener('click', () => {
    attachments.value = '';
    updateAttachments();
    attachments.focus();
  });
  description.addEventListener('input', () => description.setCustomValidity(''));
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!reportEndpoint || sending) return;
    const message = description.value.trim();
    if (!message) {
      description.setCustomValidity('請描述你遇到的問題。');
      description.reportValidity();
      return;
    }

    const body = new FormData(form);
    if (!attachments.files.length) body.delete('attachments');
    body.set('description', message);
    const lesson = document.querySelector('main .back + h1 + .intro');
    body.set('page', [document.title, lesson?.textContent.trim()].filter(Boolean).join(' · '));
    sending = true;
    fields.disabled = submit.disabled = true;
    for (const button of closeButtons) button.disabled = true;
    delete status.dataset.error;
    status.textContent = '正在送出回報…';

    try {
      const response = await fetch(reportEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({category:body.get('category'), impact:body.get('impact'), description:message}),
        signal: AbortSignal.timeout(20000)
      });
      const receipt = response.ok ? await response.json() : null;
      if (receipt?.ok !== true) throw new Error('Report receipt missing');
      form.reset();
      updateAttachments();
      status.textContent = '回報已送出，謝謝你的協助。';
    } catch {
      status.dataset.error = '';
      status.textContent = '未能確認回報已送出。填寫內容仍保留，可以稍後再試。';
    } finally {
      sending = false;
      fields.disabled = submit.disabled = false;
      for (const button of closeButtons) button.disabled = false;
    }
  });
})();

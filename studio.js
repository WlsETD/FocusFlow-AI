(() => {
  const escape = input => String(input ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const labels = { draft:'草稿', pending_review:'待審核', approved:'已通過', rejected:'已退回' };
  const empty = message => '<div class="empty"><p>' + escape(message) + '</p></div>';
  let selected = null;
  const start = '/api/v1/studio';

  async function api(path, body) {
    const response = await fetch(start + path, body === undefined ? {} : {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || '操作失敗。');
    return result.data;
  }

  function coursesSelect(courses) {
    return '<select name="course" required><option value="">選擇課程</option>' +
      courses.filter(c => c.status !== 'archived').map(c => '<option value="' + escape(c.id) + '">' + escape(c.name) + '</option>').join('') + '</select>';
  }

  function formSection(title, body) {
    return '<div class="card"><h2>' + title + '</h2><form class="grid" style="gap:14px;margin-top:16px">' +
      body + '<p role="status" class="small muted"></p></form></div>';
  }

  function field(name, control) {
    return '<label class="field"><span class="lbl">' + name + '</span>' + control + '</label>';
  }

  async function render(view, page, courses) {
    const panel = document.createElement('section');
    view.replaceChildren(panel);
    if (page === 'upload') {
      panel.innerHTML = '<p class="muted" style="margin-bottom:16px">加入 MP4 或現有 YouTube 影片。已發布課程的修課學生可在學習頁播放。</p>' +
        '<div class="grid g2">' +
        formSection('上傳 MP4', field('課程', coursesSelect(courses)) +
          field('課節名稱', '<input type="text" name="title" maxlength="100" required>') +
          '<div class="field"><span class="lbl">檔案</span>' +
          '<button class="drop" type="button" aria-describedby="studio-file-status"><b>點選或拖曳 MP4 到這裡</b></button>' +
          '<input name="file" type="file" accept="video/mp4,.mp4" hidden>' +
          '<p id="studio-file-status" class="small muted" aria-live="polite">單支影片上限 500 MB</p></div>' +
          '<div><button class="btn btn-primary" type="submit">上傳影片</button></div>') +
        formSection('加入 YouTube 影片', field('課程', coursesSelect(courses)) +
          field('課節名稱', '<input type="text" name="title" maxlength="100" required>') +
          field('YouTube 影片網址', '<input name="url" type="url" required>') +
          '<div><button class="btn btn-primary" type="submit">加入課節</button></div>') + '</div>';
      const [upload, youtube] = panel.querySelectorAll('form');
      const picker = upload.elements.file;
      const dropZone = upload.querySelector('.drop');
      const fileStatus = upload.querySelector('#studio-file-status');
      const defaultFileStatus = fileStatus.textContent;
      const maxUploadSize = 500 * 1024 * 1024;
      function selectFile(files) {
        const file = files[0];
        if (files.length !== 1 || !/\.mp4$/i.test(file.name) || !file.size || file.size > maxUploadSize) {
          picker.value = '';
          fileStatus.textContent = '請選擇一支不超過 500 MB 的 MP4。';
          return;
        }
        if (files !== picker.files) picker.files = files;
        fileStatus.textContent = file.name;
      }
      dropZone.addEventListener('click', () => picker.click());
      picker.addEventListener('change', () => selectFile(picker.files));
      dropZone.addEventListener('dragover', event => {
        if (!event.dataTransfer.types.includes('Files')) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = 'copy';
        dropZone.classList.add('over');
      });
      dropZone.addEventListener('dragleave', () => dropZone.classList.remove('over'));
      dropZone.addEventListener('drop', event => {
        event.preventDefault();
        dropZone.classList.remove('over');
        selectFile(event.dataTransfer.files);
      });
      bind(upload, async (fields, status) => {
        const file = fields.get('file');
        if (!file?.size || file.size > maxUploadSize) throw new Error('請選擇不超過 500 MB 的 MP4。');
        status.textContent = '正在上傳影片…';
        const query = new URLSearchParams({ title: fields.get('title'), course: fields.get('course') });
        const res = await fetch(start + '/upload?' + query, { method:'POST', body:file });
        const result = await res.json();
        if (!res.ok) throw new Error(result.message || '上傳失敗。');
        upload.reset();
        fileStatus.textContent = defaultFileStatus;
        status.textContent = '影片已加入課程。';
      });
      bind(youtube, async (fields, status) => {
        const res = await fetch('/api/v1/courses/' + encodeURIComponent(fields.get('course')) + '/videos', {
          method:'POST', headers:{ 'Content-Type':'application/json' },
          body: JSON.stringify({ title: fields.get('title'), url: fields.get('url') }),
        });
        const result = await res.json();
        if (!res.ok) throw new Error(result.message || '無法加入影片。');
        youtube.reset();
        status.textContent = 'YouTube 課節已加入。';
      });
      return;
    }
    panel.innerHTML = '<p class="muted" role="status">載入中…</p>';
    let list;
    try { list = await api('/scripts'); } catch (error) {
      panel.textContent = error.message;
      return;
    }
    if (!panel.isConnected) return;
    if (page === 'scripts') {
      const current = list.find(row => row.id === selected && ['draft', 'rejected'].includes(row.status));
      panel.innerHTML = '<div class="grid g2">' + formSection(current ? '編輯腳本' : '建立短影片腳本',
        (current ? '<p class="muted">' + escape(current.course_title) + '</p>' : field('課程', coursesSelect(courses))) +
        field('標題', '<input type="text" name="title" maxlength="100" required value="' + escape(current?.title) + '">') +
        field('腳本內容', '<textarea name="body" rows="7" maxlength="12000" required>' + escape(current?.body) + '</textarea>') +
        '<div class="row"><button class="btn btn-primary" type="submit">儲存草稿</button>' +
        (current ? '<button class="btn btn-ghost" type="button" data-new>建立新腳本</button>' : '') + '</div>') +
        '<div class="card"><h2>腳本與送審</h2>' + (list.length ? list.map(row =>
          '<article style="padding-block:14px;border-bottom:1px solid var(--v100)"><div class="row"><b>' + escape(row.title) +
          '</b><span class="chip mute">' + labels[row.status] + '</span></div><p class="muted">' + escape(row.course_title) + '</p>' +
          (row.review_note ? '<p>審核意見：' + escape(row.review_note) + '</p>' : '') +
          (['draft','rejected'].includes(row.status) ? '<form class="row" data-submit="' + escape(row.id) + '">' +
            '<button class="btn btn-ghost btn-sm" type="button" data-edit="' + escape(row.id) + '">編輯</button>' +
            '<input name="url" type="url" required placeholder="YouTube 短影片網址" aria-label="YouTube 短影片網址">' +
            '<button class="btn btn-primary btn-sm" type="submit">送審</button><span role="status" class="small muted"></span></form>' : '') +
          '</article>').join('') : empty('尚未建立腳本。')) + '</div></div>';
      const draft = panel.querySelector('form');
      bind(draft, async fields => {
        await api('/scripts', { title: fields.get('title'), body: fields.get('body'), courseId: fields.get('course'), id: current?.id });
        selected = null;
        if (panel.isConnected) await render(view,page,courses);
      });
      panel.querySelector('[data-new]')?.addEventListener('click', () => { selected = null; void render(view,page,courses); });
      panel.querySelectorAll('[data-edit]').forEach(button => button.onclick = () => { selected = button.dataset.edit; void render(view,page,courses); });
      panel.querySelectorAll('[data-submit]').forEach(form => bind(form, async fields => {
        await api('/scripts/' + form.dataset.submit + '/submit', { url: fields.get('url') });
        selected = null;
        if (panel.isConnected) await render(view,page,courses);
      }));
      return;
    }

    const review = list.filter(row => row.status !== 'draft');
    panel.innerHTML = '<div class="card"><h2>短影片審核</h2>' + (review.length ? review.map(row =>
      '<article style="padding-block:16px;border-bottom:1px solid var(--v100)"><div class="row"><b>' + escape(row.title) +
      '</b><span class="chip mute">' + labels[row.status] + '</span></div><p class="muted">' + escape(row.course_title) + '</p>' +
      '<details><summary>查看腳本</summary><p style="white-space:pre-wrap">' + escape(row.body) + '</p></details>' +
      '<a href="https://www.youtube.com/watch?v=' + encodeURIComponent(row.youtube_id) + '" target="_blank" rel="noopener noreferrer">預覽成品</a>' +
      (row.status === 'pending_review' ? '<form class="grid" style="gap:8px;margin-top:12px" data-review="' + escape(row.id) + '">' +
        field('審核意見（退回必填）', '<textarea name="note" maxlength="500"></textarea>') +
        '<div class="row"><button class="btn btn-primary" type="submit" value="approved">通過並顯示於學生短片</button>' +
        '<button class="btn btn-danger" type="submit" value="rejected">退回修改</button></div><p role="status" class="small muted"></p></form>' :
        (row.review_note ? '<p>審核意見：' + escape(row.review_note) + '</p>' : '')) + '</article>').join('') :
      empty('目前沒有送審的短影片。')) + '</div>';
    panel.querySelectorAll('[data-review]').forEach(form => bind(form, async (fields, status, button) => {
      await api('/scripts/' + form.dataset.review + '/review', { decision: button.value, note: fields.get('note') });
      if (panel.isConnected) await render(view,page,courses);
    }));
  }

  function bind(form, action) {
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (form.dataset.busy) return;
      form.dataset.busy = 'true';
      const status = form.querySelector('[role=status]');
      const fields = new FormData(form);
      form.querySelectorAll('button').forEach(btn => btn.disabled = true);
      try { await action(fields,status,event.submitter); }
      catch (error) { status.textContent = error.message; }
      finally {
        delete form.dataset.busy;
        form.querySelectorAll('button').forEach(btn => btn.disabled = false);
      }
    });
  }

  window.focusFlowStudio = { render };
})();

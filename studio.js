(() => {
  const escape = input => String(input ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]));
  const labels = { draft:'草稿', pending_review:'待審核', approved:'已通過', rejected:'已退回' };
  const empty = message => '<div class="empty"><p>' + escape(message) + '</p></div>';
  let selected = null;
  const start = '/api/v1/studio';

  async function api(path, body, method = body === undefined ? 'GET' : 'POST') {
    const response = await fetch(start + path, body === undefined ? { method } : {
      method, headers:{'Content-Type':'application/json'}, body:JSON.stringify(body),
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

  async function render(view, page, courses, createCourse) {
    const panel = document.createElement('section');
    view.replaceChildren(panel);
    if (page === 'upload') {
      panel.innerHTML = '<p class="muted" style="margin-bottom:16px">加入 MP4 或現有 YouTube 影片。已發布課程的修課學生可在學習頁播放。</p>' +
        '<div class="row" style="margin-bottom:16px"><button class="btn btn-ghost" type="button" data-new-upload-course>＋ 新增課程</button></div>' +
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
      panel.querySelector('[data-new-upload-course]').onclick = () => createCourse(course => {
        if (!panel.isConnected || course.status === 'archived') return;
        for (const form of [upload, youtube]) {
          const select = form.elements.course;
          select.add(new Option(course.name, course.id));
          select.value = course.id;
        }
      });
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
      const current = list.find(row => row.id === selected);
      const readOnly = current && !['draft', 'rejected'].includes(current.status);
      const stages = { draft:'run', rejected:'bad', approved:'ok', pending_review:'warn' };
      const badge = row => `<span class="chip ${stages[row.status]}">${labels[row.status]}</span>`;
      const create = `<button type="button" data-new>${ico('plus')}新增 Reels 腳本</button>`;
      const items = list.map(row => {
        const editable = ['draft','rejected'].includes(row.status);
        const id = escape(row.id);
        return `<article data-stage="${row.status}" class="rs-item">
          <button type="button" data-edit="${id}" aria-pressed="${current === row}">
            <span class="rs-title" title="${escape(row.title)}">${escape(row.title)}</span>
            <span class="rs-meta">${escape([row.course_title, row.lesson_title].filter(Boolean).join(' · '))}</span>
            ${row.status === 'draft' && row.expires_at ? `<span class="rs-expiry">草稿有效至 ${escape(new Date(row.expires_at).toLocaleString('zh-TW'))}</span>` : ''}
            <span class="rs-item-foot">${badge(row)}<span>${editable ? '編輯與送審' : '查看腳本'}${ico('chev')}</span></span>
          </button>
          <button type="button" data-remove="${id}" title="移除" aria-label="移除 ${escape(row.title)}">${ico('trash')}</button>
        </article>`;
      }).join('');
      const heading = readOnly ? '查看腳本' : current ? '編輯腳本' : '建立 Reels 腳本';
      const source = current
        ? `<div class="rs-source">${badge(current)}${escape([current.course_title, current.lesson_title].filter(Boolean).join(' · '))}</div>
          ${current.review_note ? `<p class="callout info">審核意見：${escape(current.review_note)}</p>` : ''}`
        : `<div class="rs-media">
            ${field('課程', coursesSelect(courses))}
            ${field('影片', '<select name="lesson" required disabled><option value="">請先選擇課程</option></select>')}
           </div>
           <button class="btn btn-ghost" type="button" data-generate>${ico('spark')}AI 生成短影音腳本</button>`;
      const inputs = field('標題', `<input type="text" name="title" maxlength="100" placeholder="輸入腳本標題" required value="${escape(current?.title)}">`) +
        field('腳本內容', `<textarea name="body" rows="8" maxlength="12000" placeholder="寫下分鏡、口白與字幕…" required>${escape(current?.body)}</textarea>`);
      const controls = readOnly
        ? `<div class="rs-read"><h3>${escape(current.title)}</h3><p>${escape(current.body)}</p></div>
           <div class="row"><a class="btn btn-ghost" href="https://www.youtube.com/watch?v=${encodeURIComponent(current.youtube_id)}" target="_blank" rel="noopener noreferrer">${ico('play')}預覽影片</a></div>`
        : `${inputs}
          ${current ? field('YouTube 短影片網址', '<input name="url" type="url" placeholder="https://www.youtube.com/shorts/…">') : ''}
          <div class="row rs-save">
            <button class="btn ${current ? 'btn-ghost' : 'btn-primary'}" type="submit" data-action="save">${ico('save')}儲存草稿</button>
            ${current ? `<button class="btn btn-primary" type="submit" data-action="submit">${ico('upload')}儲存並送審</button>` : ''}
          </div>
          <p role="status" class="small muted"></p>`;
      panel.className = 'rs';
      panel.innerHTML = `${window.focusFlowReels.scriptSummary(list, create)}
        <div class="rs-work">
          <section class="card rs-library">
            <h2>${ico('document')}我的腳本</h2>
            ${window.focusFlowReels.scriptFilters()}
            <div class="rs-list">${items}</div>
            ${window.focusFlowReels.scriptEmpty()}
          </section>
          <section class="card rs-editor">
            <h2>${ico(readOnly ? 'document' : 'edit')}${heading}</h2>
            <form>${source}${controls}</form>
          </section>
        </div>`;
      window.focusFlowReels.bindScripts(panel);
      const draft = panel.querySelector('form');
      if (current) focusScriptEditor();
      function canSwitchScript() {
        if (readOnly) return true;
        if (draft.dataset.busy || draft.querySelector('[data-generate]')?.disabled) return false;
        const dirty = [...draft.querySelectorAll('input,textarea')].some(input => input.value !== input.defaultValue);
        return !dirty || confirm('尚有未儲存的腳本內容，確定要捨棄嗎？');
      }
      if (!current) {
        const course = draft.elements.course;
        const lesson = draft.elements.lesson;
        const generate = draft.querySelector('[data-generate]');
        let requestVersion = 0;
        course.addEventListener('change', async () => {
          const version = ++requestVersion;
          lesson.replaceChildren(new Option('載入影片中…', ''));
          lesson.disabled = true;
          if (!course.value) { lesson.replaceChildren(new Option('請先選擇課程', '')); return; }
          try {
            const response = await fetch('/api/v1/courses/' + encodeURIComponent(course.value) + '/videos');
            const payload = await response.json();
            if (!response.ok) throw new Error(payload.message || '無法載入影片。');
            if (version !== requestVersion) return;
            lesson.replaceChildren(new Option('選擇影片', ''));
            payload.data.forEach(video => lesson.add(new Option(video.title, video.id)));
            lesson.disabled = false;
          } catch (error) {
            if (version === requestVersion) draft.querySelector('[role=status]').textContent = error.message;
          }
        });
        generate.onclick = async () => {
          const status = draft.querySelector('[role=status]');
          if (!course.value || !lesson.value) { status.textContent = '請先選擇課程與影片。'; return; }
          if (!canSwitchScript()) return;
          generate.disabled = true;
          draft.querySelector('[data-action=save]').disabled = true;
          panel.querySelector('[data-new]').disabled = true;
          course.disabled = true;
          lesson.disabled = true;
          status.textContent = 'AI 正在根據逐字稿生成腳本…';
          try {
            const result = await api('/scripts/generate', { courseId: course.value, lessonId: lesson.value });
            if (!panel.isConnected) return;
            selected = result.id;
            await render(view, page, courses);
          } catch (error) {
            status.textContent = error.message;
            generate.disabled = false;
            draft.querySelector('[data-action=save]').disabled = false;
            panel.querySelector('[data-new]').disabled = false;
            course.disabled = false;
            lesson.disabled = false;
          }
        };
      }
      if (!readOnly) bind(draft, async (fields, status, button) => {
        const submitting = button?.dataset.action === 'submit';
        const url = String(fields.get('url') || '').trim();
        if (submitting && !url) throw new Error('請輸入 YouTube 短影片網址。');
        await api('/scripts', { title: fields.get('title'), body: fields.get('body'), courseId: fields.get('course'), id: current?.id });
        if (submitting) await api('/scripts/' + current.id + '/submit', { url });
        if (!panel.isConnected) return;
        selected = null;
        toast(submitting ? '腳本已送審' : '草稿已儲存', 'ok');
        await render(view,page,courses);
      });
      panel.querySelectorAll('[data-remove]').forEach(button => button.onclick = async () => {
        if (!canSwitchScript() || !confirm('確定從 FocusFlow 移除此短影片與腳本？YouTube 上的影片會保留。')) return;
        button.disabled = true;
        try {
          await api('/scripts/' + encodeURIComponent(button.dataset.remove), undefined, 'DELETE');
          selected = null;
          if (panel.isConnected) await render(view, page, courses);
        } catch (error) {
          button.disabled = false;
          alert(error.message);
        }
      });
      panel.querySelector('[data-new]').onclick = async () => {
        if (!canSwitchScript()) return;
        if (current) {
          selected = null;
          await render(view, page, courses);
        } else {
          draft.reset();
          draft.elements.course.dispatchEvent(new Event('change'));
          draft.querySelector('[role=status]').textContent = '';
        }
        const course = view.querySelector('.rs-editor select[name=course]');
        course?.focus();
      };
      panel.querySelectorAll('[data-edit]').forEach(button => button.onclick = () => {
        if (button.dataset.edit === current?.id) return focusScriptEditor();
        if (!canSwitchScript()) return;
        selected = button.dataset.edit;
        void render(view,page,courses);
      });
      return;
    }

    const reload = () => panel.isConnected && render(view, page, courses);
    const byCourse = new Map(courses.map(course => [course.id, course.thumbnail]));
    const rows = list.map(row => ({ ...row, thumbnail: byCourse.get(row.course_id) }));
    window.focusFlowReels.mount(panel, rows, async (action, row) => {
      if (action === 'upload') return go('upload');
      if (action === 'create') { selected = null; return go('scripts'); }
      if (action === 'remove') {
        if (!confirm('確定從 FocusFlow 移除「' + row.title + '」與腳本？YouTube 上的影片會保留。')) return;
        await api('/scripts/' + encodeURIComponent(row.id), undefined, 'DELETE');
        if (selected === row.id) selected = null;
        return reload();
      }
      if (action === 'copy') {
        await api('/scripts', { courseId: row.course_id, title: '副本－' + row.title.slice(0, 97), body: row.body });
        toast('已複製為新草稿', 'ok');
        return reload();
      }
      if (['draft', 'rejected'].includes(row.status)) {
        selected = row.id;
        return go('scripts');
      }
      const pending = row.status === 'pending_review';
      const video = row.youtube_id ? '<a class="btn btn-ghost btn-sm" target="_blank" rel="noopener noreferrer" href="https://www.youtube.com/watch?v=' +
        encodeURIComponent(row.youtube_id) + '">預覽影片 ↗</a>' : '';
      openDlg({
        title: pending && action !== 'edit' ? '審核 Reels' : '編輯 Reels',
        sub: escape([row.course_title, row.lesson_title].filter(Boolean).join(' · ')),
        wide: true,
        body: video + (row.review_note ? '<p class="callout info">審核意見：' + escape(row.review_note) + '</p>' : '') +
          '<form class="rm-editor">' +
          field('標題', '<input type="text" name="title" maxlength="100" required value="' + escape(row.title) + '">') +
          field('Reels 腳本', '<textarea name="body" rows="6" maxlength="12000" required>' + escape(row.body) + '</textarea>') +
          (pending ? field('審核意見（退回必填）', '<textarea name="note" maxlength="500"></textarea>') : '') +
          '<div class="row"><button class="btn btn-primary" type="submit" value="save">儲存腳本</button>' +
          (pending ? '<button class="btn btn-primary" type="submit" value="approved">通過並發布</button>' +
            '<button class="btn btn-danger" type="submit" value="rejected">退回修改</button>' : '') +
          '</div><p role="status" class="small muted"></p></form>'
      });
      const form = document.querySelector('#dlg .rm-editor');
      bind(form, async (fields, status, button) => {
        const decision = button?.value || 'save';
        const note = String(fields.get('note') || '').trim();
        if (decision === 'save' && note) throw new Error('若要送出審核意見，請選擇通過或退回。');
        if (decision === 'rejected' && !note) throw new Error('退回時請填寫理由。');
        const title = fields.get('title');
        const body = fields.get('body');
        if (decision === 'save' || title !== row.title || body !== row.body) {
          await api('/scripts', { id: row.id, title, body });
        }
        if (decision !== 'save') await api('/scripts/' + row.id + '/review', { decision, note });
        if (form.isConnected) closeDlg();
        toast(decision === 'save' ? '已儲存腳本' : decision === 'approved' ? '已通過審核' : '已退回修改', 'ok');
        await reload();
      });
    });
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

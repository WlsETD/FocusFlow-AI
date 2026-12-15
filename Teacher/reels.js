// Shared by the teacher studio and the local preview.
(() => {
  const statuses = {
    all: ['全部 Reels', 'tiles'], approved: ['已發布', 'check'], draft: ['草稿', 'edit'],
    pending_review: ['待審核', 'clock'], rejected: ['已退回', 'alert'], uploading: ['上傳中', 'cloud']
  };
  const pageSize = 6;
  let lastView;
  window.addEventListener('hashchange', () => {
    if (!location.hash.startsWith('#review')) lastView = null;
  });
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Taipei' });

  function cover(row, index) {
    const subject = /canva|javascript|html|css|excel|python/i.exec(row.course_title + ' ' + row.title)?.[0].toLowerCase();
    const theme = subject || ['violet', 'blue', 'peach', 'green'][index % 4];
    const marks = {
      canva: '<strong>Canva</strong><i></i>',
      javascript: '<strong>JS</strong>',
      excel: '<strong>X</strong>',
      html: '<strong>HTML<i>5</i></strong>',
      css: '<strong>CSS<i>3</i></strong>'
    };
    const photo = row.youtube_id ? 'https://i.ytimg.com/vi/' + encodeURIComponent(row.youtube_id) + '/mqdefault.jpg' : row.thumbnail;
    return `<span class="rm-cover ${theme}" aria-hidden="true">
      ${marks[theme] || ico('film')}
      ${photo ? `<img loading="lazy" referrerpolicy="no-referrer" alt="" src="${esc(photo)}">` : ''}
      ${row.duration ? `<small>${esc(row.duration)}</small>` : ''}
    </span>`;
  }

  function card(row, i) {
    const [label, icon] = statuses[row.status];
    const button = (action, name, glyph) => `<button type="button" data-rm="${action}" title="${name}" aria-label="${name}｜${esc(row.title)}">${ico(glyph)}</button>`;
    const stamp = row.updated_at ? date.format(new Date(row.updated_at)) : row.asset?.at;
    return `<article class="rm-card" data-id="${esc(row.id)}">
      <button type="button" class="rm-preview" data-rm="open" aria-label="開啟 ${esc(row.title)}">${cover(row, i)}</button>
      <div class="rm-info">
        <div class="rm-heading"><button type="button" data-rm="open" title="${esc(row.title)}">${esc(row.title)}</button>
          ${button('more', '更多操作', 'dots')}</div>
        <span class="rm-tag" title="${esc(row.course_title)}">${esc(row.course_title)}</span>
        <button type="button" data-rm="open" class="rm-status ${row.status}">${ico(icon)}${label}</button>
        <div class="rm-bottom">
          ${stamp ? `<time title="更新日期">${ico('calendar')}${esc(stamp)}</time>` : ''}
          ${button('edit', '編輯', 'edit')}${button('copy', '複製為草稿', 'copy')}${button('remove', '刪除', 'trash')}
        </div>
      </div>
    </article>`;
  }

  function statButton(key, label, icon, count) {
    return `<button type="button" data-status="${key}" class="rm-stat">
      <span>${ico(icon)}</span><div>${label}<b>${count}</b></div></button>`;
  }

  // The preview tracks generation stages. The studio tracks submission stages.
  const studioStages = { all:'全部腳本', approved:'已通過', draft:'草稿', pending_review:'待審核', rejected:'已退回' };
  const previewStages = { all:'全部腳本', approved:'已核准', generated:'已生成', frozen:'待生成', revising:'需修改', abandoned:'已放棄' };
  const stageIcons = { all:'document', approved:'tick', draft:'edit', generated:'spark', frozen:'clock', pending_review:'clock' };

  function scriptSummary(list, primary) {
    const stages = liveTeacher ? studioStages : previewStages;
    const counts = { all: list.length };
    for (const row of list) counts[row.status] = (counts[row.status] || 0) + 1;
    return `<div class="rm"><div class="rm-summary">
      ${Object.keys(stages).slice(0,4).map(key => statButton(key, stages[key], stageIcons[key], counts[key] || 0)).join('')}
      <div class="rm-actions">${primary}
        <button type="button" data-act="go" data-page="review">${ico('circlePlay')}Reels 管理</button>
      </div>
    </div></div>`;
  }

  function scriptFilters() {
    const stages = liveTeacher ? studioStages : previewStages;
    return `<div class="rs-filters">
      <label class="rm-search">${ico('search')}<input type="search" placeholder="搜尋腳本..." aria-label="搜尋腳本"></label>
      <select aria-label="腳本狀態">${Object.entries(stages).map(([key, name]) =>
        `<option value="${key}">${key === 'all' ? '全部狀態' : name}</option>`).join('')}</select>
    </div>`;
  }

  function bindScripts(panel) {
    const search = panel.querySelector('.rs-filters input');
    const stage = panel.querySelector('.rs-filters select');
    const cards = panel.querySelectorAll('[data-stage]');
    const stats = panel.querySelectorAll('.rm-stat');
    const library = panel.querySelector('.rs-library');
    const update = () => {
      const term = search.value.toLowerCase().trim();
      let count = 0;
      for (const card of cards) {
        card.hidden = (stage.value !== 'all' && stage.value !== card.dataset.stage) ||
          !card.querySelector('.rs-title').textContent.toLowerCase().includes(term);
        if (!card.hidden) count++;
      }
      for (const button of stats) button.setAttribute('aria-pressed', button.dataset.status === stage.value);
      const empty = library.querySelector('.rs-empty');
      empty.hidden = !!count;
      empty.querySelector('p').textContent = cards.length ? '沒有符合條件的腳本' : '尚未建立腳本';
      empty.querySelector('button').hidden = !cards.length;
    };
    library.querySelector('.rs-empty button').onclick = () => {
      search.value = '';
      stage.value = 'all';
      update();
    };
    for (const button of stats) button.onclick = () => {
      stage.value = button.dataset.status;
      update();
      if (library.getBoundingClientRect().top > innerHeight * .55) library.scrollIntoView({block:'start'});
    };
    search.oninput = stage.onchange = update;
    update();
  }

  function scriptEmpty() {
    return `<div class="rs-empty" role="status" hidden>${ico('document')}<p></p>
      <button class="btn btn-ghost btn-sm" type="button">清除篩選</button></div>`;
  }

  function mount(panel, rows, action) {
    panel.className = 'rm';
    const courses = new Map();
    const counts = { all: rows.length };
    for (const row of rows) {
      counts[row.status] = (counts[row.status] || 0) + 1;
      if (!courses.has(row.course_id)) courses.set(row.course_id, { title: row.course_title, count: 0 });
      courses.get(row.course_id).count++;
    }
    const keys = Object.keys(statuses).filter(key => ['all','approved','draft','pending_review'].includes(key) || counts[key]);
    const choice = (name, value, text, count) => `<label><input type="checkbox" name="${name}" value="${esc(value)}" ${value === 'all' ? 'checked' : ''}>
      <span title="${esc(text)}"><em>${esc(text)}</em>${count == null ? '' : '（' + count + '）'}</span></label>`;
    const statusButton = (key, stat) => {
      const [label, icon] = statuses[key];
      if (stat) return statButton(key, label, key === 'all' ? 'play' : key === 'approved' ? 'tick' : icon, counts[key] || 0);
      return `<button type="button" data-status="${key}" class="rm-tab">${ico(icon)}${label}</button>`;
    };
    panel.innerHTML = `<div class="rm-summary">
      ${keys.slice(0, 4).map(key => statusButton(key, true)).join('')}
      <div class="rm-actions">
        <button type="button" data-rm="create">${ico('plus')}新增 Reels 腳本</button>
        <button type="button" data-rm="upload">${ico('cloud')}上傳影音素材</button>
      </div>
    </div>
    <div class="rm-work">
      <details open class="rm-filters">
        <summary>${ico('filter')}快速篩選</summary>
        <fieldset><legend>發布狀態</legend>
          ${keys.map(key => choice('status', key, key === 'all' ? '全部' : statuses[key][0], counts[key] || 0)).join('')}
        </fieldset>
        <fieldset><legend>課程分類</legend>
          ${choice('course', 'all', '全部課程')}
          ${Array.from(courses, ([id, c]) => choice('course', id, c.title, c.count)).join('')}
        </fieldset>
      </details>
      <div class="rm-library">
        <div class="rm-toolbar">
          <div class="rm-tabs">${keys.slice(0,4).map(key => statusButton(key, false)).join('')}</div>
          <label class="rm-search">${ico('search')}<input type="search" placeholder="搜尋標題、關鍵字..." aria-label="搜尋標題、關鍵字"></label>
          <select aria-label="排序方式"><option value="latest">最新更新</option><option value="oldest">最早更新</option><option value="title">標題排序</option></select>
          <div class="rm-modes">
            <button type="button" data-mode="tiles" aria-label="格狀檢視" title="格狀檢視">${ico('tiles')}</button>
            <button type="button" data-mode="list" aria-label="清單檢視" title="清單檢視">${ico('list')}</button>
          </div>
        </div>
        <div class="rm-results" aria-live="polite"></div>
        <nav aria-label="Reels 分頁" class="rm-pages"></nav>
      </div>
    </div>`;

    const find = selector => panel.querySelector(selector);
    const results = find('.rm-results');
    const search = find('input[type=search]');
    const sort = find('select');
    const filters = find('.rm-filters');
    filters.open = lastView?.expanded ?? !matchMedia('(max-width: 1100px)').matches;
    search.value = lastView?.term || '';
    sort.value = lastView?.sort || 'latest';
    const selected = {
      status: new Set(lastView?.states.filter(key => keys.includes(key))),
      course: new Set(lastView?.courses.filter(id => courses.has(id)))
    };
    let page = lastView?.page || 1;
    let mode = lastView?.mode || 'tiles';
    panel.addEventListener('error', event => {
      if (event.target.matches('.rm-cover img')) event.target.remove();
    }, true);

    function update(next = 1) {
      const term = search.value.trim().toLowerCase();
      const { status, course } = selected;
      const matches = rows.filter(row =>
        (!status.size || status.has(row.status)) && (!course.size || course.has(row.course_id)) &&
        [row.title, row.course_title, row.lesson_title, row.body].some(value => value?.toLowerCase().includes(term)));
      matches.sort((a, b) => {
        if (sort.value === 'title') return a.title.localeCompare(b.title, 'zh-TW', { numeric: true });
        const delta = new Date(b.updated_at || 0) - new Date(a.updated_at || 0);
        return sort.value === 'latest' ? delta : -delta;
      });
      const pages = Math.ceil(matches.length / pageSize);
      page = Math.max(1, Math.min(next, pages));
      lastView = { page, mode, term:search.value, sort:sort.value, states:[...status], courses:[...course], expanded:filters.open };
      for (const input of filters.querySelectorAll('input')) {
        const set = selected[input.name];
        input.checked = input.value === 'all' ? !set.size : set.has(input.value);
      }
      for (const button of panel.querySelectorAll('[data-status]')) {
        const key = button.dataset.status;
        button.setAttribute('aria-pressed', key === 'all' ? !status.size : status.has(key));
      }
      for (const button of panel.querySelectorAll('[data-mode]')) {
        button.setAttribute('aria-pressed', button.dataset.mode === mode);
      }
      results.dataset.layout = mode;
      results.innerHTML = matches.slice((page - 1) * pageSize, page * pageSize).map(card).join('') ||
        `<div class="rm-empty">${ico('film')}<h2>${rows.length ? '沒有符合條件的 Reels' : '還沒有 Reels'}</h2>
        ${rows.length ? '<button type="button" data-rm="reset">清除篩選</button>' : '<p>新增 Reels 腳本後，就能在這裡編輯與審核。</p>'}</div>`;
      const start = Math.max(1, Math.min(page - 2, pages - 4));
      const nav = find('.rm-pages');
      nav.hidden = pages < 2;
      nav.innerHTML = `<button type="button" data-index="${page-1}" aria-label="上一頁" ${page === 1 ? 'disabled' : ''}>${ico('chev')}</button>` +
        Array.from({length: Math.min(5, pages)}, (_, i) =>
          `<button type="button" data-index="${start+i}" ${page === start+i ? 'aria-current="page"' : ''}>${start+i}</button>`).join('') +
        `<button type="button" data-index="${page+1}" aria-label="下一頁" ${page === pages ? 'disabled' : ''}>${ico('chev')}</button>`;
    }

    search.oninput = sort.onchange = () => update();
    filters.onchange = ({target}) => {
      const set = selected[target.name];
      if (target.value === 'all') set.clear();
      else if (target.checked) set.add(target.value);
      else set.delete(target.value);
      update();
    };
    panel.onclick = async event => {
      const button = event.target.closest('button');
      if (!button) return;
      const { status, mode: layout, index, rm } = button.dataset;
      if (status) {
        selected.status.clear();
        if (status !== 'all') selected.status.add(status);
        update();
      } else if (layout) {
        mode = layout;
        update(page);
      } else if (index) {
        update(Number(index));
        find('.rm-pages [aria-current]')?.focus({ preventScroll: true });
        if (results.getBoundingClientRect().top < 0) find('.rm-library').scrollIntoView({block:'start'});
      } else if (rm === 'reset') {
        search.value = '';
        selected.course.clear();
        selected.status.clear();
        update();
      } else if (rm) {
        const id = button.closest('article')?.dataset.id;
        const row = rows.find(item => item.id === id);
        if (rm === 'more') {
          const link = row.youtube_id ? `<a class="btn btn-ghost" href="https://www.youtube.com/watch?v=${encodeURIComponent(row.youtube_id)}" target="_blank" rel="noopener noreferrer">預覽影片 ↗</a>` : '';
          openDlg({
            title: esc(row.title), sub: esc(row.course_title),
            body: `<div class="grid rm-options">
              ${link}
              <button type="button" class="btn btn-primary" data-option="open">${row.status === 'pending_review' ? '審核影片' : '開啟腳本'}</button>
              <button type="button" class="btn btn-ghost" data-option="copy">${ico('copy')}複製為草稿</button>
              <button type="button" class="btn btn-danger" data-option="remove">${ico('trash')}刪除</button>
            </div>`
          });
          document.querySelector('#dlg .rm-options').onclick = e => {
            const choice = e.target.closest('[data-option]');
            if (!choice) return;
            closeDlg();
            button.closest('article').querySelector('[data-rm="' + choice.dataset.option + '"]').click();
          };
          return;
        }
        button.disabled = true;
        try { await action(rm, row); }
        catch (error) { toast(error.message, 'bad'); }
        finally { button.disabled = false; }
      }
    };
    update(page);
  }

  // Preview scripts share the same in-memory records as the script and review screens.
  function addSamples() {
    const samples = [
      ['Canva', 'Canva 超強簡報', 'published', '12-10', '0:15'],
      ['CSS', 'CSS 背景顏色設定', 'published', '12-08', '0:10'],
      ['HTML', 'HTML 基礎結構', 'draft', '12-07', '0:12'],
      ['JavaScript', 'JavaScript 快速上手', 'pending_review', '12-06', '0:10'],
      ['Excel', 'Excel 基礎操作 EP2', 'published', '12-03', '0:15'],
      ['Canva', 'Canva 圖文設計技巧', 'published', '12-01', '0:14'],
      ['CSS', 'CSS 版面間距', 'published', '11-29', '0:15']
    ];
    for (const [name, title, status, day, duration] of samples) {
      const courseId = 'demo-' + name;
      if (!state.courses.some(c => c.id === courseId)) {
        state.courses.push({ id: courseId, name, desc: name + ' 基礎教學', status: 'published', created: '2026-09-01' });
      }
      const updated_at = '2026-' + day;
      const scriptId = uid('sc');
      const draft = status === 'draft';
      state.scripts.push(mkScript(scriptId, courseId, title, draft ? 'generated' : 'approved', { updated_at, duration }));
      if (!draft) state.assets.push({ id: uid('a'), scriptId, courseId, title, status, updated_at, reasons: [], note: '', at: updated_at });
    }
  }

  function preview(view) {
    const panel = document.createElement('section');
    view.replaceChildren(panel);
    const rows = [];
    for (const script of state.scripts) {
      if (script.status === 'abandoned') continue;
      const assets = state.assets.filter(asset => asset.scriptId === script.id);
      for (const asset of assets.length ? assets : [null]) {
        const status = asset?.status || 'draft';
        rows.push({
          script, asset, id: asset?.id || script.id, course_id: script.courseId, course_title: courseName(script.courseId),
          title: asset?.title || script.topic, status: status === 'published' ? 'approved' : status,
          updated_at: asset?.updated_at || script.updated_at, duration: script.duration,
          body: script.versions.length ? scriptText(script) : ''
        });
      }
    }
    mount(panel, rows, async (action, row) => {
      if (action === 'upload') return go('upload');
      if (action === 'create') {
        Object.assign(ui.scripts, { selId: null, topicId: null, tab: 'content', ver: null });
        return go('scripts');
      }
      const { script, asset } = row;
      if (action === 'copy') {
        const copy = structuredClone(script);
        Object.assign(copy, { id: uid('sc'), topicId: null, topic: '副本－' + row.title,
          status: copy.versions.length ? 'generated' : 'frozen', updated_at: new Date().toISOString() });
        state.scripts.unshift(copy);
        toast('已複製為新草稿', 'ok');
        return rerender();
      }
      if (action === 'remove') {
        if (!confirm('確定移除「' + row.title + '」？')) return;
        state.assets = state.assets.filter(a => a !== asset);
        if (!state.assets.some(a => a.scriptId === script.id)) state.scripts = state.scripts.filter(s => s !== script);
        return rerender();
      }
      if (row.status === 'pending_review' && action !== 'edit') {
        Object.assign(ui.review, { id: asset.id, step: 1, decision: null, reasons: [], other: '' });
        return go('review:inspect');
      }
      if (action === 'edit') {
        openDlg({
          title: '編輯 Reels', sub: esc(row.course_title),
          body: `<form class="rm-editor"><label class="field"><span class="lbl">標題</span>
            <input type="text" name="title" required maxlength="100" value="${esc(row.title)}"></label>
            <button type="submit" class="btn btn-primary">儲存標題</button></form>`
        });
        document.querySelector('#dlg .rm-editor').onsubmit = event => {
          event.preventDefault();
          const title = event.target.elements.title.value.trim();
          if (!title) return;
          if (asset) asset.title = title;
          else script.topic = title;
          (asset || script).updated_at = new Date().toISOString();
          closeDlg();
          rerender();
        };
        return;
      }
      Object.assign(ui.scripts, { courseId: script.courseId, selId: script.id, tab: 'content', ver: null });
      go('scripts');
    });
  }
  window.focusFlowReels = { mount, preview, addSamples, scriptSummary, scriptFilters, scriptEmpty, bindScripts };
})();

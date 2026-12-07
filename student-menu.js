const studentMenus = Array.from(document.querySelectorAll('.student-menu'));
const studentDashboard = document.querySelector('#student-learning');
const studentPanelTemplate = document.createElement('div');
studentPanelTemplate.className = 'student-panel';
studentPanelTemplate.innerHTML = `
  <dl>
    <div><dt>平均完成進度</dt><dd class="average-progress">尚未開始</dd></div>
    <div><dt>練習題正確率</dt><dd class="practice-rate">尚未作答</dd></div>
  </dl>
  <a class="student-panel-link" href="index.html#study">查看學習紀錄 <span aria-hidden="true">→</span></a>`;
for (const menu of studentMenus) {
  const panel = studentPanelTemplate.cloneNode(true);
  if (window.focusFlowBackend) {
    const signOut = document.createElement('button');
    signOut.className = 'student-panel-link';
    signOut.type = 'button';
    signOut.textContent = '登出';
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.hidden = true;
    signOut.addEventListener('click', async () => {
      status.hidden = true;
      signOut.disabled = true;
      try {
        await window.focusFlowAuth.signOut();
      } catch (error) {
        status.textContent = error.message;
        status.hidden = false;
        signOut.disabled = false;
      }
    });
    panel.append(signOut, status);
  }
  menu.append(panel);
  panel.querySelector('.student-panel-link').addEventListener('click', () => { menu.open = false; });
  menu.addEventListener('toggle', refreshStudentMenu);
}

function currentWeek() {
  const monday = new Date();
  monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
  monday.setHours(0, 0, 0, 0);
  return monday.getTime();
}

// 舊統計把展開示範題也算進總數，沒有留下可區分來源的紀錄。
const submittedQuestionKey = 'focusflow.submittedQuestionStats';
function questionStats() {
  let data;
  try { data = JSON.parse(localStorage.getItem(submittedQuestionKey)); } catch {}
  const week = currentWeek();
  return {
    week,
    weekly: data?.week === week && Number.isInteger(data.weekly) ? data.weekly : 0,
    total: Number.isInteger(data?.total) ? data.total : 0,
    recent: Array.isArray(data?.recent) ? data.recent.slice(0, 3) : []
  };
}

function recordQuestion(text) {
  const stats = questionStats();
  stats.weekly++;
  stats.total++;
  stats.recent = [text, ...stats.recent].slice(0, 3);
  try { localStorage.setItem(submittedQuestionKey, JSON.stringify(stats)); } catch {}
  refreshStudentMenu();
}

const practiceScorePrefix = 'focusflow.practice.round.';
const unsavedScores = new Map();
function savePracticeScore(round, correct, total) {
  const key = practiceScorePrefix + round;
  const score = { correct, total };
  try {
    localStorage.setItem(key, JSON.stringify(score));
    unsavedScores.delete(key);
  } catch { unsavedScores.set(key, score); }
  refreshStudentMenu();
}

function practiceTotals() {
  const rounds = new Map(unsavedScores);
  try {
    for (const key of Object.keys(localStorage)) {
      if (!key.startsWith(practiceScorePrefix) || rounds.has(key)) continue;
      try { rounds.set(key, JSON.parse(localStorage.getItem(key))); } catch {}
    }
  } catch {}
  const sum = { correct: 0, total: 0 };
  for (const score of rounds.values()) {
    if (!Number.isInteger(score?.total) || !Number.isInteger(score.correct) ||
        score.correct < 0 || score.correct > score.total) continue;
    sum.correct += score.correct;
    sum.total += score.total;
  }
  return sum;
}

function refreshStudentMenu() {
  const openMenus = studentMenus.filter(menu => menu.open);
  const dashboardVisible = studentDashboard && !studentDashboard.hidden;
  if (!openMenus.length && !dashboardVisible) return;
  const score = practiceTotals();
  const rate = score.total ? Math.round(100 * score.correct / score.total) + '%' : '尚未作答';
  const started = courses.filter(course => !course.hiddenFromCatalog)
    .map(course => ({ course, progress: readProgress(course) }))
    .filter(entry => entry.progress).sort((a, b) => b.progress.updated - a.progress.updated)
    .map(({ course, progress }) => {
      const total = course.episodes?.length || 1;
      const completed = Array.isArray(progress.completed) ? progress.completed : [];
      const count = new Set(completed.filter(episode => Number.isInteger(episode) && episode >= 1 && episode <= total)).size;
      return { course, progress, total, count };
    });
  const average = started.length
    ? Math.round(started.reduce((sum, { count, total }) => sum + count / total, 0) / started.length * 100) + '%'
    : '尚未開始';
  for (const menu of openMenus) {
    const panel = menu.querySelector('.student-panel');
    panel.querySelector('.practice-rate').textContent = rate;
    panel.querySelector('.average-progress').textContent = average;
  }
  if (!dashboardVisible) return;

  const stats = questionStats();
  studentDashboard.querySelector('.average-progress').textContent = started.length ? average : '—';
  studentDashboard.querySelector('.started-courses').textContent = started.length
    ? '依 ' + started.length + ' 門已開始的課程計算'
    : '尚未開始課程';
  studentDashboard.querySelector('.practice-rate').textContent = score.total ? rate : '—';
  studentDashboard.querySelector('.practice-attempts').textContent = score.total
    ? '答對 ' + score.correct + '／' + score.total + ' 題'
    : '尚無練習紀錄';
  studentDashboard.querySelector('.weekly-count').textContent = stats.weekly.toLocaleString('zh-TW');
  studentDashboard.querySelector('.all-questions').textContent = stats.total.toLocaleString('zh-TW');

  const progressItems = started.map(({ course, progress, total, count }) => {
    const item = document.createElement('li');
    const title = document.createElement('h4');
    title.textContent = course.title;
    const meter = document.createElement('progress');
    meter.max = total;
    meter.value = count;
    meter.setAttribute('aria-label', course.title + '的完成進度');
    const actions = document.createElement('div');
    actions.className = 'study-course-actions';
    const detail = document.createElement('span');
    detail.textContent = '已完成 ' + count + '／' + total + ' 集';
    const link = document.createElement('a');
    link.href = 'learn.html?course=' + course.id + '&episode=' + progress.episode;
    link.textContent = (count === total ? '重看第 ' : '繼續第 ') + progress.episode + ' 集 →';
    link.setAttribute('aria-label', link.textContent + ' ' + course.title);
    actions.append(detail, link);
    item.append(title, meter, actions);
    return item;
  });
  studentDashboard.querySelector('.student-progress').replaceChildren(...progressItems);
  studentDashboard.querySelector('.study-progress-empty').hidden = Boolean(progressItems.length);

  const recentItems = (stats.recent.length ? stats.recent : ['尚無提問紀錄。']).map(text => {
    const item = document.createElement('li');
    item.textContent = text;
    return item;
  });
  studentDashboard.querySelector('.student-recent').replaceChildren(...recentItems);
}

document.addEventListener('pointerdown', event => {
  for (const menu of studentMenus) {
    if (!menu.contains(event.target)) menu.open = false;
  }
});
document.addEventListener('keydown', event => {
  if (event.key !== 'Escape') return;
  const menu = studentMenus.find(item => item.open && item.contains(event.target))
    || studentMenus.find(item => item.open);
  if (!menu) return;
  menu.open = false;
  menu.querySelector('summary').focus();
});
for (const menu of studentMenus) {
  menu.addEventListener('focusout', event => {
    if (event.relatedTarget && !menu.contains(event.relatedTarget)) menu.open = false;
  });
}
window.addEventListener('storage', refreshStudentMenu);
window.addEventListener('pageshow', refreshStudentMenu);
refreshStudentMenu();

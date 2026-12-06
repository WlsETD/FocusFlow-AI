const studentMenu = document.querySelector('.student-menu');
const studentPanel = document.createElement('div');
studentPanel.className = 'student-panel';
studentPanel.innerHTML = `
  <dl>
    <div><dt>本週提問次數</dt><dd id="weekly-count"></dd></div>
    <div><dt>平均完成進度</dt><dd id="average-progress"></dd></div>
    <div><dt>累積提問次數</dt><dd id="all-questions"></dd></div>
    <div><dt>練習題正確率</dt><dd id="practice-rate">尚無作答紀錄</dd></div>
  </dl>
  <section><h2>課程進度</h2><ul id="student-progress"></ul>
    <small>播完一集計入完成進度，依已開始的課程取平均。</small></section>
  <section><h2>最近提問</h2><ul id="student-recent"></ul>
    <small>只計入你在這個瀏覽器的「AI問答」親自送出的問題。本週從週一算起。</small></section>
  <section class="line-row"><h2>LINE 提問</h2><p>尚未串接</p></section>`;
studentMenu.append(studentPanel);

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
  if (!studentMenu.open) return;
  const stats = questionStats();
  studentPanel.querySelector('#weekly-count').textContent = stats.weekly + ' 次';
  studentPanel.querySelector('#all-questions').textContent = stats.total + ' 次';
  const score = practiceTotals();
  studentPanel.querySelector('#practice-rate').textContent = score.total
    ? Math.round(100 * score.correct / score.total) + '%（' + score.correct + '／' + score.total + '）'
    : '尚無作答紀錄';
  const recent = studentPanel.querySelector('#student-recent');
  recent.replaceChildren();
  for (const text of stats.recent.length ? stats.recent : ['尚無提問紀錄']) {
    const item = document.createElement('li');
    item.textContent = text;
    recent.append(item);
  }
  const list = studentPanel.querySelector('#student-progress');
  list.replaceChildren();
  const started = courses.map(course => ({ course, progress: readProgress(course) }))
    .filter(entry => entry.progress).sort((a, b) => b.progress.updated - a.progress.updated);
  let sum = 0;
  for (const { course, progress } of started) {
    const total = course.episodes?.length || 1;
    const count = progress.completed?.length || 0;
    sum += count / total;
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = 'learn.html?course=' + course.id + '&episode=' + progress.episode;
    link.textContent = course.title + '・繼續第 ' + progress.episode + ' 集';
    const detail = document.createElement('small');
    detail.textContent = '已完成 ' + count + '／' + total + ' 集';
    item.append(link, detail);
    list.append(item);
  }
  if (!started.length) {
    const empty = document.createElement('li');
    empty.textContent = '播放課程影片後，這裡會顯示進度。';
    list.append(empty);
  }
  studentPanel.querySelector('#average-progress').textContent =
    started.length ? Math.round(sum / started.length * 100) + '%' : '尚未開始';
}

studentMenu.addEventListener('toggle', refreshStudentMenu);
document.addEventListener('pointerdown', event => {
  if (!studentMenu.contains(event.target)) studentMenu.open = false;
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && studentMenu.open) {
    studentMenu.open = false;
    studentMenu.querySelector('summary').focus();
  }
});
studentMenu.addEventListener('focusout', event => {
  if (event.relatedTarget && !studentMenu.contains(event.relatedTarget)) studentMenu.open = false;
});
window.addEventListener('storage', refreshStudentMenu);
window.addEventListener('pageshow', refreshStudentMenu);

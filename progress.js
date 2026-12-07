// 每門課各自存放最後播放的集數，進入別門課時仍可接續。
function readProgress(course) {
  if (window.focusFlowBackend) return course.progress || null;
  try {
    const record = JSON.parse(localStorage.getItem('focusflow.progress.' + course.id));
    const total = course.episodes?.length || 1;
    if (Number.isInteger(record?.episode) && record.episode >= 1 && record.episode <= total &&
        Number.isFinite(record.updated)) return record;
  } catch { /* 瀏覽器停用儲存時仍可播放。 */ }
  return null;
}

function saveProgress(course, episode, ended = false) {
  if (window.focusFlowBackend) {
    const lesson = course.episodes?.[episode - 1];
    if (!lesson?.lessonId) return false;
    const url = '/api/v1/student/lessons/' + encodeURIComponent(lesson.lessonId) + '/progress';
    return fetch(url, {
      method: 'PUT', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ completed: ended }), keepalive: true,
    }).then(response => {
      if (!response.ok) return false;
      const completed = new Set(course.progress?.completed || []);
      if (ended) completed.add(episode);
      course.progress = { episode, updated: Date.now(), completed: [...completed] };
      return true;
    }).catch(() => false);
  }
  try {
    const completed = new Set(readProgress(course)?.completed || []);
    if (ended) completed.add(episode);
    localStorage.setItem('focusflow.progress.' + course.id,
      JSON.stringify({ episode, updated: Date.now(), completed: [...completed] }));
    return true;
  } catch {
    return false;
  }
}

// Sources are scoped to a single lesson. Each generator returns one correct choice first.
function sample(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function shuffled(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function exercise(prompt, choices, explanation) {
  return { prompt, choices: choices.map(String), explanation };
}

const practiceExamples = {
  'zD7dXqE-VVA': [
    { words: ['下載', '安裝', '官網', '網址', '官方網站', 'windows', 'mac'], make() {
      const [device, platform] = sample([['Windows 筆電', 'Windows'], ['Mac 電腦', 'macOS']]);
      return exercise('要替一台' + device + '安裝 Python，應從哪裡取得對應版本？',
        ['在 python.org 的 Downloads 選擇 ' + platform, '在 python.org 的 Events 選擇活動', '在 PyCharm 的編輯器按 Run'],
        '先到 Python 官網的 Downloads，再依作業系統選版本。');
    } },
    { words: ['print', '印出', '輸出', '顯示文字'], make() {
      const message = sample(['歡迎來上課', '我的第一支程式', 'Python 練習']);
      return exercise('執行 print("' + message + '")，輸出視窗會顯示什麼？',
        [message, 'print', '"' + message + '"'], 'print 會顯示字串內容，引號用來標示字串的起點和終點。');
    } }
  ],
  'eUNHOcw-2MA': [
    { words: ['命名', '名稱', '數字開頭', '變數取名'], make() {
      const name = sample(['score', 'age', 'price']);
      return exercise('要儲存一個數字，哪個名稱可以直接當作 Python 變數？',
        [name + '_2', '2' + name, name + ' 2'], '名稱可以包含底線和數字，但開頭不能是數字，中間也不能有空格。');
    } },
    { words: ['input', '輸入', '轉換', '整數', '資料型態'], make() {
      const n = sample([12, 15, 24, 31]);
      return exercise('使用者用 input() 輸入 ' + n + '。執行 int(輸入值) + 1，結果是多少？',
        [n + 1, n + '1', n], 'input() 先取得文字，int() 把文字轉成整數之後才做加法。');
    } }
  ],
  'onrMi-D7lvY': [
    { words: ['比較', '等於', '相等', '==', '真假', '布林'], make() {
      const n = sample([50, 80, 120, 450]);
      return exercise('price 已經是 ' + n + '。要判斷它是否等於 ' + n + '，條件應該寫成哪一個？',
        ['price == ' + n, 'price = ' + n, 'price != ' + n], '== 比較兩個值是否相等，= 指定變數的值，!= 表示不相等。');
    } },
    { words: ['縮排', '區塊', 'if', '條件成立'], make() {
      const n = sample([60, 70, 80]);
      const score = n + sample([-1, 0, 1]);
      const pass = score >= n;
      return exercise('score 是 ' + score + '。如果 print("通過") 縮排在 if score >= ' + n + ': 底下，會發生什麼事？',
        [pass ? '印出「通過」' : '略過這行 print', pass ? '略過這行 print' : '印出「通過」', '印出 score 的數值'],
        score + ' >= ' + n + ' 的結果是 ' + (pass ? 'True' : 'False') + '。縮排的指令只在條件成立時執行。');
    } },
    { words: ['elif', 'else if', '多重條件', '分支'], make() {
      const score = sample([60, 75, 80, 90]);
      const grade = score >= 80 ? '優等' : '及格';
      return exercise('分數達 80 印出「優等」，接著用 elif 判斷達 60 印出「及格」，其餘印出「補考」。分數是 ' + score + ' 時會印出什麼？',
        [grade, grade === '優等' ? '及格' : '優等', '補考'], 'if 和 elif 會依序檢查條件，只執行第一個符合的分支。');
    } }
  ],
  '8UHmhfnUIRo': [
    { words: ['索引', '編號', '第一個', '位置', '排序'], make() {
      const names = shuffled(['小文', '小安', '小芸']);
      const i = sample([0, 1, 2]);
      return exercise('students = [' + names.map(n => '"' + n + '"').join(', ') + ']。students[' + i + '] 會取出誰？',
        [names[i], ...names.filter(n => n !== names[i])], '索引從 0 開始，索引 ' + i + ' 對應第 ' + (i + 1) + ' 位。');
    } },
    { words: ['append', '新增', '附加', '最後面', '新同學'], make() {
      const n = sample([2, 3, 4, 5]);
      return exercise('名單原本有 ' + n + ' 人。執行一次 students.append("小美")，小美會排在第幾位？',
        [n + 1, n, 1], 'append() 把一個項目加到清單最後，因此她排在第 ' + (n + 1) + ' 位。');
    } }
  ],
  'uTBXt6F37_s': [
    { words: ['break', '跳出', '中斷', '結束'], make() {
      const foods = shuffled(['蛋餅', '吐司', '飯糰']);
      return exercise('依序走訪' + foods.join('、') + '。每輪先檢查，遇到' + foods[1] + '就 break，否則印出餐點。最後印出了什麼？',
        [foods[0], foods[0] + '、' + foods[2], foods.join('、')], '第二輪就遇到 break，整個迴圈結束，只有第一個餐點印了出來。');
    } },
    { words: ['continue', '跳過', '略過', '下一輪'], make() {
      const foods = shuffled(['蛋餅', '吐司', '飯糰']);
      return exercise('依序走訪' + foods.join('、') + '。遇到' + foods[1] + '就先 continue，其他餐點照常印出。結果是什麼？',
        [foods[0] + '、' + foods[2], foods[0], foods.join('、')], 'continue 只跳過當前這一輪，第三個餐點仍會被印出。');
    } },
    { words: ['range', '範圍', '數列'], make() {
      const n = sample([3, 4, 5, 6]);
      return exercise('執行 for i in range(' + n + ') 時，最後一輪的 i 是多少？',
        [n - 1, n, n + 1], 'range(' + n + ') 從 0 開始，到 ' + (n - 1) + ' 為止，不含 ' + n + '。');
    } }
  ],
  'python-drinks': [
    { words: ['總價', '單價', '乘法', 'price'], make() {
      const price = sample([35, 45, 50]), cups = sample([2, 3, 4]);
      return exercise('每杯 ' + price + ' 元，買 ' + cups + ' 杯。print(price * cups) 會印出多少？',
        [price * cups, price + cups, price], '用單價乘以杯數，總價是 ' + price * cups + ' 元。');
    } },
    { words: ['杯數', 'cups', '修改', '三杯'], make() {
      const n = sample([3, 4, 5]);
      return exercise('單價維持 50 元，訂單從兩杯改成 ' + n + ' 杯。要更新哪一行？',
        ['cups = ' + n, 'price = ' + n, 'cups = 50'], 'cups 存放杯數，price 存放單價。');
    } }
  ]
};

// Additional recall questions are constructed from the current transcript itself.
const recallTerms = {
  'zD7dXqE-VVA': ['PyCharm', '編輯器', '專案'],
  'eUNHOcw-2MA': ['round', 'type', 'float', 'str', '註解', '字串'],
  'onrMi-D7lvY': ['upper', 'else', 'not', 'and', 'or', '巢狀'],
  '8UHmhfnUIRo': ['len', 'split', 'tuple', 'extend', 'index'],
  'uTBXt6F37_s': ['迴圈', '乘積', '密碼']
};

function lessonTopics(lesson) {
  const id = lesson.youtubeId || lesson.id;
  const topics = [...(practiceExamples[id] || [])];
  const terms = recallTerms[id] || [];
  for (const term of terms) {
    const pattern = /^[a-z]+$/i.test(term) ? '\\b' + term + '\\b' : term;
    const word = new RegExp(pattern, 'i');
    const lines = (lessonTranscripts[id] || []).filter(row => word.test(row[2]));
    if (!lines.length) continue;
    topics.push({ words: [term.toLowerCase()], make() {
      const [, , line] = sample(lines);
      const excerpt = line.replace(new RegExp(pattern, 'gi'), '＿＿');
      return exercise('補上這段講解中的用詞：「' + excerpt + '」',
        [term, ...shuffled(terms.filter(t => t !== term)).slice(0, 2)], '影片中的說法是「' + line + '」。');
    } });
  }
  return topics;
}

function showPracticeChoices(options, choices, answer, onAnswer) {
  options.replaceChildren();
  for (const [index, choice] of choices.entries()) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = `(${'ABCD'[index]}) ${choice}`;
    button.onclick = () => {
      const right = choice === answer;
      for (const option of options.children) option.disabled = true;
      options.children[choices.indexOf(answer)].classList.add('correct');
      if (!right) button.classList.add('wrong');
      onAnswer(choice, right);
    };
    options.append(button);
  }
}

function practiceResult(right, answer, choices, explanation) {
  return `${right ? '答對了！' : '答錯了。'} 正確答案：(${'ABCD'[choices.indexOf(answer)]}) ${answer}。解析：${explanation}`;
}

function createMistakeBook(course, lesson, startRetry) {
  const status = document.querySelector('#practice-mistakes-status');
  const list = document.querySelector('#practice-mistakes-list');
  const retryAll = document.querySelector('#practice-retry-all');
  const account = window.focusFlowBackend
    ? window.focusFlowAuth.currentUser().then(user => user?.role === 'student' ? user.id : null).catch(() => null)
    : Promise.resolve('preview');
  const lessonId = lesson.lessonId ?? lesson.id ?? lesson.youtubeId ?? String(course.episodes?.indexOf(lesson) ?? 0);
  const storageKey = account.then(id => id && 'focusflow.practice.mistakes.' + id + '.' + course.id);

  function read(key) {
    const records = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(records) ? records.filter(item => typeof item?.prompt === 'string' && Array.isArray(item.choices) && item.choices.includes(item.correct)) : [];
  }

  async function record(question, choices, selected, correct, source = { lessonId, lessonTitle: lesson.title }) {
    try {
      const key = await storageKey;
      if (!key) return false;
      const records = read(key);
      const matches = item => item.lessonId === source.lessonId && item.prompt === question.prompt && item.correct === correct;
      const previous = records.find(matches);
      const entry = {
        lessonId: source.lessonId, lessonTitle: source.lessonTitle, prompt: question.prompt,
        choices, selected, correct, explanation: question.explanation, count: (previous?.count || 0) + 1,
      };
      localStorage.setItem(key, JSON.stringify([entry, ...records.filter(item => !matches(item))]));
      return true;
    } catch {
      return false;
    }
  }

  async function render() {
    list.replaceChildren();
    status.textContent = '正在讀取錯題…';
    retryAll.hidden = true;
    try {
      const key = await storageKey;
      if (!key) throw new Error('No student session');
      const records = read(key);
      retryAll.hidden = !records.length;
      retryAll.onclick = () => startRetry(records);
      list.replaceChildren(...records.map(entry => {
        const row = document.createElement('li');
        const details = document.createElement('details');
        const title = document.createElement('summary');
        title.textContent = entry.prompt;
        details.append(title);
        const choiceLabel = value => {
          const index = entry.choices?.indexOf(value) ?? -1;
          return index < 0 ? value : '(' + String.fromCharCode(65 + index) + ') ' + value;
        };
        for (const line of [
          [entry.lessonTitle, '答錯 ' + entry.count + ' 次'].filter(Boolean).join(' · '),
          '你的上次答案：' + choiceLabel(entry.selected),
          '正確答案：' + choiceLabel(entry.correct),
          '解析：' + entry.explanation,
        ]) {
          const paragraph = document.createElement('p');
          paragraph.textContent = line;
          details.append(paragraph);
        }
        const retryOne = document.createElement('button');
        retryOne.type = 'button';
        retryOne.className = 'choose';
        retryOne.textContent = '重作這題';
        retryOne.onclick = () => startRetry([entry]);
        details.append(retryOne);
        row.append(details);
        return row;
      }));
      status.textContent = records.length
        ? '共 ' + records.length + ' 題。錯題儲存在目前的瀏覽器。'
        : '目前沒有錯題。答錯的題目會記錄在此瀏覽器。';
    } catch {
      status.textContent = '暫時無法讀取此瀏覽器的錯題紀錄。';
    }
  }

  return { record, render };
}

function initPractice(course, lesson) {
  const lessons = course.episodes || [course];
  const courseTopics = lessons.map(item => lessonTopics(item).map(topic => ({
    ...topic, key: (item.youtubeId || item.id) + '.' + topic.words[0]
  })));
  const topics = courseTopics[lessons.indexOf(lesson)];
  const dialog = document.querySelector('#practice-dialog');
  const open = document.querySelector('#practice-open');
  const openMistakes = document.querySelector('#practice-open-mistakes');
  const quizView = document.querySelector('#practice-quiz-view');
  const mistakesView = document.querySelector('#practice-mistakes-view');
  const quiz = document.querySelector('#practice-quiz');
  const mistakes = document.querySelector('#practice-mistakes');
  const close = document.querySelector('#practice-close');
  const retry = document.querySelector('#practice-retry');
  const retryPrompt = document.querySelector('#practice-retry-prompt');
  const retryOptions = document.querySelector('#practice-retry-options');
  const retryFeedback = document.querySelector('#practice-retry-feedback');
  const retryPosition = document.querySelector('#practice-retry-position');
  const retryNext = document.querySelector('#practice-retry-next');
  const retryBack = document.querySelector('#practice-retry-back');
  const mistakeBook = createMistakeBook(course, lesson, startRetry);
  let launcher = open;
  const position = document.querySelector('#practice-position');
  const info = document.querySelector('#practice-info');
  const prompt = document.querySelector('#practice-prompt');
  const options = document.querySelector('#practice-options');
  const feedback = document.querySelector('#practice-feedback');
  const action = document.querySelector('#practice-action');
  const hasTeacherPractice = Array.isArray(lesson.practiceQuestions);
  const published = hasTeacherPractice ? lesson.practiceQuestions : [];
  open.disabled = hasTeacherPractice ? published.length === 0 : !topics.length;
  if (published.length) info.textContent = '本集共有 ' + published.length + ' 題，作答後會顯示解析。';
  quizView.disabled = open.disabled;
  if (open.disabled) info.textContent = hasTeacherPractice ? '本集暫無自我評量題目。' : '本集練習題整理中。';
  const interestKey = 'focusflow.practice.topics.' + course.id;
  let interests = {};
  function readInterests() {
    try {
      const saved = JSON.parse(localStorage.getItem(interestKey));
      if (saved && typeof saved === 'object' && !Array.isArray(saved)) interests = saved;
    } catch {}
  }
  let round, queue = [], index = 0, correct = 0;
  function showQuestion() {
    const { topic, weight } = queue[index];
    const item = topic.make();
    const answer = item.choices[item.answerIndex ?? 0];
    const choices = published.length ? item.choices : shuffled(item.choices);
    position.textContent = '第 ' + (index + 1) + '／' + queue.length + ' 題 · ' + (published.length ? '本集練習' : weight ? '依你的提問出題' : '本集重點');
    prompt.hidden = false;
    prompt.textContent = item.prompt;
    feedback.textContent = '';
    action.hidden = true;
    showPracticeChoices(options, choices, answer, (choice, right) => {
      if (right) correct++;
      savePracticeScore(round, correct, index + 1);
      feedback.textContent = practiceResult(right, answer, choices, item.explanation);
      index++;
      if (index === queue.length) feedback.textContent += ' 本回答對 ' + correct + '／' + queue.length + ' 題。';
      if (!right) {
        const renderedFeedback = feedback.textContent;
        void mistakeBook.record(item, choices, choice, answer).then(saved => {
          if (!mistakes.hidden) void mistakeBook.render();
          if (feedback.textContent === renderedFeedback) {
            feedback.textContent += saved ? ' 已加入錯題本。' : ' 此次錯題無法儲存。';
          }
        });
      }
      action.textContent = index < queue.length ? '下一題' : '再練一回';
      action.hidden = false;
      action.focus();
    });
    prompt.focus({ preventScroll: true });
  }
  action.onclick = () => {
    if (index >= queue.length) {
      readInterests();
      queue = published.length ? shuffled(published).map(item => ({ topic: { make: () => item } }))
        : shuffled(topics).map(topic => ({ topic,
        weight: interests[topic.key] || 0
      })).sort((a, b) => b.weight - a.weight).slice(0, 2);
      round = Array.from(crypto.getRandomValues(new Uint32Array(3))).join('-');
      index = 0;
      correct = 0;
    }
    showQuestion();
  };
  function startRetry(entries) {
    let correct = 0;
    quiz.hidden = true;
    mistakes.hidden = true;
    retry.hidden = false;

    function showRetryQuestion(index) {
      const entry = entries[index];
      const choices = shuffled(entry.choices);
      retryPosition.textContent = '第 ' + (index + 1) + '／' + entries.length + ' 題';
      retryPrompt.textContent = entry.prompt;
      retryFeedback.textContent = '';
      retryNext.hidden = true;
      retryBack.textContent = '返回錯題本';
      showPracticeChoices(retryOptions, choices, entry.correct, (choice, right) => {
        if (right) correct++;
        retryFeedback.textContent = practiceResult(right, entry.correct, choices, entry.explanation);
        if (!right) {
          const answeredQuestion = retryOptions.firstElementChild;
          void mistakeBook.record(entry, choices, choice, entry.correct, entry).then(saved => {
            if (!saved && !retry.hidden && retryOptions.firstElementChild === answeredQuestion) {
              retryFeedback.textContent += ' 此次錯題無法儲存。';
            }
            if (retry.hidden && !mistakes.hidden) void mistakeBook.render();
          });
        }
        if (index + 1 < entries.length) {
          retryNext.hidden = false;
          retryNext.onclick = () => showRetryQuestion(index + 1);
          retryNext.focus();
        } else {
          retryFeedback.textContent += ' 本回重作答對 ' + correct + '／' + entries.length + ' 題。';
          retryBack.textContent = '完成並返回錯題本';
          retryBack.focus();
        }
      });
      dialog.scrollTop = 0;
      retryPrompt.focus();
    }

    showRetryQuestion(0);
  }
  retryBack.onclick = () => showView(true);

  function showView(showMistakes) {
    retry.hidden = true;
    quiz.hidden = showMistakes;
    mistakes.hidden = !showMistakes;
    quizView.setAttribute('aria-pressed', String(!showMistakes));
    mistakesView.setAttribute('aria-pressed', String(showMistakes));
    dialog.scrollTop = 0;
    if (showMistakes) {
      void mistakeBook.render();
      document.querySelector('#practice-mistakes-title').focus();
    } else if (!queue.length) action.click();
    else if (action.hidden) prompt.focus();
    else action.focus();
  }
  open.onclick = () => {
    launcher = open;
    if (index >= queue.length) queue = [];
    dialog.showModal();
    showView(false);
  };
  openMistakes.onclick = () => {
    launcher = openMistakes;
    dialog.showModal();
    showView(true);
  };
  quizView.onclick = () => showView(false);
  mistakesView.onclick = () => showView(true);
  close.onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    open.textContent = queue.length && index < queue.length ? '繼續練習' : '開始練習';
    launcher.focus();
  });
  return { noteQuestion(text) {
    readInterests();
    const query = text.normalize('NFKC').toLowerCase();
    for (const topic of courseTopics.flat()) {
      const matches = topic.words.some(word => /^[a-z ]+$/.test(word)
        ? new RegExp('\\b' + word + '\\b').test(query)
        : query.includes(word));
      if (matches) interests[topic.key] = (interests[topic.key] || 0) + 1;
    }
    try { localStorage.setItem(interestKey, JSON.stringify(interests)); } catch {}
  } };
}

import { MAX, MIXED, READING, IDIOM, isIdiom, filterBank, selectQuestions, challengeQuestions, grade, better } from './logic.js';

const app = document.getElementById('app');
const storageKey = 'kanji-drill-pages:v1';
const labels = { [MIXED]: '漢字・四字熟語の読み', [READING]: '漢字・熟語の読み', [IDIOM]: '四字熟語の読み' };
const orderLabels = { normal: '順番に出題', random: 'ランダム出題', manual: '自分で問題を選ぶ' };
const groups = new Map();
let bank = [];
let activeQuiz = false;
let stopClock = () => {};
let storageOK = true;
let records = loadRecords();

function node(tag, text, attrs = {}, children = []) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  Object.entries(attrs).forEach(([key, value]) => el.setAttribute(key, value));
  el.append(...children);
  return el;
}
function btn(label, action, classes = 'button') {
  const b = node('button', label, { type: 'button', class: classes });
  b.addEventListener('click', action);
  return b;
}
function heading(title, ...content) {
  stopClock();
  stopClock = () => {};
  activeQuiz = false;
  const h = node('h1', title, { class: 'page-heading', tabindex: '-1' });
  app.replaceChildren(h, ...content);
  h.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}
function panel(...content) { return node('section', null, { class: 'panel' }, content); }
function back(label, action) { return btn('← ' + label, action, 'navlink'); }
function select(id, options, initial) {
  const el = node('select', null, { id });
  for (const [value, label] of options) el.append(node('option', label, { value }));
  if (initial !== undefined) el.value = initial;
  return el;
}
function field(label, control) { return node('label', label, { for: control.id }, [control]); }
function titleFor(group) {
  if (group === 'advanced') return '上級・難読チャレンジ';
  if (group === 'all') return '全学年・全ジャンル';
  if (group === 'all-v2') return '全学年ミックス';
  return groups.get(group) || (group === 'random' ? 'ランダム特訓' : '全学年・全ジャンル');
}
function time(ms) {
  const seconds = Math.floor(ms / 1000);
  return Math.floor(seconds / 60) + '分' + String(seconds % 60).padStart(2, '0') + '.' + Math.floor(ms / 100 % 10) + '秒';
}
function loadRecords() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
    const valid = r => r && typeof r.title === 'string' && Number.isInteger(r.score) && Number.isInteger(r.total) &&
      r.total > 0 && r.score >= 0 && r.score <= r.total && Number.isFinite(r.ms) && r.ms >= 0 && Number.isFinite(r.at);
    return {
      history: Array.isArray(saved.history) ? saved.history.filter(valid).slice(0, 100) : [],
      best: Object.fromEntries(Object.entries(saved.best || {}).filter(([k, r]) => /^(all|all-v2|advanced|idiom|grade[1-6])$/.test(k) && valid(r))),
    };
  } catch {
    storageOK = false;
    return { history: [], best: {} };
  }
}
function saveRecord(record, course) {
  records.history = [record, ...records.history].slice(0, 100);
  const newBest = course && better(record, records.best[course]);
  if (newBest) records.best[course] = record;
  try {
    localStorage.setItem(storageKey, JSON.stringify(records));
    storageOK = true;
  } catch { storageOK = false; }
  return Boolean(newBest);
}
function home() {
  if (!bank.length) return;
  const grid = node('div', null, { class: 'grade-grid' });
  for (const [group, title] of [...groups, ['all', titleFor('all')], ['random', titleFor('random')]]) {
    const count = filterBank(bank, group, MIXED).length;
    grid.append(node('article', null, { class: 'panel mode-card' }, [
      node('h2', title), node('p', group === 'all' ? '難しめ・全レベルを選べます' : count + '問から選択'), btn('問題を選ぶ', () => setup(group)),
    ]));
  }
  heading('ドリルを選ぼう', node('p', '学年やジャンルを選んで、好きな問題に挑戦しよう。'),
    node('section', null, { class: 'panel rank-entry' }, [
      node('div', null, {}, [node('h2', '30問チャレンジ'), node('p', '正解数とタイムで自己ベストに挑戦。記録はこのブラウザだけに保存。')]),
      btn('チャレンジを選ぶ', challengeSetup),
    ]), node('h2', '学習モード'), grid);
}
function setup(group, previous = {}) {
  const difficulty = group === 'all' ? select('difficulty', [
    ['hard', '難しめ（小学4〜6年・四字熟語）'], ['all', '全レベル（小学1〜6年・四字熟語）'],
  ], previous.difficulty || 'hard') : null;
  const kind = select('kind', []);
  function refreshKinds(preferred) {
    const available = [MIXED, READING, IDIOM].filter(k => group !== 'idiom' || k === IDIOM)
      .map(k => [k, filterBank(bank, group, k, difficulty?.value).length]).filter(([, n]) => n);
    kind.replaceChildren(...available.map(([k, n]) => node('option', labels[k] + '（' + n + '問）', { value: k })));
    if (available.some(([k]) => k === preferred)) kind.value = preferred;
  }
  refreshKinds(previous.kind);
  difficulty?.addEventListener('change', () => refreshKinds(kind.value));
  const order = select('order', Object.entries(orderLabels), previous.order || (['all', 'random'].includes(group) ? 'random' : 'normal'));
  const count = select('count', [...[5, 10, 15, 20, 30, 50].map(n => [n, n + '問']), ['all', '最大100問']], previous.count || '5');
  const form = node('form', null, { class: 'panel pages-setup' });
  const refresh = () => { count.disabled = order.value === 'manual'; };
  order.addEventListener('change', refresh);
  refresh();
  form.append(...(difficulty ? [field('難易度', difficulty)] : []), field('出題形式', kind), field('出題方法', order), field('問題数', count),
    node('p', '問題が少ない場合は登録されている分だけ出題します。', { class: 'muted' }),
    node('button', '次へ', { type: 'submit', class: 'button wide' }));
  form.addEventListener('submit', e => {
    e.preventDefault();
    const settings = { group, kind: kind.value, order: order.value, count: count.value, difficulty: difficulty?.value };
    if (settings.order === 'manual') picker(settings);
    else quiz(selectQuestions(bank, settings), titleFor(group) + (settings.difficulty === 'hard' ? ' ／ 難しめ' : '') + ' ／ ' + labels[kind.value], () => setup(group, settings));
  });
  heading(titleFor(group), back('ドリル一覧', home), form);
}
function picker(settings) {
  const form = node('form', null, { class: 'panel' });
  const list = node('div', null, { class: 'pages-pick' });
  const status = node('p', '0問を選択中', { role: 'status' });
  const submit = node('button', '選んだ問題をはじめる', { type: 'submit', class: 'button wide', disabled: '' });
  const ids = new Set();
  for (const q of filterBank(bank, settings.group, settings.kind, settings.difficulty)) {
    const input = node('input', null, { type: 'checkbox', value: q.id });
    input.addEventListener('change', () => {
      if (!input.checked) ids.delete(q.id);
      else if (ids.size < MAX) ids.add(q.id);
      else {
        input.checked = false;
        status.textContent = '選べるのは100問までです。';
        return;
      }
      status.textContent = ids.size + '問を選択中';
      submit.disabled = !ids.size;
    });
    list.append(node('label', null, {}, [input, node('span', q.prompt)]));
  }
  form.append(status, list, submit);
  form.addEventListener('submit', e => {
    e.preventDefault();
    quiz(selectQuestions(bank, settings, ids), titleFor(settings.group) + (settings.difficulty === 'hard' ? ' ／ 難しめ' : '') + ' ／ 問題指定', () => picker(settings));
  });
  heading('出題する問題を選ぶ', back('出題設定', () => setup(settings.group, settings)),
    node('p', '1〜100問を選べます。ここでは正解を表示しません。'), form);
}
function challengeSetup() {
  const courses = new Map([['advanced', titleFor('advanced')], ['all-v2', titleFor('all-v2')], ...groups]);
  const course = select('course', courses, 'advanced');
  const form = node('form', null, { class: 'panel pages-setup' }, [
    field('コース', course),
    node('button', '30問スタート', { type: 'submit', class: 'button wide' }),
  ]);
  form.addEventListener('submit', e => {
    e.preventDefault();
    const id = course.value;
    const qs = challengeQuestions(bank, id);
    if (qs.length !== 30) {
      heading('問題が足りません', back('コース選択', challengeSetup));
      return;
    }
    quiz(qs, titleFor(id) + ' ／ 30問チャレンジ', challengeSetup, id);
  });
  heading('30問チャレンジ', back('ドリル一覧', home),
    node('p', '上級は難読語・四字熟語、全学年ミックスは各学年から5問ずつ。問題と順番はコースごとに固定です。正解数が同じ場合は、タイムの短い方がベストです。'), form);
}
function keyboard() {
  const el = node('details', null, { id: 'romaji-keyboard', hidden: '' }, [node('summary', '画面の英字キーボード')]);
  const keys = node('div', null, { class: 'romaji-keys' });
  for (const row of ['qwertyuiop', 'asdfghjkl', 'zxcvbnm']) {
    keys.append(node('div', null, { class: 'romaji-key-row' },
      [...row].map(k => node('button', k.toUpperCase(), { type: 'button', 'data-key': k }))));
  }
  keys.append(node('div', null, { class: 'romaji-key-row romaji-special' },
    [["'", "'"], ['-', '-'], ['Backspace', '1文字削除'], ['Delete', '全消去'], ['Enter', '次へ']].map(([k, label]) =>
      node('button', label, { type: 'button', 'data-key': k }))));
  el.append(keys);
  return el;
}
function canLeave() {
  return !activeQuiz || window.confirm('まだ採点していません。今回の回答を破棄しますか？');
}
function quiz(questions, title, returnTo, course = null) {
  if (!questions.length) {
    heading('出題できる問題がありません', back('設定に戻る', returnTo));
    return;
  }
  const form = node('form', null, { id: 'quiz-form' });
  questions.forEach((q, i) => {
    const value = node('span', null, { id: 'value-' + i }, [
      node('span', 'ここを選んでローマ字入力', { class: 'romaji-placeholder' }), node('span', '', { class: 'romaji-kana' }),
      node('span', '', { class: 'romaji-pending' }),
    ]);
    form.append(node('div', null, { class: 'panel question romaji-field' }, [
      node('div', null, { id: 'question-' + i, class: 'romaji-label' }, [
        node('span', '第' + (i + 1) + '問', { class: 'number' }), node('strong', q.prompt),
      ]), node('input', null, { type: 'hidden', name: 'answer', value: '' }),
      node('button', null, { type: 'button', class: 'romaji-answer', 'aria-labelledby': 'question-' + i + ' value-' + i, 'aria-describedby': 'romaji-status' }, [value]),
    ]));
  });
  form.append(node('button', '採点する', { id: 'quiz-submit', type: 'submit', class: 'button wide', disabled: '' }));
  const tools = node('aside', null, { class: 'romaji-tools pages-quiztools' }, [
    node('p', '', { id: 'romaji-status', role: 'status' }), keyboard(),
  ]);
  const guide = node('details', null, { class: 'panel pages-guide' }, [
    node('summary', '入力方法'), node('p', 'PCは半角英数でローマ字入力。Enterで次の問題、Backspaceで1文字削除、Deleteで全消去。最後の n は「ん」に確定します。スマートフォンでは画面下の英字キーボードを使えます。'),
  ]);
  const clock = node('output', '', { class: 'pages-score', 'aria-label': '経過時間', 'aria-live': 'off' });
  heading(title, back('設定に戻る', () => { if (canLeave()) returnTo(); }),
    node('p', '全' + questions.length + '問。【 】の中の読みを答えましょう。'), ...(course ? [panel(node('strong', '経過時間：'), clock)] : []),
    guide, form, tools);
  const started = performance.now();
  activeQuiz = true;
  if (course) {
    clock.textContent = time(0);
    const timer = setInterval(() => { clock.textContent = time(performance.now() - started); }, 250);
    stopClock = () => clearInterval(timer);
  }
  window.initRomaji();
  form.addEventListener('submit', e => {
    if (e.defaultPrevented) return;
    e.preventDefault();
    const inputs = new FormData(form).getAll('answer');
    const graded = grade(questions, inputs);
    const rec = {
      title, score: graded.filter(q => q.correct).length, total: graded.length,
      ms: Math.round(performance.now() - started), at: Date.now(),
    };
    const best = saveRecord(rec, course);
    heading('採点結果', panel(node('h2', rec.score + ' / ' + rec.total + '問 正解', { class: 'pages-score' }),
      node('p', '所要時間：' + time(rec.ms) + (best ? '　自己ベスト更新！' : '')),
      ...(!storageOK ? [node('p', 'ブラウザの設定により履歴を保存できません。', { role: 'status' })] : []),
      btn('正解と回答を見る', () => resultDetails(rec, graded, returnTo))),
      btn('ドリル一覧へ', home, 'button secondary'));
  });
}
function resultDetails(rec, items, returnTo) {
  const review = items.filter(q => !q.correct).map(q => q.question);
  heading('答え合わせ', node('p', rec.score + ' / ' + rec.total + '問 正解'),
    ...items.map(({ question, correct, input }, i) => panel(node('h2', '第' + (i + 1) + '問：' + question.prompt),
      node('p', (correct ? '正解' : '不正解') + '　あなたの回答：' + (input || '未回答'), { class: correct ? 'correct' : 'wrong' }),
      node('p', '正解：' + question.answers.join('／')))),
    node('div', null, { class: 'actions' }, [
      ...(review.length ? [btn('間違えた問題をやり直す', () => quiz(review, '間違えた問題の復習', home))] : []),
      btn('出題設定へ', returnTo, 'button secondary'), btn('ドリル一覧へ', home, 'button secondary'),
    ]));
}
function showHistory() {
  const format = new Intl.DateTimeFormat('ja-JP', { dateStyle: 'short', timeStyle: 'short' });
  const item = (r, title) => node('li', null, { class: 'pages-record' }, [
    node('strong', title), node('small', r.score + ' / ' + r.total + '問 ｜ ' + time(r.ms) + ' ｜ ' + format.format(r.at)),
  ]);
  const best = Object.entries(records.best).map(([course, r]) => item(r, course === 'all' ? '全学年・全ジャンル（旧コース）' : titleFor(course)));
  const recent = records.history.map(r => item(r, r.title));
  heading('学習履歴', back('ドリル一覧', home), node('p', 'このブラウザにだけ保存されます。'),
    ...(!storageOK ? [node('p', '履歴を永続保存できない状態です。', { role: 'status' })] : []),
    panel(node('h2', '30問チャレンジの自己ベスト'), best.length ? node('ul', null, {}, best) : node('p', 'チャレンジの記録はまだありません。')),
    panel(node('h2', '最近の成績（最大100件）'), recent.length ? node('ol', null, {}, recent) : node('p', '学習記録はまだありません。')));
}
document.getElementById('home').addEventListener('click', () => { if (canLeave()) home(); });
document.getElementById('history').addEventListener('click', () => { if (canLeave()) showHistory(); });

try {
  const response = await fetch('./questions.json');
  if (!response.ok) throw new Error('question bank: ' + response.status);
  bank = await response.json();
  if (!Array.isArray(bank) || !bank.length) throw new Error('empty question bank');
  for (const q of bank) if (q.group !== 'advanced') groups.set(q.group, q.title);
  home();
} catch {
  heading('問題を読み込めませんでした', node('p', 'Webサーバー経由で開いていることと、questions.json が同じフォルダーにあることを確認してください。'),
    btn('もう一度読み込む', () => location.reload()));
}

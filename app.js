const tg = window.Telegram?.WebApp;
const state = {
  tree: [],
  flat: [],
  nodeBySlug: new Map(),
  currentSlug: null,
  allQuestions: [],
  questions: [],
  currentQuestion: null,
  answered: false,
  stats: { correct: 0, total: 0 },
  selectedTopics: new Set(),
  appliedTopics: [],
};

function getStartParam() {
  const fromTg = tg?.initDataUnsafe?.start_param;
  if (fromTg) return String(fromTg);
  const url = new URL(window.location.href);
  const qp = url.searchParams.get('startapp') || url.searchParams.get('tgWebAppStartParam') || url.searchParams.get('page') || '';
  if (qp) return qp;
  // Support direct deep links like /mcp/index.md or /mcp/index
  const p = decodeURIComponent(url.pathname || '/').replace(/^\/+|\/+$/g, '');
  if (!p || p === 'index.html') return '';
  return p.endsWith('.md') ? p.slice(0, -3) : p;
}

function showToast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => el.classList.remove('show'), 2200);
}

function setBadge(text, kind) {
  const el = document.getElementById('userBadge');
  el.textContent = text;
  el.className = 'badge' + (kind ? ` ${kind}` : '');
}

async function fetchJson(path) {
  const res = await fetch(path, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Не удалось загрузить ${path} (${res.status})`);
  return res.json();
}

async function fetchText(path) {
  const res = await fetch(path, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Не удалось загрузить ${path} (${res.status})`);
  return res.text();
}

function collectDescendantSlugs(node) {
  const slugs = [];
  function walk(n) {
    if (!n?.slug) return;
    slugs.push(n.slug);
    for (const child of n.children || []) walk(child);
  }
  walk(node);
  return slugs;
}

function findNode(nodes, slug) {
  for (const node of nodes) {
    if (node.slug === slug) return node;
    if (node.children?.length) {
      const found = findNode(node.children, slug);
      if (found) return found;
    }
  }
  return null;
}

function flattenTree(nodes, out = [], depth = 0, parentSlug = null) {
  for (const node of nodes) {
    const item = { ...node, depth, parentSlug };
    out.push(item);
    state.nodeBySlug.set(node.slug, item);
    if (node.children?.length) flattenTree(node.children, out, depth + 1, node.slug);
  }
  return out;
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderTree(nodes, container) {
  container.innerHTML = '';
  const root = document.createElement('div');
  root.className = 'tree-root';
  for (const node of nodes) {
    root.appendChild(renderTreeNode(node));
  }
  container.appendChild(root);
}

function renderTreeNode(node) {
  const wrapper = document.createElement('div');
  wrapper.className = 'tree-item';

  const row = document.createElement('div');
  row.className = 'tree-row';
  row.dataset.slug = node.slug;

  const hasChildren = Array.isArray(node.children) && node.children.length > 0;
  const toggle = document.createElement('button');
  toggle.className = 'tree-toggle' + (hasChildren ? '' : ' placeholder');
  toggle.type = 'button';
  toggle.textContent = hasChildren ? '▸' : '•';
  if (!hasChildren) toggle.disabled = true;

  const label = document.createElement('div');
  label.className = 'tree-label';
  label.textContent = node.title;

  row.append(toggle, label);
  wrapper.appendChild(row);

  let childrenEl = null;
  if (hasChildren) {
    childrenEl = document.createElement('div');
    childrenEl.className = 'tree-children collapsed';
    for (const child of node.children) childrenEl.appendChild(renderTreeNode(child));
    wrapper.appendChild(childrenEl);

    toggle.addEventListener('click', (e) => {
      e.stopPropagation();
      const collapsed = childrenEl.classList.toggle('collapsed');
      toggle.textContent = collapsed ? '▸' : '▾';
    });
  }

  row.addEventListener('click', async () => {
    if (hasChildren && childrenEl) {
      childrenEl.classList.remove('collapsed');
      toggle.textContent = '▾';
    }
    await openPage(node.slug);
  });

  return wrapper;
}

function setActiveTreeRow(slug) {
  document.querySelectorAll('.tree-row.active').forEach((el) => el.classList.remove('active'));
  const row = document.querySelector(`.tree-row[data-slug="${CSS.escape(slug)}"]`);
  if (row) row.classList.add('active');
}

function expandAncestors(slug) {
  let current = state.nodeBySlug.get(slug);
  while (current && current.parentSlug) {
    const parentRow = document.querySelector(`.tree-row[data-slug="${CSS.escape(current.parentSlug)}"]`);
    if (parentRow) {
      const item = parentRow.closest('.tree-item');
      const children = item?.querySelector(':scope > .tree-children');
      const toggle = parentRow.querySelector('.tree-toggle');
      if (children) children.classList.remove('collapsed');
      if (toggle && !toggle.classList.contains('placeholder')) toggle.textContent = '▾';
    }
    current = state.nodeBySlug.get(current.parentSlug);
  }
}

function breadcrumbFor(slug) {
  const parts = [];
  let cur = state.nodeBySlug.get(slug);
  while (cur) {
    parts.unshift(cur.title);
    cur = cur.parentSlug ? state.nodeBySlug.get(cur.parentSlug) : null;
  }
  return parts.join(' / ');
}

async function openPage(slug) {
  try {
    const node = state.nodeBySlug.get(slug) || findNode(state.tree, slug);
    if (!node) throw new Error('Тема не найдена');
    state.currentSlug = slug;
    expandAncestors(slug);
    setActiveTreeRow(slug);
    document.getElementById('breadcrumb').textContent = breadcrumbFor(slug) || node.title;

    let markdown = '';
    if (node.file) {
      markdown = await fetchText(`/content/${node.file}`);
    }

    const contentEl = document.getElementById('content');
    const html = window.marked ? window.marked.parse(markdown || '') : `<pre>${escapeHtml(markdown || '')}</pre>`;
    contentEl.innerHTML = html || '<p class="muted">Пустая страница.</p>';
  } catch (err) {
    showToast(err.message);
  }
}

function switchTab(name) {
  document.querySelectorAll('.tab').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === name));
  document.querySelectorAll('.tab-panel').forEach((panel) => panel.classList.toggle('active', panel.id === `tab-${name}`));
}

function collectNodeSlugs(node) {
  const out = [];
  function walk(n) {
    if (!n?.slug) return;
    out.push(n.slug);
    for (const c of n.children || []) walk(c);
  }
  walk(node);
  return out;
}

function setTopicsSelected(slugs, selected) {
  for (const slug of slugs) {
    if (selected) state.selectedTopics.add(slug);
    else state.selectedTopics.delete(slug);
  }
}

function renderTopicPicker(nodes, container, depth = 0) {
  for (const node of nodes) {
    const row = document.createElement('div');
    row.className = `topic-check depth-${Math.min(depth, 4)}`;

    const label = document.createElement('label');
    label.className = 'topic-check-label';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.value = node.slug;
    cb.checked = state.selectedTopics.has(node.slug);
    cb.addEventListener('change', () => {
      if (cb.checked) state.selectedTopics.add(node.slug);
      else state.selectedTopics.delete(node.slug);
    });
    const span = document.createElement('span');
    span.textContent = node.title;
    label.append(cb, span);
    row.appendChild(label);

    if (node.children?.length) {
      const actions = document.createElement('div');
      actions.className = 'topic-check-actions';

      const selectAllBtn = document.createElement('button');
      selectAllBtn.type = 'button';
      selectAllBtn.className = 'btn ghost btn-mini';
      selectAllBtn.textContent = 'Выбрать все';
      selectAllBtn.title = 'Выбрать эту тему и все дочерние';
      selectAllBtn.addEventListener('click', () => {
        setTopicsSelected(collectNodeSlugs(node), true);
        syncTopicPickerChecks(container);
      });

      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'btn ghost btn-mini';
      clearBtn.textContent = 'Снять';
      clearBtn.title = 'Снять выбор с этой темы и дочерних';
      clearBtn.addEventListener('click', () => {
        setTopicsSelected(collectNodeSlugs(node), false);
        syncTopicPickerChecks(container);
      });

      actions.append(selectAllBtn, clearBtn);
      row.appendChild(actions);
    }

    container.appendChild(row);
    if (node.children?.length) renderTopicPicker(node.children, container, depth + 1);
  }
}

function syncTopicPickerChecks(container) {
  container.querySelectorAll('input[type="checkbox"][value]').forEach((cb) => {
    cb.checked = state.selectedTopics.has(cb.value);
  });
}

function updateStats() {
  document.getElementById('statCorrect').textContent = String(state.stats.correct);
  document.getElementById('statTotal').textContent = String(state.stats.total);
  localStorage.setItem('quizStats', JSON.stringify(state.stats));
}

function loadStats() {
  try {
    const raw = localStorage.getItem('quizStats');
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Number.isFinite(parsed.correct) && Number.isFinite(parsed.total)) {
      state.stats = { correct: parsed.correct, total: parsed.total };
    }
  } catch {}
}

function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

async function loadQuestions() {
  if (state.allQuestions.length === 0) {
    state.allQuestions = await fetchJson('/questions/questions.json');
  }

  let questions = Array.isArray(state.allQuestions) ? state.allQuestions.slice() : [];
  if (state.appliedTopics.length > 0) {
    const allowed = new Set();
    for (const slug of state.appliedTopics) {
      const node = state.nodeBySlug.get(slug) || findNode(state.tree, slug);
      const slugs = node ? collectDescendantSlugs(node) : [slug];
      for (const s of slugs) allowed.add(s);
    }
    questions = questions.filter((q) => Array.isArray(q.topics) && q.topics.some((t) => allowed.has(t)));
  }

  state.questions = questions;
  state.currentQuestion = null;
  state.answered = false;
  const scope = document.getElementById('quizScope');
  if (state.appliedTopics.length === 0) {
    scope.textContent = 'Темы: все';
  } else {
    const names = state.appliedTopics.map((s) => state.nodeBySlug.get(s)?.title || s);
    scope.textContent = `Темы: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` и ещё ${names.length - 3}` : ''}`;
  }
  renderNextQuestion();
}

function pickNextQuestion() {
  if (state.questions.length === 0) return null;
  if (state.questions.length === 1) return state.questions[0];
  // avoid immediate repeat when possible
  let candidate = null;
  for (let i = 0; i < 6; i++) {
    candidate = state.questions[Math.floor(Math.random() * state.questions.length)];
    if (!state.currentQuestion || candidate.id !== state.currentQuestion.id) return candidate;
  }
  return candidate;
}

function renderNextQuestion() {
  const body = document.getElementById('quizBody');
  state.answered = false;
  state.currentQuestion = pickNextQuestion();

  if (!state.currentQuestion) {
    body.innerHTML = '<p class="muted">Для выбранных тем вопросов нет. Выберите другие темы или добавьте вопросы в <code>questions/questions.json</code>.</p>';
    return;
  }

  const q = state.currentQuestion;
  const options = Array.isArray(q.options) ? q.options : [];
  body.innerHTML = `
    <div class="question">${escapeHtml(q.question || '')}</div>
    <div class="options">
      ${options.map((opt, i) => `<button class="option" data-index="${i}">${escapeHtml(opt)}</button>`).join('')}
    </div>
    <div id="result" class="result" style="display:none"></div>
    <div class="next-row" id="nextRow" style="display:none">
      <button id="nextBtn" class="btn">Следующий вопрос</button>
    </div>
  `;

  body.querySelectorAll('.option').forEach((btn) => {
    btn.addEventListener('click', () => onAnswer(Number(btn.dataset.index)));
  });
}

function onAnswer(index) {
  if (state.answered || !state.currentQuestion) return;
  state.answered = true;
  const q = state.currentQuestion;
  const correct = Number(q.correctIndex);
  const isCorrect = index === correct;

  state.stats.total += 1;
  if (isCorrect) state.stats.correct += 1;
  updateStats();

  const buttons = Array.from(document.querySelectorAll('.option'));
  buttons.forEach((btn, i) => {
    btn.disabled = true;
    if (i === correct) btn.classList.add('correct');
    if (i === index && !isCorrect) btn.classList.add('wrong');
  });

  const result = document.getElementById('result');
  result.style.display = 'block';
  result.className = `result ${isCorrect ? 'good' : 'bad'}`;
  const explanation = q.explanation ? `<div class="explanation">${escapeHtml(q.explanation)}</div>` : '';
  result.innerHTML = `<strong>${isCorrect ? 'Верно.' : 'Неверно.'}</strong>${explanation}`;

  const nextRow = document.getElementById('nextRow');
  nextRow.style.display = 'flex';
  document.getElementById('nextBtn').addEventListener('click', renderNextQuestion);
}

async function init() {
  try {
    if (tg) {
      tg.ready();
      tg.expand();
    }

    loadStats();
    updateStats();

    document.querySelectorAll('.tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    document.getElementById('resetStatsBtn').addEventListener('click', () => {
      state.stats = { correct: 0, total: 0 };
      updateStats();
      showToast('Статистика сброшена');
    });

    document.getElementById('applyTopicsBtn').addEventListener('click', async () => {
      state.appliedTopics = Array.from(state.selectedTopics);
      try {
        await loadQuestions();
        showToast('Темы применены');
      } catch (err) {
        showToast(err.message);
      }
    });

    document.getElementById('selectAllTopicsBtn').addEventListener('click', async () => {
      state.selectedTopics = new Set(state.flat.map((n) => n.slug));
      syncTopicPickerChecks(document.getElementById('topicPicker'));
      state.appliedTopics = Array.from(state.selectedTopics);
      try {
        await loadQuestions();
        showToast('Выбраны все темы');
      } catch (err) {
        showToast(err.message);
      }
    });

    document.getElementById('clearTopicsBtn').addEventListener('click', async () => {
      state.selectedTopics.clear();
      syncTopicPickerChecks(document.getElementById('topicPicker'));
      state.appliedTopics = [];
      try {
        await loadQuestions();
        showToast('Выбор тем сброшен (используются все вопросы)');
      } catch (err) {
        showToast(err.message);
      }
    });

    setBadge('Статический режим', 'ok');

    // Load content tree
    state.tree = await fetchJson('/content/index.json');
    state.flat = flattenTree(state.tree);

    renderTree(state.tree, document.getElementById('tree'));

    const picker = document.getElementById('topicPicker');
    picker.innerHTML = '';
    renderTopicPicker(state.tree, picker);

    // Deep link
    const startParam = getStartParam();
    if (startParam && state.nodeBySlug.has(startParam)) {
      await openPage(startParam);
    } else if (state.flat.length > 0) {
      const first = state.flat.find((n) => n.file) || state.flat[0];
      if (first) await openPage(first.slug);
    }

    await loadQuestions();
  } catch (err) {
    console.error(err);
    setBadge('Ошибка доступа', 'err');
    document.getElementById('tree').innerHTML = `<p class="muted">${escapeHtml(err.message)}</p>`;
    document.getElementById('topicPicker').innerHTML = `<p class="muted">${escapeHtml(err.message)}</p>`;
    document.getElementById('quizBody').innerHTML = `<p class="muted">${escapeHtml(err.message)}</p>`;
  }
}

init();

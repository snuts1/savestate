// app.js — SaveState application

// ---- State ----

const QUADRANT_LABELS = { 1: 'Do First', 2: 'Schedule', 3: 'Delegate', 4: 'Eliminate' };

const state = {
  domains: [],       // { id, name, createdAt }
  tasks: [],         // { id, domainId, title, quadrant, deadline, details, createdAt, completedAt }
  currentDomainId: null,
  view: 'domain', // 'domain' | 'archive' | 'summary'
  modal: {
    editingDomainId: null,
    editingTaskId: null,
    defaultQuadrant: null,
    promotingBinId: null,
  },
};

// ---- Utilities ----

function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function formatDeadline(dateStr) {
  // dateStr is YYYY-MM-DD
  const d = new Date(dateStr + 'T00:00:00');
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((d - today) / 86400000);

  if (diffDays < 0)  return { text: 'Overdue', cls: 'overdue' };
  if (diffDays === 0) return { text: 'Today',   cls: 'soon' };
  if (diffDays === 1) return { text: 'Tomorrow', cls: 'soon' };
  if (diffDays <= 5) return { text: `${diffDays}d`, cls: 'soon' };

  return {
    text: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    cls: '',
  };
}

function daysSince(ts) {
  const days = Math.floor((Date.now() - ts) / 86400000);
  if (days === 0) return 'today';
  if (days === 1) return '1 day ago';
  return `${days} days ago`;
}

function getBinItems() {
  return state.tasks
    .filter(t => t.domainId === null && !t.completedAt)
    .sort((a, b) => a.createdAt - b.createdAt);
}

function updateBinBadge() {
  const count = getBinItems().length;
  const badge = document.getElementById('bin-badge');
  badge.textContent = count > 0 ? count : '';
  badge.className = 'bin-badge' + (count >= 10 ? ' warn' : '');
}

// ---- Render ----

function render() {
  renderTabs();
  if (state.view === 'archive') renderArchive();
  else if (state.view === 'summary') renderSummary();
  else if (state.view === 'bin') renderBin();
  else renderDomainView();
}

function renderTabs() {
  const nav = document.getElementById('domain-tabs');
  nav.innerHTML = '';
  state.domains.forEach(d => {
    const btn = document.createElement('button');
    btn.className = 'domain-tab' + (state.view === 'domain' && d.id === state.currentDomainId ? ' active' : '');
    btn.textContent = d.name;
    btn.onclick = () => selectDomain(d.id);
    nav.appendChild(btn);
  });
}

function renderDomainView() {
  document.getElementById('archive-view').hidden = true;
  document.getElementById('summary-view').hidden = true;
  document.getElementById('bin-view').hidden = true;
  const noDomain = document.getElementById('no-domain');
  const view = document.getElementById('domain-view');

  const domain = state.domains.find(d => d.id === state.currentDomainId);
  if (!domain) {
    noDomain.hidden = false;
    view.hidden = true;
    return;
  }

  noDomain.hidden = true;
  view.hidden = false;

  document.getElementById('domain-title').textContent = domain.name;

  const domainTasks = state.tasks.filter(t => t.domainId === state.currentDomainId && !t.completedAt);

  [1, 2, 3, 4].forEach(q => {
    const tasks = domainTasks.filter(t => t.quadrant === q);

    // Update count badge
    const badge = document.querySelector(`.q-count[data-quadrant="${q}"]`);
    badge.textContent = tasks.length > 0 ? tasks.length : '';

    // Render task list
    const list = document.querySelector(`.task-list[data-quadrant="${q}"]`);
    list.innerHTML = '';

    if (tasks.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'task-list-empty';
      empty.textContent = 'No tasks';
      list.appendChild(empty);
    } else {
      tasks.forEach(t => list.appendChild(buildTaskCard(t)));
    }
  });
}

function buildTaskCard(task) {
  const card = document.createElement('div');
  card.className = 'task-card';
  card.dataset.id = task.id;

  // Summary row (always visible)
  const summary = document.createElement('div');
  summary.className = 'task-summary';
  summary.setAttribute('role', 'button');
  summary.setAttribute('aria-expanded', 'false');
  summary.onclick = () => toggleCard(task.id);

  const titleEl = document.createElement('span');
  titleEl.className = 'task-title';
  titleEl.textContent = task.title;

  const deadlineEl = document.createElement('span');
  deadlineEl.className = 'task-deadline';
  if (task.deadline) {
    const { text, cls } = formatDeadline(task.deadline);
    deadlineEl.textContent = text;
    if (cls) deadlineEl.classList.add(cls);
  }

  const chevron = document.createElement('span');
  chevron.className = 'task-chevron';
  chevron.textContent = '▾';

  summary.append(titleEl, deadlineEl, chevron);

  // Body (expanded)
  const body = document.createElement('div');
  body.className = 'task-body';

  const detailsEl = document.createElement('div');
  detailsEl.className = 'task-details-text' + (task.details ? '' : ' none');
  detailsEl.textContent = task.details || 'No details.';
  body.appendChild(detailsEl);

  if (task.deadline) {
    const meta = document.createElement('div');
    meta.className = 'task-meta';
    const d = new Date(task.deadline + 'T00:00:00');
    meta.textContent = 'Due: ' + d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    body.appendChild(meta);
  }

  const actions = document.createElement('div');
  actions.className = 'task-actions';

  const completeBtn = document.createElement('button');
  completeBtn.className = 'btn-task complete';
  completeBtn.textContent = 'Complete';
  completeBtn.onclick = e => { e.stopPropagation(); completeTask(task.id); };

  const editBtn = document.createElement('button');
  editBtn.className = 'btn-task edit';
  editBtn.textContent = 'Edit';
  editBtn.onclick = e => { e.stopPropagation(); openTaskModal(null, task); };

  const delBtn = document.createElement('button');
  delBtn.className = 'btn-task delete';
  delBtn.textContent = 'Delete';
  delBtn.onclick = e => { e.stopPropagation(); deleteTask(task.id); };

  actions.append(completeBtn, editBtn, delBtn);
  body.appendChild(actions);

  card.append(summary, body);
  return card;
}

function toggleCard(id) {
  const card = document.querySelector(`.task-card[data-id="${id}"]`);
  if (!card) return;
  const isOpen = card.classList.toggle('open');
  card.querySelector('.task-summary').setAttribute('aria-expanded', isOpen);
}

// ---- Domain operations ----

function selectDomain(id) {
  state.currentDomainId = id;
  state.view = 'domain';
  render();
}

function openDomainModal(domain = null) {
  state.modal.editingDomainId = domain ? domain.id : null;
  document.getElementById('domain-modal-title').textContent = domain ? 'Rename Domain' : 'Add Domain';
  document.getElementById('domain-name-input').value = domain ? domain.name : '';
  showModal('domain-modal');
  setTimeout(() => document.getElementById('domain-name-input').focus(), 50);
}

async function saveDomain() {
  const name = document.getElementById('domain-name-input').value.trim();
  if (!name) {
    document.getElementById('domain-name-input').focus();
    return;
  }

  const existing = state.modal.editingDomainId
    ? state.domains.find(d => d.id === state.modal.editingDomainId)
    : null;

  const domain = {
    id: existing ? existing.id : uid(),
    name,
    createdAt: existing ? existing.createdAt : Date.now(),
  };

  await DB.put('domains', domain);

  if (existing) {
    const idx = state.domains.findIndex(d => d.id === domain.id);
    state.domains[idx] = domain;
  } else {
    state.domains.push(domain);
    state.currentDomainId = domain.id;
  }

  hideModal();
  render();
}

async function deleteDomain(id) {
  const domain = state.domains.find(d => d.id === id);
  if (!confirm(`Delete "${domain?.name}" and all its tasks? This cannot be undone.`)) return;

  const domainTasks = state.tasks.filter(t => t.domainId === id);
  await Promise.all(domainTasks.map(t => DB.delete('tasks', t.id)));
  await DB.delete('domains', id);

  state.tasks = state.tasks.filter(t => t.domainId !== id);
  state.domains = state.domains.filter(d => d.id !== id);

  if (state.currentDomainId === id) {
    state.currentDomainId = state.domains[0]?.id ?? null;
  }

  render();
}

// ---- Bin ----

function showBin() {
  state.view = 'bin';
  render();
}

function renderBin() {
  document.getElementById('no-domain').hidden = true;
  document.getElementById('domain-view').hidden = true;
  document.getElementById('archive-view').hidden = true;
  document.getElementById('summary-view').hidden = true;
  document.getElementById('bin-view').hidden = false;

  const list = document.getElementById('bin-list');
  list.innerHTML = '';

  const items = getBinItems();
  if (items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'task-list-empty archive-empty';
    empty.textContent = 'The bin is empty. Add ideas to sort later.';
    list.appendChild(empty);
    return;
  }

  items.forEach(item => list.appendChild(buildBinCard(item)));
}

function buildBinCard(item) {
  const card = document.createElement('div');
  card.className = 'task-card bin-item-card';
  card.dataset.id = item.id;

  const summary = document.createElement('div');
  summary.className = 'task-summary';
  summary.setAttribute('role', 'button');
  summary.setAttribute('aria-expanded', 'false');
  summary.onclick = () => toggleCard(item.id);

  const titleEl = document.createElement('span');
  titleEl.className = 'task-title';
  titleEl.textContent = item.title;

  const ageEl = document.createElement('span');
  ageEl.className = 'task-deadline';
  ageEl.textContent = daysSince(item.createdAt);

  const chevron = document.createElement('span');
  chevron.className = 'task-chevron';
  chevron.textContent = '▾';

  summary.append(titleEl, ageEl, chevron);

  const body = document.createElement('div');
  body.className = 'task-body';

  const detailsEl = document.createElement('div');
  detailsEl.className = 'task-details-text' + (item.details ? '' : ' none');
  detailsEl.textContent = item.details || 'No details.';
  body.appendChild(detailsEl);

  const actions = document.createElement('div');
  actions.className = 'task-actions';

  const sortBtn = document.createElement('button');
  sortBtn.className = 'btn-task complete';
  sortBtn.textContent = 'Sort';
  sortBtn.onclick = e => { e.stopPropagation(); openPromoteModal(item.id); };

  const editBtn = document.createElement('button');
  editBtn.className = 'btn-task edit';
  editBtn.textContent = 'Edit';
  editBtn.onclick = e => { e.stopPropagation(); openBinModal(item); };

  const delBtn = document.createElement('button');
  delBtn.className = 'btn-task delete';
  delBtn.textContent = 'Delete';
  delBtn.onclick = e => { e.stopPropagation(); deleteTask(item.id); };

  actions.append(sortBtn, editBtn, delBtn);
  body.appendChild(actions);
  card.append(summary, body);
  return card;
}

function openBinModal(item = null) {
  state.modal.editingTaskId = item ? item.id : null;
  document.getElementById('bin-modal-title').textContent = item ? 'Edit' : 'Add to Bin';
  document.getElementById('bin-title-input').value = item?.title ?? '';
  document.getElementById('bin-details-input').value = item?.details ?? '';
  showModal('bin-modal');
  setTimeout(() => document.getElementById('bin-title-input').focus(), 50);
}

async function saveBinTask() {
  const title = document.getElementById('bin-title-input').value.trim();
  if (!title) { document.getElementById('bin-title-input').focus(); return; }

  const existing = state.modal.editingTaskId
    ? state.tasks.find(t => t.id === state.modal.editingTaskId)
    : null;

  const item = {
    id:          existing ? existing.id : uid(),
    domainId:    null,
    quadrant:    null,
    title,
    deadline:    null,
    details:     document.getElementById('bin-details-input').value.trim() || null,
    createdAt:   existing ? existing.createdAt : Date.now(),
    completedAt: null,
  };

  await DB.put('tasks', item);

  if (existing) {
    state.tasks[state.tasks.findIndex(t => t.id === item.id)] = item;
  } else {
    state.tasks.push(item);
  }

  hideModal();
  updateBinBadge();
  renderBin();
}

function openPromoteModal(binId) {
  const item = state.tasks.find(t => t.id === binId);
  if (!item) return;

  state.modal.promotingBinId = binId;

  const domainSelect = document.getElementById('task-domain-input');
  domainSelect.innerHTML = '';
  state.domains.forEach(d => {
    const opt = document.createElement('option');
    opt.value = d.id;
    opt.textContent = d.name;
    domainSelect.appendChild(opt);
  });
  document.getElementById('task-domain-label').hidden = false;

  document.getElementById('task-modal-title').textContent = 'Sort Task';
  document.getElementById('task-title-input').value = item.title;
  document.getElementById('task-quadrant-input').value = 1;
  document.getElementById('task-deadline-input').value = '';
  document.getElementById('task-details-input').value = item.details ?? '';

  showModal('task-modal');
  setTimeout(() => document.getElementById('task-title-input').focus(), 50);
}

// ---- Archive ----

function showArchive() {
  state.view = 'archive';
  render();
}

function showSummary() {
  state.view = 'summary';
  render();
}

function renderSummary() {
  document.getElementById('no-domain').hidden = true;
  document.getElementById('domain-view').hidden = true;
  document.getElementById('archive-view').hidden = true;
  document.getElementById('bin-view').hidden = true;
  document.getElementById('summary-view').hidden = false;

  const grid = document.getElementById('summary-grid');
  grid.innerHTML = '';

  grid.appendChild(buildBinSummaryCard());
  state.domains.forEach(domain => grid.appendChild(buildDomainSummaryCard(domain)));
}

function buildBinSummaryCard() {
  const count = getBinItems().length;
  const card = document.createElement('div');
  card.className = 'summary-card bin-summary-card';
  card.onclick = showBin;

  const header = document.createElement('div');
  header.className = 'summary-card-header';

  const nameEl = document.createElement('span');
  nameEl.className = 'summary-card-name';
  nameEl.textContent = 'Bin';

  const countEl = document.createElement('span');
  countEl.className = 'summary-card-total bin-summary-count' + (count >= 10 ? ' warn' : '');
  countEl.textContent = count === 0 ? 'Empty' : count === 1 ? '1 item' : `${count} items`;

  header.append(nameEl, countEl);

  const sub = document.createElement('p');
  sub.className = 'bin-summary-sub';
  sub.textContent = count === 0
    ? 'Dump ideas here to sort later.'
    : 'Waiting to be sorted into a domain.';

  card.append(header, sub);
  return card;
}

function buildDomainSummaryCard(domain) {
  const activeTasks = state.tasks.filter(t => t.domainId === domain.id && !t.completedAt);

  const card = document.createElement('div');
  card.className = 'summary-card';
  card.onclick = () => selectDomain(domain.id);

  const header = document.createElement('div');
  header.className = 'summary-card-header';

  const nameEl = document.createElement('span');
  nameEl.className = 'summary-card-name';
  nameEl.textContent = domain.name;

  const totalEl = document.createElement('span');
  totalEl.className = 'summary-card-total';
  totalEl.textContent = activeTasks.length === 1 ? '1 task' : `${activeTasks.length} tasks`;

  header.append(nameEl, totalEl);

  const matrix = document.createElement('div');
  matrix.className = 'mini-matrix';

  const qMeta = [
    { q: 1, label: 'Do First' },
    { q: 2, label: 'Schedule' },
    { q: 3, label: 'Delegate' },
    { q: 4, label: 'Eliminate' },
  ];

  qMeta.forEach(({ q, label }) => {
    const count = activeTasks.filter(t => t.quadrant === q).length;
    const cell = document.createElement('div');
    cell.className = `mini-q q${q}${count === 0 ? ' empty' : ''}`;

    const labelEl = document.createElement('span');
    labelEl.className = 'mini-q-label';
    labelEl.textContent = label;

    const countEl = document.createElement('span');
    countEl.className = 'mini-q-count';
    countEl.textContent = count;

    cell.append(labelEl, countEl);
    matrix.appendChild(cell);
  });

  card.append(header, matrix);
  return card;
}

function renderArchive() {
  document.getElementById('no-domain').hidden = true;
  document.getElementById('domain-view').hidden = true;
  document.getElementById('summary-view').hidden = true;
  document.getElementById('bin-view').hidden = true;
  document.getElementById('archive-view').hidden = false;

  const list = document.getElementById('archive-list');
  list.innerHTML = '';

  const completed = state.tasks
    .filter(t => t.completedAt)
    .sort((a, b) => b.completedAt - a.completedAt);

  if (completed.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'task-list-empty archive-empty';
    empty.textContent = 'No completed tasks yet.';
    list.appendChild(empty);
    return;
  }

  completed.forEach(task => {
    const domain = state.domains.find(d => d.id === task.domainId);
    list.appendChild(buildArchiveCard(task, domain));
  });
}

function buildArchiveCard(task, domain) {
  const card = document.createElement('div');
  card.className = 'archive-card';

  const top = document.createElement('div');
  top.className = 'archive-card-top';

  const titleEl = document.createElement('span');
  titleEl.className = 'task-title';
  titleEl.textContent = task.title;

  const domainBadge = document.createElement('span');
  domainBadge.className = 'archive-badge';
  domainBadge.textContent = domain?.name ?? 'Unknown';

  top.append(titleEl, domainBadge);

  const meta = document.createElement('div');
  meta.className = 'archive-meta';

  const completedDate = new Date(task.completedAt);
  let metaText = `Completed ${completedDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;
  metaText += ` · ${QUADRANT_LABELS[task.quadrant]}`;
  if (task.deadline) {
    const d = new Date(task.deadline + 'T00:00:00');
    metaText += ` · Due ${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
  }
  meta.textContent = metaText;

  const actions = document.createElement('div');
  actions.className = 'task-actions';

  const restoreBtn = document.createElement('button');
  restoreBtn.className = 'btn-task edit';
  restoreBtn.textContent = 'Restore';
  restoreBtn.onclick = () => restoreTask(task.id);

  const delBtn = document.createElement('button');
  delBtn.className = 'btn-task delete';
  delBtn.textContent = 'Delete';
  delBtn.onclick = () => deleteTask(task.id);

  actions.append(restoreBtn, delBtn);
  card.append(top, meta, actions);
  return card;
}

// ---- Task operations ----

function openTaskModal(quadrant = null, task = null) {
  state.modal.editingTaskId = task ? task.id : null;

  document.getElementById('task-modal-title').textContent = task ? 'Edit Task' : 'Add Task';
  document.getElementById('task-title-input').value       = task?.title    ?? '';
  document.getElementById('task-quadrant-input').value    = task?.quadrant ?? quadrant ?? 1;
  document.getElementById('task-deadline-input').value    = task?.deadline ?? '';
  document.getElementById('task-details-input').value     = task?.details  ?? '';

  showModal('task-modal');
  setTimeout(() => document.getElementById('task-title-input').focus(), 50);
}

async function saveTask() {
  const title = document.getElementById('task-title-input').value.trim();
  if (!title) {
    document.getElementById('task-title-input').focus();
    return;
  }

  const isPromotion = !!state.modal.promotingBinId;

  const existing = !isPromotion && state.modal.editingTaskId
    ? state.tasks.find(t => t.id === state.modal.editingTaskId)
    : null;

  const domainId = isPromotion
    ? document.getElementById('task-domain-input').value
    : state.currentDomainId;

  const task = {
    id:          existing ? existing.id : uid(),
    domainId,
    title,
    quadrant:    parseInt(document.getElementById('task-quadrant-input').value, 10),
    deadline:    document.getElementById('task-deadline-input').value || null,
    details:     document.getElementById('task-details-input').value.trim() || null,
    createdAt:   existing ? existing.createdAt : Date.now(),
    completedAt: null,
  };

  await DB.put('tasks', task);

  if (isPromotion) {
    await DB.delete('tasks', state.modal.promotingBinId);
    state.tasks = state.tasks.filter(t => t.id !== state.modal.promotingBinId);
    state.tasks.push(task);
    hideModal();
    updateBinBadge();
    renderBin();
  } else if (existing) {
    const idx = state.tasks.findIndex(t => t.id === task.id);
    state.tasks[idx] = task;
    hideModal();
    renderDomainView();
  } else {
    state.tasks.push(task);
    hideModal();
    renderDomainView();
  }
}

async function completeTask(id) {
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;
  const updated = { ...task, completedAt: Date.now() };
  await DB.put('tasks', updated);
  state.tasks[state.tasks.findIndex(t => t.id === id)] = updated;
  renderDomainView();
}

async function restoreTask(id) {
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;
  const updated = { ...task, completedAt: null };
  await DB.put('tasks', updated);
  state.tasks[state.tasks.findIndex(t => t.id === id)] = updated;
  renderArchive();
}

async function deleteTask(id) {
  const task = state.tasks.find(t => t.id === id);
  if (!confirm(`Delete "${task?.title}"?`)) return;

  await DB.delete('tasks', id);
  state.tasks = state.tasks.filter(t => t.id !== id);
  updateBinBadge();

  if (task.domainId === null) renderBin();
  else if (state.view === 'archive') renderArchive();
  else renderDomainView();
}

// ---- Modal helpers ----

function showModal(id) {
  document.getElementById(id).hidden = false;
  document.getElementById('modal-overlay').hidden = false;
}

function hideModal() {
  document.getElementById('domain-modal').hidden = true;
  document.getElementById('task-modal').hidden   = true;
  document.getElementById('bin-modal').hidden    = true;
  document.getElementById('modal-overlay').hidden = true;
  document.getElementById('task-domain-label').hidden = true;
  state.modal.editingDomainId = null;
  state.modal.editingTaskId   = null;
  state.modal.promotingBinId  = null;
}

// ---- Event wiring ----

function wireEvents() {
  // Header
  document.getElementById('btn-add-domain').onclick = () => openDomainModal();
  document.getElementById('btn-archive').onclick = showArchive;
  document.getElementById('btn-summary').onclick = showSummary;
  document.getElementById('btn-bin').onclick = showBin;
  document.getElementById('btn-add-bin').onclick = () => openBinModal();
  document.getElementById('bin-save').onclick = saveBinTask;
  document.getElementById('bin-cancel').onclick = hideModal;
  document.getElementById('bin-title-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') saveBinTask();
  });

  // Domain modal
  document.getElementById('domain-save').onclick   = saveDomain;
  document.getElementById('domain-cancel').onclick = hideModal;
  document.getElementById('domain-name-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') saveDomain();
  });

  // Domain edit / delete
  document.getElementById('btn-edit-domain').onclick = () => {
    const d = state.domains.find(d => d.id === state.currentDomainId);
    if (d) openDomainModal(d);
  };
  document.getElementById('btn-delete-domain').onclick = () => deleteDomain(state.currentDomainId);

  // Task modal
  document.getElementById('task-save').onclick   = saveTask;
  document.getElementById('task-cancel').onclick = hideModal;
  document.getElementById('task-title-input').addEventListener('keydown', e => {
    if (e.key === 'Enter') saveTask();
  });

  // Add-task buttons (static in HTML, won't change)
  document.querySelectorAll('.btn-add-task').forEach(btn => {
    btn.onclick = () => openTaskModal(parseInt(btn.dataset.quadrant, 10));
  });

  // Overlay / Escape
  document.getElementById('modal-overlay').onclick = hideModal;
  document.addEventListener('keydown', e => { if (e.key === 'Escape') hideModal(); });
}

// ---- Boot ----

async function init() {
  [state.domains, state.tasks] = await Promise.all([
    DB.getAll('domains'),
    DB.getAll('tasks'),
  ]);

  state.domains.sort((a, b) => a.createdAt - b.createdAt);
  state.tasks.sort((a, b) => a.createdAt - b.createdAt);

  if (state.domains.length === 0) {
    const personal = { id: uid(), name: 'Personal', createdAt: Date.now() };
    await DB.put('domains', personal);
    state.domains.push(personal);
  }

  state.currentDomainId = state.domains[0]?.id ?? null;
  state.view = 'summary';

  wireEvents();
  updateBinBadge();
  render();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

init().catch(err => {
  console.error('SaveState init failed:', err);
  document.getElementById('no-domain').innerHTML =
    `<p style="color:red">Failed to load: ${err.message}</p><p>Check the console for details.</p>`;
});

'use strict';

/* ===== ストレージ ===== */
const STORAGE_KEY = 'pm_data_v1';

function loadData() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || { projects: [], tasks: [] }; }
  catch { return { projects: [], tasks: [] }; }
}
function saveData() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ projects, tasks }));
}

let { projects, tasks } = loadData();

/* ===== ユーティリティ ===== */
function genId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

function escapeHTML(s) {
  return String(s || '')
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}

function fmtDate(d) {
  if (!d) return '—';
  const dt = new Date(d + 'T00:00:00');
  return `${dt.getFullYear()}/${String(dt.getMonth()+1).padStart(2,'0')}/${String(dt.getDate()).padStart(2,'0')}`;
}

function daysRemaining(dateStr) {
  if (!dateStr) return null;
  const today = new Date(); today.setHours(0,0,0,0);
  const d = new Date(dateStr + 'T00:00:00');
  return Math.round((d - today) / 86400000);
}

function daysRemainingHTML(dateStr, status) {
  if (status === '完了') return `<span class="days-remaining done">完了</span>`;
  const days = daysRemaining(dateStr);
  if (days === null) return `<span class="days-remaining none">—</span>`;
  if (days < 0)  return `<span class="days-remaining urgent">${Math.abs(days)}日超過</span>`;
  if (days === 0) return `<span class="days-remaining urgent">今日</span>`;
  if (days <= 3)  return `<span class="days-remaining urgent">残${days}日</span>`;
  if (days <= 7)  return `<span class="days-remaining warn">残${days}日</span>`;
  return `<span class="days-remaining ok">残${days}日</span>`;
}

function isOverdue(dateStr, status) {
  if (!dateStr || status === '完了') return false;
  return daysRemaining(dateStr) < 0;
}
function isThisWeek(dateStr, status) {
  if (!dateStr || status === '完了') return false;
  const d = daysRemaining(dateStr);
  return d !== null && d >= 0 && d <= 7;
}

function fmtHours(h) {
  if (h == null || h === '' || isNaN(+h)) return '—';
  return (+h) + 'h';
}

function projectName(id) {
  if (!id) return '—';
  const p = projects.find(p => p.id === id);
  return p ? escapeHTML(p.name) : '—';
}

function projectColor(id) {
  if (!id) return '#94a3b8';
  const p = projects.find(p => p.id === id);
  return p ? p.color : '#94a3b8';
}

/* ===== ビュー切替 ===== */
document.querySelectorAll('.nav-tab').forEach(tab => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.nav-tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById('view-' + tab.dataset.view).classList.add('active');
    if (tab.dataset.view === 'dashboard')  renderDashboard();
    if (tab.dataset.view === 'projects')   renderProjects();
    if (tab.dataset.view === 'tasks')      renderTasks();
    if (tab.dataset.view === 'report')     renderReport();
  });
});

/* ===== ヘッダーボタン ===== */
document.getElementById('addProjectBtn').addEventListener('click', () => openProjectModal());
document.getElementById('addTaskBtn').addEventListener('click', () => openTaskModal());

/* ===== ESCキー ===== */
document.addEventListener('keydown', e => {
  if (e.key !== 'Escape') return;
  closeAll();
});
function closeAll() {
  ['projectModalOverlay','taskModalOverlay','taskDetailOverlay','projectDetailOverlay','deleteOverlay']
    .forEach(id => document.getElementById(id).classList.remove('open'));
}

/* ===================================================================
   ダッシュボード
=================================================================== */
function renderDashboard() {
  const totalEst = tasks.reduce((s, t) => s + (+t.estHours || 0), 0);
  const totalAct = tasks.reduce((s, t) => s + (+t.actHours || 0), 0);
  const overdue   = tasks.filter(t => isOverdue(t.deadline, t.status)).length;
  const thisWeek  = tasks.filter(t => isThisWeek(t.deadline, t.status)).length;

  document.getElementById('kpiProjects').textContent = projects.length;
  document.getElementById('kpiTasks').textContent    = tasks.length;
  document.getElementById('kpiOverdue').textContent  = overdue;
  document.getElementById('kpiThisWeek').textContent = thisWeek;
  document.getElementById('kpiEstHours').textContent = totalEst + 'h';
  document.getElementById('kpiActHours').textContent = totalAct + 'h';

  renderHoursProgress();
  renderDeadlineAlerts();
  renderProjectProgress();
  renderAssigneeHoursSummary();
}

function renderHoursProgress() {
  const el = document.getElementById('hoursProgressArea');
  if (projects.length === 0) {
    el.innerHTML = '<p class="empty-sub">タスクを登録すると工数サマリーが表示されます</p>';
    return;
  }
  let html = '';
  projects.forEach(p => {
    const ptasks = tasks.filter(t => t.projectId === p.id);
    const est = ptasks.reduce((s,t) => s + (+t.estHours||0), 0);
    const act = ptasks.reduce((s,t) => s + (+t.actHours||0), 0);
    if (est === 0 && act === 0) return;
    const pct = est > 0 ? Math.min(Math.round(act / est * 100), 150) : 0;
    const over = act > est && est > 0;
    const done = ptasks.length > 0 && ptasks.every(t => t.status === '完了');
    html += `
      <div class="hours-project-row">
        <div class="hours-project-name">
          <span style="display:flex;align-items:center;gap:6px;"><span style="width:10px;height:10px;border-radius:50%;background:${p.color};display:inline-block"></span>${escapeHTML(p.name)}</span>
          <span>${act}h / ${est}h</span>
        </div>
        <div class="hours-bar-track">
          <div class="hours-bar-fill${over?' over':done?' done':''}" style="width:${Math.min(pct,100)}%"></div>
        </div>
        <div class="hours-meta">
          <span>${over ? '⚠️ 予定超過' : done ? '✅ 完了' : `消化率 ${pct}%`}</span>
          <span>${ptasks.length}タスク</span>
        </div>
      </div>`;
  });
  // プロジェクトなしタスク
  const noProj = tasks.filter(t => !t.projectId);
  if (noProj.length > 0) {
    const est = noProj.reduce((s,t) => s + (+t.estHours||0), 0);
    const act = noProj.reduce((s,t) => s + (+t.actHours||0), 0);
    if (est > 0 || act > 0) {
      const pct = est > 0 ? Math.min(Math.round(act / est * 100), 150) : 0;
      const over = act > est && est > 0;
      html += `
        <div class="hours-project-row">
          <div class="hours-project-name"><span>その他（プロジェクト未設定）</span><span>${act}h / ${est}h</span></div>
          <div class="hours-bar-track"><div class="hours-bar-fill${over?' over':''}" style="width:${Math.min(pct,100)}%"></div></div>
          <div class="hours-meta"><span>${over ? '⚠️ 予定超過' : `消化率 ${pct}%`}</span><span>${noProj.length}タスク</span></div>
        </div>`;
    }
  }
  el.innerHTML = html || '<p class="empty-sub">工数が入力されたタスクがありません</p>';
}

function renderDeadlineAlerts() {
  const el = document.getElementById('deadlineAlerts');
  const overdue = tasks.filter(t => isOverdue(t.deadline, t.status))
    .sort((a,b) => a.deadline.localeCompare(b.deadline));
  const thisWeek = tasks.filter(t => isThisWeek(t.deadline, t.status))
    .sort((a,b) => a.deadline.localeCompare(b.deadline));

  if (overdue.length === 0 && thisWeek.length === 0) {
    el.innerHTML = '<p class="empty-sub">期限超過・今週期限のタスクはありません</p>';
    return;
  }
  let html = '';
  overdue.forEach(t => {
    html += `<div class="alert-item" onclick="openTaskDetail('${t.id}')">
      <div class="alert-item-title">🔴 ${escapeHTML(t.title)}</div>
      <div class="alert-item-meta">📅 期限: ${fmtDate(t.deadline)} (${Math.abs(daysRemaining(t.deadline))}日超過) ・ 👤 ${escapeHTML(t.assignee||'未設定')}</div>
    </div>`;
  });
  thisWeek.forEach(t => {
    html += `<div class="alert-item warn" onclick="openTaskDetail('${t.id}')">
      <div class="alert-item-title">🟡 ${escapeHTML(t.title)}</div>
      <div class="alert-item-meta">📅 期限: ${fmtDate(t.deadline)} (残${daysRemaining(t.deadline)}日) ・ 👤 ${escapeHTML(t.assignee||'未設定')}</div>
    </div>`;
  });
  el.innerHTML = html;
}

function renderProjectProgress() {
  const el = document.getElementById('projectProgress');
  if (projects.length === 0) { el.innerHTML = '<p class="empty-sub">プロジェクトがありません</p>'; return; }
  let html = '';
  projects.forEach(p => {
    const ptasks = tasks.filter(t => t.projectId === p.id);
    const done = ptasks.filter(t => t.status === '完了').length;
    const pct = ptasks.length > 0 ? Math.round(done / ptasks.length * 100) : 0;
    html += `
      <div class="project-progress-item" onclick="openProjectDetail('${p.id}')">
        <div class="project-progress-header">
          <div class="project-progress-name">
            <span class="project-color-dot" style="background:${p.color}"></span>
            ${escapeHTML(p.name)}
            <span class="badge badge-status-${p.status}" style="font-size:10px;">${p.status}</span>
          </div>
          <span class="project-progress-pct">${pct}%</span>
        </div>
        <div class="project-progress-bar-track">
          <div class="project-progress-bar-fill" style="width:${pct}%;background:${p.color}"></div>
        </div>
        <div style="font-size:11px;color:var(--text-light);margin-top:3px;">${done}/${ptasks.length}タスク完了</div>
      </div>`;
  });
  el.innerHTML = html;
}

function renderAssigneeHoursSummary() {
  const el = document.getElementById('assigneeHoursSummary');
  const names = [...new Set(tasks.map(t => t.assignee).filter(Boolean))].sort();
  if (names.length === 0) { el.innerHTML = '<p class="empty-sub">担当者が設定されたタスクがありません</p>'; return; }
  let html = '<div class="assignee-summary-grid">';
  names.forEach(name => {
    const atasks = tasks.filter(t => t.assignee === name);
    const est = atasks.reduce((s,t) => s+(+t.estHours||0),0);
    const act = atasks.reduce((s,t) => s+(+t.actHours||0),0);
    const pct = est > 0 ? Math.min(Math.round(act/est*100),100) : 0;
    const inprog = atasks.filter(t => t.status !== '完了').length;
    html += `
      <div class="assignee-card">
        <div class="assignee-name">👤 ${escapeHTML(name)}</div>
        <div class="assignee-hours">予定: ${est}h ／ 実績: ${act}h</div>
        <div class="assignee-hours" style="color:var(--text-light)">未完了: ${inprog}タスク</div>
        ${est > 0 ? `
        <div class="assignee-bar-track">
          <div class="assignee-bar-fill${act>est?' '+(act>est?'over':''):''}" style="width:${pct}%;background:${act>est?'var(--danger)':'var(--primary)'}"></div>
        </div>` : ''}
      </div>`;
  });
  html += '</div>';
  el.innerHTML = html;
}

/* ===================================================================
   プロジェクト一覧
=================================================================== */
function renderProjects() {
  updateProjectSelects();
  const el = document.getElementById('projectGrid');
  const empty = document.getElementById('projectEmpty');
  if (projects.length === 0) { el.innerHTML = ''; empty.style.display = 'block'; return; }
  empty.style.display = 'none';
  el.innerHTML = projects.map(p => {
    const ptasks = tasks.filter(t => t.projectId === p.id);
    const done = ptasks.filter(t => t.status === '完了').length;
    const pct = ptasks.length > 0 ? Math.round(done / ptasks.length * 100) : 0;
    const est = ptasks.reduce((s,t) => s+(+t.estHours||0),0);
    const act = ptasks.reduce((s,t) => s+(+t.actHours||0),0);
    const overdue = ptasks.filter(t => isOverdue(t.deadline, t.status)).length;
    return `
      <div class="project-card" onclick="openProjectDetail('${p.id}')">
        <div class="project-card-accent" style="background:${p.color}"></div>
        <div class="project-card-body">
          <div class="project-card-header">
            <div class="project-name">${escapeHTML(p.name)}</div>
            <span class="badge badge-status-${p.status}">${p.status}</span>
          </div>
          ${p.description ? `<div class="project-desc">${escapeHTML(p.description)}</div>` : ''}
          <div class="project-meta">
            ${p.startDate ? `<span>📅 ${fmtDate(p.startDate)} 〜 ${fmtDate(p.endDate)}</span>` : ''}
            ${overdue > 0 ? `<span style="color:var(--danger);font-weight:700;">⚠️ 超過${overdue}件</span>` : ''}
          </div>
          <div style="margin-top:8px;">
            <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-muted);margin-bottom:4px;">
              <span>完了率 ${pct}%</span><span>${done}/${ptasks.length}</span>
            </div>
            <div class="project-progress-bar-track">
              <div class="project-progress-bar-fill" style="width:${pct}%;background:${p.color}"></div>
            </div>
          </div>
        </div>
        <div class="project-card-footer">
          <div class="project-task-count">📋 ${ptasks.length}タスク</div>
          <div class="project-hours-info">🕐 ${act}h / ${est}h</div>
          <div class="project-actions" onclick="event.stopPropagation()">
            <button class="action-btn edit" onclick="openProjectModal('${p.id}')">編集</button>
            <button class="action-btn delete" onclick="confirmDelete('project','${p.id}')">削除</button>
          </div>
        </div>
      </div>`;
  }).join('');
}

/* ===================================================================
   タスク一覧
=================================================================== */
function getFilteredTasks() {
  const query    = document.getElementById('taskSearch').value.trim().toLowerCase();
  const projId   = document.getElementById('taskFilterProject').value;
  const status   = document.getElementById('taskFilterStatus').value;
  const priority = document.getElementById('taskFilterPriority').value;
  const assignee = document.getElementById('taskFilterAssignee').value;
  const sort     = document.getElementById('taskSort').value;

  let result = tasks.filter(t => {
    if (query && !(t.title.toLowerCase().includes(query) || (t.assignee||'').toLowerCase().includes(query))) return false;
    if (projId   && t.projectId !== projId)    return false;
    if (status   && t.status !== status)        return false;
    if (priority && t.priority !== priority)    return false;
    if (assignee && t.assignee !== assignee)    return false;
    return true;
  });

  result.sort((a,b) => {
    switch (sort) {
      case 'deadline_asc':  if (!a.deadline) return 1; if (!b.deadline) return -1; return a.deadline.localeCompare(b.deadline);
      case 'deadline_desc': if (!a.deadline) return 1; if (!b.deadline) return -1; return b.deadline.localeCompare(a.deadline);
      case 'priority_desc': { const o = {高:3,中:2,低:1}; return (o[b.priority]||0)-(o[a.priority]||0); }
      case 'created_desc':  return b.createdAt - a.createdAt;
      case 'hours_desc':    return (+b.estHours||0) - (+a.estHours||0);
      default: return b.createdAt - a.createdAt;
    }
  });
  return result;
}

function renderTasks() {
  updateProjectSelects();
  updateAssigneeFilter();

  const filtered = getFilteredTasks();
  const tbody = document.getElementById('taskTableBody');
  const empty = document.getElementById('taskEmpty');
  const table = document.getElementById('taskTable');

  if (filtered.length === 0) {
    table.style.display = 'none';
    empty.style.display = 'block';
    return;
  }
  table.style.display = '';
  empty.style.display = 'none';

  tbody.innerHTML = filtered.map(t => {
    const est = +t.estHours || 0;
    const act = +t.actHours || 0;
    const over = est > 0 && act > est;
    const prog = t.progress || 0;
    const pname = t.projectId ? projectName(t.projectId) : '—';
    const pcolor = t.projectId ? projectColor(t.projectId) : 'transparent';
    return `
      <tr class="${t.status === '完了' ? 'is-done' : ''}">
        <td class="task-name-cell">
          <span class="task-name-link" onclick="openTaskDetail('${t.id}')">${escapeHTML(t.title)}</span>
        </td>
        <td><span style="display:inline-flex;align-items:center;gap:5px;"><span style="width:8px;height:8px;border-radius:50%;background:${pcolor};flex-shrink:0"></span>${pname}</span></td>
        <td>👤 ${escapeHTML(t.assignee || '—')}</td>
        <td>${fmtDate(t.startDate)}</td>
        <td>${fmtDate(t.deadline)}</td>
        <td>${daysRemainingHTML(t.deadline, t.status)}</td>
        <td class="hours-cell">${fmtHours(t.estHours)}</td>
        <td class="hours-cell ${over ? 'hours-over' : act > 0 ? 'hours-ok' : ''}">${fmtHours(t.actHours)}</td>
        <td>
          <div class="table-progress-wrap">
            <div class="table-progress-track">
              <div class="table-progress-fill${prog>=100?' full':''}" style="width:${prog}%"></div>
            </div>
            <span class="table-progress-pct">${prog}%</span>
          </div>
        </td>
        <td><span class="badge badge-status-${t.status}">${t.status}</span></td>
        <td><span class="badge badge-priority-${t.priority}">${t.priority}</span></td>
        <td>
          <div class="row-actions">
            <button class="action-btn edit" onclick="openTaskModal('${t.id}')">編集</button>
            <button class="action-btn delete" onclick="confirmDelete('task','${t.id}')">削除</button>
          </div>
        </td>
      </tr>`;
  }).join('');
}

function updateAssigneeFilter() {
  const sel = document.getElementById('taskFilterAssignee');
  const cur = sel.value;
  const names = [...new Set(tasks.map(t => t.assignee).filter(Boolean))].sort();
  sel.innerHTML = '<option value="">すべての担当者</option>';
  names.forEach(n => {
    const o = document.createElement('option');
    o.value = n; o.textContent = n;
    if (n === cur) o.selected = true;
    sel.appendChild(o);
  });
}

function updateProjectSelects() {
  const ids = ['taskFilterProject','taskProject','reportFilterProject'];
  ids.forEach(id => {
    const sel = document.getElementById(id);
    if (!sel) return;
    const cur = sel.value;
    const first = sel.options[0] ? sel.options[0].outerHTML : '';
    sel.innerHTML = first;
    projects.forEach(p => {
      const o = document.createElement('option');
      o.value = p.id; o.textContent = p.name;
      if (p.id === cur) o.selected = true;
      sel.appendChild(o);
    });
  });
}

['taskSearch','taskFilterProject','taskFilterStatus','taskFilterPriority','taskFilterAssignee','taskSort'].forEach(id => {
  const el = document.getElementById(id);
  if (el) el.addEventListener('input', renderTasks);
  if (el) el.addEventListener('change', renderTasks);
});

/* ===================================================================
   工数レポート
=================================================================== */
function renderReport() {
  updateProjectSelects();
  const projFilter = document.getElementById('reportFilterProject').value;
  const filteredTasks = projFilter ? tasks.filter(t => t.projectId === projFilter) : tasks;

  renderReportAssignee(filteredTasks);
  renderReportProject(filteredTasks);
  renderReportTask(filteredTasks);
}

function renderReportAssignee(filteredTasks) {
  const tbody = document.getElementById('reportAssigneeBody');
  const names = [...new Set(filteredTasks.map(t => t.assignee).filter(Boolean))].sort();
  if (names.length === 0) { tbody.innerHTML = '<tr><td colspan="6" style="text-align:center;color:var(--text-light);padding:20px">データがありません</td></tr>'; return; }
  tbody.innerHTML = names.map(name => {
    const atasks = filteredTasks.filter(t => t.assignee === name);
    const est = atasks.reduce((s,t) => s+(+t.estHours||0),0);
    const act = atasks.reduce((s,t) => s+(+t.actHours||0),0);
    const pct = est > 0 ? Math.round(act/est*100) : 0;
    const inprog = atasks.filter(t => t.status !== '完了').length;
    const over = act > est && est > 0;
    return `<tr>
      <td><strong>👤 ${escapeHTML(name)}</strong></td>
      <td>${atasks.length}</td>
      <td class="hours-cell">${est}h</td>
      <td class="hours-cell ${over?'hours-over':act>0?'hours-ok':''}">${act}h</td>
      <td>
        <div>${over ? `<span style="color:var(--danger);font-weight:700;">${pct}%</span>` : `${pct}%`}</div>
        <div class="report-rate-bar"><div class="report-rate-fill${over?' over':''}" style="width:${Math.min(pct,100)}%"></div></div>
      </td>
      <td>${inprog}件</td>
    </tr>`;
  }).join('');
}

function renderReportProject(filteredTasks) {
  const tbody = document.getElementById('reportProjectBody');
  if (projects.length === 0) { tbody.innerHTML = '<tr><td colspan="7" style="text-align:center;color:var(--text-light);padding:20px">プロジェクトがありません</td></tr>'; return; }

  const projFilter = document.getElementById('reportFilterProject').value;
  const projs = projFilter ? projects.filter(p => p.id === projFilter) : projects;

  tbody.innerHTML = projs.map(p => {
    const ptasks = filteredTasks.filter(t => t.projectId === p.id);
    const est = ptasks.reduce((s,t) => s+(+t.estHours||0),0);
    const act = ptasks.reduce((s,t) => s+(+t.actHours||0),0);
    const pct = est > 0 ? Math.round(act/est*100) : 0;
    const overdueCount = ptasks.filter(t => isOverdue(t.deadline, t.status)).length;
    const done = ptasks.filter(t => t.status === '完了').length;
    const donePct = ptasks.length > 0 ? Math.round(done/ptasks.length*100) : 0;
    const over = act > est && est > 0;
    return `<tr>
      <td><span style="display:inline-flex;align-items:center;gap:6px;">
        <span style="width:10px;height:10px;border-radius:50%;background:${p.color};display:inline-block;flex-shrink:0"></span>
        <strong>${escapeHTML(p.name)}</strong>
      </span></td>
      <td>${ptasks.length}</td>
      <td class="hours-cell">${est}h</td>
      <td class="hours-cell ${over?'hours-over':act>0?'hours-ok':''}">${act}h</td>
      <td>
        <div>${over ? `<span style="color:var(--danger);font-weight:700;">${pct}%</span>` : `${pct}%`}</div>
        <div class="report-rate-bar"><div class="report-rate-fill${over?' over':''}" style="width:${Math.min(pct,100)}%"></div></div>
      </td>
      <td>${overdueCount > 0 ? `<span style="color:var(--danger);font-weight:700;">${overdueCount}件</span>` : '—'}</td>
      <td>
        <div>${donePct}%</div>
        <div class="report-rate-bar"><div class="report-rate-fill" style="width:${donePct}%;background:var(--success)"></div></div>
      </td>
    </tr>`;
  }).join('');
}

function renderReportTask(filteredTasks) {
  const tbody = document.getElementById('reportTaskBody');
  if (filteredTasks.length === 0) { tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--text-light);padding:20px">データがありません</td></tr>'; return; }
  const sorted = [...filteredTasks].sort((a,b) => {
    if (!a.deadline) return 1; if (!b.deadline) return -1;
    return a.deadline.localeCompare(b.deadline);
  });
  tbody.innerHTML = sorted.map(t => {
    const est = +t.estHours || 0;
    const act = +t.actHours || 0;
    const diff = est > 0 ? act - est : null;
    const over = diff !== null && diff > 0;
    return `<tr class="${t.status==='完了'?'is-done':''}">
      <td class="task-name-cell"><span class="task-name-link" onclick="openTaskDetail('${t.id}')">${escapeHTML(t.title)}</span></td>
      <td>${t.projectId ? `<span style="display:inline-flex;align-items:center;gap:5px;"><span style="width:8px;height:8px;border-radius:50%;background:${projectColor(t.projectId)};flex-shrink:0"></span>${projectName(t.projectId)}</span>` : '—'}</td>
      <td>👤 ${escapeHTML(t.assignee||'—')}</td>
      <td>${fmtDate(t.deadline)}</td>
      <td class="hours-cell">${fmtHours(t.estHours)}</td>
      <td class="hours-cell ${over?'hours-over':act>0?'hours-ok':''}">${fmtHours(t.actHours)}</td>
      <td class="hours-cell ${over?'hours-over':''}">
        ${diff !== null ? (diff > 0 ? `+${diff}h` : diff < 0 ? `${diff}h` : '±0h') : '—'}
      </td>
      <td><span class="badge badge-status-${t.status}">${t.status}</span></td>
    </tr>`;
  }).join('');
}

document.getElementById('reportFilterProject').addEventListener('change', renderReport);

/* ===================================================================
   プロジェクト モーダル
=================================================================== */
let editingProjectId = null;
let selectedColor = '#4f46e5';

function openProjectModal(id) {
  editingProjectId = id || null;
  const form = document.getElementById('projectForm');
  form.reset();
  selectedColor = '#4f46e5';
  document.querySelectorAll('.color-dot').forEach(d => d.classList.toggle('active', d.dataset.color === selectedColor));
  document.getElementById('projectColor').value = selectedColor;

  if (id) {
    const p = projects.find(p => p.id === id);
    if (!p) return;
    document.getElementById('projectId').value          = p.id;
    document.getElementById('projectName').value        = p.name;
    document.getElementById('projectStartDate').value   = p.startDate || '';
    document.getElementById('projectEndDate').value     = p.endDate || '';
    document.getElementById('projectStatus').value      = p.status;
    document.getElementById('projectDescription').value = p.description || '';
    selectedColor = p.color || '#4f46e5';
    document.getElementById('projectColor').value = selectedColor;
    document.querySelectorAll('.color-dot').forEach(d => d.classList.toggle('active', d.dataset.color === selectedColor));
    document.getElementById('projectModalTitle').textContent = 'プロジェクトを編集';
    document.getElementById('projectSubmitBtn').textContent  = '更新する';
  } else {
    document.getElementById('projectModalTitle').textContent = 'プロジェクトを追加';
    document.getElementById('projectSubmitBtn').textContent  = '登録する';
  }
  document.getElementById('projectModalOverlay').classList.add('open');
}

function closeProjectModal() {
  document.getElementById('projectModalOverlay').classList.remove('open');
}

document.querySelectorAll('.color-dot').forEach(dot => {
  dot.addEventListener('click', () => {
    selectedColor = dot.dataset.color;
    document.getElementById('projectColor').value = selectedColor;
    document.querySelectorAll('.color-dot').forEach(d => d.classList.toggle('active', d === dot));
  });
});

document.getElementById('projectForm').addEventListener('submit', e => {
  e.preventDefault();
  const now = Date.now();
  const data = {
    name:        document.getElementById('projectName').value.trim(),
    startDate:   document.getElementById('projectStartDate').value,
    endDate:     document.getElementById('projectEndDate').value,
    status:      document.getElementById('projectStatus').value,
    description: document.getElementById('projectDescription').value.trim(),
    color:       document.getElementById('projectColor').value,
  };
  if (editingProjectId) {
    const idx = projects.findIndex(p => p.id === editingProjectId);
    if (idx !== -1) projects[idx] = { ...projects[idx], ...data, updatedAt: now };
  } else {
    projects.push({ id: genId(), ...data, createdAt: now, updatedAt: now });
  }
  saveData();
  closeProjectModal();
  renderProjects();
  renderDashboard();
});

/* ===================================================================
   タスク モーダル
=================================================================== */
let editingTaskId = null;

function openTaskModal(id, defaultProjectId) {
  editingTaskId = id || null;
  const form = document.getElementById('taskForm');
  form.reset();
  document.getElementById('taskProgressValue').textContent = '0';
  document.getElementById('taskProgress').value = 0;
  document.getElementById('taskProgress').disabled = false;

  updateProjectSelects();

  if (id) {
    const t = tasks.find(t => t.id === id);
    if (!t) return;
    document.getElementById('taskId').value         = t.id;
    document.getElementById('taskTitle').value      = t.title;
    document.getElementById('taskProject').value    = t.projectId || '';
    document.getElementById('taskAssignee').value   = t.assignee || '';
    document.getElementById('taskPriority').value   = t.priority;
    document.getElementById('taskStatus').value     = t.status;
    document.getElementById('taskStartDate').value  = t.startDate || '';
    document.getElementById('taskDeadline').value   = t.deadline || '';
    document.getElementById('taskEstHours').value   = t.estHours !== null && t.estHours !== undefined ? t.estHours : '';
    document.getElementById('taskActHours').value   = t.actHours !== null && t.actHours !== undefined ? t.actHours : '';
    document.getElementById('taskDescription').value = t.description || '';
    document.getElementById('taskNotes').value      = t.notes || '';
    document.getElementById('taskProgress').value   = t.progress || 0;
    document.getElementById('taskProgressValue').textContent = t.progress || 0;
    applyStatusToProgress(t.status);
    document.getElementById('taskModalTitle').textContent = 'タスクを編集';
    document.getElementById('taskSubmitBtn').textContent  = '更新する';
  } else {
    if (defaultProjectId) document.getElementById('taskProject').value = defaultProjectId;
    document.getElementById('taskModalTitle').textContent = 'タスクを追加';
    document.getElementById('taskSubmitBtn').textContent  = '登録する';
  }
  document.getElementById('taskModalOverlay').classList.add('open');
}

function closeTaskModal() {
  document.getElementById('taskModalOverlay').classList.remove('open');
}

const taskStatusSel = document.getElementById('taskStatus');
const taskProgressInput = document.getElementById('taskProgress');
const taskProgressValue = document.getElementById('taskProgressValue');

taskProgressInput.addEventListener('input', () => {
  taskProgressValue.textContent = taskProgressInput.value;
});
taskStatusSel.addEventListener('change', () => applyStatusToProgress(taskStatusSel.value));

function applyStatusToProgress(status) {
  if (status === '未実施') {
    taskProgressInput.value = 0; taskProgressValue.textContent = '0'; taskProgressInput.disabled = true;
  } else if (status === '完了') {
    taskProgressInput.value = 100; taskProgressValue.textContent = '100'; taskProgressInput.disabled = true;
  } else {
    taskProgressInput.disabled = false;
  }
}

document.getElementById('taskForm').addEventListener('submit', e => {
  e.preventDefault();
  const now = Date.now();
  const estRaw = document.getElementById('taskEstHours').value;
  const actRaw = document.getElementById('taskActHours').value;
  const data = {
    title:       document.getElementById('taskTitle').value.trim(),
    projectId:   document.getElementById('taskProject').value || null,
    assignee:    document.getElementById('taskAssignee').value.trim(),
    priority:    document.getElementById('taskPriority').value,
    status:      document.getElementById('taskStatus').value,
    startDate:   document.getElementById('taskStartDate').value,
    deadline:    document.getElementById('taskDeadline').value,
    estHours:    estRaw !== '' ? parseFloat(estRaw) : null,
    actHours:    actRaw !== '' ? parseFloat(actRaw) : null,
    progress:    parseInt(taskProgressInput.value, 10),
    description: document.getElementById('taskDescription').value.trim(),
    notes:       document.getElementById('taskNotes').value.trim(),
  };
  if (editingTaskId) {
    const idx = tasks.findIndex(t => t.id === editingTaskId);
    if (idx !== -1) tasks[idx] = { ...tasks[idx], ...data, updatedAt: now };
  } else {
    tasks.push({ id: genId(), ...data, createdAt: now, updatedAt: now });
  }
  saveData();
  closeTaskModal();
  refreshCurrentView();
});

/* ===================================================================
   タスク詳細
=================================================================== */
function openTaskDetail(id) {
  const t = tasks.find(t => t.id === id);
  if (!t) return;
  const est = +t.estHours || 0;
  const act = +t.actHours || 0;
  const over = est > 0 && act > est;
  const prog = t.progress || 0;
  const p = t.projectId ? projects.find(p => p.id === t.projectId) : null;

  document.getElementById('taskDetailTitle').textContent = t.title;
  const hoursWidth = est > 0 ? Math.min(Math.round(act/est*100), 100) : 0;
  document.getElementById('taskDetailBody').innerHTML = `
    <div class="detail-grid">
      <div class="detail-item"><label>プロジェクト</label>
        <p>${p ? `<span style="display:inline-flex;align-items:center;gap:6px;"><span style="width:10px;height:10px;border-radius:50%;background:${p.color};display:inline-block"></span>${escapeHTML(p.name)}</span>` : '—'}</p>
      </div>
      <div class="detail-item"><label>担当者</label><p>👤 ${escapeHTML(t.assignee||'未設定')}</p></div>
      <div class="detail-item"><label>優先度</label><p><span class="badge badge-priority-${t.priority}">${t.priority}</span></p></div>
      <div class="detail-item"><label>ステータス</label><p><span class="badge badge-status-${t.status}">${t.status}</span></p></div>
      <div class="detail-item"><label>開始日</label><p>${fmtDate(t.startDate)}</p></div>
      <div class="detail-item"><label>期限</label>
        <p style="${isOverdue(t.deadline,t.status)?'color:var(--danger);font-weight:700;':''}">
          ${fmtDate(t.deadline)} ${t.deadline && t.status!=='完了' ? daysRemainingHTML(t.deadline,t.status) : ''}
        </p>
      </div>
    </div>
    <hr class="detail-divider">
    <div style="margin-bottom:16px;">
      <label style="display:block;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--text-light);margin-bottom:6px;">進捗</label>
      <div class="detail-progress-wrap">
        <div class="detail-progress-track"><div class="detail-progress-fill${prog>=100?' full':''}" style="width:${prog}%"></div></div>
        <span class="detail-progress-pct${prog>=100?' full':''}">${prog}%</span>
      </div>
    </div>
    <hr class="detail-divider">
    <div style="margin-bottom:16px;">
      <label style="display:block;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--text-light);margin-bottom:6px;">工数</label>
      <div style="display:flex;gap:24px;font-size:14px;margin-bottom:8px;">
        <span>予定: <strong>${fmtHours(t.estHours)}</strong></span>
        <span>実績: <strong class="${over?'hours-over':act>0?'hours-ok':''}">${fmtHours(t.actHours)}</strong></span>
        ${est > 0 ? `<span>差異: <strong class="${over?'hours-over':''}">${act>0?(act-est>0?'+':'')+(act-est)+'h':'—'}</strong></span>` : ''}
      </div>
      ${est > 0 ? `
      <div class="hours-compare">
        <div class="hours-compare-track" style="height:18px;border-radius:8px;">
          <div class="hours-compare-est" style="width:100%"></div>
          <div class="hours-compare-act${over?' over':''}" style="width:${hoursWidth}%"></div>
        </div>
        <div style="font-size:11px;color:var(--text-muted);margin-top:4px;display:flex;justify-content:space-between;">
          <span>0h</span><span>${est}h（予定）</span>
        </div>
      </div>` : ''}
    </div>
    ${t.description ? `<hr class="detail-divider"><div style="margin-bottom:16px;"><label style="display:block;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--text-light);margin-bottom:6px;">作業説明</label><p style="font-size:14px;line-height:1.7;white-space:pre-wrap;">${escapeHTML(t.description)}</p></div>` : ''}
    ${t.notes ? `<hr class="detail-divider"><div><label style="display:block;font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:.05em;color:var(--text-light);margin-bottom:6px;">備考</label><p style="font-size:14px;line-height:1.7;white-space:pre-wrap;">${escapeHTML(t.notes)}</p></div>` : ''}
    <hr class="detail-divider">
    <div style="display:flex;gap:10px;justify-content:flex-end;">
      <button class="btn btn-secondary" onclick="closeTaskDetail()">閉じる</button>
      <button class="btn btn-primary" onclick="closeTaskDetail();openTaskModal('${t.id}')">編集する</button>
    </div>`;
  document.getElementById('taskDetailOverlay').classList.add('open');
}

function closeTaskDetail() {
  document.getElementById('taskDetailOverlay').classList.remove('open');
}

/* ===================================================================
   プロジェクト詳細
=================================================================== */
function openProjectDetail(id) {
  const p = projects.find(p => p.id === id);
  if (!p) return;
  const ptasks = tasks.filter(t => t.projectId === id);
  const done = ptasks.filter(t => t.status === '完了').length;
  const pct = ptasks.length > 0 ? Math.round(done/ptasks.length*100) : 0;
  const est = ptasks.reduce((s,t) => s+(+t.estHours||0),0);
  const act = ptasks.reduce((s,t) => s+(+t.actHours||0),0);
  const overdue = ptasks.filter(t => isOverdue(t.deadline, t.status));

  document.getElementById('projectDetailTitle').textContent = p.name;
  let tasksHTML = '';
  if (ptasks.length > 0) {
    tasksHTML = `<table class="task-table" style="margin-top:0"><thead><tr>
      <th>タスク名</th><th>担当者</th><th>期限</th><th>残り</th><th>予定工数</th><th>実績工数</th><th>ステータス</th>
    </tr></thead><tbody>` +
    ptasks.map(t => `<tr class="${t.status==='完了'?'is-done':''}">
      <td class="task-name-cell"><span class="task-name-link" onclick="closeProjectDetail();openTaskDetail('${t.id}')">${escapeHTML(t.title)}</span></td>
      <td>👤 ${escapeHTML(t.assignee||'—')}</td>
      <td>${fmtDate(t.deadline)}</td>
      <td>${daysRemainingHTML(t.deadline,t.status)}</td>
      <td class="hours-cell">${fmtHours(t.estHours)}</td>
      <td class="hours-cell">${fmtHours(t.actHours)}</td>
      <td><span class="badge badge-status-${t.status}">${t.status}</span></td>
    </tr>`).join('') + '</tbody></table>';
  }

  document.getElementById('projectDetailBody').innerHTML = `
    <div class="detail-grid">
      <div class="detail-item"><label>ステータス</label><p><span class="badge badge-status-${p.status}">${p.status}</span></p></div>
      <div class="detail-item"><label>期間</label><p>${fmtDate(p.startDate)} 〜 ${fmtDate(p.endDate)}</p></div>
      <div class="detail-item"><label>タスク数</label><p>全${ptasks.length}件（完了 ${done}件）</p></div>
      <div class="detail-item"><label>工数</label><p>予定 ${est}h ／ 実績 ${act}h</p></div>
    </div>
    ${p.description ? `<hr class="detail-divider"><p style="font-size:14px;line-height:1.7;white-space:pre-wrap;margin-bottom:16px;">${escapeHTML(p.description)}</p>` : ''}
    <hr class="detail-divider">
    <div style="margin-bottom:16px;">
      <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--text-muted);margin-bottom:4px;"><span>完了率 ${pct}%</span><span>${done}/${ptasks.length}</span></div>
      <div class="project-progress-bar-track" style="height:10px;"><div class="project-progress-bar-fill" style="width:${pct}%;background:${p.color};height:100%"></div></div>
    </div>
    ${overdue.length > 0 ? `<div style="margin-bottom:12px;padding:10px 12px;border-radius:8px;background:#fff5f5;border-left:3px solid var(--danger);font-size:13px;color:var(--danger);font-weight:700;">⚠️ 期限超過タスクが${overdue.length}件あります</div>` : ''}
    <hr class="detail-divider">
    <h3 style="font-size:14px;font-weight:700;margin-bottom:12px;">タスク一覧</h3>
    <div class="table-wrap">${tasksHTML || '<p class="empty-sub" style="padding:20px 0">このプロジェクトにタスクがありません</p>'}</div>
    <hr class="detail-divider">
    <div style="display:flex;gap:10px;justify-content:flex-end;">
      <button class="btn btn-secondary" onclick="closeProjectDetail()">閉じる</button>
      <button class="btn btn-ghost" onclick="openTaskModal(null,'${p.id}')">タスクを追加</button>
      <button class="btn btn-primary" onclick="closeProjectDetail();openProjectModal('${p.id}')">編集する</button>
    </div>`;
  document.getElementById('projectDetailOverlay').classList.add('open');
}

function closeProjectDetail() {
  document.getElementById('projectDetailOverlay').classList.remove('open');
}

/* ===================================================================
   削除
=================================================================== */
let deleteType = null;
let deleteId = null;

function confirmDelete(type, id) {
  deleteType = type; deleteId = id;
  const msg = type === 'project'
    ? 'このプロジェクトを削除しますか？（タスクは削除されません）'
    : 'このタスクを削除しますか？この操作は元に戻せません。';
  document.getElementById('deleteMessage').textContent = msg;
  document.getElementById('deleteOverlay').classList.add('open');
}

function closeDeleteConfirm() {
  document.getElementById('deleteOverlay').classList.remove('open');
  deleteType = null; deleteId = null;
}

document.getElementById('deleteConfirmBtn').addEventListener('click', () => {
  if (deleteType === 'project') {
    projects = projects.filter(p => p.id !== deleteId);
    // タスクのprojectIdをクリア
    tasks = tasks.map(t => t.projectId === deleteId ? { ...t, projectId: null } : t);
  } else if (deleteType === 'task') {
    tasks = tasks.filter(t => t.id !== deleteId);
  }
  saveData();
  closeDeleteConfirm();
  refreshCurrentView();
});

/* ===================================================================
   オーバーレイクリックで閉じる
=================================================================== */
['projectModalOverlay','taskModalOverlay','taskDetailOverlay','projectDetailOverlay','deleteOverlay'].forEach(id => {
  const el = document.getElementById(id);
  el.addEventListener('click', e => { if (e.target === el) el.classList.remove('open'); });
});

/* ===================================================================
   現在のビューを更新
=================================================================== */
function refreshCurrentView() {
  const active = document.querySelector('.nav-tab.active')?.dataset.view;
  if (active === 'dashboard')  renderDashboard();
  if (active === 'projects')   renderProjects();
  if (active === 'tasks')      renderTasks();
  if (active === 'report')     renderReport();
  // ダッシュボードは常に最新に
  if (active !== 'dashboard') renderDashboard();
}

/* ===================================================================
   初期描画
=================================================================== */
renderDashboard();
updateProjectSelects();

import { TicketManager, createDemoManager } from './core.js';

const STORAGE_KEY = 'maintainly-data-v1';
const $ = selector => document.querySelector(selector);
const make = (tag, className, text) => {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
};
const dateLabel = date => new Date(date + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const nowLabel = iso => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const severityName = { 1: 'Critical', 2: 'High', 3: 'Medium', 4: 'Low' };
const statusName = { OPEN: 'Open', IN_PROGRESS: 'In progress', CLOSED: 'Closed' };
const statusClass = { OPEN: 'status-open', IN_PROGRESS: 'status-progress', CLOSED: 'status-closed' };
let manager, editingId = null, dateFilter = null, toastTimeout;

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(manager.snapshot()));
    $('#saveIndicator').textContent = 'Saved in this browser';
  } catch (err) {
    $('#saveIndicator').textContent = 'Storage unavailable';
    showToast('Browser storage is unavailable. Export your data as JSON.', true);
  }
}
function start() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    manager = saved ? new TicketManager(JSON.parse(saved)) : createDemoManager();
  } catch (err) {
    manager = createDemoManager();
    showToast('Saved data was invalid. Sample requests were loaded.', true);
  }
  save(); render();
}
function showToast(message, isError = false) {
  const toast = $('#toast');
  toast.textContent = message;
  toast.className = 'toast show' + (isError ? ' error' : '');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => { toast.className = 'toast'; }, 3500);
}
function severityBadge(severity) {
  return make('span', 'severity-tag severity-' + severity, severityName[severity]);
}
function renderStats() {
  const stats = manager.stats();
  $('#statOpen').textContent = stats.open;
  $('#statProgress').textContent = stats.inProgress;
  $('#statClosed').textContent = stats.closed;
  $('#statOverdue').textContent = stats.overdue;
  $('#totalCount').textContent = manager.all().length;
}
function renderPriority() {
  const root = $('#nextJob');
  root.replaceChildren();
  const next = manager.next();
  if (!next) {
    root.append(make('div', 'next-label', 'ALL CAUGHT UP'));
    root.append(make('p', 'empty-line', 'No requests are waiting to be dispatched.'));
  } else {
    const top = make('div', 'next-header');
    top.append(make('span', 'next-label', 'NEXT RECOMMENDED JOB'), severityBadge(next.severity));
    const line = make('div', 'next-ticket');
    const info = make('div');
    info.append(make('strong', '', next.title));
    info.append(make('small', '', next.id + ' · Due ' + dateLabel(next.dueDate)));
    line.append(info, make('span', 'next-circle', '↗'));
    root.append(top, line);
  }
  const list = $('#priorityList');
  list.replaceChildren();
  const items = manager.priorityOrder().slice(1, 4);
  if (!items.length) list.append(make('div', 'empty-line', 'No additional open requests in the queue.'));
  items.forEach((ticket, idx) => {
    const row = make('div', 'priority-row');
    row.append(make('span', 'rank', String(idx + 2).padStart(2, '0')));
    row.append(make('span', 'rank-title', ticket.title));
    row.append(make('span', 'rank-id', ticket.id));
    row.append(severityBadge(ticket.severity));
    list.append(row);
  });
  $('#dispatchBtn').disabled = !next;
}
function renderActivity() {
  const activity = manager.all().flatMap(t => t.history.map(h => ({ ...h, id: t.id, title: t.title })));
  activity.sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
  const root = $('#activityList');
  root.replaceChildren();
  for (const item of activity.slice(0, 5)) {
    const cls = item.action.includes('Closed') ? 'closed' : item.action.includes('Dispatched') ? 'dispatched' : '';
    const row = make('div', 'activity-item');
    row.append(make('span', 'activity-icon ' + cls, cls === 'closed' ? '✓' : cls === 'dispatched' ? '→' : '+'));
    const main = make('div', 'activity-main');
    main.append(make('strong', '', item.action + ' · ' + item.id));
    main.append(make('span', '', item.title));
    row.append(main, make('time', 'activity-when', nowLabel(item.at)));
    root.append(row);
  }
  if (!activity.length) root.append(make('div', 'empty-line', 'No activity yet.'));
}
function filteredTickets() {
  const query = $('#searchInput').value.trim().toLowerCase();
  let all = !dateFilter && /^m\d+$/.test(query)
    ? [manager.get(query.toUpperCase())].filter(Boolean) : manager.all();
  if (dateFilter) {
    const eligible = new Set(manager.dueBetween(dateFilter[0], dateFilter[1]).map(t => t.id));
    all = all.filter(t => eligible.has(t.id));
  }
  const status = $('#statusFilter').value;
  if (query && !(/^m\d+$/.test(query) && !dateFilter))
    all = all.filter(t => [t.id, t.title, t.description].some(val => val.toLowerCase().includes(query)));
  if (status !== 'ALL') all = all.filter(t => t.status === status);
  all.sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.id.localeCompare(b.id));
  return all;
}
function renderTickets() {
  const tickets = filteredTickets();
  const root = $('#ticketsTable');
  root.replaceChildren();
  for (const ticket of tickets) {
    const row = make('tr');
    const request = make('td');
    request.append(make('span', 'ticket-title', ticket.title), make('span', 'ticket-id', ticket.id));
    const severity = make('td');
    severity.append(severityBadge(ticket.severity));
    const due = make('td', '', dateLabel(ticket.dueDate));
    const status = make('td');
    status.append(make('span', 'status-pill ' + statusClass[ticket.status], statusName[ticket.status]));
    const actions = make('td');
    const buttons = make('div', 'table-actions');
    const edit = make('button', 'table-action', ticket.status === 'CLOSED' ? 'View' : 'Edit');
    edit.type = 'button';
    edit.dataset.action = 'edit';
    edit.dataset.id = ticket.id;
    buttons.append(edit);
    if (ticket.status !== 'CLOSED') {
      const close = make('button', 'table-action close', 'Close');
      close.type = 'button';
      close.dataset.action = 'close';
      close.dataset.id = ticket.id;
      buttons.append(close);
    }
    actions.append(buttons);
    row.append(request, severity, due, status, actions);
    root.append(row);
  }
  if (!tickets.length) {
    const row = make('tr');
    const cell = make('td', 'empty-line', 'No requests match your filters.');
    cell.colSpan = 5; row.append(cell); root.append(row);
  }
  $('#tableFooter').textContent = tickets.length + ' of ' + manager.all().length + ' requests shown' + (dateFilter ? ' · AVL date filter active (open and in-progress only)' : '');
}
function render() { renderStats(); renderPriority(); renderActivity(); renderTickets(); }
function openTicket(id = null) {
  editingId = id;
  const form = $('#ticketForm'); form.reset();
  const ticket = id ? manager.get(id) : null;
  $('#modalTitle').textContent = ticket ? (ticket.status === 'CLOSED' ? 'View' : 'Edit') + ' request · ' + ticket.id : 'New request';
  $('#saveTicketBtn').textContent = ticket ? 'Save changes' : 'Create request';
  form.elements.title.value = ticket?.title ?? '';
  form.elements.severity.value = String(ticket?.severity ?? 3);
  form.elements.dueDate.value = ticket?.dueDate ?? new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  form.elements.description.value = ticket?.description ?? '';
  const isClosed = ticket?.status === 'CLOSED';
  for (const name of ['title', 'severity', 'dueDate', 'description']) form.elements[name].disabled = isClosed;
  $('#saveTicketBtn').hidden = isClosed;
  $('#ticketDialog').showModal();
}
function submitForm(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const ticket = {
    title: form.elements.title.value,
    severity: Number(form.elements.severity.value),
    dueDate: form.elements.dueDate.value,
    description: form.elements.description.value,
  };
  try {
    const result = editingId ? manager.update(editingId, ticket) : manager.add(ticket);
    save(); render(); $('#ticketDialog').close();
    showToast(result.id + (editingId ? ' updated successfully.' : ' created successfully.'));
  } catch (err) { showToast(err.message, true); }
}
function downloadJSON() {
  const blob = new Blob([JSON.stringify(manager.snapshot(), null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'maintainly-requests.json'; a.click();
  URL.revokeObjectURL(url); showToast('Exported a JSON backup of your tickets.');
}
async function importJSON(file) {
  if (!file) return;
  try {
    if (file.size > 5 * 1024 * 1024) throw new Error('Import file is too large.');
    const data = JSON.parse(await file.text());
    const candidate = new TicketManager(data);
    if (!confirm('Replace existing data with ' + candidate.all().length + ' imported tickets?')) return;
    manager = candidate; dateFilter = null;
    $('#dateFrom').value = ''; $('#dateTo').value = '';
    save(); render(); showToast('Imported ticket data successfully.');
  } catch (err) { showToast('Import failed: ' + err.message, true); }
  finally { $('#importFile').value = ''; }
}
$('#addTicketBtn').addEventListener('click', () => openTicket());
$('#closeDialog').addEventListener('click', () => $('#ticketDialog').close());
$('#cancelDialog').addEventListener('click', () => $('#ticketDialog').close());
$('#ticketForm').addEventListener('submit', submitForm);
$('#searchInput').addEventListener('input', renderTickets);
$('#statusFilter').addEventListener('change', renderTickets);
$('#ticketsTable').addEventListener('click', e => {
  const btn = e.target.closest('button[data-action]');
  if (!btn) return;
  const id = btn.dataset.id;
  if (btn.dataset.action === 'edit') { openTicket(id); return; }
  if (btn.dataset.action === 'close') {
    if (!confirm('Close request ' + id + '? It will remain in the history.')) return;
    try { manager.close(id); save(); render(); showToast(id + ' closed successfully.'); }
    catch (err) { showToast(err.message, true); }
  }
});
$('#dispatchBtn').addEventListener('click', () => {
  const ticket = manager.next();
  if (!ticket || !confirm('Dispatch ' + ticket.id + ' — ' + ticket.title + '?')) return;
  try { manager.dispatch(); save(); render(); showToast(ticket.id + ' is now in progress.'); }
  catch (err) { showToast(err.message, true); }
});
$('#applyDates').addEventListener('click', () => {
  const from = $('#dateFrom').value, to = $('#dateTo').value;
  if (!from || !to) { showToast('Select both a start and end date.', true); return; }
  try { manager.dueBetween(from, to); dateFilter = [from, to]; renderTickets(); showToast('AVL date filter applied.'); }
  catch (err) { showToast(err.message, true); }
});
$('#clearDates').addEventListener('click', () => {
  dateFilter = null; $('#dateFrom').value = ''; $('#dateTo').value = ''; renderTickets();
});
$('#resetDemoBtn').addEventListener('click', () => {
  if (!confirm('Replace all requests with the six sample tickets? Export a backup first if needed.')) return;
  manager = createDemoManager(); dateFilter = null;
  $('#dateFrom').value = ''; $('#dateTo').value = ''; $('#searchInput').value = '';
  $('#statusFilter').value = 'ALL';
  save(); render(); showToast('Demo requests restored.');
});
$('#exportBtn').addEventListener('click', downloadJSON);
$('#importBtn').addEventListener('click', () => $('#importFile').click());
$('#importFile').addEventListener('change', e => importJSON(e.target.files[0]));
for (const link of document.querySelectorAll('.nav-item')) link.addEventListener('click', () => {
  document.querySelectorAll('.nav-item').forEach(item => item.classList.remove('selected'));
  link.classList.add('selected');
});
start();

/**
 * Smart Maintenance - core algorithms (no framework or server required).
 * Priority: (severity, due_date, created_at, id); lower values first.
 * The heap holds OPEN work; the AVL tree holds OPEN and IN_PROGRESS work.
 */
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
function compareKeys(a, b) {
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] < b[i]) return -1;
    if (a[i] > b[i]) return 1;
  }
  return 0;
}
function priorityKey(ticket) { return [ticket.severity, ticket.dueDate, ticket.createdAt, ticket.id]; }
export class IndexedMinHeap {
  constructor(getTicket) { this.getTicket = getTicket; this.ids = []; this.positions = new Map(); }
  get size() { return this.ids.length; }
  peek() { return this.ids[0] ?? null; }
  has(id) { return this.positions.has(id); }
  _less(a, b) { return compareKeys(priorityKey(this.getTicket(a)), priorityKey(this.getTicket(b))) < 0; }
  _swap(a, b) {
    if (a === b) return;
    [this.ids[a], this.ids[b]] = [this.ids[b], this.ids[a]];
    this.positions.set(this.ids[a], a);
    this.positions.set(this.ids[b], b);
  }
  _up(i) {
    while (i > 0) {
      const parent = Math.floor((i - 1) / 2);
      if (!this._less(this.ids[i], this.ids[parent])) break;
      this._swap(i, parent);
      i = parent;
    }
    return i;
  }
  _down(i) {
    while (true) {
      const left = 2 * i + 1, right = left + 1;
      let best = i;
      if (left < this.size && this._less(this.ids[left], this.ids[best])) best = left;
      if (right < this.size && this._less(this.ids[right], this.ids[best])) best = right;
      if (best === i) break;
      this._swap(i, best);
      i = best;
    }
  }
  insert(id) {
    if (this.has(id)) throw new Error('Ticket already in heap');
    this.positions.set(id, this.size);
    this.ids.push(id);
    this._up(this.size - 1);
  }
  remove(id) {
    const index = this.positions.get(id);
    if (index === undefined) return false;
    const last = this.ids.length - 1;
    this._swap(index, last);
    this.ids.pop();
    this.positions.delete(id);
    if (index < this.size) this._down(this._up(index));
    return true;
  }
  pop() { const id = this.peek(); if (id !== null) this.remove(id); return id; }
  reprioritize(id) { const index = this.positions.get(id); if (index !== undefined) this._down(this._up(index)); }
  validate() {
    if (this.positions.size !== this.ids.length) return false;
    for (let i = 0; i < this.ids.length; i += 1) {
      if (this.positions.get(this.ids[i]) !== i) return false;
      if (i > 0 && this._less(this.ids[i], this.ids[Math.floor((i - 1) / 2)])) return false;
    }
    return true;
  }
}
class AVLNode {
  constructor(date, id) { this.key = [date, id]; this.left = null; this.right = null; this.height = 1; }
}
const height = node => node?.height ?? 0;
function refresh(node) { node.height = Math.max(height(node.left), height(node.right)) + 1; }
function rotateRight(y) {
  const x = y.left; y.left = x.right; x.right = y;
  refresh(y); refresh(x); return x;
}
function rotateLeft(x) {
  const y = x.right; x.right = y.left; y.left = x;
  refresh(x); refresh(y); return y;
}
function rebalance(node) {
  refresh(node);
  const balance = height(node.left) - height(node.right);
  if (balance > 1) {
    if (height(node.left.left) < height(node.left.right)) node.left = rotateLeft(node.left);
    return rotateRight(node);
  }
  if (balance < -1) {
    if (height(node.right.right) < height(node.right.left)) node.right = rotateRight(node.right);
    return rotateLeft(node);
  }
  return node;
}
function minNode(node) { while (node.left) node = node.left; return node; }
export class AVLDateIndex {
  constructor() { this.root = null; this.size = 0; }
  has(date, id) {
    const key = [date, id];
    let node = this.root;
    while (node) {
      const diff = compareKeys(key, node.key);
      if (diff === 0) return true;
      node = diff < 0 ? node.left : node.right;
    }
    return false;
  }
  insert(date, id) {
    if (this.has(date, id)) throw new Error('Date index already contains ticket');
    const key = [date, id];
    const insertNode = node => {
      if (!node) return new AVLNode(date, id);
      if (compareKeys(key, node.key) < 0) node.left = insertNode(node.left);
      else node.right = insertNode(node.right);
      return rebalance(node);
    };
    this.root = insertNode(this.root); this.size += 1;
  }
  remove(date, id) {
    if (!this.has(date, id)) return false;
    const key = [date, id];
    const removeNode = (node, target) => {
      if (!node) return null;
      const diff = compareKeys(target, node.key);
      if (diff < 0) node.left = removeNode(node.left, target);
      else if (diff > 0) node.right = removeNode(node.right, target);
      else if (!node.left || !node.right) return node.left ?? node.right;
      else {
        const successor = minNode(node.right);
        node.key = [...successor.key];
        node.right = removeNode(node.right, successor.key);
      }
      return rebalance(node);
    };
    this.root = removeNode(this.root, key);
    this.size -= 1; return true;
  }
  range(from, to) {
    if (from > to) return [];
    const output = [];
    const visit = node => {
      if (!node) return;
      if (node.key[0] >= from) visit(node.left);
      if (node.key[0] >= from && node.key[0] <= to) output.push(node.key[1]);
      if (node.key[0] <= to) visit(node.right);
    };
    visit(this.root); return output;
  }
  allIds() { return this.range('0000-01-01', '9999-12-31'); }
  validate() {
    const visit = (node, lower, upper) => {
      if (!node) return { ok: true, height: 0, count: 0 };
      if ((lower && compareKeys(node.key, lower) <= 0) || (upper && compareKeys(node.key, upper) >= 0))
        return { ok: false };
      const left = visit(node.left, lower, node.key);
      const right = visit(node.right, node.key, upper);
      if (!left.ok || !right.ok) return { ok: false };
      const h = Math.max(left.height, right.height) + 1;
      return { ok: Math.abs(left.height - right.height) <= 1 && node.height === h,
        height: h, count: left.count + right.count + 1 };
    };
    const result = visit(this.root, null, null);
    return result.ok && result.count === this.size;
  }
}
export function validDate(value) {
  if (typeof value !== 'string' || !datePattern.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function copy(ticket) {
  return ticket ? { ...ticket, history: ticket.history.map(item => ({ ...item })) } : null;
}
function validateInput({ title, severity, dueDate, description = '' }) {
  if (typeof title !== 'string' || title.trim().length < 3 || title.trim().length > 100)
    throw new Error('Title must be between 3 and 100 characters.');
  if (!Number.isInteger(Number(severity)) || Number(severity) < 1 || Number(severity) > 4)
    throw new Error('Severity must be from 1 (critical) to 4 (low).');
  if (!validDate(dueDate)) throw new Error('Enter a valid due date.');
  if (typeof description !== 'string' || description.length > 500)
    throw new Error('Description must be 500 characters or fewer.');
}
export class TicketManager {
  constructor(snapshot) {
    this.records = new Map();
    this.heap = new IndexedMinHeap(id => this.records.get(id));
    this.dateIndex = new AVLDateIndex();
    this.nextNumber = 101;
    if (snapshot) this.restore(snapshot);
  }
  _index(ticket) {
    if (ticket.status === 'OPEN') this.heap.insert(ticket.id);
    if (ticket.status !== 'CLOSED') this.dateIndex.insert(ticket.dueDate, ticket.id);
  }
  add({ title, severity, dueDate, description = '' }) {
    validateInput({ title, severity, dueDate, description });
    const now = new Date().toISOString();
    const id = 'M' + this.nextNumber++;
    const ticket = { id, title: title.trim(), severity: Number(severity), dueDate,
      description: description.trim(), status: 'OPEN', createdAt: now, updatedAt: now,
      completedAt: null, history: [{ at: now, action: 'Created request' }] };
    this.records.set(id, ticket); this._index(ticket);
    return copy(ticket);
  }
  get(id) { return copy(this.records.get(id)); }
  all() { return [...this.records.values()].map(copy); }
  next() { return this.get(this.heap.peek()); }
  dispatch() {
    const id = this.heap.pop();
    if (id === null) return null;
    const ticket = this.records.get(id);
    const now = new Date().toISOString();
    ticket.status = 'IN_PROGRESS'; ticket.updatedAt = now;
    ticket.history.push({ at: now, action: 'Dispatched to technician' });
    return copy(ticket);
  }
  update(id, changes) {
    const ticket = this.records.get(id);
    if (!ticket) throw new Error('Ticket not found.');
    if (ticket.status === 'CLOSED') throw new Error('Closed tickets cannot be changed.');
    const title = changes.title ?? ticket.title;
    const severity = changes.severity ?? ticket.severity;
    const dueDate = changes.dueDate ?? ticket.dueDate;
    const description = changes.description ?? ticket.description;
    validateInput({ title, severity, dueDate, description });
    if (ticket.dueDate !== dueDate) this.dateIndex.remove(ticket.dueDate, id);
    ticket.title = title.trim(); ticket.severity = Number(severity);
    ticket.dueDate = dueDate; ticket.description = description.trim();
    if (!this.dateIndex.has(ticket.dueDate, id)) this.dateIndex.insert(ticket.dueDate, id);
    if (ticket.status === 'OPEN') this.heap.reprioritize(id);
    ticket.updatedAt = new Date().toISOString();
    ticket.history.push({ at: ticket.updatedAt, action: 'Updated request details' });
    return copy(ticket);
  }
  close(id) {
    const ticket = this.records.get(id);
    if (!ticket) throw new Error('Ticket not found.');
    if (ticket.status === 'CLOSED') throw new Error('Ticket is already closed.');
    if (ticket.status === 'OPEN') this.heap.remove(id);
    this.dateIndex.remove(ticket.dueDate, id);
    const now = new Date().toISOString();
    ticket.status = 'CLOSED'; ticket.updatedAt = now; ticket.completedAt = now;
    ticket.history.push({ at: now, action: 'Closed request' });
    return copy(ticket);
  }
  dueBetween(from, to) {
    if (!validDate(from) || !validDate(to)) throw new Error('Select valid start and end dates.');
    if (from > to) throw new Error('Start date must be on or before end date.');
    return this.dateIndex.range(from, to).map(id => this.get(id));
  }
  priorityOrder() {
    return this.heap.ids.map(id => this.get(id))
      .sort((a, b) => compareKeys(priorityKey(a), priorityKey(b)));
  }
  stats() {
    const result = { open: 0, inProgress: 0, closed: 0, overdue: 0 };
    const d = new Date();
    const today = [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'),
      String(d.getDate()).padStart(2, '0')].join('-');
    for (const item of this.records.values()) {
      if (item.status === 'OPEN') result.open++;
      else if (item.status === 'IN_PROGRESS') result.inProgress++;
      else result.closed++;
      if (item.status !== 'CLOSED' && item.dueDate < today) result.overdue++;
    }
    return result;
  }
  snapshot() { return { version: 1, nextNumber: this.nextNumber, tickets: this.all() }; }
  restore(snapshot) {
    if (!snapshot || snapshot.version !== 1 || !Array.isArray(snapshot.tickets) || snapshot.tickets.length > 5000)
      throw new Error('Invalid saved data format.');
    const newRecords = new Map();
    let maxNumber = 100;
    for (const input of snapshot.tickets) {
      validateInput(input);
      if (!/^M\d+$/.test(input.id) || newRecords.has(input.id)) throw new Error('Invalid or duplicate ticket ID.');
      if (!['OPEN', 'IN_PROGRESS', 'CLOSED'].includes(input.status)) throw new Error('Invalid ticket status.');
      if (typeof input.createdAt !== 'string' || Number.isNaN(Date.parse(input.createdAt)))
        throw new Error('Invalid creation timestamp.');
      const ticket = { id: input.id, title: input.title.trim(), severity: Number(input.severity),
        dueDate: input.dueDate, description: input.description ?? '', status: input.status,
        createdAt: input.createdAt, updatedAt: input.updatedAt ?? input.createdAt,
        completedAt: input.completedAt ?? null, history: Array.isArray(input.history) ? input.history : [] };
      newRecords.set(ticket.id, ticket);
      maxNumber = Math.max(maxNumber, Number(input.id.slice(1)));
    }
    this.records = newRecords;
    this.heap = new IndexedMinHeap(id => this.records.get(id));
    this.dateIndex = new AVLDateIndex();
    for (const ticket of this.records.values()) this._index(ticket);
    this.nextNumber = Math.max(maxNumber + 1, Number(snapshot.nextNumber) || 101);
    if (!this.verify()) throw new Error('Imported data failed consistency checks.');
  }
  verify() {
    if (!this.heap.validate() || !this.dateIndex.validate()) return false;
    const openIds = new Set(this.all().filter(t => t.status === 'OPEN').map(t => t.id));
    const activeIds = new Set(this.all().filter(t => t.status !== 'CLOSED').map(t => t.id));
    if (openIds.size !== this.heap.size || activeIds.size !== this.dateIndex.size) return false;
    return [...openIds].every(id => this.heap.has(id)) &&
      [...activeIds].every(id => this.dateIndex.has(this.records.get(id).dueDate, id));
  }
}
function offsetDate(days) {
  const today = new Date();
  const utc = new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate() + days));
  return utc.toISOString().slice(0, 10);
}
export function createDemoManager() {
  const manager = new TicketManager();
  const examples = [
    ['Emergency stop circuit fault', 1, 1, 'Machine does not stop when the emergency button is pressed.'],
    ['Conveyor drive jam', 2, 0, 'Drive motor trips while the conveyor is loaded.'],
    ['Temperature sensor unstable', 3, 4, 'Temperature readings fluctuate during warm-up.'],
    ['Filter inspection', 4, -2, 'Routine inspection on the air handling unit.'],
    ['Cooling buffer sensor adjustment', 2, 2, 'Photoelectric sensor needs alignment.'],
    ['Inspect panel indicator lights', 4, 8, 'Check indicator lamp operation during maintenance.'],
  ];
  for (const [title, severity, days, description] of examples)
    manager.add({ title, severity, dueDate: offsetDate(days), description });
  return manager;
}
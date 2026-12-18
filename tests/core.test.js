import test from 'node:test';
import assert from 'node:assert/strict';
import { AVLDateIndex, IndexedMinHeap, TicketManager, createDemoManager } from '../js/core.js';

const add = (m, title, severity, dueDate) => m.add({ title, severity, dueDate });

test('severity is ordered before due date, then creation and ID', () => {
  const m = new TicketManager();
  add(m, 'Routine checks', 4, '2026-01-01');
  const emergency = add(m, 'Safety circuit faulty', 1, '2026-12-31');
  add(m, 'Motor requires service', 2, '2026-05-20');
  assert.equal(m.next().id, emergency.id);
  assert.equal(m.dispatch().id, emergency.id);
  assert.equal(m.get(emergency.id).status, 'IN_PROGRESS');
  assert.equal(m.heap.has(emergency.id), false);
  assert.equal(m.dateIndex.has(emergency.dueDate, emergency.id), true);
  assert.equal(m.verify(), true);
});

test('priority and due-date changes rebalance heap and AVL indexes', () => {
  const m = new TicketManager();
  const first = add(m, 'Change filters', 3, '2026-04-20');
  const second = add(m, 'Replace belt', 4, '2026-04-12');
  m.update(second.id, { severity: 1, dueDate: '2026-04-01' });
  assert.equal(m.next().id, second.id);
  assert.deepEqual(m.dueBetween('2026-04-01', '2026-04-10').map(t => t.id), [second.id]);
  assert.equal(m.dateIndex.has('2026-04-12', second.id), false);
  assert.equal(m.dateIndex.has('2026-04-20', first.id), true);
  assert.equal(m.verify(), true);
});

test('closing a ticket removes active indexes but retains history', () => {
  const m = new TicketManager();
  const ticket = add(m, 'Test dashboard', 2, '2026-04-09');
  m.close(ticket.id);
  assert.equal(m.get(ticket.id).status, 'CLOSED');
  assert.equal(m.next(), null);
  assert.deepEqual(m.dueBetween('2026-01-01', '2026-12-31'), []);
  assert.equal(m.verify(), true);
  assert.throws(() => m.close(ticket.id), /already closed/);
});

test('AVL handles rotations, deletion and date ranges', () => {
  const avl = new AVLDateIndex();
  for (let i = 0; i < 150; i += 1)
    avl.insert('2026-02-' + String((i % 28) + 1).padStart(2, '0'), 'M' + i);
  assert.equal(avl.validate(), true);
  assert.equal(avl.range('2026-02-03', '2026-02-03').length, 6);
  for (let i = 0; i < 150; i += 2)
    assert.equal(avl.remove('2026-02-' + String((i % 28) + 1).padStart(2, '0'), 'M' + i), true);
  assert.equal(avl.size, 75);
  assert.equal(avl.validate(), true);
});

test('indexed heap maintains mappings during arbitrary removals', () => {
  const records = new Map();
  const h = new IndexedMinHeap(id => records.get(id));
  for (let i = 0; i < 95; i += 1) {
    const id = 'M' + i;
    records.set(id, { id, severity: 1 + (i % 4), dueDate: '2026-05-01', createdAt: String(i).padStart(3, '0') });
    h.insert(id);
  }
  for (let i = 0; i < 95; i += 3) h.remove('M' + i);
  assert.equal(h.validate(), true);
  let previous = null;
  while (h.size) {
    const id = h.pop(), ticket = records.get(id);
    const key = [ticket.severity, ticket.dueDate, ticket.createdAt, ticket.id];
    if (previous) assert.ok(previous.join('|') <= key.join('|'));
    previous = key;
  }
  assert.equal(h.validate(), true);
});

test('saving and restoring tickets recreates all indexes', () => {
  const m = createDemoManager();
  m.dispatch();
  const snapshot = JSON.parse(JSON.stringify(m.snapshot()));
  const restored = new TicketManager(snapshot);
  assert.deepEqual(restored.stats(), m.stats());
  assert.equal(restored.next().id, m.next().id);
  assert.equal(restored.verify(), true);
  assert.ok(restored.add({ title: 'New sensor', severity: 2, dueDate: '2027-01-01' }).id);
});

test('invalid fields and date ordering are rejected', () => {
  const m = new TicketManager();
  assert.throws(() => add(m, 'A', 1, '2027-01-01'), /Title/);
  assert.throws(() => add(m, 'Valid title', 6, '2027-01-01'), /Severity/);
  assert.throws(() => add(m, 'Valid title', 2, '2026-02-30'), /valid due date/);
  assert.throws(() => m.dueBetween('2027-01-01', '2026-01-01'), /Start date/);
});

test('many randomized operations retain indexes and correct minimum', () => {
  const m = new TicketManager();
  let seed = 123456789;
  const rand = () => { seed = (1664525 * seed + 1013904223) >>> 0; return seed / (2 ** 32); };
  const date = () => '2027-01-' + String(1 + Math.floor(rand() * 28)).padStart(2, '0');
  for (let n = 0; n < 450; n += 1) {
    const active = m.all().filter(t => t.status !== 'CLOSED');
    const op = rand();
    if (op < 0.45 || active.length === 0)
      add(m, 'Request number ' + n, 1 + Math.floor(rand() * 4), date());
    else if (op < 0.72) {
      const item = active[Math.floor(rand() * active.length)];
      m.update(item.id, { severity: 1 + Math.floor(rand() * 4), dueDate: date() });
    } else if (op < 0.88) {
      const item = active[Math.floor(rand() * active.length)];
      m.close(item.id);
    } else m.dispatch();
    assert.equal(m.verify(), true, 'failed at iteration ' + n);
    const open = m.all().filter(t => t.status === 'OPEN');
    open.sort((a, b) => a.severity - b.severity || a.dueDate.localeCompare(b.dueDate) || a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    assert.equal(m.next()?.id, open[0]?.id);
  }
});

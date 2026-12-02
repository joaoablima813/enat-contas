import test from 'node:test';
import assert from 'node:assert/strict';
import { addTicket, resolveLead, handleTickets } from '../netlify/lib/tickets.mjs';

const memStore = () => {
  const db = new Map();
  return { db, get: async (k) => (db.has(k) ? structuredClone(db.get(k)) : null), setJSON: async (k, v) => { db.set(k, structuredClone(v)); } };
};
const list = async (store) => (await (await handleTickets(new Request('http://x/api/tickets'), 'tickets', store)).json()).tickets;

test('first load turns unanswered client messages into tickets', async () => {
  const store = memStore();
  store.db.set('pedidos', [{ token: 'T1', at: 1 }, { token: 'T2', at: 2 }]);
  store.db.set('pedido-T1', { nome: 'Ana', lead: 'L1', chatAt: 300, enatAt: 100 });
  store.db.set('chat-T1', [{ de: 'c', texto: 'antiga', at: 50 }, { de: 'e', texto: 'ok', at: 100 }, { de: 'c', texto: 'olá?', at: 300 }]);
  store.db.set('pedido-T2', { nome: 'Rui', lead: 'L2', chatAt: 100, enatAt: 200 });
  const t = await list(store);
  assert.equal(t.length, 1);
  assert.deepEqual(t[0].itens.map((i) => i.texto), ['olá?']);
});

test('one open ticket per client; replying resolves it and the next message opens a new one', async () => {
  const store = memStore();
  store.db.set('tickets', []);
  await addTicket(store, { cliente: 'Ana', lead: 'L1', tipo: 'msg', texto: 'olá' });
  await addTicket(store, { cliente: 'Ana', lead: 'L1', tipo: 'revisao', texto: 'trocar marca', quote: 7, numero: 'ORC-7' });
  await addTicket(store, { cliente: 'Rui', quote: 9, tipo: 'adjudicar', texto: '' });
  let t = await list(store);
  assert.deepEqual(t.map((x) => [x.cliente, x.itens.length]), [['Ana', 2], ['Rui', 1]]);
  await resolveLead(store, 'L1');
  await addTicket(store, { cliente: 'Ana', lead: 'L1', tipo: 'msg', texto: 'mais uma' });
  t = await list(store);
  assert.equal(t.filter((x) => x.cliente === 'Ana' && !x.resolvido).length, 1);
  assert.equal(t.find((x) => x.resolvido).como, 'Respondido na app');
  const id = t.find((x) => x.cliente === 'Rui').id;
  const r = await (await handleTickets(new Request('http://x/api/tickets/estado', { method: 'POST', body: JSON.stringify({ id, resolvido: true }) }), 'tickets/estado', store)).json();
  assert.ok(r.ticket.resolvido);
  const r2 = await (await handleTickets(new Request('http://x/api/tickets/estado', { method: 'POST', body: JSON.stringify({ id, resolvido: false }) }), 'tickets/estado', store)).json();
  assert.equal(r2.ticket.resolvido, undefined);
});

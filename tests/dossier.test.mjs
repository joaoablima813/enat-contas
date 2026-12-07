import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { handleDossier, runRelatorios, textoRelatorio } from '../netlify/lib/dossier.mjs';

const require = createRequire(import.meta.url);
globalThis.window = globalThis;
require('../public/poupanca-math.js');
const { pvSavings, hpSavings } = globalThis.EnatPoupanca;

const memStore = () => {
  const m = new Map();
  return { m, async get(k, o) { const v = m.get(k); return v === undefined ? null : o?.type === 'json' ? JSON.parse(v) : v; }, async setJSON(k, v) { m.set(k, JSON.stringify(v)); }, async set(k, v) { m.set(k, v); },
    async list({ prefix }) { return { blobs: [...m.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }; } };
};

test('fotovoltaico: poupança, marcos e retorno', () => {
  const s = pvSavings({ kwp: 5, prodAnual: 7000, auto: .7, preco: .2, venda: .05, inv: 6000, inc: 0, deg: 0 });
  assert.ok(Math.abs(s.ano1 - 7000 * (.7 * .2 + .3 * .05)) < .01);
  assert.ok(Math.abs(s.marcos[10] - s.ano1 * 10) < .1);
  assert.equal(s.payback, Math.round(6000 / s.ano1 * 10) / 10);
  assert.equal(s.mensal.length, 12);
  assert.ok(Math.abs(s.mensal.reduce((a, b) => a + b, 0) - s.ano1) < .1);
});

test('fotovoltaico: o autoconsumo não poupa mais do que a fatura', () => {
  const s = pvSavings({ kwp: 10, prodAnual: 14000, auto: 1, preco: .2, venda: 0, inv: 1, faturaMensal: 50, inc: 0, deg: 0 });
  assert.equal(s.ano1, 50 * 12 * .9);
});

test('bomba de calor: custo antes e depois', () => {
  const s = hpSavings({ tipo: 'aqs', pessoas: 4, fonte: 'eletrico', preco: .2, cop: 3, inv: 2000, inc: 0 });
  const util = 4 * 50 * 35 * 1.163 * 365 / 1000;
  assert.ok(Math.abs(s.custoAntes - util / .95 * .22) < .02);
  assert.ok(Math.abs(s.custoDepois - util / 3 * .2) < .02);
  assert.ok(s.payback > 0);
});

test('dossier/enviar: junta o PDF e as fichas e regista o sistema', async () => {
  const store = memStore(), sent = [];
  const fetcher = async (u) => u.endsWith('fichas.json') ? new Response(JSON.stringify([{ id: 'ficha-a', marca: 'M', serie: 'S', ficheiro: 'a.pdf' }])) : new Response(new Uint8Array([37, 80, 68, 70]));
  const req = new Request('https://x.test/api/dossier/enviar', { method: 'POST', body: JSON.stringify({ obra: 'o1', to: 'cliente@exemplo.pt', nome: 'Ana Silva', pdf: Buffer.from('%PDF-1').toString('base64'), fichas: ['ficha-a', '../etc'], sistema: { kwp: 5, prod: 7000, sn: 'ABC123', plataforma: 'AlphaCloud' } }) });
  const r = await handleDossier(req, 'dossier/enviar', store, { fetcher, send: async (m) => sent.push(m), total: async () => 1234 });
  assert.equal(r.status, 200);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].attachments.length, 2);
  assert.match(sent[0].text, /Olá Ana/);
  const reg = await store.get('dossier/o1', { type: 'json' });
  assert.equal(reg.totalInicial, 1234);
  assert.equal(reg.sistema.prod, 7000);
});

test('dossier/enviar: recusa email inválido', async () => {
  const req = new Request('https://x.test/api/dossier/enviar', { method: 'POST', body: JSON.stringify({ obra: 'o1', to: 'x', pdf: 'AA' }) });
  const r = await handleDossier(req, 'dossier/enviar', memStore(), { send: async () => {} });
  assert.equal(r.status, 400);
});

test('relatório anual: só ao fim de um ano, com a produção real', async () => {
  const store = memStore(), sent = [], t0 = Date.UTC(2026, 0, 1);
  await store.setJSON('dossier/o1', { obra: 'o1', to: 'c@e.pt', nome: 'Rui', enviadoEm: t0, sistema: { prod: 7000, auto: .7, preco: .2, venda: .05, sn: 'ABC123' }, totalInicial: 100, relatorios: [] });
  let r = await runRelatorios(store, { now: t0 + 200 * 864e5, send: async (m) => sent.push(m), total: async () => 5000 });
  assert.equal(sent.length, 0);
  r = await runRelatorios(store, { now: t0 + 366 * 864e5, send: async (m) => sent.push(m), total: async () => 7300 });
  assert.equal(r.enviados, 1);
  assert.match(sent[0].text, /7200 kWh|7 200 kWh/);
  r = await runRelatorios(store, { now: t0 + 367 * 864e5, send: async (m) => sent.push(m), total: async () => 7400 });
  assert.equal(sent.length, 1);
  const reg = await store.get('dossier/o1', { type: 'json' });
  assert.equal(reg.relatorios[0].kwh, 7200);
});

test('texto do relatório avisa quando produz abaixo do previsto', () => {
  const t = textoRelatorio({ nome: 'Rui Sá' }, { ano: 1, kwh: 5000, previsto: 7000, poupanca: 900, totalKwh: 5000, poupancaTotal: 900 });
  assert.match(t, /abaixo do esperado/);
});

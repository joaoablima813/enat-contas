import test from 'node:test';
import assert from 'node:assert/strict';
import { contas } from '../netlify/lib/extratos.mjs';

const doc = (id, tipo, numero, data, total, extra = {}) => ({ id, forn: 'erges', tipo, numero, data, total, liquida: [], extrato: null, ...extra });

test('conta corrente: a dívida é faturas menos recibos; o extrato é só informação', () => {
  const docs = [
    doc('1', 'fatura', 'FT 2026/249', '2026-05-13', 1529.6),
    doc('2', 'fatura', 'FT 2026/355', '2026-08-04', 2999.72),
    doc('3', 'fatura', 'FT 2026/402', '2026-09-21', 2714.3),
    doc('4', 'recibo', 'RC 2026/344', '2026-09-22', 2714.3),
    doc('5', 'recibo', 'RC 2026/443', '2026-12-07', 2999.72, { liquida: [{ numero: 'FT 2026/355', valor: 2999.72 }] }),
    // extrato de 30/09 com o saldo das três faturas e uma fatura que só aparece no extrato
    doc('6', 'extrato', '', '2026-09-30', 7243.62, { extrato: { data: '2026-09-30', saldo: 7243.62 + 100, pendentes: [
      { numero: 'FT 2026/249', valor: 1529.6 }, { numero: 'FT 2026/355', valor: 2999.72 }, { numero: 'FT 2026/402', valor: 2714.3 }, { numero: 'FT 2026/300', valor: 100 }] } }),
    // o extrato lido também como «fatura» sem número não conta
    doc('7', 'fatura', '', '2026-09-30', 7343.62),
  ];
  const c = contas({ docs: Object.fromEntries(docs.map((d) => [d.id, d])), emails: {}, manual: {} }).erges;
  assert.equal(c.divida, 1529.6, 'só a FT 249 fica por pagar');
  assert.equal(c.pago, 2999.72 + 2714.3);
  assert.equal(c.faturas.length, 3, 'faturas só do extrato não entram na conta');
  assert.equal(c.extrato.saldo, 7343.62);
  assert.deepEqual(c.extrato.pendentes.map((p) => p.pago), [false, true, true, false], 'extrato mostra o estado de hoje de cada fatura');
});

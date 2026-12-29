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

test('conta corrente: fatura paga na app conta já como paga; o recibo que chega depois só confirma', () => {
  const docs = [
    doc('1', 'fatura', 'FT 2026/100', '2026-10-01', 500),
    doc('2', 'fatura', 'FT 2026/101', '2026-10-02', 500),
  ];
  const est = { docs: Object.fromEntries(docs.map((d) => [d.id, d])), emails: {}, manual: { 'erges|FT2026/101': { pago: true, em: '2026-10-05' } } };
  let c = contas(est).erges;
  assert.equal(c.divida, 500); assert.equal(c.pago, 500);
  assert.match(c.faturas.find((f) => f.numero === 'FT 2026/101').como, /recibo ainda não chegou/);
  // chega um recibo de 500 € sem lista de faturas: é da FT 101 (já paga na app), não paga a FT 100
  est.docs['3'] = doc('3', 'recibo', 'RC 2026/50', '2026-10-06', 500);
  c = contas(est).erges;
  assert.equal(c.divida, 500, 'não desconta 2 vezes'); assert.equal(c.pago, 500);
  assert.equal(c.faturas.find((f) => f.numero === 'FT 2026/100').pago, false);
  assert.match(c.faturas.find((f) => f.numero === 'FT 2026/101').como, /confirmada pelo recibo RC 2026\/50/);
});

test('a fatura que só veio como link no email (TOConline) guarda o link para se abrir', () => {
  const docs = { a: doc('a', 'fatura', 'FT 2026/491', '2026-11-23', 8566.74, { mid: 'm1', h: null, doTexto: true }), b: doc('b', 'fatura', 'FT 2026/500', '2026-11-24', 10, { mid: 'm2', h: 'abc' }) };
  const emails = { m1: { links: [{ txt: 'Política de privacidade', url: 'https://x.pt/privacidade' }, { txt: 'Consultar documento', url: 'https://app25.toconline.pt/public-document/tok' }] }, m2: { links: [{ txt: 'Consultar documento', url: 'https://y/doc' }] } };
  const f = contas({ docs, emails, manual: {} }).erges.faturas;
  assert.equal(f.find((x) => x.numero === 'FT 2026/491').link, 'https://app25.toconline.pt/public-document/tok');
  assert.equal(f.find((x) => x.numero === 'FT 2026/500').link, undefined, 'com PDF abre o PDF');
});

test('Massivecontrol entra nos extratos (e os avisos de leads da MA Media não)', () => {
  const docs = { a: { id: 'a', forn: 'mamedia', tipo: 'fatura', numero: 'FT 2026/12', data: '2026-12-01', total: 123, liquida: [], extrato: null } };
  const c = contas({ docs, emails: {}, manual: {} }).mamedia;
  assert.equal(c.nome, 'Massivecontrol - Unipessoal, Lda (MA Media)');
  assert.equal(c.divida, 123);
});

test('só os emails da Massivecontrol contam como desse fornecedor', async () => {
  const { FORN } = await import('../netlify/lib/extratos.mjs');
  const f = FORN.find((x) => x.id === 'mamedia');
  assert.ok(f.re.test('MASSIVECONTROL - UNIPESSOAL, LDA'));
  assert.ok(!f.re.test('MA Media · Nova lead: Maria Sousa'), 'lead notifications are not supplier documents');
});

test('um recibo sem lista que paga várias faturas de uma vez (mensalidades) paga as mais antigas que somam o valor', () => {
  const d = (id, tipo, numero, data, total) => ({ id, forn: 'mamedia', tipo, numero, data, total, liquida: [], extrato: null });
  const docs = [d('1', 'fatura', 'FT 2026/88', '2026-04-27', 602.7), d('2', 'fatura', 'FT 2026/117', '2026-05-27', 602.7), d('3', 'fatura', 'FT 2026/139', '2026-06-29', 602.7),
    d('4', 'recibo', 'RC 2026/94', '2026-08-01', 602.7), d('5', 'recibo', 'RC 2026/108', '2026-09-06', 1205.4), d('6', 'fatura', 'FT 2026/225', '2026-09-28', 602.7), d('7', 'nota-credito', 'NC 2026/29', '2026-10-29', 492)];
  const c = contas({ docs: Object.fromEntries(docs.map((x) => [x.id, x])), emails: {}, manual: {} }).mamedia;
  assert.deepEqual(c.faturas.map((f) => [f.numero, f.pago ? f.como : 'por pagar']), [['FT 2026/225', 'por pagar'], ['FT 2026/139', 'recibo RC 2026/108'], ['FT 2026/117', 'recibo RC 2026/108'], ['FT 2026/88', 'recibo RC 2026/94']]);
  assert.equal(c.pago, 1808.1);
  assert.equal(c.divida, 110.7, 'por pagar menos a nota de crédito');
});

test('uma nota de crédito marcada como já usada não desconta outra vez na dívida', () => {
  const docs = { 1: { id: '1', forn: 'mamedia', tipo: 'fatura', numero: 'FT 2026/273', data: '2026-12-14', total: 602.7, liquida: [], extrato: null }, 2: { id: '2', forn: 'mamedia', tipo: 'nota-credito', numero: 'NC 2026/29', data: '2026-10-29', total: 492, liquida: [], extrato: null } };
  assert.equal(contas({ docs, emails: {}, manual: {} }).mamedia.divida, 110.7);
  assert.equal(contas({ docs, emails: {}, manual: { 'mamedia|NC2026/29': { usada: true } } }).mamedia.divida, 602.7);
});

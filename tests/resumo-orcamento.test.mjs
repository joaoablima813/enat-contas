import test from 'node:test';
import assert from 'node:assert/strict';
import { resumoOrcamento } from '../netlify/lib/resumo-orcamento.mjs';
import { portalHtml } from '../netlify/lib/portal.mjs';

test('quote summary: air conditioning says monosplit/multisplit and the brand', () => {
  assert.deepEqual(resumoOrcamento({ topics: ['Ar condicionado'], brand: 'DAIKIN', lines: [{ kind: 'Equipamento', description: 'Unidade exterior multisplit 5,2 kW, 2 saídas' }] }), { titulo: 'Ar condicionado multisplit', marca: 'Daikin' });
  assert.deepEqual(resumoOrcamento({ topics: ['Ar condicionado'], lines: [{ kind: 'Equipamento', description: 'Mural 2,5 kW – conjunto interior + exterior', catalog: { brand: 'MITSUBISHI ELECTRIC' } }] }), { titulo: 'Ar condicionado monosplit', marca: 'Mitsubishi Electric' });
  assert.deepEqual(resumoOrcamento({ topics: ['Ar condicionado'], lines: [{ kind: 'Equipamento', description: 'Samsung Wind-Free 3,5 kW' }] }), { titulo: 'Ar condicionado monosplit', marca: 'Samsung' });
  assert.deepEqual(resumoOrcamento({ topics: ['Bomba de calor AQS'], lines: [{ kind: 'Equipamento', description: 'Ariston Nuos 200 L' }] }), { titulo: 'Bomba de calor AQS', marca: 'Ariston' });
});

test('client page: each quote card shows what it is, the brand and the value', () => {
  const at = Date.now();
  const p = { nome: 'Ana', propostas: [
    { token: 't1', quote: 1, numero: 'ORC 1', titulo: 'Ar condicionado multisplit', marca: 'Daikin', total: 3200, at },
    { token: 't2', quote: 2, numero: 'ORC 2', titulo: 'Ar condicionado monosplit', marca: 'LG', total: 1900, at: at - 1 },
  ] };
  const h = portalHtml('abc', p, {}, [], '', [], []);
  assert.match(h, /Ar condicionado multisplit<\/b><small class="marca">Marca: <b>Daikin/);
  assert.match(h, /Ar condicionado monosplit<\/b><small class="marca">Marca: <b>LG/);
  assert.match(h, /3200,00|3 200,00|3 200,00/);
});

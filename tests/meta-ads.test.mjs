import test from 'node:test';
import assert from 'node:assert/strict';
import { leadsDe, linhasParaDias, syncMetaAds, resumoMetaAds } from '../netlify/lib/meta-ads.mjs';

const mem = () => { const m = new Map(); return { m, get: async (k) => (m.has(k) ? m.get(k) : null), setJSON: async (k, v) => m.set(k, v) }; };

test('meta-ads: leads come from the form lead action', () => {
  assert.equal(leadsDe([{ action_type: 'link_click', value: '9' }, { action_type: 'lead', value: '3' }]), 3);
  assert.equal(leadsDe([{ action_type: 'onsite_conversion.lead_grouped', value: '2' }]), 2);
  assert.equal(leadsDe(undefined), 0);
  const d = linhasParaDias([{ date_start: '2026-11-24', campaign_id: 'c1', spend: '4.081', impressions: '500', inline_link_clicks: '7', actions: [{ action_type: 'lead', value: '2' }] }]);
  assert.deepEqual(d, { '2026-11-24': { c1: { custo: 4.08, impressoes: 500, cliques: 7, leads: 2 } } });
});

test('meta-ads: sync asks Meta for the period (a year the first time), keeps campaign names and ad set budgets', async () => {
  const pedidos = [];
  const fetcher = async (url) => {
    pedidos.push(url);
    const u = new URL(url);
    let data = [];
    if (u.pathname.endsWith('/insights')) {
      const tr = JSON.parse(u.searchParams.get('time_range'));
      if (tr.until === '2026-11-25') data = [{ date_start: '2026-11-25', campaign_id: 'c1', campaign_name: 'Bomba de calor', spend: '6.1', impressions: '900', inline_link_clicks: '10', actions: [{ action_type: 'lead', value: '3' }] }];
    } else if (u.pathname.endsWith('/campaigns')) data = [{ id: 'c1', name: 'Bomba de calor', effective_status: 'ACTIVE' }, { id: 'c2', name: 'Ar condicionado', effective_status: 'ACTIVE' }];
    else if (u.pathname.endsWith('/adsets')) data = [{ campaign_id: 'c1', effective_status: 'ACTIVE', daily_budget: '700' }, { campaign_id: 'c2', effective_status: 'ACTIVE', daily_budget: '300' }];
    return new Response(JSON.stringify({ data }), { status: 200 });
  };
  const store = mem(), now = Date.parse('2026-11-25T15:00:00Z');
  assert.equal((await syncMetaAds(store, { token: '', now, fetcher })).ok, false, 'without token it does nothing');
  const r = await syncMetaAds(store, { token: 'tk', now, fetcher });
  assert.equal(r.ok, true);
  const insights = pedidos.filter((u) => u.includes('/insights'));
  assert.equal(insights.length, 5, 'a year is asked in blocks of 90 days');
  assert.ok(insights.every((u) => u.includes('act_979729728332462') && u.includes('time_increment=1') && u.includes('level=campaign')));
  const info = store.m.get('info');
  assert.deepEqual(info.campanhas.c1, { nome: 'Bomba de calor', estado: 'ACTIVE', orcamentoDia: 7 });
  assert.equal(info.campanhas.c2.orcamentoDia, 3);

  const res = resumoMetaAds(store.m.get('dias'), info, 7, { now });
  assert.equal(res.resumo.custo, 6.1);
  assert.equal(res.resumo.leads, 3);
  assert.equal(res.resumo.custoPorLead, 2.03);
  assert.equal(res.dias.length, 7);
  assert.deepEqual(res.campanhas.map((c) => [c.nome, c.custo, c.leads]), [['Bomba de calor', 6.1, 3], ['Ar condicionado', 0, 0]], 'active campaigns show even without spend');
  // Filtrar uma campanha: os gráficos e o resumo ficam só com ela; a lista continua com todas.
  const so2 = resumoMetaAds(store.m.get('dias'), info, 7, { now, campanha: 'c2' });
  assert.equal(so2.resumo.custo, 0);
  assert.equal(so2.campanhas.length, 2);
  // Sincronizações seguintes só pedem os últimos dias.
  pedidos.length = 0;
  await syncMetaAds(store, { token: 'tk', now, fetcher });
  assert.equal(pedidos.filter((u) => u.includes('/insights')).length, 1);
});

test('meta-ads: Meta errors are reported', async () => {
  const fetcher = async () => new Response(JSON.stringify({ error: { message: 'Invalid OAuth access token' } }), { status: 400 });
  await assert.rejects(syncMetaAds(mem(), { token: 'x', fetcher }), /Invalid OAuth/);
});

test('meta-ads: imports the Ads Manager report (PT or EN, ad set rows summed per campaign and day)', async () => {
  const { importarRelatorioMeta, lerRelatorioMeta, numeroRelatorio, diaRelatorio } = await import('../netlify/lib/meta-ads.mjs');
  assert.equal(numeroRelatorio('1.234,56'), 1234.56);
  assert.equal(numeroRelatorio('1,234.56'), 1234.56);
  assert.equal(numeroRelatorio('3,5'), 3.5);
  assert.equal(diaRelatorio('29/11/2026'), '2026-11-29');
  assert.equal(diaRelatorio('2026-11-29'), '2026-11-29');
  const pt = [
    ['Nome da campanha', 'Nome do conjunto de anúncios', 'Dia', 'Entrega da campanha', 'Valor usado (EUR)', 'Impressões', 'Cliques na ligação', 'Leads'],
    ['Bomba de calor', 'BC 1', '2026-11-28', 'active', '4,10', '500', '6', '1'],
    ['Bomba de calor', 'BC 2', '2026-11-28', 'active', '2,90', '300', '4', ''],
    ['Ar condicionado', 'AC', '2026-11-28', 'inactive', '3', '200', '2', '0'],
    ['', '', '', '', '10', '1000', '12', '1'],
  ];
  const r = lerRelatorioMeta(pt);
  assert.deepEqual(JSON.parse(JSON.stringify(r.dias['2026-11-28']['n:Bomba de calor'])), { custo: 7, impressoes: 800, cliques: 10, leads: 1 });
  assert.equal(r.campanhas['n:Ar condicionado'].estado, 'PAUSED');
  assert.throws(() => lerRelatorioMeta([['Valor usado (EUR)'], ['3']]), /Nome da campanha/);

  const store = mem();
  store.m.set('info', { conta: '1', campanhas: { c1: { nome: 'Bomba de calor', estado: 'ACTIVE', orcamentoDia: 7 } } });
  store.m.set('dias', { '2026-11-28': { c1: { custo: 99, impressoes: 1, cliques: 1, leads: 9 } }, '2026-11-20': { c1: { custo: 5, impressoes: 1, cliques: 1, leads: 0 } } });
  const en = [['Campaign name', 'Day', 'Amount spent (EUR)', 'Impressions', 'Link clicks', 'Leads'], ['Bomba de calor', '2026-11-28', '7', '800', '10', '1'], ['Novo', '2026-11-29', '1.5', '50', '1', '0']];
  const out = await importarRelatorioMeta(store, en, { now: Date.parse('2026-12-01T10:00:00Z') });
  assert.equal(out.ok, true); assert.equal(out.dias, 2); assert.equal(out.de, '2026-11-28');
  const dias = store.m.get('dias'), info = store.m.get('info');
  assert.equal(dias['2026-11-28'].c1.custo, 7, 'same name reuses the API campaign id and replaces the day');
  assert.equal(dias['2026-11-20'].c1.custo, 5, 'days outside the report are kept');
  assert.equal(info.campanhas.c1.orcamentoDia, 7);
  assert.equal(info.campanhas['n:Novo'].nome, 'Novo');
  assert.equal(info.fonte, 'relatorio');
  const res = resumoMetaAds(dias, info, 7, { now: Date.parse('2026-12-01T10:00:00Z') });
  assert.equal(res.resumo.custo, 8.5);
});

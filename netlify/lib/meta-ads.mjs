// Meta Ads (Facebook/Instagram): gasto, leads e cliques de cada campanha, por dia, lidos da Marketing API.
// - syncMetaAds: pede à Meta os últimos dias (ou o último ano, na primeira vez) e guarda no blob «meta-ads».
// - resumoMetaAds: junta os dias de um período, por campanha, para o ecrã «Meta Ads» da app.
// Precisa de META_ADS_TOKEN (token de utilizador de sistema com ads_read; segredo no Netlify).
export const CONTA = () => String(process.env.META_AD_ACCOUNT || '979729728332462').replace(/^act_/, '');
const VERSAO = () => process.env.META_API_VERSION || 'v21.0';
const dia = (t) => new Date(t).toISOString().slice(0, 10);
const r2 = (v) => Math.round((Number(v) || 0) * 100) / 100;

// Leads de formulário: a Meta devolve-as em «actions» com tipos diferentes conforme o anúncio.
const TIPOS_LEAD = ['lead', 'onsite_conversion.lead_grouped', 'leadgen_grouped', 'offsite_conversion.fb_pixel_lead'];
export function leadsDe(actions) {
  const a = Array.isArray(actions) ? actions : [];
  for (const t of TIPOS_LEAD) { const x = a.find((y) => y.action_type === t); if (x) return Number(x.value) || 0; }
  return 0;
}

async function graph(path, params, { token, fetcher = fetch } = {}) {
  let url = `https://graph.facebook.com/${VERSAO()}/${path}?` + new URLSearchParams({ ...params, access_token: token });
  const out = [];
  for (let pag = 0; url && pag < 50; pag++) {
    const r = await fetcher(url);
    const j = await r.json().catch(() => ({}));
    if (!r.ok || j.error) throw new Error('Meta: ' + (j.error?.message || 'HTTP ' + r.status));
    out.push(...(j.data || []));
    url = j.paging?.next || '';
  }
  return out;
}

// Linhas da Meta (uma por campanha e dia) → { 'AAAA-MM-DD': { idCampanha: {...} } }.
export function linhasParaDias(linhas) {
  const dias = {};
  for (const l of linhas) {
    const d = l.date_start;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) continue;
    (dias[d] ||= {})[l.campaign_id] = {
      custo: r2(l.spend), impressoes: Number(l.impressions) || 0, cliques: Number(l.inline_link_clicks) || 0, leads: leadsDe(l.actions),
    };
  }
  return dias;
}

export async function syncMetaAds(store, { token = process.env.META_ADS_TOKEN, now = Date.now(), fetcher = fetch, dias: nDias } = {}) {
  if (!token) return { ok: false, erro: 'Falta ligar a conta da Meta (META_ADS_TOKEN).' };
  const conta = CONTA();
  const atual = (await store.get('dias', { type: 'json' }).catch(() => null)) || {};
  // Primeira vez: o último ano. Depois: os últimos 4 dias (a Meta ainda acerta leads atribuídas até 7 dias depois do clique, por isso 8).
  const n = nDias || (Object.keys(atual).length ? 8 : 366);
  const linhas = [];
  for (let fim = now; fim > now - n * 864e5; fim -= 90 * 864e5) {
    const ini = Math.max(now - (n - 1) * 864e5, fim - 89 * 864e5);
    linhas.push(...await graph(`act_${conta}/insights`, {
      level: 'campaign', time_increment: '1', limit: '500',
      fields: 'campaign_id,campaign_name,spend,impressions,inline_link_clicks,actions',
      time_range: JSON.stringify({ since: dia(ini), until: dia(fim) }),
    }, { token, fetcher }));
  }
  const novos = linhasParaDias(linhas);
  // Os dias pedidos ficam com o que a Meta devolveu (dias sem gasto deixam de ter campanhas).
  for (let i = 0; i < n; i++) delete atual[dia(now - i * 864e5)];
  Object.assign(atual, novos);
  const chaves = Object.keys(atual).sort();
  for (const k of chaves.slice(0, Math.max(0, chaves.length - 400))) delete atual[k];

  const camps = await graph(`act_${conta}/campaigns`, { fields: 'id,name,effective_status,daily_budget,lifetime_budget', limit: '200' }, { token, fetcher });
  // Orçamento ao nível do conjunto de anúncios (é o caso das campanhas da ENAT): soma dos conjuntos ativos.
  const sets = await graph(`act_${conta}/adsets`, { fields: 'campaign_id,effective_status,daily_budget', limit: '500' }, { token, fetcher }).catch(() => []);
  const campanhas = {};
  for (const c of camps) {
    const orcSets = sets.filter((s) => s.campaign_id === c.id && s.effective_status === 'ACTIVE').reduce((a, s) => a + (Number(s.daily_budget) || 0), 0);
    campanhas[c.id] = { nome: c.name, estado: c.effective_status, orcamentoDia: r2((Number(c.daily_budget) || orcSets) / 100) || null };
  }
  for (const l of linhas) if (!campanhas[l.campaign_id]) campanhas[l.campaign_id] = { nome: l.campaign_name, estado: 'ARCHIVED', orcamentoDia: null };

  // Campanhas que só vieram de um relatório importado (id «n:nome») mantêm o nome.
  const antes = (await store.get('info', { type: 'json' }).catch(() => null))?.campanhas || {};
  for (const [id, c] of Object.entries(antes)) if (!campanhas[id]) campanhas[id] = { ...c, estado: id.startsWith('n:') ? 'ARCHIVED' : c.estado };
  await store.setJSON('dias', atual);
  await store.setJSON('info', { conta, campanhas, atualizadoEm: new Date(now).toISOString() });
  return { ok: true, linhas: linhas.length, dias: Object.keys(novos).length };
}

// Período de n dias até hoje: totais, uma linha por campanha (com gasto no período ou ativa) e a série por dia.
export function resumoMetaAds(diasGuardados, info, n, { now = Date.now(), campanha = '' } = {}) {
  const lista = [];
  for (let i = n - 1; i >= 0; i--) lista.push(dia(now - i * 864e5));
  const porCamp = {};
  const serie = lista.map((d) => {
    const camps = (diasGuardados || {})[d] || {};
    const t = { data: d, custo: 0, leads: 0, cliques: 0, impressoes: 0 };
    for (const [id, v] of Object.entries(camps)) {
      const c = (porCamp[id] ||= { id, custo: 0, leads: 0, cliques: 0, impressoes: 0 });
      for (const k of ['custo', 'leads', 'cliques', 'impressoes']) c[k] += Number(v[k]) || 0;
      if (campanha && id !== campanha) continue;
      for (const k of ['custo', 'leads', 'cliques', 'impressoes']) t[k] += Number(v[k]) || 0;
    }
    t.custo = r2(t.custo);
    return t;
  });
  const meta = info?.campanhas || {};
  for (const [id, c] of Object.entries(meta)) if (c.estado === 'ACTIVE' && !porCamp[id]) porCamp[id] = { id, custo: 0, leads: 0, cliques: 0, impressoes: 0 };
  const campanhas = Object.values(porCamp).map((c) => ({
    ...c, custo: r2(c.custo), nome: meta[c.id]?.nome || 'Campanha ' + c.id, estado: meta[c.id]?.estado || '', orcamentoDia: meta[c.id]?.orcamentoDia ?? null,
    custoPorLead: c.leads ? r2(c.custo / c.leads) : null,
  })).sort((a, b) => (b.estado === 'ACTIVE') - (a.estado === 'ACTIVE') || b.custo - a.custo);
  const tot = serie.reduce((a, d) => { for (const k of ['custo', 'leads', 'cliques', 'impressoes']) a[k] += d[k]; return a; }, { custo: 0, leads: 0, cliques: 0, impressoes: 0 });
  tot.custo = r2(tot.custo);
  tot.custoPorLead = tot.leads ? r2(tot.custo / tot.leads) : null;
  return { periodoDias: n, campanha, resumo: tot, campanhas, dias: serie, atualizadoEm: info?.atualizadoEm || null, conta: info?.conta || CONTA() };
}

// Importar o relatório exportado do Gestor de Anúncios (.csv/.xlsx, em português ou inglês), enquanto a app não tem
// o token da Meta. Recebe as linhas da folha (a 1.ª é o cabeçalho); precisa de: campanha, dia e valor gasto.
// Linhas por conjunto de anúncios são somadas por campanha e dia. Os dias do relatório substituem os guardados.
const semAcento = (s) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const COLS = {
  nome: (h) => ['campaign name', 'nome da campanha', 'campanha'].includes(h),
  id: (h) => ['campaign id', 'id da campanha', 'identificacao da campanha', 'identificador da campanha'].includes(h),
  dia: (h) => ['day', 'dia', 'reporting starts', 'inicio dos relatorios', 'inicio do relatorio', 'data'].includes(h),
  custo: (h) => /^(amount spent|valor usado|valor gasto|montante gasto|quantia gasta)/.test(h),
  impressoes: (h) => ['impressions', 'impressoes'].includes(h),
  cliques: (h) => ['link clicks', 'cliques na ligacao', 'cliques no link', 'cliques em links'].includes(h),
  leads: (h) => /^(leads|on-facebook leads|leads no facebook|leads na meta|potenciais clientes)( \(.*\))?$/.test(h),
  estado: (h) => ['campaign delivery', 'entrega da campanha', 'delivery', 'entrega'].includes(h),
};
export function numeroRelatorio(v) {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').replace(/[^\d,.-]/g, '');
  if (!s) return 0;
  if (s.includes(',') && s.includes('.')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (s.includes(',')) s = s.replace(',', '.');
  return Number(s) || 0;
}
export function diaRelatorio(v) {
  const s = String(v ?? '').trim();
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return '';
}
const ESTADO_REL = (s) => { const e = semAcento(s); return !e ? '' : /^(active|ativ)/.test(e) ? 'ACTIVE' : /(archiv|arquiv)/.test(e) ? 'ARCHIVED' : /(delet|elimin|apagad)/.test(e) ? 'DELETED' : 'PAUSED'; };

export function lerRelatorioMeta(linhas) {
  const rows = (Array.isArray(linhas) ? linhas : []).filter((r) => Array.isArray(r) && r.some((c) => String(c ?? '').trim()));
  const hi = rows.findIndex((r) => r.some((c) => COLS.nome(semAcento(c))) && r.some((c) => COLS.dia(semAcento(c))));
  if (hi < 0) throw new Error('O relatório precisa das colunas «Nome da campanha» e «Dia». Use o relatório «ENAT app - diario» (detalhe por dia).');
  const head = rows[hi].map(semAcento);
  const col = Object.fromEntries(Object.entries(COLS).map(([k, f]) => [k, head.findIndex(f)]));
  if (col.custo < 0) throw new Error('Falta a coluna «Valor usado (EUR)» no relatório.');
  const dias = {}, campanhas = {};
  for (const r of rows.slice(hi + 1)) {
    const nome = String(r[col.nome] ?? '').trim(), d = diaRelatorio(r[col.dia]);
    if (!nome || !d) continue;
    const id = (col.id >= 0 && String(r[col.id] ?? '').trim()) || 'n:' + nome;
    const c = ((dias[d] ||= {})[id] ||= { custo: 0, impressoes: 0, cliques: 0, leads: 0 });
    c.custo = r2(c.custo + numeroRelatorio(r[col.custo]));
    for (const k of ['impressoes', 'cliques', 'leads']) if (col[k] >= 0) c[k] += numeroRelatorio(r[col[k]]);
    const est = col.estado >= 0 ? ESTADO_REL(r[col.estado]) : '';
    const cc = (campanhas[id] ||= { nome, estado: '' });
    if (est === 'ACTIVE' || !cc.estado) cc.estado = est || cc.estado;
  }
  if (!Object.keys(dias).length) throw new Error('O relatório não tem linhas com campanha e dia.');
  return { dias, campanhas };
}

export async function importarRelatorioMeta(store, linhas, { now = Date.now() } = {}) {
  const { dias: novos, campanhas: novas } = lerRelatorioMeta(linhas);
  const atual = (await store.get('dias', { type: 'json' }).catch(() => null)) || {};
  const info = (await store.get('info', { type: 'json' }).catch(() => null)) || { conta: CONTA(), campanhas: {} };
  info.campanhas ||= {};
  // Campanha já conhecida com o mesmo nome (da sincronização pela API) → usa o mesmo id.
  const porNome = Object.fromEntries(Object.entries(info.campanhas).map(([id, c]) => [c.nome, id]));
  const ids = {};
  for (const [id, c] of Object.entries(novas)) {
    const real = id.startsWith('n:') && porNome[c.nome] ? porNome[c.nome] : id;
    ids[id] = real;
    const ant = info.campanhas[real] || { orcamentoDia: null };
    info.campanhas[real] = { ...ant, nome: c.nome, estado: c.estado || ant.estado || '' };
  }
  for (const [d, camps] of Object.entries(novos)) atual[d] = Object.fromEntries(Object.entries(camps).map(([id, v]) => [ids[id], v]));
  const chaves = Object.keys(atual).sort();
  for (const k of chaves.slice(0, Math.max(0, chaves.length - 400))) delete atual[k];
  const dn = Object.keys(novos).sort();
  Object.assign(info, { atualizadoEm: new Date(now).toISOString(), fonte: 'relatorio', relatorio: { de: dn[0], ate: dn[dn.length - 1] } });
  await store.setJSON('dias', atual);
  await store.setJSON('info', info);
  return { ok: true, dias: dn.length, campanhas: Object.keys(novas).length, de: dn[0], ate: dn[dn.length - 1] };
}

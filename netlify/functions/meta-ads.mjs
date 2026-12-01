import { getStore } from '@netlify/blobs';
import { pedidoAutorizado } from '../lib/sessao.mjs';
import { syncMetaAds, resumoMetaAds, importarRelatorioMeta } from '../lib/meta-ads.mjs';

// Ecrã «Meta Ads» da app. GET ?dias=7|30|90|365[&campanha=id] devolve o período; POST sincroniza já com a Meta;
// POST com { linhas } importa o relatório exportado do Gestor de Anúncios.
// Ambos precisam da sessão da app.
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });

export default async (req) => {
  if (!(await pedidoAutorizado(req, getStore({ name: 'enat', consistency: 'strong' })))) return json({ erro: 'não autorizado' }, 401);
  const store = getStore({ name: 'meta-ads', consistency: 'strong' });
  if (req.method === 'POST') {
    const body = (req.headers.get('content-type') || '').includes('json') ? await req.json().catch(() => null) : null;
    if (body?.linhas) {
      try { return json(await importarRelatorioMeta(store, body.linhas)); } catch (e) { return json({ ok: false, erro: e.message || 'Não foi possível ler o relatório.' }, 400); }
    }
    try { return json(await syncMetaAds(store)); } catch (e) { return json({ ok: false, erro: e.message || 'Falhou a ligação à Meta.' }, 502); }
  }
  if (req.method !== 'GET') return json({ erro: 'método não suportado' }, 405);
  const q = new URL(req.url).searchParams;
  const n = Math.min(400, Math.max(1, Number(q.get('dias')) || 30));
  const dias = (await store.get('dias', { type: 'json' }).catch(() => null)) || {};
  const info = (await store.get('info', { type: 'json' }).catch(() => null)) || null;
  return json({ ...resumoMetaAds(dias, info, n, { campanha: q.get('campanha') || '' }), ligado: !!process.env.META_ADS_TOKEN || !!info?.atualizadoEm, token: !!process.env.META_ADS_TOKEN, fonte: info?.fonte || 'api', relatorio: info?.relatorio || null });
};


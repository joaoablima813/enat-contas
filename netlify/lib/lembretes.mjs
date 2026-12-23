// Lembretes automáticos ao cliente quando a proposta fica sem resposta:
// - 4 dias depois do envio: email + WhatsApp com o link da proposta e o pedido de resposta;
// - 10 dias depois: último lembrete, com a data de validade.
// Param quando o cliente responde (qualquer decisão ou «Tenho dúvidas»), quando a proposta expira, é aceite/recusada
// na app, a lead passa a «Ganho» ou «Perdido», ou o cliente já tem obra (mesmo criada à mão). Enviados das 10h às 19h (hora de Lisboa), de segunda a sábado.
// Qualquer mensagem do cliente depois do envio (WhatsApp escrito, email ou mensagem na página) também os pára: a conversa
// passa a ser com a ENAT (evento «contactou», ver pararLembretes). A mensagem fica nos Tickets.
// «Preciso de mais tempo» com uma data: nesse dia chega um aviso ao telemóvel para voltar a contactar.
// O WhatsApp automático usa a WhatsApp Cloud API da Meta (WHATSAPP_TOKEN e WHATSAPP_PHONE_ID); sem ela só segue o email.
// Botões de resposta rápida (modelos «_b»): o cliente responde com um toque no WhatsApp; a resposta chega ao webhook
// (whatsapp-webhook.mjs) com um código assinado e fica registada na proposta como se respondesse na página.
// Os modelos com botões são criados sozinhos a partir dos atuais; até a Meta os aprovar, seguem os modelos sem botões.
import { TZ } from './push.mjs';
import { createHmac, timingSafeEqual } from 'node:crypto';

const D = 864e5;
const ANSWERS = ['adjudicar', 'avancar', 'revisao', 'pensar', 'mais_tarde', 'rejeitar', 'trocou', 'duvida'];
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/;
// Também param os lembretes: o cliente escreveu por WhatsApp, email ou na página (não conta como resposta à proposta).
const PARAM = [...ANSWERS, 'contactou'];
export const STEPS = [{ step: 1, days: 4 }, { step: 2, days: 10 }];
export const WA_TEMPLATES = { 1: 'enat_lembrete_4_dias', 2: 'enat_lembrete_10_dias' };
export const WA_BOTOES = { 1: 'enat_lembrete_4_dias_b', 2: 'enat_lembrete_10_dias_b' };
export const RESPOSTAS_WA = [['avancar', 'Quero avançar'], ['pensar', 'Ainda estou a pensar'], ['rejeitar', 'Não vou avançar']];
const WABA = () => process.env.WHATSAPP_WABA_ID || '109908338848494';
const assina = (quote, kind, key) => createHmac('sha256', String(key || '')).update('wa:' + quote + ':' + kind).digest('hex').slice(0, 16);
export const payloadWa = (quote, kind, key = process.env.WHATSAPP_TOKEN) => 'enat|' + quote + '|' + kind + '|' + assina(quote, kind, key);
export function lerPayloadWa(p, key = process.env.WHATSAPP_TOKEN) {
  const m = /^enat\|(\d{1,9})\|(avancar|pensar|rejeitar)\|([0-9a-f]{16})$/.exec(String(p || ''));
  if (!m || !key) return null;
  const a = Buffer.from(m[3]), b = Buffer.from(assina(m[1], m[2], key));
  return a.length === b.length && timingSafeEqual(a, b) ? { quote: Number(m[1]), kind: m[2] } : null;
}
const number = (q) => 'ORC ' + (String(q.date || '').slice(0, 4) || '') + '/' + String(q.id).padStart(4, '0');
const expires = (d) => new Date(Date.parse(d.date + 'T00:00:00Z') + (Number(d.validity) || 15) * D).toISOString().slice(0, 10);
const dmy = (s) => s.slice(8, 10) + '/' + s.slice(5, 7) + '/' + s.slice(0, 4);
export const waNumber = (tel) => { const d = String(tel || '').replace(/\D/g, '').replace(/^00/, ''); return d.length === 9 && /^9/.test(d) ? '351' + d : /^\d{11,15}$/.test(d) ? d : ''; };
const first = (n) => String(n || '').trim().split(/\s+/)[0] || '';
const topic = (d) => (d.topics || []).join(' e ').toLowerCase();

// Textos enviados ao cliente (os do WhatsApp são os modelos aprovados pela Meta, com os mesmos parâmetros).
export function emailText(step, x) {
  const ola = 'Olá' + (x.nome ? ' ' + x.nome : '') + ',';
  const assina = '\n\nObrigado,\n' + x.eu + '\nEnat - Ponte de Lima' + (x.tel ? ' · ' + x.tel : '');
  if (step === 1) return {
    subject: 'O seu orçamento ' + x.numero + ' · Enat - Ponte de Lima', label: 'Responder ao orçamento',
    text: ola + '\n\nHá alguns dias enviámos-lhe o orçamento ' + x.numero + (x.tema ? ' para ' + x.tema : '') + '. Já teve oportunidade de o ver?\n\nPara nos ajudar a dar-lhe a melhor resposta, diga-nos em que ponto está. Basta um clique na sua página:\n\n' + x.link + '\n\nLá pode indicar se quer avançar, se prefere uma revisão, se tem dúvidas ou se precisa de mais tempo.\n\nA proposta é válida até ' + x.validade + '.' + assina,
  };
  return {
    subject: 'Ainda está interessado? · Orçamento ' + x.numero, label: 'Dar a minha resposta',
    text: ola + '\n\nNão queremos insistir, apenas saber se ainda podemos ajudar com o orçamento ' + x.numero + '.\n\nSe o preço, o equipamento ou a data não forem os ideais, diga-nos. Muitas vezes conseguimos ajustar a proposta.\n\n' + x.link + '\n\nA proposta é válida até ' + x.validade + '. Se já decidiu não avançar, também nos ajuda saber o motivo. Leva 10 segundos.' + assina,
  };
}
export function waTemplate(step, x, token, quote = 0) {
  const body = [x.nome || 'cliente', x.numero, ...(step === 2 ? [x.validade] : [])].map((text) => ({ type: 'text', text }));
  const comps = [{ type: 'body', parameters: body }, { type: 'button', sub_type: 'url', index: '0', parameters: [{ type: 'text', text: token }] }];
  // Com botões: cada um leva o número da proposta e a resposta, assinados (ninguém consegue forjar a resposta de outro cliente).
  if (quote) RESPOSTAS_WA.forEach(([k], i) => comps.push({ type: 'button', sub_type: 'quick_reply', index: String(i + 1), parameters: [{ type: 'payload', payload: payloadWa(quote, k) }] }));
  return { name: (quote ? WA_BOTOES : WA_TEMPLATES)[step], language: { code: 'pt_PT' }, components: comps };
}

// Modelos com botões: cria-os a partir dos atuais (mesmo texto e link) e devolve os passos já aprovados pela Meta.
// Consulta a Meta no máximo de 6 em 6 horas.
export async function modelosBotoes(store, now = Date.now(), { token = process.env.WHATSAPP_TOKEN, version = process.env.WHATSAPP_API_VERSION || 'v25.0', base = process.env.WHATSAPP_API_BASE || 'https://graph.facebook.com', f = fetch } = {}) {
  const c = await store.get('wa-modelos-b', { type: 'json' }).catch(() => null);
  if (c && now - c.at < 6 * 3600e3) return c.ok || {};
  const api = String(base).replace(/\/+$/, '') + '/' + version + '/' + WABA() + '/message_templates';
  const h = { authorization: 'Bearer ' + token, 'content-type': 'application/json' };
  const r = await f(api + '?fields=name,status,category,components&limit=100', { headers: h, signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('modelos ' + r.status + ' ' + String(j?.error?.message || '').slice(0, 120));
  const list = j.data || [], ok = {}, estado = {};
  for (const step of [1, 2]) {
    const novo = list.find((t) => t.name === WA_BOTOES[step]);
    if (novo) { estado[step] = novo.status; if (novo.status === 'APPROVED') ok[step] = true; continue; }
    const velho = list.find((t) => t.name === WA_TEMPLATES[step]);
    if (!velho) continue;
    const comps = (velho.components || []).filter((x) => x.type !== 'BUTTONS').map((x) => ({ ...x }));
    const url = ((velho.components || []).find((x) => x.type === 'BUTTONS')?.buttons || []).filter((b) => b.type === 'URL').map((b) => ({ type: 'URL', text: b.text, url: b.url, ...(b.example ? { example: b.example } : {}) }));
    comps.push({ type: 'BUTTONS', buttons: [...url, ...RESPOSTAS_WA.map(([, text]) => ({ type: 'QUICK_REPLY', text }))] });
    const p = await f(api, { method: 'POST', headers: h, body: JSON.stringify({ name: WA_BOTOES[step], language: 'pt_PT', category: 'MARKETING', components: comps }), signal: AbortSignal.timeout(15000) });
    const pj = await p.json().catch(() => ({}));
    estado[step] = p.ok ? (pj.status || 'PENDING') : 'erro ' + String(pj?.error?.error_user_msg || pj?.error?.message || p.status).slice(0, 160);
    if (!p.ok) console.error('modelo com botões', WA_BOTOES[step], estado[step]);
  }
  await store.setJSON('wa-modelos-b', { at: now, ok, estado });
  return ok;
}

// O cliente já tem obra (adjudicou): a obra veio deste orçamento, ou é do mesmo cliente (email, telemóvel ou nome completo)
// e está em curso, pausada ou foi concluída até 6 meses antes do envio. Assim também param quando a obra foi criada à mão.
const nomeN = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();
const tel9 = (s) => { const d = String(s || '').replace(/\D/g, ''); return d.length >= 9 ? d.slice(-9) : ''; };
export function temObra(quoteId, d, obras = [], t0 = Date.now()) {
  const email = String(d?.email || '').trim().toLowerCase(), tel = tel9(d?.contact), nome = nomeN(d?.client);
  return obras.some((o) => {
    if (!o || o.antiga) return false;
    if (o.orc === quoteId || (d?.obra && o.id === d.obra)) return true;
    if (!['em_curso', 'pausada', 'concluida'].includes(o.status)) return false;
    if (o.status === 'concluida' && o.done && Date.parse(o.done + 'T00:00:00Z') < t0 - 183 * D) return false;
    return (email && String(o.email || '').trim().toLowerCase() === email) || (tel && tel9(o.phone) === tel) || (nome.includes(' ') && nomeN(o.client) === nome);
  });
}

// Propostas enviadas que ainda esperam resposta (os lembretes podem seguir): [{id, doc, t0, after}].
export function emEspera(rows, events, leads = [], now = Date.now(), obras = []) {
  const by = new Map(), stage = new Map(leads.map((l) => [l.id, l.stage]));
  for (const e of events) { if (!by.has(e.quoteId)) by.set(e.quoteId, []); by.get(e.quoteId).push(e); }
  const today = new Date(now).toISOString().slice(0, 10), out = [];
  for (const r of rows) {
    const d = r.document || {}, ev = by.get(r.id) || [];
    const sent = ev.filter((e) => e.kind === 'enviado').at(-1);
    if (!sent || !['enviado', 'rascunho', undefined].includes(d.status)) continue;
    if (d.lead && ['ganho', 'perdido'].includes(stage.get(d.lead))) continue;
    const t0 = new Date(sent.at).getTime(), after = ev.filter((e) => new Date(e.at).getTime() >= t0);
    if (after.some((e) => PARAM.includes(e.kind)) || today > expires(d) || temObra(r.id, d, obras, t0)) continue;
    out.push({ id: r.id, doc: d, t0, after });
  }
  return out;
}

// rows: [{id, document}], events: [{quoteId, kind, at, note}], leads: estado.leads, obras: estado.obras. Devolve os lembretes devidos.
export function due(rows, events, leads = [], now = Date.now(), obras = []) {
  const out = [];
  for (const { id, doc: d, t0, after } of emEspera(rows, events, leads, now, obras)) {
    const done = new Set(after.filter((e) => e.kind === 'lembrete').map((e) => Number(String(e.note).match(/^Lembrete (\d)/)?.[1])));
    // Só o mais recente em falta: se o de 4 dias falhou e já passaram 10, segue apenas o de 10 (até a proposta expirar).
    const s = [...STEPS].reverse().find((s) => now - t0 >= s.days * D);
    if (!s || done.has(s.step) || (s.step === 1 && now - t0 > 9 * D)) continue;
    out.push({ quote: id, step: s.step, key: id + '|' + t0 + '|' + s.step, doc: d });
  }
  return out;
}

// O cliente escreveu (WhatsApp, email ou página): as propostas dele à espera de resposta, enviadas antes da mensagem.
// quem: {email, tel, lead, at}. Liga pelo email, pelo telemóvel (últimos 9 dígitos) ou pela lead.
export function doCliente(espera, quem) {
  const email = String(quem.email || '').trim().toLowerCase(), tel = tel9(quem.tel), at = quem.at || Date.now();
  return espera.filter(({ doc: d, t0 }) => t0 <= at && (
    (email && String(d.email || '').trim().toLowerCase() === email) || (tel && tel9(d.contact) === tel) || (quem.lead && d.lead === quem.lead)));
}

// Regista «contactou» nessas propostas (os lembretes param) e abre um ticket com a mensagem (um por cliente).
// msgs: [{email|tel|lead, at, via, texto, ticket}] — ticket:false quando a mensagem já ficou nos Tickets (mensagens da página).
export async function pararLembretes(store, msgs, deps = {}) {
  if (!msgs.length) return { parados: 0 };
  const now = deps.now || Date.now();
  const { rows, events } = await (deps.load || carregarPropostas)(now);
  const state = (await store.get('estado', { type: 'json' }).catch(() => null)) || {};
  const record = deps.record || registar('contactou');
  const add = deps.ticket || (async (x) => (await import('./tickets.mjs')).addTicket(store, x));
  let espera = emEspera(rows, events, state.leads || [], now, state.obras || []), n = 0;
  for (const m of msgs) {
    const lista = doCliente(espera, m);
    if (!lista.length) continue;
    for (const x of lista) { await record(x.id, 'O cliente respondeu por ' + m.via + ' · lembretes automáticos parados').catch((e) => console.error('parar lembretes', e?.message)); n++; }
    const ids = new Set(lista.map((x) => x.id));
    espera = espera.filter((x) => !ids.has(x.id));
    const x = lista.at(-1), d = x.doc;
    if (m.ticket !== false) await add({ cliente: String(d.client || '').trim() || m.nome || 'Cliente', lead: d.lead || '', quote: x.id, numero: number({ id: x.id, date: d.date }), tipo: 'msg', texto: (m.via[0].toUpperCase() + m.via.slice(1)) + ': ' + String(m.texto || '').trim(), at: m.at });
  }
  return { parados: n };
}

// «Preciso de mais tempo»: data pedida pelo cliente, na nota da resposta.
export function pausas(events, rows, now = Date.now()) {
  const today = new Date(now).toISOString().slice(0, 10), name = new Map(rows.map((r) => [r.id, r])), last = new Map();
  for (const e of events) if (ANSWERS.includes(e.kind) || e.kind === 'enviado') last.set(e.quoteId, e);
  const out = [];
  for (const [id, e] of last) {
    const m = e.kind === 'mais_tarde' && String(e.note || '').match(/a partir de (\d{2})\/(\d{2})\/(\d{4})/);
    if (!m || m[3] + '-' + m[2] + '-' + m[1] > today || !name.has(id)) continue;
    const r = name.get(id);
    out.push({ quote: id, key: 'pausa|' + id + '|' + m[0], title: 'Voltar a contactar: ' + (String(r.document?.client || '').trim() || 'Cliente'), body: number({ id, date: r.document?.date }) + ' · pediu para falar a partir de ' + m[1] + '/' + m[2] + '. É hoje.' });
  }
  return out;
}

// Endereço da API: Meta direta (graph.facebook.com) ou um parceiro com o mesmo formato (ex.: WHATSAPP_API_BASE=https://api.dualhook.com).
export async function sendWhatsapp(to, template, { token = process.env.WHATSAPP_TOKEN, phone = process.env.WHATSAPP_PHONE_ID, version = process.env.WHATSAPP_API_VERSION || 'v25.0', base = process.env.WHATSAPP_API_BASE || 'https://graph.facebook.com' } = {}) {
  if (!token || !phone) throw new Error('whatsapp not configured');
  const r = await fetch(String(base).replace(/\/+$/, '') + '/' + version + '/' + encodeURIComponent(phone) + '/messages', {
    method: 'POST', headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', recipient_type: 'individual', to, type: 'template', template }),
    signal: AbortSignal.timeout(15000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error('whatsapp ' + r.status + ' ' + (j?.error?.code || '') + ' ' + String(j?.error?.message || '').slice(0, 120));
  return j?.messages?.[0]?.id || '';
}
export const whatsappOn = () => Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID);

// Link da proposta: guardado ao preparar o envio (whatsapp.ts) ou, nas antigas, procurado na página do cliente.
async function linkOf(store, r, cache = {}) {
  const k = await store.get('proposta-link-' + r.id, { type: 'json' }).catch(() => null);
  if (k?.token) return k.token;
  const lead = r.document?.lead;
  if (lead) {
    const p = await store.get('pedido-lead-' + lead, { type: 'json' }).catch(() => null);
    const ped = p?.token ? await store.get('pedido-' + p.token, { type: 'json' }).catch(() => null) : null;
    const t = (ped?.propostas || []).filter((x) => x.quote === r.id).at(-1)?.token;
    if (t) { await store.setJSON('proposta-link-' + r.id, { token: t, at: Date.now() }).catch(() => {}); return t; }
  }
  // Propostas antigas: o link é o do PDF enviado (pdf-<token>, com o número do orçamento nos metadados). Lido uma vez por execução.
  if (!cache.pdfs && store.list && store.getMetadata) {
    cache.pdfs = new Map();
    try {
      const { blobs = [] } = await store.list({ prefix: 'pdf-' });
      for (const b of blobs.slice(-400)) {
        const m = await store.getMetadata(b.key).catch(() => null), q = m?.metadata?.quote;
        if (Number.isInteger(q)) cache.pdfs.set(q, b.key.slice(4));
      }
    } catch (e) { console.error('lembretes pdfs', e?.message); }
  }
  const t = cache.pdfs?.get(r.id) || '';
  if (t) await store.setJSON('proposta-link-' + r.id, { token: t, at: Date.now() }).catch(() => {});
  return t;
}

// Propostas e eventos dos últimos 40 dias (base de dados).
export async function carregarPropostas(now = Date.now()) {
  const { db } = await import('../../db/index.js');
  const { quotes, quoteEvents } = await import('../../db/schema.js');
  const { gte } = await import('drizzle-orm');
  const [rows, events] = await Promise.all([
    db.select({ id: quotes.id, document: quotes.document }).from(quotes).where(gte(quotes.updatedAt, new Date(now - 40 * D))),
    db.select({ quoteId: quoteEvents.quoteId, kind: quoteEvents.kind, at: quoteEvents.createdAt, note: quoteEvents.note }).from(quoteEvents).where(gte(quoteEvents.createdAt, new Date(now - 40 * D))).orderBy(quoteEvents.id),
  ]);
  return { rows, events };
}
const registar = (kind) => async (quoteId, note) => {
  const { db } = await import('../../db/index.js');
  const { quoteEvents } = await import('../../db/schema.js');
  await db.insert(quoteEvents).values({ quoteId, kind, note });
};

const local = (now) => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23', weekday: 'short' }).formatToParts(now).map((x) => [x.type, x.value])); return { h: Number(p.hour), dow: p.weekday }; };

// Chamado pela função agendada; no máximo a cada 15 minutos.
export async function runLembretes(store, now = Date.now(), deps = {}) {
  const { h, dow } = local(now);
  if (!deps.force && (h < 10 || h >= 19 || dow === 'Sun')) return { skipped: 'hora' };
  const e = (await store.get('empresa', { type: 'json' }).catch(() => null)) || {};
  if (e.lembretes === false) return { skipped: 'off' };
  const last = await store.get('lembretes-ultimo', { type: 'json' }).catch(() => null);
  if (!deps.force && last && now - last.t < 15 * 60e3) return { skipped: 'recent' };
  await store.setJSON('lembretes-ultimo', { t: now });
  const load = deps.load || carregarPropostas;
  const record = deps.record || registar('lembrete');
  const mail = deps.mail || (async (...a) => (await import('./pedido.mjs')).sendEmail(...a));
  const wa = deps.wa || sendWhatsapp, waOn = deps.waOn ?? whatsappOn();
  const botoes = waOn && (deps.modelos || process.env.WHATSAPP_TOKEN) ? await (deps.modelos || ((s) => modelosBotoes(s, now)))(store).catch((err) => { console.error('lembretes modelos', err?.message); return {}; }) : {};
  const push = deps.push || (async (m) => (await import('./push.mjs')).sendPush(store, m));
  const { rows, events } = await load(now);
  const state = (await store.get('estado', { type: 'json' }).catch(() => null)) || {};
  const sent = (await store.get('lembretes-enviados', { type: 'json' }).catch(() => null)) || {};
  const todo = due(rows, events, state.leads || [], now, state.obras || []).filter((x) => !sent[x.key]).slice(0, 10);
  const avisos = pausas(events, rows, now).filter((x) => !sent[x.key]);
  for (const x of avisos) sent[x.key] = now;
  for (const k of Object.keys(sent)) if (now - sent[k] > 60 * D) delete sent[k];
  if (avisos.length) await store.setJSON('lembretes-enviados', sent);
  for (const a of avisos) await push({ title: a.title, body: a.body, tag: 'pausa-' + a.quote, data: { quote: a.quote } }).catch(() => {});
  const base = String(process.env.LINK_URL || '').replace(/\/+$/, '') || process.env.URL || 'https://enat-contas.netlify.app';
  const origin = process.env.URL || 'https://enat-contas.netlify.app';
  let n = 0;
  const cache = {};
  // Modelo ainda em análise na Meta (erro 132001): não insistir a cada 20 minutos; volta a tentar 6 horas depois.
  const waPausa = (await store.get('wa-modelos-pausa', { type: 'json' }).catch(() => null)) || {};
  for (const x of todo) {
    const token = await linkOf(store, { id: x.quote, document: x.doc }, cache);
    if (!token) { console.error('lembrete sem link', x.quote); continue; }
    const d = x.doc, v = { nome: first(d.client), numero: number({ id: x.quote, date: d.date }), tema: topic(d), validade: dmy(expires(d)), link: base + '/proposta/' + token, eu: e.contacto?.nome || 'João Lima', tel: String(e.contacto?.telefone || '').trim() };
    const vias = [];
    const to = String(d.email || '').trim();
    const quem = 'cliente|' + (to.toLowerCase() || waNumber(d.contact)) + '|' + x.step;
    if (quem.split('|')[1] && sent[quem] && now - sent[quem] < 7 * D) { sent[x.key] = now; await store.setJSON('lembretes-enviados', sent); continue; }
    if (EMAIL.test(to) && to.length <= 320) { const m = emailText(x.step, v); try { await mail(to, m.subject, m.text, origin, m.label); vias.push('email'); } catch (err) { console.error('lembrete email', err?.code || err?.message); } }
    const tel = waNumber(d.contact);
    if (waOn && tel && !(waPausa[x.step] > now)) {
      try { await wa(tel, waTemplate(x.step, v, token, botoes[x.step] ? x.quote : 0)); vias.push(botoes[x.step] ? 'WhatsApp com botões' : 'WhatsApp'); }
      catch (err) {
        console.error('lembrete whatsapp', err?.message);
        if (/\b132001\b/.test(String(err?.message))) { waPausa[x.step] = now + 6 * 3600e3; await store.setJSON('wa-modelos-pausa', waPausa).catch(() => {}); }
      }
    }
    if (!vias.length) continue;
    n++;
    sent[x.key] = now;
    if (quem.split('|')[1]) sent[quem] = now;
    await store.setJSON('lembretes-enviados', sent);
    await record(x.quote, 'Lembrete ' + x.step + ' (' + STEPS[x.step - 1].days + ' dias) · ' + vias.join(' + ')).catch((err) => console.error('lembrete registo', err?.message));
  }
  return { sent: n, avisos: avisos.length };
}

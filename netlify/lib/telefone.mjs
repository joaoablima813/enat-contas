// Telefone dentro da app (Twilio). A app fala pelo microfone do computador ou do telemóvel (WebRTC); o Twilio liga para o
// cliente mostrando o número da ENAT (TWILIO_CALLER_ID, verificado na conta Twilio) e junta as duas pontas numa sala.
// A sala permite pôr o cliente em espera (ouve música) sem cair a chamada. Paga-se ao minuto ao Twilio, sem mensalidade.
// Segredos só nas variáveis da Netlify: TWILIO_ACCOUNT_SID, TWILIO_API_KEY, TWILIO_API_SECRET, TWILIO_CALLER_ID.
import { createHmac } from 'node:crypto';

const API = 'https://api.twilio.com/2010-04-01';
export const IDENT = 'enat';
const json = (status, body) => new Response(JSON.stringify(body ?? {}), { status, headers: { 'content-type': 'application/json' } });
const xml = (s) => new Response('<?xml version="1.0" encoding="UTF-8"?><Response>' + s + '</Response>', { headers: { 'content-type': 'text/xml' } });
const say = (t) => xml(`<Say language="pt-PT">${t}</Say><Hangup/>`);
export const sala = (callSid) => 'enat-' + callSid;
// O Twilio envia a transcrição para um endereço público: a assinatura da chamada no endereço prova que vem da nossa chamada.
export const chaveTrans = (c, callSid) => createHmac('sha256', c.secret).update('trans:' + callSid).digest('hex').slice(0, 32);

export function cfg(env = process.env) {
  const c = { sid: env.TWILIO_ACCOUNT_SID, key: env.TWILIO_API_KEY, secret: env.TWILIO_API_SECRET, callerId: telNum(env.TWILIO_CALLER_ID, true) };
  return c.sid && c.key && c.secret && c.callerId ? c : null;
}
// Só números portugueses (fixos 2…, móveis 9…), para uma chave roubada não servir para chamadas caras para o estrangeiro.
export function telNum(v, qualquer = false) {
  let d = String(v || '').replace(/[^\d+]/g, '');
  if (/^00/.test(d)) d = '+' + d.slice(2);
  if (/^[29]\d{8}$/.test(d)) d = '+351' + d;
  return /^\+351[29]\d{8}$/.test(d) || (qualquer && /^\+\d{8,15}$/.test(d)) ? d : '';
}

// Token de acesso do Twilio (JWT assinado com a chave API): só pode fazer chamadas pela aplicação da ENAT, durante 1 hora.
const b64u = (s) => Buffer.from(s).toString('base64url');
export function accessToken(c, appSid, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  const head = { typ: 'JWT', alg: 'HS256', cty: 'twilio-fpa;v=1' };
  const body = { jti: `${c.key}-${iat}`, iss: c.key, sub: c.sid, iat, nbf: iat, exp: iat + 3600, grants: { identity: IDENT, voice: { incoming: { allow: false }, outgoing: { application_sid: appSid } } } };
  const data = b64u(JSON.stringify(head)) + '.' + b64u(JSON.stringify(body));
  return data + '.' + createHmac('sha256', c.secret).update(data).digest('base64url');
}

export async function tw(c, method, path, params, f = fetch) {
  const r = await f(`${API}/Accounts/${c.sid}${path}`, {
    method,
    headers: { authorization: 'Basic ' + Buffer.from(c.key + ':' + c.secret).toString('base64'), ...(params ? { 'content-type': 'application/x-www-form-urlencoded' } : {}) },
    body: params ? new URLSearchParams(params).toString() : undefined,
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(`twilio ${r.status} ${j.code || ''} ${j.message || ''}`.trim()), { status: r.status, code: j.code });
  return j;
}

// A «aplicação» do Twilio diz-lhe que endereço chamar quando a app começa uma chamada. É criada sozinha na primeira vez.
export async function appSid(c, store, origin, f = fetch) {
  const url = origin + '/api/telefone/voz';
  const saved = await store.get('twilio-app', { type: 'json' }).catch(() => null);
  if (saved?.sid && saved.url === url && saved.account === c.sid) return saved.sid;
  const a = await tw(c, 'POST', '/Applications.json', { FriendlyName: 'ENAT App - telefone', VoiceUrl: url, VoiceMethod: 'POST' }, f);
  await store.setJSON('twilio-app', { sid: a.sid, url, account: c.sid });
  return a.sid;
}

const ERROS = {
  21215: 'As chamadas para este destino não estão autorizadas na conta Twilio.',
  21210: 'O número da ENAT ainda não está verificado na conta Twilio.',
  13214: 'O número da ENAT ainda não está verificado na conta Twilio.',
  21219: 'A conta Twilio está em modo de teste e só pode ligar para números verificados.',
  20003: 'A chave do Twilio não é válida.',
  21211: 'O número do cliente não é válido.',
};

// O Twilio usa o código 20003 também para a verificação de identidade (Trust Hub) por aprovar.
export const erroTxt = (e) => /compliance|KYC|Trust Hub/i.test(e?.message || '') ? 'A conta Twilio ainda não tem a verificação de identidade aprovada. Complete o perfil no Trust Hub do Twilio.' : ERROS[e?.code];

// Pedido do Twilio quando a app começa uma chamada. É público (o Twilio não envia a sessão da app), por isso só liga ao cliente
// se a chamada de origem existir mesmo na conta, vier da app da ENAT e ainda estiver ativa; e só uma vez por chamada.
export async function voz(req, store, c, f = fetch) {
  const p = Object.fromEntries(new URLSearchParams(await req.text()));
  if (!c || p.AccountSid !== c.sid || !/^CA[0-9a-f]{32}$/.test(p.CallSid || '')) return xml('<Reject/>');
  const to = telNum(p.To);
  if (!to) return say('Este número não é válido. Só é possível ligar para números portugueses.');
  try {
    const call = await tw(c, 'GET', `/Calls/${p.CallSid}.json`, null, f);
    if (call.from !== 'client:' + IDENT || !['queued', 'ringing', 'in-progress'].includes(call.status)) return xml('<Reject/>');
    const k = 'tel-' + p.CallSid;
    if (!(await store.get(k, { type: 'json' }).catch(() => null))) {
      const part = await tw(c, 'POST', `/Conferences/${sala(p.CallSid)}/Participants.json`, { From: c.callerId, To: to, Label: 'cliente', EndConferenceOnExit: 'true', Beep: 'false', Timeout: '35', TimeLimit: '7200' }, f);
      await store.setJSON(k, { pcall: part.call_sid, conf: part.conference_sid, at: Date.now() });
    }
  } catch (e) {
    console.error('telefone voz', e.message);
    return say(erroTxt(e) || 'Não foi possível fazer a chamada. Tente outra vez.');
  }
  // Transcrição (opcional, paga à parte ao Twilio): as duas vozes em separado — a da app (ENAT) e a que se ouve (Cliente).
  const trans = p.Transcrever === '1' ? `<Start><Transcription languageCode="pt-PT" track="both_tracks" inboundTrackLabel="ENAT" outboundTrackLabel="Cliente" partialResults="false" statusCallbackUrl="${new URL(req.url).origin}/api/telefone/transcricao?call=${p.CallSid}&amp;k=${chaveTrans(c, p.CallSid)}"/></Start>` : '';
  return xml(`${trans}<Dial><Conference beep="false" startConferenceOnEnter="true" endConferenceOnExit="true" waitUrl="">${sala(p.CallSid)}</Conference></Dial>`);
}

// Cada frase transcrita chega num pedido próprio: fica numa entrada própria (sem perder frases que chegam ao mesmo tempo).
export async function transcricao(req, store, c) {
  const u = new URL(req.url), call = u.searchParams.get('call') || '';
  if (!c || !/^CA[0-9a-f]{32}$/.test(call) || u.searchParams.get('k') !== chaveTrans(c, call)) return new Response(null, { status: 403 });
  const p = Object.fromEntries(new URLSearchParams(await req.text()));
  if (p.TranscriptionEvent === 'transcription-content' && p.Final !== 'false') {
    let texto = '';
    try { texto = String(JSON.parse(p.TranscriptionData || '{}').transcript || '').trim(); } catch {}
    if (texto) await store.setJSON(`trans-${call}-${String(Number(p.SequenceId) || Date.now()).padStart(13, '0')}`, { q: p.Track === 'outbound_track' ? 'Cliente' : 'ENAT', t: texto.slice(0, 2000) });
  } else if (p.TranscriptionEvent === 'transcription-error') console.error('telefone transcrição', p.TranscriptionError || p.ErrorMessage || '');
  return new Response(null, { status: 204 });
}

const ESTADOS = ['queued', 'initiated', 'ringing', 'in-progress', 'completed', 'busy', 'failed', 'no-answer', 'canceled'];
export async function handleTelefone(req, path, store, f = fetch) {
  const c = cfg();
  if (path === 'telefone/token') {
    if (!c) return json(200, { ativo: false });
    try { return json(200, { ativo: true, token: accessToken(c, await appSid(c, store, new URL(req.url).origin, f)), validade: 3600 }); }
    catch (e) { console.error('telefone token', e.message); return json(502, { error: erroTxt(e) || 'Não foi possível ligar ao Twilio. Verifique a conta e as chaves.' }); }
  }
  if (!c) return json(400, { error: 'O telefone da app ainda não está configurado.' });
  const u = new URL(req.url), callSid = u.searchParams.get('call') || '';
  if (!/^CA[0-9a-f]{32}$/.test(callSid)) return json(400, { error: 'Chamada inválida.' });
  const info = await store.get('tel-' + callSid, { type: 'json' }).catch(() => null);
  // Estado da chamada para o cliente: a chamar, atendeu, ocupado, não atendeu… (o temporizador só conta depois de atender).
  if (path === 'telefone/estado' && req.method === 'GET') {
    if (!info) return json(200, { estado: 'a-preparar' });
    try { const r = await tw(c, 'GET', `/Calls/${info.pcall}.json`, null, f); return json(200, { estado: ESTADOS.includes(r.status) ? r.status : 'queued' }); }
    catch (e) { return json(502, { error: 'Sem resposta do Twilio.' }); }
  }
  // A conversa transcrita, por ordem, com quem falou. É apagada do servidor depois de a app a ler (fica só na lead).
  if (path === 'telefone/transcricao' && req.method === 'GET') {
    const { blobs = [] } = await store.list({ prefix: `trans-${callSid}-` }).catch(() => ({}));
    const keys = blobs.map((b) => b.key).sort();
    const falas = (await Promise.all(keys.map((k) => store.get(k, { type: 'json' }).catch(() => null)))).filter(Boolean);
    if (u.searchParams.get('apagar') === '1') await Promise.all(keys.map((k) => store.delete(k).catch(() => {})));
    return json(200, { falas });
  }
  // Espera: o cliente ouve música e não ouve a app; ao retomar, voltam a falar.
  if (path === 'telefone/espera' && req.method === 'POST') {
    if (!info) return json(409, { error: 'O cliente ainda não atendeu.' });
    const b = await req.json().catch(() => ({}));
    try { await tw(c, 'POST', `/Conferences/${info.conf}/Participants/${info.pcall}.json`, { Hold: b.on ? 'true' : 'false' }, f); return json(200, { espera: !!b.on }); }
    catch (e) { console.error('telefone espera', e.message); return json(502, { error: 'Não foi possível pôr em espera. Tente outra vez.' }); }
  }
  return json(404, { error: 'Não encontrado.' });
}

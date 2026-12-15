import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { telNum, accessToken, voz, cfg, handleTelefone, appSid } from '../netlify/lib/telefone.mjs';

const C = { sid: 'AC' + 'a'.repeat(32), key: 'SK' + 'b'.repeat(32), secret: 's3cr3t', callerId: '+351912000000' };
const CALL = 'CA' + '1'.repeat(32);
const mem = () => { const m = new Map(); return { m, get: async (k) => m.get(k) ?? null, setJSON: async (k, v) => m.set(k, v) }; };
const form = (o) => new Request('https://app.test/api/telefone/voz', { method: 'POST', body: new URLSearchParams(o).toString(), headers: { 'content-type': 'application/x-www-form-urlencoded' } });
const fake = (routes, log = []) => async (url, o = {}) => { log.push([o.method, url.replace(/^.*\/Accounts\/AC a*/, ''), o.body || '']); for (const [re, res] of routes) if (re.test(url) && (!res.method || res.method === o.method)) return new Response(JSON.stringify(res.body), { status: res.status || 200 }); return new Response('{}', { status: 404 }); };

test('only Portuguese numbers can be called; the caller id may be any full number', () => {
  assert.equal(telNum('912 345 678'), '+351912345678');
  assert.equal(telNum('00351 258 000 000'), '+351258000000');
  assert.equal(telNum('+44 7700 900123'), '');
  assert.equal(telNum('707 000 000'), '', 'premium/other ranges are refused');
  assert.equal(telNum('+44 7700 900123', true), '+447700900123');
  assert.equal(cfg({}), null);
  assert.equal(cfg({ TWILIO_ACCOUNT_SID: 'AC1', TWILIO_API_KEY: 'SK1', TWILIO_API_SECRET: 'x', TWILIO_CALLER_ID: '912000000' }).callerId, '+351912000000');
});

test('access token: signed with the API key, outgoing calls only through the ENAT app, 1 hour', () => {
  const t = accessToken(C, 'AP9', Date.parse('2026-12-11T10:00:00Z'));
  const [h, b, sig] = t.split('.');
  assert.equal(sig, createHmac('sha256', C.secret).update(h + '.' + b).digest('base64url'));
  const head = JSON.parse(Buffer.from(h, 'base64url')), body = JSON.parse(Buffer.from(b, 'base64url'));
  assert.equal(head.cty, 'twilio-fpa;v=1');
  assert.equal(body.iss, C.key); assert.equal(body.sub, C.sid); assert.equal(body.exp - body.iat, 3600);
  assert.deepEqual(body.grants.voice, { incoming: { allow: false }, outgoing: { application_sid: 'AP9' } });
});

test('voice webhook: calls the client once, showing the ENAT number, and joins both in a room', async () => {
  const store = mem(), log = [];
  const f = fake([[/\/Calls\/CA1+\.json$/, { body: { from: 'client:enat', status: 'in-progress' } }], [/\/Participants\.json$/, { method: 'POST', body: { call_sid: 'CA' + '2'.repeat(32), conference_sid: 'CF9' } }]], log);
  const r = await voz(form({ AccountSid: C.sid, CallSid: CALL, To: '913 000 000' }), store, C, f);
  const x = await r.text();
  assert.match(x, /<Conference[^>]*endConferenceOnExit="true"[^>]*>enat-CA1+<\/Conference>/);
  const post = log.find((l) => l[0] === 'POST');
  assert.match(post[1], /\/Conferences\/enat-CA1+\/Participants\.json$/);
  const p = new URLSearchParams(post[2]); assert.equal(p.get('From'), '+351912000000'); assert.equal(p.get('To'), '+351913000000'); assert.equal(p.get('EndConferenceOnExit'), 'true');
  assert.deepEqual({ ...store.m.get('tel-' + CALL), at: 0 }, { pcall: 'CA' + '2'.repeat(32), conf: 'CF9', at: 0 });
  await voz(form({ AccountSid: C.sid, CallSid: CALL, To: '913 000 000' }), store, C, f);
  assert.equal(log.filter((l) => l[0] === 'POST').length, 1, 'never dials the client twice for the same call');
});

test('voice webhook refuses anything that is not a live call from the app (no paid calls from outside)', async () => {
  const store = mem(), log = [];
  const f = fake([[/\/Calls\//, { body: { from: '+351911111111', status: 'in-progress' } }]], log);
  assert.match(await (await voz(form({ AccountSid: 'ACoutra', CallSid: CALL, To: '913000000' }), store, C, f)).text(), /<Reject\/>/);
  assert.match(await (await voz(form({ AccountSid: C.sid, CallSid: CALL, To: '913000000' }), store, C, f)).text(), /<Reject\/>/);
  assert.match(await (await voz(form({ AccountSid: C.sid, CallSid: CALL, To: '+447700900123' }), store, C, f)).text(), /números portugueses/);
  assert.match(await (await voz(form({ AccountSid: C.sid, CallSid: CALL, To: '913000000' }), store, null, f)).text(), /<Reject\/>/);
  assert.equal(log.filter((l) => l[0] === 'POST').length, 0);
  const f2 = fake([[/\/Calls\//, { body: { from: 'client:enat', status: 'in-progress' } }], [/Participants/, { status: 400, body: { code: 21210, message: 'unverified' } }]]);
  assert.match(await (await voz(form({ AccountSid: C.sid, CallSid: CALL, To: '913000000' }), store, C, f2)).text(), /<Say language="pt-PT">O número da ENAT ainda não está verificado/);
});

test('app endpoints: not configured, token with the app created once, call state and hold', async () => {
  const keep = { ...process.env };
  try {
    for (const k of ['TWILIO_ACCOUNT_SID', 'TWILIO_API_KEY', 'TWILIO_API_SECRET', 'TWILIO_CALLER_ID']) delete process.env[k];
    const store = mem();
    assert.deepEqual(await (await handleTelefone(new Request('https://app.test/api/telefone/token'), 'telefone/token', store)).json(), { ativo: false });
    Object.assign(process.env, { TWILIO_ACCOUNT_SID: C.sid, TWILIO_API_KEY: C.key, TWILIO_API_SECRET: C.secret, TWILIO_CALLER_ID: C.callerId });
    const log = [], f = fake([[/\/Applications\.json$/, { method: 'POST', body: { sid: 'AP1' } }], [/\/Calls\/CA2+\.json$/, { body: { status: 'ringing' } }], [/\/Participants\/CA2+\.json$/, { method: 'POST', body: {} }]], log);
    const t = await (await handleTelefone(new Request('https://app.test/api/telefone/token'), 'telefone/token', store, f)).json();
    assert.equal(t.ativo, true); assert.ok(t.token.split('.').length === 3);
    assert.equal(new URLSearchParams(log[0][2]).get('VoiceUrl'), 'https://app.test/api/telefone/voz');
    assert.equal(await appSid(C, store, 'https://app.test', f), 'AP1'); assert.equal(log.length, 1, 'the Twilio app is created only once');
    assert.deepEqual(await (await handleTelefone(new Request('https://app.test/api/telefone/estado?call=' + CALL), 'telefone/estado', store, f)).json(), { estado: 'a-preparar' });
    store.m.set('tel-' + CALL, { pcall: 'CA' + '2'.repeat(32), conf: 'CF9' });
    assert.deepEqual(await (await handleTelefone(new Request('https://app.test/api/telefone/estado?call=' + CALL), 'telefone/estado', store, f)).json(), { estado: 'ringing' });
    const h = await handleTelefone(new Request('https://app.test/api/telefone/espera?call=' + CALL, { method: 'POST', body: '{"on":true}' }), 'telefone/espera', store, f);
    assert.deepEqual(await h.json(), { espera: true });
    assert.match(log.at(-1)[1], /\/Conferences\/CF9\/Participants\/CA2+\.json$/); assert.equal(new URLSearchParams(log.at(-1)[2]).get('Hold'), 'true');
    assert.equal((await handleTelefone(new Request('https://app.test/api/telefone/estado?call=x'), 'telefone/estado', store, f)).status, 400);
  } finally { process.env = keep; }
});

test('transcription: only with the switch on, signed callback, both voices in order, deleted after reading', async () => {
  const { chaveTrans, transcricao } = await import('../netlify/lib/telefone.mjs');
  const m = new Map(), store = { get: async (k) => m.get(k) ?? null, setJSON: async (k, v) => m.set(k, v), delete: async (k) => m.delete(k), list: async ({ prefix }) => ({ blobs: [...m.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }) };
  const f = fake([[/\/Calls\/CA1+\.json$/, { body: { from: 'client:enat', status: 'in-progress' } }], [/\/Participants\.json$/, { method: 'POST', body: { call_sid: 'CA' + '2'.repeat(32), conference_sid: 'CF9' } }]]);
  assert.ok(!(await (await voz(form({ AccountSid: C.sid, CallSid: CALL, To: '913000000' }), store, C, f)).text()).includes('Transcription'));
  m.clear();
  const x = await (await voz(form({ AccountSid: C.sid, CallSid: CALL, To: '913000000', Transcrever: '1' }), store, C, f)).text();
  assert.match(x, /<Start><Transcription languageCode="pt-PT" track="both_tracks"[^>]*statusCallbackUrl="https:\/\/app\.test\/api\/telefone\/transcricao\?call=CA1+&amp;k=[0-9a-f]{32}"\/><\/Start><Dial>/);
  const k = chaveTrans(C, CALL);
  const ev = (o, key = k) => new Request(`https://app.test/api/telefone/transcricao?call=${CALL}&k=${key}`, { method: 'POST', body: new URLSearchParams(o).toString() });
  assert.equal((await transcricao(ev({ TranscriptionEvent: 'transcription-content', TranscriptionData: '{"transcript":"x"}' }, 'f'.repeat(32)), store, C)).status, 403);
  await transcricao(ev({ TranscriptionEvent: 'transcription-content', Track: 'outbound_track', SequenceId: '2', Final: 'true', TranscriptionData: '{"transcript":"Quero ar condicionado na sala"}' }), store, C);
  await transcricao(ev({ TranscriptionEvent: 'transcription-content', Track: 'inbound_track', SequenceId: '1', Final: 'true', TranscriptionData: '{"transcript":"Bom dia, fala da ENAT"}' }), store, C);
  await transcricao(ev({ TranscriptionEvent: 'transcription-content', Track: 'inbound_track', SequenceId: '3', Final: 'false', TranscriptionData: '{"transcript":"parcial"}' }), store, C);
  const keep = { ...process.env };
  try {
    Object.assign(process.env, { TWILIO_ACCOUNT_SID: C.sid, TWILIO_API_KEY: C.key, TWILIO_API_SECRET: C.secret, TWILIO_CALLER_ID: C.callerId });
    const get = async (q = '') => (await handleTelefone(new Request(`https://app.test/api/telefone/transcricao?call=${CALL}${q}`), 'telefone/transcricao', store)).json();
    assert.deepEqual((await get()).falas, [{ q: 'ENAT', t: 'Bom dia, fala da ENAT' }, { q: 'Cliente', t: 'Quero ar condicionado na sala' }]);
    await get('&apagar=1');
    assert.deepEqual((await get()).falas, [], 'deleted from the server after the app has it');
  } finally { process.env = keep; }
});

test('Twilio identity check not approved is explained (not "invalid key")', async () => {
  const { erroTxt } = await import('../netlify/lib/telefone.mjs');
  assert.match(erroTxt({ code: 20003, message: 'twilio 401 20003 Primary compliance profile is not approved. Please complete the KYC process in Trust Hub' }), /verificação de identidade/);
  assert.match(erroTxt({ code: 20003, message: 'Authenticate' }), /chave do Twilio não é válida/);
});

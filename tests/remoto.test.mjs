import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { handleRemoto, alphaHeaders, tuyaSign, tuyaFaults } from '../netlify/lib/remoto.mjs';

const blobs = () => { const m = new Map(); return { get: async (k) => m.get(k) ?? null, setJSON: async (k, v) => m.set(k, v), delete: async (k) => m.delete(k) }; };
const req = (path, body) => new Request('https://app.test/api/' + path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
const env = (vars, fn) => async () => { const old = { ...process.env }; Object.assign(process.env, vars); try { await fn(); } finally { for (const k of Object.keys(vars)) if (old[k] === undefined) delete process.env[k]; else process.env[k] = old[k]; } };

test('AlphaESS: SHA-512 signature of appId + secret + timestamp in seconds', () => {
  const h = alphaHeaders('alpha1', 'sec', 1_700_000_000_123);
  assert.equal(h.timestamp, '1700000000');
  assert.equal(h.sign, createHash('sha512').update('alpha1sec1700000000').digest('hex'));
  assert.equal(h.appId, 'alpha1');
});

test('remote access without keys says it is not configured yet', env({ ALPHAESS_APP_ID: '', ALPHAESS_APP_SECRET: '', TUYA_ACCESS_ID: '', TUYA_ACCESS_SECRET: '', DAIKIN_CLIENT_ID: '', DAIKIN_CLIENT_SECRET: '', SEMS_USER: '', SEMS_PASSWORD: '' }, async () => {
  const c = await (await handleRemoto(req('remoto/config'), 'remoto/config', blobs())).json();
  assert.deepEqual(c, { alpha: false, tuya: false, daikin: false, sems: false });
  const r = await handleRemoto(req('remoto/alpha/estado?sn=AL123456'), 'remoto/alpha/estado', blobs());
  assert.equal(r.status, 503);assert.match((await r.json()).error, /ainda não está configurada/);
}));

test('AlphaESS: live data of one system, and errors in Portuguese', env({ ALPHAESS_APP_ID: 'a', ALPHAESS_APP_SECRET: 's' }, async () => {
  const calls = [];
  const fetcher = async (url) => { calls.push(url); return { json: async () => url.includes('getEssList') ? { code: 200, data: [{ sysSn: 'AL123456', emsStatus: 'Normal' }] } : { code: 200, data: { ppv: 3200, pload: 900, soc: 76 } } }; };
  const j = await (await handleRemoto(req('remoto/alpha/estado?sn=al123456'), 'remoto/alpha/estado', blobs(), { fetcher })).json();
  assert.equal(j.sistema.emsStatus, 'Normal');assert.equal(j.ultimo.ppv, 3200);
  assert.ok(calls.some((u) => u.endsWith('/getLastPowerData?sysSn=AL123456')));
  const off = async () => ({ json: async () => ({ code: 6042, msg: 'system offline' }) });
  const r = await handleRemoto(req('remoto/alpha/estado?sn=AL123456'), 'remoto/alpha/estado', blobs(), { fetcher: off });
  assert.equal(r.status, 502);assert.match((await r.json()).error, /offline/);
}));

test('Smart Life (Tuya): signed requests, token kept, faults named from the device specification, commands sent', env({ TUYA_ACCESS_ID: 'tid', TUYA_ACCESS_SECRET: 'tsec', TUYA_ENDPOINT: 'https://tuya.test' }, async () => {
  const store = blobs(), seen = [];
  const fetcher = async (url, o) => {
    seen.push([o.method, url.replace('https://tuya.test', ''), o.headers]);
    const p = url.replace('https://tuya.test', '');
    const res = p.startsWith('/v1.0/token') ? { access_token: 'TK', expire_time: 7200 }
      : p.endsWith('/status') ? [{ code: 'switch', value: true }, { code: 'temp_set', value: 550 }, { code: 'fault', value: 5 }]
      : p.endsWith('/specifications') ? { functions: [{ code: 'temp_set', type: 'Integer', values: '{"min":300,"max":700,"scale":1,"unit":"℃"}' }], status: [{ code: 'fault', type: 'Bitmap', values: '{"label":["E1 sensor","E2 pressão","E3 fluxo"]}' }] }
      : p.endsWith('/commands') ? true
      : { name: 'Aquapura', product_name: 'Bomba de calor', online: true };
    return { json: async () => ({ success: true, result: res }) };
  };
  const j = await (await handleRemoto(req('remoto/tuya/estado?id=bf123456abc'), 'remoto/tuya/estado', store, { fetcher })).json();
  assert.equal(j.online, true);assert.deepEqual(j.avarias, ['E1 sensor', 'E3 fluxo']);
  const [m, path, h] = seen.find((x) => x[1].endsWith('/status'));
  assert.equal(h.access_token, 'TK');assert.equal(h.sign, tuyaSign({ id: 'tid', secret: 'tsec', token: 'TK', t: h.t, nonce: h.nonce, method: m, path }));
  assert.equal(seen.filter((x) => x[1].startsWith('/v1.0/token')).length, 1, 'one token for several requests');
  const c = await handleRemoto(req('remoto/tuya/comando', { id: 'bf123456abc', code: 'temp_set', value: 600 }), 'remoto/tuya/comando', store, { fetcher });
  assert.equal(c.status, 200);
  assert.equal((await handleRemoto(req('remoto/tuya/comando', { id: 'bf123456abc', code: 'x;y', value: 1 }), 'remoto/tuya/comando', store, { fetcher })).status, 400);
}));

test('Tuya faults: zero means no fault', () => {
  assert.deepEqual(tuyaFaults([{ code: 'fault', value: 0 }], null), []);
  assert.deepEqual(tuyaFaults([{ code: 'fault', value: 2 }], null), ['Avaria 2']);
});

test('Daikin: link for the client, one-time authorization, status summary, commands and revocation', env({ DAIKIN_CLIENT_ID: 'dkid', DAIKIN_CLIENT_SECRET: 'dksec', LINK_URL: 'https://propostas.test' }, async () => {
  const { handleDaikinPublico, daikinAuthorizeUrl } = await import('../netlify/lib/remoto.mjs');
  const store = blobs(), seen = [];
  const fetcher = async (url, o = {}) => {
    seen.push([o.method, url, o.body]);
    if (url.endsWith('/oidc/token')) return { ok: true, status: 200, json: async () => ({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600 }) };
    if (url.endsWith('/revoke')) return { ok: true, status: 200, json: async () => ({}) };
    if (o.method === 'PATCH') return { ok: true, status: 204, json: async () => null };
    return { ok: true, status: 200, json: async () => ([{ _id: 'gw1', deviceModel: 'Altherma', isCloudConnectionUp: { value: true }, managementPoints: [
      { embeddedId: '0', managementPointType: 'gateway', errorCode: { value: '' } },
      { embeddedId: '1', managementPointType: 'climateControl', name: { value: 'Sala' }, onOffMode: { value: 'on', settable: true }, operationMode: { value: 'heating', settable: true, values: ['heating', 'cooling'] }, isInErrorState: { value: true }, errorCode: { value: 'U4-01' },
        sensoryData: { value: { roomTemperature: { value: 21.5 }, outdoorTemperature: { value: 8 } } },
        temperatureControl: { value: { operationModes: { heating: { setpoints: { roomTemperature: { value: 22, minValue: 12, maxValue: 30, stepValue: 0.5, settable: true } } } } } } },
    ] }]) };
  };
  // Sem autorização ainda
  let r = await handleRemoto(req('remoto/daikin/estado?ref=eq12345'), 'remoto/daikin/estado', store, { fetcher });
  assert.equal(r.status, 409);
  // Link para o cliente
  const { url } = await (await handleRemoto(req('remoto/daikin/link', { ref: 'eq12345' }), 'remoto/daikin/link', store)).json();
  assert.match(url, /^https:\/\/propostas\.test\/api\/daikin\/ligar\?s=[a-f0-9]{32}$/);
  const s = new URL(url).searchParams.get('s');
  const go = await handleDaikinPublico(new Request(url), 'daikin/ligar', store);
  assert.equal(go.status, 302);assert.equal(go.headers.get('location'), daikinAuthorizeUrl(s, 'dkid'));
  assert.match(go.headers.get('location'), /scope=openid%20onecta%3Abasic\.integration%20offline_access/);
  // Retorno com o código
  const back = await handleDaikinPublico(new Request('https://app.test/api/daikin/retorno?code=C1&state=' + s), 'daikin/retorno', store, { fetcher });
  assert.match(await back.text(), /Obrigado/);
  assert.match(seen[0][2], /grant_type=authorization_code/);assert.match(seen[0][2], /client_secret=dksec/);
  // O mesmo link não serve duas vezes
  assert.match(await (await handleDaikinPublico(new Request('https://app.test/api/daikin/retorno?code=C2&state=' + s), 'daikin/retorno', store, { fetcher })).text(), /expirado/);
  // Estado resumido
  const j = await (await handleRemoto(req('remoto/daikin/estado?ref=eq12345'), 'remoto/daikin/estado', store, { fetcher })).json();
  const m = j.dispositivos[0].unidades;
  assert.equal(m.length, 1, 'gateway without error is hidden');
  assert.equal(m[0].erro, 'U4-01');assert.equal(m[0].ligado, true);assert.equal(m[0].sensores.roomTemperature, 21.5);
  assert.deepEqual(m[0].pontos[0], { code: 'roomTemperature', value: 22, min: 12, max: 30, step: 0.5, settable: true, path: '/operationModes/heating/setpoints/roomTemperature' });
  // Comando
  r = await handleRemoto(req('remoto/daikin/comando', { ref: 'eq12345', device: 'gw1', mp: '1', characteristic: 'temperatureControl', path: m[0].pontos[0].path, value: 23 }), 'remoto/daikin/comando', store, { fetcher });
  assert.equal(r.status, 200);
  const p = seen.find((x) => x[0] === 'PATCH');
  assert.match(p[1], /\/gateway-devices\/gw1\/management-points\/1\/characteristics\/temperatureControl$/);assert.deepEqual(JSON.parse(p[2]), { path: '/operationModes/heating/setpoints/roomTemperature', value: 23 });
  assert.equal((await handleRemoto(req('remoto/daikin/comando', { ref: 'eq12345', device: 'gw1', mp: '1', characteristic: 'firmware', value: 1 }), 'remoto/daikin/comando', store, { fetcher })).status, 400);
  // Retirar a ligação
  assert.equal((await handleRemoto(req('remoto/daikin/desligar', { ref: 'eq12345' }), 'remoto/daikin/desligar', store, { fetcher })).status, 200);
  assert.ok(seen.some((x) => x[1].endsWith('/revoke')));
  assert.equal((await handleRemoto(req('remoto/daikin/estado?ref=eq12345'), 'remoto/daikin/estado', store, { fetcher })).status, 409);
}));

test('AlphaESS binding in two steps: CheckCode asks for the email code, then the email code binds', env({ ALPHAESS_APP_ID: 'a', ALPHAESS_APP_SECRET: 's' }, async () => {
  const calls = [];
  const fetcher = async (url, o) => { calls.push([url, o.method, o.body]); return { json: async () => ({ code: 200, msg: 'Success', data: null }) }; };
  let r = await handleRemoto(req('remoto/alpha/codigo', { sn: 'al123456', check: 'Ab12Cd' }), 'remoto/alpha/codigo', blobs(), { fetcher });
  assert.equal(r.status, 200);
  assert.ok(calls[0][0].endsWith('/getVerificationCode?sysSn=AL123456&checkCode=Ab12Cd'), 'CheckCode keeps its case');
  assert.equal(calls.length, 1, 'no binding yet');
  r = await handleRemoto(req('remoto/alpha/associar', { sn: 'AL123456', code: '483920' }), 'remoto/alpha/associar', blobs(), { fetcher });
  assert.equal(r.status, 200);
  assert.ok(calls[1][0].endsWith('/bindSn'));assert.deepEqual(JSON.parse(calls[1][2]), { sysSn: 'AL123456', code: '483920' });
  assert.equal((await handleRemoto(req('remoto/alpha/associar', { sn: 'AL123456', code: '' }), 'remoto/alpha/associar', blobs(), { fetcher })).status, 400);
  const wrong = async () => ({ json: async () => ({ code: 6046, msg: 'Verification code error' }) });
  r = await handleRemoto(req('remoto/alpha/associar', { sn: 'AL123456', code: '1' }), 'remoto/alpha/associar', blobs(), { fetcher: wrong });
  assert.match((await r.json()).error, /email/);
}));

test('AlphaESS: energy of a day, read and change the battery charge/discharge schedules (15-minute steps, read back)', env({ ALPHAESS_APP_ID: 'a', ALPHAESS_APP_SECRET: 's' }, async () => {
  const calls = [];
  let carga = { gridCharge: 0, timeChaf1: '00:00', timeChae1: '00:00', timeChaf2: '00:00', timeChae2: '00:00', batHighCap: 100 };
  const fetcher = async (url, o) => {
    calls.push([url, o.method, o.body]);
    const p = url.replace('https://openapi.alphaess.com/api', '');
    const data = p.startsWith('/getOneDateEnergyBySn') ? { epv: 21.4, eInput: 3.1, eOutput: 8.2 }
      : p.startsWith('/getOneDayPowerBySn') ? [{ uploadTime: '2026-11-24 12:00:00', ppv: 3200, load: 800, cbat: 80 }]
      : p.startsWith('/getChargeConfigInfo') ? carga
      : p.startsWith('/getDisChargeConfigInfo') ? { ctrDis: 0, timeDisf1: '00:00', timeDise1: '00:00', timeDisf2: '00:00', timeDise2: '00:00', batUseCap: 10 }
      : p.startsWith('/updateChargeConfigInfo') ? ((carga = { ...JSON.parse(o.body) }), null) : null;
    return { json: async () => ({ code: 200, msg: 'Success', data }) };
  };
  let j = await (await handleRemoto(req('remoto/alpha/dia?sn=al1234&data=2026-11-24'), 'remoto/alpha/dia', blobs(), { fetcher })).json();
  assert.equal(j.energia.epv, 21.4);assert.equal(j.potencia.length, 1);
  assert.ok(calls.some(([u]) => u.endsWith('/getOneDateEnergyBySn?sysSn=AL1234&queryDate=2026-11-24')));
  j = await (await handleRemoto(req('remoto/alpha/config?sn=AL1234'), 'remoto/alpha/config', blobs(), { fetcher })).json();
  assert.equal(j.carga.batHighCap, 100);assert.equal(j.descarga.batUseCap, 10);
  const ok = { sn: 'AL1234', tipo: 'carga', gridCharge: 1, timeChaf1: '02:00', timeChae1: '05:30', timeChaf2: '00:00', timeChae2: '00:00', batHighCap: 90 };
  j = await (await handleRemoto(req('remoto/alpha/config', ok), 'remoto/alpha/config', blobs(), { fetcher })).json();
  assert.equal(j.ok, true);assert.equal(j.lido.timeChaf1, '02:00');
  const sent = calls.find(([u]) => u.endsWith('/updateChargeConfigInfo'));assert.equal(sent[1], 'POST');
  assert.deepEqual(JSON.parse(sent[2]), { sysSn: 'AL1234', batHighCap: 90, gridCharge: 1, timeChaf1: '02:00', timeChae1: '05:30', timeChaf2: '00:00', timeChae2: '00:00' });
  for (const bad of [{ ...ok, timeChaf1: '02:10' }, { ...ok, batHighCap: 120 }, { ...ok, tipo: 'outro' }, { ...ok, gridCharge: 2 }])
    assert.equal((await handleRemoto(req('remoto/alpha/config', bad), 'remoto/alpha/config', blobs(), { fetcher })).status, 400);
}));

test('GoodWe SEMS+: logs in once (hashed password, signature), finds the installation by inverter SN, remembers it and summarises the data', env({ SEMS_USER: 'enat', SEMS_PASSWORD: 'x' }, async () => {
  const store = blobs(), calls = [];
  const fetcher = async (url, o) => { calls.push([url, o]);
    const p = url.replace('https://eu-gateway.semsportal.com/web/sems', '');
    const ok = (data) => ({ json: async () => ({ code: '00000', data }) });
    if (url.includes('cross-login')) return { json: async () => ({ code: '00000', data: { uid: 'u', token: 'TK', timestamp: 1, client: 'semsPlusWeb', api: 'https://eu-gateway.semsportal.com/web/sems' } }) };
    if (p.startsWith('/sems-plant/api/portal/stations/page')) return ok({ total: 2, current: 1, dataList: [{ id: 'aaaaaaaa-1', stationName: 'Outro' }, { id: 'bbbbbbbb-2', stationName: 'Casa Silva' }] });
    if (p.includes('all-status')) return ok({ deviceDetailList: [{ deviceType: 'INVERTER', statusDetailList: [{ status: 1, snList: [p.includes('bbbbbbbb-2') ? '5048KETU1234' : 'OUTRO123'], detailMap: {} }] }] });
    if (p.includes('/flow')) return ok({ name: 'Casa Silva', pSystem: 3.2, pConsum: 0.8, pGrid: 2.4, soc: 80 });
    if (p.includes('/telemetry')) return ok([{ code: 'system', factors: [{ code: 'Temperature', data: '41.5', unit: '℃' }] }, { code: 'ac', factors: [{ code: 'pAc', data: '3.2', unit: 'kW' }] }]);
    if (p.includes('/telecounting')) return ok([{ code: 'telecounting_today', factors: [{ code: 'proPvStatsToday', data: '12.5' }] }, { code: 'telecounting_lifetime', factors: [{ code: 'proPvStatsTotal', data: '4000' }] }]);
    return ok(null); };
  const j = await (await handleRemoto(req('remoto/sems/estado?sn=5048ketu1234'), 'remoto/sems/estado', store, { fetcher })).json();
  assert.equal(j.nome, 'Casa Silva');assert.equal(j.estado, 'A produzir');assert.equal(j.agoraW, 3200);assert.equal(j.hojeKwh, 12.5);assert.equal(j.totalKwh, 4000);
  assert.equal(j.fluxo.casa, '800 W');assert.equal(j.fluxo.rede, '2400 W (a vender)');assert.equal(j.inversores[0].temp, 41.5);assert.equal(j.inversores[0].potenciaW, 3200);
  const login = calls.filter((c) => c[0].includes('cross-login'));assert.equal(login.length, 1);
  assert.notEqual(JSON.parse(login[0][1].body).pwd, 'x');
  const flow = calls.find((c) => c[0].includes('/flow'));assert.equal(JSON.parse(flow[1].headers.token).token, 'TK');assert.ok(flow[1].headers['X-Signature']);
  calls.length = 0;
  await handleRemoto(req('remoto/sems/estado?sn=5048KETU1234'), 'remoto/sems/estado', store, { fetcher });
  assert.ok(calls.every((c) => c[0].includes('bbbbbbbb-2') || c[0].includes('/equipments/')));
  const nf = await handleRemoto(req('remoto/sems/estado?sn=NAOEXISTE1'), 'remoto/sems/estado', store, { fetcher });
  assert.equal(nf.status, 404);assert.equal((await nf.json()).instalacoes, undefined);
  // Se a instalação guardada deixar de ter este inversor, não mostra os dados dela.
  await store.setJSON('sems-sn-5048KETU1234', { id: 'aaaaaaaa-1' });
  const j2 = await (await handleRemoto(req('remoto/sems/estado?sn=5048KETU1234'), 'remoto/sems/estado', store, { fetcher })).json();
  assert.equal(j2.nome, 'Casa Silva');assert.equal(j2.inversores[0].sn, '5048KETU1234');
}));

test('Smart Life list shows the home of each device (one home per client in the ENAT account)', env({ TUYA_ACCESS_ID: 'tid', TUYA_ACCESS_SECRET: 'tsec', TUYA_ENDPOINT: 'https://tuya.test' }, async () => {
  const store = blobs(), homes = [];
  const fetcher = async (url) => {
    const p = url.replace('https://tuya.test', '');
    const res = p.startsWith('/v1.0/token') ? { access_token: 'TK', expire_time: 7200 }
      : p.startsWith('/v1.0/iot-01/associated-users/devices') ? { devices: [{ id: 'd1', name: 'AC sala', product_name: 'Ekallor', online: true, owner_id: '11' }, { id: 'd2', name: 'Bomba', online: false, owner_id: '22' }, { id: 'd3', name: 'Sem casa', online: true }], has_more: false }
      : p.startsWith('/v1.0/homes/') ? (homes.push(p), { name: p.endsWith('/11') ? 'Casa Jorge Nobre' : 'Casa Ana' })
      : {};
    return { json: async () => ({ success: true, result: res }) };
  };
  const j = await (await handleRemoto(new Request('https://app.test/api/remoto/tuya/dispositivos'), 'remoto/tuya/dispositivos', store, { fetcher })).json();
  assert.deepEqual(j.dispositivos.map((d) => [d.id, d.casa]), [['d1', 'Casa Jorge Nobre'], ['d2', 'Casa Ana'], ['d3', '']]);
  assert.equal(homes.length, 2, 'each home is read once');
  assert.ok(!('casaId' in j.dispositivos[0]));
}));

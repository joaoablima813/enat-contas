import test from 'node:test';
import assert from 'node:assert/strict';
import { due, temObra, pausas, emailText, waTemplate, waNumber, runLembretes, payloadWa, lerPayloadWa, modelosBotoes } from '../netlify/lib/lembretes.mjs';

const D = 864e5, now = Date.parse('2026-11-24T11:00:00Z'); // terça-feira, 11h em Lisboa
const at = (d) => new Date(now - d * D).toISOString();
const doc = (x = {}) => ({ client: 'Ana Silva', date: '2026-11-10', validity: 30, status: 'enviado', email: 'ana@exemplo.pt', contact: '912 345 678', ...x });

test('reminders at 4 and 10 days, stopping on any answer, expiry, accepted/refused or a won/lost lead', () => {
  const rows = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((id) => ({ id, document: doc(id === 5 ? { status: 'aceite' } : id === 6 ? { lead: 'L6' } : id === 7 ? { date: '2026-10-01', validity: 15 } : {}) }));
  const events = [
    { quoteId: 1, kind: 'enviado', at: at(4.2) },                                                         // 4 dias → 1.º
    { quoteId: 2, kind: 'enviado', at: at(10.5) }, { quoteId: 2, kind: 'lembrete', note: 'Lembrete 1 (4 dias) · email', at: at(6) }, // 10 dias → 2.º
    { quoteId: 3, kind: 'enviado', at: at(5) }, { quoteId: 3, kind: 'lembrete', note: 'Lembrete 1 (4 dias) · email', at: at(1) },   // já enviado
    { quoteId: 4, kind: 'enviado', at: at(5) }, { quoteId: 4, kind: 'duvida', at: at(3) },                 // tem dúvidas: em conversa
    { quoteId: 5, kind: 'enviado', at: at(5) },                                                           // aceite na app
    { quoteId: 6, kind: 'enviado', at: at(5) },                                                           // lead perdida
    { quoteId: 7, kind: 'enviado', at: at(5) },                                                           // expirada
    { quoteId: 8, kind: 'enviado', at: at(2) },                                                           // cedo demais
    { quoteId: 9, kind: 'enviado', at: at(12) }, { quoteId: 9, kind: 'pensar', at: at(8) },               // respondeu
  ];
  const r = due(rows, events, [{ id: 'L6', stage: 'perdido' }], now);
  assert.deepEqual(r.map((x) => [x.quote, x.step]), [[1, 1], [2, 2]]);
});

test('reminders stop when the client already has a job, even one created by hand', () => {
  const rows = [1, 2, 3, 4, 5, 6, 7].map((id) => ({ id, document: doc({ client: 'Cliente ' + id, email: 'c' + id + '@exemplo.pt', contact: '91' + id + ' 000 000' }) }));
  rows[3].document.client = 'Idália Rocha';
  const events = rows.map((r) => ({ quoteId: r.id, kind: 'enviado', at: at(4.5) }));
  const obras = [
    { id: 'o1', orc: 1, status: 'em_curso', client: 'Outro' },                                         // obra feita deste orçamento
    { id: 'o2', status: 'concluida', done: '2026-11-15', client: 'X', email: 'C2@exemplo.pt' },        // obra à mão, mesmo email
    { id: 'o3', status: 'em_curso', client: 'Y', phone: '+351 913 000 000' },                          // mesmo telemóvel
    { id: 'o4', status: 'pausada', client: 'idalia  ROCHA' },                                          // mesmo nome completo
    { id: 'o5', status: 'concluida', done: '2025-01-10', client: 'Cliente 5', email: 'c5@exemplo.pt' }, // obra antiga: novo orçamento segue
    { id: 'o6', status: 'orcamento', client: 'Cliente 6', email: 'c6@exemplo.pt' },                    // ainda em orçamento
    { id: 'o7', status: 'concluida', antiga: true, client: 'Cliente 7', email: 'c7@exemplo.pt' },       // histórico anterior à app
  ];
  assert.deepEqual(due(rows, events, [], now, obras).map((x) => x.quote), [5, 6, 7]);
  assert.equal(temObra(9, { client: 'Ana' }, [{ status: 'em_curso', client: 'Ana' }]), false); // só o primeiro nome não chega
});

test('client messages: link, validity and the options to answer', () => {
  const v = { nome: 'Ana', numero: 'ORC 2026/0012', tema: 'ar condicionado', validade: '10/12/2026', link: 'https://x/proposta/abc', eu: 'João Lima', tel: '912 000 000' };
  const a = emailText(1, v), b = emailText(2, v);
  assert.match(a.subject, /O seu orçamento ORC 2026\/0012/);
  assert.match(a.text, /^Olá Ana,[\s\S]*para ar condicionado[\s\S]*https:\/\/x\/proposta\/abc[\s\S]*válida até 10\/12\/2026[\s\S]*João Lima/);
  assert.match(b.subject, /Ainda está interessado/);
  assert.match(b.text, /ajustar a proposta[\s\S]*motivo/);
  const t = waTemplate(2, v, 'abc');
  assert.equal(t.name, 'enat_lembrete_10_dias');
  assert.deepEqual(t.components[0].parameters.map((p) => p.text), ['Ana', 'ORC 2026/0012', '10/12/2026']);
  assert.equal(t.components[1].parameters[0].text, 'abc');
  assert.equal(waNumber('912 345 678'), '351912345678');
  assert.equal(waNumber('+351 912 345 678'), '351912345678');
  assert.equal(waNumber('258 000 000'), '');
});

test('«Preciso de mais tempo»: notice on the chosen day', () => {
  const rows = [{ id: 3, document: doc() }];
  const ev = [{ quoteId: 3, kind: 'enviado', at: at(9) }, { quoteId: 3, kind: 'mais_tarde', note: 'Volta a falar a partir de 24/11/2026', at: at(5) }];
  assert.equal(pausas(ev, rows, now)[0].title, 'Voltar a contactar: Ana Silva');
  assert.equal(pausas(ev, rows, now - D).length, 0);
});

test('run: sends email and WhatsApp once, records the reminder and skips at night', async () => {
  const blobs = new Map(), store = { get: async (k) => blobs.get(k) ?? null, setJSON: async (k, v) => blobs.set(k, v) };
  blobs.set('proposta-link-1', { token: 'tok1' });
  const mails = [], was = [], recs = [];
  const deps = { load: async () => ({ rows: [{ id: 1, document: doc() }], events: [{ quoteId: 1, kind: 'enviado', at: at(4.5) }] }), mail: async (...a) => mails.push(a), wa: async (...a) => was.push(a), waOn: true, record: async (...a) => recs.push(a), push: async () => {} };
  assert.deepEqual(await runLembretes(store, Date.parse('2026-11-24T22:00:00Z'), deps), { skipped: 'hora' });
  assert.equal((await runLembretes(store, now, deps)).sent, 1);
  assert.equal(mails[0][0], 'ana@exemplo.pt');
  assert.match(mails[0][2], /\/proposta\/tok1/);
  assert.equal(was[0][0], '351912345678');
  assert.match(recs[0][1], /^Lembrete 1 \(4 dias\) · email \+ WhatsApp$/);
  assert.equal((await runLembretes(store, now + 20 * 60e3, deps)).sent, 0); // não repete
});

test('run: old proposals find their link in the sent PDF, and a reminder that could not go out is tried again', async () => {
  const blobs = new Map(), meta = new Map([['pdf-tokvelho', { metadata: { quote: 2 } }]]);
  const store = { get: async (k) => blobs.get(k) ?? null, setJSON: async (k, v) => blobs.set(k, v), list: async () => ({ blobs: [...meta.keys()].map((key) => ({ key })) }), getMetadata: async (k) => meta.get(k) ?? null };
  const mails = [], recs = [];
  let falha = true;
  const deps = { load: async () => ({ rows: [{ id: 2, document: doc() }], events: [{ quoteId: 2, kind: 'enviado', at: at(6) }] }), mail: async (...a) => { if (falha) throw new Error('smtp'); mails.push(a); }, waOn: false, record: async (...a) => recs.push(a), push: async () => {} };
  assert.equal((await runLembretes(store, now, deps)).sent, 0, 'the email failed');
  assert.deepEqual(blobs.get('lembretes-enviados') || {}, {}, 'not marked as sent');
  assert.equal(blobs.get('proposta-link-2').token, 'tokvelho', 'link found in the PDF metadata and kept');
  falha = false;
  assert.equal((await runLembretes(store, now + 20 * 60e3, deps)).sent, 1, 'tried again later');
  assert.match(mails[0][2], /\/proposta\/tokvelho/);
  assert.equal((await runLembretes(store, now + 40 * 60e3, deps)).sent, 0, 'and only once');
});

test('run: WhatsApp template not approved yet (132001) → no retry for 6 hours, then tries again', async () => {
  const blobs = new Map([['proposta-link-7', { token: 't7' }]]), store = { get: async (k) => blobs.get(k) ?? null, setJSON: async (k, v) => blobs.set(k, v) };
  let tent = 0, aprovado = false;
  const semEmail = { ...doc(), email: '' };
  const deps = { load: async () => ({ rows: [{ id: 7, document: semEmail }], events: [{ quoteId: 7, kind: 'enviado', at: at(4.5) }] }), mail: async () => {}, waOn: true,
    wa: async () => { tent++; if (!aprovado) throw new Error('whatsapp 404 132001 (#132001) Template name does not exist in the translation'); }, record: async () => {}, push: async () => {} };
  assert.equal((await runLembretes(store, now, deps)).sent, 0);
  assert.equal((await runLembretes(store, now + 20 * 60e3, deps)).sent, 0);
  assert.equal((await runLembretes(store, now + 5 * 3600e3, deps)).sent, 0);
  assert.equal(tent, 1, 'only one failed attempt in 6 hours');
  aprovado = true;
  assert.equal((await runLembretes(store, now + 6.5 * 3600e3, deps)).sent, 1, 'sent once the template is approved');
  assert.equal(tent, 2);
});

test('run: old unanswered proposals (still valid) get the 10-day reminder, one email per client', async () => {
  const blobs = new Map([['proposta-link-5', { token: 't5' }], ['proposta-link-6', { token: 't6' }]]), store = { get: async (k) => blobs.get(k) ?? null, setJSON: async (k, v) => blobs.set(k, v) };
  const mails = [], recs = [];
  const velho = { ...doc(), date: '2026-11-01', validity: 60 };
  const deps = { load: async () => ({ rows: [{ id: 5, document: velho }, { id: 6, document: velho }], events: [{ quoteId: 5, kind: 'enviado', at: at(22) }, { quoteId: 6, kind: 'enviado', at: at(22) }] }), mail: async (...a) => mails.push(a), waOn: false, record: async (...a) => recs.push(a), push: async () => {} };
  assert.equal((await runLembretes(store, now, deps)).sent, 1, 'two proposals for the same client → one email');
  assert.match(mails[0][1], /Ainda está interessado/);
  assert.equal((await runLembretes(store, now + 20 * 60e3, deps)).sent, 0, 'the other one is not sent later either');
});

test('WhatsApp quick replies: signed answer per proposal, template with buttons only once approved', async () => {
  const p = payloadWa(12, 'avancar', 'k1');
  assert.deepEqual(lerPayloadWa(p, 'k1'), { quote: 12, kind: 'avancar' });
  assert.equal(lerPayloadWa(p, 'outra'), null, 'another key does not validate');
  assert.equal(lerPayloadWa(p.replace('|12|', '|13|'), 'k1'), null, 'cannot answer for another proposal');
  assert.equal(lerPayloadWa('enat|12|adjudicar|0000000000000000', 'k1'), null);
  const v = { nome: 'Ana', numero: 'ORC 2026/0012', validade: '10/12/2026' };
  const t = waTemplate(1, v, 'tok', 12);
  assert.equal(t.name, 'enat_lembrete_4_dias_b');
  assert.deepEqual(t.components.slice(2).map((c) => [c.sub_type, c.index]), [['quick_reply', '1'], ['quick_reply', '2'], ['quick_reply', '3']]);
  assert.equal(waTemplate(1, v, 'tok').components.length, 2);
  // Creates the templates with buttons from the current ones (same text and link) and remembers the state.
  const blobs = new Map(), store = { get: async (k) => blobs.get(k) ?? null, setJSON: async (k, v) => blobs.set(k, v) }, calls = [];
  const old = (name) => ({ name, status: 'APPROVED', components: [{ type: 'BODY', text: 'Olá {{1}}', example: { body_text: [['Ana']] } }, { type: 'BUTTONS', buttons: [{ type: 'URL', text: 'Ver', url: 'https://x/proposta/{{1}}', example: ['https://x/proposta/a'] }] }] });
  let list = [old('enat_lembrete_4_dias'), old('enat_lembrete_10_dias')];
  const f = async (url, o = {}) => { calls.push([o.method || 'GET', url, o.body]); return { ok: true, json: async () => (o.method === 'POST' ? { id: '1', status: 'PENDING' } : { data: list }) }; };
  assert.deepEqual(await modelosBotoes(store, 1e12, { token: 'x', base: 'https://api', f }), {});
  const posts = calls.filter((c) => c[0] === 'POST').map((c) => JSON.parse(c[2]));
  assert.deepEqual(posts.map((p) => p.name), ['enat_lembrete_4_dias_b', 'enat_lembrete_10_dias_b']);
  assert.deepEqual(posts[0].components[1].buttons.map((b) => b.type + ':' + b.text), ['URL:Ver', 'QUICK_REPLY:Quero avançar', 'QUICK_REPLY:Ainda estou a pensar', 'QUICK_REPLY:Não vou avançar']);
  assert.equal(posts[0].components[0].text, 'Olá {{1}}');
  calls.length = 0;
  assert.deepEqual(await modelosBotoes(store, 1e12 + 3600e3, { token: 'x', base: 'https://api', f }), {});
  assert.equal(calls.length, 0, 'asks Meta at most every 6 hours');
  list = [...list, { name: 'enat_lembrete_4_dias_b', status: 'APPROVED' }, { name: 'enat_lembrete_10_dias_b', status: 'PENDING' }];
  assert.deepEqual(await modelosBotoes(store, 1e12 + 7 * 3600e3, { token: 'x', base: 'https://api', f }), { 1: true });
  // The reminder uses the buttons template only for the approved step.
  blobs.set('proposta-link-1', { token: 'tok1' });
  const was = [], recs = [];
  const deps = { load: async () => ({ rows: [{ id: 1, document: doc() }], events: [{ quoteId: 1, kind: 'enviado', at: at(4.5) }] }), mail: async () => {}, wa: async (...a) => was.push(a), waOn: true, record: async (...a) => recs.push(a), push: async () => {}, modelos: async () => ({ 1: true }) };
  await runLembretes(store, now, deps);
  assert.equal(was[0][1].name, 'enat_lembrete_4_dias_b');
  assert.match(recs[0][1], /WhatsApp com botões/);
});

test('an answer by WhatsApp button stops the reminders', () => {
  const rows = [{ id: 1, document: doc() }];
  const events = [{ quoteId: 1, kind: 'enviado', at: at(4.5) }, { quoteId: 1, kind: 'avancar', at: at(1) }];
  assert.equal(due(rows, events, [], now).length, 0);
});

test('any message from the client (WhatsApp, email, page) stops the reminders and opens one ticket', async () => {
  const { pararLembretes, doCliente, emEspera } = await import('../netlify/lib/lembretes.mjs');
  const rows = [
    { id: 1, document: doc() },                                                        // Ana: email + telemóvel
    { id: 2, document: doc({ date: '2026-11-18' }) },                                  // Ana: segundo orçamento
    { id: 3, document: doc({ client: 'Rui Sá', email: 'rui@x.pt', contact: '933 111 222', lead: 'L3' }) },
    { id: 4, document: doc({ client: 'Eva', email: 'eva@x.pt', contact: '' }) },       // enviado depois da mensagem
  ];
  const events = [
    { quoteId: 1, kind: 'enviado', at: at(5) }, { quoteId: 2, kind: 'enviado', at: at(3) },
    { quoteId: 3, kind: 'enviado', at: at(5) }, { quoteId: 4, kind: 'enviado', at: at(1) },
  ];
  const esp = emEspera(rows, events, [], now);
  assert.deepEqual(doCliente(esp, { tel: '351912345678' }).map((x) => x.id), [1, 2]);
  assert.deepEqual(doCliente(esp, { email: 'EVA@x.pt', at: now - 2 * D }).map((x) => x.id), []); // escreveu antes do envio
  assert.deepEqual(doCliente(esp, { lead: 'L3' }).map((x) => x.id), [3]);
  const store = { get: async () => ({}) }, rec = [], tickets = [];
  const r = await pararLembretes(store, [
    { tel: '351912345678', at: now, via: 'WhatsApp', texto: 'Não estou interessado, obrigado' },
    { tel: '351912345678', at: now, via: 'WhatsApp', texto: 'segunda mensagem' },
    { email: 'rui@x.pt', at: now, via: 'email', texto: 'Já fiz noutro lado' },
    { tel: '351999999999', at: now, via: 'WhatsApp', texto: 'outra pessoa' },
  ], { now, load: async () => ({ rows, events }), record: async (q, note) => rec.push([q, note]), ticket: async (x) => tickets.push(x) });
  assert.equal(r.parados, 3);
  assert.deepEqual(rec.map((x) => x[0]), [1, 2, 3]);
  assert.match(rec[0][1], /respondeu por WhatsApp · lembretes automáticos parados/);
  assert.deepEqual(tickets.map((t) => [t.cliente, t.texto]), [['Ana Silva', 'WhatsApp: Não estou interessado, obrigado'], ['Rui Sá', 'Email: Já fiz noutro lado']]);
  // Com o evento registado, os lembretes deixam de ser devidos.
  const ev2 = [...events, ...rec.map(([quoteId, note]) => ({ quoteId, kind: 'contactou', note, at: new Date(now).toISOString() }))];
  assert.deepEqual(due(rows, ev2, [], now + 6 * D).map((x) => x.quote), [4]);
});

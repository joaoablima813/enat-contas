// «Extratos correntes»: conta corrente de cada fornecedor, a partir dos emails.
// Lê a caixa de correio (todas as pastas menos lixo, eliminados e rascunhos), encontra os emails com faturas, recibos
// e extratos dos fornecedores (enviados por eles, pelo TOConline, ou reencaminhados pelo Mário Duarte / Sónia da ENAT),
// guarda os PDFs e lê-os com a IA. Cada fatura fica paga quando aparece num recibo, é fatura-recibo, deixa de constar
// como pendente num extrato posterior, ou é marcada à mão na app.
// O trabalho é feito aos bocados (orçamento de tempo por chamada) e continua na chamada seguinte.
import { createHash } from 'node:crypto';

export const FORN = [
  { id: 'erges', nome: 'ERGES', full: 'ERGES - Energias Renováveis Geotermia Sol, Lda', re: /\berges\b|507718275|geotermia\s+sol/i },
  { id: 'sanitop', nome: 'Sanitop', re: /sanitop/i },
  { id: 'l3w', nome: 'L3W', re: /\bl3w\b|\bl3\s?w\b/i },
  { id: 'sanipower', nome: 'Sanipower', re: /sanipower/i },
  { id: 'hipercooling', nome: 'Hipercooling', re: /hiper\s?cooling/i },
  { id: 'tecnilima', nome: 'Tecnilima', re: /tecni\s?-?lima/i },
  // Só os emails da Massivecontrol (faturas). Os avisos de leads da MA Media não são documentos e ficam de fora.
  { id: 'mamedia', nome: 'Massivecontrol', full: 'Massivecontrol - Unipessoal, Lda (MA Media)', re: /massive\s?-?control/i, from: 'massivecontrol' },
];
const KEY = 'extratos/estado';
// Sobe quando se junta um fornecedor: as pastas voltam a ser lidas desde o início (os emails já lidos são saltados).
const FORN_V = 2;
const DESDE = new Date('2026-01-01T00:00:00Z');
const PISTA = /fatura|factura|extrato|conta\s*corrente|recibo|nota\s+de\s+cr[eé]dito|\b(FT|FR|FS|RC|RG|NC|ND)\s*[A-Z0-9]*\s*\d|documento/i;
const COLEGAS = /mario\.duarte@|s[oó]nia/i;
const fornDe = (t) => FORN.find((f) => f.re.test(String(t || ''))) || null;
const sha = (b) => createHash('sha1').update(b).digest('hex');
const r2 = (n) => Math.round(Number(n) * 100) / 100;
// Mesma fatura? Decide o número: «FT 2026/355», «FT2026/355», «2026/355», «FT A/355» e «355» comparam-se pela série, ano e número.
// Sem ano num dos lados, só é a mesma se o valor (ou a data) também bater, para não juntar faturas diferentes.
const numPartes = (n) => { const s = String(n || '').toUpperCase().replace(/\s+/g, ''); const m = s.match(/^([A-Z]*)?.*?(?:(\d{4})\/)?0*(\d+)$/) || []; return { s, tipo: (s.match(/^(FT|FR|FS|FA|VD|NC|ND|RC|RG|REC)/) || [])[1] || '', ano: m[2] || (s.match(/(20\d{2})/) || [])[1] || '', n: m[3] || '' }; };
const mesmaFatura = (a, b) => { const x = numPartes(a.numero), y = numPartes(b.numero); if (!x.n || !y.n) return false; if (x.s === y.s) return true; if (x.n !== y.n) return false;
  if (x.tipo && y.tipo && x.tipo !== y.tipo) return false; if (x.ano && y.ano) return x.ano === y.ano;
  const ta = Number(a.total), tb = Number(b.total); if (a.total != null && b.total != null && Number.isFinite(ta) && Number.isFinite(tb)) return Math.abs(ta - tb) <= 0.05; return !!a.data && a.data === b.data; };
export { mesmaFatura, numPartes };
export const numKey = (n) => String(n || '').toUpperCase().replace(/\s+/g, '').replace(/^(FT|FR|FS|RC|RG|NC|ND)([A-Z]*)(\d{4}\/)/, '$1$2$3');

export function htmlTexto(h) {
  return String(h || '').replace(/<(style|script|head)[\s\S]*?<\/\1>/gi, ' ').replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d|table)>/gi, '\n')
    .replace(/<\/t[dh]>/gi, '\t').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n)).replace(/&euro;/g, '€').replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n').trim();
}
const links = (h) => [...String(h || '').matchAll(/<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map((m) => ({ url: m[1].replace(/&amp;/g, '&'), txt: htmlTexto(m[2]) }))
  .filter((l) => /^https:\/\//i.test(l.url) && !/unsubscribe|cancelar|remover|privacidade|privacy|facebook|linkedin|instagram|twitter|youtube|mailto/i.test(l.url + ' ' + l.txt));

export async function lerEstado(store) {
  const e = (await store.get(KEY, { type: 'json' })) || {};
  return { v: 1, pastas: {}, emails: {}, docs: {}, manual: {}, ...e };
}
const gravar = (store, e) => store.setJSON(KEY, { ...e, at: Date.now() });

// ---------- 1. Procurar emails novos ----------
async function ligar() {
  const pass = process.env.SMTP_PASSWORD;
  if (!pass) throw Object.assign(new Error('O email não está configurado.'), { code: 'SEM_EMAIL' });
  const { ImapFlow } = await import('imapflow');
  const port = Number(process.env.IMAP_PORT || 993);
  const c = new ImapFlow({ host: process.env.IMAP_HOST || process.env.SMTP_HOST || 'mail.enat.pt', port, secure: port === 993, auth: { user: process.env.SMTP_USER || 'pontedelima@enat.pt', pass }, logger: false, connectionTimeout: 15000, greetingTimeout: 15000 });
  await c.connect();
  return c;
}

async function procurar(store, est, fim) {
  const { simpleParser } = await import('mailparser');
  const eu = String(process.env.SMTP_USER || 'pontedelima@enat.pt').toLowerCase();
  const c = await ligar();
  let novos = 0, completo = true;
  try {
    const fora = /(junk|spam|lixo|trash|deleted|eliminad|draft|rascunho|outbox|a enviar)/i;
    const pastas = (await c.list()).filter((f) => !f.flags?.has?.('\\Noselect') && !['\\Junk', '\\Trash', '\\Drafts'].includes(f.specialUse) && !fora.test(f.path)).map((f) => f.path);
    for (const pasta of pastas) {
      if (Date.now() > fim) { completo = false; break; }
      const lock = await c.getMailboxLock(pasta).catch(() => null);
      if (!lock) continue;
      try {
        const uv = String(c.mailbox.uidValidity), p = est.pastas[pasta]?.uv === uv && est.pastas[pasta]?.fv === FORN_V ? est.pastas[pasta] : { uv, last: 0, fv: FORN_V };
        const q = { since: DESDE, or: [...FORN.map((f) => ({ from: f.from || f.id })), { from: 'toconline' }, { from: 'mario.duarte' }, { from: 'sonia' }, { from: 'sónia' }, { subject: 'fatura' }, { subject: 'extrato' }, { subject: 'recibo' }, { subject: 'conta corrente' }, ...FORN.map((f) => ({ subject: f.nome })), ...FORN.map((f) => ({ body: f.nome }))] };
        if (p.last) q.uid = (p.last + 1) + ':*';
        const uids = ((await c.search(q, { uid: true })) || []).filter((u) => u > p.last).sort((a, b) => a - b);
        for (const uid of uids) {
          if (Date.now() > fim) { completo = false; break; }
          const m = await c.fetchOne(String(uid), { source: true, internalDate: true }, { uid: true });
          p.last = uid;
          if (!m?.source || m.source.length > 25e6) continue;
          const e = await simpleParser(m.source);
          const de = String(e.from?.value?.[0]?.address || '').toLowerCase(), deNome = String(e.from?.text || '');
          const texto = String(e.text || '').trim() || htmlTexto(e.html);
          const pdfs = (e.attachments || []).filter((a) => /pdf/i.test(a.contentType) || /\.pdf$/i.test(a.filename || ''));
          const tudo = [deNome, e.subject, texto.slice(0, 8000), ...pdfs.map((a) => a.filename)].join('\n');
          const forn = fornDe(tudo), colega = COLEGAS.test(de + ' ' + deNome) || (/@enat\.pt$/.test(de) && de !== eu && pdfs.length > 0);
          if (de === eu && !forn) continue;
          if (!forn && !(colega && PISTA.test(tudo))) continue;
          if (!PISTA.test(tudo) && !pdfs.length) continue;
          const mid = e.messageId || pasta + '|' + uid;
          if (est.emails[mid]) continue;
          const anexos = [];
          for (const a of pdfs) {
            const h = sha(a.content);
            if (!(await store.getMetadata('extratos/pdf/' + h).catch(() => null))) await store.set('extratos/pdf/' + h, new Blob([a.content]), { metadata: { nome: a.filename || 'documento.pdf' } });
            anexos.push({ h, nome: a.filename || 'documento.pdf' });
          }
          est.emails[mid] = { mid, pasta, uid, data: (e.date || m.internalDate || new Date()).toISOString(), de, deNome: deNome.slice(0, 120), assunto: String(e.subject || '').slice(0, 200), forn: forn?.id || null,
            texto: texto.slice(0, 6000), links: links(e.html).slice(0, 8), anexos, estado: 'pendente' };
          novos++;
        }
        est.pastas[pasta] = p;
      } finally { lock.release(); }
    }
  } finally { await c.logout().catch(() => c.close()); }
  return { novos, completo };
}

// ---------- 2. Ler os documentos com a IA ----------
const PROMPT = `És um assistente de contabilidade. O documento foi enviado à empresa ENAT Ponte de Lima (o CLIENTE) por um FORNECEDOR.
Devolve APENAS JSON com esta forma:
{"documentos":[{"emitente":{"nome":"","nif":""},"tipo":"fatura|fatura-recibo|recibo|nota-credito|extrato|outro","numero":"ex.: FT 2026/491","data":"AAAA-MM-DD","vencimento":"AAAA-MM-DD ou null","total":0,
"liquida":[{"numero":"","valor":0}],
"extrato":{"data":"AAAA-MM-DD","saldo":0,"pendentes":[{"numero":"","data":"AAAA-MM-DD","valor":0}]}}]}
Regras:
- "emitente" é quem emite o documento (o fornecedor), nunca a ENAT Ponte de Lima.
- "total" é o valor total do documento com IVA, sempre positivo (para recibos, o valor recebido).
- "liquida": só nos recibos, os documentos (faturas) que o recibo paga e o valor pago de cada um. Vazio nos outros.
- "extrato": só em extratos de conta corrente. "saldo" é o valor que o cliente deve no fim do extrato (positivo se deve).
  "pendentes" são as faturas ainda por pagar segundo o extrato (com o valor em aberto). Se o extrato não separar, põe as faturas que não têm pagamento correspondente. A soma dos valores dos "pendentes" tem de dar o "saldo": confere e não deixes nenhuma fatura em aberto de fora.
- Um PDF pode ter vários documentos: devolve um por documento. Se for um texto de email que só anuncia um documento, devolve o que for possível (tipo, número, valor, data).
- Números de documento como aparecem (ex.: "FT 2026/491", "RC 2026/88"). Valores com ponto decimal (ex.: 8566.74).
- Se não for nenhum destes documentos, devolve {"documentos":[]}. Não inventes valores; usa null.`;

async function perguntarIA(conteudo) {
  const { default: OpenAI } = await import('openai');
  const ai = new OpenAI({ timeout: 40000, maxRetries: 0 });
  const r = await ai.responses.create({ model: 'gpt-4.1-mini', input: [{ role: 'user', content: [{ type: 'input_text', text: PROMPT }, ...conteudo] }], text: { format: { type: 'json_object' } }, max_output_tokens: 8000, temperature: 0 });
  const t = String(r.output_text || '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  const j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
  return Array.isArray(j.documentos) ? j.documentos : [];
}

// Emails do TOConline e semelhantes: o documento está num link. Tenta descarregar o PDF.
async function pdfDoLink(ls) {
  const cand = ls.filter((l) => /download|descarregar|transferir|ver|visualizar|consultar|abrir|pdf|documento|fatura|recibo/i.test(l.txt + ' ' + l.url)).slice(0, 3);
  const notas = [];
  for (const l of cand) {
    try {
      let r = await fetch(l.url, { redirect: 'follow', signal: AbortSignal.timeout(12000), headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36' } });
      let b = Buffer.from(await r.arrayBuffer());
      if (b.slice(0, 4).toString() === '%PDF') return { pdf: b, notas };
      const h = b.toString('utf8');
      const sub = [...h.matchAll(/href=["']([^"']+)["']/gi)].map((m) => m[1].replace(/&amp;/g, '&')).filter((u) => /\.pdf|download|pdf/i.test(u)).map((u) => new URL(u, r.url).href).slice(0, 2);
      for (const u of sub) {
        r = await fetch(u, { redirect: 'follow', signal: AbortSignal.timeout(12000) }); b = Buffer.from(await r.arrayBuffer());
        if (b.slice(0, 4).toString() === '%PDF') return { pdf: b, notas };
      }
      notas.push(new URL(l.url).hostname + ': sem PDF (' + r.status + ')');
    } catch (e) { notas.push('link: ' + (e?.name || 'erro')); }
  }
  return { pdf: null, notas };
}

async function lerEmail(store, est, m) {
  const docs = [];
  let notas = [];
  if (!m.anexos.length && m.links?.length) {
    const r = await pdfDoLink(m.links);
    notas = r.notas;
    if (r.pdf) {
      const h = sha(r.pdf);
      await store.set('extratos/pdf/' + h, new Blob([r.pdf]), { metadata: { nome: (m.assunto || 'documento').slice(0, 60) + '.pdf' } });
      m.anexos.push({ h, nome: 'documento.pdf', link: true });
    }
  }
  for (const a of m.anexos) {
    if (Object.values(est.docs).some((d) => d.h === a.h)) continue; // o mesmo PDF já lido noutro email
    const b = await store.get('extratos/pdf/' + a.h, { type: 'arrayBuffer' });
    if (!b) continue;
    const lidos = await perguntarIA([{ type: 'input_text', text: `Email de ${m.deNome} <${m.de}>, assunto «${m.assunto}», ficheiro «${a.nome}».` }, { type: 'input_file', filename: 'documento.pdf', file_data: 'data:application/pdf;base64,' + Buffer.from(b).toString('base64') }]);
    lidos.forEach((d, i) => docs.push({ ...d, h: a.h, nome: a.nome, idx: i }));
  }
  if (!docs.length && m.texto && PISTA.test(m.assunto + ' ' + m.texto)) {
    const lidos = await perguntarIA([{ type: 'input_text', text: `Texto do email de ${m.deNome} <${m.de}>, assunto «${m.assunto}»:\n${m.texto.slice(0, 5000)}` }]);
    lidos.forEach((d, i) => docs.push({ ...d, h: null, nome: null, idx: i, doTexto: true }));
  }
  let n = 0;
  for (const d of docs) {
    const forn = fornDe([d.emitente?.nome, d.emitente?.nif].join(' ')) || (fornDe(m.assunto + ' ' + m.deNome) || (m.forn && FORN.find((f) => f.id === m.forn)));
    if (!forn || !d.tipo || d.tipo === 'outro') continue;
    const id = (d.h || m.mid) + '#' + d.idx;
    est.docs[id] = { id, forn: forn.id, tipo: d.tipo, numero: String(d.numero || '').slice(0, 40), data: d.data || m.data.slice(0, 10), venc: d.vencimento || null, total: d.total == null ? null : r2(d.total),
      liquida: Array.isArray(d.liquida) ? d.liquida.slice(0, 60).map((x) => ({ numero: String(x.numero || ''), valor: x.valor == null ? null : r2(x.valor) })) : [],
      extrato: d.tipo === 'extrato' && d.extrato ? { data: d.extrato.data || d.data || m.data.slice(0, 10), saldo: d.extrato.saldo == null ? null : r2(d.extrato.saldo), pendentes: (d.extrato.pendentes || []).slice(0, 200).map((x) => ({ numero: String(x.numero || ''), data: x.data || null, valor: x.valor == null ? null : r2(x.valor) })) } : null,
      h: d.h, nome: d.nome, mid: m.mid, emailData: m.data, de: m.deNome || m.de, doTexto: !!d.doTexto };
    n++;
  }
  m.estado = n ? 'lido' : 'sem-doc';
  m.nota = notas.join('; ').slice(0, 300) || undefined;
  delete m.texto;
}

// ---------- 3. Conta corrente ----------
const linkDoc = (m) => { const l = (m?.links || []).find((l) => String(l.url || '').startsWith('https://') && /download|descarregar|transferir|ver|visualizar|consultar|abrir|pdf|documento|fatura|public-document/i.test((l.txt || '') + ' ' + l.url)); return l ? String(l.url).slice(0, 2000) : ''; };
export function contas(est) {
  const out = {};
  for (const f of FORN) out[f.id] = { id: f.id, nome: f.full || f.nome, faturas: [], recibos: [], notas: [], extrato: null, emails: [], pago: 0, divida: 0 };
  const docs = Object.values(est.docs || {}).sort((a, b) => String(a.data).localeCompare(String(b.data)));
  for (const d of docs) {
    const c = out[d.forn]; if (!c) continue;
    if (d.tipo === 'fatura' || d.tipo === 'fatura-recibo') {
      // Sem número e com o mesmo valor do saldo de um extrato: é o extrato lido como fatura, não conta.
      if (!d.numero && d.total != null && docs.some((x) => x.forn === d.forn && x.tipo === 'extrato' && x.extrato && Math.abs((Number(x.extrato.saldo) || 0) - d.total) < 0.01)) continue;
      const ja = c.faturas.find((x) => mesmaFatura(x, d)) || (!d.numero && d.total != null && c.faturas.find((x) => !x.numero && x.data === d.data && Math.abs((x.total || 0) - d.total) < 0.01));
      // Fatura que só veio como link no email (ex.: TOConline «Consultar documento»): guarda o link para a abrir.
      const link = d.h ? '' : linkDoc(est.emails?.[d.mid]);
      if (ja) { if (!ja.h && d.h) Object.assign(ja, { h: d.h, nome: d.nome }); if (!ja.h && !ja.link && link) ja.link = link; if (ja.total == null) ja.total = d.total; continue; }
      c.faturas.push({ numero: d.numero, data: d.data, venc: d.venc, total: d.total, h: d.h, nome: d.nome, de: d.de, fr: d.tipo === 'fatura-recibo', ...(link ? { link } : {}) });
    } else if (d.tipo === 'recibo') { if (!c.recibos.some((r) => mesmaFatura(r, d))) c.recibos.push(d); }
    else if (d.tipo === 'nota-credito') { if (!c.notas.some((r) => mesmaFatura(r, d))) c.notas.push(d); }
    else if (d.tipo === 'extrato' && d.extrato) { (c.extratos = c.extratos || []).push({ ...d.extrato, h: d.h, nome: d.nome }); if (!c.extrato || String(d.extrato.data) >= String(c.extrato.data)) c.extrato = { ...d.extrato, h: d.h, nome: d.nome }; }
  }
  for (const m of Object.values(est.emails || {})) if (m.forn && out[m.forn]) out[m.forn].emails.push({ data: m.data, assunto: m.assunto, de: m.deNome || m.de, estado: m.estado, nota: m.nota });
  for (const c of Object.values(out)) {
    // Extrato de conta corrente: é só informação (saldo e faturas que o fornecedor dava como pendentes nessa data).
    // Não entra nas contas: a dívida é sempre faturas menos recibos (e notas de crédito) do mesmo fornecedor.
    const okExt = (e) => e && e.saldo != null && (e.pendentes || []).length && Math.abs((e.pendentes || []).reduce((s, p) => s + (Number(p.valor) || 0), 0) - e.saldo) <= 1;
    if (c.extrato) c.extrato.confere = !!okExt(c.extrato);
    // Recibos sem a lista de faturas: pagam a fatura (anterior ao recibo) com o mesmo valor. Primeiro a que já foi marcada
    // como paga na app (o recibo vem confirmar esse pagamento), para não pagar outra fatura do mesmo valor por engano.
    const manPaga = (x) => (est.manual?.[c.id + '|' + numKey(x.numero)]?.pago ? 1 : 0);
    const porValor = new Map();
    for (const rc of c.recibos.filter((x) => !(x.liquida || []).length && x.total != null).sort((a, b) => String(a.data).localeCompare(String(b.data)))) {
      const livres = c.faturas.filter((x) => !porValor.has(x) && !c.recibos.some((y) => (y.liquida || []).some((l) => mesmaFatura({ numero: l.numero, total: l.valor }, x))) && String(x.data || '') <= String(rc.data || '9'));
      const f = livres.filter((x) => Math.abs((Number(x.total) || 0) - rc.total) <= 0.01).sort((a, b) => manPaga(b) - manPaga(a) || String(a.data).localeCompare(String(b.data)))[0];
      if (f) { porValor.set(f, rc); continue; }
      // Um recibo que paga várias faturas de uma vez (ex.: duas mensalidades): as mais antigas por pagar que somam o valor.
      let soma = 0;
      const juntas = [];
      for (const x of livres.filter((x) => Number(x.total) > 0).sort((a, b) => String(a.data).localeCompare(String(b.data)))) {
        if (soma + Number(x.total) > rc.total + 0.01) break;
        soma += Number(x.total); juntas.push(x);
        if (Math.abs(soma - rc.total) <= 0.01) break;
      }
      if (juntas.length > 1 && Math.abs(soma - rc.total) <= 0.01) juntas.forEach((x) => porValor.set(x, rc));
    }
    for (const f of c.faturas) {
      const k = numKey(f.numero), man = est.manual?.[c.id + '|' + k];
      const rec = c.recibos.find((r) => (r.liquida || []).some((x) => mesmaFatura({ numero: x.numero, total: x.valor }, f))) || porValor.get(f);
      // Paga na app: conta já como paga; quando o recibo chega só confirma (a fatura continua a contar uma vez).
      if (man) { f.pago = !!man.pago; f.pagoEm = man.em || null; f.como = man.pago && rec ? 'marcada na app · confirmada pelo recibo ' + (rec.numero || '') : man.pago ? 'marcada na app · recibo ainda não chegou' : 'marcada na app'; }
      else if (f.fr) { f.pago = true; f.pagoEm = f.data; f.como = 'fatura-recibo'; }
      else if (rec) { f.pago = true; f.pagoEm = rec.data; f.como = 'recibo ' + (rec.numero || ''); if (porValor.get(f) === rec) f.rv = { numero: rec.numero || '', data: rec.data, total: rec.total }; }
      else { f.pago = false; f.como = 'sem recibo'; }
      f.aberto = f.pago ? 0 : r2(Number(f.total) || 0);
      if (f.pago) c.pago += Number(f.total) || 0; else c.divida += f.aberto;
    }
    // Faturas que o último extrato dava como pendentes, com o estado de hoje (pelos recibos).
    if (c.extrato) c.extrato.pendentes = (c.extrato.pendentes || []).map((p) => { const f = c.faturas.find((x) => mesmaFatura(x, { numero: p.numero, total: p.valor, data: p.data })); return { ...p, pago: !!f?.pago, como: f ? (f.pago ? f.como : 'por pagar') : 'fatura não encontrada nos emails nem na app' }; });
    // Notas de crédito já usadas (abatidas noutro pagamento) ficam marcadas e não descontam outra vez na dívida.
    for (const n of c.notas) n.usada = !!est.manual?.[c.id + '|' + numKey(n.numero)]?.usada;
    const nc = c.notas.filter((n) => !n.usada).reduce((s, n) => s + (Number(n.total) || 0), 0);
    c.nc = r2(nc); c.divida = r2(Math.max(0, c.divida - nc)); c.pago = r2(c.pago);
    c.faturas.sort((a, b) => String(b.data).localeCompare(String(a.data)));
    c.emails.sort((a, b) => b.data.localeCompare(a.data)); c.emails = c.emails.slice(0, 40); delete c.extratos;
  }
  return out;
}

// ---------- Execução (agendada ou pelo botão) ----------
export async function atualizar(store, { orcamento = 22000, reiniciar = false } = {}) {
  const fim = Date.now() + orcamento;
  const est = reiniciar ? { v: 1, pastas: {}, emails: {}, docs: {}, manual: (await lerEstado(store)).manual || {} } : await lerEstado(store);
  let r = { novos: 0, completo: true }, lidos = 0, erro = '';
  // Primeiro lê os emails que ficaram à espera (até meio do tempo), depois procura novos e lê o que sobrar.
  // Assim uma procura longa (ex.: voltar a ler as pastas desde janeiro) nunca deixa os documentos por ler.
  const ler = async (ate) => {
    for (const m of Object.values(est.emails).filter((x) => x.estado === 'pendente').sort((a, b) => a.data.localeCompare(b.data))) {
      if (Date.now() > ate) break;
      try { await lerEmail(store, est, m); lidos++; } catch (e) { m.tent = (m.tent || 0) + 1; if (m.tent >= 3) { m.estado = 'erro'; delete m.texto; } console.error('extratos ler', e?.status || e?.message); }
      await gravar(store, est);
    }
  };
  await ler(fim - orcamento / 2);
  try { r = await procurar(store, est, fim - 8000); } catch (e) { erro = e.code === 'SEM_EMAIL' ? e.message : 'Não foi possível ler a caixa de email.'; console.error('extratos imap', e?.code || e?.message); }
  await ler(fim - 12000);
  if (!erro) est.ultimaLeitura = Date.now();
  await gravar(store, est);
  const pend = Object.values(est.emails).filter((x) => x.estado === 'pendente').length;
  return { novos: r.novos, lidos, pendentes: pend + (r.completo ? 0 : 1), erro };
}

const json = (s, b) => new Response(JSON.stringify(b), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
export async function handleExtratos(req, path, store) {
  if (path === 'extratos' && req.method === 'GET') {
    const est = await lerEstado(store);
    return json(200, { contas: contas(est), ultimaLeitura: est.ultimaLeitura || null, pendentes: Object.values(est.emails).filter((x) => x.estado === 'pendente').length, emails: Object.keys(est.emails).length });
  }
  if (path === 'extratos/atualizar' && req.method === 'POST') {
    let b = {}; try { b = await req.json(); } catch {}
    const r = await atualizar(store, { reiniciar: b.reiniciar === true });
    const est = await lerEstado(store);
    return json(r.erro ? 502 : 200, { ...r, contas: contas(est), ultimaLeitura: est.ultimaLeitura || null });
  }
  if (path === 'extratos/marcar' && req.method === 'POST') {
    let b = {}; try { b = await req.json(); } catch {}
    if (!FORN.some((f) => f.id === b.forn) || !b.numero) return json(400, { error: 'Dados em falta.' });
    const est = await lerEstado(store), k = b.forn + '|' + numKey(b.numero);
    if (b.pago == null) delete est.manual[k]; else est.manual[k] = { pago: !!b.pago, em: b.pago ? (b.em || new Date().toISOString().slice(0, 10)) : null };
    await gravar(store, est);
    return json(200, { contas: contas(est) });
  }
  if (path.startsWith('extratos/pdf/') && req.method === 'GET') {
    const h = path.slice('extratos/pdf/'.length);
    if (!/^[a-f0-9]{40}$/.test(h)) return json(400, { error: 'Pedido inválido.' });
    const r = await store.getWithMetadata('extratos/pdf/' + h, { type: 'arrayBuffer' });
    if (!r) return json(404, { error: 'Documento não encontrado.' });
    const nome = String(r.metadata?.nome || 'documento.pdf').replace(/[^\w .()-]/g, '_');
    return new Response(r.data, { headers: { 'content-type': 'application/pdf', 'content-disposition': `inline; filename="${nome}"`, 'cache-control': 'private, max-age=86400' } });
  }
  if (path === 'extratos/diag' && req.method === 'GET') {
    const est = await lerEstado(store);
    return json(200, { pastas: est.pastas, emails: Object.values(est.emails).map(({ texto, links, ...m }) => ({ ...m, links: (links || []).map((l) => new URL(l.url).hostname + ' «' + l.txt.slice(0, 40) + '»') })), docs: Object.values(est.docs) });
  }
  return json(404, { error: 'Pedido desconhecido.' });
}

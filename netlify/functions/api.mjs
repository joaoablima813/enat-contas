// API única da app: leitura de faturas (AI Gateway), estado sincronizado, fotos das faturas e Google Sheets.
import { getStore } from '@netlify/blobs';
import OpenAI from 'openai';
import { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse } from '@simplewebauthn/server';
import { randomBytes } from 'node:crypto';
import { segredo, assinar, valido } from '../lib/sessao.mjs';

const CATS = ['Equipamentos', 'Material elétrico', 'Cablagem', 'Cobre', 'Tubagem', 'Acessórios e fixação', 'Outros / consumíveis'];
const PROMPT = `Esta imagem ou PDF é uma fatura portuguesa de um fornecedor de materiais. Devolve APENAS JSON:
{"store": nome da loja, "nif": NIF do fornecedor (9 dígitos, nunca o do cliente), "date": "AAAA-MM-DD", "number": "nº da fatura",
"totalNoVat": total sem IVA, "total": total com IVA,
"items": [{"name": descrição do artigo, "qty": quantidade, "unit": "un"|"m"|"kg"|"cx",
"list_price": preço unitário SEM IVA antes de qualquer desconto (preço de tabela/PVP), ou null se a linha não tiver desconto,
"discount": desconto total da linha em % (ex.: 35 para 35%; descontos em cascata como 30+10 dão 37), ou null se não houver,
"unit_price": preço unitário líquido SEM IVA depois de todos os descontos (por metro se vendido a metro),
"vat": taxa de IVA em %, "total_no_vat": total da linha sem IVA depois do desconto,
"meters": comprimento total em metros desta linha quando é tubo, cabo, fio ou calha (ex.: 2 rolos de 50 m = 100; se unit for "m", igual a qty), ou null se não for vendido ao comprimento ou não estiver indicado,
"cat": uma de: ${CATS.join(' | ')}}]}
Descontos: lê as colunas "Desc.", "Desc %", "D1/D2", "Desconto" ou semelhantes. Se houver um desconto comercial sobre toda a fatura, aplica-o também ao unit_price e inclui-o no discount de cada linha.
Categorias: aparelhos completos (bombas de calor, ar condicionado, unidades interiores/exteriores, VMC, termoacumuladores, caldeiras, painéis solares e fotovoltaicos, inversores, ventiloconvectores) são Equipamentos;
disjuntores, diferenciais, quadros elétricos, tomadas, interruptores, caixas de derivação, calhas, tubo VD/ERFE/corrugado elétrico, terminais, ligadores, contactores, termóstatos e sondas são Material elétrico;
cabos e fios elétricos ou de comunicação são Cablagem;
tubo de cobre, rolos e pares de cobre (frigorífico/ar condicionado) e acessórios de cobre (curvas, uniões, tês de cobre) são Cobre;
tubos multicamada, PEX, PPR, PVC, ferro e respetivo isolamento são Tubagem;
acessórios de canalização (latão, press, joelhos, tês, uniões, casquilhos, válvulas, vasos de expansão, grupos de segurança) e fixação (parafusos, buchas, abraçadeiras, suportes, fita) são Acessórios e fixação;
o resto (colas, silicone, gás refrigerante, transporte, consumíveis) é Outros / consumíveis.
IVA nas linhas: unit_price e total_no_vat são SEMPRE sem IVA. Se a fatura mostrar o preço ou o valor da linha já com IVA (ex.: coluna "Total c/ IVA" ou "PVP c/ IVA"), divide por (1 + vat/100). Confere que a soma dos total_no_vat dá o totalNoVat da fatura (tirando portes e arredondamentos).
Não inventes valores; usa null se não existir.`;

const json = (status, body) => new Response(body == null ? '' : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

// Sessões: token "expira.assinatura" assinado com um segredo guardado nos Blobs.
// Validade da sessão de um dispositivo (fica guardada no dispositivo; a chave de acesso só é pedida de novo ao fim deste tempo).
const DOZE_H = 30 * 864e5;
async function auth(req, path, store, autorizado) {
  const u = new URL(req.url), rpID = u.hostname, origin = u.origin;
  const chaves = (await store.get('passkeys', { type: 'json' })) || [];
  const token = async () => ({ token: assinar(await segredo(store), Date.now() + DOZE_H) });
  let b = {}; if (req.method === 'POST') { try { b = await req.json(); } catch {} }
  const desafio = async (options) => { const cid = randomBytes(12).toString('hex'); await store.setJSON('desafio-' + cid, { c: options.challenge, t: Date.now() }); return { cid, options }; };
  const usarDesafio = async (cid) => {
    if (!/^[a-f0-9]{24}$/.test(cid || '')) return null;
    const d = await store.get('desafio-' + cid, { type: 'json' });
    await store.delete('desafio-' + cid);
    return d && Date.now() - d.t < 5 * 60e3 ? d.c : null;
  };

  if (path === 'auth/estado') return json(200, { temChaves: chaves.length > 0 });

  if (path === 'auth/registo-opcoes') {
    // O primeiro dispositivo regista-se livremente; os seguintes precisam de sessão ativa ou do APP_CODE.
    if (chaves.length && !autorizado) return json(401, { error: 'Entre primeiro num dispositivo já registado, ou use o código de acesso' });
    return json(200, await desafio(await generateRegistrationOptions({
      rpName: 'Enat Contas', rpID, userName: 'Enat', userDisplayName: 'Enat',
      excludeCredentials: chaves.map((k) => ({ id: k.id, transports: k.transports })),
      authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
    })));
  }
  if (path === 'auth/registo') {
    if (chaves.length && !autorizado) return json(401);
    const c = await usarDesafio(b.cid);
    if (!c) return json(400, { error: 'Pedido expirado, tente de novo' });
    try {
      const v = await verifyRegistrationResponse({ response: b.response, expectedChallenge: c, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true });
      if (!v.verified) return json(400, { error: 'Registo não verificado' });
      const k = v.registrationInfo.credential;
      chaves.push({ id: k.id, publicKey: Buffer.from(k.publicKey).toString('base64url'), counter: k.counter, transports: k.transports });
      await store.setJSON('passkeys', chaves);
      return json(200, await token());
    } catch (e) { console.error('registo', e); return json(400, { error: 'Registo falhou' }); }
  }
  if (path === 'auth/entrar-opcoes') {
    // Se o dispositivo indicar a sua chave, pede-a diretamente ao sensor interno (Face ID) sem mostrar a lista de contas.
    const k = chaves.find((x) => x.id === b.id);
    return json(200, await desafio(await generateAuthenticationOptions({
      rpID, userVerification: 'required',
      ...(k ? { allowCredentials: [{ id: k.id, transports: ['internal'] }] } : {}),
    })));
  }
  if (path === 'auth/entrar') {
    const c = await usarDesafio(b.cid);
    if (!c) return json(400, { error: 'Pedido expirado, tente de novo' });
    const k = chaves.find((x) => x.id === b.response?.id);
    if (!k) return json(401, { error: 'Este dispositivo não está registado' });
    try {
      const v = await verifyAuthenticationResponse({
        response: b.response, expectedChallenge: c, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
        credential: { id: k.id, publicKey: Buffer.from(k.publicKey, 'base64url'), counter: k.counter, transports: k.transports },
      });
      if (!v.verified) return json(401);
      k.counter = v.authenticationInfo.newCounter;
      await store.setJSON('passkeys', chaves);
      return json(200, await token());
    } catch (e) { console.error('entrar', e); return json(401, { error: 'Não foi possível confirmar a identidade' }); }
  }
  return json(404);
}

export default async (req) => {
  const code = process.env.APP_CODE;
  const path = new URL(req.url).pathname.replace(/^\/api\//, '');
  const store = getStore({ name: 'enat', consistency: 'strong' });
  const autorizado = (code && req.headers.get('x-code') === code) || valido(await segredo(store), req.headers.get('x-session'));
  if (path.startsWith('excel/')) {
    const { handleExcel } = await import('../lib/excel-access.mjs');
    return handleExcel(req, path, store, autorizado);
  }
  if (path.startsWith('pdf/') && req.method === 'GET') {
    const { servePdf } = await import('../lib/whatsapp.ts');
    return servePdf(path, store);
  }
  if (path.startsWith('auth/')) return auth(req, path, store, autorizado);
  // Autorização Daikin do cliente (links públicos, protegidos por um código de uso único).
  if (path === 'daikin/ligar' || path === 'daikin/retorno') {
    const { handleDaikinPublico } = await import('../lib/remoto.mjs');
    return handleDaikinPublico(req, path, store);
  }
  // Telefone: o Twilio chama este endereço ao começar uma chamada (sem sessão; a chamada é verificada lá dentro).
  if (path === 'telefone/voz' && req.method === 'POST') {
    const { voz, cfg } = await import('../lib/telefone.mjs');
    return voz(req, store, cfg());
  }
  if (path === 'telefone/transcricao' && req.method === 'POST') {
    const { transcricao, cfg } = await import('../lib/telefone.mjs');
    return transcricao(req, store, cfg());
  }
  if (!autorizado) return json(401);
  if (path.startsWith('telefone/')) {
    const { handleTelefone } = await import('../lib/telefone.mjs');
    return handleTelefone(req, path, store);
  }

  if (path.startsWith('fornecedores/')) {
    const { handleSuppliers } = await import('../lib/fornecedores.ts');
    return handleSuppliers(req, path);
  }
  if (path.startsWith('orcamento-ia/')) {
    const { handleQuoteAi } = await import('../lib/quote-ai.mjs');
    return handleQuoteAi(req, path);
  }
  if (path === 'orcamentos' || path.startsWith('orcamentos/')) {
    const { handleQuotes } = await import('../lib/quotes.ts');
    return handleQuotes(req, path);
  }
  if (path.startsWith('push/')) {
    const { handlePush } = await import('../lib/push.mjs');
    return handlePush(req, path, store);
  }
  if (path.startsWith('toc/')) {
    const { handleToc } = await import('../lib/toconline.ts');
    return handleToc(req, path, store);
  }
  if (path === 'empresa' || path.startsWith('empresa/')) {
    const { handleEmpresa } = await import('../lib/empresa.mjs');
    return handleEmpresa(req, path, store);
  }
  if (path === 'extratos' || path.startsWith('extratos/')) {
    const { handleExtratos } = await import('../lib/extratos.mjs');
    return handleExtratos(req, path, store);
  }
  if (path === 'email/anexo' && req.method === 'GET') {
    const { handleEmailAnexo } = await import('../lib/lead-emails.mjs');
    return handleEmailAnexo(req);
  }
  if (path === 'tickets' || path.startsWith('tickets/')) {
    const { handleTickets } = await import('../lib/tickets.mjs');
    return handleTickets(req, path, store);
  }
  if (path === 'pedido' || path === 'pedidos' || path.startsWith('pedido/')) {
    const { handlePedidoApi } = await import('../lib/pedido.mjs');
    return handlePedidoApi(req, path, store);
  }
  if (path.startsWith('remoto/')) {
    const { handleRemoto } = await import('../lib/remoto.mjs');
    return handleRemoto(req, path, store);
  }
  if (path === 'promocoes' || path.startsWith('promocoes/')) {
    const { handlePromocoes } = await import('../lib/promocoes.mjs');
    return handlePromocoes(req, path, store);
  }
  if (path === 'portfolio' || path.startsWith('portfolio/')) {
    const { handlePortfolio } = await import('../lib/portfolio.mjs');
    return handlePortfolio(req, path, store);
  }
  if (path.startsWith('dossier/')) {
    const { handleDossier } = await import('../lib/dossier.mjs');
    return handleDossier(req, path, store);
  }
  if (path.startsWith('pv/')) {
    const { handlePv } = await import('../lib/pv.mjs');
    return handlePv(req, path);
  }
  if (path === 'email/conversa' && req.method === 'GET') {
    const { handleLeadEmails } = await import('../lib/lead-emails.mjs');
    return handleLeadEmails(req);
  }
  if (path.startsWith('email/')) {
    const { handleEmail } = await import('../lib/whatsapp.ts');
    return handleEmail(req, path, store);
  }
  if (path.startsWith('whatsapp/')) {
    const { handleWhatsapp } = await import('../lib/whatsapp.ts');
    return handleWhatsapp(req, path, store);
  }

  // Cópias de segurança: a primeira gravação de cada dia guarda o estado anterior; ficam os últimos 30 dias.
  if (path === 'estado/copias') {
    if (req.method === 'GET') {
      const { blobs } = await store.list({ prefix: 'copia-' });
      const list = await Promise.all(blobs.map(async ({ key }) => ({ id: key.slice(6), ...((await store.getMetadata(key))?.metadata || {}) })));
      return json(200, list.sort((a, b) => b.id.localeCompare(a.id)));
    }
    if (req.method === 'POST') {
      const cur = await store.get('estado', { type: 'json' });
      if (cur) await guardarCopia(store, cur, new Date().toISOString().slice(0, 19).replace(/:/g, '-'));
      return json(200, { ok: true });
    }
  }
  if (path.startsWith('estado/copias/') && req.method === 'GET') {
    const id = path.slice(14);
    if (!COPIA.test(id)) return json(400);
    const state = await store.get('copia-' + id, { type: 'json' });
    return state ? json(200, { state }) : json(404);
  }

  if (path === 'estado') {
    if (req.method === 'GET') {
      // Leads recebidas por email (Meta): a app junta-as às suas, sem o servidor mexer no estado.
      const meta = await store.get('leads-meta', { type: 'json' }).catch(() => null);
      const { siteInbox } = await import('../lib/site.mjs');
      return json(200, { state: (await store.get('estado', { type: 'json' })) || null, inbox: [...(meta?.leads || []), ...(await siteInbox(store))] });
    }
    if (req.method === 'PUT') {
      let b; try { b = await req.json(); } catch { return json(400); }
      if (!b || !b.state) return json(400);
      const cur = await store.get('estado', { type: 'json' });
      // Outro dispositivo gravou entretanto: devolve a versão do servidor para a app juntar as duas.
      if (cur && 'base' in b && (cur.ts || 0) !== b.base) return json(409, { state: cur });
      if (cur) {
        const dia = new Date().toISOString().slice(0, 10);
        if (!(await store.getMetadata('copia-' + dia))) await guardarCopia(store, cur, dia);
      }
      await store.setJSON('estado', b.state);
      if (process.env.SHEETS_WEBHOOK && b.sheets) {
        try { await fetch(process.env.SHEETS_WEBHOOK, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ code, sheets: b.sheets }) }); } catch {}
      }
      return json(200, { ok: true });
    }
  }

  if (path.startsWith('foto/')) {
    const id = path.slice(5);
    if (!/^[a-z0-9]{4,40}$/.test(id)) return json(400);
    if (req.method === 'PUT') {
      const buf = await req.arrayBuffer();
      if (!buf.byteLength || buf.byteLength > 5e6) return json(400);
      await store.set('foto-' + id, buf, { metadata: { mime: req.headers.get('content-type') || 'image/jpeg' } });
      return json(200, { ok: true });
    }
    if (req.method === 'GET') {
      const r = await store.getWithMetadata('foto-' + id, { type: 'arrayBuffer' });
      if (!r) return json(404);
      return new Response(r.data, { headers: { 'content-type': (r.metadata && r.metadata.mime) || 'image/jpeg', 'cache-control': 'private, max-age=86400' } });
    }
    if (req.method === 'DELETE') { await store.delete('foto-' + id); return json(200, { ok: true }); }
  }

  // Volta a ler o anexo já guardado de uma fatura, para obter descontos e categorias atualizadas.
  if (path.startsWith('reler/') && req.method === 'POST') {
    const id = path.slice(6);
    if (!/^[a-z0-9]{4,40}$/.test(id)) return json(400);
    const r = await store.getWithMetadata('foto-' + id, { type: 'arrayBuffer' });
    if (!r) return json(404, { error: 'Anexo não encontrado.' });
    const mime = (r.metadata && r.metadata.mime) || 'image/jpeg';
    return lerDocumento(['image/jpeg', 'image/png', 'application/pdf'].includes(mime) ? mime : 'image/jpeg', Buffer.from(r.data).toString('base64'));
  }

  if (path === 'ler-fatura' && req.method === 'POST') {
    let b; try { b = await req.json(); } catch { return json(400); }
    const { mime, data } = b || {};
    if (!['image/jpeg', 'image/png', 'application/pdf'].includes(mime) || typeof data !== 'string' || !data.length || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return json(400, { error: 'Envie uma foto ou um PDF válido.' });
    if (data.length > 5_400_000) return json(413, { error: 'Ficheiro demasiado grande. Envie um PDF até 4 MB ou uma foto.' });
    return lerDocumento(mime, data);
  }

  return json(404);
};

const COPIA = /^\d{4}-\d{2}-\d{2}(T\d{2}-\d{2}-\d{2})?$/;
async function guardarCopia(store, state, id) {
  const n = (k) => String((state[k] || []).length);
  await store.setJSON('copia-' + id, state, { metadata: { ts: String(state.ts || 0), obras: n('obras'), tx: n('tx'), inv: n('inv') } });
  const limite = new Date(Date.now() - 30 * 864e5).toISOString().slice(0, 10);
  const { blobs } = await store.list({ prefix: 'copia-' });
  await Promise.all(blobs.filter(({ key }) => key.slice(6, 16) < limite).map(({ key }) => store.delete(key)));
}

async function lerDocumento(mime, data) {
  try {
    // The default SDK uses the credentials and endpoint injected by AI Gateway.
    const ai = new OpenAI({ timeout: 45000, maxRetries: 0 });
    const document = mime === 'application/pdf'
      ? { type: 'input_file', filename: 'fatura.pdf', file_data: `data:${mime};base64,${data}` }
      : { type: 'input_image', image_url: `data:${mime};base64,${data}`, detail: 'high' };
    const r = await ai.responses.create({
      model: 'gpt-4.1-mini',
      input: [{ role: 'user', content: [{ type: 'input_text', text: PROMPT }, document] }],
      text: { format: { type: 'json_object' } },
      max_output_tokens: 10000,
      temperature: 0,
    });
    const text = r.output_text;
    if (!text || r.status !== 'completed') return json(422, { error: 'Não foi possível ler a fatura completa. Tente um documento mais nítido ou com menos páginas.' });
    const invoice = JSON.parse(text.trim().replace(/^```(?:json)?\s*|\s*```$/g, ''));
    if (!invoice || typeof invoice !== 'object' || Array.isArray(invoice) || !Array.isArray(invoice.items) || invoice.items.some(item => !item || typeof item !== 'object') || (!invoice.store && invoice.total == null && !invoice.items.length)) {
      return json(422, { error: 'Não foram encontrados dados de uma fatura. Envie uma foto nítida ou o PDF original.' });
    }
    return json(200, invoice);
  } catch (e) {
    const status = Number(e.status || e.code);
    console.error('ler-fatura', { status: Number.isFinite(status) ? status : undefined, type: e.name });
    if (e instanceof SyntaxError) return json(422, { error: 'A leitura devolveu dados incompletos. Tente novamente com uma foto mais nítida.' });
    if (status === 429) return json(429, { error: 'O serviço de leitura está ocupado. Aguarde um minuto e tente novamente.' });
    return json(502, { error: 'O serviço de leitura está temporariamente indisponível. Tente novamente dentro de instantes.' });
  }
}

export const config = { path: '/api/*' };

// Free WhatsApp delivery: the quote PDF is stored behind an unguessable link to the quote page (/proposta/…),
// where the client opens it and answers; the app opens the client's chat in the user's own WhatsApp Business with the message ready.
import { db } from '../../db/index.js';
import { quotes, quoteEvents } from '../../db/schema.js';
import { eq } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import { resumoOrcamento } from './resumo-orcamento.mjs';

const fail = (status: number, error: string) => Response.json({ error }, { status });
// The PDF link in messages sent before the quote page existed, and the quote page link.
const linkToken = (link: unknown) => String(link).match(/\/(?:api\/pdf|proposta)\/([A-Za-z0-9_-]{24})\/?$/)?.[1] || '';
const sent = (quoteId: number, note: string) => db.insert(quoteEvents).values({ quoteId, kind: 'enviado', note }).catch((e: any) => console.error('quote sent', e?.message));
// Valor total (IVA incluído), como na proposta.
const quoteTotal = async (q: any) => { try { await import('../../public/quote-math.js'); return Number((globalThis as any).quoteTotals(q).total); } catch { return undefined; } };
const quoteNumber = (id: number, date: string) => 'ORC ' + (String(date || '').slice(0, 4) || new Date().getFullYear()) + '/' + String(id).padStart(4, '0');

export async function handleWhatsapp(req: Request, path: string, store: any) {
  if (path !== 'whatsapp/pdf' || req.method !== 'POST') return fail(404, 'Pedido inválido.');
  let b: any;
  try { b = await req.json(); } catch { return fail(400, 'Dados inválidos.'); }
  if (!Number.isInteger(b?.id) || typeof b.pdf !== 'string' || !b.pdf.length || !/^[A-Za-z0-9+/]+={0,2}$/.test(b.pdf)) return fail(400, 'Dados inválidos.');
  if (b.pdf.length > 5_400_000) return fail(413, 'O PDF é demasiado grande para enviar.');
  let row;
  try { [row] = await db.select().from(quotes).where(eq(quotes.id, b.id)); } catch { return fail(503, 'Não foi possível aceder aos orçamentos. Tente novamente.'); }
  if (!row) return fail(404, 'Orçamento não encontrado.');
  const q: any = row.document, number = quoteNumber(row.id, q.date);
  const filename = ('ORC Nº ' + number.replace(/^ORC\s*/, '') + ' ' + q.client).replace(/[\\/:*?"<>|\x00-\x1f]+/g, '-').replace(/\s+/g, ' ').trim() + '.pdf';
  // Quotes sent together share a group, so each page lists the other options.
  const group = typeof b.group === 'string' && /^[a-z0-9]{6,32}$/.test(b.group) ? b.group : '';
  const token = randomBytes(18).toString('base64url');
  let portal = '';
  if (q.lead) {
    try { const { addProposta } = await import('./pedido.mjs'); portal = await addProposta(store, q.lead, q.client, { token, quote: row.id, numero: number, ...resumoOrcamento(q), total: await quoteTotal(q) }); }
    catch (e: any) { console.error('página do cliente', e?.message); }
  }
  // Link mais recente de cada orçamento, usado nos lembretes automáticos.
  await store.setJSON('proposta-link-' + row.id, { token, at: Date.now() });
  await store.set('pdf-' + token, Buffer.from(b.pdf, 'base64'), { metadata: { filename, quote: row.id, ...(group ? { group } : {}), ...(portal ? { portal } : {}) } });
  if (group) {
    const list = (await store.get('grupo-' + group, { type: 'json' })) || [];
    await store.setJSON('grupo-' + group, [...list.filter((s: any) => s.quote !== row.id), { token, quote: row.id }].slice(-20));
  }
  // Automatic emails are recorded once the mail server accepts them.
  if (b.channel === 'whatsapp' || b.channel === 'mailto') await sent(row.id, b.channel === 'whatsapp' ? 'WhatsApp' : 'Email');
  // Endereço dos links enviados aos clientes: LINK_URL (ex.: https://propostas.enat.pt) ou, sem ele, o endereço da app.
  const base = String(process.env.LINK_URL || '').replace(/\/+$/, '') || new URL(req.url).origin;
  // «Mostrar na página do cliente»: sem WhatsApp nem email do orçamento; o cliente recebe só um aviso por email.
  if (b.channel === 'pagina') {
    if (!portal) return fail(400, 'Este orçamento não está ligado a um cliente. Guarde-o a partir da ficha do cliente (lead).');
    await sent(row.id, 'Página do cliente');
    let aviso = b.semAviso ? 'enviado' : 'sem email';
    if (!b.semAviso) try { const { avisarProposta } = await import('./pedido.mjs'); aviso = await avisarProposta(b.email || q.email, q.client, number, base + '/pedido/' + portal, process.env.URL || new URL(req.url).origin); } catch (e: any) { console.error('aviso', e?.message); }
    return Response.json({ url: base + '/proposta/' + token, number, pagina: base + '/pedido/' + portal, aviso });
  }
  return Response.json({ url: base + '/proposta/' + token, number, ...(portal ? { pagina: base + '/pedido/' + portal } : {}) });
}

// Public link opened by the client; only someone with the link can read the PDF.
export async function servePdf(path: string, store: any) {
  const token = path.slice(4);
  if (!/^[A-Za-z0-9_-]{24}$/.test(token)) return new Response('Orçamento não encontrado.', { status: 404 });
  const r = await store.getWithMetadata('pdf-' + token, { type: 'arrayBuffer' });
  if (!r) return new Response('Orçamento não encontrado.', { status: 404 });
  const name = String(r.metadata?.filename || 'Orcamento ENAT.pdf');
  return new Response(r.data, { headers: {
    'content-type': 'application/pdf',
    'content-disposition': 'inline; filename="' + name.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '') + '"; filename*=UTF-8\'\'' + encodeURIComponent(name),
    'cache-control': 'private, max-age=3600', 'x-robots-tag': 'noindex',
  } });
}

// Email delivery from the company mailbox over SMTP, with each quote PDF attached.
const mail = () => ({
  host: process.env.SMTP_HOST || 'mail.enat.pt',
  port: Number(process.env.SMTP_PORT || 465),
  user: process.env.SMTP_USER || 'pontedelima@enat.pt',
  pass: process.env.SMTP_PASSWORD,
  from: process.env.EMAIL_FROM || 'pontedelima@enat.pt',
  imapHost: process.env.IMAP_HOST || process.env.SMTP_HOST || 'mail.enat.pt',
  imapPort: Number(process.env.IMAP_PORT || 993),
});

const htmlEsc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Turns the WhatsApp-style text (*bold*, bare links) into a branded email with the logo and a button per quote.
export const emailHtml = (text: string, origin = '') => '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.55;color:#122c3b;max-width:600px">'
  + (origin ? '<div style="padding:4px 0 14px;border-bottom:3px solid #f3a51c;margin-bottom:18px"><img src="' + htmlEsc(origin) + '/enat-logo.png" alt="Enat - Ponte de Lima" width="131" height="47" style="display:block"></div>' : '')
  + htmlEsc(text).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="display:inline-block;margin:6px 0;padding:11px 18px;background:#2f8f3a;color:#ffffff;border-radius:8px;text-decoration:none;font-weight:bold">Ver e responder ao orçamento</a>').replace(/\n/g, '<br>')
  + '</div>';

export async function handleEmail(req: Request, path: string, store: any) {
  const c = mail();
  if (path === 'email/estado') return Response.json({ configured: Boolean(c.pass), from: c.from });
  if (path !== 'email/enviar' || req.method !== 'POST') return fail(404, 'Pedido inválido.');
  if (!c.pass) return fail(503, 'O envio automático de email ainda não está configurado.');
  let b: any;
  try { b = await req.json(); } catch { return fail(400, 'Dados inválidos.'); }
  const to = String(b?.to || '').trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || to.length > 320) return fail(400, 'Indique um email válido do cliente.');
  if (typeof b.subject !== 'string' || !b.subject.trim() || b.subject.length > 300 || typeof b.text !== 'string' || !b.text.trim() || b.text.length > 20000) return fail(400, 'Dados inválidos.');
  if (!Array.isArray(b.links) || !b.links.length || b.links.length > 20) return fail(400, 'Dados inválidos.');
  const attachments = [], ids: number[] = [];
  for (const link of b.links) {
    const token = linkToken(link);
    if (!/^[A-Za-z0-9_-]{24}$/.test(token)) return fail(400, 'Dados inválidos.');
    const r = await store.getWithMetadata('pdf-' + token, { type: 'arrayBuffer' });
    if (!r) return fail(404, 'O PDF do orçamento já não existe. Prepare o envio novamente.');
    if (Number.isInteger(r.metadata?.quote)) ids.push(r.metadata.quote);
    attachments.push({ filename: String(r.metadata?.filename || 'Orcamento ENAT.pdf'), content: Buffer.from(r.data), contentType: 'application/pdf' });
  }
  const text = b.text.replace(/\*([^*\n]+)\*/g, '$1');
  try {
    const { createTransport } = await import('nodemailer');
    const t = createTransport({ host: c.host, port: c.port, secure: c.port === 465, auth: { user: c.user, pass: c.pass }, connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 20000 });
    const { default: MailComposer } = await import('nodemailer/lib/mail-composer/index.js');
    // Composed once, so the client and the Sent folder get the very same message (same Message-ID).
    const raw: Buffer = await new MailComposer({ from: { name: 'Enat - Ponte de Lima', address: c.from }, to, replyTo: c.from, subject: b.subject.trim(), text, html: emailHtml(b.text, req.url ? new URL(req.url).origin : ''), attachments }).compile().build();
    const info = await t.sendMail({ envelope: { from: c.from, to: [to] }, raw });
    const accepted = (info.accepted || []).map((a: any) => String(a?.address || a).toLowerCase());
    if (!accepted.includes(to.toLowerCase())) {
      console.error('email rejected', info.rejected?.length, info.response);
      return fail(502, 'O servidor de email não aceitou o endereço ' + to + '. Confirme o email do cliente.');
    }
    // Like Outlook would, the message is saved in the mailbox's Sent folder instead of mailing a copy to it.
    await Promise.all([...new Set(ids)].map(id => sent(id, 'Email')));
    const { saveSent } = await import('./mail-sent.mjs');
    await saveSent(c, raw).catch((e: any) => console.error('email sent folder', e?.code || e?.message));
    return Response.json({ ok: true, to });
  } catch (e: any) {
    console.error('email', e?.code, e?.responseCode);
    if (e?.code === 'EENVELOPE') return fail(502, 'O servidor de email não aceitou o endereço ' + to + '. Confirme o email do cliente.');
    if (e?.code === 'EAUTH') return fail(502, 'O servidor de email recusou a palavra-passe de ' + c.user + '. Confirme a palavra-passe no Netlify.');
    if (['ECONNECTION', 'ETIMEDOUT', 'ESOCKET', 'EDNS'].includes(e?.code)) return fail(502, 'Não foi possível ligar ao servidor de email (' + c.host + ':' + c.port + ').');
    return fail(502, 'O servidor de email recusou o envio. Tente novamente.');
  }
}

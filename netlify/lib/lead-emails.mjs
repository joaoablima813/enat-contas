// Emails trocados com um cliente: lê a caixa pontedelima@enat.pt (Enviados e Recebidos) por IMAP e devolve
// as mensagens para/de esse endereço, das mais recentes para as mais antigas. Inclui os emails escritos no Outlook.
// GET /api/email/conversa?email=cliente@exemplo.pt
const SENT_RE = /^(inbox[./])?(sent|sent items|sent messages|enviados|itens enviados|mensagens enviadas)$/i;
const okEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 320;

// Texto simples do email, sem a parte citada da mensagem anterior.
export function limparTexto(t) {
  const linhas = String(t || '').replace(/\r/g, '').split('\n');
  const out = [];
  for (const l of linhas) {
    if (/^>/.test(l.trim())) continue;
    if (/^(On|Em|No dia) .+(wrote|escreveu):\s*$/i.test(l.trim()) || /^-{2,}\s*(Original Message|Mensagem original)/i.test(l.trim()) || /^(De|From):\s/.test(l.trim()) && out.length) break;
    out.push(l);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, 6000);
}

export async function emailsDoCliente(email, { limite = 30, imap } = {}) {
  const pass = process.env.SMTP_PASSWORD;
  if (!pass) return { configurado: false, emails: [] };
  const { ImapFlow } = imap || await import('imapflow');
  const { simpleParser } = await import('mailparser');
  const port = Number(process.env.IMAP_PORT || 993);
  const client = new ImapFlow({ host: process.env.IMAP_HOST || process.env.SMTP_HOST || 'mail.enat.pt', port, secure: port === 993, auth: { user: process.env.SMTP_USER || 'pontedelima@enat.pt', pass }, logger: false, connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 25000 });
  await client.connect();
  const emails = [], vistos = new Set();
  let pastasEnviados = [], pastasTodas = [];
  const eu = String(process.env.SMTP_USER || 'pontedelima@enat.pt').toLowerCase();
  try {
    const list = await client.list();
    pastasEnviados = [...new Set(list.filter((f) => f.specialUse === '\\Sent' || SENT_RE.test(f.path) || SENT_RE.test(f.name || '')).map((f) => f.path))];
    // Procura em todas as pastas da caixa (o Outlook pode guardar os enviados ou arquivar em pastas com outros nomes),
    // menos lixo, eliminados e rascunhos. Enviado/recebido decide-se pelo remetente.
    const fora = /(junk|spam|lixo|trash|deleted|eliminad|draft|rascunho)/i;
    pastasTodas = list.filter((f) => !f.flags?.has?.('\\Noselect') && !['\\Junk', '\\Trash', '\\Drafts'].includes(f.specialUse) && !fora.test(f.path)).map((f) => f.path);
    for (const pasta of pastasTodas) {
      const lock = await client.getMailboxLock(pasta).catch(() => null);
      if (!lock) continue;
      try {
        const uids = (await client.search({ or: [{ from: email }, { to: email }, { cc: email }] }, { uid: true })) || [];
        for await (const m of client.fetch(uids.slice(-limite), { envelope: true, internalDate: true, source: true }, { uid: true })) {
          const p = await simpleParser(m.source);
          const de = String(p.from?.value?.[0]?.address || '').toLowerCase();
          const tipo = de === email ? 'recebido' : de === eu || pastasEnviados.includes(pasta) ? 'enviado' : 'recebido';
          const mid = p.messageId || pasta + '|' + m.uid;
          if (vistos.has(mid)) continue;
          vistos.add(mid);
          const texto = limparTexto(p.text || (p.html ? (await import('./extratos.mjs')).htmlTexto(p.html) : ''));
          emails.push({
            id: tipo + '-' + pasta + '-' + m.uid, pasta, tipo, data: (m.internalDate || p.date || new Date()).toISOString(),
            assunto: String(p.subject || '(sem assunto)').slice(0, 300), texto,
            anexos: (p.attachments || []).filter((a) => !a.related).map((a) => String(a.filename || 'anexo')).slice(0, 10), pasta, uid: m.uid,
          });
        }
      } finally { lock.release(); }
    }
  } finally {
    await client.logout().catch(() => client.close());
  }
  emails.sort((a, b) => b.data.localeCompare(a.data));
  return { configurado: true, pastasEnviados, pastasTodas, emails: emails.slice(0, limite) };
}

export async function handleLeadEmails(req) {
  const email = String(new URL(req.url).searchParams.get('email') || '').trim().toLowerCase();
  if (!okEmail(email)) return Response.json({ error: 'Email do cliente inválido.' }, { status: 400 });
  try { return Response.json(await emailsDoCliente(email), { headers: { 'cache-control': 'no-store' } }); }
  catch (e) { console.error('emails do cliente', e?.code || e?.message); return Response.json({ error: 'Não foi possível ler a caixa de email.' }, { status: 502 }); }
}

// GET /api/email/anexo?pasta=INBOX&uid=123&i=0 — abre um anexo de um email.
export async function handleEmailAnexo(req) {
  const u = new URL(req.url), pasta = String(u.searchParams.get('pasta') || ''), uid = Number(u.searchParams.get('uid')), i = Number(u.searchParams.get('i') || 0);
  if (!pasta || pasta.length > 200 || !Number.isInteger(uid) || uid < 1 || !Number.isInteger(i) || i < 0) return Response.json({ error: 'Pedido inválido.' }, { status: 400 });
  const pass = process.env.SMTP_PASSWORD;
  if (!pass) return Response.json({ error: 'O email não está configurado.' }, { status: 503 });
  const { ImapFlow } = await import('imapflow');
  const { simpleParser } = await import('mailparser');
  const port = Number(process.env.IMAP_PORT || 993);
  const client = new ImapFlow({ host: process.env.IMAP_HOST || process.env.SMTP_HOST || 'mail.enat.pt', port, secure: port === 993, auth: { user: process.env.SMTP_USER || 'pontedelima@enat.pt', pass }, logger: false, connectionTimeout: 15000, greetingTimeout: 15000 });
  try {
    await client.connect();
    const lock = await client.getMailboxLock(pasta);
    try {
      const m = await client.fetchOne(String(uid), { source: true }, { uid: true });
      if (!m?.source) return Response.json({ error: 'Email não encontrado.' }, { status: 404 });
      const a = ((await simpleParser(m.source)).attachments || []).filter((x) => !x.related)[i];
      if (!a) return Response.json({ error: 'Anexo não encontrado.' }, { status: 404 });
      const nome = String(a.filename || 'anexo').replace(/[^\w .()-]/g, '_');
      return new Response(a.content, { headers: { 'content-type': a.contentType || 'application/octet-stream', 'content-disposition': `inline; filename="${nome}"`, 'cache-control': 'private, no-store' } });
    } finally { lock.release(); }
  } catch (e) { console.error('anexo email', e?.code || e?.message); return Response.json({ error: 'Não foi possível abrir o anexo.' }, { status: 502 }); }
  finally { await client.logout().catch(() => client.close()); }
}

// Respostas dos clientes por email: quem tem propostas à espera de resposta e escreve para pontedelima@enat.pt deixa de
// receber lembretes (pararLembretes) e a mensagem vai para os Tickets. Vê só a Caixa de Entrada, só os emails novos
// desde a última vez (na primeira, os dos últimos 14 dias), no máximo de 30 em 30 minutos, das 9h às 21h,
// e só se houver propostas à espera (sem elas nem liga ao servidor de email). Ignora respostas automáticas (férias, ausência).
const AUTO_RE = /(resposta autom|automatic reply|auto.?reply|out of (the )?office|ausente|fora do escrit|f[ée]rias|undeliver|delivery (status|failure)|não entregue)/i;
export const respostaAutomatica = (assunto, headers) => {
  const h = (k) => String(headers?.get?.(k) ?? headers?.[k] ?? '').toLowerCase();
  return AUTO_RE.test(String(assunto || '')) || (h('auto-submitted') && h('auto-submitted') !== 'no') || Boolean(h('x-autoreply') || h('x-autorespond')) || /auto_reply|bulk|junk/.test(h('precedence'));
};
export async function verRespostasEmail(store, now = Date.now(), deps = {}) {
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Lisbon', hour: '2-digit', hourCycle: 'h23' }).format(now));
  if (!deps.force && (h < 9 || h >= 21)) return { skipped: 'hora' };
  if (!process.env.SMTP_PASSWORD && !deps.imap) return { skipped: 'smtp' };
  const KEY = 'emails-respostas', st = (await store.get(KEY, { type: 'json' }).catch(() => null)) || {};
  if (!deps.force && st.t && now - st.t < 30 * 60e3) return { skipped: 'recent' };
  const L = await import('./lembretes.mjs');
  const state = (await store.get('estado', { type: 'json' }).catch(() => null)) || {};
  const { rows, events } = await (deps.load || L.carregarPropostas)(now);
  const espera = L.emEspera(rows, events, state.leads || [], now, state.obras || []);
  const emails = new Set(espera.map((x) => String(x.doc.email || '').trim().toLowerCase()).filter(okEmail));
  if (!emails.size) { await store.setJSON(KEY, { ...st, t: now }); return { skipped: 'sem propostas' }; }
  const { ImapFlow } = deps.imap || await import('imapflow');
  const { simpleParser } = await import('mailparser');
  const port = Number(process.env.IMAP_PORT || 993);
  const client = new ImapFlow({ host: process.env.IMAP_HOST || process.env.SMTP_HOST || 'mail.enat.pt', port, secure: port === 993, auth: { user: process.env.SMTP_USER || 'pontedelima@enat.pt', pass: process.env.SMTP_PASSWORD }, logger: false, connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 25000 });
  await client.connect();
  const msgs = [];
  let uidNext = st.uid || 0, validity = st.validity;
  try {
    const lock = await client.getMailboxLock('INBOX');
    try {
      const mb = client.mailbox || {};
      const v = String(mb.uidValidity ?? '');
      const novo = !st.uid || v !== String(st.validity);
      const uids = (await client.search(novo ? { since: new Date(now - 14 * 864e5) } : { uid: (st.uid + 1) + ':*' }, { uid: true })) || [];
      const lista = uids.filter((u) => novo || u > st.uid).slice(-200);
      if (novo) uidNext = Math.max(0, Number(mb.uidNext || 1) - 1);
      if (lista.length) for await (const m of client.fetch(lista, { envelope: true, internalDate: true, headers: ['auto-submitted', 'x-autoreply', 'x-autorespond', 'precedence'] }, { uid: true })) {
        uidNext = Math.max(uidNext, m.uid);
        const de = String(m.envelope?.from?.[0]?.address || '').toLowerCase();
        if (!emails.has(de)) continue;
        const headers = new Map(String(m.headers || '').split(/\r?\n(?![ \t])/).map((l) => { const i = l.indexOf(':'); return [l.slice(0, i).trim().toLowerCase(), l.slice(i + 1).trim()]; }).filter(([k]) => k));
        if (respostaAutomatica(m.envelope?.subject, headers)) continue;
        const one = await client.fetchOne(String(m.uid), { source: true }, { uid: true });
        const p = one?.source ? await simpleParser(one.source) : {};
        const texto = limparTexto(p.text || (p.html ? (await import('./extratos.mjs')).htmlTexto(p.html) : ''));
        msgs.push({ email: de, at: (m.internalDate || p.date || new Date(now)).getTime(), via: 'email', texto: (m.envelope?.subject ? '«' + m.envelope.subject + '» ' : '') + texto.slice(0, 1500) });
      }
      validity = v;
    } finally { lock.release(); }
  } finally { await client.logout().catch(() => client.close()); }
  const r = msgs.length ? await L.pararLembretes(store, msgs, { now, load: async () => ({ rows, events }), ...(deps.record ? { record: deps.record } : {}), ...(deps.ticket ? { ticket: deps.ticket } : {}) }) : { parados: 0 };
  await store.setJSON(KEY, { t: now, uid: uidNext, validity });
  return { emails: msgs.length, ...r };
}

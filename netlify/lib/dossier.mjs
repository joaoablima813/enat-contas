// Dossier técnico do fotovoltaico e relatório anual.
// POST dossier/enviar: a app envia o PDF (revisto pelo utilizador) e as fichas técnicas escolhidas; o servidor junta as
// fichas da biblioteca (/fichas), envia o email ao cliente, guarda-o em Enviados e regista o sistema para o relatório anual.
// runRelatorios: um ano depois (e todos os anos) envia ao cliente a produção e a poupança reais, lidas na AlphaESS ou no SEMS.
const json = (status, body) => Response.json(body, { status });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FICHA = /^[a-z0-9-]{3,80}$/;
const ANO = 365 * 864e5;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const eur = (n) => Math.round(Number(n) || 0).toLocaleString('pt-PT').replace(/[  ]/g, ' ') + ' €';
const kwh = (n) => Math.round(Number(n) || 0).toLocaleString('pt-PT').replace(/[  ]/g, ' ') + ' kWh';
const first = (n) => String(n || '').trim().split(/\s+/)[0] || '';

export async function sendMail({ to, subject, text, attachments = [], origin = 'https://enat-contas.netlify.app' }) {
  const c = { host: process.env.SMTP_HOST || 'mail.enat.pt', port: Number(process.env.SMTP_PORT || 465), user: process.env.SMTP_USER || 'pontedelima@enat.pt', pass: process.env.SMTP_PASSWORD, from: process.env.EMAIL_FROM || 'pontedelima@enat.pt' };
  if (!c.pass) throw Object.assign(new Error('O envio de email não está configurado.'), { status: 503 });
  const { createTransport } = await import('nodemailer');
  const t = createTransport({ host: c.host, port: c.port, secure: c.port === 465, auth: { user: c.user, pass: c.pass }, connectionTimeout: 15000, greetingTimeout: 15000, socketTimeout: 60000 });
  const html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#16222a;max-width:600px"><div style="padding:4px 0 14px;border-bottom:3px solid #f3a51c;margin-bottom:18px"><img src="' + esc(origin) + '/enat-logo.png" alt="Enat" style="height:44px"></div>'
    + esc(text).replace(/\n/g, '<br>') + '</div>';
  const { default: MailComposer } = await import('nodemailer/lib/mail-composer/index.js');
  const raw = await new MailComposer({ from: { name: 'Enat - Ponte de Lima', address: c.from }, to, replyTo: c.from, subject, text, html, attachments }).compile().build();
  const info = await t.sendMail({ envelope: { from: c.from, to: [to] }, raw });
  if (!(info.accepted || []).map((a) => String(a?.address || a).toLowerCase()).includes(to.toLowerCase())) throw new Error('O servidor de email recusou o endereço.');
  const { saveSent } = await import('./mail-sent.mjs');
  await saveSent(c, raw).catch((e) => console.error('dossier sent folder', e?.code || e?.message));
}

export function textoDossier(nome, obra) {
  const n = first(nome);
  return 'Olá' + (n ? ' ' + n : '') + ',\n\nA sua instalação solar está concluída. Obrigado pela confiança.\n\n'
    + 'Em anexo segue o dossier técnico da instalação' + (obra ? ' (' + obra + ')' : '') + ', com:\n'
    + '- o esquema da casa e a localização de cada equipamento;\n- a produção e a poupança previstas, mês a mês;\n- o retorno do investimento a 3, 6, 10, 15 e 20 anos;\n- as garantias e a forma como acompanhamos o sistema à distância.\n\n'
    + 'Seguem também as fichas técnicas dos equipamentos instalados. Guarde este email: é útil para a garantia e para uma futura venda da casa.\n\n'
    + 'Daqui a um ano enviamos-lhe um relatório com a energia que o sistema produziu e o dinheiro que poupou.\n\n'
    + 'Qualquer dúvida, basta responder a este email.\n\nCom os melhores cumprimentos,\nEnat - Ponte de Lima';
}

export async function handleDossier(req, path, store, { fetcher = fetch, send = sendMail, total = null } = {}) {
  if (path !== 'dossier/enviar' || req.method !== 'POST') return json(404, { error: 'Não encontrado.' });
  let b; try { b = await req.json(); } catch { return json(400, { error: 'Pedido inválido.' }); }
  const to = String(b?.to || '').trim(), obra = String(b?.obra || '').slice(0, 40);
  if (!EMAIL.test(to)) return json(400, { error: 'Indique o email do cliente.' });
  if (!obra) return json(400, { error: 'Obra em falta.' });
  const pdf = String(b.pdf || '');
  if (!pdf || pdf.length > 6e6) return json(400, { error: 'PDF em falta ou demasiado grande.' });
  const origin = new URL(req.url).origin;
  const lista = await (await fetcher(origin + '/fichas/fichas.json')).json().catch(() => []);
  const fichas = [...new Set(Array.isArray(b.fichas) ? b.fichas : [])].filter((id) => FICHA.test(id)).map((id) => lista.find((f) => f.id === id)).filter(Boolean).slice(0, 8);
  const attachments = [{ filename: 'Dossier técnico - ' + String(b.nome || 'cliente').replace(/[\\/:*?"<>|]/g, '').slice(0, 60) + '.pdf', content: Buffer.from(pdf, 'base64'), contentType: 'application/pdf' }];
  for (const f of fichas) {
    const r = await fetcher(origin + '/fichas/' + f.ficheiro);
    if (!r.ok) return json(502, { error: 'Não foi possível ler a ficha técnica ' + f.serie + '.' });
    attachments.push({ filename: 'Ficha técnica - ' + f.marca + ' ' + f.serie.replace(/[\\/:*?"<>|]/g, '') + '.pdf', content: Buffer.from(await r.arrayBuffer()), contentType: 'application/pdf' });
  }
  try { await send({ to, subject: 'Dossier da sua instalação solar · Enat - Ponte de Lima', text: textoDossier(b.nome, b.obraNome), attachments, origin }); }
  catch (e) { return json(e.status || 502, { error: e.status ? e.message : 'O email não foi enviado: ' + (e.message || 'erro do servidor de email') + '.' }); }
  // Registo para o relatório anual: energia total do inversor no dia do envio (quando a plataforma responde).
  const s = b.sistema || {}, sistema = { kwp: Number(s.kwp) || 0, prod: Number(s.prod) || 0, auto: Number(s.auto) || .6, preco: Number(s.preco) || .22, venda: Number(s.venda) || .05, inv: Number(s.inv) || 0, plataforma: String(s.plataforma || '').slice(0, 30), sn: String(s.sn || '').slice(0, 40), data: String(s.data || '').slice(0, 10) };
  let totalInicial = null;
  if (sistema.sn) { try { totalInicial = total ? await total(sistema) : await (await import('./remoto.mjs')).producaoTotalKwh(store, sistema); } catch (e) { console.error('dossier total', e?.message); } }
  await store.setJSON('dossier/' + obra, { obra, to, nome: String(b.nome || '').slice(0, 120), obraNome: String(b.obraNome || '').slice(0, 120), enviadoEm: Date.now(), sistema, totalInicial, relatorios: [] });
  return json(200, { ok: true, anexos: attachments.length });
}

export function textoRelatorio(r, x) {
  const n = first(r.nome), ano = x.ano;
  return 'Olá' + (n ? ' ' + n : '') + ',\n\n'
    + (ano === 1 ? 'Passou um ano desde que a sua instalação solar ficou concluída.' : 'Passaram ' + ano + ' anos desde que a sua instalação solar ficou concluída.') + ' Este é o resumo do último ano:\n\n'
    + '- Energia produzida: ' + kwh(x.kwh) + (x.previsto ? ' (previsto: ' + kwh(x.previsto) + ', ' + (x.kwh >= x.previsto ? 'acima' : 'abaixo') + ' do previsto em ' + Math.abs(Math.round((x.kwh / x.previsto - 1) * 100)) + '%)' : '') + '\n'
    + '- Poupança estimada no ano: ' + eur(x.poupanca) + '\n'
    + (x.totalKwh ? '- Desde a instalação: ' + kwh(x.totalKwh) + ', cerca de ' + eur(x.poupancaTotal) + ' poupados\n' : '')
    + '- CO2 evitado: ' + Math.round(x.kwh * .16).toLocaleString('pt-PT') + ' kg\n\n'
    + (x.kwh < (x.previsto || 0) * .85 ? 'A produção ficou abaixo do esperado. Vamos verificar o sistema à distância e, se for preciso, entramos em contacto.\n\n' : '')
    + 'Está também na altura da manutenção anual (ligações, proteções, inversor' + (r.sistema?.plataforma ? '' : '') + ' e limpeza dos módulos se for necessário). Para marcar, basta responder a este email.\n\n'
    + 'Se gostou do nosso trabalho, uma avaliação no Google ajuda muito. E se recomendar a ENAT a alguém que avance com uma instalação, oferecemos-lhe a próxima manutenção.\n\n'
    + 'Com os melhores cumprimentos,\nEnat - Ponte de Lima';
}

// Corre todos os dias: envia os relatórios que fazem anos. total(sistema) devolve a energia total do inversor (kWh).
export async function runRelatorios(store, { now = Date.now(), send = sendMail, total = null, max = 10 } = {}) {
  if (!process.env.SMTP_PASSWORD && send === sendMail) return { skipped: 'smtp' };
  const getTotal = total || (async (s) => (await import('./remoto.mjs')).producaoTotalKwh(store, s));
  const { blobs } = await store.list({ prefix: 'dossier/' });
  const out = { enviados: 0, sem: 0 };
  for (const { key } of blobs) {
    if (out.enviados >= max) break;
    const r = await store.get(key, { type: 'json' }).catch(() => null);
    if (!r?.enviadoEm || !EMAIL.test(r.to || '')) continue;
    const feitos = (r.relatorios || []).length, ano = feitos + 1;
    if (now < r.enviadoEm + ano * ANO) continue;
    let tot = null; if (r.sistema?.sn) { try { tot = await getTotal(r.sistema); } catch (e) { console.error('relatório total', key, e?.message); } }
    const antes = feitos ? r.relatorios[feitos - 1].total : r.totalInicial;
    // Sem leitura da plataforma, usa a produção prevista (e diz que é estimativa).
    const prev = Math.round((r.sistema?.prod || 0) * Math.pow(.996, ano - 1));
    const kwhAno = tot != null && antes != null ? tot - antes : tot != null && !feitos ? tot : null;
    if (kwhAno == null || kwhAno <= 0) { out.sem++; if (now < r.enviadoEm + ano * ANO + 30 * 864e5) continue; }
    const k = kwhAno > 0 ? kwhAno : prev, s = r.sistema || {}, preco = (s.preco || .22) * Math.pow(1.02, ano - 1);
    const poup = k * ((s.auto ?? .6) * preco + (1 - (s.auto ?? .6)) * (s.venda ?? .05));
    const poupTot = (r.relatorios || []).reduce((a, x) => a + (x.poupanca || 0), 0) + poup;
    const x = { ano, kwh: k, previsto: kwhAno > 0 ? prev : 0, poupanca: poup, totalKwh: tot, poupancaTotal: poupTot };
    try { await send({ to: r.to, subject: 'O seu sistema solar: relatório de ' + (ano === 1 ? '1 ano' : ano + ' anos') + ' · Enat - Ponte de Lima', text: textoRelatorio(r, x) }); }
    catch (e) { console.error('relatório envio', key, e?.message); continue; }
    r.relatorios = [...(r.relatorios || []), { ano, at: now, kwh: Math.round(k), total: tot, poupanca: Math.round(poup), real: kwhAno > 0 }];
    await store.setJSON(key, r); out.enviados++;
  }
  return out;
}

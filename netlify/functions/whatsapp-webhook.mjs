// Endereço que a Meta chama (através do Dualhook) para o WhatsApp automático.
// GET: confirmação da ligação (devolve hub.challenge se o token for o de WHATSAPP_VERIFY_TOKEN).
// POST: estados das mensagens enviadas e mensagens recebidas. As conversas continuam na app WhatsApp Business do telemóvel;
// aqui registam-se as falhas de envio dos lembretes e as respostas com um toque aos botões dos lembretes
// («Quero avançar», «Ainda estou a pensar», «Não vou avançar»), que só contam com o código assinado da proposta.
// Qualquer outra mensagem de um cliente com propostas à espera de resposta pára os lembretes dele e vai para os Tickets.
import { timingSafeEqual } from 'node:crypto';

const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };

export default async (req) => {
  const u = new URL(req.url);
  if (req.method === 'GET') {
    const token = process.env.WHATSAPP_VERIFY_TOKEN || '';
    const challenge = u.searchParams.get('hub.challenge') || '';
    if (u.searchParams.get('hub.mode') === 'subscribe' && token && same(u.searchParams.get('hub.verify_token') || '', token) && /^[\w-]{1,200}$/.test(challenge))
      return new Response(challenge, { status: 200, headers: { 'content-type': 'text/plain' } });
    return new Response('Forbidden', { status: 403 });
  }
  if (req.method === 'POST') {
    try {
      const b = await req.json();
      for (const e of b?.entry || []) for (const c of e?.changes || []) for (const s of c?.value?.statuses || [])
        if (s?.status === 'failed') console.error('whatsapp falhou', s?.errors?.[0]?.code, String(s?.errors?.[0]?.title || '').slice(0, 120));
      const toques = [];
      for (const e of b?.entry || []) for (const c of e?.changes || []) for (const m of c?.value?.messages || [])
        if (m?.type === 'button' && m.button?.payload) toques.push(m.button.payload);
      // Mensagens escritas (ou áudio, foto, documento…) — as reações a uma mensagem não contam.
      const escritas = [];
      for (const e of b?.entry || []) for (const c of e?.changes || []) for (const m of c?.value?.messages || []) {
        if (!m?.from || ['button', 'reaction', 'system', 'unsupported'].includes(m.type)) continue;
        const nome = (c.value.contacts || []).find((x) => x?.wa_id === m.from)?.profile?.name || '';
        const texto = m.type === 'text' ? m.text?.body : m.type === 'interactive' ? (m.interactive?.button_reply?.title || m.interactive?.list_reply?.title) : (m[m.type]?.caption || '[' + ({ audio: 'áudio', image: 'foto', video: 'vídeo', document: 'documento', location: 'localização', sticker: 'autocolante', contacts: 'contacto' }[m.type] || m.type) + ']');
        escritas.push({ tel: m.from, at: Number(m.timestamp) * 1000 || Date.now(), via: 'WhatsApp', texto: String(texto || '').slice(0, 1500), nome });
      }
      if (escritas.length) {
        const { pararLembretes } = await import('../lib/lembretes.mjs');
        const { getStore } = await import('@netlify/blobs');
        await pararLembretes(getStore({ name: 'enat', consistency: 'strong' }), escritas.slice(0, 5)).catch((x) => console.error('whatsapp parar lembretes', x?.message));
      }
      if (toques.length) {
        const { lerPayloadWa } = await import('../lib/lembretes.mjs');
        const { getStore } = await import('@netlify/blobs');
        const store = getStore({ name: 'enat', consistency: 'strong' });
        for (const t of toques.slice(0, 5)) {
          const r = lerPayloadWa(t);
          if (!r) { console.error('whatsapp botão inválido'); continue; }
          const { respostaWhatsapp } = await import('../lib/proposta.ts');
          await respostaWhatsapp(store, r.quote, r.kind).catch((x) => console.error('whatsapp resposta', x?.message));
        }
      }
    } catch { /* corpo inválido: ignorado */ }
    return new Response('ok', { status: 200 });
  }
  return new Response('Method not allowed', { status: 405 });
};

export const config = { path: '/whatsapp/webhook' };

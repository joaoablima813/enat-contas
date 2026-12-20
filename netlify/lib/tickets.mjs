// Tickets: tudo o que os clientes enviam (mensagens, pedidos de revisão, respostas às propostas, dúvidas, ficheiros,
// questionários) fica numa caixa única na app, até ser marcado como resolvido. Assim nada se perde se a notificação
// não for aberta. Um ticket por cliente enquanto estiver por resolver: o que o cliente envia a seguir junta-se a ele;
// depois de resolvido, a próxima mensagem abre um ticket novo. Blob «tickets» (lista, os mais recentes no fim).
import { randomBytes } from 'node:crypto';

const KEY = 'tickets', MAX = 400, MAX_ITENS = 60;
const json = (status, body) => Response.json(body, { status });
export const TIPOS = {
  msg: 'Mensagem', novo: 'Pedido de novo orçamento', anexo: 'Orçamento de outra empresa', detalhes: 'Questionário respondido',
  duvida: 'Dúvida na proposta', adjudicar: 'Adjudicou', avancar: 'Quer avançar', revisao: 'Pedido de revisão', pensar: 'Vai pensar',
  mais_tarde: 'Fica para mais tarde', rejeitar: 'Rejeitou',
};
const read = async (store) => (await store.get(KEY, { type: 'json' }).catch(() => null)) || [];
const same = (t, x) => (x.lead && t.lead === x.lead) || (!x.lead && !t.lead && x.quote && t.quote === x.quote);

// Regista o que o cliente enviou. Nunca falha para quem chama (o cliente já recebeu a confirmação).
export async function addTicket(store, x) {
  try {
    const now = x.at || Date.now(), list = await read(store);
    const item = { tipo: TIPOS[x.tipo] ? x.tipo : 'msg', texto: String(x.texto || '').slice(0, 2000), at: now, ...(x.quote ? { quote: x.quote, numero: x.numero || '' } : {}) };
    let t = list.find((t) => !t.resolvido && same(t, x));
    if (t) {
      t.itens = [...(t.itens || []), item].slice(-MAX_ITENS);
      t.at = now;
      if (x.cliente) t.cliente = x.cliente;
      if (x.quote) t.quote = x.quote;
    } else {
      t = { id: randomBytes(6).toString('hex'), cliente: x.cliente || 'Cliente', lead: x.lead || '', quote: x.quote || 0, criado: now, at: now, itens: [item] };
      list.push(t);
    }
    // Mantém todos os por resolver; dos resolvidos guarda só os mais recentes.
    const abertos = list.filter((t) => !t.resolvido), feitos = list.filter((t) => t.resolvido).sort((a, b) => a.at - b.at);
    await store.setJSON(KEY, [...feitos.slice(-Math.max(0, MAX - abertos.length)), ...abertos]);
  } catch (e) { console.error('ticket', e?.message); }
}

// A ENAT respondeu ao cliente pela app: os tickets dele ficam resolvidos.
export async function resolveLead(store, lead, como = 'Respondido na app') {
  if (!lead) return;
  try {
    const list = await read(store), now = Date.now();
    let mudou = false;
    for (const t of list) if (!t.resolvido && t.lead === lead) { t.resolvido = now; t.como = como; mudou = true; }
    if (mudou) await store.setJSON(KEY, list);
  } catch (e) { console.error('ticket resolver', e?.message); }
}

// Primeira vez: as mensagens dos clientes ainda sem resposta passam a tickets.
async function seed(store) {
  const { getChat } = await import('./portal.mjs');
  const idx = (await store.get('pedidos', { type: 'json' }).catch(() => null)) || [], out = [];
  for (const x of idx.slice(-120)) {
    const p = await store.get('pedido-' + x.token, { type: 'json' }).catch(() => null);
    if (!p || p.revogado || !p.chatAt || (p.enatAt || 0) > p.chatAt) continue;
    const chat = await getChat(store, x.token), lastE = Math.max(0, ...chat.filter((m) => m.de !== 'c').map((m) => m.at));
    const itens = chat.filter((m) => m.de === 'c' && m.at > lastE).map((m) => ({ tipo: /^Pedido de novo orçamento/.test(m.texto) ? 'novo' : 'msg', texto: m.texto, at: m.at }));
    if (itens.length) out.push({ id: randomBytes(6).toString('hex'), cliente: p.nome || 'Cliente', lead: p.lead || '', quote: 0, criado: itens[0].at, at: itens.at(-1).at, itens });
  }
  await store.setJSON(KEY, out);
  return out;
}

export async function handleTickets(req, path, store) {
  if (path === 'tickets' && req.method === 'GET') {
    const raw = await store.get(KEY, { type: 'json' }).catch(() => null);
    return json(200, { tickets: raw || await seed(store) });
  }
  if (path === 'tickets/estado' && req.method === 'POST') {
    let b; try { b = await req.json(); } catch { return json(400, { error: 'Dados inválidos.' }); }
    const list = await read(store), t = list.find((t) => t.id === String(b?.id || ''));
    if (!t) return json(404, { error: 'Ticket não encontrado.' });
    if (b.resolvido) { t.resolvido = Date.now(); t.como = String(b.como || 'Marcado como resolvido').slice(0, 80); }
    else { delete t.resolvido; delete t.como; }
    await store.setJSON(KEY, list);
    return json(200, { ticket: t });
  }
  return json(404, { error: 'Pedido inválido.' });
}

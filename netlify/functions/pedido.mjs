// Página do cliente: questionário, orçamentos, mensagens e orçamentos de outras empresas (mesmo link para tudo).
import { getStore } from '@netlify/blobs';

import { isPreviewBot, ogPage } from '../lib/og-bot.mjs';

export default async (req) => {
  if (isPreviewBot(req)) return ogPage(req, 'A sua página · ENAT Ponte de Lima', 'Os seus orçamentos e mensagens da ENAT Ponte de Lima: climatização e energias renováveis.');
  const store = getStore({ name: 'enat', consistency: 'strong' });
  const [token, sub] = new URL(req.url).pathname.replace(/^\/pedido\//, '').split('/');
  const { handlePedidoPublic } = await import('../lib/pedido.mjs');
  return handlePedidoPublic(req, String(token || ''), sub || '', store);
};

export const config = { path: ['/pedido/:token', '/pedido/:token/:sub'] };

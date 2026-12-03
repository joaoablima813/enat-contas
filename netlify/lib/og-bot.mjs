// Pré-visualização dos links (WhatsApp, Facebook, Messenger, Telegram…): estes robôs só leem as etiquetas «og:».
// Responde-se logo com uma página mínima, sem ler dados nem carregar a página completa. Assim a resposta é rápida
// e a imagem aparece sempre (quando a resposta demora, o WhatsApp desiste e mostra o link sem imagem).
const BOT = /whatsapp|facebookexternalhit|facebot|meta-externalagent|telegrambot|twitterbot|slackbot|discordbot|linkedinbot|skypeuripreview|applebot|iframely|embedly|pinterest|vkshare|redditbot|google-pagerenderer|bingpreview/i;
const IMG = 'https://propostas.enat-pontedelima.pt/og-enat.jpg';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export const isPreviewBot = (req) => {
  const ua = req.headers.get('user-agent') || '', bot = (req.method === 'GET' || req.method === 'HEAD') && BOT.test(ua);
  // Regista os pedidos que não são de um navegador normal, para confirmar quem pede a pré-visualização (ex.: WhatsApp do computador).
  if (bot || !/Mozilla/.test(ua)) console.log('[pre-visualizacao]', bot ? 'robô' : 'outro', req.method, ua.slice(0, 120));
  return bot;
};

export function ogPage(req, title, description) {
  const u = new URL(req.url), url = 'https://propostas.enat-pontedelima.pt' + u.pathname;
  const html = `<!doctype html><html lang="pt-PT"><head><meta charset="utf-8"><title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${esc(url)}">
<meta property="og:site_name" content="ENAT Ponte de Lima">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:image" content="${IMG}">
<meta property="og:image:secure_url" content="${IMG}">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="ENAT Ponte de Lima">
<meta property="og:locale" content="pt_PT">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${IMG}">
<meta name="robots" content="noindex,nofollow">
</head><body><p>${esc(title)}</p></body></html>`;
  return new Response(req.method === 'HEAD' ? null : html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-robots-tag': 'noindex, nofollow' } });
}

/* Funcionamento sem rede: a app abre a partir da cópia guardada quando não há ligação.
   Com rede, vai sempre buscar a versão mais recente (primeiro a rede, depois a cópia). Os dados (/api) nunca ficam em cache. */
const CACHE = 'enat-app-v109';
const SHELL = ['/', '/enat-logo.png', '/logo-claro.svg', '/manifest.json', '/quotes.css', '/app.css', '/theme.css', '/desktop.css', '/sync.js', '/gestao.js', '/contabilista.js', '/quote-math.js', '/poupanca-math.js', '/documentos-pdf.js', '/dossier-pdf.js', '/dossier.js', '/quote-obra.js', '/toc-invoice.js', '/toc.js', '/price-tables.js', '/supplier-catalog.js', '/solucoes.js', '/quotes.js', '/empresa.js', '/portfolio.js', '/instagram.js', '/anuncios.js', '/google-ads.js', '/meta-ads.js', '/equipamentos.js', '/material.js', '/stock.js', '/faturas.js', '/extratos.js', '/tickets.js', '/dashboard.js', '/pedido-perguntas.js', '/pedido.js', '/quote-ai.js', '/leads.js', '/lead-contactos.js', '/lead-chamada.js', '/push.js', '/agenda.js', '/pv-sizing.js', '/pv.js', '/bc-sizing.js', '/excel-export.js', '/vendor/jspdf.umd.min.js', '/vendor/jspdf.plugin.autotable.min.js', '/vendor/exceljs.min.js', '/vendor/simplewebauthn-browser.umd.min.js', '/apple-touch-icon.png', '/favicon-32x32.png', '/pwa-192x192.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  const own = url.origin === self.location.origin;
  if (own && (url.pathname.startsWith('/api/') || url.pathname.startsWith('/proposta/') || url.pathname.startsWith('/.netlify/'))) return;
  if (!own && url.hostname !== 'esm.sh') return;
  e.respondWith(fetch(req).then((res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
    return res;
  }).catch(async () => (await caches.match(req)) || (await caches.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? caches.match('/') : Response.error())));
});
// Notificações push enviadas pelo servidor: aparecem mesmo com a app fechada.
self.addEventListener('push', (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data ? e.data.text() : '' }; }
  // Com a app aberta, avisa-a para ir buscar já os dados novos (respostas de clientes, leads).
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((l) => l.forEach((c) => c.postMessage({ refresh: true }))).catch(() => {}));
  e.waitUntil(self.registration.showNotification(d.title || 'Enat app', {
    body: d.body || '', tag: d.tag || undefined, data: d.data || {}, icon: '/pwa-192x192.png', badge: '/favicon-32x32.png',
    requireInteraction: !!(d.data && d.data.lead), renotify: !!d.tag,
  }));
});
// Tocar numa notificação abre a app na lead ou no orçamento (ou foca a janela já aberta).
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const data = e.notification.data || {};
  const q = data.lead ? '/?lead=' + encodeURIComponent(data.lead) : data.quote ? '/?orc=' + encodeURIComponent(data.quote) : '/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const c = list[0];
    if (c) { c.postMessage(data); return c.focus(); }
    return self.clients.openWindow(q);
  }));
});

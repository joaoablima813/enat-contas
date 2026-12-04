/* Na ficha da lead: os emails trocados com o cliente (lidos da caixa pontedelima@enat.pt) e o registo de cada
   WhatsApp aberto pela app para o número do cliente (a app não consegue ler o WhatsApp; regista que a mensagem foi aberta para envio). */
const LE={};// email → {loading, err, emails, configurado, t}
const LE_OPEN=new Set();
async function leFetch(email){
 const k=email.toLowerCase(),c=LE[k];if(c&&c.loading)return;
 LE[k]={...(c||{}),loading:true,err:''};
 try{
  const r=await API('email/conversa?email='+encodeURIComponent(k));
  const j=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(j.error||'Não foi possível ler os emails.');
  LE[k]={emails:j.emails||[],configurado:j.configurado!==false,t:Date.now()};
 }catch(e){LE[k]={err:e.message||'Sem ligação ao servidor.',t:Date.now()}}
 if(V.tab!=='leads'||!leadDraft)return;
 if(idle()){render();return}
 // A escrever noutro campo: atualiza só a lista de emails, sem redesenhar a ficha.
 const el=document.querySelector('.le-list');if(el){const t=document.createElement('div');t.innerHTML=leadEmailsHtml(leadDraft);const nl=t.querySelector('.le-list');if(nl)el.innerHTML=nl.innerHTML}
}
const leDia=s=>{const d=new Date(s);return isNaN(d)?'':d.toLocaleString('pt-PT',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).replace(',',' às')};
function leadEmailsHtml(l){
 if(!l.id)return '';
 const email=String(l.email||'').trim();
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return`<h2>Emails</h2><div class="grp"><div class="empty">Preencha o email do cliente para ver aqui os emails trocados com ele.</div></div>`;
 const k=email.toLowerCase(),c=LE[k];
 if(!c||(!c.loading&&Date.now()-c.t>3*60e3))leFetch(email);
 const lista=!c||c.loading&&!c.emails?'<div class="empty">A procurar emails…</div>':c.err?`<div class="empty">${esc(c.err)}</div>`:c.configurado===false?'<div class="empty">A caixa de email ainda não está ligada à app.</div>':!c.emails.length?'<div class="empty">Sem emails enviados ou recebidos deste cliente.</div>':
  c.emails.map(m=>{const open=LE_OPEN.has(m.id),env=m.tipo==='enviado';return`<div class="le-mail${open?' open':''}"><button type="button" class="row le-row" data-le="open" data-id="${esc(m.id)}"><div class="av le-${env?'env':'rec'}">${env?'↗':'↙'}</div><div class="rt"><b>${esc(m.assunto)}</b><span>${env?'Enviado':'Recebido'} · ${esc(leDia(m.data))}${m.anexos&&m.anexos.length?' · 📎 '+m.anexos.length:''}</span>${open?'':`<span class="le-prev">${esc(String(m.texto||'').replace(/\s+/g,' ').slice(0,110))}</span>`}</div></button>${open?`<div class="le-body">${esc(m.texto||'(sem texto)')}${m.anexos&&m.anexos.length?`<p class="note">Anexos: ${m.anexos.map((n,i)=>m.uid?`<button type="button" class="link" data-le-ax="${i}" data-p="${esc(m.pasta)}" data-u="${m.uid}">📎 ${esc(n)}</button>`:esc(n)).join(' ')}</p>`:''}</div>`:''}</div>`}).join('');
 const n=c&&c.emails?c.emails.length:0;
 return`<h2>Emails${n?' ('+n+')':''} <button type="button" class="le-ref" data-le="ref" data-id="${esc(email)}">atualizar</button></h2><p class="note">Emails enviados e recebidos de ${esc(email)}, incluindo os escritos no Outlook. Toque num email para ler.</p><div class="grp le-list">${lista}</div>`;
}
// WhatsApp: cada vez que a app abre o WhatsApp para o número de uma lead, fica registado nessa lead.
const leTel=s=>String(s||'').replace(/\D/g,'').slice(-9);
function leadWaMark(tel,oque){
 const t=leTel(tel);if(t.length<9)return;let mud=false;
 for(const l of S.leads||[])if(leTel(l.contact)===t){l.wa=[...(l.wa||[]),{at:Date.now(),o:String(oque||'Mensagem').slice(0,80)}].slice(-40);mud=true}
 if(mud){save();if(leadDraft){const s=(S.leads||[]).find(x=>x.id===leadDraft.id);if(s)leadDraft.wa=s.wa}}
}
function leadWaHtml(l){
 if(!l.id)return '';
 const w=(l.wa||[]).slice().reverse();
 return`<h2>WhatsApp${w.length?' ('+w.length+')':''}</h2><p class="note">Cada vez que abre o WhatsApp para este cliente a partir da app (proposta, link do pedido, botão WhatsApp), fica aqui registado. As mensagens escritas diretamente no telemóvel ainda não aparecem.</p><div class="grp">${w.length?w.map(x=>`<div class="row"><div class="av le-wa">💬</div><div class="rt"><b>${esc(x.o)}</b><span>Aberto para envio · ${esc(leDia(x.at))}</span></div></div>`).join(''):'<div class="empty">Ainda não abriu o WhatsApp para este cliente pela app.</div>'}</div>`;
}
// WhatsApp no computador: com a mensagem já escrita (wa.me?text=), o WhatsApp não vai buscar a imagem do link.
// Só a mostra quando o link é colado. Por isso, no computador, a app copia a mensagem e abre a conversa vazia:
// basta colar (Ctrl+V), esperar pela imagem e enviar. No telemóvel continua igual.
const waPC=()=>!/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)&&!(navigator.maxTouchPoints>1&&/Macintosh/.test(navigator.userAgent));
function waComLink(href){
 try{const u=new URL(href),t=u.searchParams.get('text')||'';if(!waPC()||!t.includes('https://'))return href;
  u.search='';waCopiar(t,u.href,true);return u.href}catch(e){return href}
}
// Copia a mensagem. Se o navegador não deixar (ex.: a janela perdeu o foco), mostra um botão: com o toque, copia sempre.
function waCopiar(texto,abrir,jaAberto){
 const ok=()=>waAviso('Mensagem copiada. Na conversa do WhatsApp, cole com Ctrl+V, espere que apareça a imagem do link e envie.');
 const falhou=()=>waAviso('Falta copiar a mensagem.',{rotulo:jaAberto?'Copiar mensagem':'Copiar mensagem e abrir o WhatsApp',acao:()=>navigator.clipboard.writeText(texto).then(()=>{ok();if(!jaAberto)window.open(abrir,'_blank')},()=>waAviso('Não foi possível copiar. Selecione a mensagem na app e copie com Ctrl+C.'))});
 try{navigator.clipboard.writeText(texto).then(ok,falhou)}catch(e){falhou()}
}
// No computador, quando o link só fica pronto depois de esperar pelo servidor: um toque para copiar e abrir o WhatsApp.
function waPronto(texto,abrir){waAviso('Link pronto.',{rotulo:'Copiar mensagem e abrir o WhatsApp',acao:()=>navigator.clipboard.writeText(texto).then(()=>{waAviso('Mensagem copiada. Na conversa do WhatsApp, cole com Ctrl+V, espere que apareça a imagem do link e envie.');window.open(abrir,'_blank')},()=>waAviso('Não foi possível copiar. Tente outra vez.'))})}
function waAviso(txt,bt){let d=document.getElementById('wa-aviso');if(!d){d=document.createElement('div');d.id='wa-aviso';d.setAttribute('role','status');d.style.cssText='position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:9999;max-width:min(520px,calc(100vw - 32px));background:#1d5427;color:#fff;padding:14px 18px;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.35);font-weight:600;line-height:1.4';document.body.appendChild(d)}
 d.textContent=txt;clearTimeout(d._t);
 if(bt){const b=document.createElement('button');b.type='button';b.textContent=bt.rotulo;b.style.cssText='display:block;margin-top:10px;width:100%;padding:10px 14px;border:0;border-radius:10px;background:#fff;color:#1d5427;font-weight:700;font-size:15px;cursor:pointer';b.onclick=ev=>{ev.stopPropagation();bt.acao()};d.appendChild(b);d._t=setTimeout(()=>d.remove(),60000)}
 else d._t=setTimeout(()=>d.remove(),12000)}
// Qualquer link wa.me clicado na app (propostas, pedidos, leads, obras…) conta para a lead com esse número.
document.addEventListener('click',e=>{
 const a=e.target.closest&&e.target.closest('a[href*="wa.me/"]');if(a){const m=a.getAttribute('href').match(/wa\.me\/(\d+)/);if(m)leadWaMark(m[1],a.dataset.waWhat||(a.closest('.q-wa')||a.classList.contains('q-wa-open')?'Proposta':'Mensagem'));const h=waComLink(a.href);if(h!==a.href){e.preventDefault();e.stopImmediatePropagation();window.open(h,'_blank');return}}
 const b=e.target.closest&&e.target.closest('[data-le]');if(!b)return;e.stopImmediatePropagation();
 if(b.dataset.le==='open'){LE_OPEN.has(b.dataset.id)?LE_OPEN.delete(b.dataset.id):LE_OPEN.add(b.dataset.id);render()}
 else if(b.dataset.le==='ref'){delete LE[b.dataset.id.toLowerCase()];render()}
},true);

// Abrir um anexo de um email (PDF, fotos…).
document.addEventListener('click',async e=>{const b=e.target.closest('[data-le-ax]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();
 const w=window.open('','_blank');
 try{const r=await API('email/anexo?pasta='+encodeURIComponent(b.dataset.p)+'&uid='+b.dataset.u+'&i='+b.dataset.leAx);if(!r.ok)throw 0;const u=URL.createObjectURL(await r.blob());if(w)w.location=u;else location.href=u}catch(err){if(w)w.close();alert('Não foi possível abrir o anexo.')}});

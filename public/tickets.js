/* Separador «Tickets»: tudo o que os clientes enviam (mensagens, pedidos de revisão, respostas às propostas, dúvidas,
   ficheiros, questionários) fica aqui até ser resolvido — mesmo que a notificação não seja aberta.
   Um ticket por cliente enquanto estiver por resolver. Responder ao cliente daqui (ou na lead) resolve o ticket. */
const TIC={list:null,err:'',f:'abertos',open:'',txt:{},busy:'',msg:'',at:0};
const TIC_TIPOS={msg:'Mensagem',novo:'Pedido de novo orçamento',anexo:'Orçamento de outra empresa',detalhes:'Questionário respondido',duvida:'Dúvida na proposta',adjudicar:'Adjudicou',avancar:'Quer avançar',revisao:'Pedido de revisão',pensar:'Vai pensar',mais_tarde:'Fica para mais tarde',rejeitar:'Rejeitou'};
const TIC_COR={revisao:'warn',duvida:'warn',novo:'warn',adjudicar:'pos',rejeitar:'neg'};
const ticAbertos=()=>(TIC.list||[]).filter(t=>!t.resolvido);
const ticQuando=t=>{const d=new Date(t),h=d.toLocaleTimeString('pt-PT',{hour:'2-digit',minute:'2-digit'});const m=(Date.now()-t)/6e4;return m<60*20?ago(t):(new Date().toDateString()===d.toDateString()?'hoje, ':d.toLocaleDateString('pt-PT',{day:'numeric',month:'short'})+', ')+h};
const ticLead=t=>t.lead&&(S.leads||[]).find(l=>l.id===t.lead);
async function ticLoad(force){
 if(!SESS()||(!force&&Date.now()-TIC.at<20e3))return;TIC.at=Date.now();
 try{const r=await API('tickets');if(!r.ok)throw 0;TIC.list=(await r.json()).tickets||[];TIC.err=''}catch(e){if(!TIC.list)TIC.err='Sem ligação ao servidor. Os tickets aparecem quando houver internet.'}
 ticBadge();if(typeof idle==='function'&&!idle())return;
 if(V.tab==='tic'&&!V.obra)render();ticBadge();
}
// Número de tickets por resolver ao lado de «Tickets» no menu.
function ticBadge(){
 const b=document.querySelector('#nav [data-id="tic"] .tic-n'),n=ticAbertos().length;if(b){b.textContent=n;b.hidden=!n}
 // No telemóvel o menu está fechado: um ponto vermelho no botão ☰ avisa que há tickets por resolver.
 const m=document.querySelector('.menu-btn');if(!m)return;let d=m.querySelector('.tic-dot');
 if(!d){d=document.createElement('span');d.className='tic-dot';d.style.cssText='position:absolute;top:6px;right:6px;width:10px;height:10px;border-radius:50%;background:var(--red,#d33);box-shadow:0 0 0 2px #fff';m.style.position='relative';m.appendChild(d)}
 d.hidden=!n;
}
const ticNav=()=>{const n=ticAbertos().length;setTimeout(ticBadge);return `Tickets<span class="tic-n"${n?'':' hidden'} style="margin-left:6px;background:var(--red,#d33);color:#fff;border-radius:9px;padding:0 6px;font-size:11px;font-weight:700;line-height:17px;display:inline-block;min-width:17px;text-align:center">${n}</span>`};
function ticItem(i){
 const c=TIC_COR[i.tipo]||'';
 return `<div style="padding:8px 0;border-top:1px solid var(--line,#eee)"><div style="display:flex;justify-content:space-between;gap:8px;font-size:12.5px"><b class="${c==='pos'?'pos':c==='neg'?'neg':''}" style="${c==='warn'?'color:#c46f00':''}">${esc(TIC_TIPOS[i.tipo]||'Mensagem')}${i.numero?' · '+esc(i.numero):''}</b><span style="color:var(--mute);white-space:nowrap">${esc(ticQuando(i.at))}</span></div>${i.texto?`<div style="white-space:pre-wrap;margin-top:3px">${esc(i.texto)}</div>`:''}</div>`;
}
function ticCard(t){
 const ab=TIC.open===t.id,u=(t.itens||[]).at(-1)||{},tipos=[...new Set((t.itens||[]).map(i=>TIC_TIPOS[i.tipo]||'Mensagem'))],l=ticLead(t),q=[...(t.itens||[])].reverse().find(i=>i.quote)?.quote||t.quote;
 const head=`<button type="button" data-tic="abrir" data-id="${esc(t.id)}" style="display:flex;gap:10px;width:100%;background:none;border:0;padding:0;color:inherit;font:inherit;text-align:left;cursor:pointer"><div class="rt" style="flex:1;min-width:0"><b>${esc(t.cliente||'Cliente')}</b><span>${esc(tipos.join(' · '))}</span>${ab?'':`<span style="display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--ink)">${esc(String(u.texto||'').split('\n')[0])}</span>`}</div><div class="rr"><span>${esc(ticQuando(t.at))}</span>${(t.itens||[]).length>1?`<span>${t.itens.length} itens</span>`:''}${t.resolvido?`<span class="pos">${esc(t.como||'Resolvido')}</span>`:''}</div></button>`;
 if(!ab)return `<div class="row kv" style="flex-wrap:wrap">${head}</div>`;
 const podeResp=Boolean(t.lead),bz=TIC.busy===t.id;
 return `<div class="row kv" style="flex-wrap:wrap;display:block">${head}<div style="margin-top:8px">${(t.itens||[]).map(ticItem).join('')}</div>
 ${!t.resolvido&&podeResp?`<label style="display:block;margin-top:8px"><span style="font-size:12.5px;color:var(--mute);font-weight:600">Responder ao cliente (recebe por email e vê na página dele)</span><textarea data-tic-txt="${esc(t.id)}" rows="3" maxlength="2000" style="width:100%;margin-top:4px;box-sizing:border-box" placeholder="Escreva a resposta…">${esc(TIC.txt[t.id]||'')}</textarea></label><button class="btn" data-tic="responder" data-id="${esc(t.id)}"${bz?' disabled':''}>${bz?'A enviar…':'Enviar resposta e resolver'}</button>`:''}
 ${TIC.msg&&TIC.open===t.id?`<p class="note" role="status">${esc(TIC.msg)}</p>`:''}
 <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:6px">${t.resolvido?`<button class="btn alt" data-tic="reabrir" data-id="${esc(t.id)}"${bz?' disabled':''}>Voltar a abrir</button>`:`<button class="btn alt" data-tic="resolver" data-id="${esc(t.id)}"${bz?' disabled':''}>Marcar como resolvido</button>`}
 ${l?`<button class="btn alt" data-tic="lead" data-id="${esc(t.lead)}">Abrir cliente</button>`:''}${q?`<button class="btn alt" data-tic="orc" data-id="${esc(q)}">Abrir orçamento</button>`:''}</div></div>`;
}
function vTickets(){
 ticLoad();
 const L=TIC.list||[],ab=ticAbertos(),res=L.filter(t=>t.resolvido);
 const chip=(k,l)=>`<button class="${TIC.f===k?'on':''}" data-tic="f" data-id="${k}">${l}</button>`;
 const lista=(TIC.f==='abertos'?ab:res).slice().sort((a,b)=>TIC.f==='abertos'?b.at-a.at:b.resolvido-a.resolvido);
 return `<h1>Tickets</h1><p class="sub" style="margin:-6px 4px 12px">Mensagens, pedidos de revisão e respostas dos clientes. Ficam aqui até serem resolvidos.</p>
 <div class="chips">${chip('abertos','Por resolver · '+ab.length)}${chip('resolvidos','Resolvidos · '+res.length)}</div>
 ${TIC.err?`<p class="note">${esc(TIC.err)}</p>`:''}
 <div class="grp">${TIC.list===null&&!TIC.err?'<div class="empty">A carregar…</div>':lista.length?lista.map(ticCard).join(''):`<div class="empty">${TIC.f==='abertos'?'Nada por resolver. Está tudo respondido.':'Ainda não há tickets resolvidos.'}</div>`}</div>`;
}
async function ticEstado(id,resolvido,como){
 TIC.busy=id;render();
 try{const r=await API('tickets/estado',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id,resolvido,como})});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Não foi possível guardar.');const i=TIC.list.findIndex(t=>t.id===id);if(i>=0)TIC.list[i]=j.ticket;TIC.msg='';if(resolvido)TIC.open=''}
 catch(e){TIC.msg=e.message||'Sem ligação. Tente outra vez.'}
 TIC.busy='';render();
}
async function ticResponder(id){
 const t=(TIC.list||[]).find(x=>x.id===id),texto=String(TIC.txt[id]||'').trim();if(!t)return;
 if(!texto){TIC.msg='Escreva a resposta.';render();return}
 const l=ticLead(t);TIC.busy=id;TIC.msg='';render();
 try{
  const r=await API('pedido/msg',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({lead:t.lead,texto,email:(l&&l.email)||''})});const j=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(j.error||'Não foi possível enviar.');
  delete TIC.txt[id];TIC.busy='';TIC.open='';TIC.msg='';
  // O servidor já marcou o ticket como resolvido; atualiza a lista.
  t.resolvido=Date.now();t.como='Respondido na app';await ticLoad(true);
  if(j.email==='falhou')alert('Resposta guardada na página do cliente, mas o email não foi enviado.');
 }catch(e){TIC.busy='';TIC.msg=e.message||'Sem ligação. Tente outra vez.'}
 render();
}
if(typeof document!=='undefined'&&document.addEventListener){
 document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-tic]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();
  const a=b.dataset.tic,id=b.dataset.id;
  if(a==='f'){TIC.f=id;TIC.open='';TIC.msg='';render()}
  else if(a==='abrir'){TIC.open=TIC.open===id?'':id;TIC.msg='';render()}
  else if(a==='resolver')ticEstado(id,true,'Marcado como resolvido');
  else if(a==='reabrir')ticEstado(id,false);
  else if(a==='responder')ticResponder(id);
  else if(a==='lead'&&typeof leadOpenFromAlert==='function')leadOpenFromAlert(id);
  else if(a==='orc'&&typeof pushOpenQuote==='function')pushOpenQuote(id);
 },true);
 document.addEventListener('input',e=>{const id=e.target.dataset?.ticTxt;if(id!==undefined)TIC.txt[id]=e.target.value});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)ticLoad()});
 // Chegou uma notificação: atualiza os tickets logo.
 navigator.serviceWorker?.addEventListener?.('message',()=>setTimeout(()=>ticLoad(true),1500));
 setInterval(()=>{if(!document.hidden)ticLoad()},120e3);
}

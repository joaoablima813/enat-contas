/* Ligar à lead e anotar a chamada.
   «Ligar» abre o número com tel:. No computador a chamada sai pela app Ligação ao Telemóvel do Windows; no telemóvel abre o
   marcador. É o número e o tarifário do telemóvel, sem custos ao minuto. Mute, espera e desligar ficam na janela da chamada
   (o navegador não pode controlar a chamada). Nada é gravado: durante a chamada escreve-se no painel e, no fim, as notas
   ficam no histórico de chamadas da lead. Opcional: a IA organiza as notas e preenche o que faltava para o orçamento por IA. */
(function(root){
const SR=root.SpeechRecognition||root.webkitSpeechRecognition;
const movel=()=>/Android|iPhone|iPad|iPod/i.test(root.navigator?.userAgent||'');
const KEY='enat-chamada';
let st=null;

// O primeiro número do contacto, pronto para marcar (9 dígitos portugueses ganham +351).
function chamadaTel(c){
 const m=String(c||'').match(/\+?\d[\d\s.-]{7,}\d/);if(!m)return'';
 let d=m[0].replace(/[^\d+]/g,'');if(/^00/.test(d))d='+'+d.slice(2);if(/^[29]\d{8}$/.test(d))d='+351'+d;return d;
}
const fmt=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
const agora=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString()};
// O rascunho fica no dispositivo: no telemóvel o Android pode fechar a app durante a chamada, e as notas não se perdem.
const guardarRascunho=()=>{try{st?localStorage.setItem(KEY,JSON.stringify({...st,ocupado:false,ditar:false,msg:''})):localStorage.removeItem(KEY)}catch(e){}};

function chamadaBotao(l){
 const tel=chamadaTel(l?.contact);
 return`<div class="q-card ch-ligar">${tel?`<button type="button" class="btn" data-lch="ligar" style="font-size:1.05em">📞 Ligar a ${esc(leadName(l))} · ${esc(tel)}</button>`:''}
 <button type="button" class="btn alt" data-lch="nota">📝 Anotar uma chamada${tel?' (feita fora da app)':''}</button>
 ${tel?`<p class="note">${movel()?'Abre o marcador do telemóvel. Durante a chamada pode voltar à app e escrever no painel; mute e desligar ficam no ecrã da chamada.':'A chamada sai pela Ligação ao Telemóvel do Windows, com o seu número. Escreva as notas no painel da app; mute, espera e desligar ficam na janela da chamada.'}</p>`:''}</div>`;
}

function painel(){
 let d=document.getElementById('ch-painel');
 if(!d){d=document.createElement('div');d.id='ch-painel';d.setAttribute('role','dialog');d.setAttribute('aria-label','Notas da chamada');
  d.style.cssText='position:fixed;right:16px;bottom:16px;z-index:9998;width:min(440px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;background:#12301a;color:#fff;padding:14px 16px;border-radius:16px;box-shadow:0 10px 40px rgba(0,0,0,.45);line-height:1.4';
  d.addEventListener('input',e=>{if(e.target.id==='ch-texto'&&st){st.texto=e.target.value;guardarRascunho()}});
  document.body.appendChild(d)}
 return d;
}
function pintar(){
 if(!st){document.getElementById('ch-painel')?.remove();return}
 const d=painel(),dis=st.ocupado?' disabled':'';
 const bt=(a,t,cor)=>`<button type="button" data-lch="${a}" style="flex:1 1 auto;min-height:44px;border:0;border-radius:10px;padding:8px 12px;font-weight:700;cursor:pointer;background:${cor||'rgba(255,255,255,.14)'};color:#fff"${dis}>${t}</button>`;
 const res=(v,t,cor)=>`<button type="button" data-lch="res" data-v="${v}" aria-pressed="${st.result===v}" style="flex:1;min-height:40px;border-radius:10px;padding:6px 10px;font-weight:700;cursor:pointer;border:2px solid ${st.result===v?cor:'rgba(255,255,255,.25)'};background:${st.result===v?cor:'transparent'};color:#fff"${dis}>${t}</button>`;
 const topo=`<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>${st.modo==='ligar'?'📞 Chamada com ':'📝 Notas da chamada com '}${esc(st.nome)}</b><span style="display:flex;gap:8px;align-items:center">${st.modo==='ligar'?`<span id="ch-tempo" style="font-variant-numeric:tabular-nums">${fmt(Math.round((Date.now()-st.t0)/1000))}</span>`:''}<button type="button" data-lch="min" aria-label="${st.min?'Abrir':'Minimizar'} o painel" style="border:0;background:rgba(255,255,255,.14);color:#fff;border-radius:8px;min-width:36px;min-height:32px;cursor:pointer">${st.min?'▴':'▾'}</button></span></div>`;
 if(st.min){d.innerHTML=topo;return}
 d.innerHTML=`${topo}
 ${st.modo==='ligar'?`<p style="margin:6px 0;font-size:.85em;opacity:.85">${movel()?'Mute e desligar: no ecrã da chamada.':'Mute, espera e desligar: na janela da Ligação ao Telemóvel.'}</p>`:''}
 <div style="display:flex;gap:8px;margin:8px 0">${res('atendeu','Atendeu','#3fae5a')}${res('nao','Não atendeu','#c0392b')}</div>
 <textarea id="ch-texto" rows="7" maxlength="4000" style="width:100%;box-sizing:border-box;border-radius:10px;border:0;padding:8px;font:inherit;font-size:.92em;color:#111;background:#fff" placeholder="O que o cliente diz: o que quer, divisões e áreas, como aquece a água, quando quer instalar, próximos passos…">${esc(st.texto)}</textarea>
 <p style="margin:6px 0;font-size:.88em;min-height:1em" role="status">${esc(st.msg||'')}</p>
 <div style="display:flex;flex-wrap:wrap;gap:8px">${bt('guardar',st.ocupado?'A guardar…':'💾 Guardar na lead','#3fae5a')}${bt('ia','✨ Guardar e preencher a lead com IA','#2c7a44')}${SR?bt('ditar',st.ditar?'⏹ Parar de ditar':'🎙️ Ditar'):''}${bt('descartar','✕ Descartar')}</div>`;
}
function relogio(){const t=document.getElementById('ch-tempo');if(t&&st?.modo==='ligar')t.textContent=fmt(Math.round((Date.now()-st.t0)/1000))}

// Ditar (opcional, depois da chamada): o Chrome escreve o que se diz ao microfone. Não grava nada.
let rec=null;
function ditar(){
 if(!SR||!st)return;
 if(st.ditar){st.ditar=false;try{rec?.stop()}catch(e){}pintar();return}
 const r=new SR();r.lang='pt-PT';r.continuous=true;r.interimResults=false;
 r.onresult=e=>{if(!st)return;for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal){const t=e.results[i][0].transcript.trim();if(t)st.texto=(st.texto?st.texto.replace(/\s+$/,'')+' ':'')+t}
  const ta=document.getElementById('ch-texto');if(ta)ta.value=st.texto;guardarRascunho()};
 r.onerror=e=>{if(!st)return;st.ditar=false;st.msg=e.error==='not-allowed'||e.error==='service-not-allowed'?'O navegador não deixou usar o microfone (cadeado ao lado do endereço › Microfone › Permitir).':e.error==='no-speech'?'':'O ditado parou. Pode escrever ou tentar outra vez.';pintar()};
 r.onend=()=>{if(st?.ditar&&rec===r)try{r.start()}catch(e){}};
 rec=r;st.ditar=true;st.msg='A ouvir… fale para o microfone.';try{r.start()}catch(e){}pintar();
}
const pararDitado=()=>{if(st)st.ditar=false;try{rec?.stop()}catch(e){}rec=null};

function comecar(modo){
 if(st){st.min=false;st.msg='Já tem notas de uma chamada abertas. Guarde-as ou descarte-as primeiro.';pintar();return}
 if(!leadDraft)return;
 // As notas ficam numa lead guardada (uma lead nova é guardada já).
 if(!leadDraft.id||leadDirty())leadSave();
 const l=leadDraft,d=agora();
 st={lead:l.id,nome:leadName(l),modo,texto:'',result:modo==='ligar'?'':'atendeu',day:d.slice(0,10),time:d.slice(11,16),t0:Date.now(),msg:''};
 guardarRascunho();pintar();
 if(modo==='ligar'){const a=document.createElement('a');a.href='tel:'+chamadaTel(l.contact);a.style.display='none';document.body.appendChild(a);a.click();a.remove()}
 setTimeout(()=>document.getElementById('ch-texto')?.focus({preventScroll:true}),300);
}

async function terminar(comIa){
 if(!st||st.ocupado)return;
 pararDitado();
 const texto=String(st.texto||'').trim(),l=(S.leads||[]).find(x=>x.id===st.lead);
 if(!l){st.msg='Esta lead já não existe. Copie as notas antes de descartar.';pintar();return}
 if(!st.result){st.msg='Marque se o cliente atendeu ou não atendeu.';pintar();return}
 if(comIa&&texto.length<20){st.msg='Escreva um pouco mais para a IA poder organizar, ou carregue em «Guardar na lead».';pintar();return}
 if(!comIa&&!texto&&st.result==='atendeu'){st.msg='Escreva pelo menos uma nota sobre a chamada.';pintar();return}
 let n=null;
 if(comIa){
  st.ocupado=true;st.msg='A IA está a organizar as notas…';pintar();
  try{
   const r=await API('orcamento-ia/chamada',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({texto,lead:{nome:l.name||'',solucoes:l.solutions||[],notas:l.notes||''}}),signal:root.AbortSignal?.timeout?.(45000)});
   n=await r.json().catch(()=>({}));
   if(!r.ok)throw new Error(n.error||'Não foi possível organizar as notas.');
  }catch(e){st.ocupado=false;st.msg=(e?.name==='TimeoutError'?'A IA demorou demasiado.':e.message||'Erro.')+' As notas continuam aqui: tente outra vez ou carregue em «Guardar na lead».';pintar();return}
 }
 const nome=st.nome;chamadaAplicar(l,n,{...st,texto});st=null;guardarRascunho();pintar();
 if(typeof waAviso==='function')waAviso('Chamada com '+nome+' guardada na lead'+(n?' e campos preenchidos pela IA.':'.'));
 if(V.tab==='leads'&&!document.activeElement?.matches?.('input,textarea,select'))render();
}

// Junta a chamada à lead. Sem IA: as notas ficam como observações da chamada.
// Com IA: o resumo e os próximos passos ficam na chamada (com as notas escritas), os campos vazios são preenchidos e o pedido
// junta-se às observações técnicas, que é o texto que o orçamento por IA lê.
function chamadaAplicar(l,n,c){
 const texto=String(c.texto||'').trim(),keys=['calls','notes','stage','seen','solutions','house','call','callDay','callDone'];
 const call={id:uid(),day:c.day,time:c.time,result:c.result||'atendeu',notes:texto.slice(0,4000)};
 if(n){call.notes=[n.resumo,n.proximos&&'Próximos passos: '+n.proximos].filter(Boolean).join('\n\n').slice(0,4000);if(texto)call.trans=texto.slice(0,20000);
  const c0=n.campos||{};
  for(const k of ['rooms','area','heating','timing','bill','brand','address','email'])if(c0[k]&&!String(l[k]||'').trim()){l[k]=c0[k];keys.push(k)}
  if(c0.house&&!l.house)l.house=c0.house;
  l.solutions=[...new Set([...(l.solutions||[]),...(c0.solutions||[])])];
  if(n.pedido){const dia=String(c.day).split('-').reverse().join('/');l.notes=[String(l.notes||'').trim(),`Chamada de ${dia}: ${n.pedido}`].filter(Boolean).join('\n\n').slice(0,4000)}
 }
 l.calls=[...leadCallsOf(l),call];
 if(call.result==='atendeu'&&(!l.stage||l.stage==='nova'))l.stage='contacto';
 l.seen=true;
 if(l.callAt&&new Date(l.callAt).getTime()<=Date.now())l.callDone=l.callAt;
 leadCallsDerive(l);save();
 if(typeof leadPatchDraft==='function')leadPatchDraft(l,keys);
}

if(typeof document!=='undefined'&&document.addEventListener){
 document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-lch]');if(!b)return;e.preventDefault();
  const a=b.dataset.lch;
  if(a==='ligar'||a==='nota')comecar(a);
  else if(!st)return;
  else if(a==='res'){st.result=b.dataset.v;st.msg='';guardarRascunho();pintar()}
  else if(a==='min'){st.min=!st.min;guardarRascunho();pintar()}
  else if(a==='ditar')ditar();
  else if(a==='guardar')terminar(false);
  else if(a==='ia')terminar(true);
  else if(a==='descartar'){if(String(st.texto||'').trim().length>20&&!confirm('Descartar as notas desta chamada?'))return;pararDitado();st=null;guardarRascunho();pintar()}
 });
 if(typeof setInterval==='function')setInterval(relogio,1000);
 // Ao escrever o contacto numa lead, o botão Ligar aparece logo ao sair do campo.
 document.addEventListener('change',e=>{if(e.target?.dataset?.lf==='contact'&&leadDraft&&V.tab==='leads')setTimeout(()=>{if(!document.activeElement?.matches?.('input,textarea,select'))render()},0)});
 // Notas que ficaram por guardar (a app fechou durante a chamada) voltam a aparecer.
 try{const r=JSON.parse(localStorage.getItem(KEY)||'null');if(r&&r.lead&&Date.now()-(r.t0||0)<3*864e5){st=r;const go=()=>{if(st&&document.body)pintar()};document.readyState==='loading'?document.addEventListener('DOMContentLoaded',go):setTimeout(go,0)}}catch(e){}
}
Object.assign(root,{chamadaBotao,chamadaTel,chamadaAplicar});
})(typeof window!=='undefined'?window:globalThis);

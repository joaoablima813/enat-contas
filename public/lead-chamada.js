/* Ligar à lead e anotar a chamada.
   «Ligar» abre o número com tel:. No computador a chamada sai pela app Ligação ao Telemóvel do Windows, com o número e o
   tarifário do telemóvel (sem custos ao minuto); no telemóvel abre o marcador. Mute, espera e desligar ficam na janela da chamada.
   Enquanto se fala, o Chrome transcreve o que o microfone ouve (reconhecimento de voz do próprio Chrome, sem gravar ficheiros).
   No fim, a IA escreve a nota: fica no histórico de chamadas da lead e preenche o que faltava para o orçamento por IA. */
(function(root){
const SR=root.SpeechRecognition||root.webkitSpeechRecognition;
const movel=()=>/Android|iPhone|iPad|iPod/i.test(root.navigator?.userAgent||'');
let st=null;

// O primeiro número do contacto, pronto para marcar (9 dígitos portugueses ganham +351).
function chamadaTel(c){
 const m=String(c||'').match(/\+?\d[\d\s.-]{7,}\d/);if(!m)return'';
 let d=m[0].replace(/[^\d+]/g,'');if(/^00/.test(d))d='+'+d.slice(2);if(/^[29]\d{8}$/.test(d))d='+351'+d;return d;
}
const fmt=s=>String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
const agora=()=>{const d=new Date();return new Date(d-d.getTimezoneOffset()*6e4).toISOString()};

function chamadaBotao(l){
 if(!l?.contact)return'';const tel=chamadaTel(l.contact);if(!tel)return'';
 return`<div class="q-card ch-ligar"><button type="button" class="btn" data-lch="ligar" style="font-size:1.05em">📞 Ligar a ${esc(leadName(l))} · ${esc(tel)}</button>
 <button type="button" class="btn alt" data-lch="ditar">${SR?'🎙️ Ditar':'✍️ Escrever'} resumo de uma chamada</button>
 <p class="note">${movel()?'Abre o marcador do telemóvel. No fim da chamada volte à app e dite o resumo: a IA faz a nota.':'A chamada sai pela Ligação ao Telemóvel do Windows, com o seu número. Enquanto fala, a app escreve a conversa e no fim a IA faz a nota. Mute, espera e desligar: na janela da chamada.'}</p></div>`;
}

function painel(){
 let d=document.getElementById('ch-painel');
 if(!d){d=document.createElement('div');d.id='ch-painel';d.setAttribute('role','dialog');d.setAttribute('aria-label','Anotar chamada');
  d.style.cssText='position:fixed;right:16px;bottom:16px;z-index:9998;width:min(440px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;background:#12301a;color:#fff;padding:16px;border-radius:16px;box-shadow:0 10px 40px rgba(0,0,0,.45);line-height:1.4';
  document.body.appendChild(d)}
 return d;
}
function pintar(){
 const d=painel();if(!st){d.remove();return}
 const ouvir=st.on&&!st.pausa,seg=Math.round(((st.pausa?st.pausaEm:Date.now())-st.t0)/1000);
 const bt=(a,t,alt)=>`<button type="button" data-lch="${a}" style="flex:1 1 auto;min-height:44px;border:0;border-radius:10px;padding:8px 12px;font-weight:700;cursor:pointer;background:${alt?'rgba(255,255,255,.14)':'#3fae5a'};color:#fff"${st.ocupado?' disabled':''}>${t}</button>`;
 d.innerHTML=`<div style="display:flex;justify-content:space-between;gap:8px;align-items:baseline"><b>${st.modo==='ligar'?'📞 Chamada com ':'🎙️ Resumo da chamada com '}${esc(st.nome)}</b><span id="ch-tempo" style="font-variant-numeric:tabular-nums">${st.on?fmt(seg):''}</span></div>
 ${st.modo==='ligar'&&!movel()?'<p style="margin:6px 0;font-size:.88em;opacity:.85">Mute, espera e desligar: na janela da Ligação ao Telemóvel. Diga ao cliente no início: «esta chamada fica anotada para registar o seu pedido».</p>':''}
 <p style="margin:6px 0;font-size:.9em" role="status">${esc(st.msg||'')}</p>
 <textarea id="ch-texto" rows="7" ${ouvir?'readonly':''} style="width:100%;box-sizing:border-box;border-radius:10px;border:0;padding:8px;font:inherit;font-size:.9em;color:#111;background:${ouvir?'#e9efe9':'#fff'}" placeholder="${SR?'A conversa aparece aqui. Também pode escrever.':'Escreva aqui o que foi falado.'}">${esc(st.texto+(st.interim?' '+st.interim:''))}</textarea>
 <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:10px">${SR?(ouvir?bt('pausa','⏸ Pausar',1):bt('ouvir',st.on?'▶ Continuar a ouvir':'🎙️ Começar a ouvir',1)):''}${bt('fim',st.ocupado?'A fazer a nota…':'✅ Terminar e fazer nota')}${bt('descartar','✕ Descartar',1)}</div>`;
 const ta=d.querySelector('#ch-texto');ta.scrollTop=ta.scrollHeight;
}
function relogio(){const t=document.getElementById('ch-tempo');if(t&&st?.on&&!st.pausa)t.textContent=fmt(Math.round((Date.now()-st.t0)/1000))}

function ouvir(){
 if(!SR||!st)return;
 if(!st.rec){
  const r=new SR();r.lang='pt-PT';r.continuous=true;r.interimResults=true;
  r.onresult=e=>{if(!st)return;let im='';for(let i=e.resultIndex;i<e.results.length;i++){const t=e.results[i][0].transcript.trim();if(!t)continue;if(e.results[i].isFinal)st.texto=(st.texto+' '+t).trim();else im+=' '+t}st.interim=im.trim();
   const ta=document.getElementById('ch-texto');if(ta){ta.value=st.texto+(st.interim?' '+st.interim:'');ta.scrollTop=ta.scrollHeight}};
  r.onerror=e=>{if(!st)return;if(e.error==='not-allowed'||e.error==='service-not-allowed'){st.pausa=true;st.pausaEm=Date.now();st.msg='O Chrome não deixou usar o microfone. Clique no cadeado ao lado do endereço › Microfone › Permitir, e depois em «Continuar a ouvir».';pintar()}
   else if(e.error==='network'){st.msg='Sem internet: o reconhecimento de voz parou. Quando voltar, carregue em «Continuar a ouvir».';st.pausa=true;st.pausaEm=Date.now();pintar()}
   else if(e.error==='audio-capture'){st.msg='Não encontrei microfone. Ligue os auscultadores ou o microfone do PC.';st.pausa=true;st.pausaEm=Date.now();pintar()}};
  // O Chrome para de ouvir ao fim de algum silêncio: recomeça sozinho enquanto a chamada estiver a ser anotada.
  r.onend=()=>{if(st&&st.on&&!st.pausa&&st.rec===r)setTimeout(()=>{try{st&&st.on&&!st.pausa&&r.start()}catch(e){}},250)};
  st.rec=r;
 }
 if(!st.on){st.on=true;st.t0=Date.now()}else if(st.pausa)st.t0+=Date.now()-st.pausaEm;
 st.pausa=false;st.msg=st.modo==='ligar'?'A ouvir e a escrever a conversa…':'A ouvir. Dite o que foi falado com o cliente.';
 try{st.rec.start()}catch(e){}
 pintar();
}
function pausar(){if(!st)return;st.texto=lerTexto();st.pausa=true;st.pausaEm=Date.now();st.interim='';st.msg='Pausado. Pode corrigir o texto.';try{st.rec?.stop()}catch(e){}pintar()}
const lerTexto=()=>{const ta=document.getElementById('ch-texto');return ta&&!ta.readOnly?ta.value.trim():(st.texto+(st.interim?' '+st.interim:'')).trim()};
function parar(){if(!st)return;const r=st.rec;st.rec=null;st.pausa=true;try{r?.abort()}catch(e){}}

function comecar(modo){
 if(st){st.msg='Já há uma chamada a ser anotada. Termine-a ou descarte-a primeiro.';pintar();return}
 if(!leadDraft)return;
 // A chamada fica numa lead guardada (uma lead nova é guardada já).
 if(!leadDraft.id||leadDirty())leadSave();
 const l=leadDraft,d=agora();
 st={lead:l.id,nome:leadName(l),modo,texto:'',interim:'',day:d.slice(0,10),time:d.slice(11,16),on:false,pausa:false,msg:''};
 if(modo==='ligar'){
  const a=document.createElement('a');a.href='tel:'+chamadaTel(l.contact);a.style.display='none';document.body.appendChild(a);a.click();a.remove();
  if(movel()){st.msg='Depois de desligar, volte aqui e carregue em «Começar a ouvir» para ditar o resumo (ou escreva-o).';pintar();return}
 }
 if(SR)ouvir();else{st.msg='Este navegador não tem reconhecimento de voz. Escreva o que foi falado e carregue em «Terminar e fazer nota».';pintar()}
}

async function terminar(){
 if(!st||st.ocupado)return;
 const texto=lerTexto();parar();st.texto=texto;st.interim='';
 if(texto.length<20){st.msg='Ainda não há texto suficiente. Escreva ou dite o que foi falado, ou descarte.';pintar();return}
 const l=(S.leads||[]).find(x=>x.id===st.lead);if(!l){st.msg='A lead já não existe.';pintar();return}
 st.ocupado=true;st.msg='A IA está a fazer a nota…';pintar();
 try{
  const r=await API('orcamento-ia/chamada',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({texto,lead:{nome:l.name||'',solucoes:l.solutions||[],notas:l.notes||''}}),signal:root.AbortSignal?.timeout?.(45000)});
  const n=await r.json().catch(()=>({}));
  if(!r.ok)throw new Error(n.error||'Não foi possível fazer a nota.');
  const nome=st.nome;chamadaAplicar(l,n,st);st=null;pintar();
  if(typeof waAviso==='function')waAviso('Nota da chamada com '+nome+' guardada na lead.');
  if(V.tab==='leads'&&!document.activeElement?.matches?.('input,textarea,select'))render();
 }catch(e){st.ocupado=false;st.msg=(e?.name==='TimeoutError'?'A IA demorou demasiado.':e.message||'Erro.')+' O texto continua aqui: carregue outra vez em «Terminar e fazer nota».';pintar()}
}

// Junta a nota à lead: chamada no histórico (com a transcrição), campos que estavam vazios e o pedido nas observações técnicas,
// que é o texto que o orçamento por IA lê.
function chamadaAplicar(l,n,c){
 const c0=n.campos||{},keys=['calls','notes','stage','seen','solutions','house','call','callDay','callDone'];
 const notes=[n.resumo,n.proximos&&'Próximos passos: '+n.proximos].filter(Boolean).join('\n\n').slice(0,4000);
 l.calls=[...leadCallsOf(l),{id:uid(),day:c.day,time:c.time,result:'atendeu',notes,trans:String(c.texto).slice(0,20000)}];
 for(const k of ['rooms','area','heating','timing','bill','brand','address','email'])if(c0[k]&&!String(l[k]||'').trim()){l[k]=c0[k];keys.push(k)}
 if(c0.house&&!l.house)l.house=c0.house;
 l.solutions=[...new Set([...(l.solutions||[]),...(c0.solutions||[])])];
 if(n.pedido){const dia=c.day.split('-').reverse().join('/');l.notes=[String(l.notes||'').trim(),`Chamada de ${dia}: ${n.pedido}`].filter(Boolean).join('\n\n').slice(0,4000)}
 if(!l.stage||l.stage==='nova')l.stage='contacto';
 l.seen=true;
 if(l.callAt&&new Date(l.callAt).getTime()<=Date.now())l.callDone=l.callAt;
 leadCallsDerive(l);save();
 if(typeof leadPatchDraft==='function')leadPatchDraft(l,keys);
}

if(typeof document!=='undefined'&&document.addEventListener){
 document.addEventListener('click',e=>{
  const b=e.target.closest?.('[data-lch]');if(!b)return;e.preventDefault();
  const a=b.dataset.lch;
  if(a==='ligar')comecar('ligar');
  else if(a==='ditar')comecar('ditar');
  else if(a==='ouvir'){if(st&&!st.on&&!st.pausa)ouvir();else if(st){st.texto=lerTexto();ouvir()}}
  else if(a==='pausa')pausar();
  else if(a==='fim')terminar();
  else if(a==='descartar'){if(st&&lerTexto().length>40&&!confirm('Descartar o que foi escrito desta chamada?'))return;parar();st=null;pintar()}
 });
 if(typeof setInterval==='function')setInterval(relogio,1000);
 // Não perder a conversa ao fechar a janela por engano.
 root.addEventListener?.('beforeunload',e=>{if(st&&lerTexto().length>40){e.preventDefault();e.returnValue=''}});
}
Object.assign(root,{chamadaBotao,chamadaTel,chamadaAplicar});
})(typeof window!=='undefined'?window:globalThis);

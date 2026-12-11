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
const guardarRascunho=()=>{try{st?localStorage.setItem(KEY,JSON.stringify({...st,call:null,ocupado:false,ditar:false,msg:'',...(st.voip&&st.fase!=='terminada'?{fase:'terminada',dur:st.tIni?Math.round((Date.now()-st.tIni)/1000):0}:{})})):localStorage.removeItem(KEY)}catch(e){}};

/* Telefone dentro da app (Twilio): a chamada sai pelo microfone do computador/telemóvel e o cliente vê o número da ENAT.
   Com o telefone configurado, o painel tem Desligar, Mute e Espera, e o tempo só conta desde que o cliente atende e para
   quando qualquer um desliga. Sem configuração, «Ligar» usa o tel: (Ligação ao Telemóvel / marcador). */
let dev=null,devAte=0,sdk=null;
const telAtivo=()=>{try{return localStorage.getItem('enat-tel-ativo')!=='0'}catch(e){return true}};
const telConfirmado=()=>{try{return localStorage.getItem('enat-tel-ativo')==='1'}catch(e){return false}};
// Transcrição da conversa pelo Twilio (paga à parte, por minuto): ligada por defeito, desliga-se na lead.
const transOn=()=>{try{return localStorage.getItem('enat-tel-transcrever')!=='0'}catch(e){return true}};
function carregarSdk(){
 if(root.Twilio?.Device)return Promise.resolve();
 return sdk||(sdk=new Promise((ok,no)=>{const s=document.createElement('script');s.src='/vendor/twilio-voice-2.18.5.min.js';s.onload=ok;s.onerror=()=>{sdk=null;no(new Error('Não foi possível carregar o telefone. Verifique a internet.'))};document.head.appendChild(s)}));
}
async function telefone(){
 if(dev&&Date.now()<devAte-120e3)return dev;
 const r=await API('telefone/token'),j=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error(j.error||'O telefone não respondeu.');
 try{localStorage.setItem('enat-tel-ativo',j.ativo?'1':'0')}catch(e){}
 if(!j.ativo)return null;
 await carregarSdk();
 if(dev)dev.updateToken(j.token);else dev=new root.Twilio.Device(j.token,{codecPreferences:['opus','pcmu'],closeProtection:'Há uma chamada a decorrer. Sair desliga a chamada.',logLevel:'error'});
 devAte=Date.now()+(j.validade||3600)*1000;return dev;
}
// Toque de chamada (como nos telefones europeus: 425 Hz, 1,5 s ligado / 3,5 s desligado) enquanto o cliente não atende.
let toque=null;
function tocar(on){
 if(!on){try{toque?.stop()}catch(e){}toque=null;return}
 if(toque)return;
 try{const ac=new (root.AudioContext||root.webkitAudioContext)(),o=ac.createOscillator(),g=ac.createGain();o.frequency.value=425;g.gain.value=0;o.connect(g).connect(ac.destination);o.start();
  const ciclo=()=>{const t=ac.currentTime;for(let i=0;i<60;i++){g.gain.setValueAtTime(0.08,t+i*5);g.gain.setValueAtTime(0,t+i*5+1.5)}};ciclo();
  toque={stop(){try{o.stop();ac.close()}catch(e){}}}}catch(e){}
}
const ESTADO_TXT={'a-preparar':'A ligar…',queued:'A ligar…',initiated:'A ligar…',ringing:'A chamar…','in-progress':'Em chamada',busy:'Ocupado',failed:'A chamada falhou','no-answer':'Não atendeu',canceled:'Chamada cancelada',completed:'Chamada terminada'};
let poll=null;
function seguir(){
 clearTimeout(poll);
 if(!st?.callSid||st.fase==='terminada')return;
 API('telefone/estado?call='+st.callSid).then(r=>r.json()).then(j=>{
  if(!st||st.fase==='terminada')return;
  const e=j.estado;
  if(e==='in-progress'&&st.fase!=='em-chamada'){st.fase='em-chamada';st.tIni=Date.now();st.result='atendeu';tocar(false);st.msg='';pintar();return}
  if(['busy','failed','no-answer','canceled'].includes(e)){st.result='nao';st.msg=ESTADO_TXT[e];terminarChamada();return}
  if(e==='completed'){terminarChamada();return}
  if(st.fase!=='em-chamada'){st.msg=ESTADO_TXT[e]||'A ligar…';pintar()}
  poll=setTimeout(seguir,st.fase==='em-chamada'?8000:1500);
 }).catch(()=>{poll=setTimeout(seguir,3000)});
}
function terminarChamada(){
 if(!st||st.fase==='terminada')return;
 clearTimeout(poll);tocar(false);
 if(st.tIni)st.dur=Math.round((Date.now()-st.tIni)/1000);
 st.fase='terminada';st.espera=false;st.mute=false;
 const c=st.call;st.call=null;try{c?.disconnect()}catch(e){}
 if(!st.msg||st.msg==='Em chamada')st.msg=st.dur?'Chamada terminada.':'';
 guardarRascunho();pintar();
 if(st.trans&&st.callSid&&st.dur)buscarConversa(st.callSid);
}
// No fim da chamada junta a conversa transcrita às notas (as últimas frases chegam uns segundos depois de desligar).
async function buscarConversa(callSid,tentativa=0){
 if(!st||st.callSid!==callSid)return;
 st.msg='A buscar a conversa transcrita…';st.ocupado=true;pintar();
 await new Promise(r=>setTimeout(r,tentativa?4000:3000));
 try{
  const r=await API('telefone/transcricao?call='+callSid+(tentativa?'&apagar=1':'')),j=await r.json();
  if(!st||st.callSid!==callSid)return;
  const falas=(j.falas||[]).map(f=>f.q+': '+f.t);
  if(!tentativa)return buscarConversa(callSid,1);
  st.ocupado=false;
  if(falas.length){st.texto=[String(st.texto||'').trim(),'— Conversa —\n'+falas.join('\n')].filter(Boolean).join('\n\n');st.msg='Conversa transcrita. Carregue em «✨ Guardar e preencher a lead com IA».'}
  else st.msg='Não chegou transcrição desta chamada. Escreva as notas à mão.';
  guardarRascunho();pintar();
 }catch(e){if(st){st.ocupado=false;st.msg='Não foi possível buscar a conversa transcrita.';pintar()}}
}
async function ligarApp(tel){
 const d=await telefone();if(!d)return false;
 st.voip=true;st.fase='a-ligar';st.msg='A ligar…';pintar();tocar(true);
 st.trans=transOn();
 const call=await d.connect({params:{To:tel,Transcrever:st.trans?'1':'0'}});
 st.call=call;
 call.on('accept',c=>{if(!st)return;st.callSid=c.parameters?.CallSid||'';seguir()});
 call.on('disconnect',()=>{if(st&&st.call===call)terminarChamada()});
 call.on('cancel',()=>{if(st&&st.call===call)terminarChamada()});
 call.on('reject',()=>{if(st&&st.call===call)terminarChamada()});
 call.on('error',e=>{if(!st)return;st.msg='Erro no telefone: '+(e?.message||'tente outra vez')+'.';if(st.call===call)terminarChamada()});
 call.on('warning',n=>{if(st&&/network|packet|rtt|jitter/i.test(n)){st.msg='Ligação à internet fraca: a voz pode falhar.';pintar()}});
 return true;
}
function mute(){if(!st?.call)return;st.mute=!st.mute;st.call.mute(st.mute);pintar()}
async function espera(){
 if(!st?.callSid||st.fase!=='em-chamada'||st.ocupado)return;
 const on=!st.espera;st.ocupado=true;pintar();
 try{const r=await API('telefone/espera?call='+st.callSid,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({on})}),j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||'Erro.');
  st.espera=on;st.call?.mute(on||st.mute);st.msg=on?'Cliente em espera (está a ouvir música).':''}
 catch(e){st.msg=e.message}
 st.ocupado=false;pintar();
}

function chamadaBotao(l){
 const tel=chamadaTel(l?.contact);
 return`<div class="q-card ch-ligar">${tel?`<button type="button" class="btn" data-lch="ligar" style="font-size:1.05em">📞 Ligar a ${esc(leadName(l))} · ${esc(tel)}</button>`:''}
 <button type="button" class="btn alt" data-lch="nota">📝 Anotar uma chamada${tel?' (feita fora da app)':''}</button>
 ${tel&&telConfirmado()?`<label class="note" style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-lch-trans ${transOn()?'checked':''}> 🎧 Transcrever a conversa e passá-la para as notas (cerca de 2,5 cêntimos por minuto). Avise o cliente que a chamada é transcrita.</label>`:''}
 ${tel&&!telConfirmado()?`<p class="note">${movel()?'Abre o marcador do telemóvel. Durante a chamada pode voltar à app e escrever no painel; mute e desligar ficam no ecrã da chamada.':'A chamada sai pela Ligação ao Telemóvel do Windows, com o seu número. Escreva as notas no painel da app; mute, espera e desligar ficam na janela da chamada.'}</p>`:''}</div>`;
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
 const topo=`<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>${st.modo==='ligar'?'📞 Chamada com ':'📝 Notas da chamada com '}${esc(st.nome)}</b><span style="display:flex;gap:8px;align-items:center">${st.modo==='ligar'?`<span id="ch-tempo" style="font-variant-numeric:tabular-nums">${tempo()}</span>`:''}<button type="button" data-lch="min" aria-label="${st.min?'Abrir':'Minimizar'} o painel" style="border:0;background:rgba(255,255,255,.14);color:#fff;border-radius:8px;min-width:36px;min-height:32px;cursor:pointer">${st.min?'▴':'▾'}</button></span></div>`;
 if(st.min){d.innerHTML=topo;return}
 d.innerHTML=`${topo}
 ${st.voip?controlos(bt):st.modo==='ligar'?`<p style="margin:6px 0;font-size:.85em;opacity:.85">${movel()?'Mute e desligar: no ecrã da chamada.':'Mute, espera e desligar: na janela da Ligação ao Telemóvel.'}</p>`:''}
 <div style="display:flex;gap:8px;margin:8px 0">${res('atendeu','Atendeu','#3fae5a')}${res('nao','Não atendeu','#c0392b')}</div>
 <textarea id="ch-texto" rows="7" maxlength="30000" style="width:100%;box-sizing:border-box;border-radius:10px;border:0;padding:8px;font:inherit;font-size:.92em;color:#111;background:#fff" placeholder="O que o cliente diz: o que quer, divisões e áreas, como aquece a água, quando quer instalar, próximos passos…">${esc(st.texto)}</textarea>
 <p style="margin:6px 0;font-size:.88em;min-height:1em" role="status">${esc(st.msg||'')}</p>
 <div style="display:flex;flex-wrap:wrap;gap:8px">${bt('guardar',st.ocupado?'A guardar…':'💾 Guardar na lead','#3fae5a')}${bt('ia','✨ Guardar e preencher a lead com IA','#2c7a44')}${SR?bt('ditar',st.ditar?'⏹ Parar de ditar':'🎙️ Ditar'):''}${bt('descartar','✕ Descartar')}</div>`;
}
// Tempo: com o telefone da app só conta desde que o cliente atende e fica parado quando a chamada acaba.
function tempo(){if(!st)return'';if(!st.voip)return fmt(Math.round((Date.now()-st.t0)/1000));if(st.fase==='terminada')return st.dur?fmt(st.dur):'';return st.tIni?fmt(Math.round((Date.now()-st.tIni)/1000)):'';}
function controlos(bt){
 if(st.fase==='terminada')return`<p style="margin:6px 0;font-weight:700">📕 Chamada terminada${st.dur?' · '+fmt(st.dur):''}</p>`;
 const lig=st.fase==='em-chamada';
 return`<div style="display:flex;gap:8px;margin:10px 0 4px">${bt('mute',st.mute?'🎙️ Ligar micro':'🔇 Mute',st.mute?'#b9770e':'')}${lig?bt('espera',st.espera?'▶ Retomar':'⏸ Espera',st.espera?'#b9770e':''):''}${bt('desligar','📕 Desligar','#c0392b')}</div>`;
}
function relogio(){const t=document.getElementById('ch-tempo');if(t&&st?.modo==='ligar')t.textContent=tempo()}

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
 if(modo==='ligar'){const tel=chamadaTel(l.contact),viaTel=()=>{const a=document.createElement('a');a.href='tel:'+tel;a.style.display='none';document.body.appendChild(a);a.click();a.remove()};
  if(telAtivo())ligarApp(tel).then(ok=>{if(!ok&&st){st.voip=false;viaTel()}}).catch(e=>{if(!st)return;tocar(false);st.voip=true;st.fase='terminada';st.msg=e.message||'Não foi possível ligar.';pintar()});else viaTel()}
 setTimeout(()=>document.getElementById('ch-texto')?.focus({preventScroll:true}),300);
}

async function terminar(comIa){
 if(!st||st.ocupado)return;
 if(st.voip&&st.fase!=='terminada'){st.msg='Desligue a chamada primeiro (botão Desligar).';pintar();return}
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
 const dur=c.dur?`Duração: ${fmt(c.dur)}\n`:'';
 const call={id:uid(),day:c.day,time:c.time,result:c.result||'atendeu',notes:(dur+texto).trim().slice(0,4000)};
 if(!n&&texto.length>4000-dur.length)call.trans=texto.slice(0,20000);
 if(n){call.notes=dur+[n.resumo,n.proximos&&'Próximos passos: '+n.proximos].filter(Boolean).join('\n\n').slice(0,4000);if(texto)call.trans=texto.slice(0,20000);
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
  else if(a==='mute')mute();
  else if(a==='espera')espera();
  else if(a==='desligar'){if(!st.tIni&&!st.result)st.result='nao';terminarChamada()}
  else if(a==='res'){st.result=b.dataset.v;st.msg='';guardarRascunho();pintar()}
  else if(a==='min'){st.min=!st.min;guardarRascunho();pintar()}
  else if(a==='ditar')ditar();
  else if(a==='guardar')terminar(false);
  else if(a==='ia')terminar(true);
  else if(a==='descartar'){if(String(st.texto||'').trim().length>20&&!confirm('Descartar as notas desta chamada?'))return;if(st.voip&&st.fase!=='terminada')terminarChamada();pararDitado();st=null;guardarRascunho();pintar()}
 });
 document.addEventListener('change',e=>{if(e.target?.matches?.('[data-lch-trans]'))try{localStorage.setItem('enat-tel-transcrever',e.target.checked?'1':'0')}catch(err){}});
 if(typeof setInterval==='function')setInterval(relogio,1000);
 // Ao escrever o contacto numa lead, o botão Ligar aparece logo ao sair do campo.
 document.addEventListener('change',e=>{if(e.target?.dataset?.lf==='contact'&&leadDraft&&V.tab==='leads')setTimeout(()=>{if(!document.activeElement?.matches?.('input,textarea,select'))render()},0)});
 // Notas que ficaram por guardar (a app fechou durante a chamada) voltam a aparecer.
 try{const r=JSON.parse(localStorage.getItem(KEY)||'null');if(r&&r.lead&&Date.now()-(r.t0||0)<3*864e5){st=r;const go=()=>{if(st&&document.body)pintar()};document.readyState==='loading'?document.addEventListener('DOMContentLoaded',go):setTimeout(go,0)}}catch(e){}
}
Object.assign(root,{chamadaBotao,chamadaTel,chamadaAplicar});
})(typeof window!=='undefined'?window:globalThis);

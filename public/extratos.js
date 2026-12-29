/* Separador «Extratos correntes»: conta corrente de cada fornecedor (pago e em dívida), atualizada a partir dos emails
   (faturas, recibos e extratos, também os reencaminhados pelo Mário Duarte e pela Sónia) e das faturas registadas na app.
   Quando um recibo ou extrato mostra uma fatura paga, a fatura correspondente no separador «Faturas» passa também a paga. */
const EXT={d:null,err:'',busy:false,open:'',msg:'',at:0,ver:{}};
const EXT_RE={erges:/\berges\b|507718275|geotermia\s+sol/i,sanitop:/sanitop/i,l3w:/\bl3w\b|\bl3\s?w\b/i,sanipower:/sanipower/i,hipercooling:/hiper\s?cooling/i,tecnilima:/tecni\s?-?lima/i,mamedia:/massive\s?-?control|\bma\s?-?media\b/i};
// Mesma fatura: regra igual à do servidor (série, ano e número; sem ano, confirma pelo valor ou pela data).
const extPartes=(n)=> { const s = String(n || '').toUpperCase().replace(/\s+/g, ''); const m = s.match(/^([A-Z]*)?.*?(?:(\d{4})\/)?0*(\d+)$/) || []; return { s, tipo: (s.match(/^(FT|FR|FS|FA|VD|NC|ND|RC|RG|REC)/) || [])[1] || '', ano: m[2] || (s.match(/(20\d{2})/) || [])[1] || '', n: m[3] || '' }; };
const extMesma=(a, b) => { const x = extPartes(a.numero), y = extPartes(b.numero); if (!x.n || !y.n) return false; if (x.s === y.s) return true; if (x.n !== y.n) return false;
  if (x.tipo && y.tipo && x.tipo !== y.tipo) return false; if (x.ano && y.ano) return x.ano === y.ano;
  const ta = Number(a.total), tb = Number(b.total); if (a.total != null && b.total != null && Number.isFinite(ta) && Number.isFinite(tb)) return Math.abs(ta - tb) <= 0.05; return !!a.data && a.data === b.data; };

const extFornInv=v=>Object.keys(EXT_RE).find(k=>EXT_RE[k].test((v.store||'')+' '+(v.nif||'')));
async function extLoad(force){
 if(!SESS()||EXT.busy||(!force&&Date.now()-EXT.at<60e3))return;EXT.at=Date.now();
 try{const r=await API('extratos');if(!r.ok)throw 0;EXT.d=await r.json();EXT.err='';extSyncApp()}catch(e){if(!EXT.d)EXT.err='Sem ligação ao servidor.'}
 if(V.tab==='ext'&&!V.obra&&(typeof idle!=='function'||idle()))render();
}
// Lê os emails novos (aos bocados, até acabar).
async function extAtualizar(reiniciar){
 if(EXT.busy)return;EXT.busy=true;EXT.msg='A ler os emails…';render();
 try{
  for(let i=0;i<30;i++){
   const r=await API('extratos/atualizar',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({reiniciar:!!reiniciar&&i===0})});
   const j=await r.json().catch(()=>({}));
   if(!r.ok)throw new Error(j.erro||j.error||'Não foi possível ler os emails.');
   EXT.d={...(EXT.d||{}),contas:j.contas,ultimaLeitura:j.ultimaLeitura,pendentes:j.pendentes};extSyncApp();
   if(!j.pendentes){EXT.msg='Atualizado.';break}
   EXT.msg=`A ler os emails… (faltam ${j.pendentes})`;render();
  }
 }catch(e){EXT.msg=e.message||'Sem ligação ao servidor.'}
 EXT.busy=false;EXT.at=Date.now();render();
}
// Junta as faturas da app (separador Faturas) às dos emails e passa a pagas as que os recibos/extratos dão como pagas.
function extContas(){
 const C=JSON.parse(JSON.stringify((EXT.d&&EXT.d.contas)||{}));
 for(const v of S.inv||[]){const k=extFornInv(v);if(!k||!C[k])continue;const c=C[k],tot=Number(fatTx(v).total)||0;
  const f=c.faturas.find(x=>!x.app&&extMesma(x,{numero:v.number,total:tot,data:v.date}));
  if(f){f.app=v.id;if(f.total==null)f.total=tot;if(fatPaga(v)&&!f.pago){f.pago=true;f.pagoEm=v.pagoEm||null;f.como='paga na app · recibo ainda não chegou';f.semRecibo=true;f.aberto=0}}
  else c.faturas.push({numero:v.number||'(sem número)',data:v.date,total:tot,pago:fatPaga(v),pagoEm:v.pagoEm||null,como:fatPaga(v)?'paga na app · ainda não chegou por email':'registada na app',semRecibo:fatPaga(v),aberto:fatPaga(v)?0:tot,app:v.id});
 }
 // Recibo sem lista de faturas, ligado pelo valor a uma fatura que não foi paga na app: se outra fatura com o mesmo valor
 // já foi paga na app e espera o recibo, o recibo é dessa (confirma o pagamento) e não paga a outra (não desconta 2×).
 for(const c of Object.values(C))for(const f of c.faturas.filter(x=>x.rv&&!x.semRecibo)){
  const a=c.faturas.find(x=>x!==f&&x.semRecibo&&Math.abs((Number(x.total)||0)-(Number(f.rv.total)||0))<=0.01&&String(x.data||'')<=String(f.rv.data||'9'));if(!a)continue;
  const ap=f.app&&(S.inv||[]).find(v=>v.id===f.app);if(ap&&fatPaga(ap))continue;
  a.semRecibo=false;a.como='paga na app · confirmada pelo recibo '+f.rv.numero;f.pago=false;f.pagoEm=null;f.como='sem recibo';f.aberto=Number(f.total)||0;delete f.rv;
 }
 for(const c of Object.values(C)){c.pago=c.faturas.filter(f=>f.pago).reduce((s,f)=>s+(Number(f.total)||0),0);c.divida=Math.max(0,c.faturas.filter(f=>!f.pago).reduce((s,f)=>s+(Number(f.aberto??f.total)||0),0)-(Number(c.nc)||0));c.faturas.sort((a,b)=>String(b.data||'').localeCompare(String(a.data||'')))}
 return C;
}
function extSyncApp(){
 const C=extContas();let mud=false;
 for(const v of S.inv||[]){const k=extFornInv(v);if(!k||!C[k]||fatPaga(v))continue;const f=C[k].faturas.find(x=>x.pago&&extMesma(x,{numero:v.number,total:Number(fatTx(v).total)||0,data:v.date}));
  if(f&&f.como&&!/app/.test(f.como)){v.pago=1;v.pagoEm=f.pagoEm||new Date().toISOString().slice(0,10);mud=true}}
 if(mud)save();
}
const extQuando=t=>{if(!t)return 'ainda não';const m=(Date.now()-t)/6e4;return m<1?'agora mesmo':m<60?`há ${Math.round(m)} min`:new Date(t).toLocaleString('pt-PT',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})};
function vExtratos(){
 if(!EXT.d&&!EXT.err)extLoad(true);else extLoad();
 const C=extContas(),L=Object.values(C),tp=L.reduce((s,c)=>s+c.pago,0),td=L.reduce((s,c)=>s+c.divida,0);
 const card=(l,v,c)=>`<div class="dash-k ${c}" style="cursor:default"><span>${l}</span><b>${eur(v)}</b></div>`;
 return `<h1>Extratos correntes</h1><p class="sub" style="margin:-6px 4px 12px">Conta corrente dos fornecedores, a partir dos emails (faturas, recibos e extratos) e das faturas da app · lido ${esc(extQuando(EXT.d&&EXT.d.ultimaLeitura))}</p>
 <section class="dash" style="margin-bottom:12px"><div class="dash-ks">${card('Pago',tp,'pos')}${card('Em dívida',td,td>0?'neg':'pos')}</div></section>
 <div class="ig-acts" style="margin-bottom:10px"><button class="btn" data-ext="atualizar" ${EXT.busy?'disabled':''}>${EXT.busy?'A ler os emails…':'Ler emails agora'}</button></div>
 ${EXT.msg?`<p class="note" role="status">${esc(EXT.msg)}</p>`:''}${EXT.err?`<p class="note">${esc(EXT.err)}</p>`:''}
 ${L.length?L.map(extForn).join(''):'<div class="grp"><div class="empty">A carregar…</div></div>'}
 <p class="note">A app lê sozinha os emails novos de 30 em 30 minutos (das 7h às 21h). A dívida de cada fornecedor são as faturas menos os recibos de pagamento (e notas de crédito) desse fornecedor. Cada fatura fica paga quando aparece num recibo, é fatura-recibo, ou quando a marca como paga. Os extratos de conta corrente aparecem só como informação.</p>`;
}
function extForn(c){
 const o=EXT.open===c.id,np=c.faturas.filter(f=>!f.pago).length;
 return `<div class="grp" style="margin-bottom:12px"><button class="row invoice-row" data-ext="open" data-id="${c.id}" aria-expanded="${o}"><div class="av">${ic('fatura')}</div><div class="rt"><b>${esc(c.nome)}</b><span>${c.faturas.length} fatura${c.faturas.length===1?'':'s'} · ${np} por pagar${c.extrato?` · extrato de ${esc(fd(c.extrato.data))}`:''}</span></div><div class="rr"><b class="${c.divida>0?'neg':'pos'}">${eur(c.divida)}</b><span>em dívida</span></div></button>
 ${o?`${kv('Pago',eur(c.pago))}${kv('Em dívida',eur(c.divida),'tot')}${c.nc?kv('Notas de crédito',eur(-c.nc)):''}
 ${c.extrato?extExtrato(c,c.extrato):''}
 ${c.faturas.length?c.faturas.map(f=>extFat(c,f)).join(''):'<div class="empty">Ainda sem faturas deste fornecedor nos emails nem na app.</div>'}
 ${c.recibos.length?`<div class="row"><div class="rt"><b>Recibos</b></div></div>${c.recibos.map(r=>`<div class="row kv"><div class="rt">${esc(r.numero||'Recibo')} · ${esc(fd(r.data))}<span>${(r.liquida||[]).map(x=>esc(x.numero)).join(', ')}</span></div><div class="rr"><b>${eur(r.total)}</b>${r.h?`<button class="link" data-ext="pdf" data-h="${r.h}">Abrir</button>`:''}</div></div>`).join('')}`:''}
 ${c.emails.length?`<button class="row" data-ext="ver" data-id="${c.id}"><div class="rt"><span>${EXT.ver[c.id]?'Esconder':'Ver'} os ${c.emails.length} emails lidos deste fornecedor</span></div></button>${EXT.ver[c.id]?c.emails.map(m=>`<div class="row kv"><div class="rt">${esc(m.assunto||'(sem assunto)')}<span>${esc(m.de)} · ${esc(new Date(m.data).toLocaleDateString('pt-PT'))} · ${{lido:'documento lido',pendente:'por ler','sem-doc':'sem documento','erro':'não foi possível ler'}[m.estado]||m.estado}${m.nota?' · '+esc(m.nota):''}</span></div></div>`).join(''):''}`:''}`:''}</div>`;
}
// Último extrato de conta corrente: só informação (não soma à dívida). Mostra as faturas que dava como pendentes e o estado de hoje.
function extExtrato(c,e){
 const P=(e.confere?e.pendentes||[]:[]).map(p=>{const f=c.faturas.find(x=>extMesma(x,{numero:p.numero,total:p.valor,data:p.data}));return f?{...p,pago:f.pago,como:f.pago?f.como:'por pagar'}:p});
 return `<div class="row kv"><div class="rt">Extrato de ${esc(fd(e.data))} (só informação)<span>Saldo que o fornecedor indicava nessa data. Não entra na dívida: a dívida é calculada pelas faturas e recibos.</span>${P.map(p=>`<span class="${p.pago?'pos':'neg'}">${esc(p.numero)}${p.valor!=null?' · '+eur(p.valor):''} · ${p.pago?'já paga'+(p.como?' ('+esc(p.como)+')':''):esc(p.como||'por pagar')}</span>`).join('')}</div><div class="rr"><b>${e.saldo==null?'—':eur(e.saldo)}</b>${e.h?`<button class="link" data-ext="pdf" data-h="${e.h}">Abrir</button>`:''}</div></div>`;
}
// Tocar na fatura abre-a: o PDF do email, o link do fornecedor (ex.: TOConline) ou a foto/dados da fatura registada na app.
function extAbreAttr(f){const v=f.app&&(S.inv||[]).find(x=>x.id===f.app);
 return f.h?`data-ext="pdf" data-h="${f.h}"`:v&&v.foto?`data-ext="foto" data-id="${esc(v.id)}"`:f.link?`data-ext="link" data-u="${esc(f.link)}"`:v?`data-ext="dados" data-id="${esc(v.id)}"`:''}
function extFat(c,f){
 const ab=extAbreAttr(f);
 return `<div class="row kv"${ab?' '+ab+' role="button" tabindex="0" style="cursor:pointer" title="Ver a fatura"':''}><div class="rt">${esc(f.numero)} · ${esc(f.data?fd(f.data):'')}<span class="${f.pago?'pos':'neg'}">${f.pago?'Paga'+(f.pagoEm?' a '+esc(fd(f.pagoEm)):''):'Por pagar'+(f.venc?' · vence a '+esc(fd(f.venc)):'')}${f.como?' · '+esc(f.como):''}</span></div><div class="rr"><b>${f.total==null?'—':eur(f.total)}</b><span style="display:flex;gap:10px;justify-content:flex-end">${ab?`<button class="link" ${ab}>Abrir</button>`:''}<button class="link" data-ext="marcar" data-f="${c.id}" data-n="${esc(f.numero)}" data-p="${f.pago?0:1}" data-app="${esc(f.app||'')}">${f.pago?'Por pagar':'Paga'}</button></span></div></div>`;
}
async function extAbrir(url){
 const w=window.open('','_blank');
 try{const r=await API(url);if(!r.ok)throw 0;const u=URL.createObjectURL(await r.blob());if(w)w.location=u;else location.href=u}catch(e){if(w)w.close();EXT.msg='Não foi possível abrir o documento.';render()}
}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-ext]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();
 const a=b.dataset.ext;
 if(a==='open'){EXT.open=EXT.open===b.dataset.id?'':b.dataset.id;render();return}
 if(a==='ver'){EXT.ver[b.dataset.id]=!EXT.ver[b.dataset.id];render();return}
 if(a==='atualizar'){extAtualizar(false);return}
 if(a==='pdf'){extAbrir('extratos/pdf/'+b.dataset.h);return}
 if(a==='foto'){extAbrir('foto/'+b.dataset.id);return}
 if(a==='link'){const u=String(b.dataset.u||'');if(u.startsWith('https://'))window.open(u,'_blank','noopener');return}
 if(a==='dados'){D={kind:'invoice',id:b.dataset.id};sheet();return}
 if(a==='marcar'){const pago=b.dataset.p==='1';
  const v=b.dataset.app&&(S.inv||[]).find(x=>x.id===b.dataset.app);if(v){if(pago){v.pago=1;v.pagoEm=new Date().toISOString().slice(0,10)}else{v.pago=0;delete v.pagoEm}save()}
  try{const r=await API('extratos/marcar',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({forn:b.dataset.f,numero:b.dataset.n,pago})});const j=await r.json();if(r.ok&&j.contas)EXT.d={...EXT.d,contas:j.contas}}catch(err){EXT.msg='Sem ligação: a marcação fica só neste dispositivo.'}
  render();return}
});

/* Separador «Faturas»: todas as faturas de fornecedores (foto, PDF ou à mão), com pesquisa e estado de pagamento.
   Cada fatura guarda pago: 1 (já paga) ou 0 (por pagar) e pagoEm (data); escolhe-se ao submeter e muda-se aqui. */
const FAT={q:'',f:'todas',forn:''};
const fatPaga=v=>v.pago===1||v.pago===true;
const fatTx=v=>(S.tx||[]).find(x=>x.id===v.tx)||{};
// Obras que também usaram material desta fatura (tirado do stock dela).
const fatOutrasObras=v=>{const sids=new Set((S.stock||[]).filter(s=>s.inv===v.id).map(s=>s.id));return S.obras.filter(o=>o.id!==v.obra&&(o.stk||[]).some(u=>sids.has(u.sid))).map(o=>o.name)};
const fatTexto=v=>norm([v.store,v.number,v.nif,v.date,fd(v.date),(S.obras.find(o=>o.id===v.obra)||{}).name,...fatOutrasObras(v),...(v.items||[]).map(i=>i.name)].join(' '));
// Fornecedor: agrupado pelo NIF (ou pelo nome, se a fatura não tiver NIF).
const fatForn=v=>{const n=String(v.nif||'').replace(/\D/g,'');return n?'n'+n:'s'+norm(v.store||'Fornecedor').trim()};
function fatFornecedores(){
 const M=new Map();
 for(const v of [...(S.inv||[])].sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')))){const k=fatForn(v);if(!M.has(k))M.set(k,v.store||'Fornecedor')}
 return [...M].sort((a,b)=>a[1].localeCompare(b[1],'pt'));
}
const fatDoForn=()=>(S.inv||[]).filter(v=>!FAT.forn||fatForn(v)===FAT.forn);
function fatLista(){
 const q=norm(FAT.q).trim().split(/\s+/).filter(Boolean);
 return fatDoForn().filter(v=>(FAT.f==='todas'||(FAT.f==='pagas')===fatPaga(v))&&(!q.length||(t=>q.every(w=>t.includes(w)))(fatTexto(v))))
  .sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
}
// «Subfaturas»: uma fatura cujo material foi dividido por várias obras mostra o gasto de cada obra (abre-se por obra).
function fatPorObra(v){
 if(typeof stkItensObra!=='function')return [];
 const ids=[v.obra,...S.obras.filter(o=>o.id!==v.obra).map(o=>o.id)],out=[];
 for(const id of ids){const L=stkItensObra(v,id);if(!L.length||id!==v.obra&&!L.some(x=>x.qty>0))continue;
  out.push({o:S.obras.find(x=>x.id===id),cb:L.reduce((a,x)=>a+x.cb,0),ct:L.reduce((a,x)=>a+x.ct,0),n:L.length})}
 return out.filter(g=>g.o);
}
function fatSub(v){
 const G=fatPorObra(v);if(G.length<2)return '';const t=fatTx(v),ab=FAT.aberta===v.id,st=Math.max(0,(t.total||0)-G.reduce((a,g)=>a+g.ct,0));
 return `<button type="button" class="link" data-fat="sub" data-id="${esc(v.id)}" style="width:100%;text-align:left;padding:6px 0 0">${ab?'▾':'▸'} Dividida por ${G.length} obras</button>${ab?`<div style="width:100%;margin-top:6px;border-left:3px solid var(--line,#ddd);padding-left:10px">${G.map(g=>`<button type="button" class="row kv" data-a="invoice" data-id="${esc(v.id)}" data-o="${esc(g.o.id)}" style="width:100%;background:none;border:0;padding:6px 0;color:inherit;font:inherit;text-align:left"><div class="rt"><b>${esc(g.o.name)}</b><span>${g.n} artigo${g.n===1?'':'s'} · ${eur(g.cb)} s/ IVA</span></div><div class="rr"><b>${eur(g.ct)}</b><span>Ver material ›</span></div></button>`).join('')}${st>0.5?`<div class="row kv" style="padding:6px 0"><div class="rt"><span>Ainda em stock</span></div><div class="rr"><b>${eur(st)}</b></div></div>`:''}</div>`:''}`;
}
function fatLinha(v){
 const t=fatTx(v),o=S.obras.find(x=>x.id===v.obra),p=fatPaga(v);
 return `<div class="row kv" style="flex-wrap:wrap"><button type="button" class="rt" data-a="invoice" data-id="${esc(v.id)}" style="text-align:left;background:none;border:0;padding:0;color:inherit;font:inherit;flex:1;min-width:0"><b>${esc(v.store||'Fornecedor')}${v.number?' · '+esc(v.number):''}</b><span>${[fd(v.date),o&&o.name,v.nif&&'NIF '+v.nif].filter(Boolean).map(esc).join(' · ')}</span></button>
  <div class="rr"><b>${eur(t.total||0)}</b><span class="${p?'pos':'neg'}">${p?'Paga'+(v.pagoEm?' a '+esc(fd(v.pagoEm)):''):'Por pagar'}</span></div>
  ${fatSub(v)}<button type="button" class="link${p?'':' pos'}" data-fat="pagar" data-id="${esc(v.id)}" style="width:100%;text-align:left;padding:6px 0 0">${p?'Marcar como não paga':'Marcar como paga'}</button></div>`;
}
const fatRes=()=>{const L=fatLista();return `<div class="grp">${L.length?L.map(fatLinha).join(''):`<div class="empty">${FAT.q?'Nenhuma fatura encontrada.':'Sem faturas.'}</div>`}</div>`};
// Painel pequeno: total pago e por pagar (c/ IVA), de todos os fornecedores ou só de um.
function fatPainel(){
 const L=fatDoForn(),soma=a=>a.reduce((t,v)=>t+(fatTx(v).total||0),0),pg=L.filter(fatPaga),np=L.filter(v=>!fatPaga(v)),vp=soma(pg),vn=soma(np),tot=vp+vn;
 const F=fatFornecedores();if(FAT.forn&&!F.some(f=>f[0]===FAT.forn))FAT.forn='';
 const n=k=>`${k} fatura${k===1?'':'s'}`,card=(k,l,v,sub,c)=>`<button class="dash-k ${c}" data-fat="f" data-id="${k}"><span>${l}</span><b>${eur(v)}</b><small>${sub}</small></button>`;
 return `<section class="dash" style="margin-bottom:12px">
 <label class="sbar" style="margin-bottom:10px"><span style="font-size:13px;color:var(--mute);font-weight:600;white-space:nowrap">Fornecedor</span><select id="fat-forn" aria-label="Fornecedor" style="flex:1;min-width:0;border:0;background:none;font:inherit;color:inherit">${[['','Todos os fornecedores'],...F].map(([k,l])=>`<option value="${esc(k)}"${k===FAT.forn?' selected':''}>${esc(l)}</option>`).join('')}</select></label>
 <div class="dash-ks">${card('pagas','Pago',vp,n(pg.length),'pos')}${card('porpagar','Por pagar',vn,n(np.length),vn>0?'neg':'pos')}</div>
 ${tot>0?`<div class="dash-f" style="grid-template-columns:1fr auto;cursor:default;padding:8px 2px 0" role="img" aria-label="${Math.round(vp/tot*100)}% pago"><i><em style="width:${vp/tot*100}%"></em></i><b style="font-size:12.5px;color:var(--mute)">${Math.round(vp/tot*100)}% pago · total ${eur(tot)}</b></div>`:''}
 </section>`;
}
function vFaturas(){
 const all=S.inv||[],por=all.filter(v=>!fatPaga(v));
 const chip=(k,l)=>`<button class="${FAT.f===k?'on':''}" data-fat="f" data-id="${k}">${l}</button>`;
 return `<h1>Faturas</h1><p class="sub" style="margin:-6px 4px 12px">${all.length} fatura${all.length===1?'':'s'} de fornecedores · ${por.length} por pagar</p>
 ${fatPainel()}
 <div class="sbar">${ic('search')}<input id="fat-q" value="${esc(FAT.q)}" aria-label="Pesquisar faturas" placeholder="Fornecedor, n.º da fatura, NIF, obra ou artigo" autocomplete="off"></div>
 <div class="chips">${chip('todas','Todas')}${chip('porpagar','Por pagar')}${chip('pagas','Pagas')}</div>
 <div id="fat-res">${fatRes()}</div>`;
}
function fatMarcar(id){
 const v=(S.inv||[]).find(x=>x.id===id);if(!v)return;
 if(fatPaga(v)){v.pago=0;delete v.pagoEm}else{v.pago=1;v.pagoEm=new Date().toISOString().slice(0,10)}
 save();
}
// Escolha na folha «Confirmar fatura».
const fatPagoEscolha=d=>`<h2 style="margin-top:14px">Pagamento</h2><div class="seg">${[[1,'Já paga'],[0,'Não paga']].map(([k,l])=>`<button type="button" class="${d.pago===k?'on':''}" data-fat="sheet" data-id="${k}">${l}</button>`).join('')}</div>`;
const fatEstado=v=>`${kv('Pagamento',fatPaga(v)?'Paga'+(v.pagoEm?' a '+esc(fd(v.pagoEm)):''):'Por pagar')}`;
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-fat]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();
 const a=b.dataset.fat;
 if(a==='f'){FAT.f=b.classList.contains('dash-k')&&FAT.f===b.dataset.id?'todas':b.dataset.id;render()}
 else if(a==='pagar'){fatMarcar(b.dataset.id);if(D?.kind==='invoice')sheet();render()}
 else if(a==='sheet'&&D?.kind==='inv'){D.pago=+b.dataset.id;sheet()}
 else if(a==='sub'){FAT.aberta=FAT.aberta===b.dataset.id?'':b.dataset.id;const r=document.querySelector('#fat-res');if(r)r.innerHTML=fatRes();else render()}
});
document.addEventListener('change',e=>{if(e.target.id!=='fat-forn')return;FAT.forn=e.target.value;render()});
document.addEventListener('input',e=>{if(e.target.id!=='fat-q')return;FAT.q=e.target.value;const r=document.querySelector('#fat-res');if(r)r.innerHTML=fatRes()});

// Ao abrir a app: faturas ainda sem estado de pagamento (as gravadas antes desta opção) → janela para escolher.
const fatPendentes=()=>(S.inv||[]).filter(v=>v.pago!==0&&v.pago!==1&&v.pago!==true).sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
function fatPerguntar(){
 if(FAT.adiado||D||(typeof SESS==='function'&&!SESS())||!fatPendentes().length)return;
 D={kind:'fatpend'};sheet();
}
function fatPendSheet(){
 const L=fatPendentes();
 return `<div class="grab"></div><h3>Faturas por confirmar (${L.length})</h3><p class="note">Estas faturas foram gravadas antes de a app perguntar o pagamento. Indique se já pagou ao fornecedor.</p>
 <div class="grp">${L.map(v=>{const t=fatTx(v),o=S.obras.find(x=>x.id===v.obra);return `<div class="row kv" style="flex-wrap:wrap"><div class="rt"><b>${esc(v.store||'Fornecedor')}${v.number?' · '+esc(v.number):''}</b><span>${[fd(v.date),o&&o.name].filter(Boolean).map(esc).join(' · ')}</span></div><div class="rr"><b>${eur(t.total||0)}</b></div>
  <div class="seg" style="width:100%;margin-top:6px"><button type="button" data-fat="pend" data-id="${esc(v.id)}" data-v="1">Já paga</button><button type="button" data-fat="pend" data-id="${esc(v.id)}" data-v="0">Não paga</button></div></div>`}).join('')}</div>
 <button class="btn alt" data-fat="pend-todas">Marcar todas como pagas</button><button class="btn alt" data-fat="adiar">Mais tarde</button>`;
}
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-fat]');if(!b||D?.kind!=='fatpend')return;
 const a=b.dataset.fat;
 if(a==='pend'){const v=(S.inv||[]).find(x=>x.id===b.dataset.id);if(v)v.pago=+b.dataset.v}
 else if(a==='pend-todas'){for(const v of fatPendentes())v.pago=1}
 else if(a==='adiar'){FAT.adiado=true;D=null;sheet();return}
 else return;
 save();if(!fatPendentes().length)D=null;sheet();render();
},true);

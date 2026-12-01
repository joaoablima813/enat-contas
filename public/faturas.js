/* Separador «Faturas»: todas as faturas de fornecedores (foto, PDF ou à mão), com pesquisa e estado de pagamento.
   Cada fatura guarda pago: 1 (já paga) ou 0 (por pagar) e pagoEm (data); escolhe-se ao submeter e muda-se aqui. */
const FAT={q:'',f:'todas'};
const fatPaga=v=>v.pago===1||v.pago===true;
const fatTx=v=>(S.tx||[]).find(x=>x.id===v.tx)||{};
const fatTexto=v=>norm([v.store,v.number,v.nif,v.date,fd(v.date),(S.obras.find(o=>o.id===v.obra)||{}).name,...(v.items||[]).map(i=>i.name)].join(' '));
function fatLista(){
 const q=norm(FAT.q).trim().split(/\s+/).filter(Boolean);
 return (S.inv||[]).filter(v=>(FAT.f==='todas'||(FAT.f==='pagas')===fatPaga(v))&&(!q.length||(t=>q.every(w=>t.includes(w)))(fatTexto(v))))
  .sort((a,b)=>String(b.date||'').localeCompare(String(a.date||'')));
}
function fatLinha(v){
 const t=fatTx(v),o=S.obras.find(x=>x.id===v.obra),p=fatPaga(v);
 return `<div class="row kv" style="flex-wrap:wrap"><button type="button" class="rt" data-a="invoice" data-id="${esc(v.id)}" style="text-align:left;background:none;border:0;padding:0;color:inherit;font:inherit;flex:1;min-width:0"><b>${esc(v.store||'Fornecedor')}${v.number?' · '+esc(v.number):''}</b><span>${[fd(v.date),o&&o.name,v.nif&&'NIF '+v.nif].filter(Boolean).map(esc).join(' · ')}</span></button>
  <div class="rr"><b>${eur(t.total||0)}</b><span class="${p?'pos':'neg'}">${p?'Paga'+(v.pagoEm?' a '+esc(fd(v.pagoEm)):''):'Por pagar'}</span></div>
  <button type="button" class="link${p?'':' pos'}" data-fat="pagar" data-id="${esc(v.id)}" style="width:100%;text-align:left;padding:6px 0 0">${p?'Marcar como não paga':'Marcar como paga'}</button></div>`;
}
const fatRes=()=>{const L=fatLista();return `<div class="grp">${L.length?L.map(fatLinha).join(''):`<div class="empty">${FAT.q?'Nenhuma fatura encontrada.':'Sem faturas.'}</div>`}</div>`};
function vFaturas(){
 const all=S.inv||[],por=all.filter(v=>!fatPaga(v)),soma=por.reduce((a,v)=>a+(fatTx(v).total||0),0);
 const chip=(k,l)=>`<button class="${FAT.f===k?'on':''}" data-fat="f" data-id="${k}">${l}</button>`;
 return `<h1>Faturas</h1><p class="sub" style="margin:-6px 4px 12px">${all.length} fatura${all.length===1?'':'s'} de fornecedores · por pagar: ${por.length} (${eur(soma)} c/ IVA)</p>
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
 if(a==='f'){FAT.f=b.dataset.id;render()}
 else if(a==='pagar'){fatMarcar(b.dataset.id);if(D?.kind==='invoice')sheet();render()}
 else if(a==='sheet'&&D?.kind==='inv'){D.pago=+b.dataset.id;sheet()}
});
document.addEventListener('input',e=>{if(e.target.id!=='fat-q')return;FAT.q=e.target.value;const r=document.querySelector('#fat-res');if(r)r.innerHTML=fatRes()});

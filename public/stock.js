// Material das faturas: ao guardar uma fatura numa obra escolhe-se o que foi gasto nessa obra (e, no tubo e no cabo,
// quantos metros). O que não foi gasto fica em stock, com o custo por metro/unidade, e pode ser usado noutra obra.
// O IVA e o total da fatura (contabilista, relatórios da empresa) continuam a contar a fatura inteira;
// só o custo da obra (materiais, lucro, margem) usa a parte gasta: tx.cb (custo s/ IVA atribuído à obra) + obra.stk.
const STK_MCAT=new Set(['Cablagem','Cobre','Tubagem']);
const stkR=n=>Math.round(Number(n||0)*1000)/1000;
const stkN=n=>String(stkR(n)).replace('.',',');
const stkNum=v=>{const n=Number(String(v??'').trim().replace(/\s/g,'').replace(',','.'));return Number.isFinite(n)?n:null};
const stkIsM=u=>/^(m|ml|mt|mts|metros?)\.?$/i.test(String(u||'').trim());
// Metros totais da linha: o valor lido pela IA, a unidade "m" ou o comprimento escrito na descrição (ex.: «rolo 50m»,
// «calha 40x25 2m» × 10 barras = 20 m). Sem comprimento escrito e com preço baixo por unidade (≤ 15 €), a quantidade
// da fatura já são os metros (cabo ou calha vendidos ao metro, ex.: 100 × 1,26 €).
function stkMetros(i){
 const ai=stkNum(i.meters);if(ai&&ai>0)return ai;
 if(stkIsM(i.unit))return i.qty;
 const m=String(i.name||'').match(/(\d+(?:[.,]\d+)?)\s*(?:m|mt|mts|metros?)\b(?!m)/i);
 const per=m?stkNum(m[1]):null;if(per&&per>0&&per<=2000)return stkR(per*i.qty);
 const pu=+i.unit_price;
 if(i.qty>0&&pu>0&&pu<=15&&!/^(rl|rolo|bob|cx|caixa|emb)/i.test(String(i.unit||'').trim()))return i.qty;
 return null;
}
// Tubo, cabo, fio e calha contam-se em metros (pela categoria ou pelo nome, porque a calha é «Material elétrico»).
const STK_MNOME=/^\W*(?:mini[- ]?)?(?:calhas?|cabos?|fios?|tubos?|corrugados?|mangueiras?)\b/i;
const stkEhMetro=i=>i.man?stkIsM(i.unit):stkIsM(i.unit)||STK_MCAT.has(i.cat)||stkNum(i.meters)>0||STK_MNOME.test(String(i.name||''));
// Prepara as linhas lidas: tudo marcado e tudo gasto, que é o caso mais comum.
function stkPrep(items){
 for(const i of items){i.on=true;if(stkEhMetro(i)){i.m=stkMetros(i);i.use=i.m}else i.use=i.qty}
 return items;
}
const stkTotal=i=>stkEhMetro(i)?(i.m>0?i.m:(i.m===undefined?stkMetros(i):null)):i.qty;
// O que fica em stock desta linha (texto), atualizado enquanto se escrevem os metros gastos.
function stkResto(i){
 if(i.on===false)return '';const t=stkTotal(i);if(!t)return stkEhMetro(i)?'<span class="neg">Indique os metros na fatura para fazer as contas.</span>':'';
 const u=stkNum(i.use),un=stkEhMetro(i)?'m':(i.unit||'un');if(u===null)return '';
 if(u>t+0.0005)return `<span class="neg">Gastou mais do que tem a fatura (${stkN(t)} ${esc(un)}).</span>`;
 const r=stkR(t-u),cu=(+i.total||0)/t;
 return `<span>Nesta obra: ${stkN(u)} ${esc(un)} · ${eur(u*cu)} s/ IVA${r>0.0005?` · fica em stock ${stkN(r)} ${esc(un)} (${eur(r*cu)})`:''}</span>`;
}
function stkRestoRefresh(n){const e=document.querySelector(`[data-stk-resto="${n}"]`);if(e&&D?.items?.[n])e.innerHTML=stkResto(D.items[n])}
// Parte da linha gasta nesta obra (0 a 1). Sem metros conhecidos, conta a linha inteira.
function stkFrac(i){
 if(i.on===false)return 0;const t=stkTotal(i),u=stkNum(i.use);
 if(!t||u===null)return 1;return Math.min(1,Math.max(0,u/t));
}
// Reparte a fatura: custo s/ IVA da obra e o que fica em stock. ratio ajusta portes, arredondamentos e totais corrigidos à mão.
// O custo c/ IVA (ct) usa o IVA de cada linha e acerta pelo total c/ IVA da fatura, por isso serve tanto para faturas
// com preços s/ IVA como para as que mostram o valor da linha já com IVA (o ratio leva tudo aos totais confirmados).
const stkIvr=i=>{const v=Number(i?.vat);return i?.vat!=null&&Number.isFinite(v)&&v>=0&&v<=30?v:(S.vat??23)};
function stkSplit(d,base,total){
 const items=d.items||[],sum=items.reduce((a,i)=>a+(+i.total||0),0),T=+total>0?+total:null;
 if(!items.length||sum<=0)return{cb:base,ct:T??base,stock:[]};
 const ratio=base/sum,sumT=items.reduce((a,i)=>a+(+i.total||0)*ratio*(1+stkIvr(i)/100),0),rt=T&&sumT>0?T/sumT:1;
 let cb=0,ct=0;const stock=[];
 for(const i of items){
  const f=stkFrac(i),val=(+i.total||0)*ratio,ivr=stkIvr(i);cb+=val*f;ct+=val*f*(1+ivr/100)*rt;
  if(f<1&&val>0.004){const t=stkTotal(i)||i.qty||1,m=stkEhMetro(i)&&i.m>0;
   stock.push({name:i.name,unit:m?'m':(i.unit||'un'),cat:i.cat,qty:stkR(t*(1-f)),qty0:stkR(t*(1-f)),cu:val/t,ivr:Math.round(((1+ivr/100)*rt-1)*10000)/100})}
 }
 return{cb:Math.round(cb*100)/100,ct:Math.round(ct*100)/100,stock};
}
const stkVal=d=>{if(d.dup)return stkDupVal(d);const b=num(d.base),r=stkSplit(d,b,num(d.total));return{cb:r.cb,ct:r.ct,st:b-r.cb}};
// Quadro de artigos na folha «Confirmar fatura».
function stkInvRows(d){
 if(d.dup)return stkDupNota(d)+stkDupRows(d);
 if(!d.items.length)return '<div class="grp"><div class="empty">Nenhum artigo lido. O total da fatura conta todo para a obra.</div></div>';
 const v=stkVal(d);
 return `<p class="note" style="margin:-4px 6px 10px">Marque o que foi gasto nesta obra. No tubo e no cabo indique os metros gastos. O que não for gasto fica em stock para usar noutra obra.</p><div class="grp">${d.items.map((i,n)=>{
  const m=stkEhMetro(i),on=i.on!==false,t=stkTotal(i);
  return `<div class="row kv stk-it${on?'':' off'}" style="flex-wrap:wrap"><label class="mat-chk"><input type="checkbox" data-stk-on="${n}" ${on?'checked':''} aria-label="Gasto nesta obra"></label><div class="rt"><b>${esc(i.name)}</b><span>${i.qty} ${esc(i.unit)} × ${eur(i.unit_price)} s/ IVA${m&&t?' · '+stkN(t)+' m · '+eur((+i.total||0)/t)+'/m':''}</span><span data-stk-resto="${n}">${stkResto(i)}</span>${hasDisc(i)?`<span class="was">Sem desconto <s>${eur(i.list_price)}</s> · −${esc(r2(i.discount))}%</span>`:''}</div><div class="rr"><b>${eur(i.total)}</b></div>
  ${on?`<div class="eq-g2" style="width:100%;margin-top:6px">${m?`<label class="q-field"><span>Metros gastos nesta obra</span><input data-stk-use="${n}" inputmode="decimal" value="${esc(i.use==null?'':stkN(i.use))}" placeholder="${t?stkN(t):'Ex.: 20'}"></label><label class="q-field"><span>Metros na fatura</span><input data-stk-m="${n}" inputmode="decimal" value="${esc(i.m?stkN(i.m):'')}" placeholder="Ex.: 50"></label>`:(i.qty>1?`<label class="q-field"><span>Quantidade gasta (de ${stkN(i.qty)} ${esc(i.unit)})</span><input data-stk-use="${n}" inputmode="decimal" value="${esc(i.use==null?'':stkN(i.use))}"></label>`:'')}</div>`:''}
  <select data-i="${n}" style="width:100%;margin-top:6px;border:0;background:var(--chip);border-radius:9px;padding:8px">${opt(CATS.map(c=>[c,c]),i.cat)}</select></div>`}).join('')}</div>
 <div class="grp" id="stk-sum">${stkSumHtml(v)}</div>`;
}
// Linhas da fatura repetida: o que ainda há em stock de cada artigo.
function stkDupRows(d){
 const v=(S.inv||[]).find(x=>x.id===d.dup);
 return `<div class="grp">${d.items.map((i,n)=>{const on=i.on!==false,L=v?stkDoItem(v,i):[],disp=v?stkDispItem(v,i):0,u=L[0]?.unit||(stkEhMetro(i)?'m':i.unit);
  return `<div class="row kv stk-it${on?'':' off'}" style="flex-wrap:wrap"><label class="mat-chk"><input type="checkbox" data-stk-on="${n}" ${on?'checked':''} ${disp>0?'':'disabled'} aria-label="Gasto nesta obra"></label><div class="rt"><b>${esc(i.name)}</b><span>${disp>0?`Disponível: ${stkN(disp)} ${esc(u)} · ${eur(L[0].cu)}/${esc(u)} s/ IVA`:'Já não há disponível'}</span></div>
  ${on?`<label class="q-field" style="width:100%;margin-top:6px"><span>${u==='m'?'Metros gastos nesta obra':'Quantidade gasta nesta obra'}</span><input data-stk-use="${n}" inputmode="decimal" value="${esc(i.use==null?'':stkN(i.use))}"></label>`:''}</div>`}).join('')}</div>
 <div class="grp" id="stk-sum">${stkSumHtml(stkVal(d))}</div>`;
}
const stkSumHtml=v=>kv('Custo para esta obra s/ IVA',eur(v.cb),'tot')+kv('Custo para esta obra c/ IVA',eur(v.ct))+(v.dup?(v.falta?`<div class="row"><div class="rt"><span class="neg">${esc(v.falta)}</span></div></div>`:''):kv('Fica em stock s/ IVA',eur(Math.max(0,v.st))));
function stkSumRefresh(){const e=document.querySelector('#stk-sum');if(e&&D?.kind==='inv')e.innerHTML=stkSumHtml(stkVal(D))}
// Guardar: custo da obra na tx e sobras no stock (S.stock), ligadas à fatura.
function stkGuardar(d,tx,iid){
 const r=stkSplit(d,tx.base,tx.total);
 if(Math.abs(r.cb-tx.base)>0.004){tx.cb=r.cb;tx.ct=r.ct}
 S.stock=S.stock||[];
 for(const s of r.stock)S.stock.push({id:uid(),inv:iid,from:d.obra,store:tx.desc,date:d.date,...s});
}
// Ao apagar uma fatura sai do stock o que ainda sobrava dela.
function stkApagarFatura(iids){const set=new Set(iids);S.stock=(S.stock||[]).filter(s=>!set.has(s.inv))}
// Ao apagar uma obra, o material do stock que ela usou volta ao stock.
function stkDevolverObra(o){for(const u of o?.stk||[]){const s=(S.stock||[]).find(x=>x.id===u.sid);if(s)s.qty=stkR(s.qty+u.qty)}}
const stkCusto=o=>(o.stk||[]).reduce((a,u)=>a+u.qty*u.cu,0);
// Mesmo material com IVA (o que a obra pagou por ele). Stock antigo sem taxa usa a taxa da fatura de origem.
function stkTaxa(u){
 if(u&&u.ivr!=null&&u.ivr!==''&&Number.isFinite(+u.ivr))return +u.ivr;
 const s=(S.stock||[]).find(x=>x.id===u?.sid)||u||{},v=(S.inv||[]).find(x=>x.id===s.inv),t=v&&(S.tx||[]).find(x=>x.id===v.tx);
 return t&&t.base>0?(t.total/t.base-1)*100:(S.vat??23);
}
const stkCustoT=o=>(o.stk||[]).reduce((a,u)=>a+u.qty*u.cu*(1+stkTaxa(u)/100),0);
const stkDisp=()=>(S.stock||[]).filter(s=>s.qty>0.0005);
const stkLinha=s=>`${stkN(s.qty)} ${esc(s.unit)} · ${eur(s.cu)}/${esc(s.unit)} s/ IVA`;
// Obra → Material: o que veio do stock e botão para usar mais.
function stkObraSection(o){
 const L=o.stk||[],n=stkDisp().length;
 return `<h2>Material do stock${L.length?' · '+eur(stkCusto(o))+' s/ IVA':''}</h2><div class="grp">${L.length?L.map(u=>`<div class="row kv"><div class="rt"><b>${esc(u.name)}</b><span>${stkN(u.qty)} ${esc(u.unit)} · ${esc(fd(u.date))}</span><button type="button" class="link neg" data-stk="devolver" data-o="${esc(o.id)}" data-id="${esc(u.id)}" style="padding:4px 0;text-align:left">Devolver ao stock</button></div><div class="rr"><b>${eur(u.qty*u.cu)}</b></div></div>`).join(''):`<div class="empty">${n?'Ainda não usou material do stock nesta obra.':'Sem material em stock. O que sobra das faturas (ex.: metros de tubo) aparece aqui.'}</div>`}</div>
 ${n?`<button type="button" class="btn alt" data-stk="usar" data-o="${esc(o.id)}">Usar material do stock (${n})</button>`:''}`;
}
// Folha para escolher o material do stock gasto numa obra.
function stkSheet(d){
 const L=stkDisp(),o=S.obras.find(x=>x.id===d.obra),G=new Map();
 // Agrupado por fatura (a mais recente primeiro): abre-se a fatura e escolhe-se o material a debitar nesta obra.
 for(const s of L){const k=s.inv||'_'+(s.store||'');if(!G.has(k))G.set(k,[]);G.get(k).push(s)}
 const grupos=[...G.values()].sort((a,b)=>String(b[0].date||'').localeCompare(String(a[0].date||'')));
 const item=s=>`<div class="row kv" style="flex-wrap:wrap"><div class="rt"><b>${esc(s.name)}</b><span>Em stock: ${stkLinha(s)}</span></div><label class="q-field" style="width:100%;margin-top:6px"><span>${s.unit==='m'?`Metros gastos (máx. ${stkN(s.qty)})`:`Quantidade gasta (máx. ${stkN(s.qty)})`}</span><input data-stk-q="${esc(s.id)}" inputmode="decimal" value="${esc(d.q[s.id]??'')}" placeholder="0"></label></div>`;
 const grupo=(g,n)=>{const v=(S.inv||[]).find(x=>x.id===g[0].inv),tot=g.reduce((a,s)=>a+s.qty*s.cu,0),cab=[v?.number,g[0].date&&fd(g[0].date)].filter(Boolean).map(esc).join(' · ');
  return `<details class="grp"${n===0||g.some(s=>d.q[s.id])?' open':''}><summary class="row kv" style="cursor:pointer"><div class="rt"><b>${esc(g[0].store||'Sem fatura')}</b><span>${cab}${cab?' · ':''}${g.length} artigo${g.length>1?'s':''} em stock</span></div><div class="rr"><b>${eur(tot)}</b><span>s/ IVA</span></div></summary>${g.map(item).join('')}</details>`};
 return `<div class="grab"></div><h3>Usar material do stock</h3><p class="note" style="margin:-6px 4px 12px">Obra: ${esc(o?.name||'')}. Abra a fatura e indique quanto gastou de cada artigo nesta obra. O resto continua em stock.</p>${L.length?grupos.map(grupo).join(''):'<div class="grp"><div class="empty">Sem material em stock.</div></div>'}
 <button class="btn" data-stk="gravar">Adicionar à obra</button><button class="btn alt" data-a="close">Cancelar</button>`;
}
// Vista geral do stock (Início → Material).
function stkGeral(){
 const L=stkDisp(),tot=L.reduce((a,s)=>a+s.qty*s.cu,0);
 return `<h2>Stock${L.length?' · '+eur(tot)+' s/ IVA':''}</h2><div class="grp">${L.length?L.map(s=>`<div class="row kv"><div class="rt"><b>${esc(s.name)}</b><span>${stkLinha(s)}</span><span>${esc(s.store||'')}${s.date?' · '+esc(fd(s.date)):''}</span><button type="button" class="link neg" data-stk="tirar" data-id="${esc(s.id)}" style="padding:4px 0;text-align:left">Retirar do stock</button></div><div class="rr"><b>${eur(s.qty*s.cu)}</b></div></div>`).join(''):'<div class="empty">Sem material em stock. Ao guardar uma fatura numa obra, o que não for gasto fica aqui.</div>'}</div>`;
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('[data-stk]');if(!b)return;const a=b.dataset.stk;
 if(a==='usar'){D={kind:'stk',obra:b.dataset.o,q:{}};sheet();return}
 if(a==='gravar'){
  const o=S.obras.find(x=>x.id===D?.obra);if(!o)return;const hoje=new Date().toISOString().slice(0,10),add=[];
  for(const [sid,v] of Object.entries(D.q)){const q=stkNum(v);if(!q)continue;const s=(S.stock||[]).find(x=>x.id===sid);if(!s)continue;
   if(q<0||q>s.qty+0.0005){alert(`«${s.name}»: só há ${stkN(s.qty)} ${s.unit} em stock.`);return}add.push([s,q])}
  if(!add.length){alert('Indique a quantidade gasta de pelo menos um artigo.');return}
  for(const [s,q] of add){s.qty=stkR(s.qty-q);o.stk=[...(o.stk||[]),{id:uid(),sid:s.id,name:s.name,unit:s.unit,cat:s.cat,qty:q,cu:s.cu,ivr:stkTaxa(s),date:hoje}]}
  save();D=null;sheet();render();return;
 }
 if(a==='devolver'){const o=S.obras.find(x=>x.id===b.dataset.o),u=(o?.stk||[]).find(x=>x.id===b.dataset.id);if(!u||!confirm(`Devolver ${stkN(u.qty)} ${u.unit} de «${u.name}» ao stock?`))return;
  stkDevolverObra({stk:[u]});if(!(S.stock||[]).some(x=>x.id===u.sid))(S.stock=S.stock||[]).push({id:u.sid,name:u.name,unit:u.unit,cat:u.cat,qty:u.qty,qty0:u.qty,cu:u.cu,store:'Devolvido de '+o.name,date:u.date});
  o.stk=o.stk.filter(x=>x!==u);save();render();return}
 if(a==='tirar'){const s=(S.stock||[]).find(x=>x.id===b.dataset.id);if(!s||!confirm(`Retirar «${s.name}» do stock (gasto, perdido ou já não existe)?`))return;s.qty=0;save();render();return}
});
document.addEventListener('input',ev=>{
 const t=ev.target,ds=t.dataset||{};
 if(ds.stkQ!==undefined&&D?.kind==='stk'){D.q[ds.stkQ]=t.value;return}
 if(D?.kind!=='inv')return;
 if(ds.stkUse!==undefined){D.items[+ds.stkUse].use=stkNum(t.value);stkRestoRefresh(+ds.stkUse);stkSumRefresh()}
 else if(ds.stkM!==undefined){const i=D.items[+ds.stkM];const m=stkNum(t.value);const was=i.m;i.m=m>0?m:null;if(i.use==null||i.use===was){i.use=i.m;const u=document.querySelector(`[data-stk-use="${ds.stkM}"]`);if(u)u.value=i.m==null?'':stkN(i.m)}stkRestoRefresh(+ds.stkM);stkSumRefresh()}
});
document.addEventListener('change',ev=>{
 const t=ev.target;if(t.dataset?.stkOn===undefined||D?.kind!=='inv')return;
 D.items[+t.dataset.stkOn].on=t.checked;sheet();
});

// ---------- A mesma fatura noutra obra ----------
// Uma fatura (mesmo NIF ou fornecedor e mesmo n.º) só se grava uma vez. Se voltar a ser anexada noutra obra, não conta de
// novo: o material marcado sai do stock que essa fatura deixou e entra na obra pelo custo da fatura original.
const stkNumFat=s=>norm(String(s||'')).replace(/[^a-z0-9]/g,'');
const stkNifDe=s=>String(s||'').replace(/\D/g,'');
function stkDupDe(d){
 const n=stkNumFat(d.number);if(!n||d.manual)return null;const nif=stkNifDe(d.nif),st=norm(String(d.store||'')).trim();
 return (S.inv||[]).find(v=>v.id!==d.iid&&stkNumFat(v.number)===n&&(nif?stkNifDe(v.nif)===nif:!!st&&norm(String(v.store||'')).trim()===st))||null;
}
const stkNomeK=s=>norm(String(s||'')).replace(/[^a-z0-9]+/g,' ').trim();
// Stock que a fatura original deixou para esta linha (pelo nome do artigo).
const stkDoItem=(v,i)=>(S.stock||[]).filter(s=>s.inv===v.id&&stkNomeK(s.name)===stkNomeK(i.name));
const stkDispItem=(v,i)=>stkDoItem(v,i).reduce((a,s)=>a+Math.max(0,s.qty),0);
// Quantidade gasta na unidade do stock (metros no tubo/cabo, unidades no resto).
const stkQtdUso=(i,s)=>{const u=stkNum(i.use);if(u!=null)return u;return s?.unit==='m'?stkTotal(i):i.qty};
function stkDupVal(d){
 const v=(S.inv||[]).find(x=>x.id===d.dup);let cb=0,ct=0,falta='';
 if(v)for(const i of d.items){if(i.on===false)continue;const L=stkDoItem(v,i),disp=stkDispItem(v,i),q=stkQtdUso(i,L[0]);if(!(q>0))continue;
  if(q>disp+0.0005&&!falta)falta=disp>0?`«${i.name}»: só há ${stkN(disp)} ${L[0]?.unit||''} disponíveis desta fatura.`:`«${i.name}»: já não há disponível nesta fatura.`;
  const s=L[0];if(s){const x=Math.min(q,disp)*s.cu;cb+=x;ct+=x*(1+stkTaxa(s)/100)}}
 return{cb:Math.round(cb*100)/100,ct:Math.round(ct*100)/100,st:0,dup:true,falta};
}
// Prepara a folha quando a fatura já existe: nada marcado, para escolher só o gasto nesta obra.
function stkDupPrep(d){
 const v=stkDupDe(d);d.dup=v?v.id:null;if(!v)return;
 for(const i of d.items){i.on=false;const disp=stkDispItem(v,i);i.use=disp>0?disp:0}
}
function stkDupNota(d){
 const v=(S.inv||[]).find(x=>x.id===d.dup);if(!v)return '';const o=S.obras.find(x=>x.id===v.obra);
 return `<div class="grp"><div class="row"><div class="rt"><b>Esta fatura já está gravada</b><span>Não volta a contar. Marque só o material gasto nesta obra.</span></div></div></div>`;
}
// Guarda na obra o material escolhido de uma fatura repetida. Devolve false se faltar stock ou nada estiver marcado.
function stkUsarDup(d){
 const v=(S.inv||[]).find(x=>x.id===d.dup),o=S.obras.find(x=>x.id===d.obra);if(!v||!o)return false;
 const r=stkDupVal(d);if(r.falta){alert(r.falta);return false}
 const hoje=new Date().toISOString().slice(0,10),add=[];
 for(const i of d.items){if(i.on===false)continue;let q=stkQtdUso(i,stkDoItem(v,i)[0]);if(!(q>0))continue;
  for(const s of stkDoItem(v,i)){if(q<=0.0005)break;const t=Math.min(q,s.qty);if(t<=0)continue;add.push([s,t]);q-=t}}
 if(!add.length){alert('Marque o material desta fatura que gastou nesta obra.');return false}
 for(const [s,q] of add){s.qty=stkR(s.qty-q);o.stk=[...(o.stk||[]),{id:uid(),sid:s.id,name:s.name,unit:s.unit,cat:s.cat,qty:stkR(q),cu:s.cu,ivr:stkTaxa(s),date:hoje,fat:v.number||''}]}
 return true;
}

// Faturas gravadas noutra obra de onde esta obra tirou material: aparecem nas faturas desta obra com a parte gasta.
function stkFatObra(o){
 const m=new Map();
 for(const u of o.stk||[]){const st=(S.stock||[]).find(x=>x.id===u.sid),v=st&&(S.inv||[]).find(x=>x.id===st.inv);if(!v||v.obra===o.id)continue;
  const g=m.get(v.id)||{v,cb:0,ct:0,n:0};const x=u.qty*u.cu;g.cb+=x;g.ct+=x*(1+stkTaxa(u)/100);g.n++;m.set(v.id,g)}
 return [...m.values()].sort((a,b)=>String(b.v.date||'').localeCompare(String(a.v.date||'')));
}
function stkFatObraRow(g,ob){
 const v=g.v;
 return `<button class="row invoice-row" data-a="invoice" data-id="${esc(v.id)}" data-o="${esc(ob||'')}"><div class="av">${ic('fatura')}</div><div class="rt"><b>${esc(v.store)}</b><span>${[v.number,fd(v.date),v.nif&&'NIF '+v.nif].filter(Boolean).map(esc).join(' · ')}</span></div><div class="rr"><b>${eur(g.ct)}</b><span>Material gasto nesta obra ›</span></div></button>`;
}
// Material desta fatura gasto numa obra: na obra da fatura são as linhas marcadas; noutra obra é o que tirou do stock dela.
function stkItensObra(v,ob){
 const tx=(S.tx||[]).find(x=>x.id===v.tx)||{},L=[];
 if(v.obra===ob){
  const items=v.items||[],sum=items.reduce((a,i)=>a+(+i.total||0),0);
  if(!items.length||sum<=0)return [{name:'Fatura',qty:1,unit:'',cb:tx.cb??tx.base??0,ct:fatCt(tx)}];
  const ratio=(tx.base||0)/sum,sumT=items.reduce((a,i)=>a+(+i.total||0)*ratio*(1+stkIvr(i)/100),0),rt=tx.total>0&&sumT>0?tx.total/sumT:1;
  for(const i of items){const f=stkFrac(i);if(f<=0)continue;const val=(+i.total||0)*ratio*f,t=stkTotal(i)||i.qty;
   L.push({name:i.name,qty:stkR(t*f),unit:stkEhMetro(i)&&i.m>0?'m':i.unit,cb:val,ct:val*(1+stkIvr(i)/100)*rt})}
 }else{
  const o=S.obras.find(x=>x.id===ob),sids=new Set((S.stock||[]).filter(s=>s.inv===v.id).map(s=>s.id));
  for(const u of o?.stk||[])if(sids.has(u.sid)){const x=u.qty*u.cu;L.push({name:u.name,qty:u.qty,unit:u.unit,cb:x,ct:x*(1+stkTaxa(u)/100)})}
 }
 return L;
}
// Fatura vista dentro de uma obra: só os produtos gastos nessa obra.
function stkFatDetalheObra(v,ob){
 const L=stkItensObra(v,ob),cb=L.reduce((a,x)=>a+x.cb,0),ct=L.reduce((a,x)=>a+x.ct,0),o=S.obras.find(x=>x.id===ob);
 return `<div class="grab"></div><h3>${esc(v.store||'Fatura')}</h3><div class="grp invoice-items">${kv('N.º da fatura',esc(v.number||'Não indicado'))}${kv('Data',esc(fd(v.date)))}${v.nif?kv('NIF',esc(v.nif)):''}${typeof fatEstado==='function'&&v.obra===ob?fatEstado(v):''}</div>
 <h2>Material gasto${o?' na obra '+esc(o.name):''} (${L.length})</h2><div class="grp invoice-items">${L.length?L.map(x=>`<div class="row kv"><div class="rt"><b>${esc(x.name)}</b><span>${stkN(x.qty)} ${esc(x.unit||'un')}</span></div><div class="rr"><b>${eur(x.cb)}</b><span>${eur(x.ct)} c/ IVA</span></div></div>`).join(''):'<div class="empty">Nenhum material desta fatura nesta obra.</div>'}</div>
 <div class="grp">${kv('Gasto nesta obra s/ IVA',eur(cb))}${kv('Gasto nesta obra c/ IVA',eur(ct),'tot')}</div>
 ${v.obra===ob&&(v.items||[]).length?`<button class="btn" data-a="stkedit" data-id="${esc(v.id)}">Alterar material gasto nesta obra</button>`:''}${v.foto?`<button class="btn alt" data-a="foto" data-id="${esc(v.id)}">${ic('cam')}Ver foto ou PDF da fatura</button>`:''}<button class="btn alt" data-a="close">Fechar</button>`;
}

// ---------- Alterar o material gasto de uma fatura já gravada ----------
// Mostra, em cada artigo da fatura, quanto ficou na obra da fatura, quanto foi para outras obras e quanto está em stock.
function stkOutras(v,i){
 const sids=new Set(stkDoItem(v,i).map(s=>s.id)),m={};
 for(const o of S.obras)for(const u of o.stk||[])if(sids.has(u.sid))m[o.name]=(m[o.name]||0)+u.qty;
 return m;
}
function stkUsoLinha(v,i){
 const t=stkTotal(i)||i.qty,u=i.on===false?0:(stkNum(i.use)??t),un=stkEhMetro(i)&&i.m>0?'m':i.unit,o=S.obras.find(x=>x.id===v.obra);
 const out=Object.entries(stkOutras(v,i)).map(([n,q])=>`${stkN(q)} na obra ${esc(n)}`),disp=stkDispItem(v,i);
 return `<span class="pos">${esc(o?.name||'Obra')}: ${stkN(u)} de ${stkN(t)} ${esc(un)}</span>${out.length?`<span>${out.join(' · ')}</span>`:''}${disp>0.0005?`<span>Em stock: ${stkN(disp)} ${esc(un)}</span>`:''}`;
}
function stkEditNova(iid){
 const v=(S.inv||[]).find(x=>x.id===iid),t=v&&(S.tx||[]).find(x=>x.id===v.tx);if(!v||!t)return null;
 const items=structuredClone(v.items||[]);
 for(const i of items){if(i.on===undefined)i.on=true;if(stkEhMetro(i)&&i.m==null)i.m=stkMetros(i);if(i.use==null)i.use=i.on===false?null:(stkTotal(i)||i.qty)}
 return{kind:'inv',edit:iid,obra:v.obra,store:v.store,number:v.number,items,base:t.base,total:t.total};
}
function stkEditSheet(d){
 const o=S.obras.find(x=>x.id===d.obra),v=(S.inv||[]).find(x=>x.id===d.edit);
 const out=v?d.items.map(i=>{const m=stkOutras(v,i),q=Object.values(m).reduce((a,x)=>a+x,0);return q>0?`<li>${esc(i.name)}: ${Object.entries(m).map(([n,x])=>stkN(x)+' na obra '+esc(n)).join(', ')}</li>`:''}).join(''):'';
 return `<div class="grab"></div><h3>Material gasto na obra ${esc(o?.name||'')}</h3><p class="note">${esc(d.store||'')}${d.number?' · '+esc(d.number):''}. Marque o que foi gasto nesta obra; o resto fica em stock.</p>
 ${stkInvRows(d)}<button class="btn" data-a="saveinv">Guardar alterações</button><button class="btn alt" data-a="invoice" data-id="${esc(d.edit)}" data-o="${esc(d.obra)}">Cancelar</button>`;
}
// Grava a nova divisão: custo da obra (tx.cb/ct) e stock da fatura, sem mexer no que outras obras já tiraram dele.
function stkEditar(d){
 const v=(S.inv||[]).find(x=>x.id===d.edit),tx=v&&(S.tx||[]).find(x=>x.id===v.tx);if(!v||!tx)return false;
 const r=stkSplit(d,tx.base,tx.total),plano=[];
 for(const i of d.items){
  const t=stkTotal(i)||i.qty||1,L=stkR(t*(1-stkFrac(i))),E=stkDoItem(v,i),usado=E.reduce((a,s)=>a+Math.max(0,(s.qty0??s.qty)-s.qty),0);
  if(L<usado-0.0005){alert(`«${i.name}»: nesta obra pode marcar no máximo ${stkN(Math.max(0,t-usado))} (o resto já foi usado).`);return false}
  plano.push([i,L,E,usado]);
 }
 for(const [i,L,E,usado] of plano){
  const ns=r.stock.find(s=>stkNomeK(s.name)===stkNomeK(i.name));
  if(E.length){const s=E[0];for(const x of E.slice(1)){s.qty0=(s.qty0??s.qty)+(x.qty0??x.qty);s.qty+=x.qty}S.stock=S.stock.filter(x=>!E.slice(1).includes(x));
   s.qty0=L;s.qty=stkR(L-usado);if(ns){s.cu=ns.cu;s.ivr=ns.ivr;s.unit=ns.unit}
   if(L<=0.0005&&usado<=0.0005)S.stock=S.stock.filter(x=>x!==s)}
  else if(L>0.0005&&ns)(S.stock=S.stock||[]).push({id:uid(),inv:v.id,from:v.obra,store:tx.desc,date:v.date,...ns,qty:L,qty0:L});
 }
 if(Math.abs(r.cb-tx.base)>0.004){tx.cb=r.cb;tx.ct=r.ct}else{delete tx.cb;delete tx.ct}
 v.items=d.items;
 return true;
}

// ---------- Fatura à mão: artigos escritos pelo utilizador (quantidade ou metros, preço s/ IVA e IVA) ----------
const stkManItem=()=>({man:true,name:'',cat:'Outros / consumíveis',qty:1,unit:'un',unit_price:0,vat:S.vat||23,total:0,on:true,use:1});
const stkManNova=obra=>({kind:'inv',manual:true,obra,store:'',nif:'',number:'',date:new Date().toISOString().slice(0,10),items:[stkManItem()],base:0,total:0});
// Recalcula linhas e totais; m (metros na fatura) é a própria quantidade quando a unidade é o metro.
function stkManCalc(d){
 let b=0,t=0;for(const i of d.items){i.total=Math.round((+i.qty||0)*(+i.unit_price||0)*100)/100;i.m=stkIsM(i.unit)?(+i.qty||null):null;b+=i.total;t+=i.total*(1+(+i.vat||0)/100)}
 if(d.items.length){d.base=Math.round(b*100)/100;d.total=Math.round(t*100)/100}
}
function stkManRefresh(){
 if(!D?.manual)return;stkManCalc(D);
 const set=(k,v)=>{const e=document.querySelector(`[data-k="${k}"]`);if(e&&document.activeElement!==e)e.value=(+v).toFixed(2)};
 if(D.items.length){set('base',D.base);set('total',D.total)}
 D.items.forEach((i,n)=>{const e=document.querySelector(`[data-man-tot="${n}"]`);if(e)e.textContent=eur(i.total)});
 stkSumRefresh();
}
function stkManOk(d){
 stkManCalc(d);
 // Só a quantidade e o preço são obrigatórios; fornecedor, n.º, NIF e nome do artigo são opcionais.
 const bad=d.items.findIndex(i=>!(+i.qty>0)||!(+i.unit_price>0));
 if(bad>=0){alert(`Artigo ${bad+1}: indique a quantidade e o preço s/ IVA (ou remova-o).`);return false}
 d.items.forEach((i,n)=>{if(!String(i.name||'').trim())i.name='Artigo '+(n+1)});
 if(!String(d.store||'').trim())d.store='Gasto à mão';
 return true;
}
function stkManRows(d){
 stkManCalc(d);const v=stkVal(d),fld=(n,f,lab,val,extra='')=>`<label class="q-field"><span>${lab}</span><input data-man="${n}" data-f="${f}" value="${esc(val)}" ${extra}></label>`;
 return `<p class="note" style="margin:-4px 6px 10px">Fornecedor, n.º da fatura, NIF e nome do artigo são opcionais; só a quantidade e o preço contam. Escreva cada artigo. Tubo e cabo em metros. Marque o que foi gasto nesta obra; o que não for gasto fica em stock.</p><div class="grp">${d.items.map((i,n)=>{
  const on=i.on!==false,m=stkIsM(i.unit);
  return `<div class="row kv stk-it${on?'':' off'}" style="flex-wrap:wrap;gap:8px"><label class="mat-chk"><input type="checkbox" data-stk-on="${n}" ${on?'checked':''} aria-label="Gasto nesta obra"></label><div class="rt"><b>Artigo ${n+1}</b></div><div class="rr"><b data-man-tot="${n}">${eur(i.total)}</b></div>
  <div style="width:100%;display:grid;gap:8px">${fld(n,'name','Artigo',i.name,'placeholder="Ex.: Tubo multicamada 16" maxlength="200"')}
  <div class="eq-g2"><label class="q-field"><span>Unidade</span><select data-man="${n}" data-f="unit">${opt([['un','Unidades'],['m','Metros']],m?'m':'un')}</select></label>${fld(n,'qty',m?'Metros comprados':'Quantidade',stkN(i.qty),'inputmode="decimal"')}</div>
  <div class="eq-g2">${fld(n,'unit_price',m?'Preço por metro s/ IVA (€)':'Preço unit. s/ IVA (€)',i.unit_price?String(i.unit_price).replace('.',','):'','inputmode="decimal" placeholder="0,00"')}<label class="q-field"><span>IVA</span><select data-man="${n}" data-f="vat">${opt([[23,'23%'],[13,'13%'],[6,'6%'],[0,'Isento']],+i.vat)}</select></label></div>
  ${on?`<label class="q-field"><span>${m?'Metros gastos nesta obra':'Quantidade gasta nesta obra'}</span><input data-stk-use="${n}" inputmode="decimal" value="${esc(i.use==null?'':stkN(i.use))}"></label>`:''}
  <select data-i="${n}" aria-label="Categoria" style="width:100%;border:0;background:var(--chip);border-radius:9px;padding:8px">${opt(CATS.map(c=>[c,c]),i.cat)}</select>
  ${d.items.length>1?`<button type="button" class="link neg" data-stk="man-rm" data-id="${n}" style="text-align:left;padding:4px 0">Remover artigo ${n+1}</button>`:''}</div></div>`}).join('')}</div>
 <button type="button" class="btn alt" data-stk="man-add">Adicionar artigo</button>
 <div class="grp" id="stk-sum">${stkSumHtml(v)}</div>`;
}
document.addEventListener('click',ev=>{
 const b=ev.target.closest('[data-stk]');if(!b||!D?.manual)return;
 if(b.dataset.stk==='man-add'){D.items.push(stkManItem());sheet();setTimeout(()=>document.querySelector(`[data-man="${D.items.length-1}"][data-f="name"]`)?.focus(),50)}
 else if(b.dataset.stk==='man-rm'){D.items.splice(+b.dataset.id,1);sheet()}
});
document.addEventListener('input',ev=>{
 const t=ev.target,n=t.dataset?.man;if(n===undefined||!D?.manual||t.tagName==='SELECT')return;
 const i=D.items[+n],f=t.dataset.f;if(!i)return;
 if(f==='name'){i.name=t.value;return}
 const v=stkNum(t.value)??0;
 if(f==='qty'){const was=+i.qty;i.qty=v;if(i.use==null||stkR(i.use)===stkR(was))i.use=v;const u=document.querySelector(`[data-stk-use="${n}"]`);if(u&&i.use===v)u.value=stkN(v)}
 else if(f==='unit_price')i.unit_price=v;
 stkManRefresh();
});
document.addEventListener('change',ev=>{
 const t=ev.target,n=t.dataset?.man;if(n===undefined||!D?.manual||t.tagName!=='SELECT')return;
 const i=D.items[+n];if(!i)return;
 if(t.dataset.f==='unit')i.unit=t.value;else if(t.dataset.f==='vat')i.vat=+t.value;
 sheet();
});

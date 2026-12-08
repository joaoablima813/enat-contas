/* Documentos para o cliente:
   1) Dossier técnico do fotovoltaico: ao concluir uma obra de fotovoltaico abre um formulário (pisos, onde ficou cada
      equipamento, fatura de luz, produção…). Pré-visualiza-se o PDF e, depois de revisto, envia-se por email ao cliente,
      com as fichas técnicas dos equipamentos instalados (biblioteca em /fichas).
   2) Estudo de poupança da bomba de calor / ar condicionado: páginas juntas ao PDF do orçamento.
   Depende de documentos-pdf.js, dossier-pdf.js e poupanca-math.js. */
let DOS=null,DOS_FICHAS=null,DOS_LOGO=null;
const dosEsc=v=>String(v??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const dosNum=v=>{const n=Number(String(v??'').replace(',','.'));return Number.isFinite(n)?n:0};
async function dosFichas(){if(DOS_FICHAS)return DOS_FICHAS;try{const r=await fetch('/fichas/fichas.json');DOS_FICHAS=r.ok?await r.json():[]}catch(e){DOS_FICHAS=[]}return DOS_FICHAS}
const dosFichaDe=(lista,texto)=>{const t=String(texto||'').toLowerCase();return t.trim()?lista.find(f=>{try{return new RegExp(f.match,'i').test(t)}catch(e){return false}}):null};
async function dosLogo(){if(DOS_LOGO)return DOS_LOGO;DOS_LOGO=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok({data:i,w:i.naturalWidth,h:i.naturalHeight});i.onerror=()=>no(Error('Não foi possível carregar o logótipo.'));i.src='/enat-logo.png'});return DOS_LOGO}
// Obra de fotovoltaico: tipologia UPAC, equipamentos do tipo inversor/painéis/bateria ou o nome da obra.
const dosEhPV=o=>(o.equip||[]).some(t=>/fotovolt|upac/i.test(t))||(o.eqs||[]).some(e=>['Inversor','Painéis fotovoltaicos','Bateria'].includes(e.tipo))||/fotovolt|upac|pain[eé]is|solar/i.test(o.name||'');
const DOS_DIV=['Garagem','Arrumos','Lavandaria','Cozinha','Sala','Escritório','Sótão','Cave','Exterior','Anexo'];

// Estado inicial do formulário: o que já foi guardado na obra, completado com os equipamentos registados.
async function dosNovo(o){
  const fic=await dosFichas(),eq=t=>(o.eqs||[]).find(e=>e.tipo===t),nm=e=>e?[e.marca,e.modelo].filter(Boolean).join(' '):'';
  const inv=eq('Inversor'),bat=eq('Bateria'),pan=eq('Painéis fotovoltaicos'),g=globalThis.ENAT_EMPRESA||{};
  const d={email:o.email||'',pisos:2,nPaineis:'',painelModelo:nm(pan),painelW:'',inversorModelo:nm(inv),inversorPiso:0,inversorDiv:'Garagem',inversorSn:inv?.sn||'',
    bateriaModelo:nm(bat),bateriaKwh:'',bateriaPiso:0,bateriaDiv:'Garagem',backup:false,plataforma:inv?.app||(/goodwe/i.test(nm(inv))?'SEMS Portal':'AlphaCloud'),
    fatura:'',consumo:'',dia:'40',bateriaCusto:'',preco:'0.22',venda:'0.05',inv:o.valor||'',prod:'',meses:null,garInst:g.garantiaInst||'2 anos',fichas:[],garantias:{},...(o.dossier||{})};
  const w=String(d.painelModelo).match(/(\d{3})\s*w/i);if(!d.painelW&&w)d.painelW=w[1];
  const kb=String(d.bateriaModelo).match(/(\d{1,2}[.,]\d)/);if(!d.bateriaKwh&&kb)d.bateriaKwh=kb[1].replace(',','.');
  if(!d.fichas.length)d.fichas=[d.painelModelo,d.inversorModelo,d.bateriaModelo].map(t=>dosFichaDe(fic,t)?.id).filter(Boolean);
  return d;
}
async function dossierAbrir(id){const o=S.obras.find(x=>x.id===id);if(!o)return;await dosFichas();DOS={id,d:await dosNovo(o),msg:''};dosRender()}
function dosFechar(){DOS=null;document.getElementById('dos-ov')?.remove()}
const dosKwp=d=>dosNum(d.nPaineis)*dosNum(d.painelW)/1000;
const dosTemBat=d=>!!String(d.bateriaModelo||'').trim();
// Dados para o PDF.
function dosDados(o,d){
  const fic=DOS_FICHAS||[],ficha=t=>dosFichaDe(fic,t),gar=(nome,t,def)=>({equip:nome,texto:d.garantias[nome]??(ficha(t)?.garantia||def)});
  const equipamentos=[{tipo:'paineis',tipoNome:'Módulos fotovoltaicos',qtd:dosNum(d.nPaineis),modelo:d.painelModelo+(d.painelW&&!/\d{3}\s*w/i.test(d.painelModelo)?' '+d.painelW+' W':'')},
    {tipo:'inversor',tipoNome:dosTemBat(d)?'Inversor híbrido':'Inversor',qtd:1,modelo:d.inversorModelo},...(dosTemBat(d)?[{tipo:'bateria',tipoNome:'Bateria',qtd:1,modelo:d.bateriaModelo+(d.bateriaKwh?' ('+String(d.bateriaKwh).replace('.',',')+' kWh)':'')}]:[])];
  return{cliente:o.client,morada:o.address||'',data:o.done||new Date().toISOString().slice(0,10),ref:'Obra '+o.name,pisos:dosNum(d.pisos)||1,nPaineis:dosNum(d.nPaineis),temBateria:dosTemBat(d),backup:!!d.backup,plataforma:d.plataforma,
    equipamentos,locais:[{tipo:'inversor',piso:dosNum(d.inversorPiso),divisao:d.inversorDiv,rotulo:'Inversor'},...(dosTemBat(d)?[{tipo:'bateria',piso:dosNum(d.bateriaPiso),divisao:d.bateriaDiv,rotulo:'Bateria'}]:[])],
    garantias:[gar('Módulos '+d.painelModelo,d.painelModelo,'12 anos produto · 25 anos rendimento'),gar('Inversor '+d.inversorModelo,d.inversorModelo,'10 anos'),...(dosTemBat(d)?[gar('Bateria '+d.bateriaModelo,d.bateriaModelo,'10 anos')]:[]),...(d.garInst?[{equip:'Instalação ENAT',texto:d.garInst}]:[])],
    calc:{kwp:dosKwp(d),prodAnual:dosNum(d.prod)||undefined,meses:d.meses||undefined,consumoAnual:dosNum(d.consumo)||undefined,faturaMensal:dosNum(d.fatura),dia:(dosNum(d.dia)||40)/100,bateriaKwh:dosTemBat(d)?dosNum(d.bateriaKwh):0,custoBateria:dosTemBat(d)?dosNum(d.bateriaCusto):0,preco:dosNum(d.preco)||.22,venda:dosNum(d.venda),inv:dosNum(d.inv),inc:.02}};
}
async function dosPdf(){const o=S.obras.find(x=>x.id===DOS.id),{jsPDF}=window.jspdf;return EnatDocs.dossierPdf(jsPDF,dosDados(o,DOS.d),await dosLogo())}
const dosOpt=(l,v)=>l.map(x=>`<option ${String(x)===String(v)?'selected':''}>${dosEsc(x)}</option>`).join('');
const dosIn=(k,label,extra='',type='text')=>`<label class="q-field"><span>${label}</span><input type="${type}" data-dos="${k}" value="${dosEsc(DOS.d[k])}" ${extra}></label>`;
const dosPiso=(k,n)=>`<label class="q-field"><span>Piso</span><select data-dos="${k}">${Array.from({length:Math.max(1,n)},(_,i)=>`<option value="${i}" ${Number(DOS.d[k])===i?'selected':''}>${i?i+'.º piso':'Rés-do-chão'}</option>`).join('')}</select></label>`;
const dosDivSel=k=>`<label class="q-field"><span>Divisão</span><input list="dos-div" data-dos="${k}" value="${dosEsc(DOS.d[k])}"></label>`;
const DOS_CSS=`#dos-ov{font:15px/1.45 Inter,system-ui,sans-serif;color:#16222a}#dos-ov .dos-box{max-width:720px;margin:0 auto;background:#fff;border-radius:18px;padding:22px 20px 26px;box-shadow:0 20px 60px rgba(0,0,0,.3)}
#dos-ov h2{font:700 21px Lexend,Inter,sans-serif;margin:0}#dos-ov h3{font:600 13px Inter,sans-serif;text-transform:uppercase;letter-spacing:.06em;color:#6b7a83;margin:22px 0 8px;padding-top:14px;border-top:1px solid #e6eaec}
#dos-ov .note{color:#5d6b73;font-size:13.5px;margin:6px 0}#dos-ov .q-field{display:block;margin:0 0 10px}#dos-ov .q-field>span{display:block;font-size:12.5px;font-weight:600;color:#44535c;margin:0 0 4px}
#dos-ov input:not([type=checkbox]),#dos-ov select{width:100%;box-sizing:border-box;font:inherit;padding:10px 12px;border:1px solid #cfd8dc;border-radius:10px;background:#fbfcfc;color:inherit}#dos-ov input:focus,#dos-ov select:focus{outline:2px solid #f3a51c;border-color:transparent}
#dos-ov .eq-g2{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}@media(max-width:560px){#dos-ov .eq-g2{grid-template-columns:1fr}}
#dos-ov .dos-chk{display:flex;gap:10px;align-items:flex-start;padding:5px 0;font-size:14px}#dos-ov .dos-chk input{margin-top:3px;width:18px;height:18px;accent-color:#2f8f3a}
#dos-ov .dos-fic{max-height:240px;overflow:auto;border:1px solid #e1e6e8;border-radius:12px;padding:6px 12px}#dos-ov .dos-bts{display:flex;gap:10px;flex-wrap:wrap;margin-top:12px}
#dos-ov button{font:600 14.5px Inter,sans-serif;border-radius:11px;padding:11px 16px;cursor:pointer;border:1px solid #cfd8dc;background:#fff;color:#16222a}#dos-ov button.dos-p{background:#f3a51c;border-color:#f3a51c;color:#1b1b1b}#dos-ov button.dos-g{background:#2f8f3a;border-color:#2f8f3a;color:#fff}
#dos-ov .dos-msg{min-height:1.2em;font-weight:600;color:#1d5427}
@media(prefers-color-scheme:dark){#dos-ov{color:#e8eef1}#dos-ov .dos-box{background:#1c2226}#dos-ov h3{border-color:#2f383d;color:#9aa8b0}#dos-ov .note{color:#a5b2b9}#dos-ov .q-field>span{color:#b8c4ca}#dos-ov input:not([type=checkbox]),#dos-ov select{background:#232a2f;border-color:#3a454b}#dos-ov button{background:#232a2f;border-color:#3a454b;color:#e8eef1}#dos-ov .dos-fic{border-color:#3a454b}#dos-ov .dos-msg{color:#8fd19a}}`;
function dosRender(){
  if(!DOS)return;const o=S.obras.find(x=>x.id===DOS.id),d=DOS.d,fic=DOS_FICHAS||[],n=dosNum(d.pisos)||1;
  let ov=document.getElementById('dos-ov');if(!ov){ov=document.createElement('div');ov.id='dos-ov';ov.style.cssText='position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.45);overflow:auto;padding:max(16px,env(safe-area-inset-top)) 12px 40px';document.body.appendChild(ov)}
  const sug=[d.painelModelo,d.inversorModelo,d.bateriaModelo].map(t=>dosFichaDe(fic,t)).filter(Boolean);
  ov.innerHTML=`<style>${DOS_CSS}</style><div class="dos-box">
  <div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><h2 style="margin:0">Dossier do cliente</h2><button data-dosa="fechar">Fechar</button></div>
  <p class="note">${dosEsc(o.name)} · ${dosEsc(o.client)}. Preencha o que falta, pré-visualize o PDF e, se estiver tudo certo, envie ao cliente. Fica guardado na obra.</p>
  <datalist id="dos-div">${DOS_DIV.map(x=>`<option value="${x}">`).join('')}</datalist>
  <h3>Casa</h3><div class="eq-g2"><label class="q-field"><span>Número de pisos</span><select data-dos="pisos">${dosOpt([1,2,3],d.pisos)}</select></label>${dosIn('email','Email do cliente','autocomplete="email"','email')}</div>
  <h3>Módulos</h3><div class="eq-g2">${dosIn('nPaineis','Quantidade','inputmode="numeric"')}${dosIn('painelW','Potência de cada módulo (W)','inputmode="numeric"')}</div>${dosIn('painelModelo','Modelo dos módulos','placeholder="ex.: LONGi Hi-MO X10 485 W"')}
  <h3>Inversor</h3>${dosIn('inversorModelo','Modelo','placeholder="ex.: AlphaESS SMILE-G3-S5"')}<div class="eq-g2">${dosPiso('inversorPiso',n)}${dosDivSel('inversorDiv')}</div>
  <div class="eq-g2"><label class="q-field"><span>Plataforma de monitorização</span><select data-dos="plataforma">${dosOpt(['AlphaCloud','SEMS Portal','Outra'],d.plataforma)}</select></label>${dosIn('inversorSn','N.º de série (relatório anual)')}</div>
  <h3>Bateria</h3><p class="note">Deixe o modelo vazio se a instalação não tem bateria.</p><div class="eq-g2">${dosIn('bateriaModelo','Modelo')}${dosIn('bateriaKwh','Capacidade (kWh)','inputmode="decimal"')}</div>
  ${dosTemBat(d)?`<div class="eq-g2">${dosPiso('bateriaPiso',n)}${dosDivSel('bateriaDiv')}</div>${dosIn('bateriaCusto','Quanto custou a bateria ao cliente (€, com IVA) — para comparar com e sem bateria','inputmode="decimal"')}<label class="dos-chk"><input type="checkbox" data-dos="backup" ${d.backup?'checked':''}><span>Tem saída de emergência (backup) quando falta a luz</span></label>`:''}
  <h3>Consumo e poupança</h3><p class="note">O consumo anual vem na fatura da luz (kWh dos últimos 12 meses). Sem ele, a app estima-o pela fatura mensal e o PDF diz que é uma estimativa.</p><div class="eq-g2">${dosIn('consumo','Consumo anual da casa (kWh)','inputmode="numeric"')}${dosIn('fatura','Fatura de luz antes (€/mês)','inputmode="decimal"')}</div><div class="eq-g2">${dosIn('dia','Parte do consumo durante o dia (%)','inputmode="numeric" placeholder="40"')}${dosIn('preco','Preço da eletricidade (€/kWh, com taxas)','inputmode="decimal"')}</div>
  <div class="eq-g2">${dosIn('venda','Venda do excedente (€/kWh)','inputmode="decimal"')}</div>
  <div class="eq-g2">${dosIn('inv','Investimento do cliente (€, com IVA)','inputmode="decimal"')}${dosIn('prod','Produção anual (kWh)','inputmode="numeric" placeholder="'+Math.round(dosKwp(d)*1350||0)+' (estimativa)"')}</div>
  <button data-dosa="pvgis">Calcular a produção com a PVGIS (morada da obra)</button>
  <h3>Garantias</h3>${dosDados(o,d).garantias.map(g=>`<label class="q-field"><span>${dosEsc(g.equip)}</span><input data-dosg="${dosEsc(g.equip)}" value="${dosEsc(g.texto)}"></label>`).join('')}
  <h3>Fichas técnicas em anexo</h3>${sug.length?'':'<p class="note">Não encontrei fichas para estes modelos na biblioteca. Escolha abaixo ou envie sem fichas.</p>'}
  <div class="dos-fic">${fic.map(f=>`<label class="dos-chk"><input type="checkbox" data-dosf="${dosEsc(f.id)}" ${d.fichas.includes(f.id)?'checked':''}><span>${dosEsc(f.marca+' · '+f.serie)}${sug.includes(f)?' <b>(sugerida)</b>':''}</span></label>`).join('')}</div>
  <p class="note dos-msg" id="dos-msg" aria-live="polite">${dosEsc(DOS.msg)}</p>
  <div class="dos-bts"><button class="dos-p" data-dosa="ver">Pré-visualizar PDF</button><button class="dos-g" data-dosa="enviar">Enviar ao cliente</button></div>
  ${o.dossier?.enviadoEm?`<p class="note">Enviado a ${dosEsc(new Date(o.dossier.enviadoEm).toLocaleString('pt-PT'))} para ${dosEsc(o.dossier.enviadoPara||'')}.</p>`:''}</div>`;
}
function dosGuardar(){const o=S.obras.find(x=>x.id===DOS?.id);if(!o)return;o.dossier={...(o.dossier||{}),...DOS.d};save()}
const dosMsg=t=>{DOS.msg=t;const m=document.getElementById('dos-msg');if(m)m.textContent=t};
document.addEventListener('input',e=>{const t=e.target;if(!DOS||!t.closest||!t.closest('#dos-ov'))return;
  if(t.dataset.dos){const k=t.dataset.dos;DOS.d[k]=t.type==='checkbox'?t.checked:t.value;if(['pisos','bateriaModelo','backup'].includes(k)||t.tagName==='SELECT'){if(k==='bateriaModelo'&&String(t.value).length>1)return;dosRender()}}
  else if(t.dataset.dosg)DOS.d.garantias={...DOS.d.garantias,[t.dataset.dosg]:t.value};
  else if(t.dataset.dosf){const id=t.dataset.dosf;DOS.d.fichas=t.checked?[...new Set([...DOS.d.fichas,id])]:DOS.d.fichas.filter(x=>x!==id)}});
document.addEventListener('change',e=>{const t=e.target;if(DOS&&t.closest&&t.closest('#dos-ov')&&t.dataset.dos==='bateriaModelo')dosRender()});
document.addEventListener('click',async e=>{const b=e.target.closest&&e.target.closest('[data-dosa],[data-dossier]');if(!b)return;e.preventDefault();e.stopImmediatePropagation();
  if(b.dataset.dossier)return dossierAbrir(b.dataset.dossier);
  const a=b.dataset.dosa,o=S.obras.find(x=>x.id===DOS?.id);if(!o)return dosFechar();
  if(a==='fechar'){dosGuardar();return dosFechar()}
  const falta=[dosTemBat(DOS.d)&&!dosNum(DOS.d.bateriaKwh)&&'capacidade da bateria',!dosNum(DOS.d.consumo)&&!dosNum(DOS.d.fatura)&&'consumo anual ou fatura de luz',!dosNum(DOS.d.nPaineis)&&'quantidade de módulos',!dosNum(DOS.d.painelW)&&'potência dos módulos',!String(DOS.d.inversorModelo).trim()&&'modelo do inversor'].filter(Boolean);
  if(a==='pvgis'){if(!o.address)return dosMsg('A obra não tem morada. Escreva a produção anual à mão.');if(!dosKwp(DOS.d))return dosMsg('Indique primeiro a quantidade e a potência dos módulos.');
    dosMsg('A pedir a produção à PVGIS…');try{const l=await(await API('pv/local?q='+encodeURIComponent(o.address))).json();if(!l.lat)throw Error(l.error||'Morada não encontrada.');
      const p=await(await API(`pv/producao?lat=${l.lat}&lon=${l.lon}&angle=30&aspect=0`)).json();if(!p.annual)throw Error(p.error||'A PVGIS não respondeu.');
      DOS.d.prod=String(Math.round(p.annual*dosKwp(DOS.d)));DOS.d.meses=p.monthly;DOS.msg='Produção calculada pela PVGIS para '+(l.label||o.address).split(',').slice(0,2).join(',')+' (módulos a sul, 30°). Ajuste se o telhado tiver outra orientação.';dosRender()}catch(x){dosMsg(x.message)}return}
  if(falta.length)return dosMsg('Falta: '+falta.join(', ')+'.');
  dosGuardar();
  if(a==='ver'){dosMsg('A preparar o PDF…');try{const doc=await dosPdf();window.open(URL.createObjectURL(doc.output('blob')),'_blank');dosMsg('PDF aberto noutro separador. Reveja-o antes de enviar.')}catch(x){dosMsg(x.message||'Não foi possível criar o PDF.')}return}
  if(a==='enviar'){const to=String(DOS.d.email||'').trim();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to))return dosMsg('Indique o email do cliente.');
    if(!window.confirm('Enviar o dossier e '+DOS.d.fichas.length+' ficha(s) técnica(s) para '+to+'?'))return;
    dosMsg('A enviar…');try{const doc=await dosPdf(),dd=dosDados(o,DOS.d),s=EnatPoupanca.pvSavings(dd.calc);
      const r=await API('dossier/enviar',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({obra:o.id,to,nome:o.client,obraNome:o.name,pdf:doc.output('datauristring').split(',').pop(),fichas:DOS.d.fichas,
        sistema:{kwp:s.kwp,prod:s.prod,auto:s.auto,preco:s.preco,venda:s.venda,inv:s.inv,plataforma:DOS.d.plataforma,sn:String(DOS.d.inversorSn||'').trim(),data:dd.data}})});
      const j=await r.json().catch(()=>({}));if(!r.ok)throw Error(j.error||'Não foi possível enviar.');
      o.dossier={...o.dossier,enviadoEm:Date.now(),enviadoPara:to};save();dosRender();dosMsg('Enviado para '+to+'. Daqui a um ano o cliente recebe o relatório anual automaticamente.')}catch(x){dosMsg(x.message||'Não foi possível enviar.')}}
},true);
// Botão na ficha da obra (só obras de fotovoltaico).
const dossierBtn=o=>dosEhPV(o)?`<button class="btn alt" data-dossier="${dosEsc(o.id)}" style="margin:0 0 12px">${o.dossier?.enviadoEm?'Dossier do cliente (enviado)':'Dossier do cliente (PDF)'}</button>`:'';
// Chamado ao gravar a obra: ao passar a concluída, abre o formulário (se ainda não foi enviado).
function dossierAoConcluir(antes,o){if(o.status==='concluida'&&antes!=='concluida'&&dosEhPV(o)&&!o.dossier?.enviadoEm)setTimeout(()=>dossierAbrir(o.id),300)}

// ---------- Estudo de poupança nos orçamentos (bomba de calor e ar condicionado) ----------
const ESTUDO_TOP=['Bomba de calor AQS','Bomba de calor climatização','Ar condicionado'];
const estudoTem=q=>(q.topics||[]).some(t=>ESTUDO_TOP.includes(t));
function estudoCard(q){
  if(!estudoTem(q))return '';const e=q.estudo||(q.estudo={ativo:true,tipo:(q.topics||[]).includes('Bomba de calor AQS')?'aqs':'aquecimento',pessoas:'',area:'',fonte:(q.topics||[]).includes('Bomba de calor AQS')?'eletrico':'gasoleo',custoAtual:'',cop:''});
  const F=EnatPoupanca.FONTES,i=(k,l,ex='')=>`<label class="q-field"><span>${l}</span><input data-qe="${k}" value="${dosEsc(e[k])}" ${ex}></label>`;
  let res='';try{const t=quoteTotals(q),s=EnatPoupanca.hpSavings({...estudoCalc(e),inv:t.total});res=`<p class="note">Hoje gasta cerca de <b>${eur(s.custoAntes)}</b>/ano; passa a gastar <b>${eur(s.custoDepois)}</b>. Poupa <b>${eur(s.mediaMensal)}</b> por mês e recupera o investimento em <b>${s.payback==null?'mais de 25 anos':String(s.payback).replace('.',',')+' anos'}</b>.</p>`}catch(x){}
  return `<h2>Estudo de poupança</h2><div class="q-card"><label class="dos-chk"><input type="checkbox" data-qe="ativo" ${e.ativo?'checked':''}><span>Juntar ao orçamento um estudo de poupança (poupança por mês e por ano, gráfico a 3, 6, 10, 15 e 20 anos e retorno)</span></label>
  ${e.ativo?`<div class="eq-g2"><label class="q-field"><span>Para</span><select data-qe="tipo"><option value="aqs" ${e.tipo==='aqs'?'selected':''}>Água quente (AQS)</option><option value="aquecimento" ${e.tipo!=='aqs'?'selected':''}>Aquecimento da casa</option></select></label>
  <label class="q-field"><span>O que usa hoje</span><select data-qe="fonte">${Object.entries(F).map(([k,f])=>`<option value="${k}" ${e.fonte===k?'selected':''}>${dosEsc(f.nome)}</option>`).join('')}</select></label></div>
  <div class="eq-g2">${e.tipo==='aqs'?i('pessoas','Pessoas na casa','inputmode="numeric" placeholder="3"'):i('area','Área a aquecer (m²)','inputmode="numeric" placeholder="100"')}${i('custoAtual','Quanto gasta hoje por ano (€, opcional)','inputmode="decimal"')}</div>${res}`:''}</div>`;
}
const estudoCalc=e=>({tipo:e.tipo,pessoas:dosNum(e.pessoas)||3,area:dosNum(e.area)||100,fonte:e.fonte,custoAtual:dosNum(e.custoAtual)||undefined,cop:dosNum(e.cop)||undefined});
document.addEventListener('input',e=>{const t=e.target;if(!t.dataset||!t.dataset.qe||typeof quoteDraft==='undefined'||!quoteDraft)return;const est=quoteDraft.estudo||(quoteDraft.estudo={});est[t.dataset.qe]=t.type==='checkbox'?t.checked:t.value;
  if(t.type==='checkbox'||t.tagName==='SELECT'||e.type==='change')render()});
document.addEventListener('change',e=>{const t=e.target;if(t.dataset&&t.dataset.qe&&!['checkbox'].includes(t.type)&&t.tagName!=='SELECT')render()});
// Acrescenta o estudo ao PDF do orçamento (mesmo ficheiro, a seguir ao orçamento).
async function estudoAnexar(doc,q){
  if(!estudoTem(q)||!q.estudo?.ativo)return;const t=quoteTotals(q),lines=(q.lines||[]).filter(l=>String(l.description||'').trim()),{jsPDF}=window.jspdf;
  const equip=lines.filter(l=>/bomba|aqs|ar condicionado|split|monobloco|ekallor|daikin|lg |mitsubishi|therma|altherma|unidade/i.test(l.description)).slice(0,5);
  const marcas=equip.map(l=>l.description).join(' '),fic=await dosFichas();
  EnatDocs.estudoPdf(jsPDF,{cliente:q.client,morada:q.address,data:q.date,ref:'Orçamento '+(typeof quoteNumber==='function'?quoteNumber(q.id,q.date):''),remoto:/ekallor|daikin|lg|mitsubishi|energie/i.test(marcas),
    equipamentos:(equip.length?equip:lines.slice(0,3)).map(l=>({tipoNome:l.kind||'Equipamento',modelo:String(l.description).split('\n')[0].slice(0,90)})),
    pontos:q.estudo.tipo==='aqs'?[['Aquece a água com a energia do ar','Por cada 1 kWh de eletricidade, entrega cerca de 3 kWh de calor à água.'],['Água quente sempre disponível','Depósito acumulador com resistência de apoio para os dias mais frios.'],['Programação e modo eco','Aquece nas horas mais baratas e ajusta-se aos seus hábitos.']]
      :[['Calor com a energia do ar','Por cada 1 kWh de eletricidade, entrega cerca de 4 kWh de calor à casa.'],['Conforto todo o ano','Aquece no inverno e, conforme o equipamento, arrefece no verão.'],['Controlo no telemóvel','Programação por horários e divisões, com acompanhamento técnico à distância.']],
    garantias:[{equip:'Equipamento',texto:(globalThis.ENAT_EMPRESA||{}).garantiaEquip||'3 anos'},{equip:'Instalação ENAT',texto:(globalThis.ENAT_EMPRESA||{}).garantiaInst||'2 anos'}],
    calc:{...estudoCalc(q.estudo),inv:t.total,preco:.22,inc:.02}},await dosLogo(),{doc});
}

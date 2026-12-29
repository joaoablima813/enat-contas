import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
// Runs the whole app script with a minimal page, then renders every screen with sample data.
const read=f=>readFileSync(new URL('../public/'+f,import.meta.url),'utf8');
const html=read('index.html'),main=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].pop()[1];
function app(state,opts={}){
 const els={},el=id=>els[id]||(els[id]={id,innerHTML:'',hidden:false,textContent:'',className:'',title:'',classList:{add(){},remove(){}},addEventListener(){},click(){}});
 const store=new Map(state?[['enat-contas-2',JSON.stringify(state)]]:[]),ls={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
 const c=vm.createContext({console,Intl,structuredClone,TextEncoder,URL,setTimeout,clearTimeout,setInterval(){},atob,
  localStorage:ls,sessionStorage:{getItem:()=>opts.session||'',setItem(){},removeItem(){}},history:{replaceState(){},pushState(){},go(){},back(){}},
  navigator:{onLine:true},location:{hostname:'localhost'},scrollTo(){},alert(){},confirm:()=>true,prompt:()=>'',
  fetch:opts.fetch||(()=>Promise.reject(new Error('offline'))),
  document:{querySelector:s=>s.startsWith('#')?el(s.slice(1)):null,querySelectorAll:()=>[],addEventListener(){},activeElement:{tagName:'BODY'},hidden:false,createElement:()=>el('x')}});
 c.window=c;c.addEventListener=()=>{};
 for(const f of ['quote-math.js','sync.js','gestao.js','quote-obra.js','contabilista.js','price-tables.js','solucoes.js','quotes.js','empresa.js','portfolio.js','instagram.js','anuncios.js','equipamentos.js','material.js','stock.js','faturas.js','dashboard.js','pedido-perguntas.js','pedido.js','quote-ai.js','leads.js','lead-contactos.js','lead-chamada.js','push.js','tickets.js','extratos.js','agenda.js','pv-sizing.js','pv.js','bc-sizing.js'])vm.runInContext(read(f),c);
 vm.runInContext(main,c);return{c,run:s=>vm.runInContext(s,c),els};
}
const state={vat:23,ts:5,obras:[
 {id:'o1',name:'Moradia T3',client:'Família Araújo',status:'em_curso',valor:12300,phone:'912345678',plano:[{desc:'Adjudicação',pct:50,date:'2026-01-10'},{desc:'Conclusão',pct:50,date:''}],previsto:{mat:5000,mo:2000},orc:3},
 {id:'o2',name:'Loja <Centro>',client:'Mercearia',status:'concluida',valor:6150,done:'2025-10-01',equip:['VMC']}],
 tx:[{id:'t1',obra:'o1',type:'recebimento',desc:'Sinal',date:'2026-01-12',total:2000,rate:0},{id:'t2',obra:'o1',type:'fatura',desc:'Cobre',topic:'Ar condicionado',date:'2026-02-01',total:1230,rate:23},{id:'t3',obra:'o2',type:'mao_obra',desc:'Montagem',topic:'VMC',date:'2025-09-20',total:600,rate:0}],inv:[]};

test('every screen renders with sample data, including the new management pages',()=>{
 const {run}=app(state);
 const home=run('vHome()');assert.match(home,/Pagamentos em atraso/);assert.match(home,/Anexar gasto ou fatura/);assert.match(home,/wa\.me\/351912345678/);
 assert.match(run('vObras()'),/Moradia T3/);assert.ok(!run('vObras()').includes('<Centro>'),'names are escaped');
 run("V.of='concluida'");assert.ok(!run('obrasList()').includes('Moradia T3'));run("V.of='';V.oq='araujo'");assert.match(run('obrasList()'),/Moradia T3/);
 run("V.obra='o1';V.seg='contas'");const contas=run('vObra()');assert.match(contas,/Orçamentado vs real/);assert.match(contas,/Ver o orçamento de origem/);
 run("V.seg='recebimentos'");const rec=run('vObra()');assert.match(rec,/Plano de pagamentos/);assert.match(rec,/Em atraso/);assert.match(rec,/Lembrar cliente por WhatsApp/);
 run("V.obra=null;V.tab='ext';EXT.d={contas:{erges:{id:'erges',nome:'ERGES',faturas:[{numero:'FT 2026/355',data:'2026-08-04',total:2999.72,pago:false,aberto:2999.72,h:'a'.repeat(40)}],recibos:[],notas:[],extrato:null,emails:[],pago:0,divida:2999.72}},ultimaLeitura:Date.now()};EXT.open='erges'");const ext=run('vExtratos()');assert.match(ext,/Extratos correntes/);assert.ok(ext.includes('FT 2026/355'));assert.match(ext,/Em dívida/);
 run("V.obra=null;V.tab='cli'");assert.match(run('vClientes()'),/Família Araújo/);run("V.cli=EnatGestao.clientKey('Família Araújo')");assert.match(run('vClientes()'),/Novo orçamento para este cliente/);
 for(const k of ['mes','tri','ano','ano_ant']){run(`V.per='${k}'`);assert.match(run('vRel()'),/Exportar para o contabilista/)}
 run("V.per='ano'");assert.match(run('vRel()'),/Lucro previsto por obra/);
 const def=run('vDef()');assert.match(def,/Cópias de segurança/);assert.match(def,/Apagar todos os dados/);
 run("V.gq='cobre'");assert.match(run('globalRes()'),/Movimentos \(1\)/);
 assert.match(run('vMov()')+run('vIva()')+run('vMan()'),/Movimentos/);
 run("D={kind:'obra',...S.obras[0]};sheet()");run("D={kind:'pickobra'};sheet()");
});
test('saving marks the changed items so other devices can merge them',()=>{
 const {run}=app(state);
 run("S.tx[0].total=2500;save()");assert.equal(typeof run("S.tx[0].u"),'number');assert.equal(run("S.tx[1].u"),undefined);
 run("S.obras=S.obras.filter(o=>o.id!=='o2');save()");assert.equal(typeof run("S.del['obras:o2']"),'number');
});
test('a save that meets a newer server version merges both and sends the result',async()=>{
 // The server follows the API rule: a PUT whose base differs from the stored version gets 409 with that version.
 let server={...structuredClone(state),ts:50,obras:[...state.obras,{id:'o9',name:'Obra do PC',client:'X',status:'em_curso',valor:1,u:40}]},puts=0;
 const res=(status,body)=>({status,ok:status<300,json:async()=>body});
 const fetch=async(url,o={})=>{
  if(url==='/api/estado'&&o.method==='PUT'){puts++;const b=JSON.parse(o.body);if(b.base!==server.ts)return res(409,{state:server});server=b.state;return res(200,{ok:true})}
  if(url==='/api/estado')return res(200,{state:server});
  return res(404,{});
 };
 const {run}=app(state,{session:'tok',fetch});
 run("S.tx.push(withBase({id:'tn',obra:'o1',type:'despesa',desc:'Gasóleo',date:'2026-02-02',total:40,rate:0}));LAST=EnatSync.stamp(S,LAST);S.ts=Date.now()");
 await run('sendState()');
 assert.equal(puts,2);
 assert.ok(server.obras.some(o=>o.id==='o9'),'keeps the job created on the other device');
 assert.ok(server.tx.some(x=>x.id==='tn'),'keeps the expense added here');
 assert.equal(run('BASE'),server.ts);assert.equal(run('SYNC'),'ok');
});

test('quotes show when the client opened them, their answer and the history, and new answers reach the home page',()=>{
 const {run}=app(state);
 const doc={client:'Família Araújo',address:'Rua 1',contact:'912345678',date:'2026-10-20',topics:['Ar condicionado'],brand:'LG',margin:20,vat:23,status:'aceite',validity:30,obra:'o1',lines:[{kind:'Equipamento',description:'Split',value:1000,quantity:1,unit:'un.'}]};
 const ev=[{id:1,kind:'enviado',note:'WhatsApp',at:'2026-10-20T10:00:00Z',read:true},{id:2,kind:'visto',note:'',at:'2026-10-20T18:40:00Z',read:true},{id:3,kind:'pdf',note:'',at:'2026-10-20T18:41:00Z',read:true},{id:4,kind:'adjudicar',note:'',at:'2026-10-21T09:00:00Z',read:true},{id:5,kind:'pensar',note:'Falar com a família',at:'2026-10-22T09:00:00Z',read:false}];
 run(`quoteRows=[{id:3,document:${JSON.stringify(doc)},events:${JSON.stringify(ev)}},{id:4,document:${JSON.stringify({...doc,status:'enviado',obra:undefined})},events:[{id:6,kind:'visto',at:'2026-10-22T09:00:00Z',read:true}]}]`);
 const home=run('vHome()');assert.match(home,/Respostas de clientes \(1\)/);assert.match(home,/q-pensar">A pensar/);assert.match(home,/q-new">Novo/);
 const list=run("V.tab='orc';quoteDraft=null;quoteClient=null;vQuotes()");assert.match(list,/Respostas novas de clientes/);assert.match(list,/Resposta nova/);
 run("quoteClient=quoteClients()[0].key");assert.match(run('vQuotes()'),/q-visto">Visto/);
 run('quoteOpen(3)');const ed=run('quoteEditor()');
 assert.match(ed,/Acompanhamento do cliente/);assert.match(ed,/A pensar/);assert.match(ed,/«Falar com a família»/);assert.match(ed,/O cliente tinha adjudicado e mudou para «A pensar»/);
 assert.match(ed,/O cliente abriu o PDF/);assert.match(ed,/Enviado por WhatsApp/);assert.match(ed,/Respondeu: Adjudicado/);
 assert.equal(run('quoteUnread().length'),0,'opening the quote marks the answer as seen');
});
test('leads: colored stages, optional fields, a quote prefilled from the lead and its quotes listed',()=>{
 const leads=[{id:'l1',name:'Ana Costa',contact:'913000000',email:'ana@exemplo.pt',address:'Rua A, Ponte de Lima',brand:'LG',stage:'perdido',solutions:['Ar condicionado','Painéis fotovoltaicos','Carregador automóvel'],call:'nao',house:'Moradia',date:'2026-10-20'},
  {id:'l2',name:'Rui',stage:'nova',solutions:[],date:'2026-10-21'}];
 const {run}=app({...state,leads});
 const list=run("V.tab='leads';vLeads()");
 assert.match(list,/lead-row lead-nova/);assert.match(list,/data-la="lt" data-id="no">Não atendeu/,'own tab for not answered');assert.match(run("V.lt='no';vLeads()"),/lead-row lead-perdido/);run("V.lt=''");
 run("V.ls='perdido'");assert.ok(!run('leadsList()').includes('Rui'));run("V.ls='';V.lq='costa'");assert.ok(!run('leadsList()').includes('Rui'));run("V.lq=''");
 // Nothing is required: an empty new lead saves with today's date.
 run("leadDraft=leadNew();leadDraft.name='  Teste ';leadDraft.date='';leadSave()");
 assert.equal(run("S.leads.at(-1).name"),'Teste');assert.equal(run("S.leads.at(-1).date"),run('leadToday()'));
 run("leadOpen('l1')");const ed=run('vLeads()');
 assert.match(ed,/Fatura elétrica/);assert.match(ed,/lead-ed lead-perdido/);assert.match(ed,/Orçamentos desta lead/);
 run("leadDraft.solutions=['VMC']");assert.ok(!run('vLeads()').includes('Fatura elétrica'),'the electricity bill only shows for PV');
 run("leadOpen('l1');quoteRows=[{id:7,document:{client:'Ana Costa',date:'2026-10-22',topics:['VMC'],lines:[{kind:'Equipamento',description:'VMC',quantity:1,value:100}],margin:20,vat:23,lead:'l1'},events:[]},{id:8,document:{client:'Outro',date:'2026-10-22',topics:['VMC'],lines:[],margin:20,vat:23},events:[]}]");
 const qs=run('leadQuotesHtml(leadDraft)');assert.match(qs,/data-a="openquote" data-id="7"/);assert.match(qs,/data-la="pdf" data-id="7"/);assert.ok(!qs.includes('data-id="8"'));
 run('leadQuote()');
 assert.equal(run('V.tab'),'orc');assert.equal(run('quoteDraft.client'),'Ana Costa');assert.equal(run('quoteDraft.contact'),'913000000');assert.equal(run('quoteDraft.lead'),'l1');assert.equal(run('quoteDraft.brand'),'LG');
 assert.deepEqual([...run('quoteDraft.topics')],['Ar condicionado','UPAC (fotovoltaico)','Carregador automóvel']);
 assert.match(run('quoteEditor()'),/Lead Ana Costa/);
 // Global search also finds leads.
 run("quoteDraft=null;V.gq='ana costa'");assert.match(run('globalRes()'),/Leads \(1\)/);
});
test('leads advance with their quotes, never go back and a lost lead stays lost',()=>{
 const {run}=app({...state,leads:[{id:'a',stage:'triagem',solutions:[]},{id:'b',stage:'perdido',solutions:[]},{id:'c',stage:'ganho',solutions:[]}]});
 run("leadFromQuote({lead:'a'},'orcamento')");assert.equal(run("S.leads[0].stage"),'orcamento');
 run("leadFromQuote({lead:'a'},'enviada')");assert.equal(run("S.leads[0].stage"),'enviada');
 run("leadFromQuote({lead:'a'},'orcamento')");assert.equal(run("S.leads[0].stage"),'enviada');
 run("leadFromQuote({lead:'b'},'ganho')");assert.equal(run("S.leads[1].stage"),'perdido');
 run("leadFromQuote({lead:'c'},'enviada')");assert.equal(run("S.leads[2].stage"),'ganho');
 assert.equal(run("leadQuoteStage({status:'rascunho'},[{kind:'adjudicar'}])"),'ganho');
 assert.equal(run("leadQuoteStage({status:'enviado'},[])"),'enviada');
});
test('leads merge between devices like jobs',()=>{
 const {run}=app(state);
 const out=run(`EnatSync.merge({ts:2,obras:[],tx:[],inv:[],leads:[{id:'x',name:'Telemóvel',u:5}]},{ts:1,obras:[],tx:[],inv:[],leads:[{id:'y',name:'PC',u:4}],del:{}})`);
 assert.deepEqual([...out.leads.map(l=>l.id)].sort(),['x','y']);
});

test('leads received by email appear as Leads novas until marked as received, called or moved to another stage',()=>{
 const {run}=app(state);
 const inbox=JSON.stringify([{id:'meta-x',src:'meta',received:'2026-10-31T10:00:00Z',name:'Nando Costa',contact:'+351927386939',email:'n@x.pt',house:'Moradia',timing:'Já',stage:'nova',solutions:[],call:'',date:'2026-10-31'}]);
 assert.equal(run(`leadInbox(${inbox})`),true);assert.equal(run(`leadInbox(${inbox})`),false,'not added twice');
 const main=run('vLeads()');assert.ok(!main.includes('lead-row lead-email'),'new leads only in their own tab');assert.match(main,/data-id="novas">Novas <span class="lead-seg-n">1/);assert.ok(!run('vHome()').includes('lead-row'),'the list of new leads is not on the home screen (the dashboard shows only how many)');
 const list=run("V.lt='novas';vLeads()");assert.match(list,/Leads novas \(1\)/);assert.match(list,/lead-row lead-email/);assert.match(list,/lead-src-email">Email</);run("V.lt=''");
 run("leadOpen('meta-x')");assert.match(run('vLeads()'),/Marcar como recebida/);
 run("leadDraft.seen=true;leadSave();leadDraft=null");const after=run('vLeads()');
 assert.ok(!after.includes('Leads novas'));assert.match(after,/lead-row lead-nova/);assert.ok(!after.includes('Sincronizada do Outlook'));
 run("S.leads[0].seen=false;S.leads[0].call='nao'");assert.ok(!run('vLeads()').includes('Leads novas'));assert.match(run("V.lt='no';vLeads()"),/Nando Costa/);run("V.lt=''");
 run("S.leads[0].call='';S.leads[0].stage='contacto'");assert.ok(!run('leadsNewHtml()'));
 run("S.leads=[];S.del={'leads:meta-x':Date.now()}");assert.equal(run(`leadInbox(${inbox})`),false,'deleted leads stay deleted');
});
test('the leads list shows 10 and «Mostrar mais» opens all of them in columns of 20',()=>{
 const leads=Array.from({length:45},(_,i)=>({id:'l'+i,name:'Cliente '+i,stage:'contacto',solutions:[],date:'2026-10-'+String(1+i%28).padStart(2,'0')}));
 const {run}=app({...state,leads});
 const list=run("V.tab='leads';vLeads()");
 assert.equal((list.match(/data-la="open"/g)||[]).length,10);assert.match(list,/Mostrar mais \(35\)/);
 run("V.lall='todas'");const all=run('vLeads()');
 assert.equal((all.match(/data-la="open"/g)||[]).length,45);assert.equal((all.match(/class="lead-col"/g)||[]).length,3);assert.match(all,/41–45/);
 run("V.lq='Cliente 44'");const found=run('leadsList()');assert.match(found,/Cliente 44/);assert.ok((found.match(/data-la="open"/g)||[]).length<45);
});

test('leads that did not answer move to their own column, with call day, contact time and a due reminder',()=>{
 const past=new Date(Date.now()-6e4),fut=new Date(Date.now()+36e5),loc=d=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,16);
 const leads=[{id:'n1',name:'Rita Nunes',contact:'915 000 000',stage:'contacto',solutions:[],call:'nao',callDay:'2026-11-01',callAt:loc(past),date:'2026-10-30'},
  {id:'n2',name:'Paulo Sá',stage:'contacto',solutions:[],call:'nao',callAt:loc(fut),date:'2026-10-30'},
  {id:'a1',name:'Luís Mota',stage:'contacto',solutions:[],call:'atendeu',date:'2026-10-29'}];
 const {run,els}=app({...state,leads},{session:'s'});
 run("V.tab='leads'");
 const main=run('leadsList()'),side=run('leadsNoHtml()');
 assert.ok(!main.includes('Rita Nunes')&&!main.includes('Paulo Sá'),'not answered leads leave the main table');assert.match(main,/Luís Mota/);
 assert.match(side,/Não atendeu \(2\)/);assert.match(side,/data-ln="callDay" data-id="n1" value="2026-11-01"/);assert.match(side,/data-ln="callAt"/);
 assert.ok(side.indexOf('Rita Nunes')<side.indexOf('Paulo Sá'),'nearest contact time first');
 assert.match(run('vLeads()'),/Não atendeu <span class="lead-seg-n">2<\/span>/,'tab shows how many');assert.match(run("V.lt='no';vLeads()"),/id="lno"/);run("V.lt=''");
 assert.equal(run("leadDue().map(l=>l.id).join()"),'n1');
 run('leadRemind()');assert.match(els['lead-alert'].innerHTML,/Ligar a Rita Nunes/);assert.match(els['lead-alert'].innerHTML,/tel:915000000/);
 run("S.leads[0].callDone=S.leads[0].callAt;leadRemind()");assert.equal(els['lead-alert'].innerHTML,'');
 // Registering a «Não atendeu» call fills today's date and shows the call-back time.
 run("leadOpen('a1');leadDraft.calls.push(leadCallNew('nao'));leadCallsDerive(leadDraft)");
 assert.equal(run('leadDraft.call'),'nao');assert.equal(run('leadDraft.callDay'),run('leadToday()'));
 assert.match(run('vLeads()'),/horário em que o cliente quer ser contactado/);
});

test('lead editor has the campaign fields and a visit date for scheduled visits',()=>{
 const {run}=app({...state,leads:[{id:'v1',name:'Ana Lima',stage:'visita',solutions:[],heating:'Botija de gás',timing:'O mais rápido possível',date:'2026-11-01'}]});
 run("V.tab='leads';leadOpen('v1')");const ed=run('vLeads()');
 assert.match(ed,/Que sistema usa hoje para aquecer a água\?/);assert.match(ed,/value="Botija de gás"/);
 assert.match(ed,/Quando pretende fazer a instalação\?/);assert.match(ed,/Data e hora da visita/);
});

test('call alerts close on any action and stay in the notification history',()=>{
 const past=new Date(Date.now()-6e4),loc=d=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,16);
 const {run,els}=app({...state,leads:[{id:'n1',name:'Rita Nunes',contact:'915 000 000',stage:'contacto',solutions:[],call:'nao',callAt:loc(past),date:'2026-10-30'}]},{session:'s'});
 run('leadRemind()');assert.match(els['lead-alert'].innerHTML,/Ligar a Rita Nunes/);assert.match(els['lead-alert'].innerHTML,/data-lr="dismiss"/);
 assert.equal(run('notifUnread()'),1);run('notifBell()');assert.match(els.bell.innerHTML,/bell-n">1</);
 // «Abrir lead» (ou qualquer outro botão do aviso) fecha o aviso, mas a notificação fica no histórico.
 run("notifClose(leadCallNotif(S.leads[0]));leadRemind()");assert.equal(els['lead-alert'].innerHTML,'');
 assert.equal(run('S.notifs.length'),1);assert.equal(run('notifUnread()'),0);
 run("notifOpen=true");const p=run('notifPanel()');assert.match(p,/Ligar a Rita Nunes/);assert.match(p,/Marcar como não lida/);assert.match(p,/Apagar todas/);
 // Apagada do histórico, não volta a aparecer.
 run("S.notifs=[];save();leadRemind()");assert.equal(run('S.notifs.length'),0);assert.equal(els['lead-alert'].innerHTML,'');
 // Leads novas recebidas por email também ficam no histórico.
 run(`leadInbox([{id:'meta-z',src:'meta',received:'2026-11-02T18:40:00Z',name:'Antonio Cacais',contact:'+351968185974',heating:'Botija de gás',stage:'nova',solutions:[],call:'',date:'2026-11-02'}])`);
 assert.match(run('notifPanel()'),/Nova lead: Antonio Cacais/);
});

test('calendar lists calls, visits and maintenance and marks each as contacted or not',()=>{
 const loc=d=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,16),fut=loc(new Date(Date.now()+864e5)),fut2=loc(new Date(Date.now()+2*864e5));
 const {run}=app({...state,leads:[{id:'n1',name:'Rita Nunes',contact:'915000000',stage:'contacto',solutions:[],call:'nao',callAt:fut,date:'2026-10-30'},
  {id:'v1',name:'Ana Lima',stage:'visita',solutions:[],visitAt:fut2,address:'Rua A',date:'2026-10-30'},{id:'v2',name:'Sem Data',stage:'visita',solutions:[],date:'2026-10-30'}]},{session:'s'});
 assert.equal(run("calEvents().map(e=>e.kind).sort().join()"),'call,man,visit');
 run("V.tab='cal'");const cal=run('vCal()');
 assert.match(cal,/Calendário/);assert.match(cal,/Rita Nunes/);assert.match(cal,/Ana Lima/);assert.match(cal,/Visitas sem data \(1\)/);assert.match(cal,/Contactado/);assert.match(cal,/Não contactado/);
 assert.match(cal,/Por contactar/,'the past maintenance without status is overdue');
 run(`calSet('lead','n1','call|${fut}','sim')`);assert.equal(run("S.leads[0].callDone===S.leads[0].callAt"),true);assert.equal(run(`calEvents().find(e=>e.kind==='call').st`),'sim');
 run(`calSet('lead','n1','call|${fut}','nao')`);assert.equal(run(`calEvents().find(e=>e.kind==='call').st`),'nao');assert.equal(run("S.leads[0].callDone"),'');
 run(`calSet('obra','o2','man|2026-10-01','sim')`);assert.equal(run("S.obras[1].ct['man|2026-10-01']"),'sim');assert.ok(!run('vCal()').includes('Por contactar'));
 run(`V.cd='${fut2.slice(0,10)}'`);assert.match(run('vCal()'),/Ana Lima/);
});

test('a lead keeps every call with its day, result and notes, newest first, and old single calls become the first call',()=>{
 const {run}=app({...state,leads:[{id:'h1',name:'Hugo Reis',stage:'contacto',solutions:[],call:'nao',callDay:'2026-11-02',date:'2026-11-01'}]});
 run("V.tab='leads';leadOpen('h1')");
 assert.equal(run('leadDraft.calls.length'),1,'the old call becomes the first in the history');
 assert.match(run('vLeads()'),/Chamada 1 · /);
 run("leadDraft.calls.push({id:'c2',day:'2026-11-05',time:'10:15',result:'atendeu',notes:'Quer orçamento para AC\\nLigar depois'})");
 run("leadDraft.calls.push({id:'c3',day:'2026-11-04',time:'18:00',result:'nao',notes:''})");
 run('leadSave()');
 const l=run("S.leads.find(x=>x.id==='h1')");
 assert.equal(l.calls.length,3);assert.equal(l.call,'atendeu','the latest call sets the result');assert.equal(l.callDay,'2026-11-05');
 run("leadOpen('h1');leadCallOpen.add('c2')");const ed=run('vLeads()');
 assert.match(ed,/Chamadas \(3\)/);assert.match(ed,/Quer orçamento para AC/);assert.match(ed,/data-ci="c2" open/);
 assert.ok(ed.indexOf('data-ci="c2"')<ed.indexOf('data-ci="c3"')&&ed.indexOf('data-ci="c3"')<ed.indexOf('data-ci="c0"'),'newest call first');
 assert.match(run("leadRow(S.leads.find(x=>x.id==='h1'))"),/3 chamadas/);
});

test('company screen: blank profile suggests credentials to fill, and the quote terms use it without the IBAN',()=>{
 const {run}=app(state);
 run("V.tab='emp'");const html=run('vEmp()');
 assert.match(html,/Técnico certificado em gases fluorados/);assert.doesNotMatch(html,/Semanas livres para instalação/);assert.match(html,/1 obra concluída/);
 assert.doesNotMatch(run("quoteTerms({validity:30}).join('|')"),/IBAN/);
 run("globalThis.ENAT_EMPRESA={garantiaEquip:'5 anos',semanas:['2099-03-04'],credenciais:[{nome:'DGEG',numero:'n.º 77'},{nome:'Sem n.º',numero:''}],contacto:{nome:'Ana Reis'}}");
 const t=run("quoteTerms({validity:30}).join('|')");
 assert.match(t,/Garantia dos equipamentos: 5 anos/);assert.match(t,/Prazo de instalação: a combinar depois da adjudicação/);assert.doesNotMatch(t,/semana de/);assert.doesNotMatch(t,/DGEG: n\.º 77/);assert.doesNotMatch(t,/Sem n\.º/);
 assert.match(run("quoteWaText([{client:'Rui',id:1,date:'2026-11-22',topics:['VMC'],brand:'',lines:[],validity:15}],['https://x/1'])"),/Sou Ana Reis, da Enat[\s\S]*Ana Reis\nEnat/);
});

test('job photos screen: several categories per job, legacy photos kept, and only finished jobs with consent are visible',()=>{
 const {run}=app({...state,obras:[...state.obras,{id:'o3',name:'AC',client:'Rui',status:'concluida',address:'Rua Nova 5, 4990-062 Ponte de Lima'}]});
 run("V.tab='obras';V.obra='o3';V.seg='fotos'");const html=run('vObra()');
 assert.match(html,/Categorias da obra/);assert.match(html,/O cliente autorizou/);assert.match(html,/Bomba de calor AQS/);
 run("pfStart(S.obras[2])");assert.equal(run('S.obras[2].port.local'),'Ponte de Lima');assert.equal(run('S.obras[2].port.cp'),'4990');
 run("Object.assign(S.obras[2].port,{ok:true,descricao:'Multisplit e AQS',cats:[{tipo:'Ar condicionado',titulo:'',fotos:['abcdefgh1']},{tipo:'Bomba de calor AQS',titulo:'AQS 200 L',fotos:['abcdefgh3']},{tipo:'UPAC',titulo:'',fotos:[]}]});S.obras[0].port={fotos:['abcdefgh2'],tipo:'VMC',titulo:'x',local:'y',ok:true}");
 const pub=JSON.parse(run('JSON.stringify(pfPublic())'));
 assert.deepEqual(pub.map(w=>[w.id,w.grupo,w.tipo,w.ok]),[['o1-0','o1','VMC',false],['o3-0','o3','Ar condicionado',true],['o3-1','o3','Bomba de calor AQS',true]],'one entry per category with photos; a job in progress is not shown yet; the old single-category format still works');
 assert.equal(pub[1].titulo,'Ar condicionado em Ponte de Lima','a default title');assert.equal(pub[2].descricao,'Multisplit e AQS');
 assert.ok(!JSON.stringify(pub).includes('Rui')&&!JSON.stringify(pub).includes('Rua Nova'),'no client name or address');
});

test('photos for the site without a job in the app: kept on the server only and published as solo',()=>{
 const {run}=app(state);
 run("PF_SOLO=[{id:'sabc123',cats:[{tipo:'UPAC',titulo:'',fotos:['abcdefgh9']}],local:'Arcos de Valdevez',cp:'4970',mes:'2026-10',descricao:'12 painéis',ok:true}];V.tab='site'");
 const html=run('vSite()');assert.match(html,/Fotos para o site/);assert.match(html,/Nova obra para o site/);assert.match(html,/UPAC em Arcos de Valdevez/);
 run("V.pfs='sabc123'");assert.match(run('vSite()'),/Eliminar esta obra do site/);
 const pub=JSON.parse(run('JSON.stringify(pfPublic())')).filter(w=>w.solo);
 assert.deepEqual(pub.map(w=>[w.id,w.grupo,w.ok,w.descricao]),[['sabc123-0','sabc123',true,'12 painéis']]);
 assert.ok(!JSON.parse(run('JSON.stringify(S)')).sabc123,'not stored in the app data');
});

test('lead questionnaire: link buttons on the lead, and answers fill empty fields without overwriting',()=>{
 const {run}=app({...state,leads:[{id:'L1',name:'Maria Silva',contact:'912345678',email:'m@x.pt',stage:'nova',solutions:['VMC'],address:'',timing:'Já escrito',calls:[]}]});
 run("V.tab='leads';leadOpen('L1')");const html=run('leadEditor()');
 assert.match(html,/Pedir detalhes ao cliente/);assert.match(html,/Enviar por WhatsApp/);assert.match(html,/Enviar por email/);
 assert.match(run("pedText(S.leads[0],'https://x/pedido/abc')"),/Olá Maria, sou João Lima, da Enat[\s\S]*2 minutos[\s\S]*https:\/\/x\/pedido\/abc/);
 run("pedApply(S.leads[0],{sol:['Ar condicionado'],a:{ac_div:'2',ac_rooms:[{t:'Sala',m2:30},{t:'Quarto',m2:12}],casa:'Moradia',prazo:'Dentro de 1 mês'},gama:'media',morada:'Rua 1',cp:'4990-062',local:'Ponte de Lima',notas:'',fotos:[],at:1})");
 const l=JSON.parse(run('JSON.stringify(S.leads[0])'));
 assert.equal(l.address,'Rua 1, 4990-062 Ponte de Lima');assert.deepEqual(l.solutions,['VMC','Ar condicionado']);assert.equal(l.house,'Moradia');
 assert.equal(l.timing,'Já escrito','does not overwrite what was typed');assert.equal(l.area,'Sala 30 m², Quarto 12 m²');assert.equal(l.stage,'triagem');
 run("leadOpen('L1')");const after=run('leadEditor()');assert.match(after,/Respondeu a/);assert.match(after,/Gama preferida/);assert.match(after,/Equilíbrio/);
});

test('lead shows the suggested equipment calculated from the client answers',()=>{
 const {run}=app({...state,leads:[{id:'L2',name:'Rui',stage:'triagem',solutions:['Ar condicionado'],calls:[],pedido:{resp:{sol:['Ar condicionado'],a:{},gama:'',morada:'',cp:'',local:'',notas:'',fotos:[],at:1},sug:[{titulo:'Ar condicionado',linhas:['Sala (30 m²): 3,5 kW · 12 000 BTU'],nota:'Carga por divisão'}]}}]});
 run("V.tab='leads';leadOpen('L2')");const html=run('leadEditor()');
 assert.match(html,/Equipamentos sugeridos/);assert.match(html,/12 000 BTU/);assert.match(html,/primeira estimativa/);
});

test('a quote made from a lead with answers fills the AI box with the answers and the calculated sizes, and keeps the tier',()=>{
 const {run}=app({...state,leads:[{id:'L3',name:'Rita',contact:'912',stage:'triagem',solutions:['Ar condicionado'],calls:[],pedido:{resp:{sol:['Ar condicionado'],a:{ac_div:'2',ac_rooms:[{t:'Sala',m2:30},{t:'Quarto',m2:12}],ano:'Depois de 2015'},gama:'qualidade',morada:'Rua 1',cp:'4990-062',local:'Ponte de Lima',notas:'',fotos:[],at:1},sug:[{titulo:'Ar condicionado',linhas:['Sala (30 m²): 3,5 kW · 12 000 BTU']}]}}]});
 run("V.tab='leads';leadOpen('L3');leadQuote()");
 assert.equal(run('quoteDraft.gama'),'qualidade');
 const t=run('quoteAiLeadText(quoteDraft)');
 assert.match(t,/Que divisões e com que área\?: Sala 30 m², Quarto 12 m²/);assert.match(t,/EQUIPAMENTOS CALCULADOS[\s\S]*12 000 BTU/);assert.match(t,/Ano aproximado da casa: Depois de 2015/);
 assert.match(run('aiSection()'),/<option value="qualidade" selected>Máxima qualidade/);
});

test('leads that answered the questionnaire get their own section until opened',()=>{
 const {run}=app({...state,leads:[{id:'L5',name:'Sofia',stage:'triagem',solutions:[],calls:[],pedido:{resp:{sol:['VMC'],a:{},local:'Arcozelo',fotos:['abcdefgh1'],at:Date.now()}}},{id:'L6',name:'Tiago',stage:'nova',solutions:[],calls:[]}]});
 run("V.tab='leads'");
 const html=run('vLeads()');assert.match(html,/Novidades dos clientes \(1\)/);assert.match(html,/Sofia[\s\S]*VMC · Arcozelo[\s\S]*1 foto/);
 assert.match(run('vHome()'),/Novidades dos clientes/);
 run("leadOpen('L5');leadDraft=null");
 assert.doesNotMatch(run('vLeads()'),/Novidades dos clientes/,'gone once opened');
});

test('installed equipment per job: serial number, warranty, brand app, remote access consent, and search by serial number',()=>{
 const st=JSON.parse(JSON.stringify(state));st.obras=[{id:'o9',name:'Casa Silva',client:'Ana Silva',status:'concluida',valor:2000,equip:[],eqs:[{id:'e1',tipo:'Bomba de calor AQS',marca:'Energie',modelo:'Aquapura 200',sn:'ENG123XY',check:'',instalado:'2026-11-01',garantiaAte:'2029-11-01',app:'Smart Life',conta:'ana@x.pt',remoto:true,notas:''}]}];
 const {run}=app(st);
 const html=run("V.tab='obras';V.obra='o9';V.seg='equip';vObra()");
 assert.match(html,/Equipamentos \(1\)/);assert.match(html,/Bomba de calor AQS · Energie Aquapura 200/);assert.match(html,/SN ENG123XY/);assert.match(html,/Garantia até/);assert.match(html,/Acesso remoto/);
 assert.match(html,/abra a app <b>Smart Life<\/b>/);
 const r=run("EnatGestao.search(S,[],'eng123xy')");assert.equal(r.obras.length,1,'found by serial number');
});
test('material per job: list from the accepted quote grouped by supplier, order message, and what has arrived',()=>{
 const {run}=app(state);
 run(`S.obras[0].material=matFromQuote({lines:[
  {kind:'Equipamento',description:'Bomba de calor 200 L',quantity:1,unit:'un.',value:900,catalog:{brand:'Energie',ref:'AQ200'}},
  {kind:'Material',description:'Tubo multicamada 20x2',quantity:8,unit:'m',value:2,catalog:{brand:'Sanitop',ref:'MC20'}},
  {kind:'Material',description:'Válvula misturadora',quantity:1,unit:'un.',value:40,catalog:{brand:'S. Energias',src:'Sanitop'}},
  {kind:'Mão de obra',description:'Montagem',quantity:1,value:300}]})`);
 assert.equal(run('S.obras[0].material.length'),3,'labour is not material');
 run("V.obra='o1';V.seg='material'");let h=run('vObra()');
 assert.match(h,/Material \(0\/3\)/);assert.match(h,/<b>Sanitop<\/b><span>0 de 2 chegaram/);assert.match(h,/<b>Energie<\/b>/);
 assert.match(h,/wa\.me\/\?text=[^"]*Tubo%20multicamada%2020x2%20\(ref\.%20MC20\)/);assert.match(h,/Marcar 2 como encomendados/);
 run("S.obras[0].material[1].estado='chegou'");h=run('vObra()');assert.match(h,/1 de 2 chegaram/);assert.match(h,/Material \(1\/3\)/);
 run("V.obra=null;V.tab='enc'");const g=run('vMaterial()');assert.match(g,/2 por encomendar/);assert.match(g,/Moradia T3/);assert.doesNotMatch(g,/Tubo multicamada/,'arrived items hidden by default');
 assert.match(run('vHome()'),/data-id="enc"/);
 // A marca já usada com um fornecedor é lembrada para a próxima lista.
 run("S.obras[0].material[0].forn='Climafrio'");assert.equal(run("matFromQuote({lines:[{kind:'Equipamento',description:'Outra',catalog:{brand:'Energie'}}]})[0].forn"),'Climafrio');
});
test('home dashboard: business numbers that open their page, 12-month chart and leads by stage; the logo goes to Início',()=>{
 const {run}=app(state);
 const h=run('vHome()');
 for(const l of ['Recebido este mês','Resultado do mês','Recebido este ano','Por receber','Obras em curso','Leads novas','Orçamentos à espera','Taxa de aceitação'])assert.ok(h.includes(l),l);
 assert.match(h,/class="dash-k[^"]*" data-a="tab" data-id="rel"/);assert.match(h,/Últimos 12 meses/);
 assert.match(html,/<button class="logo-btn" data-a="tab" data-id="home" aria-label="Ir para o Início"><img src="\/enat-logo.png"/);
 assert.match(html,/<nav><button class="logo-btn nav-logo" data-a="tab" data-id="home"/);
});
test('Equipamentos tab: every installed unit from every job, warranty status, search by serial number and filters',()=>{
 const {run}=app(state);
 run(`S.obras[0].eqs=[{id:'e1',tipo:'Inversor',marca:'AlphaESS',modelo:'SMILE5',sn:'AL123',garantiaAte:'2020-01-01',remoto:true,app:'AlphaCloud'},{id:'e2',tipo:'Bomba de calor AQS',marca:'Energie',sn:'EN9',garantiaAte:'2099-01-01'}];S.obras[1].eqs=[{id:'e3',tipo:'VMC',marca:'Ekallor',garantiaAte:''}]`);
 run("V.tab='equip'");let h=run('vEquipamentos()');
 assert.match(h,/<h1>Equipamentos<\/h1>/);assert.match(h,/Inversor · AlphaESS SMILE5/);assert.match(h,/Fora de garantia/);assert.match(h,/Em garantia/);
 assert.match(h,/data-a="open" data-s="equip" data-id="o1" data-eqopen="e1"/);
 run("V.eqq='en9'");h=run('vEquipamentos()');assert.match(h,/Energie/);assert.doesNotMatch(h,/AlphaESS SMILE5/);
 run("V.eqq='';V.eqf='remoto'");h=run('vEquipamentos()');assert.match(h,/AlphaESS/);assert.doesNotMatch(h,/Ekallor/);
 assert.match(html,/\['equip','<span class="nl-l">Equipamentos<\/span>/);
});
test('AlphaESS panel: energy of the day with chart, and charge/discharge schedule forms after the system is linked',()=>{
 const {run}=app(state);
 run(`S.obras[0].eqs=[{id:'a1',tipo:'Inversor',marca:'AlphaESS',sn:'AL1',app:'AlphaCloud',remoto:true,alphaOk:true}]`);
 run(`EQ_LIVE.a1={dia:{dia:'2026-11-24',energia:{epv:21.4,eInput:3.1},potencia:[{uploadTime:'2026-11-24 12:00:00',ppv:3000,load:900,cbat:70}]},cfg:{carga:{gridCharge:1,timeChaf1:'02:00',timeChae1:'05:30',timeChaf2:'00:00',timeChae2:'00:00',batHighCap:90},descarga:{ctrDis:0,timeDisf1:'00:00',timeDise1:'00:00',timeDisf2:'00:00',timeDise2:'00:00',batUseCap:10}}}`);
 const h=run('eqRemoto(S.obras[0].eqs[0],0)');
 assert.match(h,/Produção solar/);assert.match(h,/21,4 kWh/);assert.match(h,/<polyline points=/);
 assert.match(h,/data-acfg="timeChaf1" data-t="carga" data-i="0" value="02:00"/);assert.match(h,/data-acfg="gridCharge" data-t="carga" data-i="0" checked/);
 assert.match(h,/data-acfg="batUseCap" data-t="descarga" data-i="0" value="10"/);assert.match(h,/uma vez a cada 24 horas/);
});
test('leads search finds a lead in any tab or stage and says where it is', () => {
 const {run} = app({...state, leads: [
  {id: 'la', name: 'Ana Sousa', contact: '912111222', stage: 'contacto', call: 'nao', date: '2026-11-20'},
  {id: 'lb', name: 'Bruno Costa', contact: '933444555', stage: 'nova', src: 'meta', date: '2026-11-21'},
  {id: 'lc', name: 'Carla Dias', contact: '966777888', stage: 'enviada', date: '2026-11-22'}]});
 run("V.tab='leads';V.lt='novas';V.lq='912111'");
 const novas = run('leadsList()');
 assert.match(novas, /Ana Sousa/, 'a «Não atendeu» lead is found from the «Novas» tab');
 assert.match(novas, /Está em: <b>Não atendeu<\/b>/);
 run("V.lt='';V.ls='ganho';V.lq='carla'");
 const main = run('leadsList()');
 assert.match(main, /Carla Dias/, 'the stage filter does not hide search results');
 assert.match(main, /Leads · Proposta enviada/);
 run("V.lt='no';V.lq='bruno'");
 assert.match(run('leadsNoHtml()'), /Bruno Costa[\s\S]*Está em: <b>Novas<\/b>/);
 run("V.lq=''");assert.doesNotMatch(run('leadsNoHtml()'), /Resultados em todas/);
});
test('lead page: emails exchanged with the client and the WhatsApps opened from the app', async () => {
 const fetch = async (u) => String(u).includes('/api/email/conversa?email=ana%40exemplo.pt')
  ? new Response(JSON.stringify({configurado: true, emails: [{id: 'enviado-7', tipo: 'enviado', data: '2026-11-24T10:00:00Z', assunto: 'Proposta ORC 2026/0090', texto: 'Segue a proposta.', anexos: ['Orcamento.pdf']}, {id: 'recebido-3', tipo: 'recebido', data: '2026-11-25T09:00:00Z', assunto: 'Re: Proposta', texto: 'Obrigada, vou ver.', anexos: []}]}))
  : Promise.reject(new Error('offline'));
 const {run} = app({...state, leads: [{id: 'la', name: 'Ana', email: 'ana@exemplo.pt', contact: '+351 912 111 222', stage: 'enviada', solutions: []}]}, {fetch});
 run("V.tab='leads';leadDraft=structuredClone(S.leads[0])");
 assert.match(run('leadEmailsHtml(leadDraft)'), /A procurar emails/);
 await new Promise((r) => setTimeout(r, 20));
 const h = run('leadEmailsHtml(leadDraft)');
 assert.match(h, /Emails \(2\)/); assert.match(h, /Proposta ORC 2026\/0090/); assert.match(h, /Enviado ·/); assert.match(h, /Recebido ·/); assert.match(h, /📎 1/);
 run("LE_OPEN.add('recebido-3')"); assert.match(run('leadEmailsHtml(leadDraft)'), /Obrigada, vou ver\./);
 assert.match(run('leadWaHtml(leadDraft)'), /Ainda não abriu o WhatsApp/);
 run("leadWaMark('351912111222','Proposta')");
 assert.equal(run('S.leads[0].wa.length'), 1);
 assert.match(run('leadWaHtml(leadDraft)'), /WhatsApp \(1\)[\s\S]*Proposta[\s\S]*Aberto para envio/);
 run("leadWaMark('966000000','Outra')"); assert.equal(run('S.leads[0].wa.length'), 1, 'other numbers do not count');
 run("leadDraft={...leadDraft,email:''}"); assert.match(run('leadEmailsHtml(leadDraft)'), /Preencha o email do cliente/);
});
test('quotes page: search finds quotes by client, number or equipment', () => {
 const {run} = app(state);
 run(`quoteRows=[{id:54,document:{client:'Filipa Fernandes',contact:'912000111',email:'filipa@x.pt',date:'2026-11-09',topics:['Ar condicionado'],brand:'Daikin',lines:[{description:'Daikin Perfera 3,5 kW',quantity:1,value:900}],vat:23,margin:20},events:[]},{id:60,document:{client:'Rui Costa',contact:'933',date:'2026-11-12',topics:['Bomba de calor AQS'],lines:[{description:'Bomba de calor 200 L',quantity:1,value:1500}],vat:23,margin:20},events:[]}]`);
 run("V.tab='orc';V.qq=''");assert.match(run('vQuotes()'), /id="qq"/);assert.match(run('vQuotes()'), /<h2>Clientes<\/h2>/);
 run("V.qq='perfera'");const a=run('vQuotes()');assert.match(a,/Resultados \(1\)/);assert.match(a,/Filipa Fernandes/);assert.doesNotMatch(a,/Rui Costa/);
 run("V.qq='0060'");assert.match(run('vQuotes()'),/Rui Costa/);
 run("V.qq='nada disto'");assert.match(run('vQuotes()'),/Nenhum orçamento encontrado/);
});
test('heat pump sizing: losses, radiators at the flow temperature, DHW tank and the package from the price tables', () => {
 const {run} = app(state);
 const c = JSON.parse(run(`JSON.stringify(bcCalc({...newBc(),text:0,expo:'1',area:100,pisos:1,pe:2.5,paredes:100,janelas:20,uParede:'1',uTelhado:'1',uJanela:'2',estore:'1',pav:'0.5',rph:'0.5',tida:55,aqs:true,pessoas:3,rads:[{tipo:'al600',qtd:10,elem:10}]}))`));
 assert.equal(Math.round(c.qTrans), 5400); assert.equal(Math.round(c.qVent), 850);
 assert.equal(Math.round(c.pAquec * 1000), 6875); assert.equal(Math.round(c.pNec * 1000), 7625);
 assert.equal(Math.round(c.pRadReal * 100), 714); assert.equal(c.aqsLitros, 150);
 assert.equal(run('bcAqsLitros(1)'), 150); assert.equal(run('bcAqsLitros(4)'), 200); assert.equal(run('bcAqsLitros(6)'), 300); assert.equal(run('bcAqsLitros(8)'), 400);
 // Mono client never gets a three-phase machine; at 65 °C only high-temperature machines; capacity × 0,85 above 45 °C.
 const k = JSON.parse(run(`(()=>{const b={...newBc(),area:150,pisos:2,tida:65,fase:'1',aqs:true,pessoas:4};const c=bcCalc(b),k=bcPick(c,bcCatalog(PRICE_TABLES),b);return JSON.stringify({p:c.pNec,n:k.bomba.nome,kw:k.bomba.kw,cap:k.bomba.cap,t:k.bomba.tmax,f:k.bomba.fase,aqs:k.aqs&&k.aqs.litros,all:k.allInOne,in:k.inercia&&k.inercia.litros,inMin:k.inMin,ops:k.opcoes.map(o=>o.fase+'/'+o.tmax)})})()`));
 assert.ok(k.cap >= k.p && Math.abs(k.cap - k.kw * 0.85) < 0.01); assert.equal(k.f, 1); assert.ok(k.t >= 65);
 assert.ok(k.ops.every((o) => o.startsWith('1/') && Number(o.split('/')[1]) >= 65));
 assert.ok(k.all || k.aqs >= 200, 'DHW tank of at least 200 L for 4 people'); assert.ok(k.in >= k.inMin);
 // Screen inside the quote: shown with the topic, adds the package as quote lines.
 run("V.tab='orc';quoteDraft=newQuote();quoteDraft.topics=['Bomba de calor climatização']");
 assert.match(run('quoteEditor()'), /Dimensionar bomba de calor/);
 run("quoteDraft.bc={...newBc(),aqs:true,pessoas:4}");
 const h = run('quoteEditor()'); assert.match(h, /Potência necessária/); assert.match(h, /Acumulador mínimo/); assert.match(h, /Adicionar conjunto completo ao orçamento/);
});
test('heat pump sizing: supplier catalogues count (power/litres in the model) and the installation kit comes from the material suppliers', () => {
 const {run} = app(state);
 run("globalThis.priceDisc=globalThis.priceDisc||((t,p)=>p&&p.disc!=null?Number(p.disc):Number(t.discount||0));globalThis.priceNet=globalThis.priceNet||((t,p)=>p&&p.net!=null?Number(p.net):Math.round(Number(p.price)*(1-Number(t.discount||0)/100)*100)/100)");
 run(`PRICE_TABLES.push({brand:'Sanipower',supplier:'sanipower',live:true,discount:0,products:[
  {group:['Bomba de calor climatização','Bombas de Calor'],maker:'Proteu',name:'Proteu Bomba Calor Queen Monobloco Monofásica R32',model:'AR101PA 10kW',price:3000,net:1500},
  {group:['Bomba de calor climatização','Bombas de Calor','Acumuladores'],maker:'Proteu',name:'Proteu Acumulador Báltico Inox Ligações Laterais',model:'1 Serpentina 200L',price:900,net:450},
  {group:['Aquecimento','Vasos'],maker:'Zilmet',name:'Vaso expansão aquecimento 18 L',price:60,net:30},
  {group:['Aquecimento','Segurança'],maker:'Caleffi',name:'Válvula segurança aquecimento 1/2 3 bar',price:20,net:10},
  {group:['Tubo','Multicamada'],maker:'X',name:'Tubo multicamada 32x3 rolo 50 m',price:250,net:125}]})`);
 const k = JSON.parse(run(`(()=>{const b={...newBc(),area:110,pisos:2,tida:45,fase:'1',aqs:true,pessoas:3};const cat=bcCatalog(quoteTables()),c=bcCalc(b),k=bcPick(c,cat,b);return JSON.stringify({bombas:cat.bombas.filter(x=>x.t.live).map(x=>x.kw),aqs:cat.aqs.filter(x=>x.t.live).map(x=>x.litros)})})()`));
 assert.deepEqual(k.bombas, [10]); assert.deepEqual(k.aqs, [200]);
 run("V.tab='orc';quoteDraft=newQuote();quoteDraft.topics=['Bomba de calor climatização'];quoteDraft.bc={...newBc(),area:110,pisos:2,tida:45,aqs:true,pessoas:3}");
 const lines = JSON.parse(run(`(()=>{const bc=quoteDraft.bc,c=bcCalc(bc),k=bcPick(c,bcCatalog(quoteTables()),bc);return JSON.stringify(aiResolve(bcKitItens(k,bc)).lines.map(l=>[l.description,l.value,l.quantity,l.kind,!!l.semPreco]))})()`));
 const vaso = lines.find((l) => /vaso/i.test(l[0]) && !/sanit/i.test(l[0])); assert.ok(vaso && vaso[1] > 0 && /Zilmet|18 L/.test(vaso[0]), 'expansion vessel priced from Sanipower: ' + JSON.stringify(vaso));
 const tubo = lines.find((l) => /multicamada 32/i.test(l[0])); assert.ok(tubo && tubo[1] > 0 && tubo[2] >= 12, 'pipe priced per metre');
 assert.ok(lines.some((l) => l[3] === 'Mão de obra'), 'labour line at the end');
});
test('lead page: send all the lead quotes at once, optionally with just the client page link', () => {
 const {run} = app({...state, leads: [{id: 'la', name: 'Ana', email: 'ana@x.pt', contact: '912111222', stage: 'enviada', solutions: []}]});
 run(`quoteRows=[1,2,3].map(i=>({id:90+i,document:{client:'Ana',contact:'912111222',lead:'la',date:'2026-11-2'+i,topics:['Ar condicionado'],lines:[{description:'AC',quantity:1,value:500}],vat:23,margin:20,validity:30},events:[]}))`);
 run("V.tab='leads';leadDraft=structuredClone(S.leads[0])");
 const h = run('leadQuotesHtml(leadDraft)');
 assert.match(h, /Enviar ao cliente/); assert.equal((h.match(/data-qw="pick" value="\d+" checked/g) || []).length, 3, 'all three ticked');
 assert.match(h, /Enviar só o link da página do cliente/); assert.match(h, /Preparar 3 orçamentos para WhatsApp/); assert.match(h, /Enviar 3 orçamentos por email/);
 const t = run(`quoteWaText(quoteRows.map(r=>({...r.document,id:r.id})),['https://p/1','https://p/2','https://p/3'],'https://p/pedido/abc')`);
 assert.match(t, /https:\/\/p\/pedido\/abc/); assert.doesNotMatch(t, /https:\/\/p\/1/); assert.match(t, /ORC 2026\/0091[\s\S]*ORC 2026\/0093/);
});

test('invoice items: choose what was used in the obra (metres of tube/cable) and keep the rest in stock',()=>{
 const {run}=app(structuredClone(state));
 run(`globalThis.d={kind:'inv',obra:'o1',date:'2026-03-01',base:'120',total:'147.6',items:stkPrep([
  lineItem({name:'Tubo multicamada 16 rolo 50m',qty:1,unit:'un',unit_price:100,total_no_vat:100,vat:23,cat:'Tubagem'}),
  lineItem({name:'Cabo H05VV-F 3G1,5',qty:100,unit:'m',unit_price:0.5,total_no_vat:50,vat:23,cat:'Cablagem',meters:100}),
  lineItem({name:'Válvula de esfera 1/2',qty:2,unit:'un',unit_price:10,total_no_vat:20,vat:23,cat:'Acessórios e fixação'})])}`);
 assert.equal(run('d.items[0].m'),50,'length read from the description');assert.equal(run('d.items[1].m'),100,'metres from the AI');
 assert.match(run('stkInvRows(d)'),/Metros gastos nesta obra/);
 // tudo gasto: o custo da obra é o total s/ IVA da fatura
 assert.equal(run('stkSplit(d,170).cb'),170);assert.equal(run('stkSplit(d,170).stock.length'),0);
 run("d.items[0].use=20;d.items[1].on=false;d.items[2].use=1");
 const r=run('stkSplit(d,170)');assert.equal(r.cb,50);assert.equal(r.stock.length,3);
 assert.equal(run('JSON.stringify(stkSplit(d,170).stock.map(s=>[s.unit,s.qty,s.cu]))'),JSON.stringify([['m',30,2],['m',100,0.5],['un',1,10]]));
 // guardar na obra: IVA continua a ser o da fatura inteira, o custo da obra só a parte gasta
 run("S.tx=S.tx.filter(x=>x.obra!=='o1'||x.type!=='fatura');const tx={id:'tf',obra:'o1',type:'fatura',total:209.1,base:170,iva:39.1,rate:23,fx:1,date:'2026-03-01'};S.tx.push(tx);stkGuardar(d,tx,'iv1')");
 assert.equal(run("calc(S.obras[0]).fb"),50);assert.equal(run("Math.round(calc(S.obras[0]).fi*100)/100"),11.5,'obra: IVA only of the part used');
 assert.ok(Math.abs(run("sumC(all()).fi")-run("S.tx.filter(x=>x.type==='fatura'||x.type==='mao_obra').reduce((a,x)=>a+x.iva,0)"))<0.01,'company IVA: whole invoices');
 assert.equal(run('stkDisp().length'),3);assert.match(run('stkGeral()'),/Tubo multicamada/);
 // usar 10 m de tubo noutra obra
 run("const s=S.stock.find(x=>x.unit==='m'&&x.cu===2);s.qty-=10;S.obras[1].stk=[{id:'u1',sid:s.id,name:s.name,unit:'m',qty:10,cu:2,date:'2026-03-02'}]");
 assert.equal(run('calc(S.obras[1]).fb'),20);assert.match(run('stkObraSection(S.obras[1])'),/Devolver ao stock/);
 run("V.obra='o2';V.seg='material'");assert.match(run('vObra()'),/Material do stock/);run("V.seg='contas'");assert.match(run('vObra()'),/Material do stock/);
 run("D={kind:'stk',obra:'o2',q:{}};sheet()");assert.match(run('stkSheet(D)'),/Metros gastos/);
 // apagar a obra devolve o que usou; apagar a fatura tira as sobras do stock
 run("stkDevolverObra(S.obras[1])");assert.equal(run("S.stock.find(x=>x.cu===2).qty"),30);
 run("stkApagarFatura(['iv1'])");assert.equal(run('stkDisp().length'),0);
 assert.ok(run("EnatSync.snap({stock:[{id:'a',qty:1}]})['stock:a']"),'stock syncs between devices');
});

test('«Anexar gasto ou fatura» offers photo/PDF, manual invoice and expense without invoice',()=>{
 const {run,els}=app(structuredClone(state));
 run("V.obra='o1';V.seg='faturas'");assert.match(run('vObra()'),/data-a="gasto" data-o="o1"[^>]*>[\s\S]*Anexar gasto ou fatura/);
 run("D={kind:'pickobra'};sheet()");assert.match(els.sh.innerHTML,/data-a="gasto"/);
 run("D={kind:'gasto',obra:'o1'};sheet()");const h=els.sh.innerHTML;
 assert.match(h,/data-a="scan" data-o="o1"/);assert.match(h,/data-a="manual" data-o="o1"/);assert.match(h,/data-t="despesa"/);assert.match(h,/Moradia T3/);
 assert.ok(!h.includes('Material do stock'),'stock option only when there is stock');
 run("S.stock=[{id:'s1',name:'Tubo',unit:'m',qty:5,cu:1}];sheet()");assert.match(els.sh.innerHTML,/Material do stock/);
});

test('manual invoice: items with quantity or metres and prices, split between obra and stock, saved without attachment',async()=>{
 const {run,els}=app(structuredClone(state));
 run("D={kind:'gasto',obra:'o1'};sheet()");assert.match(els.sh.innerHTML,/data-a="manual"/);
 run("D=stkManNova('o1');D.store='Leroy';D.items=[{...stkManItem(),name:'Tubo multicamada 16',unit:'m',qty:50,unit_price:2,use:20,cat:'Tubagem'},{...stkManItem(),name:'Válvula',qty:2,unit_price:10,use:2}];sheet()");
 const h=els.sh.innerHTML;assert.match(h,/Fatura à mão/);assert.match(h,/Metros comprados/);assert.match(h,/Metros gastos nesta obra/);assert.match(h,/readonly/);assert.ok(!h.includes('Abrir PDF'));
 assert.equal(run('D.base'),120);assert.equal(run('D.total'),147.6);assert.equal(run('stkVal(D).cb'),60);
 assert.equal(run("stkManOk({...D,items:[{...stkManItem(),unit_price:0}]})"),false,'price is required');
 run("globalThis.g={...D,store:'',number:'',nif:'',items:[{...stkManItem(),name:'',qty:3,unit_price:5}]}");assert.equal(run('stkManOk(g)'),true,'supplier, number and name are optional');assert.equal(run('g.store'),'Gasto à mão');assert.equal(run('g.items[0].name'),'Artigo 1');
 assert.equal(run('stkManOk(D)'),true);
 const r=run('stkSplit(D,120).stock');assert.equal(r.length,1);assert.equal(r[0].qty,30);assert.equal(r[0].cu,2);assert.equal(r[0].unit,'m');
});

test('invoice shared by obras: the obra pays only the items used (with and without IVA) and a repeated invoice is not saved twice',()=>{
 const {run}=app(structuredClone(state));
 run("S.tx=S.tx.filter(x=>x.type!=='fatura');S.inv=[];S.stock=[];S.obras.forEach(o=>o.stk=[])");
 // 22 painéis a 87,75 + inversor; gastos 8 painéis e o inversor
 run(`globalThis.d={kind:'inv',obra:'o1',store:'ERGES',nif:'507 718 275',number:'FT 2026/491',date:'2026-11-23',base:'2752.75',total:'3385.88',items:stkPrep([
  lineItem({name:'Modulo Longi 540W',qty:22,unit:'un',unit_price:87.75,total_no_vat:1930.5,vat:23,cat:'Equipamentos'}),
  lineItem({name:'Inversor Goodwe 3,6kW',qty:1,unit:'un',unit_price:822.25,total_no_vat:822.25,vat:23,cat:'Equipamentos'})])}`);
 run("d.items[0].use=8");
 const v=run('JSON.stringify(stkVal(d))');const j=JSON.parse(v);
 assert.equal(j.cb,1524.25,'8 × 87,75 + 822,25');assert.equal(j.ct,1874.83,'same with 23% IVA');
 assert.match(run('stkInvRows(d)'),/Custo para esta obra c\/ IVA/);
 run("const tx={id:'tf1',obra:'o1',type:'fatura',desc:'ERGES',total:3385.88,base:2752.75,iva:633.13,rate:23,fx:1,date:'2026-11-23'};S.tx.push(tx);stkGuardar(d,tx,'iv1');S.inv.push({id:'iv1',tx:'tf1',obra:'o1',store:'ERGES',nif:'507718275',number:'FT 2026/491',date:'2026-11-23',items:d.items})");
 const c=JSON.parse(run("JSON.stringify(calc(S.obras[0]))"));
 assert.equal(Math.round(c.fb*100)/100,1524.25);assert.equal(Math.round(c.ft*100)/100,1874.83,'obra pays only its part');
 assert.equal(Math.round(c.ftFull*100)/100,3385.88);
 const rec=run("S.tx.filter(x=>x.obra==='o1'&&x.type==='recebimento').reduce((a,x)=>a+x.total,0)"),out=run("S.tx.filter(x=>x.obra==='o1'&&(x.type==='despesa'||x.type==='mao_obra')).reduce((a,x)=>a+x.total,0)");
 assert.equal(Math.round(c.caixa*100)/100,Math.round((rec-out-1874.83)*100)/100,'cash: only the part used, with IVA');
 assert.equal(run("S.stock.find(s=>/Longi/.test(s.name)).qty"),14);
 // a mesma fatura lida de novo noutra obra (NIF escrito de outra forma): não grava outra fatura, tira 6 painéis do stock
 run(`D={kind:'inv',obra:'o2',store:'ERGES',nif:'507718275',number:'FT2026/491',date:'2026-11-23',base:'2752.75',total:'3385.88',items:stkPrep([
  lineItem({name:'Modulo Longi 540W',qty:22,unit:'un',unit_price:87.75,total_no_vat:1930.5,vat:23,cat:'Equipamentos'}),
  lineItem({name:'Inversor Goodwe 3,6kW',qty:1,unit:'un',unit_price:822.25,total_no_vat:822.25,vat:23,cat:'Equipamentos'})])};stkDupPrep(D)`);
 assert.equal(run('D.dup'),'iv1');assert.equal(run('D.items[0].on'),false,'nothing ticked');
 const h=run('stkInvRows(D)');assert.match(h,/já está gravada/);assert.doesNotMatch(h,/na obra/);assert.match(h,/Disponível: 14 un/);assert.match(h,/Já não há disponível/);
 run("D.items[0].on=true;D.items[0].use=6");
 assert.equal(JSON.parse(run('JSON.stringify(stkVal(D))')).cb,526.5);
 const nTx=run("S.tx.length"),nInv=run("S.inv.length");
 assert.equal(run('stkUsarDup(D)'),true);
 assert.equal(run("S.tx.length"),nTx);assert.equal(run("S.inv.length"),nInv,'invoice saved only once');
 assert.equal(run("S.stock.find(s=>/Longi/.test(s.name)).qty"),8);
 const c2=JSON.parse(run("JSON.stringify(calc(S.obras[1]))"));
 assert.equal(Math.round(c2.fb*100)/100,526.5);
 const fl=run("V.obra='o2';V.seg='faturas';vObra()");assert.match(fl,/ERGES[\s\S]*647,6[\s\S]*Material gasto nesta obra/);assert.doesNotMatch(fl,/gravada|3385,88/);
 const dt=run("stkFatDetalheObra(S.inv[0],'o2')");assert.match(dt,/Modulo Longi[\s\S]*6 un/);assert.doesNotMatch(dt,/Inversor|Alterar/);
 const d1=run("stkFatDetalheObra(S.inv[0],'o1')");assert.match(d1,/Modulo Longi[\s\S]*8 un[\s\S]*Inversor/);assert.match(d1,/1874,83/);assert.match(d1,/Alterar material gasto/);assert.ok(Math.abs(c2.ft-647.6)<0.01,'6 painéis c/ IVA na segunda obra');
 // pedir mais do que há em stock é recusado
 run("D.items[0].use=9");assert.match(JSON.parse(run('JSON.stringify(stkVal(D))')).falta,/só há 8/);
 // a fatura na lista da obra mostra só a parte gasta; os detalhes mostram onde está cada artigo e deixam alterar
 assert.match(run("invRow(S.inv[0],'o1')"),/1874,83[\s\S]*Material gasto nesta obra/);
 assert.doesNotMatch(run("invoiceDetails(S.inv[0])"),/na obra/);
 // separador Faturas: a fatura aparece uma vez, com o total, e abre o gasto de cada obra
 run("FAT.q='';FAT.f='todas';FAT.aberta=''");let fr=run('fatRes()');assert.equal((fr.match(/FT 2026\/491/g)||[]).length,1);assert.match(fr,/3385,88[\s\S]*Dividida por 2 obras/);
 run("FAT.aberta='iv1'");fr=run('fatRes()');assert.match(fr,/data-o="o1"[\s\S]*1874,83[\s\S]*data-o="o2"[\s\S]*647,6/);assert.match(fr,/Ainda em stock/);
 run("D=stkEditNova('iv1')");assert.doesNotMatch(run('stkEditSheet(D)'),/noutras obras/);
 run("D.items[0].use=20");assert.equal(run('stkEditar(D)'),false,'cannot use more than what is left after the other obra');
 run("D.items[0].use=10");assert.equal(run('stkEditar(D)'),true);
 assert.equal(run("S.stock.find(s=>/Longi/.test(s.name)).qty"),6,'22 - 10 here - 6 in the other obra');
 assert.equal(run("S.tx.find(x=>x.id==='tf1').cb"),1699.75);
 run("D=stkEditNova('iv1');D.items[1].on=false");assert.equal(run('stkEditar(D)'),true);
 assert.equal(run("S.stock.find(s=>/Inversor/.test(s.name)).qty"),1,'unticked item goes to stock');
 // empresa: o IVA e o que foi pago continuam a ser a fatura inteira
 assert.ok(Math.abs(run("sumC(all()).fi")-run("S.tx.filter(x=>x.type==='fatura'||x.type==='mao_obra').reduce((a,x)=>a+x.iva,0)"))<0.01);
 // fatura com a linha já com IVA: o ratio leva aos totais confirmados
 run(`globalThis.e={kind:'inv',obra:'o1',base:'100',total:'123',items:stkPrep([lineItem({name:'A',qty:10,unit:'un',unit_price:12.3,total_no_vat:123,vat:23,cat:'Outros / consumíveis'})])};e.items[0].use=4`);
 const k=JSON.parse(run('JSON.stringify(stkVal(e))'));assert.equal(k.cb,40);assert.equal(k.ct,49.2);
});

test('Faturas tab: small dashboard with paid / unpaid totals, by supplier',()=>{
 const {run}=app(structuredClone(state));
 run("S.tx.push({id:'tz1',obra:'o1',type:'fatura',total:100},{id:'tz2',obra:'o1',type:'fatura',total:40},{id:'tz3',obra:'o1',type:'fatura',total:7});S.inv=[{id:'a',tx:'tz1',store:'ERGES',nif:'507718275',pago:1,date:'2026-11-01'},{id:'b',tx:'tz2',store:'Erges Lda',nif:'PT507718275',pago:0,date:'2026-11-20'},{id:'c',tx:'tz3',store:'Sanipower',pago:0,date:'2026-11-21'}]");
 let h=run('fatPainel()');assert.match(h,/Pago<\/span><b>100,00/);assert.match(h,/Por pagar<\/span><b>47,00/);assert.match(h,/Erges Lda/);assert.doesNotMatch(h,/>ERGES</);
 run("FAT.forn='n507718275'");h=run('fatPainel()');assert.match(h,/Por pagar<\/span><b>40,00/);assert.equal(run('fatLista().length'),2);
});

test('Tickets tab: what clients send stays until resolved, with resolved / unresolved filter',()=>{
 const {run}=app(structuredClone(state));
 run("TIC.list=[{id:'t1',cliente:'Ana Silva',lead:'',quote:7,at:Date.now(),itens:[{tipo:'revisao',texto:'Trocar para 2 splits',at:Date.now(),quote:7,numero:'ORC-7'}]},{id:'t2',cliente:'Rui',lead:'',at:1,resolvido:2,como:'Marcado como resolvido',itens:[{tipo:'msg',texto:'Obrigado',at:1}]}]");
 let h=run('vTickets()');assert.match(h,/Por resolver · 1/);assert.match(h,/Resolvidos · 1/);assert.match(h,/Ana Silva/);assert.match(h,/Pedido de revisão/);assert.doesNotMatch(h,/Obrigado/);
 assert.match(run('ticNav()'),/>1</);
 run("TIC.open='t1'");h=run('vTickets()');assert.match(h,/Trocar para 2 splits/);assert.match(h,/Marcar como resolvido/);assert.match(h,/Abrir orçamento/);
 run("TIC.f='resolvidos'");h=run('vTickets()');assert.match(h,/Rui/);assert.doesNotMatch(h,/Ana Silva/);
});

test('Faturas tab: every supplier invoice with search and paid / unpaid, chosen when the invoice is submitted',()=>{
 const {run}=app(structuredClone(state));
 run("S.inv=[{id:'f1',tx:'tq1',obra:'o1',store:'ERGES',nif:'507718275',number:'FT 2026/491',date:'2026-11-23',items:[{name:'Modulo Longi'}],pago:1,pagoEm:'2026-11-24'},{id:'f2',tx:'tq2',obra:'o1',store:'Sanipower',number:'FT A/77',date:'2026-11-25',items:[{name:'Tubo multicamada'}]}];S.tx.push({id:'tq1',obra:'o1',type:'fatura',total:100,base:81.3,iva:18.7},{id:'tq2',obra:'o1',type:'fatura',total:50,base:40.65,iva:9.35})");
 run("V.obra=null;V.tab='fat';render()");
 let h=run('vFaturas()');assert.match(h,/ERGES/);assert.match(h,/Sanipower/);assert.match(h,/1 por pagar/);assert.match(h,/Por pagar<\/span><b>50,00/);
 run("FAT.q='491'");h=run('fatRes()');assert.match(h,/ERGES/);assert.doesNotMatch(h,/Sanipower/);
 run("FAT.q='multicamada'");assert.match(run('fatRes()'),/Sanipower/);
 run("FAT.q='';FAT.f='porpagar'");h=run('fatRes()');assert.doesNotMatch(h,/ERGES/);assert.match(h,/Marcar como paga/);
 run("fatMarcar('f2')");assert.equal(run("S.inv[1].pago"),1);assert.ok(run("S.inv[1].pagoEm"));
 run("D={kind:'inv',obra:'o1',store:'X',number:'1',date:'2026-12-01',items:[],base:10,total:12.3};sheet()");
 assert.match(run("document.querySelector('#sheet')?.innerHTML||fatPagoEscolha(D)"),/Já paga[\s\S]*Não paga/);
 assert.match(run("invoiceDetails(S.inv[0])"),/Paga a/);
 // ao abrir a app: janela com as faturas sem estado
 run("try{localStorage.setItem('enat-sess','x')}catch(e){}try{sessionStorage.setItem('enat-sess','x')}catch(e){}");
 run("D=null;S.inv.push({id:'f3',tx:'tq1',obra:'o1',store:'Velha',number:'9',date:'2026-10-01',items:[]});fatPerguntar()");
 assert.equal(run('D.kind'),'fatpend');assert.match(run('fatPendSheet()'),/Velha[\s\S]*Já paga[\s\S]*Não paga/);
 run("S.inv.find(v=>v.id==='f3').pago=0");assert.equal(run('fatPendentes().length'),0);
});

test('invoice items: cable and cable tray (calha) are counted in metres and the rest goes to stock',()=>{
 const {run}=app(structuredClone(state));
 run(`globalThis.d={kind:'inv',obra:'o1',date:'2026-12-09',base:'186',total:'228.78',items:stkPrep([
  lineItem({name:'Cabo XV 3G2,5',qty:100,unit:'un',unit_price:1.26,total_no_vat:126,vat:23,cat:'Cablagem'}),
  lineItem({name:'Calha PVC 40x25 2m',qty:10,unit:'un',unit_price:3,total_no_vat:30,vat:23,cat:'Material elétrico'}),
  lineItem({name:'Calha 60x40',qty:15,unit:'UN',unit_price:2,total_no_vat:30,vat:23,cat:'Material elétrico'})])}`);
 assert.equal(run('d.items[0].m'),100,'100 × 1,26 € = 100 m');assert.equal(run('d.items[1].m'),20,'10 barras de 2 m');assert.equal(run('d.items[2].m'),15);
 run('d.items[0].use=30;d.items[1].use=5;d.items[2].use=15');
 const r=run('stkSplit(d,186)');
 assert.equal(r.cb,Math.round((30*1.26+5*1.5+30)*100)/100);
 assert.equal(run('JSON.stringify(stkSplit(d,186).stock.map(s=>[s.unit,s.qty,Math.round(s.cu*100)/100]))'),JSON.stringify([['m',70,1.26],['m',15,1.5]]));
 assert.match(run('stkResto(d.items[0])'),/fica em stock 70 m/);
 // rolo sem comprimento escrito: pede os metros em vez de contar mal
 run(`globalThis.e={kind:'inv',items:stkPrep([lineItem({name:'Cabo solar 6mm2',qty:1,unit:'rl',unit_price:126,total_no_vat:126,vat:23,cat:'Cablagem'})])}`);
 assert.equal(run('e.items[0].m'),null);assert.match(run('stkResto(e.items[0])'),/Indique os metros na fatura/);
});

test('extratos: invoice paid in the app counts as paid; a later receipt only confirms it (never twice)',()=>{
 const {run}=app(structuredClone(state));
 run(`S.inv=[{id:'va',store:'ERGES',nif:'507718275',number:'FT 2026/101',date:'2026-10-02',tx:'ta',pago:1,pagoEm:'2026-10-05'}];S.tx=[...S.tx,{id:'ta',type:'fatura',total:500,base:406.5,iva:93.5,date:'2026-10-02'}];
  EXT.d={contas:{erges:{id:'erges',nome:'ERGES',faturas:[{numero:'FT 2026/100',data:'2026-10-01',total:500,pago:false,aberto:500}],recibos:[],notas:[],extrato:null,emails:[],pago:0,divida:500}}}`);
 let c=run('extContas().erges');assert.equal(c.pago,500);assert.equal(c.divida,500);assert.match(c.faturas.find(f=>f.numero==='FT 2026/101').como,/paga na app/);
 // servidor ligou pelo valor o recibo à FT 100 (não sabia que a FT 101 foi paga na app)
 run(`EXT.d.contas.erges.faturas=[{numero:'FT 2026/100',data:'2026-10-01',total:500,pago:true,aberto:0,como:'recibo RC 2026/50',rv:{numero:'RC 2026/50',data:'2026-10-06',total:500}},{numero:'FT 2026/101',data:'2026-10-02',total:500,pago:false,aberto:500}]`);
 c=run('extContas().erges');assert.equal(c.pago,500);assert.equal(c.divida,500,'not discounted twice');
 assert.equal(c.faturas.find(f=>f.numero==='FT 2026/100').pago,false);assert.match(c.faturas.find(f=>f.numero==='FT 2026/101').como,/confirmada pelo recibo RC 2026\/50/);
});

test('leads: Ligar button with the number; call notes go to the lead as they are, or organised by the AI into the empty fields',()=>{
 const leads=[{id:'l1',name:'Ana Costa',contact:'913 000 000 / 258 111 222',stage:'nova',solutions:['VMC'],date:'2026-10-20',notes:'Já tem pré-instalação',rooms:'sala'},{id:'l2',name:'Rui',stage:'nova',solutions:[],date:'2026-10-21'}];
 const {run}=app({...state,leads});
 assert.equal(run("chamadaTel('913 000 000 / 258 111 222')"),'+351913000000');
 assert.equal(run("chamadaTel('00351 912 345 678')"),'+351912345678');
 assert.equal(run("chamadaTel('sem número')"),'');
 run("leadOpen('l1')");const ed=run('vLeads()');assert.match(ed,/data-lch="ligar"[^>]*>📞 Ligar a Ana Costa · \+351913000000/);assert.match(ed,/data-lch="nota"/);
 run("leadOpen('l2')");const sem=run('vLeads()');assert.ok(!sem.includes('data-lch="ligar"'),'no number, no call button');assert.match(sem,/data-lch="nota"/,'but notes can still be written');
 // Plain notes: kept exactly as written, no fields changed.
 run(`chamadaAplicar(S.leads[1],null,{day:'2026-12-11',time:'09:00',result:'nao',texto:''})`);
 assert.equal(run('S.leads[1].call'),'nao');assert.equal(run('S.leads[1].stage'),'nova','a missed call does not move the stage');
 run("leadOpen('l1')");
 run(`chamadaAplicar(S.leads[0],null,{day:'2026-12-11',time:'10:00',result:'atendeu',texto:'Quer orçamento para 3 splits'})`);
 assert.equal(run('S.leads[0].calls[0].notes'),'Quer orçamento para 3 splits');assert.equal(run('S.leads[0].stage'),'contacto');assert.equal(run('S.leads[0].notes'),'Já tem pré-instalação');
 // With the AI: summary in the call, notes kept, empty fields filled, request added for the AI quote.
 run(`chamadaAplicar(S.leads[0],{resumo:'Quer AC na sala.',pedido:'Sala 30 m², 2 quartos de 12 m²',proximos:'Visita sábado',campos:{solutions:['Ar condicionado'],house:'Moradia',rooms:'sala e quartos',area:'30 m²',heating:'',timing:'',bill:'',brand:'',address:'',email:''}},{day:'2026-12-11',time:'10:05',result:'atendeu',texto:'sala 30 m2 e dois quartos'})`);
 const l=run('S.leads[0]');
 assert.equal(l.calls.length,2);assert.match(l.calls[1].notes,/Quer AC na sala\.\n\nPróximos passos: Visita sábado/);assert.equal(l.calls[1].trans,'sala 30 m2 e dois quartos');
 assert.equal(l.rooms,'sala','fields already written are kept');assert.equal(l.area,'30 m²');assert.equal(l.house,'Moradia');
 assert.deepEqual([...l.solutions],['VMC','Ar condicionado']);assert.match(l.notes,/^Já tem pré-instalação\n\nChamada de 11\/12\/2026: Sala 30 m²/);
 assert.equal(l.call,'atendeu');
 assert.match(run('leadDraft.notes'),/Chamada de 11\/12/,'the open lead shows it too');
 assert.match(run('vLeads()'),/Ver as notas escritas durante a chamada/);
 run('leadSave()');assert.equal(run('S.leads[0].calls[1].trans'),'sala 30 m2 e dois quartos','saving the lead keeps the notes');
});

test('leads created by hand also get the Ligar button, next to the contact, even before saving',()=>{
 const {run}=app({...state,leads:[]});
 run("V.tab='leads';leadDraft=leadNew();leadDraft.name='Manual';leadDraft.contact='962 111 333'");
 const ed=run('vLeads()');
 assert.equal((ed.match(/data-lch="ligar"/g)||[]).length,2,'next to the contact and in Chamadas');
 assert.match(ed,/📞 Ligar · \+351962111333/);
});

test('a phone number typed in the address of a hand-made lead moves to the contact, so the Ligar button shows',()=>{
 const {run}=app({...state,leads:[{id:'m1',name:'Bernardo',address:'912 345 678',stage:'nova',solutions:[],date:'2026-12-11'},{id:'m2',name:'Rua',address:'Rua 25 de Abril 123',stage:'nova',solutions:[],date:'2026-12-11'}]});
 run("V.tab='leads';leadOpen('m1')");
 assert.equal(run('S.leads[0].contact'),'912 345 678');assert.equal(run('S.leads[0].address'),'');
 assert.match(run('vLeads()'),/📞 Ligar · \+351912345678/);
 run("leadOpen('m2')");assert.equal(run('S.leads[1].address'),'Rua 25 de Abril 123','a real address stays');
 run("leadDraft=leadNew();leadDraft.name='Novo';leadDraft.address='961234567';leadSave()");
 assert.equal(run('S.leads.at(-1).contact'),'961234567');
});

test('Smart Life picker lists first the devices from the home named after the job client',()=>{
 const {run}=app({...state,obras:[...state.obras,{id:'oj',name:'Ar condicionado Ekallor – Jorge Teixeira Nobre',client:'Jorge Teixeira Nobre',status:'em_curso',valor:0}]});
 run("V.obra='oj'");
 const r=run(`eqTuyaOrdem([{id:'a',nome:'Bomba',casa:'Casa Ana'},{id:'b',nome:'AC',casa:'Casa Jorge Nobre'},{id:'c',nome:'X',casa:''}]).map(x=>x.id).join()`);
 assert.equal(r,'b,a,c');
});

test('labor: technician field with the usual names (or any other), saved on the payment and totalled per technician on the dashboard',()=>{
 const {run}=app(state);
 run("D={kind:'labor',obra:'o1',date:'2026-03-01',entries:[{topic:'Geral / outros',desc:'',total:'',billing:'nao_faturado'}]}");
 const f=run('laborForm(D)');assert.match(f,/list="tec-list"/);for(const n of ['Diogo Cunha','Fábio Rua','Samuel Forte'])assert.match(f,new RegExp('<option value="'+n+'">'));
 run("S.tx.push(withBase({id:'m1',obra:'o1',type:'mao_obra',desc:'',topic:'Geral / outros',date:today(),total:500,billing:'nao_faturado',tecnico:tecNome('  diogo   cunha '),rate:0}))");
 run("S.tx.push(withBase({id:'m2',obra:'o1',type:'mao_obra',desc:'',topic:'Geral / outros',date:'2020-05-01',total:300,billing:'faturado',tecnico:tecNome('Diogo Cunha'),rate:0}))");
 run("S.tx.push(withBase({id:'m3',obra:'o1',type:'mao_obra',desc:'',topic:'Geral / outros',date:today(),total:150,billing:'nao_faturado',tecnico:tecNome('Rui <Eletricista>'),rate:0}))");
 assert.equal(run("S.tx.find(x=>x.id==='m1').tecnico"),'Diogo Cunha');
 assert.match(run('laborForm(D)'),/<option value="Rui &lt;Eletricista>">/);
 const d=run('dashHtml()');assert.match(d,/Pago aos técnicos/);
 assert.match(d,/Diogo Cunha<\/span><i><em[^>]*><\/em><\/i><b>800,00\s€<small>500,00\s€<\/small>/);
 assert.match(d,/Rui &lt;Eletricista>/);assert.match(d,/Sem técnico indicado/);
 assert.match(run("txRow(S.tx.find(x=>x.id==='m1'))"),/Diogo Cunha · Geral/);
});

test('lead origin: chosen in the lead or detected from the site, counted per channel',()=>{
 const {run}=app({...state,leads:[
  {id:'l1',name:'Ana',stage:'ganho',canal:'Indicação de cliente',indicadoPor:'Rui Sousa',date:new Date().toISOString().slice(0,10),solutions:[]},
  {id:'l2',name:'Bia',stage:'nova',src:'site',via:'folheto',date:new Date().toISOString().slice(0,10),solutions:[]},
  {id:'l3',name:'Carla',stage:'ganho',src:'site',via:'Google Ads',date:new Date().toISOString().slice(0,10),solutions:[]},
  {id:'l4',name:'Duarte',stage:'contacto',date:new Date().toISOString().slice(0,10),solutions:[]}]});
 assert.equal(run("leadCanal(S.leads[1])"),'Vizinho (folheto)');assert.equal(run("leadCanal(S.leads[2])"),'Google Ads');assert.equal(run("leadCanal(S.leads[3])"),'');
 assert.match(run('vLeads()'),/data-id="origem">Origem</);
 const o=run("V.lt='origem';vLeads()");
 assert.match(o,/De onde vêm os clientes/);assert.match(o,/Vizinho \(folheto\)/);assert.match(o,/Sem origem/);assert.doesNotMatch(o,/50 €|Prémio/);assert.match(o,/<td><b>Indicação de cliente<\/b>/);
 run("V.lt='';leadOpen('l2')");const ed=run('vLeads()');assert.match(ed,/De onde veio este cliente\?/);assert.match(ed,/Detetado automaticamente: <b>Vizinho \(folheto\)/);
 run("leadDraft.canal='Parceiro'");assert.match(run('vLeads()'),/Nome do parceiro/);
});

test('extratos: tapping an invoice opens it (PDF from the email, supplier link, photo, or the app details)',()=>{
 const {run}=app(structuredClone(state));
 run(`S.inv=[{id:'vf',store:'ERGES',number:'FT 1',date:'2026-10-02',tx:'tf',foto:1},{id:'vm',store:'ERGES',number:'FT 2',date:'2026-10-03',tx:'tm'}];S.tx=[...S.tx,{id:'tf',type:'fatura',total:10,base:8.13,iva:1.87,date:'2026-10-02'},{id:'tm',type:'fatura',total:20,base:16.26,iva:3.74,date:'2026-10-03'}]`);
 const row=f=>run('extFat({id:"erges"},'+JSON.stringify(f)+')');
 assert.match(row({numero:'FT 9',h:'abc',total:1}),/^<div class="row kv" data-ext="pdf" data-h="abc" role="button"/);
 assert.match(row({numero:'FT 8',link:'https://app25.toconline.pt/public-document/t',total:1}),/data-ext="link" data-u="https:\/\/app25\.toconline\.pt/);
 assert.match(row({numero:'FT 1',app:'vf',total:10}),/data-ext="foto" data-id="vf"/);
 assert.match(row({numero:'FT 2',app:'vm',total:20}),/data-ext="dados" data-id="vm"/,'no photo: opens the invoice details');
 assert.doesNotMatch(row({numero:'FT 7',total:1}),/Abrir|role="button"/);
});

// Contas de poupança dos documentos para o cliente (dossier do fotovoltaico e estudo da bomba de calor).
// Funções puras: as mesmas na app, nos PDFs e nos testes. Valores conservadores, todos editáveis no formulário.
(function(root){
  const r2=n=>Math.round((Number(n)||0)*100)/100;
  // Parte da produção solar anual em cada mês (Minho, painéis a sul ~30°). Usada quando não há dados da PVGIS.
  const PV_MES=[.047,.058,.083,.093,.105,.11,.119,.114,.093,.074,.054,.05];
  const MARCOS=[3,6,10,15,20];
  // Valor de cada ano: kWh produzidos (com a degradação dos painéis) × (autoconsumo ao preço da luz, que sobe,
  // + excedente vendido à rede). O autoconsumo não pode poupar mais do que a fatura de luz do cliente.
  function pvSavings(p){
    const kwp=Number(p.kwp)||0,prod=Number(p.prodAnual)||kwp*1350,auto=Math.min(1,Math.max(0,Number(p.auto??.7))),preco=Number(p.preco??.22),venda=Number(p.venda??.05);
    const inv=Number(p.inv)||0,deg=Number(p.deg??.004),inc=Number(p.inc??.02),fatura=Number(p.faturaMensal)||0,mes=(p.meses&&p.meses.length===12?p.meses:PV_MES);
    const somaMes=mes.reduce((a,b)=>a+b,0)||1,anos=[];let acum=0,payback=null;
    for(let y=1;y<=25;y++){
      const k=prod*Math.pow(1-deg,y-1),pr=preco*Math.pow(1+inc,y-1);
      let poupAuto=k*auto*pr;const teto=fatura?fatura*12*Math.pow(1+inc,y-1)*.9:Infinity;poupAuto=Math.min(poupAuto,teto);
      const poup=poupAuto+k*(1-auto)*venda,antes=acum;acum+=poup;
      if(payback==null&&inv&&acum>=inv)payback=y-1+(inv-antes)/poup;
      anos.push({ano:y,kwh:Math.round(k),poupanca:r2(poup),acumulado:r2(acum),liquido:r2(acum-inv)});
    }
    const ano1=anos[0].poupanca,mensal=mes.map(f=>r2(ano1*f/somaMes)),kwhMes=mes.map(f=>Math.round(prod*f/somaMes));
    const marcos=Object.fromEntries(MARCOS.map(y=>[y,anos[y-1].acumulado]));
    return{kwp,prod:Math.round(prod),auto,preco,venda,inv,ano1,mediaMensal:r2(ano1/12),mensal,kwhMes,anos,marcos,payback:payback==null?null:Math.round(payback*10)/10,
      roi20:inv?r2((anos[19].acumulado-inv)/inv*100):0,co2:Math.round(prod*.16)};
  }
  // Fontes de energia atuais: preço por unidade, kWh por unidade e rendimento do equipamento atual.
  const FONTES={
    eletrico:{nome:'Termoacumulador elétrico',unidade:'kWh',preco:.22,kwh:1,rend:.95},
    propano:{nome:'Gás propano (garrafa)',unidade:'kg',preco:2.6,kwh:12.8,rend:.85},
    butano:{nome:'Gás butano (garrafa)',unidade:'kg',preco:2.4,kwh:12.7,rend:.85},
    natural:{nome:'Gás natural',unidade:'kWh',preco:.11,kwh:1,rend:.9},
    gasoleo:{nome:'Caldeira a gasóleo',unidade:'litro',preco:1.45,kwh:10,rend:.85},
    lenha:{nome:'Lenha / salamandra',unidade:'kg',preco:.14,kwh:4,rend:.6},
    pellets:{nome:'Pellets',unidade:'kg',preco:.38,kwh:4.8,rend:.88},
    ac:{nome:'Aquecedores elétricos',unidade:'kWh',preco:.22,kwh:1,rend:1}};
  // Energia útil por ano: AQS = pessoas × litros/dia × 35 °C; aquecimento = área × necessidade por m² (Minho ~ 70 kWh/m²).
  const necessidade=p=>p.tipo==='aqs'?(Number(p.pessoas)||3)*(Number(p.litros)||50)*35*1.163*365/1000:(Number(p.area)||100)*(Number(p.kwhM2)||70);
  function hpSavings(p){
    const f=FONTES[p.fonte]||FONTES.eletrico,util=Number(p.util)||necessidade(p),precoF=Number(p.precoFonte)||f.preco,preco=Number(p.preco??.22);
    const cop=Number(p.cop)||(p.tipo==='aqs'?3.2:3.8),inv=Number(p.inv)||0,inc=Number(p.inc??.02);
    const custoAntes=Number(p.custoAtual)||util/(f.kwh*f.rend)*precoF,custoDepois=util/cop*preco;
    const anos=[];let acum=0,payback=null;
    for(let y=1;y<=25;y++){const poup=(custoAntes-custoDepois)*Math.pow(1+inc,y-1),antes=acum;acum+=poup;if(payback==null&&inv&&poup>0&&acum>=inv)payback=y-1+(inv-antes)/poup;anos.push({ano:y,poupanca:r2(poup),acumulado:r2(acum),liquido:r2(acum-inv)})}
    const ano1=anos[0].poupanca;
    return{fonte:f,util:Math.round(util),cop,custoAntes:r2(custoAntes),custoDepois:r2(custoDepois),ano1,mediaMensal:r2(ano1/12),anos,
      marcos:Object.fromEntries(MARCOS.map(y=>[y,anos[y-1].acumulado])),payback:payback==null?null:Math.round(payback*10)/10,roi20:inv?r2((anos[19].acumulado-inv)/inv*100):0,
      reducao:custoAntes?Math.round((1-custoDepois/custoAntes)*100):0};
  }
  root.EnatPoupanca={pvSavings,hpSavings,FONTES,PV_MES,MARCOS};
})(globalThis);

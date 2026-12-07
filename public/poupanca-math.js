// Contas de poupança dos documentos para o cliente (dossier do fotovoltaico e estudo da bomba de calor).
// Funções puras: as mesmas na app, nos PDFs e nos testes. Valores conservadores, todos editáveis no formulário.
(function(root){
  const r2=n=>Math.round((Number(n)||0)*100)/100;
  // Parte da produção solar anual em cada mês (Minho, painéis a sul ~30°). Usada quando não há dados da PVGIS.
  const PV_MES=[.047,.058,.083,.093,.105,.11,.119,.114,.093,.074,.054,.05];
  const MARCOS=[3,6,10,15,20];
  // Consumo da casa ao longo do ano (mais no inverno).
  const CONS_MES=[.096,.088,.087,.08,.078,.074,.079,.08,.077,.083,.087,.091];
  const DIAS=[31,28,31,30,31,30,31,31,30,31,30,31];
  const CO2=.13;// kg de CO2 por kWh (média aproximada da eletricidade da rede em Portugal)
  // Balanço de energia mês a mês:
  // - consumo direto: a produção que coincide com o consumo durante o dia (limitado à parte diurna do consumo);
  // - bateria: guarda o excedente do dia (até à capacidade útil × dias do mês) e devolve-o à noite, com perdas de 10%;
  // - excedente: o resto vai para a rede, pago ao preço de venda.
  // A poupança é a energia que deixa de ser comprada (ao preço da luz, que sobe todos os anos) + a venda do excedente.
  function balanco(p,y){
    const prodM=p.mes.map(f=>p.prod*f*Math.pow(1-p.deg,y-1)),consM=CONS_MES.map(f=>p.consumo*f),cap=p.bat*.9*Math.pow(1-p.degBat,y-1);
    let self=0,exp=0,dir=0,bat=0;const mesSelf=[],mesExp=[];
    for(let m=0;m<12;m++){
      // Contas mensais com margem de segurança: nem todo o consumo diurno coincide com o sol (85%) e a bateria nem
      // todos os dias tem excedente para encher nem consumo noturno para esvaziar (aproveitamento de 75%).
      const d=Math.min(prodM[m],consM[m]*p.dia)*.85,sobra=prodM[m]-d,noite=consM[m]-d;
      const guardado=Math.min(sobra,cap*DIAS[m]*.75),entregue=Math.min(guardado*.9,noite*.75),usado=entregue/.9;
      dir+=d;bat+=entregue;self+=d+entregue;exp+=sobra-usado;mesSelf.push(d+entregue);mesExp.push(sobra-usado);
    }
    return{prod:prodM.reduce((a,b)=>a+b,0),self,exp,dir,bat,mesSelf,mesExp};
  }
  function serie(p,inv){
    const anos=[];let acum=0,payback=null;
    for(let y=1;y<=25;y++){
      const b=balanco(p,y),pr=p.preco*Math.pow(1+p.inc,y-1),poup=b.self*pr+b.exp*p.venda,antes=acum;acum+=poup;
      if(payback==null&&inv&&poup>0&&acum>=inv)payback=y-1+(inv-antes)/poup;
      anos.push({ano:y,kwh:Math.round(b.prod),autoconsumo:Math.round(b.self),excedente:Math.round(b.exp),poupanca:r2(poup),acumulado:r2(acum),liquido:r2(acum-inv)});
    }
    return{anos,payback:payback==null?null:Math.round(payback*10)/10};
  }
  // p: kwp, prodAnual, meses (12 valores PVGIS), consumoAnual (kWh) ou faturaMensal (€), dia (parte do consumo
  // durante as horas de sol, 0–1), bateriaKwh, custoBateria (€, para comparar com e sem bateria), preco, venda, inv, inc, deg.
  function pvSavings(p){
    const kwp=Number(p.kwp)||0,prod=Number(p.prodAnual)||kwp*1350,preco=Number(p.preco)||.22,venda=Number(p.venda??.05),inv=Number(p.inv)||0;
    const fatura=Number(p.faturaMensal)||0,consInf=Number(p.consumoAnual)||0;
    // Sem consumo indicado: estima-se pela fatura (85% da fatura é energia; o resto é potência contratada e taxas).
    const consumo=consInf||(fatura?fatura*12*.85/preco:prod),consumoEstimado=!consInf;
    const mesesIn=p.meses&&p.meses.length===12?p.meses:PV_MES,soma=mesesIn.reduce((a,b)=>a+b,0)||1,mes=mesesIn.map(v=>v/soma);
    const bat=Number(p.bateriaKwh)||0;
    const base={prod,mes,consumo,dia:Math.min(1,Math.max(.1,Number(p.dia)||.4)),bat,deg:Number(p.deg??.004),degBat:Number(p.degBat??.02),preco,venda,inc:Number(p.inc??.02)};
    const b1=balanco(base,1),{anos,payback}=serie(base,inv),ano1=anos[0].poupanca;
    const pr1=preco;const mensal=b1.mesSelf.map((s,m)=>r2(s*pr1+b1.mesExp[m]*venda)),kwhMes=mes.map(f=>Math.round(prod*f));
    let semBateria=null;
    if(bat>0){const custo=Number(p.custoBateria)||0,s0=serie({...base,bat:0},Math.max(0,inv-custo)),b0=balanco({...base,bat:0},1);
      semBateria={inv:custo?Math.max(0,inv-custo):null,ano1:s0.anos[0].poupanca,payback:custo?s0.payback:null,auto:b0.self/prod,autossuf:b0.self/consumo,acum20:s0.anos[19].acumulado}}
    return{kwp,prod:Math.round(prod),consumo:Math.round(consumo),consumoEstimado,auto:b1.self/prod,autossuf:Math.min(1,b1.self/consumo),autoconsumoKwh:Math.round(b1.self),bateriaKwhAno:Math.round(b1.bat),excedenteKwh:Math.round(b1.exp),
      preco,venda,inv,bat,ano1,mediaMensal:r2(ano1/12),mensal,kwhMes,anos,marcos:Object.fromEntries(MARCOS.map(y=>[y,anos[y-1].acumulado])),payback,
      roi20:inv?r2((anos[19].acumulado-inv)/inv*100):0,co2:Math.round(prod*CO2),co2Fator:CO2,semBateria,dia:base.dia};
  }
  // Fontes de energia atuais: preço por unidade, kWh por unidade e rendimento do equipamento atual.
  const FONTES={
    eletrico:{nome:'Termoacumulador elétrico',unidade:'kWh',preco:.22,kwh:1,rend:.95},
    propano:{nome:'Gás propano (garrafa)',unidade:'kg',preco:2.6,kwh:12.8,rend:.85},
    butano:{nome:'Gás butano (garrafa)',unidade:'kg',preco:2.2,kwh:12.7,rend:.85},
    natural:{nome:'Gás natural',unidade:'kWh',preco:.11,kwh:1,rend:.9},
    gasoleo:{nome:'Caldeira a gasóleo',unidade:'litro',preco:1.35,kwh:10,rend:.85},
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

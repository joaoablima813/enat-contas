// PDFs para o cliente: dossier da instalação fotovoltaica (enviado ao concluir a obra) e estudo de poupança
// da bomba de calor / climatização (junto com o orçamento). Desenhados com o jsPDF, sem imagens externas além do logótipo.
// Funciona no navegador e no Node (pré-visualizações e testes): recebe o jsPDF e o logótipo {data, w, h}.
(function(root){
  const NAVY=[18,44,59],GREEN=[47,143,58],ORANGE=[243,165,28],GREY=[105,115,120],SOFT=[243,246,248],LINE=[214,222,226],WHITE=[255,255,255],SKY=[226,240,250];
  const eur=(n,d=0)=>Number(n||0).toLocaleString('pt-PT',{minimumFractionDigits:d,maximumFractionDigits:d}).replace(/[  ]/g,' ')+' €';
  const num=(n,d=0)=>Number(n||0).toLocaleString('pt-PT',{minimumFractionDigits:d,maximumFractionDigits:d}).replace(/[  ]/g,' ');
  const anosTxt=v=>{if(v==null)return 'mais de 25 anos';const a=Math.floor(v),m=Math.round((v-a)*12);return a+(a===1?' ano':' anos')+(m?' e '+m+(m===1?' mês':' meses'):'')};
  const MESES=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
  const dia=s=>{const d=s?new Date(s+'T12:00:00'):new Date();return d.toLocaleDateString('pt-PT',{day:'numeric',month:'long',year:'numeric'})};

  function base(jsPDF,logo,titulo){
    const doc=new jsPDF({unit:'mm',format:'a4'}),W=210,H=297,M=16;let pag=0;
    const k={doc,W,H,M,y:0};
    k.cor=(c,t='text')=>{t==='text'?doc.setTextColor(...c):t==='fill'?doc.setFillColor(...c):doc.setDrawColor(...c)};
    k.font=(sz,w='normal',c=NAVY)=>{doc.setFont('helvetica',w);doc.setFontSize(sz);k.cor(c)};
    k.texto=(t,x,y,w,sz=10,wt='normal',c=NAVY,lh=1.42)=>{k.font(sz,wt,c);const l=doc.splitTextToSize(String(t),w);doc.text(l,x,y,{lineHeightFactor:lh});return y+l.length*sz*.3528*lh};
    k.rodape=()=>{k.font(7.5,'normal',GREY);doc.text('Enat - Ponte de Lima · climatização e energias renováveis · pontedelima@enat.pt · enat-pontedelima.pt',M,H-9);doc.text(String(pag),W-M,H-9,{align:'right'})};
    k.nova=(sec)=>{if(pag)doc.addPage();pag++;
      if(pag>1){if(logo)doc.addImage(logo.data,'PNG',M,9,22,22*logo.h/logo.w);k.font(8.5,'bold',GREY);doc.text(titulo.toUpperCase(),W-M,14,{align:'right'});k.cor(LINE,'draw');doc.setLineWidth(.3);doc.line(M,19,W-M,19)}
      k.rodape();k.y=pag>1?30:0;if(sec)k.secao(sec)};
    k.secao=(t,sub)=>{k.cor(ORANGE,'fill');doc.rect(M,k.y-4.6,1.6,6.2,'F');k.font(15,'bold');doc.text(t,M+5,k.y);k.y+=4;if(sub){k.y=k.texto(sub,M,k.y+3,W-2*M,9.5,'normal',GREY)}k.y+=5};
    k.caixa=(x,y,w,h,fill=SOFT,r=3)=>{k.cor(fill,'fill');doc.roundedRect(x,y,w,h,r,r,'F')};
    k.kpi=(x,y,w,label,valor,c=NAVY)=>{k.caixa(x,y,w,21);k.font(7.5,'bold',GREY);doc.text(label.toUpperCase(),x+4,y+7);k.font(15,'bold',c);doc.text(valor,x+4,y+16)};
    k.bullets=(items,x,w,sz=9.6)=>{for(const it of items){const [t,d]=Array.isArray(it)?it:[it,''];k.cor(GREEN,'fill');doc.circle(x+1.4,k.y-1.2,1.1,'F');
      if(d){k.font(sz,'bold');const tl=doc.splitTextToSize(t,w-6);doc.text(tl,x+5,k.y);k.y+=tl.length*sz*.36+.6;k.y=k.texto(d,x+5,k.y,w-6,sz-.4,'normal',GREY)+2.4}
      else k.y=k.texto(t,x+5,k.y,w-6,sz)+1.6}};
    k.tabela=(linhas,x,w,col=.58)=>{for(const [i,[a,b]] of linhas.entries()){if(i%2===0){k.cor(SOFT,'fill');doc.rect(x,k.y-4.4,w,6.6,'F')}k.font(9.2,'normal',GREY);doc.text(a,x+3,k.y);k.font(9.2,'bold');doc.text(String(b),x+w-3,k.y,{align:'right'});k.y+=6.6}};
    // Gráfico de barras do acumulado (3, 6, 10, 15 e 20 anos) com a linha do investimento.
    k.grafAcum=(marcos,inv,x,y,w,h)=>{const ks=Object.keys(marcos),max=Math.max(inv*1.15,...Object.values(marcos))||1,bw=w/ks.length*.52;
      k.cor(LINE,'draw');doc.setLineWidth(.25);for(let i=0;i<=4;i++){const yy=y+h-h*i/4;doc.line(x,yy,x+w,yy);k.font(6.8,'normal',GREY);doc.text(eur(max*i/4),x-1.5,yy+1,{align:'right'})}
      ks.forEach((a,i)=>{const v=marcos[a],bh=h*v/max,bx=x+w/ks.length*(i+.5)-bw/2;k.cor(v>=inv?GREEN:ORANGE,'fill');doc.roundedRect(bx,y+h-bh,bw,bh,1.2,1.2,'F');
        k.font(8,'bold');doc.text(eur(v),bx+bw/2,y+h-bh-2,{align:'center'});k.font(8.5,'bold',GREY);doc.text(a+' anos',bx+bw/2,y+h+5,{align:'center'})});
      if(inv){const iy=y+h-h*inv/max;k.cor(NAVY,'draw');doc.setLineWidth(.5);doc.setLineDashPattern([1.6,1.2],0);doc.line(x,iy,x+w,iy);doc.setLineDashPattern([],0);k.font(7.8,'bold');doc.setLineDashPattern([1.6,1.2],0);doc.line(x+w-52,y-6,x+w-44,y-6);doc.setLineDashPattern([],0);k.font(7.8,'bold');doc.text('Investimento '+eur(inv),x+w-42,y-5)}};
    k.grafMes=(vals,x,y,w,h,fmt,c=ORANGE)=>{const max=Math.max(...vals)||1,bw=w/12*.62;vals.forEach((v,i)=>{const bh=h*v/max,bx=x+w/12*(i+.5)-bw/2;k.cor(c,'fill');doc.roundedRect(bx,y+h-bh,bw,bh,.8,.8,'F');k.font(6.6,'bold');doc.text(fmt(v),bx+bw/2,y+h-bh-1.5,{align:'center'});k.font(7.5,'normal',GREY);doc.text(MESES[i],bx+bw/2,y+h+4.5,{align:'center'})})};
    k.capa=(sup,tit,sub,cli)=>{pag=1;k.cor(NAVY,'fill');doc.rect(0,0,W,112,'F');k.cor(ORANGE,'fill');doc.rect(0,112,W,2.2,'F');
      if(logo){k.caixa(M,16,58,58*logo.h/logo.w+8,WHITE,3);doc.addImage(logo.data,'PNG',M+4,20,50,50*logo.h/logo.w)}
      k.font(10,'bold',ORANGE);doc.text(sup.toUpperCase(),M,64);k.font(25,'bold',WHITE);doc.text(doc.splitTextToSize(tit,W-2*M),M,76);k.font(11,'normal',[200,214,222]);doc.text(doc.splitTextToSize(sub,W-2*M),M,99);
      k.y=128;k.font(7.5,'bold',GREY);doc.text('PREPARADO PARA',M,k.y);k.font(14,'bold');doc.text(cli.nome||'Cliente',M,k.y+7);k.font(9.5,'normal',GREY);if(cli.morada)doc.text(doc.splitTextToSize(cli.morada,110),M,k.y+13);
      k.font(7.5,'bold',GREY);doc.text('DATA',W-M,k.y,{align:'right'});k.font(10.5,'bold');doc.text(dia(cli.data),W-M,k.y+7,{align:'right'});if(cli.ref){k.font(9,'normal',GREY);doc.text(cli.ref,W-M,k.y+13,{align:'right'})}
      k.rodape();k.y=150};
    return k;
  }

  // ---------- Casa (1, 2 ou 3 pisos) com os equipamentos nas divisões ----------
  const DEF=[['Garagem','Sala e cozinha'],['Quarto 1','Quarto 2'],['Sótão','Escritório']];
  function casa(k,x,y,w,pisos,itens,paineis){
    const {doc}=k,n=Math.min(3,Math.max(1,pisos|0||1)),fh=27,rh=24,top=y+rh,H=n*fh,base=top+H;
    // céu, chão e sol
    k.caixa(x-4,y-8,w+8,rh+H+16,SKY,4);k.cor([118,170,90],'fill');doc.rect(x-4,base,w+8,4,'F');k.cor(ORANGE,'fill');doc.circle(x+w-7,y-1,4.2,'F');
    // telhado com painéis na água do lado direito
    k.cor([156,72,52],'fill');doc.triangle(x-4,top,x+w/2,y,x+w+4,top,'F');
    const nP=Math.max(1,paineis|0||1),cols=Math.min(8,Math.ceil(nP/(nP>8?2:1))),rows=Math.ceil(nP/cols),x0=x+w/2+6,x1=x+w-14,slope=(top-y)/(w/2+4),pw=(x1-x0)/cols,ph=Math.min(5,(rh-10)/rows);
    let c=0;for(let r=0;r<rows;r++)for(let j=0;j<cols&&c<nP;j++,c++){const ax=x0+j*pw+.4,bx=ax+pw-.8,yy=(px)=>y+(px-(x+w/2))*slope+2.2+r*ph;
      k.cor([28,52,92],'fill');k.cor([170,195,225],'draw');doc.setLineWidth(.2);doc.lines([[bx-ax,yy(bx)-yy(ax)],[0,ph-.8],[ax-bx,yy(ax)-yy(bx)]],ax,yy(ax),[1,1],'FD',true)}
    k.font(7.5,'bold',WHITE);doc.text(nP+' painéis',x+w/4+2,top-4,{align:'center'});
    // paredes e pisos
    k.cor(WHITE,'fill');k.cor(NAVY,'draw');doc.setLineWidth(.6);doc.rect(x,top,w,H,'FD');
    const caixas={};const cw=w/2;
    for(let p=0;p<n;p++){const py=base-(p+1)*fh;if(p)doc.line(x,py+fh,x+w,py+fh);doc.setLineWidth(.35);doc.line(x+cw,py,x+cw,py+fh);doc.setLineWidth(.6);
      const aqui=itens.filter(i=>(i.piso|0)===p).map(i=>i.divisao),nomes=[...new Set(aqui.filter(Boolean))];for(const d of DEF[p])if(nomes.length<2&&!nomes.includes(d))nomes.push(d);
      nomes.slice(0,2).forEach((nm,j)=>{k.font(7,'bold',GREY);doc.text(nm.toUpperCase(),x+j*cw+2.5,py+4.6);caixas[p+'|'+nm.toLowerCase()]={x:x+j*cw,y:py,w:cw,h:fh,i:0}});
      k.font(6.5,'normal',GREY);doc.text(p===0?'Rés-do-chão':p+'.º piso',x-2,py+fh/2,{angle:90,align:'center'})}
    // porta e janelas
    k.cor([200,214,222],'fill');doc.rect(x+cw-9,base-12,6,12,'F');
    // equipamentos
    const pos={};
    for(const it of itens){const b=caixas[(it.piso|0)+'|'+String(it.divisao||'').toLowerCase()]||Object.values(caixas)[0];const ix=b.x+4+b.i*20,iy=b.y+7.5;b.i++;pos[it.tipo]={x:ix+7,y:iy+6};icone(k,it.tipo,ix,iy,it.rotulo)}
    // ligações: painéis → inversor → bateria
    doc.setLineDashPattern([1.2,1],0);doc.setLineWidth(.5);
    if(pos.inversor){k.cor(ORANGE,'draw');doc.line(x0+4,top-1,x0+4,top+1.5);doc.line(x0+4,top+1.5,pos.inversor.x,pos.inversor.y-6.5)}
    if(pos.inversor&&pos.bateria){k.cor(GREEN,'draw');doc.line(pos.inversor.x+7,pos.inversor.y,pos.bateria.x-7,pos.bateria.y)}
    doc.setLineDashPattern([],0);
    return base+6;
  }
  function icone(k,tipo,x,y,rot){const {doc}=k;doc.setLineWidth(.4);
    if(tipo==='inversor'){k.cor([236,240,243],'fill');k.cor(NAVY,'draw');doc.roundedRect(x,y,14,12,1.2,1.2,'FD');k.cor(ORANGE,'draw');doc.lines([[2,-2.4],[2,2.4],[2,2.4],[2,-2.4]],x+3,y+5.2,[1,1],'S');k.cor(GREEN,'fill');doc.circle(x+11.5,y+9.6,.8,'F')}
    else if(tipo==='bateria'){k.cor([226,243,228],'fill');k.cor(GREEN,'draw');doc.roundedRect(x,y,14,12,1.2,1.2,'FD');k.cor(GREEN,'fill');doc.rect(x+3,y+3,8,6,'F');k.font(7,'bold',WHITE);doc.text('+',x+7,y+7.4,{align:'center'})}
    else{k.cor(SOFT,'fill');k.cor(GREY,'draw');doc.roundedRect(x,y,14,12,1.2,1.2,'FD');k.font(6,'bold',GREY);doc.text('kWh',x+7,y+7.2,{align:'center'})}
    k.font(6.3,'bold');doc.text(doc.splitTextToSize(rot||'',19),x+7,y+15.2,{align:'center'})}

  // ---------- Dossier do fotovoltaico ----------
  function dossierPdf(jsPDF,d,logo){
    const s=root.EnatPoupanca.pvSavings(d.calc),k=base(jsPDF,logo,'Dossier da instalação solar'),{doc,W,M}=k,CW=W-2*M;
    k.capa('Dossier da sua instalação','A sua casa passa a produzir energia','Resumo da instalação fotovoltaica, da poupança prevista e de como a ENAT acompanha o seu sistema.',{nome:d.cliente,morada:d.morada,data:d.data,ref:d.ref});
    const w4=(CW-9)/4;
    k.kpi(M,k.y,w4,'Potência',num(s.kwp,2)+' kWp');k.kpi(M+w4+3,k.y,w4,'Produção / ano',num(s.prod)+' kWh');k.kpi(M+2*(w4+3),k.y,w4,'Poupança / ano',eur(s.ano1),GREEN);k.kpi(M+3*(w4+3),k.y,w4,'Retorno',s.payback==null?'—':num(s.payback,1)+' anos',GREEN);
    k.y+=31;k.secao('O que foi instalado');
    k.tabela(d.equipamentos.map(e=>[e.tipoNome,(e.qtd>1?e.qtd+' × ':'')+e.modelo+(e.local?' · '+e.local:'')]),M,CW,.5);
    k.y+=4;k.caixa(M,k.y,CW,26,[255,247,232]);k.font(10,'bold');doc.text('Em resumo',M+5,k.y+7.5);
    k.texto('Com estes valores, a instalação paga-se em '+anosTxt(s.payback)+'. Em 20 anos, a poupança acumulada estimada é de '+eur(s.marcos[20])+', ou seja, '+num(s.roi20)+'% acima do valor investido. Evita também cerca de '+num(s.co2)+' kg de CO2 por ano.',M+5,k.y+13.5,CW-10,9.6);
    // Página 2: a casa
    k.nova();k.secao('Onde ficou cada equipamento','Esquema simplificado da sua casa. As linhas a tracejado mostram o caminho da energia: dos painéis até ao inversor e do inversor até à bateria.');
    const fim=casa(k,M+24,k.y+10,CW-48,d.pisos,d.locais,d.nPaineis);k.y=fim+8;
    k.secao('Como funciona');
    k.bullets([['1. Os painéis captam a luz do sol','Produzem energia elétrica durante todo o dia, mesmo com céu nublado (com menos potência).'],
      ['2. O inversor transforma essa energia','Converte-a na energia usada pela casa e decide, a cada segundo, para onde ela vai.'],
      ...(d.temBateria?[['3. A bateria guarda o que sobra','A energia produzida de dia e não gasta fica guardada para a noite, em vez de ser vendida barata à rede.']]:[]),
      [(d.temBateria?'4':'3')+'. A rede só entra quando é preciso','Se a casa precisar de mais energia do que produz, a rede completa. O excedente pode ser vendido.']],M,CW);
    // Página 3: poupança
    k.nova();k.secao('Produção e poupança','Estimativa com base na localização da casa, na potência instalada e na sua fatura de eletricidade.');
    const w3=(CW-6)/3;k.kpi(M,k.y,w3,'Poupança média / mês',eur(s.mediaMensal),GREEN);k.kpi(M+w3+3,k.y,w3,'Poupança no 1.º ano',eur(s.ano1),GREEN);k.kpi(M+2*(w3+3),k.y,w3,'Investimento',eur(s.inv));k.y+=30;
    k.font(10.5,'bold');doc.text('Poupança prevista em cada mês (1.º ano)',M,k.y);k.grafMes(s.mensal,M+2,k.y+6,CW-4,40,v=>num(v)+'€');k.y+=58;
    k.font(10.5,'bold');doc.text('Poupança acumulada ao longo dos anos',M,k.y);k.grafAcum(s.marcos,s.inv,M+18,k.y+10,CW-20,58);k.y+=80;
    k.caixa(M,k.y,CW,18,[232,245,234]);k.font(11,'bold',GREEN);doc.text('O investimento fica pago em '+anosTxt(s.payback)+'.',M+5,k.y+7.5);k.font(9,'normal',GREY);doc.text('A partir daí, toda a energia produzida é poupança. Os painéis duram mais de 25 anos.',M+5,k.y+13.5);k.y+=26;
    k.font(9.5,'bold');doc.text('Pressupostos',M,k.y);k.y+=5.5;
    k.tabela([['Fatura de eletricidade antes da instalação',d.calc.faturaMensal?eur(d.calc.faturaMensal)+' / mês':'—'],['Preço da eletricidade',num(s.preco,3)+' €/kWh (aumento de '+num((d.calc.inc??.02)*100,0)+'% ao ano)'],['Energia produzida gasta em casa',num(s.auto*100)+'%'],['Venda do excedente à rede',num(s.venda,3)+' €/kWh'],['Perda de rendimento dos painéis','0,4% ao ano']],M,CW);
    // Página 4: tabela por anos + benefícios
    k.nova();k.secao('A sua poupança, ano a ano');
    k.tabela([3,6,10,15,20].map(a=>[a+' anos','poupança acumulada '+eur(s.marcos[a])+' · '+(s.marcos[a]>=s.inv?'lucro '+eur(s.marcos[a]-s.inv):'falta '+eur(s.inv-s.marcos[a])+' para pagar')]),M,CW);
    k.y+=6;k.secao('Os benefícios para si');
    k.bullets([['Fatura de eletricidade mais baixa, todos os meses','A energia que produz e gasta em casa deixa de ser comprada. É poupança imediata, desde o primeiro dia.'],
      ['Proteção contra a subida do preço da luz','Cada aumento da eletricidade torna a sua instalação mais rentável.'],
      ...(d.temBateria?[['Energia solar também à noite','A bateria guarda o excedente do dia para quando o sol já não está.']]:[]),
      ['A casa vale mais','Uma casa com produção própria e melhor certificado energético é mais valorizada e mais fácil de vender ou arrendar.'],
      ['Energia limpa','Menos emissões de CO2 e menos dependência da rede.'],
      ['Tudo acompanhado à distância','A ENAT vê o estado do sistema e atua antes de o cliente dar pela avaria (ver página seguinte).']],M,CW);
    // Página 5: garantias e acompanhamento
    k.nova();k.secao('Garantias dos equipamentos');
    k.tabela(d.garantias.map(g=>[g.equip,g.texto]),M,CW);k.y+=6;
    k.secao('Acompanhamento remoto pela ENAT');
    k.y=k.texto('O inversor'+(d.temBateria?' e a bateria estão':' está')+' ligado'+(d.temBateria?'s':'')+' à internet e a ENAT tem acesso à plataforma do fabricante ('+(d.plataforma||'AlphaCloud / SEMS')+'). Isto quer dizer que:',M,k.y,CW,9.8)+3;
    k.bullets(['Vemos a produção, o consumo e o estado da bateria, em tempo real.','Se aparecer uma avaria, recebemos o alerta e resolvemos à distância sempre que é possível, muitas vezes antes de o cliente dar por isso.','Se for preciso ir a casa, entramos em contacto consigo para marcar a manutenção.','Pode acompanhar tudo também na app do fabricante, no telemóvel.'],M,CW);
    k.y+=3;k.secao('O que fazer se faltar a luz');
    k.y=k.texto(d.temBateria&&d.backup?'O sistema tem função de backup: os circuitos ligados à saída de emergência continuam a funcionar com a energia da bateria. Evite ligar equipamentos de grande consumo (forno, placa, aquecedores) enquanto a rede estiver em baixo.':'Por segurança, o inversor desliga-se automaticamente quando falta a luz da rede (é uma exigência legal, para proteger quem trabalha na rede). Volta a ligar-se sozinho quando a luz regressa. Não precisa de fazer nada.',M,k.y,CW,9.6)+4;
    k.secao('Manutenção recomendada');
    k.bullets(['Uma visita técnica por ano: verificação das ligações, das proteções, do inversor e da bateria.','Limpeza dos painéis quando houver muita sujidade (pó, pólen, dejetos de aves).','Todos os anos recebe por email um relatório com a energia produzida e o dinheiro poupado.'],M,CW);
    k.y+=2;k.caixa(M,k.y,CW,24,[255,247,232]);k.font(10,'bold');doc.text('Gostou do nosso trabalho?',M+5,k.y+7.5);
    k.texto('Deixe-nos uma avaliação no Google: ajuda muito uma empresa local. E se indicar a ENAT a um amigo que avance com uma instalação, oferecemos-lhe a próxima manutenção.',M+5,k.y+13.5,CW-10,9.2);
    k.font(7,'normal',GREY);doc.text(doc.splitTextToSize('Os valores de produção e poupança são estimativas, calculadas com dados de radiação solar da localização e com os pressupostos indicados. A poupança real depende do consumo da casa, da meteorologia e do preço da eletricidade.',CW),M,282);
    return doc;
  }

  // ---------- Estudo de poupança: bomba de calor AQS / climatização ----------
  function estudoPdf(jsPDF,d,logo){
    const s=root.EnatPoupanca.hpSavings(d.calc),aqs=d.calc.tipo==='aqs',k=base(jsPDF,logo,'Estudo de poupança'),{doc,W,M}=k,CW=W-2*M;
    k.capa('Estudo de poupança',aqs?'Água quente com bomba de calor':'Aquecimento com bomba de calor','Quanto vai poupar por mês e por ano, e em quanto tempo recupera o investimento.',{nome:d.cliente,morada:d.morada,data:d.data,ref:d.ref});
    const w4=(CW-9)/4;
    k.kpi(M,k.y,w4,'Hoje gasta',eur(s.custoAntes)+'/ano');k.kpi(M+w4+3,k.y,w4,'Passa a gastar',eur(s.custoDepois)+'/ano',GREEN);k.kpi(M+2*(w4+3),k.y,w4,'Poupança / mês',eur(s.mediaMensal),GREEN);k.kpi(M+3*(w4+3),k.y,w4,'Retorno',s.payback==null?'—':num(s.payback,1)+' anos',GREEN);
    k.y+=31;k.secao('O equipamento proposto');
    k.tabela(d.equipamentos.map(e=>[e.tipoNome,e.modelo]),M,CW);k.y+=3;
    k.bullets(d.pontos||[],M,CW);
    k.y+=2;k.secao('Garantia e acompanhamento');
    k.tabela(d.garantias.map(g=>[g.equip,g.texto]),M,CW);k.y+=4;
    k.bullets(['Instalação feita pela ENAT, com arranque e explicação do funcionamento.',d.remoto?'Ligação à app do fabricante: a ENAT pode ver avarias e ajustar o equipamento à distância, com a sua autorização.':'Assistência técnica da ENAT, aqui perto, em Ponte de Lima.','Manutenção anual recomendada, para manter a eficiência e a garantia.'],M,CW);
    k.nova();k.secao('Hoje e depois',aqs?'Energia necessária para aquecer a água da casa durante um ano: '+num(s.util)+' kWh ('+num(d.calc.pessoas||3)+' pessoas).':'Energia necessária para aquecer a casa durante um ano: '+num(s.util)+' kWh.');
    const bw=CW/2-4,by=k.y,mx=Math.max(s.custoAntes,s.custoDepois)||1;
    [['Hoje · '+s.fonte.nome,s.custoAntes,ORANGE],['Com a bomba de calor',s.custoDepois,GREEN]].forEach(([t,v,c],i)=>{const x=M+i*(bw+8);k.caixa(x,by,bw,40);k.font(9,'bold',GREY);doc.text(t,x+5,by+8);k.font(18,'bold',c);doc.text(eur(v),x+5,by+19);k.font(8.5,'normal',GREY);doc.text('por ano · '+eur(v/12)+' por mês',x+5,by+25.5);k.cor(c,'fill');doc.roundedRect(x+5,by+30,(bw-10)*v/mx,4,1.5,1.5,'F')});
    k.y=by+48;k.caixa(M,k.y,CW,14,[232,245,234]);k.font(11,'bold',GREEN);doc.text('Gasta menos '+s.reducao+'% de energia: poupa '+eur(s.ano1)+' no primeiro ano.',M+5,k.y+9);
    k.y+=24;k.secao('Poupança acumulada','Considerando um aumento de '+num((d.calc.inc??.02)*100)+'% ao ano no preço da energia.');
    k.grafAcum(s.marcos,Number(d.calc.inv)||0,M+18,k.y+10,CW-20,56);k.y+=78;
    
    k.caixa(M,k.y,CW,18,[232,245,234]);k.font(11,'bold',GREEN);doc.text('O investimento de '+eur(d.calc.inv)+' fica pago em '+anosTxt(s.payback)+'.',M+5,k.y+7.5);k.font(9,'normal',GREY);doc.text('Rentabilidade em 20 anos: '+num(s.roi20)+'% sobre o valor investido.',M+5,k.y+13.5);k.y+=28;
    k.font(7,'normal',GREY);doc.text(doc.splitTextToSize('Estimativa com base no consumo indicado, no rendimento médio do equipamento (COP '+num(s.cop,1)+') e no preço atual da energia ('+num(s.fonte.preco,2)+' € por '+s.fonte.unidade+' hoje; eletricidade a '+num(d.calc.preco??.22,3)+' €/kWh). Os valores reais dependem dos hábitos de consumo e da evolução dos preços.',CW),M,280);
    return doc;
  }
  root.EnatDocs={dossierPdf,estudoPdf};
})(globalThis);

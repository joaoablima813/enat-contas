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

  function base(jsPDF,logo,titulo,docIn){
    const doc=docIn||new jsPDF({unit:'mm',format:'a4'}),W=210,H=297,M=16;let pag=0;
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
    k.capa=(sup,tit,sub,cli)=>{if(docIn)doc.addPage();pag=1;k.cor(NAVY,'fill');doc.rect(0,0,W,112,'F');k.cor(ORANGE,'fill');doc.rect(0,112,W,2.2,'F');
      if(logo){k.caixa(M,16,58,58*logo.h/logo.w+8,WHITE,3);doc.addImage(logo.data,'PNG',M+4,20,50,50*logo.h/logo.w)}
      k.font(10,'bold',ORANGE);doc.text(sup.toUpperCase(),M,64);k.font(25,'bold',WHITE);doc.text(doc.splitTextToSize(tit,W-2*M),M,76);k.font(11,'normal',[200,214,222]);doc.text(doc.splitTextToSize(sub,W-2*M),M,99);
      k.y=128;k.font(7.5,'bold',GREY);doc.text('PREPARADO PARA',M,k.y);k.font(14,'bold');doc.text(cli.nome||'Cliente',M,k.y+7);k.font(9.5,'normal',GREY);if(cli.morada)doc.text(doc.splitTextToSize(cli.morada,110),M,k.y+13);
      k.font(7.5,'bold',GREY);doc.text('DATA',W-M,k.y,{align:'right'});k.font(10.5,'bold');doc.text(dia(cli.data),W-M,k.y+7,{align:'right'});if(cli.ref){k.font(9,'normal',GREY);doc.text(cli.ref,W-M,k.y+13,{align:'right'})}
      k.rodape();k.y=150};
    return k;
  }

  // ---------- Estudo de poupança: bomba de calor AQS / climatização ----------
  function estudoPdf(jsPDF,d,logo,opts={}){
    const s=root.EnatPoupanca.hpSavings(d.calc),aqs=d.calc.tipo==='aqs',k=base(jsPDF,logo,'Estudo de poupança',opts.doc),{doc,W,M}=k,CW=W-2*M;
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
  root.EnatDocs=Object.assign(root.EnatDocs||{},{estudoPdf,_base:base,_cores:{NAVY,GREEN,ORANGE,GREY,SOFT,LINE,WHITE,SKY},_fmt:{eur,num,anosTxt,dia,MESES}});
})(globalThis);

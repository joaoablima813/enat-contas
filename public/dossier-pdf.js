// Dossier técnico da instalação fotovoltaica (enviado ao cliente ao concluir a obra).
// Casa em perspetiva isométrica (arquitetura moderna, 1 a 3 pisos), com os painéis na cobertura e o inversor e a
// bateria visíveis num corte da divisão onde ficaram. Tudo vetorial (jsPDF): fica nítido e leve.
// Depende de documentos-pdf.js (base, cores) e poupanca-math.js.
(function(root){
  const C={ink:[22,34,42],sub:[96,108,116],mute:[150,160,166],rule:[222,227,230],paper:[250,250,248],soft:[243,245,246],
    accent:[230,140,20],green:[38,128,70],navy:[18,44,59],
    wT:[247,247,245],wL:[232,233,231],wR:[214,216,214],aT:[86,92,98],aL:[60,65,71],aR:[44,49,54],
    wood:[176,128,84],woodD:[140,98,62],glass:[146,184,206],glassD:[112,150,174],glassL:[205,226,238],
    pv:[24,44,78],pvL:[70,104,150],frame:[200,206,212],lawn:[222,232,214],shadow:[30,40,50],tree:[128,160,112],treeD:[98,130,88]};
  const MES=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
  const eur=(n,d=0)=>Number(n||0).toLocaleString('pt-PT',{minimumFractionDigits:d,maximumFractionDigits:d}).replace(/[  ]/g,' ')+' €';
  const num=(n,d=0)=>Number(n||0).toLocaleString('pt-PT',{minimumFractionDigits:d,maximumFractionDigits:d}).replace(/[  ]/g,' ');
  const anosTxt=v=>{if(v==null)return 'mais de 25 anos';const a=Math.floor(v),m=Math.round((v-a)*12);return a+(a===1?' ano':' anos')+(m?' e '+m+(m===1?' mês':' meses'):'')};
  const dataPt=s=>{const d=s?new Date(s+'T12:00:00'):new Date();return d.toLocaleDateString('pt-PT',{day:'numeric',month:'long',year:'numeric'})};

  // ---------- Motor isométrico ----------
  function iso(doc,ox,oy,s){
    const c=Math.cos(Math.PI/6);
    const P=(x,y,z)=>[ox+(x-y)*c*s,oy+(x+y)*.5*s-z*s];
    const poly=(pts,fill,stroke,lw=.18)=>{const q=pts.map(p=>P(...p)),rel=q.slice(1).map((p,i)=>[p[0]-q[i][0],p[1]-q[i][1]]);
      if(fill)doc.setFillColor(...fill);if(stroke){doc.setDrawColor(...stroke);doc.setLineWidth(lw)}doc.lines(rel,q[0][0],q[0][1],[1,1],fill&&stroke?'FD':fill?'F':'S',true)};
    const alpha=(a,fn)=>{if(doc.GState){doc.setGState(new doc.GState({opacity:a}));fn();doc.setGState(new doc.GState({opacity:1}))}else fn()};
    // Caixa: topo, face esquerda (plano y=y+d) e face direita (plano x=x+w).
    const box=(x,y,z,w,d,h,T,L,R,edge=[255,255,255])=>{
      poly([[x,y+d,z],[x+w,y+d,z],[x+w,y+d,z+h],[x,y+d,z+h]],L);
      poly([[x+w,y,z],[x+w,y+d,z],[x+w,y+d,z+h],[x+w,y,z+h]],R);
      poly([[x,y,z+h],[x+w,y,z+h],[x+w,y+d,z+h],[x,y+d,z+h]],T);
      doc.setDrawColor(...edge);doc.setLineWidth(.12);const l=(a,b)=>{const p=P(...a),q=P(...b);doc.line(p[0],p[1],q[0],q[1])};
      l([x,y+d,z+h],[x+w,y+d,z+h]);l([x+w,y+d,z+h],[x+w,y,z+h]);l([x+w,y+d,z],[x+w,y+d,z+h])};
    const faceL=(Y,x1,x2,z1,z2,f,st,lw)=>poly([[x1,Y,z1],[x2,Y,z1],[x2,Y,z2],[x1,Y,z2]],f,st,lw);
    const faceR=(X,y1,y2,z1,z2,f,st,lw)=>poly([[X,y1,z1],[X,y2,z1],[X,y2,z2],[X,y1,z2]],f,st,lw);
    // Vidro com reflexo em diagonal.
    const linha=(a,b,c=C.aR,lw=.22)=>{const p=P(...a),q=P(...b);doc.setDrawColor(...c);doc.setLineWidth(lw);doc.line(p[0],p[1],q[0],q[1])};
    const glassL=(Y,x1,x2,z1,z2)=>{faceL(Y,x1,x2,z1,z2,C.glass);const m=(x1+x2)/2;poly([[x1,Y,z2],[m,Y,z2],[x1+(x2-x1)*.2,Y,z1],[x1,Y,z1]],C.glassL);faceL(Y,x1,x2,z1,z2,null,C.aR,.35);
      const n=Math.max(1,Math.round((x2-x1)/1.4));for(let i=1;i<n;i++){const x=x1+(x2-x1)*i/n;linha([x,Y,z1],[x,Y,z2])}linha([x1,Y,z1+.9],[x2,Y,z1+.9],C.aR,.12)};
    const glassR=(X,y1,y2,z1,z2)=>{faceR(X,y1,y2,z1,z2,C.glassD);const m=(y1+y2)/2;poly([[X,y1,z2],[X,m,z2],[X,y1+(y2-y1)*.25,z1],[X,y1,z1]],C.glass);faceR(X,y1,y2,z1,z2,null,C.aR,.35);
      const n=Math.max(1,Math.round((y2-y1)/1.4));for(let i=1;i<n;i++){const y=y1+(y2-y1)*i/n;linha([X,y,z1],[X,y,z2])}};
    return{P,poly,box,faceL,faceR,glassL,glassR,alpha,linha,doc,s};
  }

  // ---------- Casa moderna ----------
  // pisos 1–3; locais: [{tipo:'inversor'|'bateria'|'contador', piso, divisao, rotulo}]; nPaineis.
  // Devolve as posições (no papel) dos marcadores numerados, para as legendas.
  function casa(doc,ox,oy,s,pisos,locais,nPaineis){
    const n=Math.min(3,Math.max(1,pisos|0||1)),I=iso(doc,ox,oy,s),{P,poly,box,faceL,faceR,glassL,glassR,alpha,linha}=I;
    const F=3.1;// altura de cada piso (m)
    // Volumes: r/c largo em branco; 1.º piso em antracite, em consola; 2.º piso recuado em branco.
    const blocos=[{x:0,y:0,w:11,d:7.4,T:C.wT,L:C.wL,R:C.wR},{x:1.6,y:-.2,w:10.6,d:6.4,T:C.aT,L:C.aL,R:C.aR},{x:1.2,y:.6,w:6.6,d:5.4,T:C.wT,L:C.wL,R:C.wR}].slice(0,n);
    if(n===1)blocos[0]={x:0,y:0,w:12.5,d:7.6,T:C.wT,L:C.wL,R:C.wR};
    const topo=blocos[n-1],zTop=n*F;
    // chão, relvado e sombra
    alpha(.55,()=>poly([[-3,-3,0],[17,-3,0],[17,13,0],[-3,13,0]],C.lawn));
    alpha(.14,()=>poly([[11,0,0],[16.5,2.5,0],[16.5,10,0],[11,7.4,0]],C.shadow));
    // caminho de entrada
    poly([[3.2,7.4,0],[5,7.4,0],[5,12,0],[3.2,12,0]],[236,234,228]);for(let yy=8.1;yy<12;yy+=.7)linha([3.2,yy,0],[5,yy,0],[214,210,200],.15);
    // árvore atrás (lado esquerdo)
    arvore(I,-1.5,1.2,4.6);
    const marc={};
    const grupos={};for(const l of locais){const k=Math.min(n-1,l.piso|0)+'|'+String(l.divisao||'Garagem');(grupos[k]=grupos[k]||[]).push(l)}
    // Corte de uma divisão na fachada esquerda, com os equipamentos encostados à parede do fundo.
    const corte=(p,i,k,its)=>{const b=blocos[p],z=p*F,Y=b.y+b.d+.004,x1=b.x+(i===0?.5:5.2),x2=x1+2.6,z1=z+.12,z2=z+2.55,dep=1.4;
      poly([[x1,Y-dep,z1],[x2,Y-dep,z1],[x2,Y,z1],[x1,Y,z1]],[214,206,192]);faceL(Y-dep,x1,x2,z1,z2,[238,236,230]);faceR(x1,Y-dep,Y,z1,z2,[222,219,212]);
      let ex=x1+.3;
      for(const it of its){const Yb=Y-dep+.05;
        if(it.tipo==='bateria'){box(ex,Yb,z1,.62,.24,1.05,[200,204,208],[236,238,240],[208,212,216]);faceL(Yb+.241,ex+.08,ex+.18,z1+.8,z1+.9,C.green);marc[it.tipo]=P(ex+.31,Yb+.24,z1+.6);ex+=.9}
        else if(it.tipo==='inversor'){box(ex,Yb,z1+.95,.56,.2,.7,[226,228,230],[246,247,248],[218,220,222]);faceL(Yb+.201,ex+.12,ex+.44,z1+1.35,z1+1.5,C.pv);marc[it.tipo]=P(ex+.28,Yb+.2,z1+1.3);ex+=.85}
        else{box(ex,Yb,z1+1.1,.4,.12,.55,[236,236,236],[250,250,250],[226,226,226]);marc[it.tipo]=P(ex+.2,Yb+.12,z1+1.35);ex+=.6}}
      doc.setDrawColor(...C.ink);doc.setLineWidth(.25);const a=P(x1,Y,z1),bb=P(x2,Y,z1),c=P(x2,Y,z2),d=P(x1,Y,z2);doc.lines([[bb[0]-a[0],bb[1]-a[1]],[c[0]-bb[0],c[1]-bb[1]],[d[0]-c[0],d[1]-c[1]]],a[0],a[1],[1,1],'S',true);
      marc['div'+k]={p:P((x1+x2)/2,Y,z2+.25),nome:its[0].divisao||'Garagem',x:x1+1.3}};
    blocos.forEach((b,p)=>{
      const z=p*F;box(b.x,b.y,z,b.w,b.d,F,b.T,b.L,b.R,p===1?[90,96,102]:[255,255,255]);
      if(p===0){faceL(b.y+b.d+.001,b.x,b.x+b.w,0,.22,[186,190,192]);faceR(b.x+b.w+.001,b.y,b.y+b.d,0,.22,[170,174,176])}
      alpha(.08,()=>{faceL(b.y+b.d+.001,b.x,b.x+b.w,z+F-.35,z+F,C.shadow);faceR(b.x+b.w+.001,b.y,b.y+b.d,z+F-.35,z+F,C.shadow)});
      if(p===1){for(let yy=b.y+.4;yy<b.y+b.d-.3;yy+=.32)faceR(b.x+b.w+.001,yy,yy+.16,z+.25,z+F-.25,C.wood)}
      const meus=Object.entries(grupos).filter(([k])=>Number(k.split('|')[0])===p);
      if(p===0){glassR(b.x+b.w+.002,b.y+1,b.y+5.2,z+.15,z+2.6);glassL(b.y+b.d+.002,b.x+6,b.x+b.w-.6,z+.15,z+2.6);faceL(b.y+b.d+.003,b.x+3.3,b.x+4.5,0,2.4,C.woodD);faceL(b.y+b.d+.004,b.x+3.3,b.x+4.5,0,2.4,null,C.aR,.3);linha([b.x+4.3,b.y+b.d+.005,1],[b.x+4.3,b.y+b.d+.005,1.5],[220,220,220],.35);
        box(b.x+3,b.y+b.d,2.62,1.8,1.1,.14,[246,246,244],[226,228,226],[212,214,212]);box(b.x+3.1,b.y+b.d,0,1.6,.5,.16,[226,226,222],[210,210,206],[198,198,194]);
        for(const lx of [b.x+3.05,b.x+4.75]){const q=P(lx,b.y+b.d+.01,2.05);doc.setFillColor(255,214,120);doc.circle(q[0],q[1],.45,'F')}}
      if(p===1){glassL(b.y+b.d+.002,b.x+7.4,b.x+b.w-.5,z+.5,z+2.6);if(!meus.length)glassL(b.y+b.d+.002,b.x+.8,b.x+4.6,z+.5,z+2.6)}
      if(p===2){glassR(b.x+b.w+.002,b.y+.8,b.y+3.6,z+.4,z+2.5);glassL(b.y+b.d+.002,b.x+3.6,b.x+b.w-.6,z+.4,z+2.5)}
      meus.forEach(([k,its],i)=>corte(p,i,k,its));
      const pz=z+F;poly([[b.x,b.y+b.d,pz],[b.x+b.w,b.y+b.d,pz],[b.x+b.w,b.y+b.d,pz+.22],[b.x,b.y+b.d,pz+.22]],p===1?C.aL:C.wL);
      poly([[b.x+b.w,b.y,pz],[b.x+b.w,b.y+b.d,pz],[b.x+b.w,b.y+b.d,pz+.22],[b.x+b.w,b.y,pz+.22]],p===1?C.aR:C.wR);
    });
    if(n===3){const lo=blocos[1],xa=topo.x+topo.w+.2,xb=lo.x+lo.w,Y=lo.y+lo.d,zz=2*F+.22;alpha(.35,()=>{poly([[xa,Y,zz],[xb,Y,zz],[xb,Y,zz+1],[xa,Y,zz+1]],C.glassL);poly([[xb,lo.y,zz],[xb,Y,zz],[xb,Y,zz+1],[xb,lo.y,zz+1]],C.glassL)});linha([xa,Y,zz+1],[xb,Y,zz+1],[150,160,168],.25);linha([xb,Y,zz+1],[xb,lo.y,zz+1],[150,160,168],.25)}
    // Módulos inclinados em filas: primeiro na cobertura de cima; os que não cabem vão para a cobertura exposta abaixo.
    const areas=[{x0:topo.x+.6,x1:topo.x+topo.w-.5,y0:topo.y+.5,y1:topo.y+topo.d-.5,z:zTop}];
    if(n>=2){const lo=blocos[n-2];if(lo.x+lo.w-.4-(topo.x+topo.w+.5)>1.2)areas.push({x0:topo.x+topo.w+.5,x1:lo.x+lo.w-.4,y0:lo.y+.5,y1:lo.y+lo.d-.5,z:(n-1)*F})}
    const pw=1.08,pd=1.55,gap=.7;let falta=nPaineis|0||1,pvMarc=null;
    for(const A of areas){const zp=A.z+.25,porFila=Math.max(1,Math.floor((A.x1-A.x0)/(pw+.06))),filasMax=Math.max(1,Math.floor((A.y1-A.y0+gap)/(pd*.9+gap)));
      const tot=Math.min(falta,porFila*filasMax),filas=Math.ceil(tot/porFila);let c=0;falta-=tot;
      for(let f=0;f<filas;f++){const yb=A.y0+f*(pd*.9+gap),yf=yb+pd*.9;for(let j=0;j<porFila&&c<tot;j++,c++){const x=A.x0+j*(pw+.06);
        alpha(.25,()=>poly([[x+.1,yb+.15,A.z+.001],[x+pw+.1,yb+.15,A.z+.001],[x+pw+.1,yf+.2,A.z+.001],[x+.1,yf+.2,A.z+.001]],C.shadow));
        linha([x+.1,yb+.05,A.z],[x+.1,yb+.05,zp+.6],[150,156,162],.2);linha([x+pw-.1,yb+.05,A.z],[x+pw-.1,yb+.05,zp+.6],[150,156,162],.2);
        poly([[x,yb,zp+.62],[x+pw,yb,zp+.62],[x+pw,yf,zp],[x,yf,zp]],C.pv,C.frame,.15);
        doc.setDrawColor(...C.pvL);doc.setLineWidth(.08);for(const t of [1/3,2/3]){const p=P(x+pw*t,yb,zp+.62),q=P(x+pw*t,yf,zp);doc.line(p[0],p[1],q[0],q[1])}
        if(!pvMarc&&f===0&&j===Math.floor(Math.min(porFila,tot)/2))pvMarc=P(x+pw/2,yb+.4,zp+.6)}}
      if(falta<=0)break}
    marc.paineis=pvMarc;
    // linha de energia: dos painéis, pela fachada, até ao corte do inversor
    if(marc.inversor){doc.setDrawColor(...C.accent);doc.setLineWidth(.45);doc.setLineDashPattern([1.1,.8],0);
      const inv=locais.find(l=>l.tipo==='inversor'),pi=Math.min(n-1,inv?.piso|0),bi=blocos[pi],xr=(marc['div'+pi+'|'+String(inv?.divisao||'Garagem')]?.x)||bi.x+1.7,rota=[P(xr,topo.y+topo.d,zTop+.1)];for(let p=n-1;p>pi;p--){const b=blocos[p];rota.push(P(xr,b.y+b.d,p*F+.02));rota.push(P(xr,blocos[p-1].y+blocos[p-1].d,p*F+.02))}rota.push(P(xr,bi.y+bi.d,pi*F+2.6));
      let q=pvMarc;for(const r of rota){doc.line(q[0],q[1],r[0],r[1]);q=r}doc.setLineDashPattern([],0)}
    // sebe, muro baixo, árvores e arbustos (à frente da casa: desenhados no fim)
    box(6,9.4,0,7.5,.6,.7,[120,152,104],[104,136,92],[92,122,82]);
    box(-2.2,12,0,5.2,.35,.55,[214,216,214],[236,237,235],[222,224,222]);box(5.2,12,0,10,.35,.55,[214,216,214],[236,237,235],[222,224,222]);
    arvore(I,14.2,8.2,3.8);arvore(I,1.2,10.6,2.2);for(const [ax,ay] of [[6.4,8.6],[8.6,8.7],[10.8,8.8]]){const q=P(ax,ay,.35);doc.setFillColor(...C.treeD);doc.circle(q[0]+.3,q[1]+.3,.55*s,'F');doc.setFillColor(...C.tree);doc.circle(q[0],q[1],.5*s,'F')}
    return marc;
  }
  function arvore(I,x,y,h){const {P,alpha,doc,s}=I,a=P(x,y,0),b=P(x,y,h*.55),c=P(x,y,h*.82);alpha(.16,()=>{doc.setFillColor(...C.shadow);doc.ellipse(a[0]+h*.25*s,a[1]+.3,h*.38*s,h*.14*s,"F")});doc.setDrawColor(...C.woodD);doc.setLineWidth(.6);doc.line(a[0],a[1],b[0],b[1]);doc.setFillColor(...C.treeD);doc.circle(c[0]+.5,c[1]+.5,h*.3*s,"F");doc.setFillColor(...C.tree);doc.circle(c[0],c[1],h*.27*s,"F");alpha(.35,()=>{doc.setFillColor(255,255,255);doc.circle(c[0]-h*.09*s,c[1]-h*.09*s,h*.1*s,"F")})}

  // ---------- PDF ----------
  function dossierPdf(jsPDF,d,logo){
    const s=root.EnatPoupanca.pvSavings(d.calc),doc=new jsPDF({unit:'mm',format:'a4'}),W=210,H=297,M=18,CW=W-2*M;let pag=0,y=0;
    const cor=(c,t='t')=>t==='t'?doc.setTextColor(...c):t==='f'?doc.setFillColor(...c):doc.setDrawColor(...c);
    const f=(sz,w='normal',c=C.ink)=>{doc.setFont('helvetica',w);doc.setFontSize(sz);cor(c)};
    const txt=(t,x,yy,w,sz=9.6,wt='normal',c=C.ink,lh=1.5)=>{f(sz,wt,c);const l=doc.splitTextToSize(String(t),w);doc.text(l,x,yy,{lineHeightFactor:lh});return yy+l.length*sz*.3528*lh};
    const cap=(t,x,yy,c=C.sub,sz=7.2,al)=>{f(sz,'bold',c);const u=String(t).toUpperCase();if(al==='right')x-=doc.getTextWidth(u)+.45*u.length;doc.text(u,x,yy,{charSpace:.45})};
    const regra=(yy,x1=M,x2=W-M,c=C.rule,lw=.25)=>{cor(c,'d');doc.setLineWidth(lw);doc.line(x1,yy,x2,yy)};
    const rodape=()=>{regra(H-14);f(7,'normal',C.mute);doc.text('Enat – Energias Naturais · Ponte de Lima · pontedelima@enat.pt · enat-pontedelima.pt',M,H-9.5);doc.text(String(pag).padStart(2,'0'),W-M,H-9.5,{align:'right'})};
    const pagina=(nr,titulo,lead)=>{doc.addPage();pag++;
      if(logo)doc.addImage(logo.data,'PNG',M,11,19,19*logo.h/logo.w);cap('Dossier técnico · '+(d.cliente||''),W-M,15.5,C.mute,6.8,'right');regra(21);rodape();
      f(30,'bold',C.rule);doc.text(nr,M,42);f(17,'bold');doc.text(titulo,M+16,41);y=48;if(lead)y=txt(lead,M+16,y,CW-16,9.4,'normal',C.sub)+2;y+=6};
    const kpis=(items,yy,h=24)=>{const w=CW/items.length;items.forEach(([l,v,sub,c],i)=>{const x=M+i*w;if(i){cor(C.rule,'d');doc.setLineWidth(.25);doc.line(x,yy+2,x,yy+h-2)}
      cap(l,x+(i?6:0),yy+5);f(17,'bold',c||C.ink);doc.text(v,x+(i?6:0),yy+14);if(sub){f(7.6,'normal',C.sub);doc.text(sub,x+(i?6:0),yy+19.5)}});return yy+h};
    const linhas=(rows,yy,colW=.42)=>{rows.forEach(([a,b],i)=>{f(8.8,'normal',C.sub);doc.text(a,M,yy);f(8.8,'bold');doc.text(doc.splitTextToSize(String(b),CW*(1-colW)),M+CW*colW,yy);const n=doc.splitTextToSize(String(b),CW*(1-colW)).length;yy+=4.2*n+1.6;regra(yy-3.2,M,W-M,C.rule,.18)});return yy};

    const pct=v=>num(v*100)+'%';
    // ===== Capa =====
    pag=1;cor(C.paper,'f');doc.rect(0,0,W,H,'F');
    if(logo)doc.addImage(logo.data,'PNG',M,16,30,30*logo.h/logo.w);
    cap('Dossier técnico · Instalação fotovoltaica',W-M,22,C.sub,7.2,'right');
    cap('Preparado para',M,52,C.mute);f(24,'bold');doc.text(d.cliente||'Cliente',M,63);f(10,'normal',C.sub);if(d.morada)doc.text(doc.splitTextToSize(d.morada,CW),M,70);
    f(13,'normal',C.ink);doc.text('Sistema solar de '+num(s.kwp,2)+' kWp'+(d.temBateria?' com armazenamento':''),M,81);
    casa(doc,W/2-4,124,5.9,d.pisos,d.locais,d.nPaineis);
    let yy=212;regra(yy-4,M,W-M,C.ink,.4);
    yy=kpis([['Potência instalada',num(s.kwp,2)+' kWp',d.nPaineis+' módulos'],['Produção anual',num(s.prod)+' kWh','estimativa do 1.º ano'],['Poupança anual',eur(s.ano1),eur(s.mediaMensal)+' por mês',C.green],['Retorno',s.payback==null?'—':num(s.payback,1)+' anos',anosTxt(s.payback),C.green]],yy);
    regra(yy+2);
    f(8.6,'normal',C.sub);doc.text(doc.splitTextToSize('Este documento reúne a descrição da sua instalação, o desempenho previsto, o retorno do investimento, as garantias dos equipamentos e a forma como a ENAT acompanha o sistema. Seguem em anexo as fichas técnicas dos equipamentos instalados.',CW),M,yy+10,{lineHeightFactor:1.5});
    cap('Data',M,H-26,C.mute);f(9.5,'bold');doc.text(dataPt(d.data),M,H-20.5);
    if(d.ref){cap('Referência',W/2,H-26,C.mute);f(9.5,'bold');doc.text(d.ref,W/2,H-20.5)}
    

    // ===== 01 A sua instalação =====
    pagina('01','A sua instalação','Esquema da sua casa com a localização de cada equipamento. O corte mostra a divisão onde ficaram o inversor e a bateria; a linha laranja indica o caminho da energia.');
    const mk=casa(doc,W/2-12,y+30,6.9,d.pisos,d.locais,d.nPaineis);
    // legendas numeradas
    const leg=[['paineis','Módulos fotovoltaicos',(d.nPaineis||'')+' × '+(d.equipamentos.find(e=>/pain|módul/i.test(e.tipoNome))?.modelo||'')+' · cobertura'],
      ...d.locais.map(l=>[l.tipo,l.tipo==='inversor'?'Inversor':l.tipo==='bateria'?'Bateria':'Contador',(d.equipamentos.find(e=>e.tipo===l.tipo)?.modelo||l.rotulo||'')+' · '+(l.divisao||'')+(d.pisos>1?(l.piso|0)===0?' (rés-do-chão)':' ('+l.piso+'.º piso)':'')])];
    let ly=y+118;
    leg.forEach(([t,a,b],i)=>{const p=mk[t];if(p){cor(C.ink,'f');doc.circle(p[0],p[1],2.2,'F');f(7.5,'bold',[255,255,255]);doc.text(String(i+1),p[0],p[1]+1,{align:'center'})}
      cor(C.ink,'f');doc.circle(M+2.2,ly-1.2,2.2,'F');f(7.5,'bold',[255,255,255]);doc.text(String(i+1),M+2.2,ly-.2,{align:'center'});
      f(9.4,'bold');doc.text(a,M+8,ly);f(8.6,'normal',C.sub);doc.text(b,M+8,ly+4.4);ly+=11});
    y=ly+4;cap('Especificações do sistema',M,y);y+=6;
    y=linhas([['Potência de pico',num(s.kwp,2)+' kWp'],...d.equipamentos.map(e=>[e.tipoNome,(e.qtd>1?e.qtd+' × ':'')+e.modelo]),['Tipo de ligação','Autoconsumo com ligação à rede (UPAC)'],['Monitorização',(d.plataforma||'Plataforma do fabricante')+' · acesso remoto ENAT'],['Data de conclusão',dataPt(d.data)]],y);

    // ===== 02 Desempenho previsto =====
    pagina('02','Desempenho previsto','Produção estimada com dados de radiação solar para a localização da casa e a potência instalada.');
    y=kpis([['Produção anual',num(s.prod)+' kWh'],['Autoconsumo',pct(s.auto),'da produção usada em casa'],['Autossuficiência',pct(s.autossuf),'do consumo da casa'],['Poupança média',eur(s.mediaMensal),'por mês',C.green]],y)+8;
    cap('Produção mensal estimada (kWh)',M,y);y+=6;
    { const v=s.kwhMes,mx=Math.max(...v),h=46,bw=CW/12*.56;for(let i=0;i<=3;i++){const yy=y+h-h*i/3;regra(yy,M,W-M,C.rule,.15)}
      v.forEach((k,i)=>{const bh=h*k/mx,bx=M+CW/12*(i+.5)-bw/2;cor(C.navy,'f');doc.rect(bx,y+h-bh,bw,bh,'F');f(6.6,'bold',C.sub);doc.text(num(k),bx+bw/2,y+h-bh-1.6,{align:'center'});f(7.2,'normal',C.sub);doc.text(MES[i],bx+bw/2,y+h+4.6,{align:'center'})});y+=h+13}
    cap('Poupança mensal estimada no 1.º ano',M,y);y+=4;
    { const cw=CW/12;s.mensal.forEach((v,i)=>{const x=M+cw*i;cor(i%2?C.paper:C.soft,'f');doc.rect(x,y,cw,13,'F');f(6.8,'normal',C.sub);doc.text(MES[i],x+cw/2,y+4.6,{align:'center'});f(8.4,'bold',C.green);doc.text(num(v),x+cw/2,y+10.2,{align:'center'})});y+=19;
      f(7.2,'normal',C.mute);doc.text('Valores em euros. Inclui a energia gasta em casa (que deixa de comprar) e a venda do excedente à rede.',M,y);y+=10}
    cap('Balanço anual de energia (1.º ano)',M,y);y+=5;
    y=linhas([['Energia produzida pelos módulos',num(s.prod)+' kWh'],['Usada em casa no momento em que é produzida',num(s.autoconsumoKwh-s.bateriaKwhAno)+' kWh'],...(s.bat?[['Guardada na bateria e usada à noite',num(s.bateriaKwhAno)+' kWh (já sem as perdas de carga e descarga)']]:[]),['Excedente vendido à rede',num(s.excedenteKwh)+' kWh'],['Consumo anual da casa',num(s.consumo)+' kWh'+(s.consumoEstimado?' (estimado a partir da fatura)':'')],['Consumo coberto pela energia solar',pct(s.autossuf)]],y,.55)+4;
    cap('Como funciona o seu sistema',M,y);y+=7;
    { const passos=[['Captação','Os módulos convertem a luz do sol em eletricidade, também com céu nublado.'],['Conversão','O inversor transforma-a na energia usada em casa e gere o fluxo a cada segundo.'],...(d.temBateria?[['Armazenamento','A bateria guarda o excedente do dia para a noite.']]:[]),['Rede','A rede completa quando é preciso e recebe o excedente.']],w=CW/passos.length;
      passos.forEach(([t,dd],i)=>{const x=M+w*i;f(20,'bold',C.rule);doc.text(String(i+1).padStart(2,'0'),x,y+4);f(9.4,'bold');doc.text(t,x,y+11);txt(dd,x,y+16,w-6,8,'normal',C.sub,1.4)});y+=34}

    // ===== 03 Retorno do investimento =====
    pagina('03','Retorno do investimento','Poupança acumulada face ao valor investido, com aumento do preço da eletricidade de '+num((d.calc.inc??.02)*100)+'% ao ano e perda de rendimento dos módulos de 0,4% ao ano.');
    y=kpis([['Investimento',eur(s.inv)],['Recupera em',s.payback==null?'—':num(s.payback,1)+' anos',anosTxt(s.payback),C.green],['Poupado em 20 anos',eur(s.marcos[20]),'',C.green],['Rentabilidade',num(s.roi20)+'%','em 20 anos']],y)+8;
    // gráfico: curva acumulada (25 anos) com marcos 3/6/10/15/20 e linha do investimento
    { const gx=M+16,gw=CW-16,gh=70,gy=y+4,mx=Math.max(s.inv*1.2,s.anos[19].acumulado*1.08),X=a=>gx+gw*a/20,Y=v=>gy+gh-gh*v/mx;
      for(let i=0;i<=4;i++){const v=mx*i/4;regra(Y(v),gx,gx+gw,C.rule,.15);f(6.6,'normal',C.mute);doc.text(eur(v),gx-2,Y(v)+1,{align:'right'})}
      // área
      const pts=[[0,0],...s.anos.slice(0,20).map(a=>[a.ano,a.acumulado])];const q=pts.map(([a,v])=>[X(a),Y(v)]);
      cor([226,240,230],'f');doc.lines([...q.slice(1).map((p,i)=>[p[0]-q[i][0],p[1]-q[i][1]]),[0,Y(0)-q[q.length-1][1]],[X(0)-q[q.length-1][0],0]],q[0][0],q[0][1],[1,1],'F',true);
      cor(C.green,'d');doc.setLineWidth(.7);for(let i=1;i<q.length;i++)doc.line(q[i-1][0],q[i-1][1],q[i][0],q[i][1]);
      cor(C.ink,'d');doc.setLineWidth(.35);doc.setLineDashPattern([1.4,1],0);doc.line(gx,Y(s.inv),gx+gw,Y(s.inv));doc.setLineDashPattern([],0);f(7.2,'bold');doc.text('Investimento '+eur(s.inv),gx+1,Y(s.inv)-1.8);
      if(s.payback!=null&&s.payback<=20){const px=X(s.payback);cor(C.accent,'f');doc.circle(px,Y(s.inv),1.6,'F');f(7.4,'bold',C.accent);doc.text('Retorno: '+num(s.payback,1)+' anos',px+2.5,Y(s.inv)+5)}
      [3,6,10,15,20].forEach(a=>{const v=s.marcos[a];cor(C.green,'f');doc.circle(X(a),Y(v),1.2,'F');f(7.2,'bold',C.green);doc.text(eur(v),X(a),Y(v)-3,{align:'center'});f(7.2,'normal',C.sub);doc.text(a+' anos',X(a),gy+gh+5,{align:'center'})});
      y=gy+gh+14}
    cap('Poupança acumulada',M,y);y+=5;
    { const cols=['','Poupança nesse ano','Acumulado','Saldo face ao investimento'],cx=[M,M+40,M+90,M+132];f(7.4,'bold',C.mute);cols.forEach((c,i)=>doc.text(c,cx[i],y));y+=2;regra(y,M,W-M,C.ink,.3);y+=5.5;
      [3,6,10,15,20].forEach(a=>{const r=s.anos[a-1];f(9,'bold');doc.text(a+' anos',cx[0],y);f(9,'normal');doc.text(eur(r.poupanca),cx[1],y);f(9,'bold');doc.text(eur(r.acumulado),cx[2],y);f(9,'bold',r.liquido>=0?C.green:C.accent);doc.text((r.liquido>=0?'+ ':'- ')+eur(Math.abs(r.liquido)),cx[3],y);y+=3;regra(y,M,W-M,C.rule,.15);y+=5});y+=4}
    if(s.semBateria)pagina('03','Bateria e pressupostos');
    cap('Pressupostos dos cálculos',M,y);y+=5;
    y=linhas([['Consumo anual da casa',num(s.consumo)+' kWh'+(s.consumoEstimado?' (estimado: 85% da fatura mensal é energia)':'')],['Parte do consumo durante as horas de sol',pct(s.dia)],['Preço da eletricidade (1.º ano, com taxas)',num(s.preco,3)+' €/kWh, a subir '+num((d.calc.inc??.02)*100)+'% ao ano'],['Venda do excedente à rede',num(s.venda,3)+' €/kWh (preço fixo)'],['Perda de rendimento dos módulos','0,4% ao ano'],['Coincidência do consumo diurno com a produção','85% (margem para dias nublados e consumos fora de horas)'],...(s.bat?[['Bateria','capacidade útil de 90%, perdas de 10%, aproveitamento médio de 75%, perda de capacidade de 2% ao ano']]:[])],y,.5);
    if(s.semBateria){const sb=s.semBateria;y+=8;
      cap('Com e sem bateria',M,y);y+=6;
      const linhasB=[['','Com bateria','Sem bateria'],['Energia solar usada em casa',pct(s.auto),pct(sb.auto)],['Consumo coberto pela energia solar',pct(s.autossuf),pct(sb.autossuf)],['Poupança no 1.º ano',eur(s.ano1),eur(sb.ano1)],
        ...(sb.inv!=null?[['Investimento',eur(s.inv),eur(sb.inv)],['Retorno do investimento',s.payback==null?'mais de 25 anos':num(s.payback,1)+' anos',sb.payback==null?'mais de 25 anos':num(sb.payback,1)+' anos']]:[])];
      linhasB.forEach((r,i)=>{f(8.8,i?'normal':'bold',i?C.sub:C.mute);doc.text(r[0],M,y);f(8.8,'bold',i?C.ink:C.mute);doc.text(r[1],M+CW*.55,y);doc.text(r[2],M+CW*.8,y);y+=3;if(i)regra(y,M,W-M,C.rule,.15);y+=4});
      const mais=sb.payback!=null&&s.payback!=null&&s.payback>sb.payback;
      y=txt(sb.inv==null?'A bateria aumenta a energia solar usada em casa e reduz a dependência da rede, sobretudo à noite.'
        :mais?'A bateria aumenta a energia solar usada em casa e a independência da rede, mas o custo dela é maior do que a poupança extra que gera nos primeiros anos. Por isso o retorno do investimento total é mais longo do que seria sem bateria. A escolha da bateria traz sobretudo autonomia e conforto.'
        :'Com estes valores, a poupança extra da bateria compensa o seu custo e o retorno do investimento total não fica mais longo.',M,y+2,CW,8.8,'normal',C.ink)+2}

    // ===== 04 Benefícios =====
    pagina('04','Os benefícios para si');
    { const ben=[['Fatura mais baixa','A energia que produz e gasta em casa deixa de ser comprada à rede, desde o primeiro dia.'],['Proteção contra aumentos','Cada subida do preço da eletricidade torna o sistema mais rentável.'],
        ...(d.temBateria?[['Energia solar à noite','A bateria guarda o excedente do dia e usa-o quando o sol já não está.']]:[['Pronto para bateria','O sistema pode receber uma bateria no futuro, para aproveitar o excedente à noite.']]),
        ['Casa mais eficiente','A produção própria contribui para um melhor certificado energético da casa.'],['Energia limpa','Menos emissões e menos dependência da rede elétrica.'],['Acompanhamento ENAT','Monitorização remota e assistência técnica local, em Ponte de Lima.']];
      const w=(CW-10)/2;ben.forEach(([t,dd],i)=>{const x=M+(i%2)*(w+10),yy=y+Math.floor(i/2)*30;cor(C.accent,'f');doc.rect(x,yy,8,.8,'F');f(10.5,'bold');doc.text(t,x,yy+8);txt(dd,x,yy+13.5,w,8.8,'normal',C.sub,1.45)});y+=Math.ceil(ben.length/2)*30+6}
    cap('Impacto ambiental',M,y);y+=6;
    y=kpis([['CO2 evitado por ano',num(s.co2)+' kg'],['Em 25 anos',num(s.co2*25/1000,1)+' t'],['Equivale a',num(Math.round(s.co2/22))+' árvores','a absorver CO2 durante um ano']],y)+6;
    f(7.2,'normal',C.mute);doc.text('Fator usado: '+num(s.co2Fator,2)+' kg de CO2 por kWh (média aproximada da eletricidade da rede em Portugal). Uma árvore adulta absorve cerca de 22 kg de CO2 por ano.',M,y);y+=12;
    cap('Como tirar mais partido do seu sistema',M,y);y+=7;
    { const dicas=[['Use os grandes consumos de dia','Máquinas de lavar roupa e loiça, forno e ferro funcionam com energia solar quando o sol está alto (11h–16h).'],['Programe o que puder','Termoacumulador, bomba de calor e carregamento do carro elétrico nas horas de sol.'],
        ...(d.temBateria?[['Deixe a bateria trabalhar','Ela carrega com o excedente do dia e descarrega sozinha ao fim do dia; não precisa de fazer nada.']]:[['Acompanhe na app','Veja a produção em tempo real e aprenda a que horas a casa gasta mais.']]),['Mantenha os módulos limpos','Muita sujidade (pó, pólen, aves) reduz a produção; a ENAT faz a limpeza quando for necessária.']];
      const w=(CW-10)/2;dicas.forEach(([t,dd],i)=>{const x=M+(i%2)*(w+10),yy=y+Math.floor(i/2)*24;f(9.6,'bold');doc.text(t,x,yy);txt(dd,x,yy+5,w,8.4,'normal',C.sub,1.4)});y+=Math.ceil(dicas.length/2)*24}

    // ===== 05 Garantias e acompanhamento =====
    pagina('05','Garantias e acompanhamento');
    cap('Garantias dos equipamentos',M,y);y+=7;
    { const gx=M+62,gw=CW-62,X=a=>gx+gw*a/30;f(6.6,'normal',C.mute);[0,5,10,15,20,25,30].forEach(a=>doc.text(a+'',X(a),y,{align:'center'}));y+=3;
      d.garantias.forEach(g=>{const anos=[...String(g.texto).matchAll(/(\d+)\s*anos?/g)].map(m=>+m[1]);f(8.8,'bold');doc.text(g.equip,M,y+4);f(7.6,'normal',C.sub);doc.text(g.texto,M,y+8.2);
        cor(C.soft,'f');doc.rect(gx,y+1.5,gw,5,'F');anos.sort((a,b)=>b-a).forEach((a,i,arr)=>{cor(arr.length>1&&!i?[176,214,188]:C.green,'f');doc.rect(gx,y+1.5,gw*Math.min(30,a)/30,5,'F')});y+=13});
      f(7,'normal',C.mute);doc.text('Barra escura: garantia do produto. Barra clara: garantia de rendimento (módulos).',M,y);y+=9}
    cap('Monitorização remota',M,y);y+=6;
    y=txt('O inversor'+(d.temBateria?' e a bateria estão ligados':' está ligado')+' à internet e a ENAT tem acesso à plataforma '+(d.plataforma||'do fabricante')+'. Acompanhamos a produção, o consumo e o estado do sistema. Quando surge uma avaria, recebemos o alerta e resolvemos à distância sempre que é possível, muitas vezes antes de o cliente se aperceber. Quando é necessária uma intervenção no local, entramos em contacto para agendar a manutenção.',M,y,CW,9,'normal',C.ink)+6;
    { const w=(CW-10)/2;cap('Se faltar a luz',M,y);cap('Manutenção recomendada',M+w+10,y);
      const a=txt(d.temBateria&&d.backup?'Os circuitos ligados à saída de emergência continuam a funcionar com a bateria. Evite equipamentos de grande consumo (forno, placa, aquecedores) até a rede voltar.':'Por segurança, o inversor desliga-se quando falta a luz da rede e volta a ligar-se sozinho quando ela regressa. Não precisa de fazer nada.',M,y+6,w,8.6,'normal',C.sub);
      const b=txt('Uma visita técnica por ano (ligações, proteções, inversor'+(d.temBateria?' e bateria':'')+') e limpeza dos módulos quando houver sujidade acumulada. Todos os anos recebe por email o relatório da produção e da poupança reais (ver página seguinte).',M+w+10,y+6,w,8.6,'normal',C.sub);y=Math.max(a,b)+8}
    regra(y,M,W-M,C.ink,.4);y+=8;
    { const w=(CW-10)/2;f(10.5,'bold');doc.text('Contactos',M,y);txt('Enat – Energias Naturais, Ponte de Lima\npontedelima@enat.pt · enat-pontedelima.pt',M,y+6,w,8.8,'normal',C.sub);
      f(10.5,'bold');doc.text('A sua opinião conta',M+w+10,y);txt('Uma avaliação no Google ajuda muito uma empresa local. E a melhor forma de nos agradecer é recomendar a ENAT a quem precise.',M+w+10,y+6,w,8.8,'normal',C.sub)}
    y+=30;
    cap('Glossário',M,y);y+=5;
    y=linhas([['kWp (quilowatt-pico)','Potência máxima dos módulos em condições de teste. Indica o tamanho do sistema.'],['kWh (quilowatt-hora)','Unidade de energia, a mesma que aparece na fatura da luz.'],['Autoconsumo','Parte da energia produzida que é usada na própria casa.'],['Autossuficiência','Parte do consumo da casa que é coberta pela energia solar.'],['Excedente','Energia produzida e não usada, que é injetada na rede.']],y,.32);
    // ===== 06 Acompanhamento ao longo dos anos =====
    pagina('06','Relatório anual','Todos os anos, na data em que a instalação fez anos, recebe por email um relatório com os valores reais do seu sistema.');
    { const itens=[['Energia produzida no último ano','lida diretamente no inversor, através da plataforma '+(d.plataforma||'do fabricante')],['Comparação com o previsto','se a produção ficar abaixo do esperado, verificamos o sistema à distância e contactamos se for preciso'],['Poupança do ano e acumulada','com os preços de eletricidade deste dossier'],['CO2 evitado','o impacto ambiental do seu sistema'],['Manutenção anual','um lembrete para marcar a visita técnica, basta responder ao email']];
      itens.forEach(([t,dd],i)=>{cor(C.ink,'f');doc.circle(M+2.2,y-1.2,2.2,'F');f(7.5,'bold',[255,255,255]);doc.text(String(i+1),M+2.2,y-.2,{align:'center'});f(9.6,'bold');doc.text(t,M+8,y);y=txt(dd,M+8,y+4.6,CW-8,8.6,'normal',C.sub)+4});y+=4}
    // exemplo do que vai receber (valores previstos para o 1.º ano)
    { const bx=M,bw=CW,bh=62,by=y;cor(C.soft,'f');doc.roundedRect(bx,by,bw,bh,3,3,'F');cap('Exemplo · relatório do 1.º ano (valores previstos)',bx+6,by+8,C.mute);
      const cols=[['Produção',num(s.prod)+' kWh'],['Poupança',eur(s.ano1)],['CO2 evitado',num(s.co2)+' kg']];cols.forEach(([l,v],i)=>{const x=bx+6+i*(bw-12)/3;f(7.4,'normal',C.sub);doc.text(l,x,by+17);f(15,'bold',i===1?C.green:C.ink);doc.text(v,x,by+25)});
      const gx=bx+6,gy=by+32,gw=bw-12,gh=20,mx=Math.max(...s.kwhMes)||1,bwid=gw/12*.55;s.kwhMes.forEach((k,i)=>{const h1=gh*k/mx,x=gx+gw/12*(i+.5)-bwid/2;cor(C.navy,'f');doc.rect(x,gy+gh-h1,bwid,h1,'F');f(6.4,'normal',C.sub);doc.text(MES[i],x+bwid/2,gy+gh+4,{align:'center'})});
      y=by+bh+10}
    cap('Calendário',M,y);y+=6;
    { const ev=[['Hoje','Entrega deste dossier e das fichas técnicas'],['1 ano','Primeiro relatório anual e lembrete da manutenção'],['Todos os anos','Novo relatório com a produção e a poupança acumuladas'],['Sempre','Monitorização remota pela ENAT']];const w=CW/ev.length;
      regra(y+2,M,W-M,C.ink,.4);ev.forEach(([t,dd],i)=>{const x=M+w*i;cor(C.accent,'f');doc.circle(x+1.5,y+2,1.5,'F');f(9.4,'bold');doc.text(t,x,y+10);txt(dd,x,y+15,w-6,8,'normal',C.sub,1.35)});y+=32}
    f(6.6,'normal',C.mute);doc.text(doc.splitTextToSize('Os valores de produção e poupança são estimativas calculadas com dados de radiação solar da localização e com os pressupostos indicados. A poupança real depende do consumo da casa, da meteorologia e da evolução do preço da eletricidade.',CW),M,H-22);
    return doc;
  }
  root.EnatDocs=Object.assign(root.EnatDocs||{},{dossierPdf,_casa:casa});
})(globalThis);

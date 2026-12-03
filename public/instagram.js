/* «Criar para Instagram»: a partir das fotos de uma obra (Fotos para o site e as propostas), a app desenha
   a publicação (1080×1350), o carrossel, a história (1080×1920) e um Reel em vídeo (1080×1920, fotos com movimento e texto),
   com o logótipo e as cores da ENAT, e escreve o texto com as hashtags locais. Tudo no telemóvel/computador, sem custos. */
const IG={open:'',busy:'',msg:'',out:{},texto:'',musica:'animada',ficheiro:null,seg:3,anim:'dinamica',capa:0,filtro:'natural',legendas:true,fim:'Quer uma assim em sua casa?',ouv:null};
const IG_NOME={'UPAC (fotovoltaico)':'Painéis solares fotovoltaicos','Ar condicionado':'Ar condicionado','Bomba de calor AQS':'Bomba de calor para água quente','Bomba de calor climatização':'Bomba de calor para aquecimento','Ventiloconvectores':'Ventiloconvectores','Painéis solares térmicos':'Painéis solares térmicos','Carregador automóvel':'Carregador para carro elétrico','Piso radiante':'Piso radiante','VMC':'Ventilação mecânica (VMC)','Geral / outros':'Obra concluída'};
const IG_FRASE={'UPAC (fotovoltaico)':'Mais uma casa a produzir a própria energia','Ar condicionado':'Fresco no verão, quentinho no inverno','Bomba de calor AQS':'Água quente com uma fatura mais baixa','Bomba de calor climatização':'Casa quente com menos gastos','Piso radiante':'Conforto que vem do chão','Carregador automóvel':'Carregar o carro em casa, com segurança','VMC':'Ar novo, sem humidade nem bolores','Painéis solares térmicos':'Água quente com a energia do sol','Ventiloconvectores':'Calor e frio rápidos em cada divisão','Geral / outros':'Mais um trabalho concluído'};
const IG_TAGS={'UPAC (fotovoltaico)':'#paineissolares #fotovoltaico #autoconsumo #energiasolar','Ar condicionado':'#arcondicionado #climatizacao #conforto','Bomba de calor AQS':'#bombadecalor #aguasquentes #poupanca','Bomba de calor climatização':'#bombadecalor #aquecimento #aerotermia','Piso radiante':'#pisoradiante #aquecimento #conforto','Carregador automóvel':'#carroeletrico #wallbox #mobilidadeeletrica','VMC':'#vmc #ventilacao #qualidadedoar','Painéis solares térmicos':'#solartermico #aguasquentes #energiasolar','Ventiloconvectores':'#ventiloconvectores #climatizacao','Geral / outros':'#energiasrenovaveis'};
const igTel=()=>String(globalThis.ENAT_EMPRESA?.contacto?.telefone||'938 928 495').replace(/^\+?351\s*/,'').trim();
const igMes=m=>{const d=new Date(String(m||'')+'-01T12:00:00');return isNaN(d)?'':d.toLocaleDateString('pt-PT',{month:'long',year:'numeric'})};
const igSlug=s=>String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]/g,'');
function igTexto(c,p){
 const nome=c.titulo||IG_NOME[c.tipo]||c.tipo,local=p.local||'',frase=IG_FRASE[c.tipo]||IG_FRASE['Geral / outros'];
 return `✅ ${frase}${local?' em '+local:''}!\n\n${nome}${p.descricao?': '+String(p.descricao).trim().replace(/\.$/,''):''}. Tratámos de tudo, do orçamento à instalação.\n\n📞 Orçamento grátis: ${igTel()}\n🌐 enat-pontedelima.pt\n\n${local?'#'+igSlug(local)+' ':''}#altominho #vianadocastelo ${IG_TAGS[c.tipo]||''} #enat`;
}
// ---- Desenho ----
const igImg=src=>new Promise((ok,ko)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=ko;i.src=src});
function igCover(x,img,X,Y,W,H,zoom=1,px=.5,py=.5){const s=Math.max(W/img.width,H/img.height)*zoom,w=img.width*s,h=img.height*s;x.save();x.beginPath();x.rect(X,Y,W,H);x.clip();x.drawImage(img,X+(W-w)*px,Y+(H-h)*py,w,h);x.restore()}
function igRound(x,X,Y,W,H,r){x.beginPath();x.moveTo(X+r,Y);x.arcTo(X+W,Y,X+W,Y+H,r);x.arcTo(X+W,Y+H,X,Y+H,r);x.arcTo(X,Y+H,X,Y,r);x.arcTo(X,Y,X+W,Y,r);x.closePath()}
function igWrap(x,t,X,Y,maxW,lh,maxL=3){const ws=String(t).split(/\s+/);let line='',n=0;for(const w of ws){const tst=line?line+' '+w:w;if(x.measureText(tst).width>maxW&&line){x.fillText(line,X,Y+n*lh);n++;line=w;if(n>=maxL)return n}else line=tst}if(line){x.fillText(line,X,Y+n*lh);n++}return n}
const igLaranja=(x,X,Y,W,H)=>{const g=x.createLinearGradient(X,Y,X+W,Y+H);g.addColorStop(0,'#f6a823');g.addColorStop(1,'#ec7d0f');return g};
function igPill(x,t,X,Y,size,fill){x.font=`700 ${size}px system-ui,Segoe UI,Arial`;const w=x.measureText(t).width+size*1.4,h=size*1.9;igRound(x,X,Y,w,h,h/2);x.fillStyle=fill||igLaranja(x,X,Y,w,h);x.fill();x.fillStyle='#fff';x.textBaseline='middle';x.fillText(t,X+size*.7,Y+h/2+1);x.textBaseline='alphabetic';return w}
function igGrad(x,W,H,from,to){const g=x.createLinearGradient(0,H*from,0,H);g.addColorStop(0,'rgba(13,42,19,0)');g.addColorStop(.45,'rgba(13,42,19,.6)');g.addColorStop(1,'rgba(13,42,19,.97)');x.fillStyle=g;x.fillRect(0,H*from,W,H*(1-from))}
const igCanvas=(W,H)=>{const c=document.createElement('canvas');c.width=W;c.height=H;return c};
async function igPublicacao(d){
 const c=igCanvas(1080,1350),x=c.getContext('2d');igCover(x,d.fotos[d.capa],0,0,1080,1350);
 const t=x.createLinearGradient(0,0,0,300);t.addColorStop(0,'rgba(13,42,19,.6)');t.addColorStop(1,'rgba(13,42,19,0)');x.fillStyle=t;x.fillRect(0,0,1080,300);
 igGrad(x,1080,1350,.5,0);if(d.logo)x.drawImage(d.logo,56,48,78*d.logo.width/d.logo.height,78);
 x.font='700 28px system-ui,Segoe UI,Arial';const pw=x.measureText('☀ Obra concluída').width+40;igPill(x,'☀ Obra concluída',1024-pw,58,28);
 x.fillStyle='#f6a823';x.font='700 30px system-ui,Segoe UI,Arial';x.fillText(('📍 '+[d.local,d.mes].filter(Boolean).join(' · ')).toUpperCase(),64,1000);
 x.fillStyle='#fff';x.font='800 70px system-ui,Segoe UI,Arial';const n=igWrap(x,d.nome,64,1085,950,76,2);
 if(d.desc){x.font='500 32px system-ui,Segoe UI,Arial';x.fillStyle='rgba(255,255,255,.92)';igWrap(x,d.desc,64,1085+n*76+10,950,42,2)}
 x.font='500 30px system-ui,Segoe UI,Arial';x.fillStyle='#fff';x.fillText('Orçamento grátis · '+igTel(),64,1290);x.globalAlpha=.85;x.textAlign='right';x.fillText('enat-pontedelima.pt',1016,1290);x.textAlign='left';x.globalAlpha=1;
 return c;
}
async function igCarrossel(d){
 const c=igCanvas(1080,1350),x=c.getContext('2d');x.fillStyle='#f3f8f2';x.fillRect(0,0,1080,1350);
 x.fillStyle='#226c2e';x.font='800 32px system-ui,Segoe UI,Arial';x.fillText('COMO FOI A OBRA',56,92);x.fillStyle='#6b7080';x.font='500 26px system-ui,Segoe UI,Arial';x.textAlign='right';x.fillText((d.local?d.local+' · ':'')+'deslize →',1024,92);x.textAlign='left';
 const fs=d.fotos.slice(0,4),cols=fs.length<=1?1:2,rows=Math.ceil(fs.length/cols),gw=968,gh=1000,gap=16,cw=(gw-gap*(cols-1))/cols,ch=(gh-gap*(rows-1))/rows;
 fs.forEach((img,i)=>{const X=56+(i%cols)*(cw+gap),Y=124+Math.floor(i/cols)*(ch+gap);x.save();igRound(x,X,Y,cw,ch,24);x.clip();igCover(x,img,X,Y,cw,ch);x.restore();igPill(x,(i+1)+'',X+16,Y+16,26)});
 x.fillStyle='#163f1e';x.fillRect(0,1150,1080,200);if(d.logo)x.drawImage(d.logo,56,1180,62*d.logo.width/d.logo.height,62);
 x.fillStyle='rgba(255,255,255,.88)';x.font='500 26px system-ui,Segoe UI,Arial';x.fillText(d.nome+(d.local?' · '+d.local:''),56,1290);
 x.font='700 28px system-ui,Segoe UI,Arial';const w=x.measureText(igTel()).width+40;igPill(x,igTel(),1024-w,1216,28);
 return c;
}
function igHistoriaFrame(x,d,img,zoom=1,alpha=1){
 x.fillStyle='#0d2a13';x.fillRect(0,0,1080,1920);igCover(x,img,0,0,1080,1920,zoom);
 const t=x.createLinearGradient(0,0,0,1920);t.addColorStop(0,'rgba(13,42,19,.7)');t.addColorStop(.18,'rgba(13,42,19,0)');t.addColorStop(.5,'rgba(13,42,19,0)');t.addColorStop(.82,'rgba(13,42,19,.95)');x.fillStyle=t;x.fillRect(0,0,1080,1920);
 x.globalAlpha=alpha;if(d.logo)x.drawImage(d.logo,70,150,90*d.logo.width/d.logo.height,90);
 igPill(x,'Nova instalação ☀',70,1090,34);x.fillStyle='#fff';x.font='800 86px system-ui,Segoe UI,Arial';const n=igWrap(x,d.frase,70,1260,940,92,3);
 x.font='500 40px system-ui,Segoe UI,Arial';x.fillText('📍 '+[d.local,d.nome].filter(Boolean).join(' · '),70,1260+n*92+14);
 // Sem telefone nem site: a parte de baixo fica livre para o autocolante do WhatsApp/link no Instagram.
 x.globalAlpha=1;
}
async function igHistoria(d){const c=igCanvas(1080,1920);igHistoriaFrame(c.getContext('2d'),d,d.fotos[d.capa]);return c}
// ---- Reel (1080×1920): cortes ao ritmo da música, transições variadas, texto animado e música criada na própria app
// (sem direitos de autor). Sem telefone nem site: o autocolante do WhatsApp junta-se no Instagram. ----
// Estilos de animação: passagens, «batida» das fotos ao ritmo, movimento e efeitos.
const IG_ANIM={
 dinamica:{nome:'Dinâmica',tr:['flash','whip','zoom','up','wipe','whip','zoom','flash'],trd:.32,pulse:.022,mov:'normal'},
 suave:{nome:'Suave',tr:['fade'],trd:.8,pulse:0,mov:'lento'},
 cinema:{nome:'Cinema',tr:['black','fade'],trd:.9,pulse:0,mov:'push',barras:1},
 deslizar:{nome:'Deslizar',tr:['slide'],trd:.45,pulse:0,mov:'lateral'},
 rapida:{nome:'Rápida',tr:['flash','whip','glitch','flash','whip'],trd:.22,pulse:.045,mov:'normal',shake:12},
 zoom:{nome:'Zoom',tr:['zoom'],trd:.4,pulse:.035,mov:'push'},
 girar:{nome:'Girar',tr:['spin'],trd:.5,pulse:.012,mov:'normal'},
 glitch:{nome:'Glitch',tr:['glitch','flash','glitch','whip'],trd:.3,pulse:.03,mov:'normal',shake:6}
};
let IG_A=IG_ANIM.dinamica;
const IG_FILTRO={natural:'Natural',quente:'Quente',vivo:'Cores vivas',cinema:'Cinema',suave:'Suave',pb:'Preto e branco'};
// Músicas criadas pela app (sem direitos de autor): cada estilo tem ritmo, acordes, baixo e instrumentos próprios.
const IG_MUS={animada:{nome:'Pop animada',bpm:122,desc:'Pop alegre com batida de dança.'},energica:{nome:'Enérgica (EDM)',bpm:128,desc:'Eletrónica forte, para vídeos com muita energia.'},tropical:{nome:'Tropical',bpm:108,desc:'Tropical house com marimba, leve e de verão.'},funk:{nome:'Funk / groove',bpm:104,desc:'Baixo com balanço e guitarra rítmica.'},piano:{nome:'Piano inspirador',bpm:96,desc:'Piano e cordas, emotivo e positivo.'},calma:{nome:'Lo-fi calma',bpm:84,desc:'Lo-fi tranquilo, com piano elétrico.'},relax:{nome:'Ambiente relaxante',bpm:70,desc:'Sem bateria: sons suaves e sinos.'},epica:{nome:'Épica (cinema)',bpm:90,desc:'Tambores grandes e cordas, estilo trailer.'},ficheiro:{nome:'Do telemóvel'},nenhuma:{nome:'Sem música'}};
const IG_EST={
 animada:{prog:[[57,60,64],[53,57,60],[55,60,64],[55,59,62]],bass:[45,41,48,43],k:'x...x...x...x...',s:'....x.......x...',sn:'clap',o:'..x...x...x...x.',h:'x.x.x.x.x.x.x.x.',hp:.06,bp:'..x...x...x...x.',bt:'saw',cp:'x...............',ci:'pad',ap:'x.x.x.x.x.x.x.x.',ai:'pluck',ao:12},
 energica:{prog:[[54,57,61],[50,54,57],[57,61,64],[52,56,59]],bass:[42,38,45,40],k:'x...x...x...x...',kp:1.15,s:'....x.......x...',sn:'clap',h:'xxxxxxxxxxxxxxxx',hp:.05,o:'..x...x...x...x.',bp:'xxxxxxxxxxxxxxxx',bt:'saw16',cp:'..x...x...x...x.',ci:'stab',ap:'x..x..x.x..x..x.',ai:'lead',ao:24},
 tropical:{prog:[[60,64,67],[55,59,62],[57,60,64],[53,57,60]],bass:[48,43,45,41],k:'x...x...x...x...',kp:.85,s:'....x.......x...',sn:'clapsoft',h:'..x...x...x...x.',hp:.09,bp:'x..x..x...x..x..',bt:'sine',cp:'x...............',ci:'pad2',ap:'x..x..x.x..x..x.',ai:'marimba',ao:12},
 funk:{prog:[[52,55,59,62],[57,61,64,67],[52,55,59,62],[57,61,64,67]],bass:[40,45,40,45],k:'x.....x..x......',s:'....x.......x...',sn:'snare',h:'xxxxxxxxxxxxxxxx',hp:.05,bp:'x..x.xx...x.x.x.',bt:'square',boct:1,cp:'.x...x.x..x...x.',ci:'stabc',sw:.12},
 piano:{prog:[[62,66,69],[57,61,64],[59,62,66],[55,59,62]],bass:[38,45,47,43],k:'x.......x.......',kp:.7,s:'....x.......x...',sn:'clapsoft',bp:'x.......x.......',bt:'sine',cp:'x...............',ci:'cordas',ap:'x.x.x.x.x.x.x.x.',ai:'piano',ao:0,wh:'suave'},
 calma:{prog:[[53,57,60,64],[52,55,59,62],[50,53,57,60],[48,52,55,59]],bass:[41,40,38,36],k:'x.......x.x.....',kp:.8,s:'....x.......x...',sn:'snaresoft',h:'x.x.x.x.x.x.x.x.',hp:.05,sw:.2,bp:'x.......x.....x.',bt:'sine',cp:'x.......x.......',ci:'rhodes',crackle:1,wh:'suave'},
 relax:{prog:[[57,60,64,67],[53,57,60,64],[48,52,55,59],[55,59,62,65]],bass:[45,41,48,43],bp:'x...............',bt:'sine',cp:'x...............',ci:'pad2',ap:'x.....x.....x...',ai:'sino',ao:12,wh:'nada'},
 epica:{prog:[[62,65,69],[58,62,65],[53,57,60],[60,64,67]],bass:[38,34,41,36],k:'x.......x.x.....',kt:'boom',s:'....x.......x...',sn:'grande',tm:'..........x.x.xx',bp:'x.......x.......',bt:'grave',cp:'x...............',ci:'cordas',ap:'x.xx.xx.x.xx.xx.',ai:'ostinato',ao:0}
};
const igC=v=>v<0?0:v>1?1:v,igOut=t=>1-Math.pow(1-igC(t),3),igIO=t=>{t=igC(t);return t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2},
 igBack=t=>{t=igC(t);const k=1.7;return 1+(k+1)*Math.pow(t-1,3)+k*Math.pow(t-1,2)},igLerp=(a,b,t)=>a+(b-a)*t;
// Reduz cada foto uma vez (com folga para o zoom e, nas fotos ao largo, para o movimento lateral): o desenho de cada frame fica leve.
function igFiltro(c,f){if(!f||f==='natural')return c;const x=c.getContext('2d'),im=x.getImageData(0,0,c.width,c.height),d=im.data;
 for(let i=0;i<d.length;i+=4){let r=d[i],g=d[i+1],b=d[i+2];const l=.299*r+.587*g+.114*b,k=l/255;
  if(f==='pb'){r=g=b=(l-128)*1.18+128}
  else if(f==='quente'){r=r*1.07+12;g=g*1.02+5;b=b*.86}
  else if(f==='vivo'){r=(l+(r-l)*1.4-128)*1.08+128;g=(l+(g-l)*1.4-128)*1.08+128;b=(l+(b-l)*1.4-128)*1.08+128}
  else if(f==='cinema'){r=l+(r-l)*.75+(k-.5)*44;g=l+(g-l)*.75+(1-k)*6;b=l+(b-l)*.75-(k-.5)*44}
  else if(f==='suave'){r=r*.84+32;g=g*.84+30;b=b*.84+30}
  d[i]=r;d[i+1]=g;d[i+2]=b}
 x.putImageData(im,0,0);return c}
function igPre(img,filtro){const W=1080*1.15,H=1920*1.15,s=Math.max(W/img.width,H/img.height),w=Math.round(Math.min(img.width*s,1080*1.9)),h=Math.round(Math.min(img.height*s,H*1.3)),c=igCanvas(w,h);
 c.getContext('2d').drawImage(img,(w-img.width*s)/2,(h-img.height*s)/2,img.width*s,img.height*s);return igFiltro(c,filtro)}
function igFoto(x,pc,zoom,px=.5,py=.5,dx=0,dy=0){const s=Math.max(1080/pc.width,1920/pc.height)*zoom,w=pc.width*s,h=pc.height*s;x.drawImage(pc,(1080-w)*px+dx,(1920-h)*py+dy,w,h)}
const IG_MOV={normal:[[1.06,1.17,.2,.8,.5,.5],[1.24,1.06,.5,.5,.5,.5],[1.08,1.17,.8,.2,.5,.5],[1.1,1.19,.5,.5,.25,.75]],
 lento:[[1.05,1.1,.4,.6,.5,.5],[1.12,1.05,.5,.5,.5,.5],[1.05,1.1,.6,.4,.5,.5],[1.06,1.11,.5,.5,.4,.6]],
 push:[[1.03,1.2,.5,.5,.5,.5],[1.05,1.22,.45,.55,.5,.5],[1.03,1.2,.55,.45,.5,.5],[1.04,1.21,.5,.5,.45,.55]],
 lateral:[[1.14,1.14,0,1,.5,.5],[1.14,1.14,1,0,.5,.5]]};
function igCena(x,sc,f,pulse=0,dx=0,dy=0,zx=1){const L=IG_MOV[IG_A.mov]||IG_MOV.normal,m=L[sc.m%L.length],e=IG_A.mov==='lateral'?igC(f):igIO(f);igFoto(x,sc.pc,igLerp(m[0],m[1],e)*(1+pulse)*zx,igLerp(m[2],m[3],e),igLerp(m[4],m[5],e),dx,dy)}
const igF=(w,s)=>`${w} ${s}px system-ui,Segoe UI,Arial`;
// Texto animado palavra a palavra (sobe e aparece). align 'left' ou 'center'.
// Quebra o texto em linhas que cabem em maxW e, se não couber nas linhas permitidas, diminui a letra (nunca corta palavras).
function igFit(x,text,maxW,size,maxL,w=800,min=30){
 let best=null;
 for(let sz=size;sz>=min;sz-=4){x.font=igF(w,sz);const ws=String(text||'').split(/\s+/).filter(Boolean),lines=[];let l='';
  for(const wd of ws){const t=l?l+' '+wd:wd;if(l&&x.measureText(t).width>maxW){lines.push(l);l=wd}else l=t}if(l)lines.push(l);
  best={sz,lines};if(lines.length<=maxL&&lines.every(ln=>x.measureText(ln).width<=maxW))return best}
 return best;
}
function igKin(x,text,X,Y,size,maxW,tl,o={}){
 const f=igFit(x,text,maxW,size,o.maxL||3,o.w||800);x.font=igF(o.w||800,f.sz);const lh=f.sz*1.12,lines=f.lines.map(l=>l.split(' '));
 let i=0;x.save();x.shadowColor='rgba(0,0,0,.45)';x.shadowBlur=16;x.fillStyle=o.cor||'#fff';x.textAlign='left';
 lines.forEach((l,li)=>{const sp=x.measureText(' ').width,lw=x.measureText(l.join(' ')).width;let cx=o.align==='center'?X-lw/2:X;
  for(const w of l){const p=igC((tl-i*.07)/.32),e=igBack(p);if(p>0){x.globalAlpha=igC(p*2);x.fillText(w,cx,Y+li*lh+(1-e)*46)}cx+=x.measureText(w).width+sp;i++}});
 x.restore();return lines.length*lh}
// Legenda com faixa laranja que entra a deslizar e o texto por cima (a letra ajusta-se para caber o texto todo).
function igCap(x,text,tl){
 if(!text||tl<0)return;const f=igFit(x,text,880,62,4,800,34);x.font=igF(800,f.sz);const lh=Math.round(f.sz*1.48),bh=Math.round(f.sz*1.36),Y0=1170-(f.lines.length>3?lh:0);
 f.lines.forEach((ln,i)=>{const p=igOut((tl-i*.09)/.3),w=x.measureText(ln).width+44,Y=Y0+i*lh;if(p<=0)return;
  x.save();igRound(x,66,Y-f.sz,w*p,bh,16);x.fillStyle=igLaranja(x,66,Y-f.sz,w,bh);x.fill();x.clip();x.globalAlpha=igC((tl-i*.09-.1)/.2);x.fillStyle='#fff';x.fillText(ln,88,Y);x.restore()})}
function igTrans(x,tipo,q,prev,next,fp,pulse){
 const e=igIO(q);
 if(tipo==='whip'){igCena(x,prev,fp,0,-1080*e);igCena(x,next,0,pulse,1080*(1-e));if(e>.08&&e<.92){x.globalAlpha=.28;igCena(x,next,0,0,1080*(1-e)+90);igCena(x,prev,fp,0,-1080*e-90);x.globalAlpha=1}}
 else if(tipo==='zoom'){igCena(x,next,0,pulse,0,0,1.3-.3*e);x.globalAlpha=1-e;igCena(x,prev,fp,0,0,0,1+e*.7);x.globalAlpha=1}
 else if(tipo==='up'){igCena(x,prev,fp,0,0,-640*e);igCena(x,next,0,pulse,0,1920*(1-e))}
 else if(tipo==='wipe'){igCena(x,prev,fp);const bx=-420+e*1900;x.save();x.beginPath();x.moveTo(0,0);x.lineTo(bx,0);x.lineTo(bx-420,1920);x.lineTo(0,1920);x.closePath();x.clip();igCena(x,next,0,pulse);x.restore();
  x.beginPath();x.moveTo(bx,0);x.lineTo(bx+130,0);x.lineTo(bx-290,1920);x.lineTo(bx-420,1920);x.closePath();x.fillStyle=igLaranja(x,bx-420,0,550,1920);x.fill()}
 else if(tipo==='fade'){igCena(x,prev,fp);x.globalAlpha=e;igCena(x,next,0,pulse);x.globalAlpha=1}
 else if(tipo==='slide'){const dr=next.m%2?1:-1;igCena(x,prev,fp,0,-1080*e*dr);igCena(x,next,0,pulse,1080*(1-e)*dr)}
 else if(tipo==='black'){if(q<.5){igCena(x,prev,fp);x.fillStyle=`rgba(0,0,0,${igC(q*2.2)})`}else{igCena(x,next,0,pulse);x.fillStyle=`rgba(0,0,0,${igC((1-q)*2.2)})`}x.fillRect(0,0,1080,1920)}
 else if(tipo==='spin'){igCena(x,prev,fp,0,0,0,1+e*.4);x.save();x.globalAlpha=igC(q*1.8);x.translate(540,960);x.rotate((1-e)*-.8);const z=.55+.45*e;x.scale(z,z);x.translate(-540,-960);igCena(x,next,0,pulse);x.restore()}
 else if(tipo==='glitch'){igCena(x,q<.45?prev:next,q<.45?fp:0,pulse);const amp=1-Math.abs(q-.5)*2,fr=Math.floor(q*14);
  for(let i=0;i<8;i++){const h0=Math.sin((i+1)*12.9898+fr*78.233)*43758.5453,v=h0-Math.floor(h0),y=v*1800,h=30+v*170,dx=(v-.5)*300*amp;x.drawImage(x.canvas,0,y,1080,h,dx,y,1080,h)}
  x.save();x.globalCompositeOperation='screen';x.fillStyle=`rgba(236,125,15,${.3*amp})`;x.fillRect(0,0,1080,1920);x.restore()}
 else{igCena(x,next,0,pulse);x.fillStyle=`rgba(255,255,255,${(1-q)*.85})`;x.fillRect(0,0,1080,1920)}
}
// Música criada na hora com Web Audio: bateria, baixo, acordes e arpejo, com «whoosh» em cada corte e um impacto no final.
function igMusica(ac,out,est,t0,total,beat,cortes,introBars=1){
 const R=IG_EST[est]||IG_EST.animada,sr=ac.sampleRate,nb=ac.createBuffer(1,sr,sr),nd=nb.getChannelData(0);for(let i=0;i<sr;i++)nd[i]=Math.random()*2-1;
 const mf=m=>440*Math.pow(2,(m-69)/12),env=(g,t,a,pk,dec)=>{g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(pk,t+a);g.gain.exponentialRampToValueAtTime(.0001,t+a+dec)};
 const osc=(type,m,t,dec,pk,a=.005,lp=0,det=0)=>{const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.value=mf(m);o.detune.value=det;let n=o;if(lp){const f=ac.createBiquadFilter();f.type='lowpass';f.frequency.value=lp;o.connect(f);n=f}n.connect(g);g.connect(out);env(g,t,a,pk,dec);o.start(t);o.stop(t+a+dec+.05)};
 const ruido=(t,dec,pk,type,fq,q=1)=>{const s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain();s.buffer=nb;f.type=type;f.frequency.value=fq;f.Q.value=q;s.connect(f);f.connect(g);g.connect(out);env(g,t,.002,pk,dec);s.start(t,Math.random()*.5);s.stop(t+dec+.05)};
 const bombo=(t,pk=1,f0=165,f1=44,dec=.4)=>{const o=ac.createOscillator(),g=ac.createGain();o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+.13);g.gain.setValueAtTime(pk,t);g.gain.exponentialRampToValueAtTime(.0001,t+dec);o.connect(g);g.connect(out);o.start(t);o.stop(t+dec+.02)};
 const tom=(t,f,pk=.7)=>{const o=ac.createOscillator(),g=ac.createGain();o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f*.6,t+.3);g.gain.setValueAtTime(pk,t);g.gain.exponentialRampToValueAtTime(.0001,t+.45);o.connect(g);g.connect(out);o.start(t);o.stop(t+.5)};
 const caixa=(t,tipo)=>{
  if(tipo==='clap'){for(let i=0;i<3;i++)ruido(t+i*.011,.03,.3,'bandpass',1500,.9);ruido(t+.03,.16,.32,'bandpass',1400,.7)}
  else if(tipo==='clapsoft'){for(let i=0;i<3;i++)ruido(t+i*.011,.03,.14,'bandpass',1600,.9);ruido(t+.03,.12,.14,'bandpass',1500,.7)}
  else if(tipo==='snare'){ruido(t,.17,.42,'bandpass',1900,.8);osc('triangle',55,t,.08,.25,.002)}
  else if(tipo==='snaresoft'){ruido(t,.14,.2,'bandpass',1500,.6);ruido(t,.25,.05,'lowpass',900)}
  else if(tipo==='grande'){ruido(t,.5,.5,'bandpass',1200,.5);ruido(t,.9,.18,'lowpass',600);bombo(t,.6,120,50,.5)}};
 const ins=(nome,m,t,dur,acc=1)=>{
  if(nome==='pluck')osc('triangle',m,t,.17,.07*acc,.003,3200);
  else if(nome==='lead'){osc('sawtooth',m,t,.18,.035*acc,.004,3000,-8);osc('sawtooth',m,t,.18,.035*acc,.004,3000,8)}
  else if(nome==='stab')[-14,0,14].forEach(dt=>osc('sawtooth',m,t,.2,.022*acc,.004,3400,dt));
  else if(nome==='stabc')osc('square',m,t,.11,.03*acc,.002,2400);
  else if(nome==='pad')osc('sawtooth',m,t,dur*.95,.03,.25,1300,m%2?7:-7);
  else if(nome==='pad2')osc('triangle',m,t,dur,.05,Math.min(1.2,dur*.4),2200);
  else if(nome==='cordas'){osc('sawtooth',m,t,dur,.022,Math.min(.7,dur*.3),1700,-6);osc('sawtooth',m+12,t,dur,.012,Math.min(.7,dur*.3),1900,6)}
  else if(nome==='piano'){osc('triangle',m,t,1.3,.1*acc,.003,2800);osc('sine',m+12,t,.6,.035*acc,.003)}
  else if(nome==='rhodes'){osc('sine',m,t,dur*.9+.4,.055,.006,0,4);osc('sine',m+12,t,.5,.012,.004)}
  else if(nome==='marimba'){osc('sine',m,t,.3,.13*acc,.002);osc('sine',m+19,t,.06,.035*acc,.001)}
  else if(nome==='sino'){osc('sine',m+12,t,2.6,.05,.004);osc('sine',m+31,t,1,.015,.003)}
  else if(nome==='ostinato')osc('sawtooth',m,t,beat*.22,.032*acc,.004,2000)};
 const baixo=(m,t,dur)=>{
  if(R.bt==='saw')osc('sawtooth',m,t,beat*.35,.3,.005,520);
  else if(R.bt==='saw16')osc('sawtooth',m,t,dur*.85,.2,.003,700);
  else if(R.bt==='square')osc('square',m,t,.2,.16,.003,900);
  else if(R.bt==='grave')osc('sawtooth',m,t,dur,.22,.05,380);
  else osc('sine',m,t,Math.max(.25,dur*.9),.42,.01)};
 const st=beat/4,at=(p,i)=>p&&p[i]==='x',dist=(p,i)=>{let d=1;while(i+d<16&&p[i+d]!=='x')d++;return d};
 const nBars=Math.ceil(total/(4*beat))+1;let ai=0;
 for(let bar=0;bar<nBars;bar++){const ch=R.prog[bar%R.prog.length],rt=R.bass[bar%R.bass.length],intro=bar<introBars;
  for(let i=0;i<16;i++){const t=t0+(bar*16+i)*st+(i%2?(R.sw||0)*st:0);if(t>t0+total)break;
   if(at(R.cp,i))ch.forEach(m=>ins(R.ci,m,t,dist(R.cp,i)*st));
   if(at(R.ap,i)){const seq=[...ch,ch[0]+12,...ch.slice(1).reverse()];ins(R.ai,seq[ai++%seq.length]+(R.ao||0),t,st,i%4?.8:1)}
   if(R.crackle&&Math.random()<.35)ruido(t+Math.random()*st,.01,.025,'highpass',3000);
   if(at(R.h,i)&&(!intro||i>=8))ruido(t,.04,(R.hp||.08)*(i%4===2?1.4:1),'highpass',8000);
   if(intro)continue;
   if(at(R.k,i))R.kt==='boom'?bombo(t,1.1,90,32,.9):bombo(t,R.kp||1);
   if(at(R.s,i))caixa(t,R.sn);
   if(at(R.o,i))ruido(t,.18,.13,'highpass',7000);
   if(at(R.tm,i))tom(t,[150,120,100,85][i%4]);
   if(at(R.bp,i))baixo(rt+(R.boct&&i%4===2?12:0),t,dist(R.bp,i)*st);
  }}
 if(R.wh!=='nada')cortes.forEach(tc=>{if(tc-.4<t0)return;const s=ac.createBufferSource(),f=ac.createBiquadFilter(),g=ac.createGain(),pk=R.wh==='suave'?.06:.16;s.buffer=nb;f.type='bandpass';f.Q.value=1.2;f.frequency.setValueAtTime(500,tc-.38);f.frequency.exponentialRampToValueAtTime(6500,tc);
  g.gain.setValueAtTime(.0001,tc-.38);g.gain.exponentialRampToValueAtTime(pk,tc-.03);g.gain.exponentialRampToValueAtTime(.0001,tc+.12);s.connect(f);f.connect(g);g.connect(out);s.start(tc-.38);s.stop(tc+.15)});
 const fim=cortes[cortes.length-1];if(fim!=null){if(R.wh==='nada'||R.wh==='suave')R.prog[0].forEach(m=>ins('sino',m,fim,3));else{bombo(fim,1.2);ruido(fim,.7,.45,'lowpass',380)}}
}
async function igReel(d,prog,opt={}){
 let ac=opt.ac,est=opt.musica||'animada';
 if(ac&&ac.state!=='running'){try{await ac.resume()}catch{}}if(ac&&ac.state!=='running')ac=null;
 if(!ac)est='nenhuma';
 let buf=null;if(est==='ficheiro'){if(!opt.ficheiro)throw Error('Escolha primeiro a música (botão «Escolher música»).');try{buf=await ac.decodeAudioData(await opt.ficheiro.arrayBuffer())}catch{throw Error('Não consegui ler esse ficheiro de música. Experimente um MP3 ou M4A.')}}
 IG_A=IG_ANIM[opt.anim]||IG_ANIM.dinamica;
 const beat=60/((IG_MUS[est]&&IG_MUS[est].bpm)||120),fotos=d.fotos.slice(0,8).map(f=>igPre(f,opt.filtro));
 let sc=fotos.length>1?[...fotos.slice(1),fotos[0]]:[fotos[0],fotos[0]];while(sc.length<3)sc=sc.concat(sc);sc=sc.slice(0,8).map((pc,i)=>({pc,m:i}));
 const seg=Math.max(1.5,Number(opt.seg)||3),S=sc.length,cb=Math.max(2,Math.round(seg/beat)),intro=Math.max(4,Math.round(Math.max(3,seg)/beat))*beat,cena=cb*beat,outro=Math.max(6,Math.round(4/beat))*beat,total=intro+S*cena+outro,TR=IG_A.tr,tr=Math.min(IG_A.trd||.32,cena*.45);
 const caps=Array(S).fill('');caps[0]=d.frase;caps[S-1]='Pronto a funcionar ✅';if(S>=3&&d.local)caps[Math.floor(S/2)]='📍 '+[d.local,d.mes].filter(Boolean).join(' · ');
 if(S>=5&&d.desc)caps[1]=d.desc;
 if(opt.legendas===false)caps.fill('');
 const cortes=[intro,...sc.map((_,i)=>intro+(i+1)*cena)];
 const c=igCanvas(1080,1920),x=c.getContext('2d'),logo=d.logo,lw=h=>logo?h*logo.width/logo.height:0,s0={pc:fotos[0],m:1};
 const draw=t=>{
  x.globalAlpha=1;x.fillStyle='#0d2a13';x.fillRect(0,0,1080,1920);
  const pulse=t>=intro&&IG_A.pulse?IG_A.pulse*Math.exp(-((t/beat)%1)*7):0,sh=t>=intro&&IG_A.shake?IG_A.shake*Math.exp(-((t/beat)%1)*9):0;
  if(t<intro){const tl=t;igFoto(x,fotos[0],igLerp(1.38,1.12,igOut(tl/intro)));
   const g=x.createLinearGradient(0,0,0,1920);g.addColorStop(0,'rgba(13,42,19,.65)');g.addColorStop(.3,'rgba(13,42,19,.15)');g.addColorStop(.55,'rgba(13,42,19,.35)');g.addColorStop(1,'rgba(13,42,19,.95)');x.fillStyle=g;x.fillRect(0,0,1080,1920);
   if(logo){x.globalAlpha=igC(tl/.4);x.drawImage(logo,80,150,lw(96),96);x.globalAlpha=1}
   const pp=igBack((tl-.12)/.35);if(pp>0){x.save();x.translate(80,930);x.scale(pp,pp);igPill(x,'☀ OBRA CONCLUÍDA',0,-40,34);x.restore()}
   const h=igKin(x,d.nome,80,1060,98,920,tl-.35,{maxL:3});
   const lm=[d.local,d.mes].filter(Boolean).join(' · ');if(lm)igKin(x,'📍 '+lm,80,1060+h+10,44,920,tl-.9,{w:700,cor:'#f6a823',maxL:1});
   return}
  const k=t-intro;
  if(k<S*cena){const i=Math.min(S-1,Math.floor(k/cena)),tl=k-i*cena,f=tl/cena,prev=i?sc[i-1]:s0;
   if(sh){x.save();x.translate(Math.sin(t*93)*sh,Math.cos(t*71)*sh)}
   if(tl<tr)igTrans(x,TR[i%TR.length],tl/tr,prev,sc[i],1,pulse);else igCena(x,sc[i],f,pulse);
   if(sh)x.restore();
   const g=x.createLinearGradient(0,900,0,1920);g.addColorStop(0,'rgba(13,42,19,0)');g.addColorStop(1,'rgba(13,42,19,.55)');x.fillStyle=g;x.fillRect(0,900,1080,1020);
   if(IG_A.barras){x.fillStyle='#000';x.fillRect(0,0,1080,210);x.fillRect(0,1710,1080,210)}
   if(logo){x.globalAlpha=.95;x.drawImage(logo,70,140,lw(66),66);x.globalAlpha=1}
   igCap(x,caps[i],tl-.12);return}
  const tl=k-S*cena;
  const g=x.createLinearGradient(0,0,0,1920);g.addColorStop(0,'#1d5427');g.addColorStop(1,'#0b2410');x.fillStyle=g;x.fillRect(0,0,1080,1920);
  x.save();x.translate(540,700);x.rotate(tl*.35);x.fillStyle='rgba(246,168,35,.09)';for(let r=0;r<12;r++){x.rotate(Math.PI/6);x.beginPath();x.moveTo(0,0);x.lineTo(-90,-1500);x.lineTo(90,-1500);x.closePath();x.fill()}x.restore();
  if(tl<.25)igCena(x,sc[S-1],1,0,0,-1920*igIO(tl/.25));
  const lp=igBack((tl-.15)/.45);if(logo&&lp>0){x.save();x.translate(540,700);x.scale(lp,lp);x.drawImage(logo,-lw(170)/2,-85,lw(170),170);x.restore()}
  igKin(x,opt.fim||'Quer uma assim em sua casa?',540,1000,84,900,tl-.5,{align:'center',maxL:2});
  const pp=igBack((tl-1.1)/.4);if(pp>0){x.save();x.translate(540,1230);x.scale(pp,pp);x.font=igF(700,40);const w=x.measureText('Peça orçamento grátis').width+56;igPill(x,'Peça orçamento grátis',-w/2,-38,40);x.restore()}
  if(tl>1.5){x.save();x.globalAlpha=igC((tl-1.5)/.3);x.font=igF(400,84);x.textAlign='center';x.fillText('👇',540,1400-Math.abs(Math.sin((tl-1.5)*5))*26);x.restore()}
 };
 // MP4 «a sério», fotograma a fotograma (WebCodecs + mp4-muxer): duração certa no ficheiro, que o Instagram lê bem.
 // (A gravação em tempo real do navegador sai sem duração no cabeçalho e o Instagram só aceitava ~3 s.)
 if(window.VideoEncoder&&window.VideoFrame){try{const b=await igReelMp4({c,draw,total,beat,cortes,est,buf,prog});fotos.forEach(p=>{p.width=p.height=0});return b}catch(e){console.warn('reel mp4',e)}}
 const vs=c.captureStream(30);let mdest=null,out=null;
 if(ac&&est!=='nenhuma'){mdest=ac.createMediaStreamDestination();const comp=ac.createDynamicsCompressor();out=ac.createGain();out.connect(comp);comp.connect(mdest)}
 const stream=new MediaStream([...vs.getVideoTracks(),...(mdest?mdest.stream.getAudioTracks():[])]);
 const ok=t=>window.MediaRecorder&&MediaRecorder.isTypeSupported(t),comA=['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4;codecs=avc1,mp4a.40.2','video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus'],semA=['video/mp4;codecs=avc1.42E01E','video/mp4;codecs=avc1','video/webm;codecs=vp9','video/webm;codecs=vp8'];
 const mime=(mdest?comA:semA).find(ok)||['video/mp4','video/webm'].find(ok);
 if(!mime)throw Error('Este navegador não consegue gravar vídeo. Use o Chrome no computador ou no Android, ou o Safari no iPhone.');
 const rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:8e6,audioBitsPerSecond:160000}),parts=[];rec.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
 const clock=ac?()=>ac.currentTime:()=>performance.now()/1000,t0=clock()+.25;
 if(out){out.gain.setValueAtTime(1,t0);out.gain.setValueAtTime(1,t0+total-1.3);out.gain.linearRampToValueAtTime(.0001,t0+total);
  if(buf){const s=ac.createBufferSource();s.buffer=buf;s.connect(out);s.start(t0);s.stop(t0+total+.1)}else igMusica(ac,out,est,t0,total,beat,cortes.map(v=>t0+v))}
 draw(0);rec.start(250);
 await new Promise(okp=>{const step=()=>{const t=clock()-t0;if(t>=total){okp();return}draw(Math.max(0,t));prog&&prog(Math.max(0,Math.round(t/total*100)));requestAnimationFrame(step)};requestAnimationFrame(step)});
 draw(total-0.01);await new Promise(r=>setTimeout(r,300));
 const fim=new Promise(r=>rec.onstop=r);rec.stop();await fim;stream.getTracks().forEach(t=>t.stop());fotos.forEach(p=>{p.width=p.height=0});
 return new Blob(parts,{type:mime.split(';')[0]});
}
const igBlob=c=>new Promise(r=>c.toBlob(r,'image/jpeg',.9));
async function igDados(c,p){
 const urls=c.fotos.map(id=>PF_URL[id]).filter(Boolean);
 if(!urls.length)throw Error('As fotos ainda estão a carregar. Tente daqui a uns segundos.');
 let fotos=await Promise.all(urls.map(igImg));const logo=await igImg('/logo-claro.svg').catch(()=>null);
 // Foto de capa escolhida: passa a ser a primeira (as outras mantêm a ordem numerada).
 const ci=Math.min(Math.max(0,IG.capa||0),fotos.length-1);if(ci)fotos=[fotos[ci],...fotos.filter((_,i)=>i!==ci)];
 // Capa: a foto mais ao alto/largo de exterior costuma ser a melhor; usa-se a primeira (o utilizador escolhe a ordem ao juntar as fotos).
 return {fotos,logo,capa:0,nome:c.titulo||IG_NOME[c.tipo]||c.tipo,frase:IG_FRASE[c.tipo]||IG_FRASE['Geral / outros'],local:p.local||'',mes:igMes(p.mes),desc:String(p.descricao||'').trim()};
}
function igSection(p,k){
 const cats=(p.cats||[]).filter(c=>c.fotos.length);if(!cats.length)return '';
 return `<h2>Instagram</h2><div class="grp tpad ig">${cats.map((c,ci)=>{const key=k+'|'+ci,o=IG.open===key,out=o?IG.out:{};
  return `<button class="btn alt" data-ig="open" data-k="${esc(key)}" data-c="${(p.cats||[]).indexOf(c)}">📸 Criar para Instagram · ${esc(pfLabel(c.tipo))}</button>${o?`<div class="ig-box">
  <p class="note">A app cria as imagens e o vídeo com as fotos desta obra e o logótipo. A história e o Reel não têm telefone nem site: junte o autocolante do WhatsApp no Instagram. No telemóvel, toque em «Partilhar» para abrir no Instagram; no computador, descarregue.</p>
  <div class="ig-mus"><span class="note">🎵 Música do Reel</span><div class="chips" style="flex-wrap:wrap">${Object.entries(IG_MUS).map(([m,v])=>`<button type="button" class="${IG.musica===m?'on':''}" data-ig="mus" data-m="${m}" aria-pressed="${IG.musica===m}">${v.nome}</button>`).join('')}</div>${IG.musica==='ficheiro'?`<label class="btn alt">${IG.ficheiro?'🎵 '+esc(IG.ficheiro.name):'Escolher música'}<input type="file" accept="audio/*" data-ig-f hidden></label>`:''}<p class="note">${IG_EST[IG.musica]?`<button type="button" class="btn alt" data-ig="ouvir">${IG.ouv?'⏹ Parar':'▶ Ouvir esta música'}</button>`:''}<p class="note">${IG_EST[IG.musica]?IG_MUS[IG.musica].desc+' Criada pela app, sem direitos de autor; os cortes do vídeo seguem o ritmo.':''}${{ficheiro:'Use só música que pode usar (sem direitos de autor): o Instagram pode silenciar músicas comerciais.',nenhuma:'Junte a música no Instagram ao publicar: as músicas da moda costumam dar mais visualizações.'}[IG.musica]||''} Mantenha o ecrã ligado enquanto o Reel grava.</p></div>
  ${(()=>{const fs_=c.fotos||[];return fs_.length>1?`<div class="ig-mus"><span class="note">🖼 Foto de capa (publicação, história e início do Reel)</span><div class="ig-capas">${fs_.map((id,i)=>PF_URL[id]?`<button type="button" class="ig-capa${IG.capa===i?' on':''}" data-ig="capa" data-i="${i}" aria-pressed="${IG.capa===i}"><img src="${esc(PF_URL[id])}" alt="Foto ${i+1}"><span>${i+1}</span></button>`:'').join('')}</div></div>`:''})()}
  <div class="ig-mus"><span class="note">✨ Animação das passagens</span><div class="chips" style="flex-wrap:wrap">${Object.entries(IG_ANIM).map(([k,v])=>`<button type="button" class="${IG.anim===k?'on':''}" data-ig="anim" data-v="${k}" aria-pressed="${IG.anim===k}">${v.nome}</button>`).join('')}</div></div>
  <div class="ig-mus"><span class="note">🎨 Filtro de cor do Reel</span><div class="chips" style="flex-wrap:wrap">${Object.entries(IG_FILTRO).map(([k,v])=>`<button type="button" class="${IG.filtro===k?'on':''}" data-ig="filtro" data-v="${k}" aria-pressed="${IG.filtro===k}">${v}</button>`).join('')}</div></div>
  <div class="ig-mus"><span class="note">💬 Textos no Reel</span><div class="chips"><button type="button" class="${IG.legendas?'on':''}" data-ig="leg" data-v="1" aria-pressed="${IG.legendas}">Com legendas</button><button type="button" class="${IG.legendas?'':'on'}" data-ig="leg" data-v="0" aria-pressed="${!IG.legendas}">Sem legendas</button></div><label class="q-field"><span>Frase do final</span><input data-ig-fim maxlength="60" value="${esc(IG.fim)}"></label></div>
  <div class="ig-mus"><span class="note">⏱ Tempo de cada foto no Reel</span><div class="chips">${[2,3,4,5].map(s=>`<button type="button" class="${IG.seg===s?'on':''}" data-ig="seg" data-s="${s}" aria-pressed="${IG.seg===s}">${s} s</button>`).join('')}</div><p class="note">As fotos entram pela ordem em que estão numeradas acima (a 1 é a capa).</p></div>
  <div class="ig-acts"><button class="btn" data-ig="gerar" ${IG.busy?'disabled':''}>${IG.busy==='img'?'A criar…':'Criar publicação, carrossel e história'}</button><button class="btn" data-ig="reel" ${IG.busy?'disabled':''}>${IG.busy==='reel'?'A gravar o Reel… '+(IG.prog||0)+'%':'🎬 Criar Reel (vídeo)'}</button></div>
  ${IG.msg?`<p class="note" role="status">${esc(IG.msg)}</p>`:''}
  <div class="ig-grid">${Object.entries(out).map(([n,v])=>`<figure>${v.video?`<video src="${v.url}" controls playsinline></video>`:`<img src="${v.url}" alt="">`}<figcaption>${esc(v.nome)}</figcaption><div class="ig-fa"><a class="btn alt" href="${v.url}" download="${esc(v.file)}">Descarregar</a>${navigator.canShare?`<button class="btn alt" data-ig="share" data-n="${esc(n)}">Partilhar</button>`:''}</div></figure>`).join('')}</div>
  ${IG.texto?`<label class="q-field"><span>Texto da publicação</span><textarea rows="9" data-ig-t>${esc(IG.texto)}</textarea></label><button class="btn alt" data-ig="copiar">Copiar texto</button>`:''}
  <p class="note">No Instagram: junte o autocolante de link ou do WhatsApp na história e no Reel (a parte de baixo fica livre para isso). Histórias: junte também uma sondagem ou a caixa de perguntas.</p></div>`:''}`}).join('')}</div>`;
}
const igTarget=b=>{const k=b.dataset.k||IG.open,[pk]=String(k).split('|');const p=pk==='o'?pfObra()?.port:(PF_SOLO||[]).find(x=>'s:'+x.id===pk);return p?pfNorm(p):null};
document.addEventListener('input',e=>{if(e.target.matches?.('[data-ig-t]'))IG.texto=e.target.value;if(e.target.matches?.('[data-ig-fim]'))IG.fim=e.target.value});
const igParar=()=>{if(IG.ouv){try{IG.ouv.close()}catch{}IG.ouv=null}};
document.addEventListener('change',e=>{if(e.target.matches?.('[data-ig-f]')){IG.ficheiro=e.target.files[0]||null;render()}});
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-ig]');if(!b)return;e.stopImmediatePropagation();
 const a=b.dataset.ig;
 if(a==='open'){const same=IG.open===b.dataset.k;Object.values(IG.out).forEach(v=>URL.revokeObjectURL(v.url));Object.assign(IG,{capa:0,open:same?'':b.dataset.k,ci:Number(b.dataset.c),out:{},msg:'',texto:''});render();return}
 if(a==='mus'){igParar();IG.musica=b.dataset.m;render();return}
 if(a==='ouvir'){if(IG.ouv){igParar();render();return}const est=IG.musica;if(!IG_EST[est])return;
  try{const ac=new (window.AudioContext||window.webkitAudioContext)();ac.resume();const comp=ac.createDynamicsCompressor(),out=ac.createGain();out.connect(comp);comp.connect(ac.destination);
   const dur=12,t0=ac.currentTime+.1,beat=60/IG_MUS[est].bpm;out.gain.setValueAtTime(1,t0+dur-1.5);out.gain.linearRampToValueAtTime(.0001,t0+dur);igMusica(ac,out,est,t0,dur,beat,[],0);
   IG.ouv=ac;setTimeout(()=>{if(IG.ouv===ac){igParar();render()}},dur*1000+400)}catch{}
  render();return}
 if(a==='filtro'){IG.filtro=b.dataset.v;render();return}
 if(a==='leg'){IG.legendas=b.dataset.v==='1';render();return}
 if(a==='seg'){IG.seg=Number(b.dataset.s)||3;render();return}
 if(a==='anim'){IG.anim=b.dataset.v;render();return}
 if(a==='capa'){IG.capa=Number(b.dataset.i)||0;Object.values(IG.out).forEach(v=>URL.revokeObjectURL(v.url));IG.out={};render();return}
 const p=igTarget(b),c=p&&p.cats[IG.ci];if(!c)return;
 if(a==='gerar'||a==='reel'){igParar();
  // O som tem de ser ligado aqui, ainda dentro do toque (o iPhone bloqueia-o depois de esperar pelas fotos).
  let ac=null;if(a==='reel'&&IG.musica!=='nenhuma'){try{ac=new (window.AudioContext||window.webkitAudioContext)();ac.resume()}catch{}}
  IG.busy=a==='reel'?'reel':'img';IG.msg='';IG.prog=0;render();
  try{
   const d=await igDados(c,p),base='enat-'+igSlug(c.tipo)+'-'+igSlug(p.local||'obra');
   if(a==='gerar'){for(const [n,f,nome] of [['pub',igPublicacao,'Publicação (1080×1350)'],['car',igCarrossel,'Carrossel (1080×1350)'],['hist',igHistoria,'História (1080×1920)']]){const blob=await igBlob(await f(d));IG.out[n]={url:URL.createObjectURL(blob),blob,nome,file:base+'-'+n+'.jpg'}}}
   else{const blob=await igReel(d,v=>{IG.prog=v;const el=document.querySelector('[data-ig="reel"]');if(el)el.textContent='A gravar o Reel… '+v+'%'},{ac,musica:IG.musica,ficheiro:IG.ficheiro,seg:IG.seg,anim:IG.anim,filtro:IG.filtro,legendas:IG.legendas,fim:IG.fim.trim()});const ext=blob.type.includes('mp4')?'mp4':'webm';IG.out.reel={url:URL.createObjectURL(blob),blob,video:true,nome:'Reel ('+Math.round(blob.size/1e5)/10+' MB)',file:base+'-reel.'+ext};if(ext==='webm')IG.msg='O vídeo saiu em formato WebM. Se o Instagram não o aceitar, crie o Reel no Chrome do Android ou no Safari do iPhone (saem em MP4).'}
   IG.texto=IG.texto||igTexto(c,p);
  }catch(err){IG.msg=err.message||'Não foi possível criar.'}
  if(ac)try{ac.close()}catch{}
  IG.busy='';render();return;
 }
 if(a==='share'){const v=IG.out[b.dataset.n];if(!v)return;const f=new File([v.blob],v.file,{type:v.blob.type});try{if(navigator.canShare({files:[f]}))await navigator.share({files:[f],text:IG.texto});else IG.msg='Este dispositivo não partilha ficheiros: use «Descarregar».'}catch{}render();return}
 if(a==='copiar'){try{await navigator.clipboard.writeText(IG.texto);IG.msg='Texto copiado. Cole-o na publicação do Instagram.'}catch{IG.msg='Selecione o texto e copie-o à mão.'}render()}
});

// ---- Reel em MP4 (H.264 + AAC) feito fotograma a fotograma ----
const igLoad=src=>new Promise((ok,ko)=>{if(document.querySelector('script[data-src="'+src+'"]'))return ok();const s=document.createElement('script');s.src=src;s.dataset.src=src;s.onload=ok;s.onerror=()=>ko(Error('Não foi possível carregar '+src));document.head.appendChild(s)});
async function igReelMp4({c,draw,total,beat,cortes,est,buf,prog}){
 if(!window.Mp4Muxer)await igLoad('/vendor/mp4-muxer.js');
 const fps=30,W=1080,H=1920,N=Math.ceil(total*fps);
 let vcfg=null;for(const codec of ['avc1.640028','avc1.4d0028','avc1.42002a','avc1.42E01F']){const cfg={codec,width:W,height:H,bitrate:8e6,framerate:fps,avc:{format:'avc'}};try{if((await VideoEncoder.isConfigSupported(cfg)).supported){vcfg=cfg;break}}catch{}}
 if(!vcfg)throw Error('sem H.264');
 // Música: desenhada de uma vez (OfflineAudioContext) e codificada em AAC.
 let pcm=null,acfg=null;
 if(est!=='nenhuma'&&window.AudioEncoder&&window.OfflineAudioContext){
  const cfg={codec:'mp4a.40.2',sampleRate:48000,numberOfChannels:2,bitrate:160000};
  try{if((await AudioEncoder.isConfigSupported(cfg)).supported)acfg=cfg}catch{}
  if(!acfg)throw Error('sem AAC');
  const off=new OfflineAudioContext(2,Math.ceil(48000*total),48000),comp=off.createDynamicsCompressor(),out=off.createGain();out.connect(comp);comp.connect(off.destination);
  out.gain.setValueAtTime(1,0);out.gain.setValueAtTime(1,Math.max(0,total-1.3));out.gain.linearRampToValueAtTime(.0001,total);
  if(buf){const s=off.createBufferSource();s.buffer=buf;s.connect(out);s.start(0);s.stop(total+.05)}else igMusica(off,out,est,0,total,beat,cortes);
  pcm=await off.startRendering();
 }
 const muxer=new Mp4Muxer.Muxer({target:new Mp4Muxer.ArrayBufferTarget(),video:{codec:'avc',width:W,height:H,frameRate:fps},...(acfg?{audio:{codec:'aac',numberOfChannels:2,sampleRate:48000}}:{}),fastStart:'in-memory',firstTimestampBehavior:'offset'});
 let erro=null;
 const venc=new VideoEncoder({output:(ch,meta)=>muxer.addVideoChunk(ch,meta),error:e=>{erro=e}});venc.configure(vcfg);
 for(let i=0;i<N;i++){
  if(erro)throw erro;
  draw(Math.min(total-0.001,i/fps));
  const f=new VideoFrame(c,{timestamp:Math.round(i*1e6/fps),duration:Math.round(1e6/fps)});venc.encode(f,{keyFrame:i%(fps*2)===0});f.close();
  while(venc.encodeQueueSize>6)await new Promise(r=>setTimeout(r,5));
  if(i%10===0){prog&&prog(Math.round(i/N*(acfg?90:100)));await new Promise(r=>setTimeout(r,0))}
 }
 await venc.flush();venc.close();
 if(acfg&&pcm){
  const aenc=new AudioEncoder({output:(ch,meta)=>muxer.addAudioChunk(ch,meta),error:e=>{erro=e}});aenc.configure(acfg);
  const L=pcm.getChannelData(0),R=pcm.getChannelData(1),step=1024;
  for(let o=0;o<pcm.length;o+=step){const n=Math.min(step,pcm.length-o),data=new Float32Array(n*2);data.set(L.subarray(o,o+n),0);data.set(R.subarray(o,o+n),n);
   const ad=new AudioData({format:'f32-planar',sampleRate:48000,numberOfFrames:n,numberOfChannels:2,timestamp:Math.round(o/48000*1e6),data});aenc.encode(ad);ad.close();
   if(aenc.encodeQueueSize>20)await new Promise(r=>setTimeout(r,2))}
  await aenc.flush();aenc.close();
 }
 if(erro)throw erro;
 muxer.finalize();prog&&prog(100);
 return new Blob([muxer.target.buffer],{type:'video/mp4'});
}

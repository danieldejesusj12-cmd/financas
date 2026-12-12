/* ---------- onboarding: aparece só na primeira abertura ---------- */
const tourSeen=!!localStorage.getItem('financas-tour')||db.tx.length>0;
function setTour(open){
  $('tour').classList.toggle('open',open);
  $('tourToggle').setAttribute('aria-expanded',open);
}
if(tourSeen)$('tour').hidden=true;            // já viu (ou já usa o app): não ocupa espaço
else{setTour(true);localStorage.setItem('financas-tour','1')}   // primeira vez: mostra agora e nunca mais
$('tourToggle').onclick=()=>setTour(!$('tour').classList.contains('open'));
$('tourok').onclick=()=>{setTour(false);setTimeout(()=>{$('tour').hidden=true},400)};

/* ---------- teclado numérico próprio (no lugar do teclado do celular) ---------- */
const KP_KEYS=['1','2','3','back','4','5','6','7','8','9',',','0','00','ok'];
$('kpGrid').innerHTML=KP_KEYS.map(k=>k==='back'?'<button type="button" class="kp-k kp-back" data-k="back" aria-label="Apagar">⌫</button>'
  :k==='ok'?'<button type="button" class="kp-k kp-ok" data-k="ok" aria-label="Concluir valor">OK</button>'
  :`<button type="button" class="kp-k" data-k="${k}">${k}</button>`).join('');
function openPad(){$('kp').classList.add('open')}
function closePad(){$('kp').classList.remove('open')}
function padKey(k){
  let v=$('amount').value.replace(/\./g,'');   // trabalha sem os pontos de milhar e formata no fim
  if(k==='ok'){closePad();return}
  if(k==='back')v=v.slice(0,-1);
  else if(k===','){if(v.includes(','))return;v=(v===''?'0':v)+','}
  else{
    const i=v.indexOf(',');
    if(i>-1){const dec=v.length-i-1;if(dec>=2)return;v+=k.slice(0,2-dec)}   // no máximo 2 casas
    else{
      if(v.replace(/\D/g,'').length>=9)return;                                // limite de tamanho
      if(v==='0')v=k==='00'?'0':k;                                            // sem zero à esquerda
      else if(v===''&&k==='00')v='0';
      else v+=k;
    }
  }
  $('amount').value=groupInt(v);$('err').textContent='';$('amount').parentElement.classList.remove('invalid');
}
$('kpGrid').addEventListener('click',e=>{const b=e.target.closest('.kp-k');if(b)padKey(b.dataset.k)});
document.querySelector('.amount').addEventListener('click',e=>{if(matchMedia('(pointer:coarse)').matches)e.preventDefault();openPad()});   // no toque, o <label> não pode mandar foco ao campo (o iPhone rolava a tela)
// tocar fora do valor e do teclado fecha o teclado
document.addEventListener('pointerdown',e=>{if(!e.target.closest('.kp,.amount'))closePad()});
// no celular o campo fica somente leitura: nenhum teclado do sistema aparece, só o do app
if(matchMedia('(pointer:coarse)').matches){
  // o campo do valor nunca recebe foco no toque: o iPhone rolava a página inteira para "mostrar" o campo e tudo saía do lugar
  const a=$('amount');a.readOnly=true;a.tabIndex=-1;a.style.pointerEvents='none';
}

/* ---------- linha do tempo do mês ---------- */
let pulseSel=null;
// "variável" = o que conta no limite diário. Fica de fora o que é recorrente (🔁) ou de categoria marcada como fixa
const isFixed=x=>!!x.recId||db.fixed.includes(x.cat);
const varSpent=list=>list.filter(x=>x.type==='out'&&!isFixed(x)).reduce((a,x)=>a+x.amount,0);
const brl0=n=>n>=10?n.toLocaleString('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:0}):brl(n); // valor pequeno mostra centavos
const pad2=v=>String(v).padStart(2,'0');
const fx=v=>v.toFixed(1);
// curva suave que não passa dos valores (spline monotônica): um dia isolado vira uma "montanha" arredondada
const monoCurve=pts=>{
  const k=pts.length;if(k<2)return '';
  const dx=[],mm=[],t=[];
  for(let i=0;i<k-1;i++){dx[i]=pts[i+1][0]-pts[i][0];mm[i]=(pts[i+1][1]-pts[i][1])/dx[i]}
  t[0]=mm[0];t[k-1]=mm[k-2];
  for(let i=1;i<k-1;i++)t[i]=mm[i-1]*mm[i]<=0?0:(mm[i-1]+mm[i])/2;
  for(let i=0;i<k-1;i++){
    if(mm[i]===0){t[i]=t[i+1]=0;continue}
    const a=t[i]/mm[i],b=t[i+1]/mm[i],s=a*a+b*b;
    if(s>9){const tau=3/Math.sqrt(s);t[i]=tau*a*mm[i];t[i+1]=tau*b*mm[i]}
  }
  let s='M'+fx(pts[0][0])+' '+fx(pts[0][1]);
  for(let i=0;i<k-1;i++)s+=` C${fx(pts[i][0]+dx[i]/3)} ${fx(pts[i][1]+t[i]*dx[i]/3)} ${fx(pts[i+1][0]-dx[i]/3)} ${fx(pts[i+1][1]-t[i+1]*dx[i]/3)} ${fx(pts[i+1][0])} ${fx(pts[i+1][1])}`;
  return s;
};
const cap=s=>s?s[0].toUpperCase()+s.slice(1):s;
function drawPulse(){
  const y=cur.getFullYear(),m=cur.getMonth(),n=new Date(y,m+1,0).getDate(),key=ym(cur);
  const list=db.tx.filter(x=>x.date.startsWith(key));
  const now=new Date(),isNow=now.getFullYear()===y&&now.getMonth()===m,today=now.getDate();
  const monthPast=y*12+m<now.getFullYear()*12+now.getMonth(); // mês já encerrado
  const evM=cashEvents([key]);
  const tin=sum(evM,'in'),tout=sum(evM,'out'),bal=tin-tout;
  const vout=varSpent(list);                         // só gastos variáveis entram no limite
  const B=db.limit||0,used=B?vout/B:0;
  const CH=db.chart,per=CH.period;
  const useVar=!!((B&&CH.limitLine)||CH.onlyVar);    // linha do limite ligada (ou "só dia a dia"): o gráfico mostra só os gastos variáveis

  /* ---- colunas do gráfico: dias do mês, últimos 7 dias ou meses do ano ---- */
  const cols=[];let keyOf,last,hasLive;
  if(per==='week'){
    for(let i=6;i>=0;i--){const d=new Date(now);d.setDate(d.getDate()-i);
      cols.push({k:iso(d),name:i===0?'Hoje':d.toLocaleDateString('pt-BR',{weekday:'long'})+' '+d.getDate()+'/'+pad2(d.getMonth()+1),
                 short:d.toLocaleDateString('pt-BR',{weekday:'short'}).replace('.','')})}
    keyOf=x=>x.date;last=7;hasLive=true;
  }else if(per==='year'){
    for(let k=0;k<12;k++){const nm=new Date(y,k,1).toLocaleDateString('pt-BR',{month:'long'});
      cols.push({k:y+'-'+pad2(k+1),name:cap(nm)+' de '+y,short:nm.slice(0,3)})}
    keyOf=x=>x.date.slice(0,7);const cy=now.getFullYear();last=y<cy?12:(y===cy?now.getMonth()+1:0);hasLive=y===cy;
  }else{
    for(let d=1;d<=n;d++)cols.push({k:key+'-'+pad2(d),name:(isNow&&d===today?'Hoje, dia ':'Dia ')+d,short:String(d)});
    keyOf=x=>x.date;last=monthPast?n:(isNow?today:0);hasLive=isNow;
  }
  const N=cols.length,idx={};cols.forEach((c,i)=>{idx[c.k]=i});
  if(pulseSel>N)pulseSel=null;
  const keysNeeded=per==='year'?Array.from({length:12},(_,k)=>y+'-'+pad2(k+1)):per==='week'?[...new Set(cols.map(c=>c.k.slice(0,7)))]:[key];
  // gráfico normal: dinheiro que entra e sai (faturas no vencimento). Com a linha do limite ligada: só o comportamento do dia a dia (compras no dia em que foram feitas)
  const src=useVar?(per==='month'?list:db.tx):(per==='month'?evM:cashEvents(keysNeeded));
  const A={u:Array(N).fill(0),o:Array(N).fill(0),v:Array(N).fill(0)};   // ganhos, gastos e gastos variáveis por coluna
  src.forEach(x=>{const i=idx[keyOf(x)];if(i===undefined)return;
    if(x.type==='in')A.u[i]+=x.amount;else{A.o[i]+=x.amount;if(!isFixed(x))A.v[i]+=x.amount}});
  const dn0=useVar?A.v:A.o;
  // o gráfico também mostra o que já está certo para os próximos dias (fatura que vence dia 20, conta a pagar…)
  let lastC=last;for(let i=N-1;i>=last;i--){if(A.u[i]>0||dn0[i]>0){lastC=i+1;break}}
  const cumulate=a=>{let s=0;return a.map((v,i)=>i<lastC?(s+=v):s)};
  const cum=CH.mode==='cum';
  const U=cum?cumulate(A.u):A.u,D=cum?cumulate(dn0):dn0;
  const net=cumulate(A.u.map((v,i)=>v-A.o[i]));      // saldo acumulado (com todos os gastos) para a frase do dia

  /* ---- mês anterior (curva fraquinha atrás da atual) ---- */
  let G=null,prevName='';
  if(CH.compare&&per==='month'){
    const pdt=new Date(y,m-1,1),pn=new Date(y,m,0).getDate(),pkey=ym(pdt);
    prevName=cap(pdt.toLocaleDateString('pt-BR',{month:'long'}));
    const pu=Array(pn).fill(0),po=Array(pn).fill(0),pv=Array(pn).fill(0);
    (useVar?db.tx.filter(x=>x.date.startsWith(pkey)):cashEvents([pkey])).forEach(x=>{const i=+x.date.slice(8)-1;
      if(x.type==='in')pu[i]+=x.amount;else{po[i]+=x.amount;if(!isFixed(x))pv[i]+=x.amount}});
    const pd0=useVar?pv:po,run=a=>{let s=0;return a.map(v=>s+=v)};
    const fit=(a,hold)=>Array.from({length:N},(_,i)=>i<pn?a[i]:(hold?a[pn-1]:0));   // alinha pelo dia do mês
    G={u:cum?fit(run(pu),true):fit(pu,false),d:cum?fit(run(pd0),true):fit(pd0,false),sum:pd0,pn,has:pu.concat(po).some(v=>v>0)};
  }

  /* ---- escala e geometria ---- */
  const W=Math.max(220,Math.round(bars.clientWidth||320)),H=68,C=H/2,HALF=C-3;
  const allow=B?(per==='year'?B:B/n):0,showLine=!!(B&&CH.limitLine)&&allow>0;     // cota por dia (ou por mês, na visão do ano)
  // cada metade tem a própria escala: um salário grande não esmaga os gastos (nem a linha do limite) lá embaixo
  const visU=U.slice(0,lastC),visD=D.slice(0,lastC);
  if(G){visU.push(...G.u);visD.push(...G.d)}
  if(showLine)visD.push(cum?allow*N:allow);
  const mxU=Math.max(1,...visU),mxD=Math.max(1,...visD);
  // dia a dia: escala logarítmica (R$ 10 ao lado de R$ 1.000 continua visível); acumulado: escala linear
  const mkH=mx=>cum?(v=>v>0?Math.max(3,HALF*v/mx):0):(v=>v>0?5+(HALF-5)*Math.log1p(v)/Math.log1p(mx):0);
  const hhU=mkH(mxU),hhD=mkH(mxD);
  const xc=i=>(i+0.5)/N*W;
  const mk=(arr,sign,len)=>{const h=sign<0?hhU:hhD,p=[[0,C]];for(let i=0;i<len;i++)p.push([xc(i),C+sign*h(arr[i])]);return p};
  const xt=last>0?xc(last-1):0,xe=lastC>0?xc(lastC-1):0;   // xt = hoje · xe = fim da curva (pode passar de hoje)
  const hasUp=U.slice(0,lastC).some(v=>v>0),hasDn=D.slice(0,lastC).some(v=>v>0);
  const upD=hasUp?monoCurve(mk(U,-1,lastC)):'',dnD=hasDn?monoCurve(mk(D,1,lastC)):'';
  const gUp=G&&G.u.some(v=>v>0)?monoCurve(mk(G.u,-1,N)):'',gDn=G&&G.d.some(v=>v>0)?monoCurve(mk(G.d,1,N)):'';

  // linha do limite (cota): horizontal no dia a dia, diagonal no acumulado; dias acima da cota ficam avermelhados
  let quota='',over='';
  if(showLine){
    if(cum){
      const pts=[[0,C]];for(let i=0;i<N;i++)pts.push([xc(i),C+hhD(allow*(i+1))]);
      quota=`<path d="${pts.map((p,i)=>(i?'L':'M')+fx(p[0])+' '+fx(p[1])).join(' ')}" fill="none" stroke="#d9b46a" stroke-width="1.4" stroke-dasharray="4 3" opacity=".9"/>`
           +`<text class="pl-t" x="${W-2}" y="${fx(C+hhD(allow*N)-3)}" text-anchor="end" fill="#d9b46a">${brl0(allow*N)}</text>`;
    }else{
      const yl=C+hhD(allow);
      quota=`<line x1="0" x2="${W}" y1="${fx(yl)}" y2="${fx(yl)}" stroke="#d9b46a" stroke-width="1.2" stroke-dasharray="4 3" opacity=".9"/>`
           +`<text class="pl-t" x="${W-2}" y="${fx(yl-3)}" text-anchor="end" fill="#d9b46a">${brl0(allow)}${per==='year'?'/mês':'/dia'}</text>`;
      for(let i=0;i<last;i++)if(A.v[i]>allow+0.005)over+=`<rect x="${fx(i/N*W)}" y="${C}" width="${fx(W/N)}" height="${H-C}" fill="rgba(255,69,58,.14)"/>`;
    }
  }

  // maior gasto do período
  let bigMark='';
  if(CH.biggest){
    let big=null;
    src.forEach(x=>{if(x.type!=='out'||(useVar&&isFixed(x)))return;const i=idx[keyOf(x)];if(i===undefined||i>=lastC)return;
      if(!big||x.amount>big.a)big={a:x.amount,i,t:x.desc||x.cat}});
    if(big){
      const bx=xc(big.i),by=C+hhD(D[big.i]),right=bx<W*0.55;
      const txt=(big.t.length>14?big.t.slice(0,13)+'…':big.t)+' '+brl0(big.a);
      bigMark=`<circle cx="${fx(bx)}" cy="${fx(by)}" r="3.2" fill="#fff" stroke="#e58a8a" stroke-width="1.6"/>`
             +`<text class="pl-t" x="${fx(right?bx+6:bx-6)}" y="${fx(Math.min(H-3,by+3.5))}" text-anchor="${right?'start':'end'}" fill="rgba(255,255,255,.88)">${esc(txt)}</text>`;
    }
  }

  // dia/mês tocado: linha vertical e pontos nas curvas
  const si=pulseSel?pulseSel-1:null;
  const dots=[];
  if(si!==null&&si<lastC){
    if(U[si]>0)dots.push([xc(si),C-hhU(U[si]),'#7cc4a0']);
    if(D[si]>0)dots.push([xc(si),C+hhD(D[si]),'#e58a8a']);
    if(!dots.length)dots.push([xc(si),C,'#fff']);
  }
  const svg=`<svg class="pl-svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">
    <defs>
      <linearGradient id="plgU" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${C}"><stop offset="0" stop-color="#7cc4a0" stop-opacity=".55"/><stop offset="1" stop-color="#7cc4a0" stop-opacity="0"/></linearGradient>
      <linearGradient id="plgD" gradientUnits="userSpaceOnUse" x1="0" y1="${H}" x2="0" y2="${C}"><stop offset="0" stop-color="#e58a8a" stop-opacity=".55"/><stop offset="1" stop-color="#e58a8a" stop-opacity="0"/></linearGradient>
    </defs>
    ${over}
    ${last>0?`<line x1="0" x2="${fx(xt)}" y1="${C}" y2="${C}" stroke="rgba(255,255,255,.32)" stroke-width="1"/>`:''}
    ${last<N?`<line x1="${fx(xt)}" x2="${W}" y1="${C}" y2="${C}" stroke="rgba(255,255,255,.28)" stroke-width="1" stroke-dasharray="2 4"/>`:''}
    ${gUp?`<path d="${gUp}" fill="none" stroke="#7cc4a0" stroke-opacity=".38" stroke-width="1.6" stroke-dasharray="3 3" stroke-linecap="round"/>`:''}
    ${gDn?`<path d="${gDn}" fill="none" stroke="#e58a8a" stroke-opacity=".38" stroke-width="1.6" stroke-dasharray="3 3" stroke-linecap="round"/>`:''}
    ${hasUp?`<path d="${upD} L${fx(xe)} ${C} L0 ${C} Z" fill="url(#plgU)"/><path d="${upD}" fill="none" stroke="#7cc4a0" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`:''}
    ${hasDn?`<path d="${dnD} L${fx(xe)} ${C} L0 ${C} Z" fill="url(#plgD)"/><path d="${dnD}" fill="none" stroke="#e58a8a" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>`:''}
    ${quota}
    ${bigMark}
    ${pulseSel?`<line x1="${fx(xc(pulseSel-1))}" x2="${fx(xc(pulseSel-1))}" y1="0" y2="${H}" stroke="rgba(255,255,255,.5)" stroke-width="1"/>`:''}
    ${dots.map(p=>`<circle cx="${fx(p[0])}" cy="${fx(p[1])}" r="4.5" fill="#fff" stroke="${p[2]}" stroke-width="2"/>`).join('')}
    ${!pulseSel&&hasLive&&last>0?`<circle class="halo" cx="${fx(xt)}" cy="${C}" r="3.5" fill="#fff"/><circle cx="${fx(xt)}" cy="${C}" r="3.5" fill="#fff"/>`:''}
  </svg>`;
  // botões transparentes por cima: dão teclado, leitor de tela e o toque por coluna
  $('plBars').innerHTML=svg+cols.map((c,i)=>{
    const saldo=i<last?`, ${per==='week'?'acumulado':'saldo'} ${brl(net[i])}`:'';
    return `<button type="button" class="d${pulseSel===i+1?' sel':''}" data-d="${i+1}" title="${c.name}" aria-label="${c.name}: entrou ${brl(A.u[i])}, saiu ${brl(A.o[i])}${saldo}"></button>`}).join('');
  $('plStart').textContent=per==='month'?'1':cols[0].short;
  $('plEnd').textContent=per==='month'?n:(per==='week'?'hoje':'dez');
  $('plLeg').innerHTML=`<i class="g"></i>ganhos<i class="r"></i>${useVar?'gastos variáveis':'gastos'}${cum?' · acumulado':''}`;

  // limite de gastos do mês: barra de progresso e estado (normal / quase no limite / ultrapassado)
  $('limBtn').classList.toggle('on',!!B);
  $('plMeter').hidden=!B;
  if(B){
    $('plMeter').className='pl-meter'+(used>1?' over':used>=0.8?' warn':'');
    $('plMeterFill').style.width=Math.min(100,used*100)+'%';
    $('plMeterTick').hidden=!isNow;if(isNow)$('plMeterTick').style.left=(today/n*100)+'%';   // onde você deveria estar hoje
  }
  // frase do valor diário (seção logo abaixo do lançamento)
  let limInfo;
  if(!B){
    limInfo='Quanto posso gastar por dia? Toque no 🎯 e defina um limite do mês.';
  }else{
    if(vout>B)limInfo=`🚨 Limite ultrapassado em <b class="out">${brl0(vout-B)}</b>`;
    else if(used>=0.8)limInfo=`⚠️ Quase no limite: restam <b class="warnc">${brl0(B-vout)}</b> de ${brl0(B)}`;
    else if(isNow){
      const avail=B/n*today-vout;                          // cota acumulada até hoje menos o que já gastou
      limInfo=avail>0.005?`Hoje você tem <b>${brl0(avail)}</b> disponíveis`
                         :`Acima do ritmo de hoje: o que sobrou fica dividido pelos dias que faltam`;
    }else if(monthPast)limInfo=`Gastou <b>${brl0(vout)}</b> de ${brl0(B)} no mês (sem as contas fixas).`;
    else limInfo=`Limite de ${brl0(B)} · ${brl0(B/n)} por dia.`;
  }
  // cartões: quanto ainda posso gastar por dia (o que resta ÷ dias que faltam) e quanto resta no mês
  $('dlStats').hidden=!B;
  if(B){
    const left=isNow?n-today+1:0,resta=B-vout;
    const porDia=isNow?Math.max(0,resta)/left:(monthPast?null:B/n);
    $('dlDay').textContent=porDia===null?'—':brl0(porDia);
    $('dlRest').textContent=(resta<0?'−':'')+brl0(Math.abs(resta));
    $('dlStats').className='dl-stats'+(resta<0?' over':used>=0.8?' warn':'');
  }

  // frase acima do gráfico: detalhe do dia tocado, comparação com o mês anterior ou resumo do período
  let info;
  const sumU=A.u.reduce((a,v)=>a+v,0),sumD=dn0.reduce((a,v)=>a+v,0);
  if(pulseSel){
    const i=pulseSel-1;
    info=i>=last?(A.u[i]>0||dn0[i]>0?`<b>${cols[i].name}</b> · previsto: <span class="in">+${brl0(A.u[i])}</span> <span class="out">−${brl0(dn0[i])}</span>`:`<b>${cols[i].name}</b> · ainda não chegou`)
      :`<b>${cols[i].name}</b> · <span class="in">+${brl0(A.u[i])}</span> <span class="out">−${brl0(dn0[i])}</span> · ${per==='week'?'acumulado':'saldo'} <b class="${net[i]>=0?'in':'out'}">${brl0(net[i])}</b>`;
  }else if(G&&last>0){
    const curS=dn0.slice(0,last).reduce((a,v)=>a+v,0),prevS=G.sum.slice(0,Math.min(last,G.pn)).reduce((a,v)=>a+v,0),diff=curS-prevS;
    const quando=monthPast?'no mês todo':'até aqui';
    info=!G.has?`Sem lançamentos em ${prevName} para comparar.`
      :Math.abs(diff)<0.005?`Gastos iguais a ${prevName} ${quando}.`
      :diff<0?`Gastos: <b class="in">${brl0(-diff)} a menos</b> que em ${prevName} ${quando}.`
             :`Gastos: <b class="out">${brl0(diff)} a mais</b> que em ${prevName} ${quando}.`;
  }else if(per==='week'){
    info=`Últimos 7 dias: <span class="in">+${brl0(sumU)}</span> <span class="out">−${brl0(sumD)}</span>`;
  }else if(per==='year'){
    info=`${y}: <span class="in">+${brl0(sumU)}</span> <span class="out">−${brl0(sumD)}</span>`;
  }else if(B){
    info='Toque num dia para ver o detalhe.';                 // com limite, o "quanto posso gastar" fica na seção de baixo (sem números conflitando)
  }else if(!evM.length){
    info='Sem lançamentos neste mês.';
  }else if(isNow&&tin>0){
    const left=n-today+1;
    info=bal>0?`Dá para gastar cerca de <b>${brl0(bal/left)}</b> por dia até o fim do mês.`
              :'Você já gastou tudo o que entrou neste mês.';
  }else{
    const dias=isNow?today:n;
    info=`Gasto médio: <b>${brl0(tout/dias)}</b> por dia.`;
  }
  $('plInfo').innerHTML=info;$('dlInfo').innerHTML=limInfo;
}
let rsz;window.addEventListener('resize',()=>{clearTimeout(rsz);rsz=setTimeout(drawPulse,120)});   // redesenha o gráfico ao girar a tela
/* tocar OU deslizar o dedo pela linha do tempo seleciona o dia mais próximo (cada dia é estreito demais para acertar um a um) */
const bars=$('plBars');let scrub=null;
const dayAt=x=>{const r=bars.getBoundingClientRect(),n=bars.querySelectorAll('.d').length;return Math.min(n,Math.max(1,Math.floor((x-r.left)/r.width*n)+1))};
bars.addEventListener('pointerdown',e=>{
  if(e.button>0)return;
  scrub={x:e.clientX,was:pulseSel,moved:false,d:dayAt(e.clientX)};
  try{bars.setPointerCapture(e.pointerId)}catch{}
  if(pulseSel!==scrub.d){pulseSel=scrub.d;drawPulse()}
});
bars.addEventListener('pointermove',e=>{
  if(!scrub)return;
  if(Math.abs(e.clientX-scrub.x)>4)scrub.moved=true;
  const d=dayAt(e.clientX);if(d!==pulseSel){pulseSel=d;drawPulse()}
});
const endScrub=()=>{
  if(!scrub)return;const s=scrub;scrub=null;
  if(!s.moved&&s.was===s.d){pulseSel=null;drawPulse()}   // tocar de novo no mesmo dia desmarca
};
bars.addEventListener('pointerup',endScrub);bars.addEventListener('pointercancel',endScrub);
bars.addEventListener('click',e=>{ // teclado: Enter/Espaço num dia (clique com detail 0)
  if(e.detail!==0)return;const b=e.target.closest('.d');if(!b)return;
  const d=+b.dataset.d;pulseSel=pulseSel===d?null:d;drawPulse();
});
// tocar fora da linha do tempo solta o dia selecionado e a frase de orientação volta
document.addEventListener('pointerdown',e=>{if(pulseSel&&!e.target.closest('#pulse')){pulseSel=null;drawPulse()}});

/* ---------- categorias que aparecem (sempre 4 por tipo) ---------- */
function shown(t){
  const all=Object.keys(t==='out'?OUT:IN);
  const p=(db.prefs[t]||DEFAULTS[t]).filter((c,i,a)=>all.includes(c)&&a.indexOf(c)===i);
  for(const c of all){if(p.length>=4)break;if(!p.includes(c))p.push(c)}   // se faltar, completa com as primeiras que existirem
  return p.slice(0,4);
}
let sel=[];
let shNote='';   // aviso de uma vez só (ex.: depois de criar uma categoria nova)
const catMap=()=>type==='out'?OUT:IN;
const catsTitle=()=>type==='out'?'Categorias de gasto':'Categorias de ganho';
function showView(v){$('shPick').hidden=v!=='pick';$('shForm').hidden=v!=='form'}
function drawSheet(){
  const m=catMap();
  $('shGrid').innerHTML=Object.keys(m).map(c=>{const n=sel.indexOf(c)+1;
    return `<div class="shw"><button type="button" class="shi${n?' on':''}" data-c="${c}"><span>${m[c]}</span><em>${c}</em>${n?`<i>${n}</i>`:''}</button><button type="button" class="shi-edit" data-e="${c}" aria-label="Editar ${c}">✎</button></div>`}).join('')
    +'<button type="button" class="shi shnew" id="shNew"><span>＋</span><em>Nova categoria</em></button>';
  $('shP').textContent=Object.keys(m).length>4
    ?'Escolha 4 para o lançamento rápido. Toque no ✎ para mudar nome e ícone, ou crie uma nova.'
    :'Toque no ✎ para mudar o nome e o ícone, ou crie uma nova categoria.';
  $('shMsg').textContent=shNote||(sel.length===4?'':`Escolhidas: ${sel.length} de 4`);
  $('shOk').disabled=sel.length!==4;
}
$('shGrid').onclick=e=>{
  const ed=e.target.closest('.shi-edit');if(ed){openForm(ed.dataset.e);return}
  if(e.target.closest('#shNew')){openForm(null);return}
  const b=e.target.closest('.shi[data-c]');if(!b)return;
  shNote='';
  const c=b.dataset.c,i=sel.indexOf(c);
  if(i>-1)sel.splice(i,1);
  else if(sel.length<4)sel.push(c);
  else{$('shMsg').textContent='Já são 4. Toque em uma escolhida para tirá-la primeiro.';return}
  drawSheet();
};
function openSheet(){
  sel=[...shown(type)];
  $('shT').textContent=catsTitle();
  shNote='';
  showView('pick');drawSheet();$('sheet').hidden=false;document.body.style.overflow='hidden';
}
function closeSheet(){cf=null;showView('pick');$('sheet').hidden=true;document.body.style.overflow=''}
$('editCats').onclick=openSheet;
$('sheetBg').onclick=closeSheet;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('sheet').hidden){cf?closeForm():closeSheet()}});

/* ---------- criar / editar uma categoria (nome e ícone) ---------- */
const EMOJIS=['🍽️','🛒','🍔','☕','🍕','🥗','🍺','🎂','🏠','💡','🚌','🚗','⛽','🚕','✈️','🌴','💊','🏥','📚','🎓','🎮','🎬','🎵','⚽','🛍️','👕','💇','🧴','🐶','🧒','🍼','🎁','💼','💵','💰','🪙','📈','🏦','💳','🧾','📱','🌐','📺','☎️','🏋️','🔧','🧹','❤️'];
let cf=null; // {old: nome atual ou null se for nova, emoji, armDel}
function drawPalette(){
  $('cfPal').innerHTML=EMOJIS.map(e=>`<button type="button" class="${e===cf.emoji?'on':''}" data-e="${e}" aria-label="Ícone ${e}">${e}</button>`).join('');
  $('cfIcon').textContent=cf.emoji;
}
function openForm(old){
  const m=catMap();
  cf={old,emoji:old?m[old]:'📦',armDel:false};
  $('shT').textContent=old?'Editar categoria':'Nova categoria';
  $('cfName').value=old||'';$('cfEmoji').value='';$('cfMsg').textContent='';
  $('cfBudRow').hidden=type!=='out';$('cfBudget').value=old&&db.budgets[old]?fmtAmount(db.budgets[old]):'';
  $('cfEssRow').hidden=type!=='out';$('cfEss').checked=!!old&&ESSENCIAL.includes(old);
  $('cfFixRow').hidden=type!=='out';$('cfFix').checked=!!old&&db.fixed.includes(old);
  $('cfName').readOnly=old===CARD_CAT;   // 'Cartão' é automática: não muda de nome nem é excluída
  $('cfDel').hidden=!old||old===CARD_CAT||Object.keys(m).length<=4;   // sempre sobram pelo menos 4 categorias
  $('cfDel').textContent='Excluir categoria';
  drawPalette();showView('form');
  if(!old)$('cfName').focus();
}
function closeForm(){cf=null;$('shT').textContent=catsTitle();showView('pick');drawSheet()}
$('cfPal').onclick=e=>{const b=e.target.closest('button[data-e]');if(!b)return;cf.emoji=b.dataset.e;$('cfEmoji').value='';drawPalette()};
$('cfEmoji').oninput=()=>{ // aceita um emoji digitado ou colado (pega o primeiro)
  const v=$('cfEmoji').value;
  const parts=(window.Intl&&Intl.Segmenter)?[...new Intl.Segmenter().segment(v)].map(s=>s.segment):Array.from(v);
  const first=parts.find(p=>/\p{Extended_Pictographic}/u.test(p));
  if(first){cf.emoji=first;drawPalette()}
};
$('cfCancel').onclick=closeForm;
// renomear: atualiza lançamentos, recorrências, escolhas, "essencial" e o que estiver em uso na tela
function renameCat(t,old,nw){
  db.tx.forEach(x=>{if(x.type===t&&x.cat===old)x.cat=nw});
  db.rec.forEach(x=>{if(x.type===t&&x.cat===old)x.cat=nw});
  if(db.prefs[t])db.prefs[t]=db.prefs[t].map(c=>c===old?nw:c);
  if(t==='out'){const i=ESSENCIAL.indexOf(old);if(i>-1)ESSENCIAL[i]=nw;db.fixed=db.fixed.map(c=>c===old?nw:c)}
  if(t==='out'&&db.budgets[old]!==undefined){db.budgets[nw]=db.budgets[old];delete db.budgets[old]}
  sel=sel.map(c=>c===old?nw:c);
  if(type===t&&cat===old)cat=nw;
  if(editing&&editing.orig.type===t&&editing.orig.cat===old)editing.orig.cat=nw;
}
$('cfSave').onclick=()=>{
  const m=catMap(),name=$('cfName').value.trim().replace(/\s+/g,' ');
  const bad=!name?'Dê um nome à categoria.'
    :/["<>&\\]/.test(name)?'Não use os caracteres " < > & \\'
    :/^\d+$/.test(name)?'Use pelo menos uma letra no nome.'
    :Object.keys(m).some(k=>k.toLowerCase()===name.toLowerCase()&&k!==cf.old)?'Já existe uma categoria com esse nome.':'';
  if(bad){$('cfMsg').textContent=bad;return}
  const ess=type==='out'&&$('cfEss').checked;
  if(!cf.old){
    m[name]=cf.emoji;if(ess)ESSENCIAL.push(name);
    if(sel.length<4)sel.push(name);                  // já entra entre as escolhidas se houver vaga
    else shNote='Categoria criada! Para usá-la no lançamento rápido, tire uma das 4 e toque nela.';
  }else{
    if(name!==cf.old){                               // renomeia mantendo a posição na lista
      const entries=Object.entries(m).map(([k,v])=>k===cf.old?[name,cf.emoji]:[k,v]);
      Object.keys(m).forEach(k=>delete m[k]);Object.assign(m,Object.fromEntries(entries));
      renameCat(type,cf.old,name);
    }else m[name]=cf.emoji;
    if(type==='out'){const i=ESSENCIAL.indexOf(name);if(ess&&i<0)ESSENCIAL.push(name);if(!ess&&i>-1)ESSENCIAL.splice(i,1)}
  }
  if(type==='out'){const bv=parseAmount($('cfBudget').value)||0;if(bv>0)db.budgets[name]=bv;else delete db.budgets[name]}
  if(type==='out'){const fx=$('cfFix').checked,fi=db.fixed.indexOf(name);if(fx&&fi<0)db.fixed.push(name);if(!fx&&fi>-1)db.fixed.splice(fi,1)}
  saveCats();closeForm();drawChips();render();
};
$('cfDel').onclick=()=>{
  const m=catMap(),old=cf.old;
  const target=old!=='Outros'&&m['Outros']?'Outros':Object.keys(m).find(k=>k!==old);
  const n=db.tx.filter(x=>x.type===type&&x.cat===old).length+db.rec.filter(x=>x.type===type&&x.cat===old).length;
  if(!cf.armDel){ // primeiro toque só avisa; o segundo exclui
    cf.armDel=true;$('cfDel').textContent=n?`Toque de novo: ${n} lançamento(s) vão para "${target}"`:'Toque de novo para excluir';return;
  }
  db.tx.forEach(x=>{if(x.type===type&&x.cat===old)x.cat=target});
  db.rec.forEach(x=>{if(x.type===type&&x.cat===old)x.cat=target});
  delete m[old];delete db.budgets[old];
  if(type==='out')db.fixed=db.fixed.filter(c=>c!==old);
  if(db.prefs[type])db.prefs[type]=db.prefs[type].filter(c=>c!==old);
  if(type==='out'){const i=ESSENCIAL.indexOf(old);if(i>-1)ESSENCIAL.splice(i,1)}
  sel=sel.filter(c=>c!==old);
  if(cat===old)cat=null;
  if(editing&&editing.orig.type===type&&editing.orig.cat===old)editing.orig.cat=target;
  saveCats();closeForm();drawChips();render();
};
$('shOk').onclick=()=>{
  if(sel.length!==4)return;
  db.prefs[type]=[...sel];save();
  if(!sel.includes(cat))cat=null;
  closeSheet();drawChips();
  toast('Categorias atualizadas ✓',false);
};

/* ---------- opções do gráfico (painel do botão 📊) ---------- */
function syncChart(){
  const CH=db.chart;
  document.querySelectorAll('#optMode button').forEach(b=>b.classList.toggle('on',b.dataset.v===CH.mode));
  document.querySelectorAll('#optPeriod button').forEach(b=>b.classList.toggle('on',b.dataset.v===CH.period));
  $('optCmp').checked=CH.compare&&CH.period==='month';
  $('optCmpRow').classList.toggle('off',CH.period!=='month');
  $('optCmpSub').textContent=CH.period==='month'?'Uma curva fraquinha do mês passado fica atrás da atual':'Disponível só na visão "Mês"';
  $('optLim').checked=!!db.limit&&CH.limitLine;
  $('optLimRow').classList.toggle('off',!db.limit);
  $('optLimSub').textContent=db.limit?'Mostra só os gastos variáveis contra a cota do seu limite':'Defina um limite no 🎯 para usar';
  $('optBig').checked=CH.biggest;
  $('optVar').checked=!!CH.onlyVar||!!(db.limit&&CH.limitLine);
  $('optVarRow').classList.toggle('off',!!(db.limit&&CH.limitLine));
}
function chartChange(patch){Object.assign(db.chart,patch);save();pulseSel=null;syncChart();drawPulse()}
$('optMode').onclick=e=>{const b=e.target.closest('button[data-v]');if(b)chartChange({mode:b.dataset.v})};
$('optPeriod').onclick=e=>{const b=e.target.closest('button[data-v]');if(b)chartChange({period:b.dataset.v})};
$('optCmp').onchange=()=>chartChange({compare:$('optCmp').checked});
$('optLim').onchange=()=>chartChange({limitLine:$('optLim').checked});
$('optBig').onchange=()=>chartChange({biggest:$('optBig').checked});
$('optVar').onchange=()=>chartChange({onlyVar:$('optVar').checked});
function openChart(){syncChart();$('chSheet').hidden=false;document.body.style.overflow='hidden'}
function closeChart(){$('chSheet').hidden=true;document.body.style.overflow=''}
$('chBtn').onclick=openChart;$('chBg').onclick=closeChart;$('chOk').onclick=closeChart;
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('chSheet').hidden)closeChart()});

/* ---------- limite de gastos do mês (cota diária que acumula) ---------- */
const monthDays=()=>new Date(cur.getFullYear(),cur.getMonth()+1,0).getDate();
function updLimSum(){
  const v=parseAmount($('limInput').value),n=monthDays();
  $('limSum').textContent=v>0?`≈ ${brl(v/n)} por dia neste mês (${n} dias). O que não for usado hoje fica para amanhã.`:'';
}
function openLimit(){
  $('limInput').value=db.limit?groupInt(Number.isInteger(db.limit)?String(db.limit):db.limit.toFixed(2).replace('.',',')):'';
  $('limMsg').textContent='';$('limOff').hidden=!db.limit;updLimSum();
  $('limSheet').hidden=false;document.body.style.overflow='hidden';
  setTimeout(()=>$('limInput').focus(),60);
}
function closeLimit(){$('limSheet').hidden=true;document.body.style.overflow=''}
$('daily').addEventListener('click',openLimit);   // a seção toda é um botão (o 🎯 também)
$('limBg').onclick=closeLimit;
$('limInput').oninput=()=>{$('limMsg').textContent='';updLimSum()};
$('limInput').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('limSave').click()}};
$('limSave').onclick=()=>{
  const v=parseAmount($('limInput').value);
  if(!(v>0)){$('limMsg').textContent='Digite um valor maior que zero.';return}
  db.limit=v;save();closeLimit();render();
  toast(`Limite de ${brl(v)} por mês definido ✓`,false);
};
$('limOff').onclick=()=>{db.limit=0;save();closeLimit();render();toast('Limite desativado',false)};
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('limSheet').hidden)closeLimit()});
// aviso ao salvar um gasto: passou de 80% do limite ("quase acabando") ou estourou o limite do mês
function limitNotice(date,v,categoria,recorrente){
  const B=db.limit||0;if(!B||recorrente||db.fixed.includes(categoria))return '';   // gasto fixo não mexe no limite
  const antes=varSpent(db.tx.filter(x=>x.date.startsWith(date.slice(0,7)))),depois=antes+v;
  if(antes<=B&&depois>B)return ` · 🚨 limite do mês ultrapassado em ${brl0(depois-B)}`;
  if(antes>B)return ' · 🚨 limite do mês já ultrapassado';
  if(antes<B*0.8&&depois>=B*0.8)return ` · ⚠️ restam só ${brl0(B-depois)} do limite`;
  return '';
}

/* ---------- arrastar o seletor Ganho/Gasto ---------- */
(()=>{
  const seg=document.querySelector('.seg'),th=$('thumb');
  let s=null,swallow=false;
  const paint=t=>{ // só visual (não mexe em categorias)
    $('bIn').className=t==='in'?'on in':'in';$('bOut').className=t==='out'?'on out':'';
    th.classList.toggle('in',t==='in');th.classList.toggle('out',t==='out');
  };
  const side=p=>p>th.offsetWidth/2?'out':'in';
  seg.addEventListener('pointerdown',e=>{
    if(e.button>0)return;
    s={x:e.clientX,id:e.pointerId,base:type==='out'?th.offsetWidth:0,drag:false,p:0,live:type};
    th.classList.add('press');
  });
  seg.addEventListener('pointermove',e=>{
    if(!s)return;
    const dx=e.clientX-s.x;
    if(!s.drag&&Math.abs(dx)>5){s.drag=true;try{seg.setPointerCapture(s.id)}catch{}th.classList.add('drag')}
    if(!s.drag)return;
    const w=th.offsetWidth;
    s.p=Math.max(0,Math.min(w,s.base+dx));
    th.style.transform=`translateX(${s.p}px)`; // segue o dedo
    const t=side(s.p);if(t!==s.live){s.live=t;paint(t)} // cor e texto mudam no meio do caminho
  });
  const end=()=>{
    if(!s)return;
    const was=s;s=null;
    th.classList.remove('press','drag');
    if(!was.drag)return;
    swallow=true;setTimeout(()=>swallow=false,0);
    const t=side(was.p);
    if(t!==type){th.style.transform='';setType(t)}   // solta: encaixa com o "quique"
    else{paint(type);th.style.transform=''}          // voltou ao mesmo lado
  };
  seg.addEventListener('pointerup',end);
  seg.addEventListener('pointercancel',end);
  seg.addEventListener('click',e=>{if(swallow){e.stopPropagation();e.preventDefault()}},true);
})();


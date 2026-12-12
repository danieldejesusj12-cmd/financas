/* ---------- o vidro da barra de baixo desliza e acompanha o dedo ---------- */
const TABS=['home','box','cards','bills'];   // mesma ordem dos botões da barra
const tth=$('tthumb');
function moveTabThumb(v,animate){
  const i=Math.max(0,TABS.indexOf(v));
  tth.style.transform=`translateX(${i*100}%)`;
  if(animate&&tth.classList.contains('ready')){tth.classList.remove('go');void tth.offsetWidth;tth.classList.add('go')}
}
(()=>{
  const bar=$('tabbar');let s=null,swallow=false;
  bar.addEventListener('pointerdown',e=>{
    if(e.button>0)return;
    s={x:e.clientX,id:e.pointerId,base:TABS.indexOf(view)*tth.offsetWidth,drag:false,p:0};
    tth.classList.add('press');
  });
  bar.addEventListener('pointermove',e=>{
    if(!s)return;
    const dx=e.clientX-s.x;
    if(!s.drag&&Math.abs(dx)>6){s.drag=true;try{bar.setPointerCapture(s.id)}catch{}tth.classList.add('drag')}
    if(!s.drag)return;
    const w=tth.offsetWidth;
    s.p=Math.max(0,Math.min(w*(TABS.length-1),s.base+dx));
    tth.style.transform=`translateX(${s.p}px)`;
  });
  const end=()=>{
    if(!s)return;
    const was=s;s=null;
    tth.classList.remove('press','drag');
    if(!was.drag)return;
    swallow=true;setTimeout(()=>swallow=false,0);
    const i=Math.round(was.p/tth.offsetWidth),v=TABS[i];
    if(v!==view)goView(v);else moveTabThumb(view,false);
  };
  bar.addEventListener('pointerup',end);bar.addEventListener('pointercancel',end);
  bar.addEventListener('click',e=>{if(swallow){e.stopPropagation();e.preventDefault()}},true);
})();
moveTabThumb('home',false);requestAnimationFrame(()=>requestAnimationFrame(()=>tth.classList.add('ready')));

/* ---------- página inicial: lembretes, resumo e botões de ajuda/ajustes ---------- */
$('listMore').onclick=()=>{listAll=!listAll;render()};
$('hpBtn').onclick=()=>openSh('hpSheet');
$('stBtn').onclick=()=>openSh('stSheet');
function renderExtras(){
  const hoje=iso(new Date()),t0=new Date(hoje+'T00:00:00'),L=[];
  const days=d=>Math.round((new Date(d+'T00:00:00')-t0)/864e5);
  db.cards.forEach(c=>{
    for(let k=-2;k<=1;k++){
      const d=new Date(new Date().getFullYear(),new Date().getMonth()+k,1),key=d.getFullYear()+'-'+pad2(d.getMonth()+1);
      const I=cardInfo(c,key,hoje);if(I.paid||I.val<=0)continue;
      const dias=days(I.due);
      if(dias<=7)L.push({dias,ico:'💳',nome:'Fatura '+c.name,val:I.val,go:'cards'});
    }
  });
  db.bills.forEach(b=>{
    for(let k=-1;k<=1;k++){
      const d=new Date(new Date().getFullYear(),new Date().getMonth()+k,1),key=d.getFullYear()+'-'+pad2(d.getMonth()+1);
      if(!billOcc(b,key)||billTx(b,key))continue;
      const dias=days(billDue(b,key));
      if(dias<=7)L.push({dias,ico:'🧾',nome:b.name,val:b.amount,go:'bills'});
    }
  });
  L.sort((a,b)=>a.dias-b.dias);
  const items=L.map(x=>({late:x.dias<0,go:x.go,ico:x.ico,val:x.val,
    txt:`${esc(x.nome)} ${x.dias<0?`venceu há ${-x.dias} dia${x.dias<-1?'s':''}`:x.dias===0?'vence hoje':x.dias===1?'vence amanhã':`vence em ${x.dias} dias`}`}));
  if(ym(cur)===ym(new Date())){
    const outs=cashEvents([ym(new Date())]).filter(x=>x.type==='out');
    Object.keys(db.budgets).forEach(c=>{const b=db.budgets[c];if(!(b>0)||!(c in OUT))return;
      const v=outs.filter(x=>x.cat===c).reduce((a,x)=>a+x.amount,0),q=v/b;
      if(q>=.8)items.push({late:q>1,go:'home',ico:OUT[c],val:0,q,txt:`${esc(c)}: ${q>1?'passou do orçamento':Math.round(q*100)+'% do orçamento'}`})});
  }
  items.sort((a,b)=>(b.late-a.late));   // o que já passou do prazo vem primeiro
  // um único aviso, compacto: o mais urgente, e quantos outros existem (a tela de lançar continua à vista)
  $('remind').hidden=!items.length;
  $('remind').innerHTML=items.length?`<button type="button" class="${items[0].late?'late':''}" data-go="${items[0].go}">${items[0].ico} <span>${items[0].txt}</span>${items[0].val?`<b>${brl0(items[0].val)}</b>`:''}${items.length>1?`<em>+${items.length-1}</em>`:''}</button>`:'';
  const key=curKey();
  const fat=db.cards.reduce((a,c)=>{const I=cardInfo(c,key,hoje);return a+(I.paid?0:I.val)},0);
  const box=db.box.reduce((a,b)=>a+boxBal(b),0);
  const parts=[];
  if(db.cards.length)parts.push(`<button type="button" data-go="cards">Faturas a pagar<b>${brl0(fat)}</b></button>`);
  if(db.box.length)parts.push(`<button type="button" data-go="box">Guardado<b>${brl0(box)}</b></button>`);
  $('xsum').hidden=!parts.length;$('xsum').style.gridTemplateColumns=parts.length===1?'1fr':'1fr 1fr';$('xsum').innerHTML=parts.join('');
  renderForecast(hoje);
  renderBackupRemind();
  renderDest();
}
const DIA=864e5;
let persistState=null;   // o iPhone confirmou que não vai apagar os dados sozinho?
if(navigator.storage&&navigator.storage.persist){
  (navigator.storage.persisted?navigator.storage.persisted():Promise.resolve(false)).then(p=>p?true:navigator.storage.persist()).then(ok=>{persistState=!!ok;renderBackupRemind()}).catch(()=>{});
}
function renderBackupRemind(){
  const now=Date.now(),lb=db.lastBackup||0,dias=Math.floor((now-lb)/DIA);
  const novos=db.tx.length-(db.lastBackupN||0);
  $('bkInfo').textContent=(lb?`Último backup: ${new Date(lb).toLocaleDateString('pt-BR')} (${dias===0?'hoje':`há ${dias} dia${dias===1?'':'s'}`}).`:'Você ainda não fez nenhum backup.')+(persistState===true?' O navegador protege seus dados contra limpeza automática ✓':persistState===false?' O navegador pode apagar os dados se faltar espaço: faça backups.':'');
  const muitos=!!lb&&novos>=30;   // 30 lançamentos novos desde o último backup
  const precisa=db.tx.length>=3&&(lb?now-lb>30*DIA||muitos:now-(db.since||now)>7*DIA)&&!((db.bkSnooze||0)>now);
  $('bkRemind').hidden=!precisa;
  if(precisa)$('bkRemind').innerHTML=`<button type="button" class="bk" data-bk="1">💾 <span>${!lb?'Você ainda não fez backup.':now-lb>30*DIA?`Último backup há ${dias} dias.`:`${novos} lançamentos novos desde o último backup.`} Salve uma cópia dos seus dados.</span><b>Salvar</b></button><button type="button" class="bkx" data-bkx="1" aria-label="Lembrar daqui a 7 dias" title="Lembrar daqui a 7 dias">✕</button>`;
}
$('bkRemind').addEventListener('click',e=>{
  if(e.target.closest('[data-bk]'))doBackup();
  else if(e.target.closest('[data-bkx]')){db.bkSnooze=Date.now()+7*DIA;save();renderBackupRemind()}
});
/* Tudo que entra e sai do bolso num conjunto de meses (['AAAA-MM',...]):
   lançamentos comuns + faturas de cartão NO DIA DO VENCIMENTO (no lugar das compras) + contas ainda não pagas
   + recorrências que ainda vão cair. É a base do gráfico e dos totais do mês. */
function cashEvents(keys){
  const hoje=iso(new Date()),E=[],has=d=>keys.some(k=>d.startsWith(k));
  db.tx.forEach(x=>{if(!x.card&&has(x.date))E.push(x)});
  db.cards.forEach(c=>{
    const ks=new Set((c.carry||[]).map(x=>x.key));
    db.tx.forEach(x=>{if(x.card===c.id)ks.add(invKeyFor(c,x.date))});
    ks.forEach(k=>{
      const due=dueOf(c,k);if(!has(due))return;
      const v=cardInfo(c,k,hoje).val;
      if(v>0)E.push({id:'inv'+c.id+k,type:'out',amount:v,cat:CARD_CAT,desc:'Fatura '+c.name,date:due,recId:'inv'});
    });
  });
  keys.forEach(k=>{
    const [yy,mm]=k.split('-').map(Number),dim=new Date(yy,mm,0).getDate();
    db.bills.forEach(b=>{if(billOcc(b,k)&&!billTx(b,k))E.push({id:'bl'+b.id+k,type:'out',amount:b.amount,cat:b.cat,desc:b.name,date:billDue(b,k),recId:'bill'})});
    db.rec.forEach(r=>{
      if(r.start>k)return;
      const date=k+'-'+pad2(Math.min(r.day,dim));
      if(date>hoje&&!db.skip.includes(r.id+'|'+k)&&!db.tx.some(x=>x.recId===r.id&&x.date.startsWith(k)))
        E.push({id:'rc'+r.id+k,type:r.type,amount:r.amount,cat:r.cat,desc:r.desc,date,recId:r.id});
    });
  });
  return E;
}
/* previsão: só no mês corrente, a partir do dia 3 */
function renderForecast(hoje){
  const now=new Date(),k=ym(now),dia=now.getDate();
  const ev=cashEvents([k]);
  if(ym(cur)!==k||dia<3||!ev.length){$('fc').hidden=true;return}
  const dim=new Date(now.getFullYear(),now.getMonth()+1,0).getDate(),resta=dim-dia;
  const tin=sum(ev,'in'),tout=sum(ev,'out'),aVencer=ev.filter(x=>x.type==='out'&&x.date>hoje).reduce((a,x)=>a+x.amount,0);
  const varMedia=varSpent(db.tx.filter(x=>x.date.startsWith(k)&&!x.card))/dia;   // ritmo dos gastos do dia a dia (compras no cartão caem na fatura seguinte)
  const f=tin-tout-varMedia*resta;
  $('fc').hidden=false;
  $('fc').innerHTML=`📈 Sobra prevista para o fim do mês: <b class="${f>=0?'in':'out'}">${brl0(f)}</b><small> · no ritmo atual${aVencer>0?`, já contando ${brl0(aVencer)} a vencer`:''}</small>`;
}
['remind','xsum'].forEach(id=>$(id).addEventListener('click',e=>{const b=e.target.closest('[data-go]');if(b)goView(b.dataset.go)}));

/* ---------- se o iPhone der zoom sem querer, volta ao normal sozinho ---------- */
(()=>{
  const vp=document.querySelector('meta[name=viewport]'),base='width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover';
  let t;
  const fix=()=>{
    const v=window.visualViewport;
    if(!v||v.scale<=1.02)return;
    vp.setAttribute('content','width=device-width, initial-scale=1, maximum-scale=1.0001, viewport-fit=cover');   // mexer no meta faz o Safari reaplicar a escala 1
    requestAnimationFrame(()=>setTimeout(()=>vp.setAttribute('content',base),60));
  };
  const soon=()=>{clearTimeout(t);t=setTimeout(fix,250)};
  if(window.visualViewport)visualViewport.addEventListener('resize',soon);
  document.addEventListener('focusout',soon);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)soon()});
  window.addEventListener('pageshow',soon);
  fix();
})();

/* ---------- deslizar uma linha: direita = principal, esquerda = secundária ---------- */
function swipeRows(container,rowSel,onRight,onLeft){
  let s=null,swallow=false;
  container.addEventListener('pointerdown',e=>{
    const row=e.target.closest(rowSel);if(!row||e.button>0||e.target.closest('button'))return;
    s={row,sw:row.parentElement,x:e.clientX,y:e.clientY,drag:false,dx:0,id:e.pointerId};
  });
  container.addEventListener('pointermove',e=>{
    if(!s)return;
    const dx=e.clientX-s.x,dy=e.clientY-s.y;
    if(!s.drag){
      if(Math.abs(dy)>10&&Math.abs(dy)>Math.abs(dx)){s=null;return}                         // rolagem vertical: não é gesto
      if(Math.abs(dx)>10&&Math.abs(dx)>Math.abs(dy)*1.5){s.drag=true;try{container.setPointerCapture(s.id)}catch{}s.sw.classList.add('on')}
    }
    if(!s.drag)return;
    s.dx=dx;s.row.style.transform=`translateX(${dx}px)`;
    s.sw.classList.toggle('r',dx>0);s.sw.classList.toggle('l',dx<0);
  });
  const end=()=>{
    if(!s)return;const w=s;s=null;if(!w.drag)return;
    swallow=true;setTimeout(()=>swallow=false,0);
    const go=w.dx>90?onRight:w.dx<-90?onLeft:null;
    w.row.style.transform='';
    if(go){w.sw.classList.remove('on','r','l');hap();setTimeout(()=>go(w.row),20)}   // depois do clique "engolido", para o botão ✕ responder
    else setTimeout(()=>w.sw.classList.remove('on','r','l'),360);
  };
  container.addEventListener('pointerup',end);container.addEventListener('pointercancel',end);
  container.addEventListener('click',e=>{if(swallow){e.stopPropagation();e.preventDefault()}},true);
}
swipeRows($('list'),'.item.tap',row=>enterEdit('tx',row.dataset.id),row=>{const d=row.querySelector('.del');d&&d.click()});
swipeRows($('blList'),'.bill',row=>toggleBill(row.dataset.b),row=>openBill(row.dataset.b));
$('list').addEventListener('click',e=>{if(e.target.closest('[data-act="novo"]')){appEl.scrollTo({top:0,behavior:'smooth'});setTimeout(()=>{$('amount').focus();$('amount').click()},350)}});

/* ---------- aparência: tema, cor de destaque e vibração ---------- */
const ACCENTS=[{id:'padrao',n:'Grafite',a:'#aab4c6',b:'#7d889c'},{id:'roxo',n:'Lavanda',a:'#b4a8d6',b:'#8d80b8'},{id:'laranja',n:'Areia',a:'#d4b896',b:'#b09572'},{id:'azul',n:'Névoa',a:'#9db8d9',b:'#738fb3'}];
function applyTheme(){
  const t=db.prefs.theme||'dark',acc=ACCENTS.find(a=>a.id===(db.prefs.accent||'padrao'))||ACCENTS[0];
  const light=t==='light'||(t==='auto'&&window.matchMedia&&matchMedia('(prefers-color-scheme: light)').matches);
  document.documentElement.classList.toggle('light',light);
  const st=document.documentElement.style;
  st.setProperty('--cyan',acc.a);st.setProperty('--brand',`linear-gradient(100deg,${acc.a} 0%,${acc.b} 100%)`);
  const m=document.querySelector('meta[name=theme-color]');if(m)m.setAttribute('content',light?'#f3f5f9':'#0D0E11');
}
function syncAppearance(){
  const t=db.prefs.theme||'dark',a=db.prefs.accent||'padrao';
  document.querySelectorAll('#thMode button').forEach(b=>b.classList.toggle('on',b.dataset.v===t));
  $('thAcc').innerHTML=ACCENTS.map(c=>`<button type="button" data-a="${c.id}" class="${c.id===a?'on':''}" aria-label="Cor ${c.n}" style="background:linear-gradient(135deg,${c.a},${c.b})"></button>`).join('');
  $('thHap').checked=db.prefs.hap!==false;
}
$('thMode').onclick=e=>{const b=e.target.closest('button[data-v]');if(!b)return;db.prefs.theme=b.dataset.v;save();applyTheme();syncAppearance()};
$('thAcc').onclick=e=>{const b=e.target.closest('button[data-a]');if(!b)return;db.prefs.accent=b.dataset.a;save();applyTheme();syncAppearance()};
$('thHap').onchange=()=>{db.prefs.hap=$('thHap').checked;save();if(db.prefs.hap)hap()};
$('stBtn').onclick=()=>{syncAppearance();openSh('stSheet')};
if(window.matchMedia)matchMedia('(prefers-color-scheme: light)').addEventListener&&matchMedia('(prefers-color-scheme: light)').addEventListener('change',()=>{if((db.prefs.theme||'dark')==='auto')applyTheme()});
applyTheme();

/* ---------- atalhos por endereço: ?novo=gasto | ?novo=ganho | ?aba=cartoes|contas|caixinha ---------- */
/* a página em si nunca rola (quem rola é o #app): se o iPhone empurrar a janela, volta ao lugar */
window.addEventListener('scroll',()=>{if(window.scrollY||window.scrollX)window.scrollTo(0,0)},{passive:true});
if(window.visualViewport){
  const back=()=>{const a=document.activeElement;if(!a||!/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)){if(visualViewport.offsetTop||visualViewport.offsetLeft)window.scrollTo(0,0)}};
  visualViewport.addEventListener('scroll',back);visualViewport.addEventListener('resize',back);
}
function runShortcut(){
  const q=new URLSearchParams(location.search),n=q.get('novo'),a=q.get('aba');
  const abas={carteira:'box',caixinha:'box',cartoes:'cards',contas:'bills'};
  if(a&&abas[a])goView(abas[a]);
  if(n==='gasto'||n==='ganho'){setType(n==='gasto'?'out':'in');setTimeout(()=>{appEl.scrollTo(0,0);$('amount').focus();$('amount').click()},400)}
}

genRec();setType('out');render();runShortcut();
if('serviceWorker' in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('sw.js').catch(()=>{});

/* ---------- saldo: o número "rola" até o novo valor, mostrando o que mudou ---------- */
(()=>{
  const el=$('tbal');if(!el||!window.MutationObserver||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const num=t=>{const m=t.replace(/\s|R\$|\u00a0/g,'').replace(/\./g,'').replace(',','.');const n=parseFloat(m);return isFinite(n)?n:null};
  let prev=null,raf=0,busy=false;
  new MutationObserver(()=>{
    if(busy)return;const txt=el.textContent,to=num(txt);
    if(to===null){prev=null;return}
    const from=prev;prev=to;
    if(from===null||Math.abs(to-from)<0.005)return;
    cancelAnimationFrame(raf);const t0=performance.now(),D=520;
    const step=now=>{
      const k=Math.min(1,(now-t0)/D),e=1-Math.pow(1-k,3);
      busy=true;el.textContent=k<1?brl(from+(to-from)*e):txt;busy=false;
      if(k<1)raf=requestAnimationFrame(step);
    };raf=requestAnimationFrame(step);
  }).observe(el,{childList:true,characterData:true,subtree:true});
})();

// tocar no saldo abre a Carteira (onde ficam as contas)
document.querySelector('.hero').addEventListener('click',e=>{if(e.target.closest('a,button,input'))return;document.querySelector('#tabbar button[data-v="box"]').click()});
document.querySelector('.hero').style.cursor='pointer';

/* ---------- botão de atualizar: no app da tela inicial não há botão do navegador ---------- */
$('rfBtn').onclick=async()=>{
  const b=$('rfBtn');if(b.classList.contains('spin'))return;b.classList.add('spin');
  try{
    if('serviceWorker' in navigator){const rs=await navigator.serviceWorker.getRegistrations();await Promise.all(rs.map(r=>r.unregister()))}
    if(window.caches){const ks=await caches.keys();await Promise.all(ks.map(k=>caches.delete(k)))}   // só o cache do app; seus lançamentos ficam intactos
  }catch(e){}
  setTimeout(()=>location.reload(),350);
};

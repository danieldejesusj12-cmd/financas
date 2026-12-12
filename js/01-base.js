// padrão: 4 categorias por seção (mais categorias: botão "Nova categoria" no editor)
const OUT={Alimentação:'🍽️',Moradia:'🏠',Transporte:'🚌',Lazer:'🎮'};
const IN={Salário:'💼',Extra:'💵',Investimentos:'📈',Outros:'🎁'};
// lista da versão anterior: só serve para não perder categorias que a pessoa já usou em lançamentos
const OLD_OUT={Alimentação:'🍽️',Moradia:'🏠',Transporte:'🚌',Saúde:'💊',Contas:'💡',Educação:'📚',Lazer:'🎮',Outros:'📦',Compras:'🛍️',Assinaturas:'📺',Viagem:'✈️'};
const OLD_IN={Salário:'💼',Extra:'💵',Investimentos:'📈',Outros:'🎁',Vendas:'🛒',Reembolso:'↩️'};
const OLD_ESS=['Alimentação','Moradia','Transporte','Saúde','Contas','Educação'];
const DEFAULTS={out:['Alimentação','Moradia','Transporte','Lazer'],in:['Salário','Extra','Investimentos','Outros']};
const ESSENCIAL=['Alimentação','Moradia','Transporte'];
/* categorias próprias: OUT/IN/ESSENCIAL são editados "no lugar" e salvos em db.catsOut/catsIn/ess */
const DEF_OUT={...OUT},DEF_IN={...IN},DEF_ESS=[...ESSENCIAL];
// quem nunca personalizou as categorias: fica com as 4 padrão + as categorias antigas que já aparecem em lançamentos
function migrateCats(){
  const usadas=t=>new Set([...db.tx,...db.rec].filter(x=>x.type===t).map(x=>x.cat));
  let mudou=false;
  if(!db.catsOut){
    const u=usadas('out'),m={...DEF_OUT};
    Object.keys(OLD_OUT).forEach(c=>{if(!(c in m)&&u.has(c))m[c]=OLD_OUT[c]});
    db.catsOut=m;mudou=true;
    if(!db.ess)db.ess=OLD_ESS.filter(c=>c in m);
  }
  if(!db.catsIn){
    const u=usadas('in'),m={...DEF_IN};
    Object.keys(OLD_IN).forEach(c=>{if(!(c in m)&&u.has(c))m[c]=OLD_IN[c]});
    db.catsIn=m;mudou=true;
  }
  if(mudou)localStorage.setItem(KEY,JSON.stringify(db));
}
function applyCats(){
  const put=(o,src)=>{Object.keys(o).forEach(k=>delete o[k]);Object.assign(o,src)};
  put(OUT,db.catsOut||DEF_OUT);put(IN,db.catsIn||DEF_IN);
  ESSENCIAL.length=0;ESSENCIAL.push(...(db.ess||DEF_ESS));
}
function saveCats(){db.catsOut={...OUT};db.catsIn={...IN};db.ess=[...ESSENCIAL];save()}
const KEY='financas-v1';
let db=JSON.parse(localStorage.getItem(KEY)||'null')||{tx:[],budgets:{}};
db.rec=db.rec||[];db.skip=db.skip||[];db.prefs=db.prefs||{};db.fixed=db.fixed||[];
db.since=db.since||Date.now();db.budgets=db.budgets||{};db.payBox=db.payBox||{};db.bills=db.bills||[];db.cards=db.cards||[];db.paid=db.paid||[];db.box=db.box||[];db.acct=db.acct||[];   // cartões, faturas pagas ('idCartao|AAAA-MM') e cofres
const CHDEF={mode:'day',period:'month',compare:false,limitLine:false,biggest:true,onlyVar:false};   // opções do gráfico
db.chart=Object.assign({},CHDEF,db.chart||{}); // fixed = categorias de gasto fixo (fora do limite diário); rec = regras recorrentes; skip = meses excluídos de propósito
migrateCats();applyCats();
let uid=0;const newId=()=>Date.now()+(uid++);

/* Cria os lançamentos dos meses que já chegaram, para cada regra recorrente */
function genRec(){
  const today=iso(new Date());let changed=false;
  db.rec.forEach(r=>{
    let [y,m]=r.start.split('-').map(Number);
    while(true){
      const k=y+'-'+String(m).padStart(2,'0');
      const date=k+'-'+String(Math.min(r.day,new Date(y,m,0).getDate())).padStart(2,'0');
      if(date>today)break;
      if(!db.tx.some(x=>x.recId===r.id&&x.date.startsWith(k))&&!db.skip.includes(r.id+'|'+k)){
        db.tx.push({id:newId(),type:r.type,desc:r.desc,amount:r.amount,cat:r.cat,date,recId:r.id,...(r.dest?{dest:r.dest}:{})});changed=true;
      }
      if(++m>12){m=1;y++}
    }
  });
  if(changed)localStorage.setItem(KEY,JSON.stringify(db));
}
let cur=new Date();cur.setDate(1);
let listAll=false;
let type='out',cat=null,dateMode='today',lastAdded=null,flashId=null,toastT;
let destMode='digital';   // 'cash' = Dinheiro (carteira) · 'digital' = conta bancária · 'none' = sem ligar a nenhuma conta
let editing=null; // {kind:'tx'|'rec', id, orig} quando estiver corrigindo um lançamento
const $=id=>document.getElementById(id);
const brl=n=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const save=()=>localStorage.setItem(KEY,JSON.stringify(db));
const ym=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0');
const iso=d=>ym(d)+'-'+String(d.getDate()).padStart(2,'0');
const esc=s=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const icon=(t,c)=>(t==='in'?IN:OUT)[c]||'📦';
const sum=(l,t)=>l.filter(x=>x.type===t).reduce((a,x)=>a+x.amount,0);
/* categoria "Diário": para o gasto do dia a dia (lanche, condução, café…). Entra primeiro nas 4 categorias do lançamento rápido, uma vez só */
function ensureDiario(){
  if(db.diarioCat1)return;
  if(!('Diário' in OUT)){const old={...OUT};Object.keys(OUT).forEach(k=>delete OUT[k]);OUT['Diário']='🛒';Object.assign(OUT,old);saveCats()}
  db.prefs.out=['Diário',...(db.prefs.out||DEFAULTS.out).filter(c=>c!=='Diário'&&c in OUT)].slice(0,4);
  db.diarioCat1=true;save();
}
ensureDiario();

/* ---------- lançamento ---------- */
function drawChips(){
  const m=type==='out'?OUT:IN;
  $('chips').innerHTML=chipList().map(c=>`<button type="button" class="chip${c===cat?' on':''}" data-c="${c}"><span>${m[c]}</span><em>${c}</em></button>`).join('');
  $('chips').querySelectorAll('.chip').forEach(b=>b.onclick=()=>{cat=b.dataset.c;$('err').textContent='';$('chips').classList.remove('invalid');closePad();drawChips()});
}
/* onde o dinheiro entra (ganho) ou de onde sai (gasto): Dinheiro (a carteira) ou Digital (a conta principal, escolhida na aba Carteira) */
const isCashAcc=a=>a.bank==='carteira';
const cashAcc=()=>db.acct.find(isCashAcc);
const digAccs=()=>db.acct.filter(a=>!isCashAcc(a));
const mainAcc=()=>{const d=digAccs();return d.find(a=>a.id===db.prefs.mainAcct)||d[0]||null};   // conta principal: recebe o "Digital"
let destOrig='';   // ao corrigir um lançamento, a conta que ele já tinha (para não trocar de conta sem querer)
function defaultDest(t){
  const m=db.prefs[t==='in'?'destModeIn':'destModeOut'];
  destMode=m==='cash'?'cash':'digital';destOrig='';
}
function setDestFrom(id){
  const a=id&&acById(id);destOrig=a?a.id:'';
  destMode=!a?'none':isCashAcc(a)?'cash':'digital';   // lançamento antigo, sem conta: nada marcado até você escolher
}
// devolve a conta de destino; se ainda não existir (primeiro uso), cria "Carteira" ou "Conta digital" com saldo zero
function resolveDest(){
  const mk=(name,bank,tp)=>{const a={id:'a'+newId(),name,bank,type:tp,hist:[{date:iso(new Date()),v:0,at:0}]};db.acct.push(a);return a.id};
  if(destMode==='none')return '';
  const o=destOrig&&acById(destOrig);
  if(o&&(isCashAcc(o)?'cash':'digital')===destMode)return o.id;
  if(destMode==='cash')return (cashAcc()||{}).id||mk('Carteira','carteira','Dinheiro em espécie');
  const m=mainAcc();return m?m.id:mk('Conta digital','outro','Conta digital');
}
function rememberDest(){if(destMode!=='none')db.prefs[type==='in'?'destModeIn':'destModeOut']=destMode}
function renderDest(){
  $('destLab').textContent=type==='in'?'Entrou em':'Saiu de';
  const opt=(m,ico,nome)=>`<button type="button" data-m="${m}" class="${destMode===m?'on':''}"><span>${ico} ${nome}</span></button>`;
  $('destChips').innerHTML=opt('cash','💵','Dinheiro')+opt('digital','🏦','Digital');
}
$('destChips').addEventListener('click',e=>{const b=e.target.closest('button[data-m]');if(!b)return;destMode=b.dataset.m;renderDest()});
function setType(t){
  type=t;cat=null;
  $('bOut').className=t==='out'?'on out':'';$('bIn').className=t==='in'?'on in':'';
  $('save').textContent=editing?'Salvar alterações':(t==='out'?'Salvar gasto':'Salvar ganho');
  const th=$('thumb');
  th.className='thumb '+t+(th.dataset.ready?' ready':'');
  if(th.dataset.ready){ // reinicia a animação de "gota" e a entrada das categorias
    th.classList.remove('go');void th.offsetWidth;th.classList.add('go');
    $('chips').classList.remove('swap');void $('chips').offsetWidth;$('chips').classList.add('swap');
  }
  th.dataset.ready='1';
  defaultDest(t);renderDest();
  drawChips();if(!matchMedia('(pointer:coarse)').matches)$('amount').focus({preventScroll:true});
}
$('bOut').onclick=()=>setType('out');$('bIn').onclick=()=>setType('in');

function setDate(m){
  dateMode=m;
  $('dToday').className=m==='today'?'on':'';$('dYest').className=m==='yest'?'on':'';$('dOther').className=m==='pick'?'on':'';
}
$('dToday').onclick=()=>setDate('today');
$('dYest').onclick=()=>setDate('yest');
// O campo de data fica invisível POR CIMA do botão 📅: o toque cai direto nele e o calendário nativo abre
// (no iPhone isso funciona; abrir por código num campo escondido não). No computador, o clique também chama showPicker().
$('dPick').addEventListener('click',()=>{try{$('dPick').showPicker&&$('dPick').showPicker()}catch{}});
// só vira "data escolhida" quando o usuário de fato escolhe uma data (se fechar o calendário, nada muda)
$('dPick').onchange=()=>{
  if(!$('dPick').value){setDate('today');$('dOther').textContent='📅';return}   // limpou a data: volta para Hoje
  $('dOther').textContent=$('dPick').value.slice(8)+'/'+$('dPick').value.slice(5,7);setDate('pick');
};
function chosenDate(){
  const d=new Date();
  if(dateMode==='yest')d.setDate(d.getDate()-1);
  if(dateMode==='pick'&&$('dPick').value)return $('dPick').value;
  return iso(d);
}
function parseAmount(s){
  s=s.trim().replace(/\s/g,'').replace('R$','');
  if(s.includes(','))s=s.replace(/\./g,'').replace(',','.');
  else if(/^\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');   // "30.000" = trinta mil
  const n=parseFloat(s);return isFinite(n)?Math.round(n*100)/100:NaN;
}
// separador de milhar enquanto digita: 30000 -> 30.000 (a vírgula decimal é mantida)
const groupInt=v=>{const [i,d]=v.split(',');return i.replace(/\B(?=(\d{3})+(?!\d))/g,'.')+(d!==undefined?','+d:'')};
// rola até o ponto com problema depois que o teclado terminar de fechar
const appEl=document.getElementById('app');
const focusProblem=el=>setTimeout(()=>el.scrollIntoView({block:'center',behavior:'smooth'}),340);
function submit(){
  const v=parseAmount($('amount').value);
  document.querySelectorAll('.invalid').forEach(e=>e.classList.remove('invalid'));
  if(!(v>0)){$('err').textContent='Digite um valor maior que zero.';$('amount').parentElement.classList.add('invalid');openPad();focusProblem($('amount').parentElement);return}
  if(!cat){$('err').textContent='Toque em uma categoria.';$('chips').classList.add('invalid');focusProblem($('chips'));return}
  if(editing){commitEdit(v);return}
  const label=type==='out'?'Gasto':'Ganho';
  const t={id:newId(),type,desc:$('desc').value.trim(),amount:v,cat,date:chosenDate()};
  const dd=resolveDest();if(dd)t.dest=dd;rememberDest();
  const aviso=type==='out'?limitNotice(t.date,v,cat,$('rep').checked):'';   // avisa se este gasto leva o mês perto ou além do limite
  if($('rep').checked){
    const r={id:'r'+newId(),type,desc:t.desc,amount:v,cat,day:+t.date.slice(8),start:t.date.slice(0,7),...(t.dest?{dest:t.dest}:{})};
    db.rec.push(r);t.recId=r.id;
  }
  db.tx.push(t);save();lastAdded=t.id;flashId=t.id;setTimeout(()=>{flashId=null},900);
  if($('rep').checked){$('rep').checked=false;repHint()}
  genRec();
  const d=new Date(t.date+'T00:00');cur=new Date(d.getFullYear(),d.getMonth(),1);
  $('amount').value='';$('desc').value='';cat=null;$('err').textContent='';
  setDate('today');$('dOther').textContent='📅';$('dPick').value='';
  if(type!=='out')setType('out');else drawChips();   // volta para Gasto, o mais comum (igual ao que acontece depois de editar)
  render();
  appEl.scrollTo({top:0,behavior:'smooth'}); // mostra o saldo atualizado
  ['tbal','tin','tout'].forEach(i=>{$(i).classList.remove('pop');void $(i).offsetWidth;$(i).classList.add('pop')});
  $('tundo').onclick=undoAdd;
  const da=t.dest&&acById(t.dest);
  toast(`${label} de ${brl(v)} salvo ✓${t.recId?' (repete todo mês)':''}${da?` · ${isCashAcc(da)?'Dinheiro':da.name}: ${brl0(acBal(da))}`:''}${aviso}`,true);
  $('amount').blur();closePad(); // fecha o teclado para o aviso "salvo" aparecer
}
/* ---------- corrigir um lançamento (ou uma recorrência) ---------- */
const fmtAmount=n=>groupInt((Number.isInteger(n)?String(n):n.toFixed(2)).replace('.',','));
// categorias mostradas: as 4 escolhidas; se a do lançamento editado não estiver entre elas, entra no lugar da última
function chipList(){
  const l=[...shown(type)];
  if(editing&&editing.orig.type===type&&!l.includes(editing.orig.cat))l[l.length-1]=editing.orig.cat;
  return l;
}
function resetForm(){
  $('amount').value='';$('desc').value='';cat=null;$('err').textContent='';
  $('rep').checked=false;repHint();
  setDate('today');$('dOther').textContent='📅';$('dPick').value='';
  document.querySelectorAll('.invalid').forEach(e=>e.classList.remove('invalid'));
}
function enterEdit(kind,id){
  const o=kind==='tx'?db.tx.find(x=>x.id==id):db.rec.find(x=>x.id===id);
  if(!o)return;
  closePad();
  editing={kind,id:o.id,orig:{...o}};
  setType(o.type);cat=o.cat;setDestFrom(o.dest);renderDest();   // setType zera a categoria; depois restauramos
  $('amount').value=fmtAmount(o.amount);
  $('desc').value=o.desc||'';
  if(kind==='tx'){
    const y=new Date();y.setDate(y.getDate()-1);
    if(o.date===iso(new Date()))setDate('today');
    else if(o.date===iso(y))setDate('yest');
    else{$('dPick').value=o.date;$('dOther').textContent=o.date.slice(8)+'/'+o.date.slice(5,7);setDate('pick')}
  }else{ // recorrência: só importa o dia do mês
    const n=new Date(),last=new Date(n.getFullYear(),n.getMonth()+1,0).getDate();
    const d=ym(n)+'-'+String(Math.min(o.day,last)).padStart(2,'0');
    $('dPick').value=d;$('dOther').textContent=String(o.day).padStart(2,'0')+'/'+d.slice(5,7);setDate('pick');
  }
  $('editTxt').textContent=kind==='rec'?'✎ Editando recorrência · vale para os próximos meses'
    :(o.recId?'✎ Editando lançamento · vale só para este mês':'✎ Editando lançamento');
  $('editBar').hidden=false;$('repRow').style.display='none';
  $('save').textContent='Salvar alterações';
  drawChips();render();
  appEl.scrollTo({top:0,behavior:'smooth'});
}
function exitEdit(){
  if(!editing)return;
  editing=null;
  $('editBar').hidden=true;$('repRow').style.display='';
  resetForm();setType('out');closePad();render();
}
$('editCancel').onclick=exitEdit;
function commitEdit(v){
  const e=editing,snap={tx:JSON.stringify(db.tx),skip:JSON.stringify(db.skip),rec:JSON.stringify(db.rec)};
  const desc=$('desc').value.trim();
  let msg='Lançamento atualizado ✓';
  if(e.kind==='tx'){
    const t=db.tx.find(x=>x.id==e.id);
    if(!t){exitEdit();return}
    const newDate=chosenDate(),oldKey=t.date.slice(0,7);
    Object.assign(t,{type,desc,amount:v,cat,date:newDate});
    {const dd=resolveDest();if(dd)t.dest=dd;else delete t.dest;rememberDest()}
    if(t.recId&&oldKey!==newDate.slice(0,7)){ // mudou de mês: vira um lançamento comum e o mês antigo não é recriado
      const sk=t.recId+'|'+oldKey;if(!db.skip.includes(sk))db.skip.push(sk);
      delete t.recId;msg='Atualizado ✓ (mudou de mês, deixou de ser o mensal)';
    }
    const d=new Date(newDate+'T00:00');cur=new Date(d.getFullYear(),d.getMonth(),1);
  }else{
    const r=db.rec.find(x=>x.id===e.id);
    if(!r){exitEdit();return}
    const day=+chosenDate().slice(8);
    Object.assign(r,{type,desc,amount:v,cat,day});
    {const dd=resolveDest();if(dd)r.dest=dd;else delete r.dest}
    const occ=db.tx.find(x=>x.recId===r.id&&x.date.startsWith(ym(new Date()))); // a ocorrência deste mês acompanha
    if(occ){Object.assign(occ,{type,desc,amount:v,cat});if(r.dest)occ.dest=r.dest;else delete occ.dest}
    msg='Recorrência atualizada ✓';
  }
  save();genRec();
  editing=null;$('editBar').hidden=true;$('repRow').style.display='';
  resetForm();setType('out');closePad();render();
  appEl.scrollTo({top:0,behavior:'smooth'});
  $('tundo').onclick=()=>{db.tx=JSON.parse(snap.tx);db.skip=JSON.parse(snap.skip);db.rec=JSON.parse(snap.rec);save();render();$('toast').classList.remove('show')};
  toast(msg,true);
  $('amount').blur();
}
function repHint(){
  const d=dateMode==='pick'&&$('dPick').value?$('dPick').value:null;
  const day=d?+d.slice(8):(dateMode==='yest'?new Date(Date.now()-864e5):new Date()).getDate();
  $('repHint').textContent=$('rep').checked?`Será lançado automaticamente todo dia ${day}.`:'Para contas fixas, como aluguel e salário.';
}
$('rep').onchange=repHint;
['dToday','dYest','dOther'].forEach(id=>$(id).addEventListener('click',repHint));
$('dPick').addEventListener('change',repHint);
$('save').onclick=submit;
$('amount').onkeydown=$('desc').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();submit()}};

/* resposta ao toque: vibra no Android; no iPhone usa o "clique" de um interruptor nativo */
let hapEl=null;
function hap(){
  if(db.prefs.hap===false)return;
  try{
    if(navigator.vibrate){navigator.vibrate(8);return}
    if(!hapEl){hapEl=document.createElement('label');hapEl.setAttribute('aria-hidden','true');hapEl.style.cssText='position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;opacity:.01;pointer-events:none';hapEl.innerHTML='<input type="checkbox" switch tabindex="-1">';document.body.appendChild(hapEl)}
    const prev=document.activeElement;
    hapEl.click();
    const now=document.activeElement;
    if(now!==prev){if(now&&now.blur&&now!==document.body)now.blur();if(prev&&prev!==document.body&&prev.focus)prev.focus({preventScroll:true})}   // o clique do interruptor não pode roubar o foco do campo
  }catch{}
}
const es=(emoji,title,sub,btn)=>`<div class="es"><div class="e">${emoji}</div><b>${title}</b><p>${sub}</p>${btn||''}</div>`;
function toast(msg,undo){
  hap();
  $('tmsg').textContent=msg;$('tundo').style.display=undo?'':'none';
  $('toast').classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>$('toast').classList.remove('show'),8000);
}
function undoAdd(){
  const t=db.tx.find(x=>x.id===lastAdded);
  if(t&&t.recId){ // desfazer um recorrente também remove a regra
    db.rec=db.rec.filter(r=>r.id!==t.recId);db.tx=db.tx.filter(x=>x.recId!==t.recId);
  }else db.tx=db.tx.filter(x=>x.id!==lastAdded);
  save();render();$('toast').classList.remove('show');
}

// toque (ou Enter) numa linha abre a edição; o ✕ continua só excluindo
const tapEdit=(kind,attr)=>e=>{
  if(e.target.closest('.del,.stop'))return;
  if(e.type==='keydown'&&e.key!=='Enter'&&e.key!==' ')return;
  const it=e.target.closest('.item.tap');if(!it)return;
  e.preventDefault();enterEdit(kind,it.dataset[attr]);
};
['click','keydown'].forEach(ev=>{$('list').addEventListener(ev,tapEdit('tx','id'));$('recList').addEventListener(ev,tapEdit('rec','rid'))});

$('prev').onclick=()=>{cur.setMonth(cur.getMonth()-1);pulseSel=null;render()};
$('next').onclick=()=>{cur.setMonth(cur.getMonth()+1);pulseSel=null;render()};

/* ---------- telas ---------- */
function render(){
  const key=ym(cur);
  $('mlabel').textContent=cur.toLocaleDateString('pt-BR',{month:'long',year:'numeric'});
  const list=db.tx.filter(x=>x.date.startsWith(key)).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
  const evM=cashEvents([key]);   // inclui faturas no dia do vencimento, contas a pagar e recorrências que ainda vão cair
  const tin=sum(evM,'in'),tout=sum(evM,'out'),bal=tin-tout;
  $('tin').textContent=brl(tin);$('tout').textContent=brl(tout);
  // sem nenhum ganho lançado o saldo é só "quanto já saiu": não pinta de vermelho nem alarma
  // o número grande é o saldo total das contas (o mês ainda pode mudar); o resultado do mês fica na linha de baixo
  // cada conta/cofre tem a opção "Contar no saldo total" (contas: ligada por padrão; cofres: desligada por padrão)
  const inT=db.acct.filter(a=>a.inTot!==false),inB=db.box.filter(b=>b.inTot===true);
  const nAc=inT.length+inB.length,totAc=inT.reduce((s,a)=>s+acBal(a),0)+inB.reduce((s,b)=>s+boxBal(b),0);
  $('tbal').textContent=brl(nAc?totAc:0);$('tbal').className='big '+(nAc&&totAc<0?'out':'');
  drawPulse();
  $('heromsg').textContent=!nAc?(db.acct.length||db.box.length?'Nenhuma conta ou cofre está marcado para contar no saldo total.':'Cadastre suas contas na aba Carteira para ver seu saldo total aqui.'):
    `Soma de ${nAc} ${inB.length?(nAc>1?'itens':'item'):(nAc>1?'contas':'conta')}`+(tin||tout?` · neste mês, até agora: ${bal<0?'faltam ':'sobram '}${brl0(Math.abs(bal))}`:'');

  const shownList=listAll?list:list.slice(0,5);
  $('list').innerHTML=list.length?shownList.map(x=>`<div class="sw"><div class="swbg"><span>✎ Editar</span><span>🗑 Excluir</span></div><div class="item tap${editing&&editing.kind==='tx'&&editing.id==x.id?' editing':''}${x.id===flashId?' new':''}" data-id="${x.id}" role="button" tabindex="0" aria-label="Editar ${esc(x.desc)||x.cat}"><div class="ic">${icon(x.type,x.cat)}</div>
    <div class="t"><div>${esc(x.desc)||x.cat}</div><div>${x.cat} · ${x.date.slice(8)}/${x.date.slice(5,7)}${x.recId?' <span class="badge">🔁 mensal</span>':''}${x.dest&&acById(x.dest)?` <span class="badge">${x.type==='in'?'→':'←'} ${esc(acById(x.dest).name)}</span>`:''}${x.card&&cardById(x.card)?` <span class="badge">💳 ${esc(cardById(x.card).name)}${x.inst?` ${x.inst.k}/${x.inst.n}`:''}</span>`:''}</div></div>
    <div class="val ${x.type}">${x.type==='out'?'−':'+'}${brl(x.amount)}</div>
    <button class="del" aria-label="Excluir" data-id="${x.id}">✕</button></div></div>`).join('')
    :es('🌱','Nenhum lançamento neste mês','Digite um valor e toque numa categoria para começar.','<button type="button" class="es-btn" data-act="novo">Lançar agora</button>');
  $('listMore').hidden=list.length<=5;$('listMore').textContent=listAll?'Mostrar menos':`Ver todos (${list.length})`;
  $('list').querySelectorAll('.del').forEach(b=>b.onclick=()=>{
    const t=db.tx.find(x=>x.id==b.dataset.id);
    const sk=t.recId?t.recId+'|'+t.date.slice(0,7):null;
    if(editing&&editing.kind==='tx'&&editing.id==t.id)exitEdit();   // excluiu o que estava editando
    db.tx=db.tx.filter(x=>x.id!=b.dataset.id);
    if(sk&&!db.skip.includes(sk))db.skip.push(sk); // não recriar este mês
    save();render();
    $('tundo').onclick=()=>{db.tx.push(t);db.skip=db.skip.filter(s=>s!==sk);save();render();$('toast').classList.remove('show')};
    toast(t.recId?'Excluído só deste mês (os outros meses continuam)':'Lançamento excluído',true);
  });

  $('recCard').hidden=!db.rec.length;
  $('recList').innerHTML=db.rec.map(r=>`<div class="item tap${editing&&editing.kind==='rec'&&editing.id===r.id?' editing':''}" data-rid="${r.id}" role="button" tabindex="0" aria-label="Editar recorrência ${esc(r.desc)||r.cat}"><div class="ic">${icon(r.type,r.cat)}</div>
    <div class="t"><div>${esc(r.desc)||r.cat}</div><div>${r.cat} · todo dia ${r.day}</div></div>
    <div class="val ${r.type}">${r.type==='out'?'−':'+'}${brl(r.amount)}</div>
    <button class="stop" aria-label="Parar de repetir" title="Parar de repetir" data-r="${r.id}">Parar</button></div>`).join('');
  document.querySelectorAll('.stop').forEach(b=>b.onclick=()=>{
    const r=db.rec.find(x=>x.id===b.dataset.r);
    if(editing&&editing.kind==='rec'&&editing.id===r.id)exitEdit();
    db.rec=db.rec.filter(x=>x.id!==r.id);save();render();
    $('tundo').onclick=()=>{db.rec.push(r);genRec();save();render();$('toast').classList.remove('show')};
    toast('Recorrência encerrada (o histórico fica)',true);
  });

  const outs=evM.filter(x=>x.type==='out');
  const rows=Object.keys(OUT).map(c=>({c,v:outs.filter(x=>x.cat===c).reduce((a,x)=>a+x.amount,0)})).filter(r=>r.v>0||db.budgets[r.c]>0).sort((a,b)=>b.v-a.v);
  $('cats').innerHTML=rows.length?rows.map(r=>{const p=tout?r.v/tout*100:0,bud=db.budgets[r.c]||0,q=bud?r.v/bud:0;
    return `<div class="crow"><div class="top"><span>${OUT[r.c]} ${r.c}</span><span><b>${brl(r.v)}</b>${bud?` de ${brl0(bud)}`:''} · ${bud?Math.round(q*100):p.toFixed(0)}%</span></div><div class="bar${bud?(q>1?' over':q>=.8?' warn':''):''}"><i style="width:${bud?Math.min(100,q*100):p}%"></i></div></div>`}).join('')
    +(rows.some(r=>r.v>0)?`<p class="hint">Sua maior despesa foi <b>${rows[0].c}</b>. Para definir um orçamento, use o ✎ da categoria em “Editar categorias”.</p>`:'')
    :'<div class="empty">Quando você lançar gastos, eles aparecem aqui por categoria.</div>';

  const ess=outs.filter(x=>ESSENCIAL.includes(x.cat)).reduce((a,x)=>a+x.amount,0);
  const des=tout-ess,sob=Math.max(0,bal);
  const item=(nome,v,alvo,max,cond,dica)=>{
    const p=tin?v/tin*100:0,st=!tin?'ok':cond(p)?'ok':(max?'bad':'warn');
    return `<div class="${st}"><div class="top"><span>${nome}</span><span>${tin?p.toFixed(0)+'%':'—'} <small class="hint">(${alvo})</small></span></div>
      <div class="bar"><i style="width:${Math.min(100,p)}%"></i></div><div class="msg">${tin?dica(p,st):'Lance um ganho para ver este indicador.'}</div></div>`};
  $('ruleSum').textContent=tin?`Essencial ${Math.round(ess/tin*100)}% · Desejos ${Math.round(des/tin*100)}% · Guardado ${Math.round(sob/tin*100)}%`:'Lance um ganho para ver';
  $('rule').innerHTML=
    item('Essencial',ess,'até 50%',true,p=>p<=50,(p,s)=>s==='ok'?'Dentro do limite.':'Acima de 50%: tente reduzir contas fixas.')+
    item('Desejos',des,'até 30%',true,p=>p<=30,(p,s)=>s==='ok'?'Dentro do limite.':'Acima de 30%: segure um pouco o lazer e os extras.')+
    item('Guardado',sob,'pelo menos 20%',false,p=>p>=20,(p,s)=>s==='ok'?'Muito bem, continue assim!':'Abaixo de 20%: tente separar um valor assim que receber.');
  renderCards();renderBox();renderBills();renderExtras();
}

/* ---------- dados ---------- */
function download(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;a.click()}
$('exp').onclick=()=>{
  const rows=[['Data','Tipo','Nota','Categoria','Valor']].concat(
    [...db.tx].sort((a,b)=>a.date.localeCompare(b.date)).map(x=>[x.date,x.type==='in'?'Ganho':'Gasto','"'+x.desc.replace(/"/g,'""')+'"',x.cat,x.amount.toFixed(2).replace('.',',')]));
  download('financas.csv','﻿'+rows.map(r=>r.join(';')).join('\n'),'text/csv');
};
/* backup: no iPhone abre a folha de compartilhar (dá para salvar em Arquivos/iCloud); onde não houver, baixa o arquivo */
async function doBackup(){
  const prev=db.lastBackup,prevN=db.lastBackupN;db.lastBackup=Date.now();db.lastBackupN=db.tx.length;
  const text=JSON.stringify(db),name='tapago-backup-'+iso(new Date())+'.json';
  try{
    const file=new File([text],name,{type:'application/json'});
    if(navigator.canShare&&navigator.canShare({files:[file]}))await navigator.share({files:[file],title:'Backup do TáPago'});
    else download(name,text,'application/json');
    save();render();toast('Backup salvo ✓',false);
  }catch(e){
    db.lastBackup=prev;db.lastBackupN=prevN;   // fechou a folha sem salvar: continua sem backup
    if(e&&e.name!=='AbortError')toast('Não consegui salvar o backup',false);
  }
}
$('bak').onclick=doBackup;
$('imp').onclick=()=>$('file').click();
$('file').onchange=e=>{
  const f=e.target.files[0];if(!f)return;
  f.text().then(t=>{try{const d=JSON.parse(t);if(!Array.isArray(d.tx))throw 0;
    if(confirm('Isto substituirá os dados atuais. Continuar?')){db={tx:d.tx,budgets:d.budgets||{},rec:d.rec||[],skip:d.skip||[],prefs:d.prefs||{},catsOut:d.catsOut,catsIn:d.catsIn,ess:d.ess,limit:d.limit||0,fixed:d.fixed||[],chart:Object.assign({},CHDEF,d.chart||{}),cards:d.cards||[],paid:d.paid||[],box:d.box||[],bills:d.bills||[],cardCat1:d.cardCat1,since:d.since||Date.now(),lastBackup:Date.now(),lastBackupN:(d.tx||[]).length,payBox:d.payBox||{},acct:d.acct||[]};migrateCats();applyCats();ensureDiario();genRec();save();drawChips();render();}
  }catch{alert('Arquivo inválido.')}});
};


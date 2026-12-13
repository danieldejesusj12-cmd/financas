/* =========================================================
   Abas: Início · Carteira · Cartões · Contas
   ========================================================= */
const dateIso=(y,m,d)=>y+'-'+pad2(m+1)+'-'+pad2(Math.min(d,new Date(y,m+1,0).getDate()));
const addMonthsIso=(s,k)=>{const t=new Date(+s.slice(0,4),+s.slice(5,7)-1+k,1);return dateIso(t.getFullYear(),t.getMonth(),+s.slice(8))};
const dm=s=>s.slice(8)+'/'+s.slice(5,7);
const monthName=(y,m)=>cap(new Date(y,m,1).toLocaleDateString('pt-BR',{month:'long'}));
const keyName=k=>monthName(+k.slice(0,4),+k.slice(5)-1);
const curKey=()=>cur.getFullYear()+'-'+pad2(cur.getMonth()+1);
const SHEETS=['acSheet','trSheet','sheet','limSheet','chSheet','pgSheet','sbSheet','cySheet','blSheet','srSheet','yrSheet','hpSheet','stSheet','dtSheet','cdSheet','pcSheet','bxSheet','mvSheet'];
const openSh=id=>{$(id).hidden=false;document.body.style.overflow='hidden'};
const closeSh=id=>{$(id).hidden=true;if(SHEETS.every(x=>$(x).hidden))document.body.style.overflow=''};
['cd','pc','bx','mv','dt','hp','st','bl','sr','yr','cy','pg','sb','tr','ac'].forEach(p=>{$(p+'Bg').onclick=()=>closeSh(p+'Sheet')});
document.addEventListener('keydown',e=>{if(e.key==='Escape')['acSheet','trSheet','pgSheet','sbSheet','cySheet','blSheet','srSheet','yrSheet','hpSheet','stSheet','dtSheet','cdSheet','pcSheet','bxSheet','mvSheet'].forEach(id=>{if(!$(id).hidden)closeSh(id)})});

/* ---------- barra de abas ---------- */
let view='home';
function goView(v){
  view=v;
  [['home','Home'],['cards','Cards'],['bills','Bills'],['box','Box']].forEach(([k,n])=>{$('view'+n).hidden=k!==v});
  document.querySelectorAll('#tabbar button').forEach(b=>b.classList.toggle('on',b.dataset.v===v));
  moveTabThumb(v,true);
  const ve=document.getElementById('view'+{home:'Home',cards:'Cards',bills:'Bills',box:'Box'}[v]);ve.classList.remove('enter');void ve.offsetWidth;ve.classList.add('enter');   // entrada suave da tela
  document.querySelector('.month').style.visibility=v==='box'?'hidden':'';   // a carteira não depende do mês
  if(v!=='home')closePad();
  appEl.scrollTo(0,0);
  render();
}
$('tabbar').onclick=e=>{const b=e.target.closest('button[data-v]');if(b)goView(b.dataset.v)};

/* =========================================================
   CARTÕES DE CRÉDITO
   Cada compra vira um gasto comum (com o selo 💳), uma linha por parcela, no mês da parcela.
   A fatura de um mês é identificada pelo mês de VENCIMENTO.
   ========================================================= */
const BANKS=[
 {id:'nubank',n:'Nubank',a:'#8A05BE',b:'#5B0A8C',f:'#fff'},
 {id:'itau',n:'Itaú',a:'#EC7000',b:'#C45500',f:'#fff'},
 {id:'bradesco',n:'Bradesco',a:'#CC092F',b:'#8F0A22',f:'#fff'},
 {id:'santander',n:'Santander',a:'#EC0000',b:'#A80000',f:'#fff'},
 {id:'bb',n:'Banco do Brasil',a:'#FAE128',b:'#E0B800',f:'#0B2A6B'},
 {id:'caixa',n:'Caixa',a:'#0070AF',b:'#00518A',f:'#fff'},
 {id:'inter',n:'Inter',a:'#FF7A00',b:'#D45F00',f:'#fff'},
 {id:'c6',n:'C6 Bank',a:'#3A3A3A',b:'#111',f:'#fff'},
 {id:'btg',n:'BTG Pactual',a:'#0A2E7A',b:'#001E62',f:'#fff'},
 {id:'xp',n:'XP',a:'#2B2B2B',b:'#000',f:'#F5C518'},
 {id:'picpay',n:'PicPay',a:'#21C25E',b:'#11A04A',f:'#fff'},
 {id:'mercadopago',n:'Mercado Pago',a:'#00A9EC',b:'#0079B8',f:'#fff'},
 {id:'next',n:'Next',a:'#00FF5F',b:'#00C94B',f:'#04230F'},
 {id:'will',n:'Will Bank',a:'#FFD500',b:'#E5B800',f:'#222'},
 {id:'pagbank',n:'PagBank',a:'#41B146',b:'#2E8C33',f:'#fff'},
 {id:'sicredi',n:'Sicredi',a:'#4DA624',b:'#2F7A12',f:'#fff'},
 {id:'sicoob',n:'Sicoob',a:'#00A09A',b:'#003641',f:'#fff'},
 {id:'banrisul',n:'Banrisul',a:'#0A5AA8',b:'#04396F',f:'#fff'},
 {id:'original',n:'Original',a:'#1FB871',b:'#0E8B52',f:'#fff'},
 {id:'outro',n:'Outro',a:null}
];
const bankOf=id=>BANKS.find(b=>b.id===id&&b.a);
const cardById=id=>db.cards.find(c=>c.id===id);
const isPaid=(c,key)=>db.paid.includes(c.id+'|'+key);
// em qual fatura (mês de vencimento) cai uma compra feita em "date"
function invKeyFor(c,date){
  const y=+date.slice(0,4),m=+date.slice(5,7)-1,d=+date.slice(8);
  const cm=d<=c.close?new Date(y,m,1):new Date(y,m+1,1);                       // mês em que a fatura fecha
  const dmo=c.due>c.close?cm:new Date(cm.getFullYear(),cm.getMonth()+1,1);     // mês em que vence
  return dmo.getFullYear()+'-'+pad2(dmo.getMonth()+1);
}
const dueOf=(c,key)=>dateIso(+key.slice(0,4),+key.slice(5)-1,c.due);
function closeOf(c,key){
  const y=+key.slice(0,4),m=+key.slice(5)-1,cm=c.due>c.close?new Date(y,m,1):new Date(y,m-1,1);
  return dateIso(cm.getFullYear(),cm.getMonth(),c.close);
}
function cardInfo(c,key,hoje){
  const items=db.tx.filter(x=>x.card===c.id&&invKeyFor(c,x.date)===key).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
  const carry=(c.carry||[]).filter(x=>x.key===key);   // valores que já estavam na fatura antes de usar o app (não entram nos gastos do mês)
  const val=items.reduce((a,x)=>a+x.amount,0)+carry.reduce((a,x)=>a+x.amount,0),due=dueOf(c,key),close=closeOf(c,key),paid=isPaid(c,key);
  const st=paid?['paga','Paga ✓']:val===0&&hoje>close?['zero','Sem fatura']:hoje>due?['vencida','Vencida']:hoje>close?['fechada','Fechada']:['aberta','Aberta'];
  const usado=db.tx.filter(x=>x.card===c.id&&!isPaid(c,invKeyFor(c,x.date))).reduce((a,x)=>a+x.amount,0)   // tudo que ainda não foi pago, inclusive parcelas futuras
    +(c.carry||[]).filter(x=>!isPaid(c,x.key)).reduce((a,x)=>a+x.amount,0);
  return {items,carry,val,due,close,paid,st,usado,pct:c.limit>0?usado/c.limit*100:0};
}
let dtId=null;
function openDetail(id){dtId=id;renderDetail();openSh('dtSheet')}
function renderDetail(){
  const c=cardById(dtId);if(!c){if(!$('dtSheet').hidden)closeSh('dtSheet');return}
  const key=curKey(),I=cardInfo(c,key,iso(new Date()));
  const lim=c.limit>0?`<div class="bar${I.pct>=100?' over':I.pct>=80?' warn':''}"><i style="width:${Math.min(100,I.pct)}%"></i></div>
    <div class="cd-lim">Limite ${brl0(c.limit)} · usado ${brl0(I.usado)} · disponível <b class="${c.limit-I.usado<0?'out':''}">${brl0(c.limit-I.usado)}</b></div>`:'<div class="cd-lim">Sem limite cadastrado. Toque em “Editar cartão” para informar.</div>';
  $('dtBody').innerHTML=`<div class="cd-card">
    <div class="cd-head"><h2 style="margin:0">${esc(c.name)}</h2><span class="st ${I.st[0]}">${I.st[1]}</span></div>
    <small class="cd-lab">Fatura de ${keyName(key)}</small>
    <div class="cd-val">${brl(I.val)}</div>
    <div class="cd-meta"><span>Fecha ${dm(I.close)}</span><span>Vence ${dm(I.due)}</span></div>
    ${lim}
    <div class="cd-actions"><button type="button" data-buy="${c.id}">＋ Nova compra</button><button type="button" class="sec" data-pay="${c.id}"${I.val===0&&!I.paid?' disabled':''}>${I.paid?'Desfazer pagamento':'Marcar como paga'}</button></div>
    <div class="cd-items"><div class="cd-sub">Compras da fatura (${I.items.length+I.carry.length})</div>
      ${I.items.length||I.carry.length?`<ul>${I.carry.map(x=>`<li><div class="t"><div>${esc(x.note)||'Saldo anterior'}</div><div>Já estava na fatura · não entra nos gastos do mês</div></div><span class="out">−${brl(x.amount)}</span><button type="button" class="del" data-cydel="${x.id}" aria-label="Excluir valor">✕</button></li>`).join('')}${I.items.map(x=>`<li><div class="t"><div>${esc(x.desc)||x.cat}</div><div>${x.cat} · ${dm(x.date)}${x.inst?` · parcela ${x.inst.k}/${x.inst.n}`:''}</div></div><span class="out">−${brl(x.amount)}</span><button type="button" class="del" data-del="${x.grp||''}" data-id="${x.id}" aria-label="Excluir compra">✕</button></li>`).join('')}</ul>`:'<div class="empty">Nenhuma compra nesta fatura.</div>'}
    </div>
    <button type="button" class="cf-del" data-carry="${c.id}" style="color:var(--cyan)">＋ Valor que já estava na fatura</button>
    <button type="button" class="cf-del" data-edit="${c.id}" style="color:var(--tx)">✎ Editar cartão</button>
  </div>`;
}
$('dtBody').addEventListener('click',e=>{
  const t=e.target;let b;
  if(b=t.closest('[data-edit]')){closeSh('dtSheet');openCard(b.dataset.edit)}
  else if(b=t.closest('[data-buy]')){closeSh('dtSheet');openPurchase(b.dataset.buy)}
  else if(b=t.closest('[data-pay]'))togglePaid(b.dataset.pay);
  else if(b=t.closest('[data-cydel]'))delCarry(dtId,b.dataset.cydel);
  else if(b=t.closest('[data-carry]'))openCarry(b.dataset.carry);
  else if(b=t.closest('[data-del]'))delPurchase(b.dataset.del,b.dataset.id);
});
function delCarry(cid,id){
  const c=cardById(cid),x=(c.carry||[]).find(y=>y.id===id);if(!x)return;
  c.carry=c.carry.filter(y=>y!==x);save();render();
  $('tundo').onclick=()=>{c.carry.push(x);save();render();$('toast').classList.remove('show')};
  toast('Valor removido da fatura',true);
}
/* ---- valor que já estava na fatura (compras de antes de usar o app) ---- */
let cyCard=null;
function openCarry(cid){
  cyCard=cid;const c=cardById(cid),base=invKeyFor(c,iso(new Date()));
  $('cyKey').innerHTML=Array.from({length:7},(_,k)=>{const d=new Date(+base.slice(0,4),+base.slice(5)-1+k,1),key=d.getFullYear()+'-'+pad2(d.getMonth()+1);return `<option value="${key}">${keyName(key)}${k===0?' (fatura atual)':''}</option>`}).join('');
  $('cyKey').value=base;$('cyAmount').value='';$('cyNote').value='';$('cyMsg').textContent='';
  closeSh('dtSheet');openSh('cySheet');setTimeout(()=>$('cyAmount').focus(),80);
}
$('cySave').onclick=()=>{
  const c=cardById(cyCard),v=parseAmount($('cyAmount').value);
  if(!(v>0)){$('cyMsg').textContent='Digite o valor que já está na fatura.';return}
  (c.carry=c.carry||[]).push({id:'y'+newId(),key:$('cyKey').value,amount:v,note:$('cyNote').value.trim()});
  save();closeSh('cySheet');render();openDetail(c.id);toast(`${brl(v)} somado à fatura de ${keyName($('cyKey').value)} ✓`,false);
};
const cdOpen=new Set();
const CARD_CAT='Cartão';
/* a categoria "Cartão" existe sozinha; compras de cartão antigas, feitas em outras categorias, são corrigidas uma vez */
function ensureCardCat(){
  if(!db.cards.length&&!db.tx.some(x=>x.card))return;
  let ch=false;
  if(!(CARD_CAT in OUT)){OUT[CARD_CAT]='💳';saveCats();ch=true}
  if(!db.cardCat1){db.tx.forEach(x=>{if(x.card&&x.cat!==CARD_CAT){x.cat=CARD_CAT;ch=true}});db.cardCat1=true;ch=true}
  if(ch)save();
}
function renderCards(){
  ensureCardCat();
  const key=curKey(),hoje=iso(new Date());
  let aPagar=0,pagas=0;
  $('cdList').innerHTML=db.cards.length?db.cards.map(c=>{
    const I=cardInfo(c,key,hoje);
    if(I.paid)pagas+=I.val;else aPagar+=I.val;
    const bk=bankOf(c.bank),bs=bk?`background:linear-gradient(135deg,${bk.a},${bk.b});color:${bk.f}`:'';
    return `<section class="cd-card" data-c="${c.id}">
      <div class="wcard${bk?' bk':''}" style="${bs}" data-info="${c.id}" role="button" tabindex="0" aria-label="Ver detalhes de ${esc(c.name)}">
        <div class="w-top"><b>${esc(c.name)}</b><span class="w-btns"><button type="button" data-buy="${c.id}" aria-label="Nova compra" title="Nova compra">＋</button><button type="button" data-info="${c.id}" aria-label="Ver detalhes" title="Ver detalhes">ⓘ</button></span></div>
        <div class="w-chip" aria-hidden="true"></div>
        <div class="w-foot">
          <div class="w-bot">
            <div><small>Fatura de ${keyName(key)}</small><div class="w-val">${brl(I.val)}</div><div class="w-dates">Vence ${dm(I.due)}${c.limit>0?` · Disponível ${brl0(c.limit-I.usado)}`:''}</div></div>
            <span class="st ${I.st[0]}">${I.st[1]}</span>
          </div>
          ${c.limit>0?`<div class="w-bar"><i style="width:${Math.min(100,I.pct)}%"></i></div>`:''}
        </div>
      </div>
    </section>`}).join(''):es('💳','Nenhum cartão ainda','Cadastre seu cartão para acompanhar a fatura, o vencimento e o limite.','');
  if(dtId&&!$('dtSheet').hidden)renderDetail();
  $('cdSum').hidden=!db.cards.length;
  $('cdSum').innerHTML=`<small>Faturas de ${keyName(key)}</small><div class="big2">${brl(aPagar)}</div><div class="hint">a pagar${pagas>0?` · ${brl0(pagas)} já pago`:''}</div>`;
}
$('cdList').addEventListener('click',e=>{
  const t=e.target;
  let b;
  if(b=t.closest('[data-buy]'))openPurchase(b.dataset.buy);
  else if(b=t.closest('[data-info]'))openDetail(b.dataset.info);
});
$('cdList').addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('.wcard')){e.preventDefault();openDetail(e.target.dataset.info)}});
$('cdList').addEventListener('toggle',e=>{const d=e.target;if(d.dataset&&d.dataset.d){d.open?cdOpen.add(d.dataset.d):cdOpen.delete(d.dataset.d)}},true);

function togglePaid(cid){
  const c=cardById(cid),key=curKey(),k=c.id+'|'+key,was=db.paid.includes(k);
  if(!was){
    const val=cardInfo(c,key,iso(new Date())).val;
    if((db.box.some(b=>boxBal(b)>0)||db.acct.length)&&val>0){openPay(c,key,val);return}   // tem cofre ou conta: pergunta de onde sai o dinheiro
    return finishPay(c,key,val,'');
  }
  const pb=db.payBox[k],box=pb&&pb.b&&boxById(pb.b),mv=box&&box.movs.find(m=>m.id===pb.m);
  const ac=pb&&pb.a&&acById(pb.a),aj=ac&&(ac.adj||[]).find(j=>j.id===pb.j);
  db.paid=db.paid.filter(x=>x!==k);
  if(mv)box.movs=box.movs.filter(m=>m!==mv);
  if(aj)ac.adj=ac.adj.filter(j=>j!==aj);
  delete db.payBox[k];save();render();
  $('tundo').onclick=()=>{db.paid.push(k);if(mv)box.movs.push(mv);if(aj)ac.adj.push(aj);if(pb)db.payBox[k]=pb;save();render();$('toast').classList.remove('show')};
  toast(mv?`Pagamento desfeito · ${brl0(mv.amount)} voltaram para ${box.name}`:aj?`Pagamento desfeito · ${brl0(-aj.delta)} voltaram para ${ac.name}`:'Pagamento desfeito',true);
}
function finishPay(c,key,val,src){
  const k=c.id+'|'+key,isAc=src.startsWith('a:'),box=src&&!isAc&&boxById(src),ac=isAc&&acById(src.slice(2));let mv=null,aj=null;
  db.paid.push(k);
  if(box){mv={id:newId(),type:'wd',amount:val,date:iso(new Date()),note:'Fatura '+c.name};box.movs.push(mv);db.payBox[k]={b:box.id,m:mv.id}}
  if(ac){aj={id:newId(),at:Date.now(),delta:-val,note:'Fatura '+c.name};(ac.adj=ac.adj||[]).push(aj);db.payBox[k]={a:ac.id,j:aj.id}}   // o saldo da conta cai pelo valor da fatura
  save();render();
  $('tundo').onclick=()=>{db.paid=db.paid.filter(x=>x!==k);if(mv)box.movs=box.movs.filter(m=>m!==mv);if(aj)ac.adj=ac.adj.filter(j=>j!==aj);delete db.payBox[k];save();render();$('toast').classList.remove('show')};
  toast(`Fatura de ${keyName(key)} paga ✓${box?` · ${brl0(val)} saíram de ${box.name}`:ac?` · ${brl0(val)} saíram de ${ac.name}`:''}`,true);
}
/* ---- de onde saiu o dinheiro da fatura ---- */
let pgCtx=null;
function openPay(c,key,val){
  pgCtx={c,key,val};
  $('pgInfo').innerHTML=`Fatura <b>${esc(c.name)}</b> de ${keyName(key)}: <b>${brl(val)}</b>`;
  $('pgFrom').innerHTML='<option value="">Paguei de outro lugar (sem descontar de nada)</option>'
    +db.acct.map(a=>`<option value="a:${a.id}">${a.bank==='carteira'?'💵':'🏦'} ${esc(a.name)} · saldo ${brl0(acBal(a))}</option>`).join('')
    +db.box.map(b=>{const ok=boxBal(b)+0.005>=val;return `<option value="${b.id}"${ok?'':' disabled'}>${b.emoji} Cofre ${esc(b.name)} · saldo ${brl0(boxBal(b))}${ok?'':' (insuficiente)'}</option>`}).join('');
  $('pgFrom').value='';closeSh('dtSheet');openSh('pgSheet');
}
$('pgOk').onclick=()=>{const x=pgCtx;closeSh('pgSheet');finishPay(x.c,x.key,x.val,$('pgFrom').value)};
function delPurchase(grp,id){
  const rows=grp?db.tx.filter(x=>x.grp===grp):db.tx.filter(x=>String(x.id)===String(id));
  if(!rows.length)return;
  const ids=new Set(rows.map(x=>x.id));
  db.tx=db.tx.filter(x=>!ids.has(x.id));save();render();
  $('tundo').onclick=()=>{db.tx.push(...rows);save();render();$('toast').classList.remove('show')};
  toast(rows.length>1?`Compra parcelada excluída (${rows.length} parcelas)`:'Compra excluída',true);
}

/* ---- cadastro do cartão ---- */
let cdEditing=null,cdArm=false,cdBank='outro';
function drawBanks(){
  $('cdBanks').innerHTML=BANKS.map(b=>`<button type="button" data-b="${b.id}" class="${b.id===cdBank?'on':''}"><i style="background:${b.a?`linear-gradient(135deg,${b.a},${b.b})`:'transparent'}"></i><span>${b.n}</span></button>`).join('');
}
$('cdBanks').onclick=e=>{
  const b=e.target.closest('button[data-b]');if(!b)return;
  const old=BANKS.find(x=>x.id===cdBank),nw=BANKS.find(x=>x.id===b.dataset.b);
  const nm=$('cdName').value.trim();
  if(nw.a&&(!nm||(old&&nm===old.n)))$('cdName').value=nw.n;   // sugere o nome do banco, sem apagar um nome que o usuário digitou
  cdBank=nw.id;drawBanks();
};
function openCard(id){
  cdEditing=id||null;cdArm=false;const c=id?cardById(id):null;cdBank=c&&c.bank||'outro';drawBanks();
  $('cdT').textContent=c?'Editar cartão':'Novo cartão';
  $('cdName').value=c?c.name:'';$('cdClose').value=c?c.close:'';$('cdDue').value=c?c.due:'';
  $('cdLimit').value=c&&c.limit?groupInt(Number.isInteger(c.limit)?String(c.limit):c.limit.toFixed(2).replace('.',',')):'';
  $('cdCarry').value='';$('cdCarryRow').hidden=!!c;
  $('cdMsg').textContent='';$('cdDel').hidden=!c;$('cdDel').textContent='Excluir cartão';
  openSh('cdSheet');if(!c)setTimeout(()=>$('cdName').focus(),60);
}
$('cdAdd').onclick=()=>openCard(null);
$('cdSave').onclick=()=>{
  const name=$('cdName').value.trim().replace(/\s+/g,' '),close=parseInt($('cdClose').value,10),due=parseInt($('cdDue').value,10),limit=parseAmount($('cdLimit').value)||0;
  const bad=!name?'Dê um nome ao cartão.':/["<>&\\]/.test(name)?'Não use os caracteres " < > & \\'
    :!(close>=1&&close<=31)?'O dia do fechamento vai de 1 a 31.':!(due>=1&&due<=31)?'O dia do vencimento vai de 1 a 31.':'';
  if(bad){$('cdMsg').textContent=bad;return}
  const novo=!cdEditing;
  if(cdEditing)Object.assign(cardById(cdEditing),{name,close,due,limit,bank:cdBank});
  else{
    const nc={id:'c'+newId(),name,close,due,limit,bank:cdBank},cv=parseAmount($('cdCarry').value)||0;
    if(cv>0)nc.carry=[{id:'y'+newId(),key:invKeyFor(nc,iso(new Date())),amount:cv,note:'Fatura em aberto'}];   // entra na fatura e no limite, mas não nos gastos do mês
    db.cards.push(nc);
  }
  save();closeSh('cdSheet');render();
  toast(novo?'Cartão adicionado ✓':'Cartão atualizado ✓',false);
};
$('cdDel').onclick=()=>{
  const c=cardById(cdEditing);if(!c)return;
  const n=db.tx.filter(x=>x.card===c.id).length;
  if(!cdArm){cdArm=true;$('cdDel').textContent=n?`Toque de novo: ${n} compra(s) viram gastos comuns`:'Toque de novo para excluir';return}
  db.tx.forEach(x=>{if(x.card===c.id){delete x.card;delete x.inst;delete x.grp}});    // as compras continuam, só deixam de ser do cartão
  db.cards=db.cards.filter(x=>x.id!==c.id);db.paid=db.paid.filter(k=>!k.startsWith(c.id+'|'));
  save();closeSh('cdSheet');render();toast('Cartão excluído',false);
};

/* ---- nova compra no cartão (à vista ou parcelada) ---- */
$('pcInst').innerHTML=Array.from({length:12},(_,i)=>`<option value="${i+1}">${i+1}x${i?'':' · à vista'}</option>`).join('');
function updPc(){
  const v=parseAmount($('pcAmount').value),n=+$('pcInst').value,c=cardById($('pcCard').value),d=$('pcDate').value;
  if(!(v>0)||!c||!d){$('pcPrev').textContent='';return}
  const keys=Array.from({length:n},(_,k)=>invKeyFor(c,addMonthsIso(d,k)));
  $('pcPrev').textContent=n>1
    ?`${n}x de ${brl(Math.round(v/n*100)/100)} · faturas de ${keys.slice(0,3).map(keyName).join(', ')}${n>3?'…':''}`
    :`Cai na fatura de ${keyName(keys[0])} (vence ${dm(dueOf(c,keys[0]))})`;
}
['pcAmount','pcDate'].forEach(id=>$(id).addEventListener('input',updPc));
['pcInst','pcCard'].forEach(id=>$(id).addEventListener('change',updPc));
function openPurchase(cid){
  if(!db.cards.length){toast('Adicione um cartão primeiro',false);return}
  $('pcCard').innerHTML=db.cards.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('');
  $('pcCard').value=cid||db.cards[0].id;$('pcCardRow').hidden=db.cards.length<2;
  $('pcAmount').value='';$('pcDesc').value='';$('pcDate').value=iso(new Date());$('pcInst').value='1';$('pcMsg').textContent='';
  updPc();openSh('pcSheet');setTimeout(()=>$('pcAmount').focus(),60);
}
$('pcSave').onclick=()=>{
  const c=cardById($('pcCard').value),total=parseAmount($('pcAmount').value),n=+$('pcInst').value,date=$('pcDate').value,desc=$('pcDesc').value.trim(),cat=CARD_CAT;   // compra no cartão sempre cai na categoria Cartão
  if(!c){$('pcMsg').textContent='Escolha um cartão.';return}
  if(!(total>0)){$('pcMsg').textContent='Digite o valor da compra.';return}
  if(!date){$('pcMsg').textContent='Escolha a data da compra.';return}
  const grp='g'+newId(),part=Math.round(total/n*100)/100;let soma=0;
  const rows=[];
  for(let k=0;k<n;k++){
    const v=k<n-1?part:Math.round((total-soma)*100)/100;soma+=v;            // a última parcela leva a diferença dos centavos
    rows.push({id:newId(),type:'out',desc,amount:v,cat,date:addMonthsIso(date,k),card:c.id,grp,...(n>1?{inst:{k:k+1,n}}:{})});
  }
  db.tx.push(...rows);save();closeSh('pcSheet');
  const key=invKeyFor(c,date);
  render();toast(`Compra de ${brl(total)} salva ✓ · fatura de ${keyName(key)}`,false);
};

/* =========================================================
   CAIXINHA (dinheiro guardado e investido)
   ========================================================= */
const BOX_EMOJIS=['🐷','💰','🏦','📈','🆘','🏖️','✈️','🚗','🏠','🎓','🎁','💍','👶','🛠️'];
const BOX_COLORS=['#19d3ff','#7cc4a0','#d9b46a','#a78bfa','#f472b6','#fb923c','#60a5fa','#34d399'];
const boxBal=b=>b.movs.reduce((a,x)=>a+(x.type==='wd'?-x.amount:x.amount),0);
const boxYield=b=>b.movs.filter(x=>x.type==='yield').reduce((a,x)=>a+x.amount,0);
const bxOpen=new Set();
function paceText(b,bal){
  const n=new Date(),meses=(+b.by.slice(0,4)-n.getFullYear())*12+(+b.by.slice(5)-(n.getMonth()+1))+1;
  const alvo=`${MES3[+b.by.slice(5)-1]}/${b.by.slice(0,4)}`;
  if(meses<=0)return `⏰ O prazo (${alvo}) passou. Faltam ${brl0(b.goal-bal)}.`;
  return `🎯 Para chegar em ${alvo}, guarde <b>${brl0((b.goal-bal)/meses)}</b> por mês${meses>1?` (${meses} meses)`:''}.`;
}
/* ---- contas bancárias: você informa o saldo e atualiza quando quiser ---- */
const AC_TYPES=['Conta corrente','Poupança','Conta digital','Dinheiro em espécie','Outra'];
const AC_BANKS=[{id:'carteira',n:'Carteira',a:'#e0a73a',b:'#a8741a',f:'#1b1200'},...BANKS];   // "Carteira" = dinheiro em espécie
const acBank_=id=>AC_BANKS.find(b=>b.id===id&&b.a);
/* saldo = último saldo que você informou + o que entrou/saiu nessa conta nos lançamentos feitos depois disso */
const acBal=a=>{
  const h=a.hist[a.hist.length-1];if(!h)return 0;const at=h.at||0;
  return h.v+db.tx.reduce((s,x)=>x.dest===a.id&&x.id>at?s+(x.type==='in'?x.amount:-x.amount):s,0)+(a.adj||[]).reduce((s,j)=>j.at>at?s+j.delta:s,0);
};
const acBalAt=(a,d)=>{let v=a.hist[0]?a.hist[0].v:0;a.hist.forEach(h=>{if(h.date<=d)v=h.v});return v};
function renderAcct(accs){
  const dg=digAccs(),mp=mainAcc();
  $('acMainRow').hidden=!dg.length;
  if(dg.length){$('acMainSel').innerHTML=dg.map(a=>`<option value="${a.id}">${esc(a.name)}</option>`).join('');$('acMainSel').value=mp.id}
  $('acCash').hidden=db.acct.some(a=>a.bank==='carteira');
  $('acList').innerHTML=accs.length?accs.map(({a,bal})=>{const bk=acBank_(a.bank);
    return `<button type="button" class="ac-item" data-ac="${a.id}"><span class="ac-dot" style="background:${bk?`linear-gradient(135deg,${bk.a},${bk.b})`:'#4a4a52'};color:${bk?bk.f:'#fff'}">${a.bank==='carteira'?'💵':esc(a.name.slice(0,1).toUpperCase())}</span><span class="ac-t"><b>${esc(a.name)}${mp&&a.id===mp.id&&dg.length>1?' ⭐':''}</b><small>${mp&&a.id===mp.id&&dg.length>1?'Principal · ':''}${esc(a.type)} · ${dm(a.hist[a.hist.length-1].date)}</small></span><span class="ac-v"${bal<0?' style="color:#ff6b6b"':''}>${brl(bal)}</span></button>`}).join('')
    :'<p class="hint" style="margin:2px 0 4px">Adicione suas contas e informe o saldo para ver quanto você tem no total.</p>';
}
$('acList').addEventListener('click',e=>{const b=e.target.closest('[data-ac]');if(b)openAcct(b.dataset.ac)});
let acEditing=null,acArm=false,acBank='outro';
const acById=id=>db.acct.find(a=>a.id===id);
const AC_TOP=['nubank','itau','bradesco','caixa'];   // os 4 bancos mais usados; o resto fica em "Ver mais"
let acMore=false;
function drawAcBanks(){
  const list=acMore?AC_BANKS:AC_BANKS.filter(b=>AC_TOP.includes(b.id));
  $('acBanks').innerHTML=list.map(b=>`<button type="button" data-b="${b.id}" class="${b.id===acBank?'on':''}"><i style="background:${b.a?`linear-gradient(135deg,${b.a},${b.b})`:'transparent'}"></i><span>${b.n}</span></button>`).join('')+`<button type="button" class="bk-more" data-more="1">${acMore?'Ver menos':'Ver mais bancos'}</button>`;
}
$('acBanks').onclick=e=>{
  if(e.target.closest('button[data-more]')){acMore=!acMore;drawAcBanks();return}
  const b=e.target.closest('button[data-b]');if(!b)return;
  const old=AC_BANKS.find(x=>x.id===acBank),nw=AC_BANKS.find(x=>x.id===b.dataset.b),nm=$('acName').value.trim();
  if(nw.a&&(!nm||(old&&nm===old.n)))$('acName').value=nw.n;
  if(nw.id==='carteira')$('acType').value='Dinheiro em espécie';
  acBank=nw.id;drawAcBanks();
};
function openAcct(id){
  acEditing=id||null;acArm=false;const a=id?acById(id):null;
  acBank=a?a.bank:'outro';acMore=!!a&&!AC_TOP.includes(acBank);drawAcBanks();
  $('acT').textContent=a?'Editar conta':'Nova conta ou carteira';
  $('acType').innerHTML=AC_TYPES.map(t=>`<option>${t}</option>`).join('');
  $('acName').value=a?a.name:'';$('acType').value=a?a.type:AC_TYPES[0];
  $('acBal').value=a?fmtAmount(Math.abs(acBal(a))):'';$('acNeg').checked=!!a&&(acBal(a)<0);$('acInTot').checked=!a||a.inTot!==false;
  $('acInfo').textContent=a?`Saldo atual: ${brl(acBal(a))}. Ele muda sozinho com os ganhos e gastos que você ligar a esta conta. Se não bater com o banco, informe o saldo real aqui.`:'Informe o saldo de hoje (o que aparece no app do banco, ou o dinheiro que você tem na carteira).';
  $('acMsg').textContent='';$('acDel').hidden=!a;$('acDel').textContent='Excluir conta';
  openSh('acSheet');if(!a)setTimeout(()=>$('acName').focus(),60);
}
$('acAdd').onclick=()=>openAcct(null);
$('acMainSel').onchange=()=>{db.prefs.mainAcct=$('acMainSel').value;save();render();toast('Conta principal: '+acById(db.prefs.mainAcct).name+' ✓',false)};
$('acCash').onclick=()=>{openAcct(null);acBank='carteira';acMore=true;drawAcBanks();$('acName').value='Carteira';$('acType').value='Dinheiro em espécie'};
$('acSave').onclick=()=>{
  let v=parseAmount($('acBal').value)||0;if($('acNeg').checked)v=-Math.abs(v);   // "Saldo negativo" marcado: salva o valor como negativo
  const name=$('acName').value.trim().replace(/\s+/g,' ');
  const bad=!name?'Dê um nome à conta.':/["<>&\\]/.test(name)?'Não use os caracteres " < > & \\':'';
  if(bad){$('acMsg').textContent=bad;return}
  const hoje=iso(new Date()),novo=!acEditing;
  if(acEditing){
    const a=acById(acEditing);Object.assign(a,{name,bank:acBank,type:$('acType').value,neg:$('acNeg').checked,inTot:$('acInTot').checked});
    if(Math.abs(v-acBal(a))>0.004){const h=a.hist[a.hist.length-1],at=Date.now();if(h.date===hoje){h.v=v;h.at=at}else a.hist.push({date:hoje,v,at})}
  }else db.acct.push({id:'a'+newId(),name,bank:acBank,type:$('acType').value,neg:$('acNeg').checked,inTot:$('acInTot').checked,hist:[{date:hoje,v,at:Date.now()}]});
  save();closeSh('acSheet');render();toast(novo?'Conta adicionada ✓':'Conta atualizada ✓',false);
};
$('acDel').onclick=()=>{
  const a=acById(acEditing);if(!a)return;
  if(!acArm){acArm=true;$('acDel').textContent='Toque de novo para excluir';return}
  db.acct=db.acct.filter(x=>x!==a);save();closeSh('acSheet');render();
  $('tundo').onclick=()=>{db.acct.push(a);save();render();$('toast').classList.remove('show')};
  toast('Conta excluída',true);
};
const rateMes=b=>b.invest&&b.rate>0?Math.pow(1+b.rate/100,1/12)-1:0;   // taxa mensal equivalente à taxa anual
function renderBox(){
  const bals=db.box.map(b=>({b,bal:boxBal(b)}));
  const balsT=bals.filter(x=>x.b.inTot===true);   // só entra no total o que está marcado "Contar no saldo total"
  const totBox=balsT.reduce((a,x)=>a+x.bal,0),inv=balsT.filter(x=>x.b.invest).reduce((a,x)=>a+x.bal,0),yl=db.box.reduce((a,b)=>a+boxYield(b),0);
  const accs=db.acct.map(a=>({a,bal:acBal(a)})),accsT=accs.filter(x=>x.a.inTot!==false),totAc=accsT.reduce((s,x)=>s+x.bal,0),totCash=accsT.filter(x=>isCashAcc(x.a)).reduce((s,x)=>s+x.bal,0),tot=totBox+totAc;
  const estMes=bals.reduce((a,x)=>a+Math.max(0,x.bal)*rateMes(x.b),0);
  $('bxSum').hidden=!(db.box.length||db.acct.length);$('bxActs').hidden=!db.box.length;$('bxTr').hidden=(db.acct.length+db.box.length)<2;$('bxH').hidden=!db.box.length;renderAcct(accs);
  const pos=[...accsT.filter(x=>x.bal>0).map(x=>({bal:x.bal,color:(acBank_(x.a.bank)||{a:'#98989d'}).a,label:(x.a.bank==='carteira'?'💵 ':'🏦 ')+esc(x.a.name)})),...balsT.filter(x=>x.bal>0).map(x=>({bal:x.bal,color:BOX_COLORS[bals.indexOf(x)%BOX_COLORS.length],label:x.b.emoji+' '+esc(x.b.name)}))];
  $('bxSum').innerHTML=`<small>Total na carteira</small><div class="big2">${brl(tot)}</div>
    ${pos.length>1?`<div class="bx-dist" role="img" aria-label="Como o total se divide entre os cofres">${pos.map(x=>`<i style="flex:${x.bal};background:${x.color}"></i>`).join('')}</div>
      <div class="bx-leg">${pos.map(x=>`<span><em style="background:${x.color}"></em>${x.label} ${Math.round(x.bal/tot*100)}%</span>`).join('')}</div>`:''}
    <div class="bx-two">${accs.length?`<span>Dinheiro<b>${brl0(totCash)}</b></span><span>Digital<b>${brl0(totAc-totCash)}</b></span>`:''}${db.box.length?`<span>Guardado<b>${brl0(totBox-inv)}</b></span><span>Investido<b>${brl0(inv)}</b></span>`:''}</div>
    ${yl>0||estMes>0?`<div class="hint" style="margin-top:8px">${yl>0?`Rendimentos anotados: <b class="in">+${brl0(yl)}</b>`:''}${yl>0&&estMes>0?' · ':''}${estMes>0?`Rendendo cerca de <b class="in">${brl0(estMes)}</b> por mês (estimativa)`:''}</div>`:''}`;
  // evolução do total nos últimos 6 meses
  const evoOn=db.box.some(b=>b.movs.length)||db.acct.length>0;
  $('bxEvo').hidden=!evoOn;
  if(evoOn){
    const n0=new Date(),pts=[];
    for(let k=5;k>=0;k--){
      const d=new Date(n0.getFullYear(),n0.getMonth()-k,1),fim=k===0?iso(n0):iso(new Date(d.getFullYear(),d.getMonth()+1,0));
      pts.push({m:MES3[d.getMonth()],v:db.box.filter(b=>b.inTot===true).reduce((a,b)=>a+b.movs.filter(x=>x.date<=fim).reduce((s2,x)=>s2+(x.type==='wd'?-x.amount:x.amount),0),0)+db.acct.filter(a=>a.inTot!==false).reduce((s3,a)=>s3+(k===0?acBal(a):acBalAt(a,fim)),0)});
    }
    const mx=Math.max(1,...pts.map(p=>p.v)),mn=Math.min(0,...pts.map(p=>p.v)),W=320,H=70;
    const xy=pts.map((p,i)=>[i/(pts.length-1)*W,H-6-(p.v-mn)/((mx-mn)||1)*(H-14)]);
    const line=monoCurve(xy),dif=pts[5].v-pts[0].v;
    $('bxEvo').innerHTML=`Evolução em 6 meses: <b class="${dif>=0?'in':'out'}">${dif>=0?'+':'−'}${brl0(Math.abs(dif))}</b>
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="bxg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9aa6bb" stop-opacity=".45"/><stop offset="1" stop-color="#9aa6bb" stop-opacity="0"/></linearGradient></defs>
      <path d="${line} L${W} ${H} L0 ${H} Z" fill="url(#bxg)"/><path d="${line}" fill="none" stroke="#9aa6bb" stroke-width="2.2" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>
      <div class="ax">${pts.map(p=>`<span>${p.m}</span>`).join('')}</div>`;
  }
  $('bxList').innerHTML=db.box.length?bals.map(({b,bal},ix)=>{
    const meta=b.goal>0?(()=>{const p=Math.max(0,bal)/b.goal*100;
      return `<div class="bar${p>=100?' done':''}"><i style="width:${Math.min(100,p)}%"></i></div><div class="cd-lim">${p>=100?'🎉 Meta atingida!':`Meta ${brl0(b.goal)} · ${Math.floor(p)}% · faltam <b>${brl0(b.goal-bal)}</b>`}</div>${b.by&&p<100?`<div class="cd-lim">${paceText(b,bal)}</div>`:''}`})():'';
    const movs=[...b.movs].sort((a,c)=>c.date.localeCompare(a.date)||c.id-a.id).slice(0,8);
    const rot={dep:'Guardou',wd:'Retirou',yield:'Rendimento'},ico={dep:'⬆️',wd:'⬇️',yield:'✨'};
    const est=bal*rateMes(b);
    return `<section class="cd-card bx-card" data-b="${b.id}" style="border-left:3px solid ${BOX_COLORS[ix%BOX_COLORS.length]}">
      <div class="cd-head"><div class="cd-name"><span>${b.emoji}</span><b>${esc(b.name)}</b>${b.invest?'<em class="tagi">investimento</em>':''}</div><button type="button" class="cd-edit" data-bedit="${b.id}" aria-label="Editar ${esc(b.name)}">✎</button></div>
      <div class="cd-val">${brl(bal)}</div>
      ${b.invest&&boxYield(b)>0?`<div class="cd-lim">Rendeu <b class="in">+${brl(boxYield(b))}</b>${bal-boxYield(b)>0?` · ${(boxYield(b)/(bal-boxYield(b))*100).toFixed(1).replace('.',',')}% sobre o que você colocou`:''}</div>`:''}
      ${est>0.005?`<div class="cd-lim">Rendendo cerca de <b class="in">${brl0(est)}</b> por mês (estimativa, ${String(b.rate).replace('.',',')}% ao ano)</div>`:''}
      ${meta}
      <div class="cd-actions"><button type="button" data-mv="dep" data-b="${b.id}">＋ Guardar</button><button type="button" class="sec" data-mv="wd" data-b="${b.id}"${bal<=0?' disabled':''}>− Retirar</button>${b.invest?`<button type="button" class="sec" data-mv="yield" data-b="${b.id}">✨ Rendimento</button>`:''}</div>
      <details class="cd-items" data-d="${b.id}"${bxOpen.has(b.id)?' open':''}><summary>Histórico (${b.movs.length})</summary>
        ${movs.length?`<ul>${movs.map(x=>`<li><div class="t"><div>${ico[x.type]} ${x.note?esc(x.note):rot[x.type]}</div><div>${rot[x.type]} · ${dm(x.date)}</div></div><span class="${x.type==='wd'?'out':'in'}">${x.type==='wd'?'−':'+'}${brl(x.amount)}</span><button type="button" class="del" data-mdel="${x.id}" data-b="${b.id}" aria-label="Excluir movimentação">✕</button></li>`).join('')}</ul>`:'<div class="empty">Nenhuma movimentação ainda.</div>'}
      </details>
    </section>`}).join(''):es('<svg class="ico-svg" viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="15" rx="3.2" fill="#b9793a"/><rect x="3.2" y="3.6" width="14.5" height="5" rx="2" fill="#8f5a26"/><rect x="2" y="7.6" width="20" height="12.4" rx="3.2" fill="#f0ae5e"/><rect x="2" y="7.6" width="20" height="3.2" rx="1.6" fill="#ffd08a" opacity=".55"/><rect x="14.2" y="11.4" width="9" height="5.4" rx="2.7" fill="#7d4a1d"/><circle cx="18.2" cy="14.1" r="1.25" fill="#ffd9a0"/></svg>','Nenhum cofre ainda','Crie cofres para separar o que você guarda: reserva, viagem, investimentos… Dá para guardar, retirar, transferir entre eles e acompanhar a evolução.','');
}
$('bxActs').addEventListener('click',e=>{
  const b=e.target.closest('button[data-act]');if(!b)return;
  openMove(null,b.dataset.act);
});
$('bxTr').onclick=()=>openTransfer();
$('bxList').addEventListener('click',e=>{
  const t=e.target;let b;
  if(b=t.closest('[data-bedit]'))openBox(b.dataset.bedit);
  else if(b=t.closest('[data-mv]'))openMove(b.dataset.b,b.dataset.mv);
  else if(b=t.closest('[data-mdel]'))delMove(b.dataset.b,b.dataset.mdel);
});
$('bxList').addEventListener('toggle',e=>{const d=e.target;if(d.dataset&&d.dataset.d){d.open?bxOpen.add(d.dataset.d):bxOpen.delete(d.dataset.d)}},true);
const boxById=id=>db.box.find(b=>b.id===id);
function delMove(bid,mid){
  const b=boxById(bid),m=b.movs.find(x=>String(x.id)===String(mid));if(!m)return;
  b.movs=b.movs.filter(x=>x!==m);save();render();
  $('tundo').onclick=()=>{b.movs.push(m);save();render();$('toast').classList.remove('show')};
  toast('Movimentação excluída',true);
}

/* ---- criar / editar cofre ---- */
let bxEditing=null,bxArm=false,bxEmoji='🐷';
function drawBxPal(){
  $('bxPal').innerHTML=BOX_EMOJIS.map(e=>`<button type="button" class="${e===bxEmoji?'on':''}" data-e="${e}" aria-label="Ícone ${e}">${e}</button>`).join('');
  $('bxIcon').textContent=bxEmoji;
}
$('bxPal').onclick=e=>{const b=e.target.closest('button[data-e]');if(b){bxEmoji=b.dataset.e;drawBxPal()}};
function openBox(id){
  bxEditing=id||null;bxArm=false;const b=id?boxById(id):null;
  bxEmoji=b?b.emoji:'🐷';
  $('bxT').textContent=b?'Editar cofre':'Novo cofre';
  $('bxName').value=b?b.name:'';$('bxBy').value=b&&b.by||'';$('bxGoal').value=b&&b.goal?groupInt(Number.isInteger(b.goal)?String(b.goal):b.goal.toFixed(2).replace('.',',')):'';
  $('bxInv').checked=!!(b&&b.invest);$('bxInTot').checked=!!(b&&b.inTot===true);$('bxRate').value=b&&b.rate?String(b.rate).replace('.',','):'';$('bxRateRow').hidden=!$('bxInv').checked;$('bxMsg').textContent='';$('bxDel').hidden=!b;$('bxDel').textContent='Excluir cofre';
  drawBxPal();openSh('bxSheet');if(!b)setTimeout(()=>$('bxName').focus(),60);
}
$('bxAdd').onclick=()=>openBox(null);
$('bxInv').onchange=()=>{$('bxRateRow').hidden=!$('bxInv').checked};
$('bxSave').onclick=()=>{
  const name=$('bxName').value.trim().replace(/\s+/g,' '),goal=parseAmount($('bxGoal').value)||0;
  const bad=!name?'Dê um nome ao cofre.':/["<>&\\]/.test(name)?'Não use os caracteres " < > & \\':'';
  if(bad){$('bxMsg').textContent=bad;return}
  const novo=!bxEditing;
  if(bxEditing)Object.assign(boxById(bxEditing),{name,goal,by:$('bxBy').value||'',emoji:bxEmoji,invest:$('bxInv').checked,inTot:$('bxInTot').checked,rate:$('bxInv').checked?(parseAmount($('bxRate').value)||0):0});
  else db.box.push({id:'b'+newId(),name,goal,by:$('bxBy').value||'',emoji:bxEmoji,invest:$('bxInv').checked,inTot:$('bxInTot').checked,rate:$('bxInv').checked?(parseAmount($('bxRate').value)||0):0,movs:[]});
  save();closeSh('bxSheet');render();toast(novo?'Cofre criado ✓':'Cofre atualizado ✓',false);
};
$('bxDel').onclick=()=>{
  const b=boxById(bxEditing);if(!b)return;
  if(!bxArm){bxArm=true;const s=boxBal(b);$('bxDel').textContent=s>0?`Toque de novo: o saldo de ${brl0(s)} será apagado`:'Toque de novo para excluir';return}
  db.box=db.box.filter(x=>x.id!==b.id);save();closeSh('bxSheet');render();
  $('tundo').onclick=()=>{db.box.push(b);save();render();$('toast').classList.remove('show')};
  toast('Cofre excluído',true);
};

/* ---- guardar, retirar e anotar rendimento ---- */
let mvBox=null,mvType='dep';
const MV_TITLE={dep:'Guardar dinheiro',wd:'Retirar dinheiro',yield:'Anotar rendimento'};
function setMvType(t){
  mvType=t;
  document.querySelectorAll('#mvSeg button').forEach(b=>b.classList.toggle('on',b.dataset.v===t));
  $('mvT').textContent=MV_TITLE[t];$('mvMsg').textContent='';
  const b=boxById(mvBox);
  $('mvInfo').textContent=t==='wd'?`Você tem ${brl(boxBal(b))} neste cofre.`
    :t==='yield'?'Quanto o cofre rendeu. O valor soma ao saldo.':(b.goal>0&&b.goal>boxBal(b)?`Faltam ${brl(b.goal-boxBal(b))} para a meta.`:'');
}
function openMove(bid,t){
  const escolher=!bid;                          // vindo dos botões do topo: escolhe o cofre aqui
  mvBox=bid||db.box[0].id;
  $('mvBoxRow').hidden=!escolher;
  if(escolher)$('mvBoxSel').innerHTML=db.box.map(x=>`<option value="${x.id}">${x.emoji} ${esc(x.name)} · ${brl0(boxBal(x))}</option>`).join('');
  $('mvBoxSel').value=mvBox;
  $('mvAmount').value='';$('mvNote').value='';$('mvDate').value=iso(new Date());
  const b=boxById(mvBox);$('mvYieldBtn').hidden=!b.invest;
  setMvType(t==='yield'&&!b.invest?'dep':t);openSh('mvSheet');setTimeout(()=>$('mvAmount').focus(),60);
}
$('mvBoxSel').onchange=()=>{mvBox=$('mvBoxSel').value;const b=boxById(mvBox);$('mvYieldBtn').hidden=!b.invest;setMvType(mvType==='yield'&&!b.invest?'dep':mvType)};
/* ---- transferir entre contas, carteira (dinheiro) e cofres ---- */
const holders=()=>[...db.acct.map(a=>({k:'a:'+a.id,a,name:a.name,ico:isCashAcc(a)?'💵':'🏦',bal:acBal(a)})),...db.box.map(b=>({k:'b:'+b.id,b,name:b.name,ico:b.emoji,bal:boxBal(b)}))];
const holderBy=k=>holders().find(h=>h.k===k);
function openTransfer(){
  const H=holders();
  if(H.length<2){toast('Cadastre pelo menos 2 entre contas, carteira e cofres',false);return}
  const opts=H.map(h=>`<option value="${h.k}">${h.ico} ${esc(h.name)}${h.b?' (cofre)':''} · ${brl0(h.bal)}</option>`).join('');
  $('trFrom').innerHTML=opts;$('trTo').innerHTML=opts;$('trFrom').value=H[0].k;$('trTo').value=H[1].k;
  $('trAmount').value='';$('trDate').value=iso(new Date());$('trMsg').textContent='';updTr();openSh('trSheet');setTimeout(()=>$('trAmount').focus(),60);
}
function updTr(){const f=holderBy($('trFrom').value);$('trInfo').textContent=f?`Disponível em ${f.name}: ${brl(f.bal)}`:''}
$('trFrom').onchange=updTr;
// tira / põe dinheiro num cofre (movimentação) ou numa conta (ajuste de saldo); devolve como desfazer
function moveMoney(h,v,date,note,sign){
  if(h.b){const m={id:newId(),type:sign<0?'wd':'dep',amount:v,date,note};h.b.movs.push(m);return()=>{h.b.movs=h.b.movs.filter(x=>x!==m)}}
  const j={id:newId(),at:Date.now(),delta:sign*v,note};(h.a.adj=h.a.adj||[]).push(j);return()=>{h.a.adj=h.a.adj.filter(x=>x!==j)};
}
$('trSave').onclick=()=>{
  const f=holderBy($('trFrom').value),t=holderBy($('trTo').value),v=parseAmount($('trAmount').value),date=$('trDate').value;
  if(!f||!t||f.k===t.k){$('trMsg').textContent='Escolha duas contas diferentes.';return}
  if(!(v>0)){$('trMsg').textContent='Digite um valor maior que zero.';return}
  if(!date){$('trMsg').textContent='Escolha a data.';return}
  /* conta marcada como "saldo negativo" pode ficar no vermelho */
  if(v>f.bal+0.005&&!(f.a&&(f.a.neg||f.bal<0))){$('trMsg').textContent=`Você só tem ${brl(f.bal)} em ${f.name}. Se o saldo estiver desatualizado, corrija-o na conta.`;return}
  const u1=moveMoney(f,v,date,'Transferência para '+t.name,-1),u2=moveMoney(t,v,date,'Transferência de '+f.name,+1);
  save();closeSh('trSheet');render();
  $('tundo').onclick=()=>{u1();u2();save();render();$('toast').classList.remove('show')};
  toast(`${brl(v)} de ${f.name} para ${t.name} ✓`,true);
};
$('mvSeg').onclick=e=>{const b=e.target.closest('button[data-v]');if(b)setMvType(b.dataset.v)};
$('mvSave').onclick=()=>{
  const b=boxById(mvBox),v=parseAmount($('mvAmount').value),date=$('mvDate').value;
  if(!(v>0)){$('mvMsg').textContent='Digite um valor maior que zero.';return}
  if(!date){$('mvMsg').textContent='Escolha a data.';return}
  if(mvType==='wd'&&v>boxBal(b)+0.005){$('mvMsg').textContent=`Você só tem ${brl(boxBal(b))} neste cofre.`;return}
  b.movs.push({id:newId(),type:mvType,amount:v,date,note:$('mvNote').value.trim()});
  save();closeSh('mvSheet');render();
  const meta=b.goal>0&&boxBal(b)>=b.goal&&mvType!=='wd'?' · 🎉 meta atingida!':'';
  toast(`${{dep:'Guardou',wd:'Retirou',yield:'Rendimento de'}[mvType]} ${brl(v)} ✓${meta}`,false);
};


/* =========================================================
   CONTAS A PAGAR
   Conta = {id,name,amount,day,cat,start:'AAAA-MM',monthly}. Pagar cria um gasto com bill:'id|AAAA-MM'.
   ========================================================= */
const billOcc=(b,key)=>b.monthly?key>=b.start:key===b.start;
const billDue=(b,key)=>dateIso(+key.slice(0,4),+key.slice(5)-1,b.day);
const billTx=(b,key)=>db.tx.find(x=>x.bill===b.id+'|'+key);
const billById=id=>db.bills.find(b=>b.id===id);
function renderBills(){
  const key=curKey(),hoje=iso(new Date());
  const L=db.bills.filter(b=>billOcc(b,key)).map(b=>({b,due:billDue(b,key),tx:billTx(b,key)})).sort((a,c)=>(!!a.tx-!!c.tx)||a.due.localeCompare(c.due)||a.b.name.localeCompare(c.b.name));   // as pendentes primeiro
  const falta=L.filter(x=>!x.tx).reduce((a,x)=>a+x.b.amount,0),pago=L.filter(x=>x.tx).reduce((a,x)=>a+x.tx.amount,0);
  $('blSum').innerHTML=`<small>Contas de ${keyName(key)}</small><div class="big2">${brl(falta)}</div><div class="hint">a pagar${pago>0?` · ${brl0(pago)} já pago`:''}</div>`;
  $('blCard').hidden=!L.length;
  $('blList').innerHTML=L.map(({b,due,tx})=>{
    const dias=Math.round((new Date(due+'T00:00:00')-new Date(hoje+'T00:00:00'))/864e5);
    const st=tx?`Paga em ${dm(tx.date)}`:dias<0?`Venceu dia ${dm(due)}`:dias===0?'Vence hoje':`Vence ${dm(due)}`;
    return `<div class="sw"><div class="swbg"><span>${tx?'↩ Desfazer':'✓ Pagar'}</span><span>✎ Editar</span></div><div class="bill${tx?' paid':''}${!tx&&dias<0?' late':''}" data-b="${b.id}">
      <button type="button" class="ck" data-ck="${b.id}" aria-label="${tx?'Desfazer pagamento de':'Marcar como paga:'} ${esc(b.name)}">${tx?'✓':''}</button>
      <div class="t" data-bedit="${b.id}" role="button" tabindex="0"><div>${esc(b.name)}</div><div>${st} · ${b.cat}${b.monthly?' · 🔁':''}</div></div>
      <div class="v">${brl(tx?tx.amount:b.amount)}</div></div></div>`}).join('');
  if(!L.length)$('blSum').insertAdjacentHTML('beforeend',db.bills.length?es('🧾','Nenhuma conta neste mês','As contas aparecem no mês em que vencem.',''):es('🧾','Nenhuma conta ainda','Cadastre suas contas (luz, internet, aluguel…) para saber o que falta pagar e receber avisos antes do vencimento.',''));
}
$('blList').addEventListener('click',e=>{
  let b;
  if(b=e.target.closest('[data-ck]'))toggleBill(b.dataset.ck);
  else if(b=e.target.closest('[data-bedit]'))openBill(b.dataset.bedit);
});
$('blList').addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.dataset.bedit){e.preventDefault();openBill(e.target.dataset.bedit)}});
function toggleBill(id){
  const b=billById(id),key=curKey(),t=billTx(b,key);
  if(t){
    db.tx=db.tx.filter(x=>x!==t);save();render();
    $('tundo').onclick=()=>{db.tx.push(t);save();render();$('toast').classList.remove('show')};
    toast('Pagamento desfeito',true);return;
  }
  const hoje=iso(new Date()),date=key===ym(new Date())?hoje:billDue(b,key);
  const nt={id:newId(),type:'out',desc:b.name,amount:b.amount,cat:b.cat,date,bill:b.id+'|'+key};
  db.tx.push(nt);save();render();
  $('tundo').onclick=()=>{db.tx=db.tx.filter(x=>x!==nt);save();render();$('toast').classList.remove('show')};
  toast(`${b.name} paga ✓ · ${brl(b.amount)} entrou nos gastos`,true);
}
let blEditing=null,blArm=false;
function openBill(id){
  blEditing=id||null;blArm=false;const b=id?billById(id):null;
  $('blCat').innerHTML=Object.keys(OUT).map(k=>`<option value="${esc(k)}">${OUT[k]} ${esc(k)}</option>`).join('');
  $('blT').textContent=b?'Editar conta':'Nova conta';
  $('blName').value=b?b.name:'';$('blAmount').value=b?fmtAmount(b.amount):'';$('blDay').value=b?b.day:'';
  if(b&&OUT[b.cat])$('blCat').value=b.cat;
  $('blMonthly').checked=b?b.monthly:true;$('blMsg').textContent='';$('blDel').hidden=!b;$('blDel').textContent='Excluir conta';
  openSh('blSheet');if(!b)setTimeout(()=>$('blName').focus(),60);
}
$('blAdd').onclick=()=>openBill(null);
$('blSave').onclick=()=>{
  const name=$('blName').value.trim().replace(/\s+/g,' '),amount=parseAmount($('blAmount').value),day=parseInt($('blDay').value,10);
  const bad=!name?'Dê um nome à conta.':/["<>&\\]/.test(name)?'Não use os caracteres " < > & \\':!(amount>0)?'Digite o valor da conta.':!(day>=1&&day<=31)?'O dia do vencimento vai de 1 a 31.':'';
  if(bad){$('blMsg').textContent=bad;return}
  const o={name,amount,day,cat:$('blCat').value,monthly:$('blMonthly').checked};
  if(blEditing)Object.assign(billById(blEditing),o);
  else db.bills.push({id:'l'+newId(),start:curKey(),...o});
  save();closeSh('blSheet');render();toast(blEditing?'Conta atualizada ✓':'Conta adicionada ✓',false);
};
$('blDel').onclick=()=>{
  const b=billById(blEditing);if(!b)return;
  if(!blArm){blArm=true;$('blDel').textContent='Toque de novo para excluir (os pagamentos já feitos continuam)';return}
  db.bills=db.bills.filter(x=>x!==b);save();closeSh('blSheet');render();
  $('tundo').onclick=()=>{db.bills.push(b);save();render();$('toast').classList.remove('show')};
  toast('Conta excluída',true);
};

/* =========================================================
   ASSINATURAS: o que se repete todo mês (lançamentos mensais, contas mensais e gastos iguais em 2+ meses)
   ========================================================= */
function findSubs(){
  const M=new Map();
  const put=(name,amount,why,cat)=>{const k=norm(name)+'|'+amount.toFixed(2);if(!M.has(k))M.set(k,{name,amount,why,cat})};
  db.rec.filter(r=>r.type==='out').forEach(r=>put(r.desc||r.cat,r.amount,'Repete todo mês',r.cat));
  db.bills.filter(b=>b.monthly).forEach(b=>put(b.name,b.amount,'Conta mensal',b.cat));
  const g=new Map();
  db.tx.forEach(x=>{
    if(x.type!=='out'||!x.desc||x.recId||x.bill||x.inst)return;
    const k=norm(x.desc.trim())+'|'+x.amount.toFixed(2);
    if(!g.has(k))g.set(k,{name:x.desc.trim(),amount:x.amount,cat:x.cat,meses:new Set()});
    g.get(k).meses.add(x.date.slice(0,7));
  });
  g.forEach((v,k)=>{if(v.meses.size>=2&&!M.has(k))M.set(k,{name:v.name,amount:v.amount,why:`Apareceu em ${v.meses.size} meses`,cat:v.cat})});
  return [...M.values()].sort((a,b)=>b.amount-a.amount);
}
function openSubs(){
  const L=findSubs(),mes=L.reduce((a,x)=>a+x.amount,0);
  $('sbBody').innerHTML=L.length?`<div class="yr-tot" style="grid-template-columns:1fr 1fr"><span>Por mês<b class="out">${brl0(mes)}</b></span><span>Por ano<b class="out">${brl0(mes*12)}</b></span></div>`
    +L.map(x=>`<div class="item"><div class="ic">${OUT[x.cat]||'📦'}</div><div class="t"><div>${esc(x.name)}</div><div>${esc(x.why)} · ${esc(x.cat)}</div></div><div class="val out">−${brl(x.amount)}</div></div>`).join('')
    +`<p class="yr-ins">Veja se ainda usa tudo isso: cancelar o que não usa é a economia mais fácil.</p>`
    :`<div class="empty">Nada se repetindo ainda. Quando você lançar o mesmo gasto (mesma nota e mesmo valor) em 2 meses, ou marcar “Repetir todo mês”, ele aparece aqui.</div>`;
  openSh('sbSheet');
}
$('sbBtn').onclick=openSubs;

/* =========================================================
   BUSCA NOS LANÇAMENTOS
   ========================================================= */
const norm=t=>(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
function openSearch(){
  const cats=[...new Set([...Object.keys(OUT),...Object.keys(IN)])];
  $('srCat').innerHTML='<option value="">Todas as categorias</option>'+cats.map(c=>`<option value="${esc(c)}">${esc(c)}</option>`).join('');
  $('srQ').value='';$('srType').value='';$('srCat').value='';$('srPer').value='all';
  runSearch();openSh('srSheet');setTimeout(()=>$('srQ').focus(),80);
}
function runSearch(){
  const q=norm($('srQ').value.trim()),ty=$('srType').value,ct=$('srCat').value,per=$('srPer').value,key=ym(cur);
  const L=db.tx.filter(x=>(!ty||x.type===ty)&&(!ct||x.cat===ct)&&(per==='all'||(per==='month'?x.date.startsWith(key):x.date.startsWith(key.slice(0,4))))
    &&(!q||norm(x.desc).includes(q)||norm(x.cat).includes(q))).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id);
  const ti=sum(L,'in'),to=sum(L,'out');
  $('srSum').innerHTML=L.length?`${L.length} lançamento${L.length>1?'s':''}${ti?` · entrou <b style="color:var(--green)">${brl0(ti)}</b>`:''}${to?` · saiu <b style="color:#ff6a60">${brl0(to)}</b>`:''}${L.length>40?' · mostrando os 40 mais recentes':''}`:'Nada encontrado.';
  $('srList').innerHTML=L.slice(0,40).map(x=>`<div class="item" data-sid="${x.id}" role="button" tabindex="0"><div class="ic">${icon(x.type,x.cat)}</div>
    <div class="t"><div>${esc(x.desc)||x.cat}</div><div>${x.cat} · ${x.date.slice(8)}/${x.date.slice(5,7)}/${x.date.slice(0,4)}</div></div>
    <div class="val ${x.type}">${x.type==='out'?'−':'+'}${brl(x.amount)}</div></div>`).join('');
}
$('srBtn').onclick=openSearch;
['input','change'].forEach(ev=>['srQ','srType','srCat','srPer'].forEach(id=>$(id).addEventListener(ev,runSearch)));
$('srList').addEventListener('click',e=>{
  const it=e.target.closest('[data-sid]');if(!it)return;
  const t=db.tx.find(x=>String(x.id)===it.dataset.sid);if(!t)return;
  closeSh('srSheet');goView('home');
  cur=new Date(+t.date.slice(0,4),+t.date.slice(5,7)-1,1);pulseSel=null;render();enterEdit('tx',t.id);
});

/* =========================================================
   RESUMO DO ANO
   ========================================================= */
let yrY=new Date().getFullYear();
const MES3=['jan','fev','mar','abr','mai','jun','jul','ago','set','out','nov','dez'];
let yrMode='year';
function setYrMode(m){
  yrMode=m;
  document.querySelectorAll('#yrSeg button').forEach(b=>b.classList.toggle('on',b.dataset.v===m));
  $('yrNav').hidden=m!=='year';
  m==='year'?renderYear():renderCommit();
}
$('yrSeg').onclick=e=>{const b=e.target.closest('button[data-v]');if(b)setYrMode(b.dataset.v)};
/* o que já está certo para os próximos meses: faturas, contas e recorrências (seus gastos do dia a dia não entram) */
function renderCommit(){
  const n0=new Date(),keys=Array.from({length:6},(_,k)=>{const d=new Date(n0.getFullYear(),n0.getMonth()+k,1);return d.getFullYear()+'-'+pad2(d.getMonth()+1)});
  const rows=keys.map(k=>{
    const ev=cashEvents([k]).filter(x=>x.recId),out=ev.filter(x=>x.type==='out');
    const inv=sum(out.filter(x=>x.recId==='inv'),'out'),bill=sum(out.filter(x=>x.recId==='bill'),'out'),rec=sum(out.filter(x=>x.recId!=='inv'&&x.recId!=='bill'),'out'),inc=sum(ev,'in');
    return {k,inv,bill,rec,inc,out:inv+bill+rec};
  });
  const mx=Math.max(1,...rows.map(r=>Math.max(r.out,r.inc)));
  $('yrBody').innerHTML=`<p class="yr-ins" style="margin-top:0">O que <b>já está certo</b> para os próximos meses: faturas de cartão, contas e lançamentos mensais. Seus gastos do dia a dia não entram.</p>`+rows.map(r=>`
    <div class="cm-card"><div class="cm-top"><b>${keyName(r.k)}</b><span class="${r.out>0?'out':''}">${r.out>0?'−'+brl0(r.out):'nada comprometido'}</span></div>
      <div class="yb"><i class="r" style="width:${r.out/mx*100}%"></i>${r.inc>0?`<i class="g" style="width:${r.inc/mx*100}%"></i>`:''}</div>
      ${r.out>0||r.inc>0?`<div class="cm-lines">${r.inv>0?`<span>💳 Faturas</span><b>${brl0(r.inv)}</b>`:''}${r.bill>0?`<span>🧾 Contas</span><b>${brl0(r.bill)}</b>`:''}${r.rec>0?`<span>🔁 Mensais</span><b>${brl0(r.rec)}</b>`:''}${r.inc>0?`<span>⬆️ Entradas previstas</span><b class="in">+${brl0(r.inc)}</b>`:''}${r.inc>0&&r.out>0?`<span>Sobra só com o que é certo</span><b class="${r.inc-r.out>=0?'in':'out'}">${brl0(r.inc-r.out)}</b>`:''}</div>`:''}
    </div>`).join('');
}
function renderYear(){
  $('yrLabel').textContent=yrY;
  const evY=cashEvents(Array.from({length:12},(_,k)=>yrY+'-'+pad2(k+1)));
  const M=Array.from({length:12},(_,i)=>{const k=yrY+'-'+pad2(i+1),l=evY.filter(x=>x.date.startsWith(k));return {i,in:sum(l,'in'),out:sum(l,'out'),n:l.length}});
  // totais só até o mês atual: os meses que ainda não chegaram mostram apenas o que já está certo (contas, faturas, mensais), em tom apagado
  const cy=new Date().getFullYear(),lim=yrY<cy?12:yrY===cy?new Date().getMonth()+1:0;
  const past=M.filter(m=>m.i<lim),used=past.filter(m=>m.n),tin=past.reduce((a,m)=>a+m.in,0),tout=past.reduce((a,m)=>a+m.out,0);
  if(lim>0&&!used.length&&!M.some(m=>m.n)){$('yrBody').innerHTML=es('📅','Sem lançamentos em '+yrY,'Quando você lançar ganhos e gastos, o resumo do ano aparece aqui.','');return}
  const mx=Math.max(1,...M.map(m=>Math.max(m.in,m.out))),nowK=ym(new Date());
  const sal=m=>m.in-m.out;
  const best=[...used].sort((a,b)=>sal(b)-sal(a))[0],worst=[...used].sort((a,b)=>sal(a)-sal(b))[0];
  const cats={};evY.filter(x=>x.type==='out'&&+x.date.slice(5,7)<=lim).forEach(x=>cats[x.cat]=(cats[x.cat]||0)+x.amount);
  const top=Object.entries(cats).sort((a,b)=>b[1]-a[1]).slice(0,5);
  const futuro=lim<12;
  $('yrBody').innerHTML=`
    ${lim>0?`<div class="yr-tot"><span>Entrou<b class="in">${brl0(tin)}</b></span><span>Saiu<b class="out">${brl0(tout)}</b></span><span>Sobrou<b class="${tin-tout>=0?'in':'out'}">${brl0(tin-tout)}</b></span></div>`:''}
    ${M.map(m=>`<div class="yr-row${yrY+'-'+pad2(m.i+1)===nowK?' cur':''}${m.i>=lim?' fut':''}"><span class="m">${MES3[m.i]}</span><div class="yb"><i class="g" style="width:${m.in/mx*100}%"></i><i class="r" style="width:${m.out/mx*100}%"></i></div><b class="${m.n&&m.i<lim?(sal(m)>=0?'in':'out'):''}" style="${m.n&&m.i<lim?'':'color:var(--mut)'}">${m.i>=lim?(m.out>0?'−'+brl0(m.out):'—'):(m.n?brl0(sal(m)):'—')}</b></div>`).join('')}
    ${futuro?`<p class="yr-ins">Os meses apagados ainda não chegaram: mostram só o que já está certo (contas, faturas e lançamentos mensais).</p>`:''}
    ${used.length?`<p class="yr-ins">Gasto médio por mês: <b>${brl0(tout/used.length)}</b>.${used.length>1?` Melhor mês: <b>${keyName(yrY+'-'+pad2(best.i+1))}</b> (${brl0(sal(best))}). Mês mais apertado: <b>${keyName(yrY+'-'+pad2(worst.i+1))}</b> (${brl0(sal(worst))}).`:''}</p>`:''}
    ${top.length?`<div class="yr-h">Onde mais gastou em ${yrY}</div>${top.map(([c,v])=>`<div class="crow"><div class="top"><span>${OUT[c]||'📦'} ${esc(c)}</span><span><b>${brl0(v)}</b> · ${tout?Math.round(v/tout*100):0}%</span></div><div class="bar"><i style="width:${tout?Math.min(100,v/tout*100):0}%"></i></div></div>`).join('')}`:''}`;
}
$('yrBtn').onclick=()=>{yrY=cur.getFullYear();setYrMode('year');openSh('yrSheet')};
$('yrPrev').onclick=()=>{yrY--;renderYear()};$('yrNext').onclick=()=>{yrY++;renderYear()};
$('yrSeg').querySelector('button').classList.add('on');


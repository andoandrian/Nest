import * as C from './core.mjs';
import {NestCloud} from './sync.mjs';
const KEY='nest-family-v1',DEVICE='nest-device-v1';
const $=s=>document.querySelector(s),app=$('#app'),dialog=$('#dialog'),body=$('#dialog-body');
const esc=s=>String(s??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const E=esc;
let device;
try{device=localStorage.getItem(DEVICE)||C.uid();localStorage.setItem(DEVICE,device)}catch{device=C.uid()}
let state,initialError='';
try{let raw=localStorage.getItem(KEY);state=raw?JSON.parse(raw):C.makeDefault();if(!C.validateData(state)){if(raw)localStorage.setItem(KEY+'-recovery',raw);state=C.makeDefault();initialError='Une sauvegarde locale illisible a été conservée séparément.'}}catch{state=C.makeDefault();initialError='Le stockage local ne peut pas être lu.'}
let page='home',month=C.monthStart(C.ymd()),budgetType='expense',accountId=null,editing=null,toastTimer,syncTimer,storageError='';
function notify(text){const el=$('#toast');el.textContent=text;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,2600)}
function persist(sync=true){try{localStorage.setItem(KEY,JSON.stringify(state));storageError=''}catch{storageError='La sauvegarde sur cet appareil a échoué. Exporte les données avant de fermer.';notify(storageError);return false}if(sync&&cloud.connected){clearTimeout(syncTimer);syncTimer=setTimeout(()=>cloud.sync(),350)}return true}
const today=()=>C.ymd();
const sets=()=>C.settings(state);
const acc=id=>C.account(state,id);
const accs=()=>C.accounts(state);
const cash=(n,c='Ar')=>C.signed(n,c);
const safeColor=c=>/^#[0-9a-fA-F]{6}$/.test(c||"")?c:"#8ba691";
const curLabel=c=>c==='EUR'?'€':'Ar';
const sumText=t=>t.eur&&t.ar?cash(t.ar)+' + '+cash(t.eur,'EUR'):t.eur?cash(t.eur,'EUR'):cash(t.ar);
const totalText=t=>t.converted===null?sumText(t):cash(t.converted);
const convertedNote=t=>t.eur?'Dont '+cash(t.eur,'EUR')+' · '+(sets().rate?'1 € = '+cash(sets().rate):'taux à renseigner'):'';
const moneyOrEmpty=(n,c='Ar')=>n===null?'À renseigner':cash(n,c);
const section=(title,extra='')=>'<div class="section-title"><h2>'+E(title)+'</h2>'+extra+'</div>';
const link=(text,p)=>'<button class="link" data-page="'+p+'">'+E(text)+'</button>';
const btn=(label,action,kind='',rest='')=>'<button class="btn '+kind+'" data-action="'+action+'" '+rest+'>'+E(label)+'</button>';
function monthbar(){return '<div class="month"><button class="round small" data-action="prev-month" aria-label="Mois précédent">‹</button><button class="date-control" data-action="this-month" title="Revenir au mois actuel">'+E(C.monthTitle(month))+'</button><button class="round small" data-action="next-month" aria-label="Mois suivant">›</button></div>'}
const localRows=()=>C.occurrences(state,sets().startDate,C.ledgerEnd(state,today()));
const summary=()=>C.monthly(state,month,today());
function empty(text){return '<div class="empty">'+E(text)+'</div>'}
function accountRow(a,rows){let b=C.balance(state,a.id,rows);return '<button class="row account-row" data-action="account" data-id="'+E(a.id)+'"><span class="dot" style="background:'+E(safeColor(a.color))+'"></span><div class="info"><div class="name">'+E(a.name)+'</div><div class="mini">'+(a.saving?'Épargne · ':'')+curLabel(a.currency)+'</div></div><span class="money">'+E(moneyOrEmpty(b,a.currency))+'</span><span class="arrow">›</span></button>'}
function itemRow(t){
  let isLate=!t.paid&&t.date<today(),a=acc(t.account),date=C.dayTitle(t.date),currency=t.currency,name=t.type==='transfer'?t.name+' → '+(acc(t.toAccount)?.name||''):t.name;
  let subtitle=(isLate?'En retard · ':'')+date+' · '+(a?.name||'Compte')+(t.repeat!=='none'?' · Récurrent':'');
  return '<div class="row exp-row '+(t.paid?'done':'')+'"><label class="check-wrap"><input type="checkbox" class="check" data-check="'+E(t.key)+'" '+(t.paid?'checked':'')+' aria-label="'+E((t.paid?'Annuler la validation de ':'Valider ')+t.name)+'"></label><button class="item-edit" data-action="edit" data-key="'+E(t.key)+'" aria-label="Modifier '+E(t.name)+'"><div class="info"><div class="name">'+E(name)+'</div><div class="mini '+(isLate?'late':'')+'">'+E(subtitle)+'</div></div><div class="money '+(t.type==='income'?'green':'')+'">'+(t.type==='income'?'+':'')+E(cash(t.amount,currency))+'</div></button></div>'
}
function listRows(rows,emptyText='Aucune opération prévue.'){return '<div class="card">'+(rows.length?rows.map(itemRow).join(''):empty(emptyText))+'</div>'}
function group(title,rows,currency='Ar'){
  let total=rows.reduce((s,t)=>s+t.amount,0),paid=rows.filter(t=>t.paid).reduce((s,t)=>s+t.amount,0);
  return section(title,'<span class="value mono">'+E(cash(total,currency))+'</span>')+'<div class="card"><div class="group-totals '+(currency==='EUR'?'eur':'')+'"><span>Payé : '+E(cash(paid,currency))+'</span><span>Reste : '+E(cash(total-paid,currency))+'</span></div>'+(rows.length?rows.map(itemRow).join(''):empty('Aucune dépense prévue.'))+'</div>'
}
function savingsInfo(rows){
  const saving=accs().filter(a=>a.saving),total=C.accountTotal(state,saving,rows),rate=sets().rate,goal=sets().target;
  // Native euro amounts remain visible even without an exchange rate.
  const euro=total.ar===0?total.eur:rate?total.eur+total.ar/rate:null;
  const pct=goal&&euro!==null?Math.max(0,Math.min(100,euro/goal*100)):0;
  return {saving,total,euro,goal,pct}
}
function savingsCard(rows){
  const x=savingsInfo(rows);
  let amount=x.euro===null?sumText(x.total):cash(x.euro,'EUR');
  return '<div class="card pad"><div style="display:flex;align-items:baseline;justify-content:space-between;gap:9px"><strong class="green mono">'+E(amount)+'</strong><small>'+(x.goal?'Objectif '+E(cash(x.goal,'EUR')):'Objectif à définir')+'</small></div>'+(x.goal?'<div class="progress" role="progressbar" aria-label="Progression de l’épargne" aria-valuenow="'+Math.round(x.pct)+'" aria-valuemin="0" aria-valuemax="100"><span style="width:'+x.pct+'%"></span></div><div class="progress-line"><span>'+(x.euro===null?'Taux manquant':Math.round(x.pct)+' % atteint')+'</span><span>'+(x.euro===null?'':'Reste '+E(cash(Math.max(0,x.goal-x.euro),'EUR')))+'</span></div>':'<div class="help">Définis un objectif dans les paramètres.</div>')+(x.total.missing?'<div class="help">Solde(s) d’épargne à compléter.</div>':'')+'</div>'
}
function setupNotice(){let incomplete=accs().some(a=>a.opening===null);
  return incomplete||!sets().rate?'<div class="notice">Pour commencer, '+(incomplete?'renseigne tes soldes de départ':'')+(incomplete&&!sets().rate?' et ':'')+(!sets().rate?'indique ton taux de change':'')+'.<br>'+link('Configurer Nest','settings')+'</div>':''
}
function renderHome(){
  let m=summary(),current=month===C.monthStart(today()),due=current?m.overdue.concat(m.expenses.filter(t=>!t.paid)):m.expenses.filter(t=>!t.paid),result=m.incomeTotal.converted===null||m.expTotal.converted===null?null:m.incomeTotal.converted-m.expTotal.converted;
  const v=current?m.available:result;
  return monthbar()+setupNotice()+'<div class="hero"><div class="hero-label">'+(current?'Disponible après échéances prévues':'Solde prévisionnel du budget du mois')+'</div><div class="hero-value '+(v===null?'empty-value':v<0?'negative':'')+'">'+E(v===null?'À compléter':cash(v))+'</div><div class="hero-sub">'+(current?'Solde courant '+E(sumText(m.balance))+' · à payer '+E(sumText(m.due))+(sets().reserve?' · réserve '+E(cash(sets().reserve)):''):'Revenus prévus moins dépenses prévues')+'</div></div><div class="metrics"><div class="metric"><small>Revenus prévus</small><strong class="green mono">'+E(totalText(m.incomeTotal))+'</strong><small>Reçus : '+E(sumText(m.incomePaid))+'</small></div><div class="metric"><small>Dépenses prévues</small><strong class="mono">'+E(totalText(m.expTotal))+'</strong><small>Payées : '+E(sumText(m.expPaid))+'</small></div></div><div class="home-grid"><div>'+section('Mes comptes',link('Voir tout →','accounts'))+'<div class="card">'+accs().map(a=>accountRow(a,m.ledger)).join('')+'</div></div><div>'+section('À payer',link('Voir tout →','budget'))+listRows(due.slice(0,5),'Aucune dépense à payer pour ce mois.')+section('Épargne',link('Voir tout →','saving'))+savingsCard(m.ledger)+'</div></div>'
}
function renderBudget(){
  const m=summary(),exp=budgetType==='expense',total=exp?m.expTotal:m.incomeTotal,paid=exp?m.expPaid:m.incomePaid,remaining={ar:total.ar-paid.ar,eur:total.eur-paid.eur};
  const header=section('Budget',btn('+ Ajouter','add','', 'data-type="'+budgetType+'"'))+monthbar()+'<div class="segments"><button data-budget="expense" aria-pressed="'+exp+'">Dépenses</button><button data-budget="income" aria-pressed="'+(!exp)+'">Revenus</button></div>';
  const hero='<div class="hero"><div class="hero-label">'+(exp?'Total général prévu':'Total des revenus prévus')+(total.eur&&total.converted!==null?' (équivalent Ar)':'')+'</div><div class="hero-value">'+(total.eur&&total.converted!==null?'≈ ':'')+E(totalText(total))+'</div><div class="hero-sub">'+(total.eur?E(sumText(total))+' · '+E(convertedNote(total))+'<br>':'')+(exp?'Payé : ':'Reçu : ')+E(sumText(paid))+' · Reste : '+E(sumText(remaining))+'</div></div>';
  if(!exp)return header+hero+section('Revenus du mois')+listRows(m.income)+ '<div class="actions">'+btn('+ Ajouter un revenu','add','primary wide','data-type="income"')+'</div>';
  return header+hero+group('Dépenses fixes',m.groups.fixed)+group('Dépenses mensuelles',m.groups.monthly)+group('Dépenses Revolut',m.groups.revolut,'EUR')+
    (m.overdue.length?section('Dépenses non payées des mois précédents')+listRows(m.overdue)+'<p class="help">Non incluses dans le total du mois sélectionné.</p>':'')+'<div class="actions">'+btn('+ Ajouter une dépense','add','primary wide','data-type="expense"')+'</div>'
}
function renderAccounts(){
  const m=summary(),all=accs();
  if(accountId&&acc(accountId)){
    let a=acc(accountId),b=C.balance(state,accountId,m.ledger),r=m.rows.filter(t=>t.account===accountId||t.toAccount===accountId),actual=a.bankActual??null,diff=actual===null||b===null?null:actual-b;
    return '<button class="link" data-action="all-accounts">← Tous les comptes</button>'+section(a.name,link('Modifier','settings'))+'<div class="hero"><div class="hero-label">Solde suivi ('+curLabel(a.currency)+')</div><div class="hero-value '+(b===null?'empty-value':'')+'">'+E(moneyOrEmpty(b,a.currency))+'</div><div class="hero-sub">'+(b!==null&&a.currency==='EUR'&&sets().rate?'≈ '+E(cash(b*sets().rate)):'Solde de départ + opérations validées')+'</div></div>'+
    section('Comparer avec la banque')+'<div class="card pad"><form id="bank-form" class="fields"><label class="field"><span>Solde bancaire constaté ('+curLabel(a.currency)+')</span><input type="number" step="any" inputmode="decimal" name="actual" value="'+E(actual??'')+'" placeholder="Solde du relevé" required></label><button class="btn wide" type="submit">Enregistrer le contrôle</button></form>'+
    (actual!==null?'<p class="help">Dernier contrôle : '+E(a.bankDate||'')+' · Écart : '+E(diff===null?'solde initial manquant':cash(diff,a.currency))+'</p>':'')+'</div>'+section('Opérations du mois')+monthbar()+listRows(r)+ '<div class="actions">'+btn('+ Ajouter une opération','add','wide','data-account="'+E(a.id)+'"')+'</div>';
  }
  let t=C.accountTotal(state,all,m.ledger);
  return section('Mes comptes')+'<div class="hero"><div class="hero-label">Total suivi de tous les comptes</div><div class="hero-value">'+E(t.converted===null?sumText(t):cash(t.converted))+'</div><div class="hero-sub">'+E(sumText(t))+(t.missing?' · '+t.missing+' solde(s) à renseigner':'')+'</div></div><div class="card">'+all.map(a=>accountRow(a,m.ledger)).join('')+'</div><div class="actions">'+btn('Modifier les soldes et comptes','settings','wide')+'</div>'
}
function renderSaving(){
  const m=summary(),x=savingsInfo(m.ledger);
  return section('Mon épargne')+'<div class="hero"><div class="hero-label">Déjà de côté</div><div class="hero-value">'+E(x.euro===null?sumText(x.total):cash(x.euro,'EUR'))+'</div><div class="hero-sub">'+E(sumText(x.total))+(x.total.missing?' · soldes incomplets':'')+'</div></div>'+
  section('Objectif',link('Modifier','settings'))+savingsCard(m.ledger)+section('Comptes d’épargne')+'<div class="card">'+(x.saving.length?x.saving.map(a=>accountRow(a,m.ledger)).join(''):empty('Sélectionne les comptes d’épargne dans les paramètres.'))+'</div>'
}
function renderNotes(){let n=C.notes(state);return section('Mes notes',btn('+ Nouvelle note','new-note','primary'))+'<div class="stack">'+(n.length?n.map(x=>'<div class="card"><button class="note-card" data-action="edit-note" data-id="'+E(x.id||x.key.slice(5))+'"><div class="name">'+E(x.title||'Sans titre')+'</div><div class="note-body">'+E(x.text||'Note vide')+'</div></button></div>').join(''):'<div class="card pad"><h3>Ton espace de notes</h3><p class="help">Garde ici tes prix de référence, tes listes et tes informations utiles, indépendamment du budget.</p>'+btn('Créer une note','new-note','primary wide')+'</div>')+'</div>'}
function syncPanel(){return '<div class="form-card"><h3>Synchronisation entre appareils</h3><p class="status-line" id="sync-status">'+E(cloud.status)+'</p>'+(cloud.connected?'<div class="actions">'+btn('Synchroniser','sync','primary')+btn('Déconnecter','logout')+'</div>':'<form id="login-form" class="fields"><label class="field"><span>E-mail</span><input name="email" type="email" autocomplete="username" required></label><label class="field"><span>Mot de passe</span><input name="password" type="password" autocomplete="current-password" required></label><div class="form-error" id="login-error" role="alert" hidden></div><button class="btn primary wide" type="submit">Connecter mon compte</button></form>')+'<p class="help">Utilise le compte Nest partagé après avoir créé la table Nest dans Supabase. Aucune connexion bancaire. En mode local, exporte régulièrement une sauvegarde. · Version 1.0.1</p></div>'}
function usedAccount(id){return C.items(state).some(t=>t.account===id||t.toAccount===id)}
function renderSettings(){
  let s=sets();
  return '<div class="page-title"><h1>Paramètres</h1></div><form id="settings-form" class="fields"><div class="form-card fields"><h3>Budget et conversion</h3><label class="field"><span>Date des soldes de départ</span><input type="date" name="start" min="2000-01-01" max="2100-12-31" value="'+E(s.startDate)+'" required></label><div class="split"><label class="field"><span>1 € vaut (Ar)</span><input type="number" min="0.01" step="any" inputmode="decimal" name="rate" placeholder="À renseigner" value="'+E(s.rate??'')+'"></label><label class="field"><span>Objectif épargne (€)</span><input type="number" min="0.01" step="any" inputmode="decimal" name="target" placeholder="À renseigner" value="'+E(s.target??'')+'"></label></div><label class="field"><span>Réserve à laisser sur les comptes (Ar)</span><input type="number" min="0" step="1" name="reserve" inputmode="numeric" value="'+E(s.reserve||0)+'"></label><small>Le taux est manuel. Les soldes de départ représentent les comptes avant les opérations saisies à partir de la date choisie.</small><label class="field"><span>Catégories de dépenses (une par ligne)</span><textarea name="categories" rows="5" maxlength="8000">'+E((s.categories||C.CATEGORIES).join('\n'))+'</textarea></label></div>'+
  section('Soldes de départ et comptes')+'<div class="setting-grid">'+accs().map(a=>'<div class="setting-account fields"><div class="account-title"><span class="dot" style="background:'+E(safeColor(a.color))+'"></span><h3>'+E(a.name)+'</h3></div><label class="field"><span>Nom</span><input name="name-'+E(a.id)+'" value="'+E(a.name)+'" required maxlength="80"></label><div class="split"><label class="field"><span>Devise</span><select name="cur-'+E(a.id)+'" '+(a.id==='revolut'||usedAccount(a.id)?'disabled':'')+'><option value="Ar" '+(a.currency==='Ar'?'selected':'')+'>Ar</option><option value="EUR" '+(a.currency==='EUR'?'selected':'')+'>€</option></select></label><label class="field"><span>Solde initial</span><input type="number" step="any" inputmode="decimal" name="open-'+E(a.id)+'" value="'+E(a.opening??'')+'" placeholder="À renseigner"></label></div><label class="check-label"><input type="checkbox" class="check" name="save-'+E(a.id)+'" '+(a.saving?'checked':'')+'>Compte d’épargne</label></div>').join('')+'</div><button type="submit" class="btn primary wide">Enregistrer les paramètres</button></form>'+
  '<div class="space">'+syncPanel()+'</div><div class="space form-card"><h3>Sauvegarde et export</h3><div class="actions">'+btn('Exporter sauvegarde JSON','backup')+btn('Importer JSON','import')+'</div><div class="actions">'+btn('Exporter le mois en CSV','export-csv','wide')+'</div><p class="help">La sauvegarde JSON contient les comptes, opérations, échéances validées, paramètres et notes. Le CSV est utilisable dans Excel.</p></div><p class="help" style="text-align:center;margin-top:15px">Nest · Version 1.0</p>'
}
function render(){
  document.querySelectorAll('.bottom-nav [data-page]').forEach(b=>b.dataset.page===page?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
  let html=page==='home'?renderHome():page==='budget'?renderBudget():page==='accounts'?renderAccounts():page==='saving'?renderSaving():page==='notes'?renderNotes():renderSettings();
  app.innerHTML=(initialError?'<div class="notice">'+E(initialError)+'</div>':'')+(storageError?'<div class="notice">'+E(storageError)+'</div>':'')+html;
}
function go(p){page=p;accountId=null;render();window.scrollTo({top:0,behavior:'instant'})}
function showDialog(title,html){$('#dialog-title').textContent=title;body.innerHTML=html;dialog.showModal();dialog.scrollTop=0}
function closeDialog(){if(dialog.open)dialog.close();editing=null}
const newDate=()=>month===C.monthStart(today())?today():C.monthStart(month);
const categories=type=>type==='income'?['Allocation mensuelle','Salaire magazine','Salaire','Remboursement','Autres revenus']:(sets().categories?.length?sets().categories:C.CATEGORIES);
const opts=(arr,val)=>(val&&!arr.includes(val)?[val,...arr]:arr).map(x=>'<option value="'+E(x)+'" '+(x===val?'selected':'')+'>'+E(x)+'</option>').join('');
function optionAccounts(type,id){
  let aa=accs().filter(a=>type!=='expense'||a.currency==='Ar'||a.id==='revolut');
  return aa.map(a=>'<option value="'+E(a.id)+'" '+(a.id===id?'selected':'')+'>'+E(a.name)+' ('+curLabel(a.currency)+')</option>').join('');
}
function draft(t,type='expense',a='bmoi'){
  return t?{...t}:{type,name:'',account:a,amount:'',date:newDate(),repeat:'none',nature:'monthly',paid:false,note:'',category:type==='income'?'Allocation mensuelle':'Alimentation',toAccount:'pierre',received:''}
}
function baseFields(v){
  return '<label class="field"><span>Type</span><select name="type"><option value="expense" '+(v.type==='expense'?'selected':'')+'>Dépense</option><option value="income" '+(v.type==='income'?'selected':'')+'>Revenu</option><option value="transfer" '+(v.type==='transfer'?'selected':'')+'>Transfert interne</option></select></label>'+
    '<label class="field"><span>Compte</span><select name="account">'+optionAccounts(v.type,v.account)+'</select></label>'+
    '<label class="field" id="nature-field"><span>Nature de la dépense</span><select name="nature"><option value="monthly" '+(v.nature==='monthly'?'selected':'')+'>Dépense mensuelle / variable</option><option value="fixed" '+(v.nature==='fixed'?'selected':'')+'>Dépense fixe</option></select></label>'+
    '<label class="field"><span>Libellé</span><input name="name" value="'+E(v.name)+'" required maxlength="160" placeholder="Ex. Courses" list="operation-suggestions"></label><datalist id="operation-suggestions">'+['Allocation mensuelle','Salaire magazine','Courses','Internet','Spotify','Netflix','Couches','Padel','Natation','Litière','Électricité / eau','Frais bancaires','Assurance','Google'].map(x=>'<option value="'+E(x)+'"></option>').join('')+'</datalist>'+
    '<label class="field"><span id="amount-label">Montant</span><input name="amount" value="'+E(v.amount)+'" type="number" min="0.01" step="any" inputmode="decimal" placeholder="0" required></label>'+
    '<div id="transfer-fields" class="fields"><label class="field"><span>Vers le compte</span><select name="toAccount">'+optionAccounts('transfer',v.toAccount)+'</select></label><label class="field"><span id="received-label">Montant reçu</span><input name="received" value="'+E(v.received??'')+'" type="number" min="0.01" step="any" inputmode="decimal"></label><small>Le transfert change les soldes sans être compté dans les revenus ni les dépenses.</small></div>'+
    '<div class="split"><label class="field"><span>Date prévue</span><input name="date" type="date" min="'+E(sets().startDate)+'" max="2100-12-31" value="'+E(v.date<sets().startDate?sets().startDate:v.date)+'" required></label><label class="field"><span>Répétition</span><select name="repeat">'+Object.entries(C.RECURRENCES).map(([k,l])=>'<option value="'+k+'" '+(k===v.repeat?'selected':'')+'>'+E(l)+'</option>').join('')+'</select></label></div>'+
    '<label class="field" id="category-field"><span>Catégorie</span><select name="category">'+opts(categories(v.type),v.category)+'</select></label><label class="field"><span>Note (facultatif)</span><textarea name="note" maxlength="5000" style="min-height:65px">'+E(v.note||'')+'</textarea></label><label class="check-label"><input class="check" type="checkbox" name="paid" '+(v.paid?'checked':'')+'>Déjà payé, reçu ou transféré</label>'
}
function refreshTxForm(change=''){
  const f=$('#tx-form');if(!f||f.dataset.recurring==='true')return;
  let type=f.elements.type.value,prev=f.elements.account.value;
  if(change==='type')f.elements.account.innerHTML=optionAccounts(type,prev);
  const a=acc(f.elements.account.value),b=acc(f.elements.toAccount.value),transfer=type==='transfer',isExpense=type==='expense';
  const field=$('#nature-field');field.hidden=!isExpense||a?.id==='revolut';
  $('#amount-label').textContent='Montant'+(transfer?' envoyé':'')+' ('+curLabel(a.currency)+')';
  $('#transfer-fields').hidden=!transfer;f.elements.toAccount.disabled=!transfer;f.elements.received.disabled=!transfer;f.elements.received.required=transfer;
  $('#received-label').textContent='Montant reçu ('+curLabel(b.currency)+')';
  $('#category-field').hidden=transfer;
  if(change==='type')f.elements.category.innerHTML=opts(categories(type),type==='income'?'Allocation mensuelle':'Alimentation');
  if(change==='nature'&&f.elements.nature.value==='fixed'&&f.elements.repeat.value==='none')f.elements.repeat.value='monthly';
}
function findOccurrence(key){let split=key.lastIndexOf('@'),d=key.slice(split+1);if(!C.validDate(d))return null;return C.occurrences(state,d,d).find(x=>x.key===key)}
function openTransaction(t=null,type='expense',a='bmoi'){
  editing=t;const v=draft(t,type,a),recurring=t&&t.repeat!=='none';
  if(recurring){
    showDialog('Modifier une échéance','<form class="fields" id="tx-form" data-recurring="true"><div class="notice">'+E(C.dayTitle(t.date))+' · '+E(acc(t.account)?.name||'')+' · '+E(C.RECURRENCES[t.repeat])+'</div><label class="field"><span>Libellé</span><input name="name" maxlength="160" value="'+E(t.name)+'" required></label><label class="field"><span>Montant ('+curLabel(t.currency)+')</span><input name="amount" type="number" min="0.01" step="any" inputmode="decimal" value="'+E(t.amount)+'" required></label>'+
      (t.type==='transfer'?'<label class="field"><span>Montant reçu ('+curLabel(acc(t.toAccount).currency)+')</span><input name="received" type="number" min="0.01" step="any" value="'+E(t.received)+'" required></label>':'')+
      '<label class="field"><span>Note</span><textarea name="note" maxlength="5000">'+E(t.note||'')+'</textarea></label><label class="check-label"><input class="check" name="paid" type="checkbox" '+(t.paid?'checked':'')+'>Validé</label><label class="field"><span>Appliquer les changements</span><select name="scope"><option value="one">À cette échéance uniquement</option><option value="future">À cette échéance et aux suivantes</option></select></label><button class="btn primary wide" type="submit">Enregistrer</button><div class="actions">'+btn('Supprimer cette échéance','delete-occ','danger', 'type="button"')+btn('Arrêter la répétition ici','stop-series','danger','type="button"')+'</div></form>');
  }else{
    showDialog(t?'Modifier l’opération':'Nouvelle opération','<form class="fields" id="tx-form">'+baseFields(v)+'<button class="btn primary wide" type="submit">Enregistrer</button>'+(t?btn('Supprimer','delete-occ','danger wide','type="button"'):'')+'</form>');
    refreshTxForm();
  }
}
function saveTransaction(f){
  let form=new FormData(f),name=String(form.get('name')||'').trim(),amount=Number(form.get('amount')),note=String(form.get('note')||'').trim(),paid=form.has('paid');
  if(!name||!Number.isFinite(amount)||amount<=0){notify('Vérifie le libellé et le montant.');return}
  let t=editing;
  if(f.dataset.recurring==='true'&&t){
    const fields={name,amount,note,paid,...(t.type==='transfer'?{received:Number(form.get('received'))}:{})};
    if(form.get('scope')==='future'){
      // Split the series at the selected occurrence without rewriting earlier months.
      let old=C.get(state,'tx:'+t.id),nextId=C.uid(),next={...old,...fields,id:nextId,date:t.date};
      if(t.date===old.date){
        C.setRecord(state,'tx:'+t.id,{...old,...fields},device);
        C.occurrenceEdit(state,t,fields,device);
      }else{
        C.setRecord(state,'tx:'+t.id,{...old,endDate:C.shiftDay(t.date,-1)},device);
        C.setRecord(state,'tx:'+nextId,next,device);
        for(const [key,r] of Object.entries(state.records)){
          if(key.startsWith('occ:'+t.id+'@')&&!r.deleted&&key.split('@')[1]>=t.date){
            const d=key.split('@')[1];C.setRecord(state,'occ:'+nextId+'@'+d,r.value,device);C.deleteRecord(state,key,device);
          }
        }
        C.setRecord(state,'occ:'+nextId+'@'+t.date,{...(C.get(state,'occ:'+nextId+'@'+t.date)||{}),...fields},device);
      }
    }else C.occurrenceEdit(state,t,fields,device);
  }else{
    let type=String(form.get('type')),account=String(form.get('account')),a=acc(account),date=String(form.get('date')),id=t?.id||C.uid();
    if(!a||!C.validDate(date)||date<sets().startDate){notify('Choisis une date à partir des soldes de départ.');return}
    let obj={id,type,name,amount,account,currency:a.currency,date,repeat:String(form.get('repeat')),nature:form.get('nature')==='fixed'?'fixed':'monthly',category:String(form.get('category')||''),note,paid};
    if(type==='expense'&&a.id!=='revolut'&&a.currency!=='Ar'){notify('Les dépenses hors Revolut sont en ariary.');return}
    if(type==='transfer'){let toAccount=String(form.get('toAccount')),received=Number(form.get('received'));if(toAccount===account||!acc(toAccount)||!Number.isFinite(received)||received<=0){notify('Choisis deux comptes différents et un montant reçu.');return}obj.toAccount=toAccount;obj.received=received;obj.category='Transfert'}
    if(t)C.deleteRecord(state,'occ:'+t.key,device);
    C.setRecord(state,'tx:'+id,obj,device);month=C.monthStart(date);budgetType=type==='income'?'income':'expense';if(!t){page=type==='transfer'?'accounts':'budget';accountId=null;}
  }
  const ok=persist();closeDialog();render();if(ok)notify('Opération enregistrée');
}
function openNote(id=null){let n=id?C.get(state,'note:'+id):null;editing={noteId:id};showDialog(n?'Modifier la note':'Nouvelle note','<form class="fields" id="note-form"><label class="field"><span>Titre</span><input name="title" required maxlength="160" placeholder="Ex. Prix des courses" value="'+E(n?.title||'')+'"></label><label class="field"><span>Note</span><textarea name="text" maxlength="50000" rows="9" placeholder="Écris ici…">'+E(n?.text||'')+'</textarea></label><button class="btn primary wide" type="submit">Enregistrer</button>'+(id?btn('Supprimer la note','delete-note','danger wide','type="button"'):'')+'</form>')}
function deleteOccurrence(stop=false){
  let t=editing;if(!t)return;
  if(!confirm(stop?'Arrêter cette série à partir de cette date ? Les échéances antérieures sont conservées.':'Supprimer cette opération ?'))return;
  if(stop){const tx=C.get(state,'tx:'+t.id);if(t.date===tx.date)C.deleteRecord(state,'tx:'+t.id,device);else C.setRecord(state,'tx:'+t.id,{...tx,endDate:C.shiftDay(t.date,-1)},device)}
  else if(t.repeat==='none')C.deleteRecord(state,'tx:'+t.id,device);
  else C.occurrenceEdit(state,t,{cancelled:true},device);
  const ok=persist();closeDialog();render();if(ok)notify('Modification enregistrée');
}
function download(text,name,type){let blob=new Blob([text],{type}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500)}
function exportBackup(){download(JSON.stringify({app:'Nest',exportedAt:new Date().toISOString(),...state},null,2),'Nest-sauvegarde-'+today()+'.json','application/json');notify('Sauvegarde préparée')}
function exportCSV(){download(C.csv(summary().rows.map(t=>({...t,accountName:acc(t.account)?.name,toAccountName:acc(t.toAccount)?.name}))),'Nest-'+month.slice(0,7)+'.csv','text/csv;charset=utf-8');notify('Export du mois préparé')}
const cloud=new NestCloud({getData:()=>state,onData:d=>{state=d;persist(false);if(!dialog.open&&page!=='settings')render()},onStatus:s=>{let el=$('#sync-status');if(el)el.textContent=s}});
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b||b.disabled)return;
  if(b.dataset.page){e.preventDefault();go(b.dataset.page);return}
  if(b.dataset.budget){budgetType=b.dataset.budget;render();return}
  const action=b.dataset.action;if(!action)return;e.preventDefault();
  switch(action){
    case 'prev-month':month=C.shiftMonth(month,-1);render();break;
    case 'next-month':month=C.shiftMonth(month,1);render();break;
    case 'this-month':month=C.monthStart(today());render();break;
    case 'settings':go('settings');break;
    case 'add':openTransaction(null,b.dataset.type||'expense',b.dataset.account||'bmoi');break;
    case 'edit':{let t=findOccurrence(b.dataset.key);if(t)openTransaction(t);break}
    case 'close':closeDialog();break;
    case 'account':accountId=b.dataset.id;page='accounts';render();window.scrollTo({top:0,behavior:'instant'});break;
    case 'all-accounts':accountId=null;render();break;
    case 'new-note':openNote();break;
    case 'edit-note':openNote(b.dataset.id);break;
    case 'delete-note':if(editing?.noteId&&confirm('Supprimer cette note ?')){C.deleteRecord(state,'note:'+editing.noteId,device);persist();closeDialog();render()}break;
    case 'delete-occ':deleteOccurrence(false);break;
    case 'stop-series':deleteOccurrence(true);break;
    case 'backup':exportBackup();break;
    case 'export-csv':exportCSV();break;
    case 'import':$('#import-file').click();break;
    case 'sync':cloud.sync();break;
    case 'logout':if(cloud.logout())render();else notify('Synchronisation en cours. Réessaie dans un instant.');break;
  }
});
document.addEventListener('change',e=>{
  const el=e.target;if(el.dataset.check){let t=findOccurrence(el.dataset.check);if(t){C.occurrenceEdit(state,t,{paid:el.checked},device);persist();render()}return}
  if(el.form?.id==='tx-form'&&['type','account','toAccount','nature'].includes(el.name))refreshTxForm(el.name);
});
document.addEventListener('submit',async e=>{
  e.preventDefault();const f=e.target,fd=new FormData(f);
  if(f.id==='tx-form'){saveTransaction(f);return}
  if(f.id==='note-form'){const id=editing?.noteId||C.uid(),title=String(fd.get('title')||'').trim();if(!title){notify('Indique un titre.');return}C.setRecord(state,'note:'+id,{id,title,text:String(fd.get('text')||'')},device);const ok=persist();closeDialog();render();if(ok)notify('Note enregistrée');return}
  if(f.id==='settings-form'){
    let start=String(fd.get('start'));if(!C.validDate(start)){notify('Date invalide');return}
    if(start!==sets().startDate&&C.items(state).some(t=>t.date<start)&&!confirm('Certaines opérations antérieures à cette nouvelle date ne seront plus comptabilisées dans les soldes. Continuer ?'))return;
    let rate=fd.get('rate')===''?null:Number(fd.get('rate')),target=fd.get('target')===''?null:Number(fd.get('target')),reserve=Number(fd.get('reserve')||0);
    let categories=[...new Set(String(fd.get('categories')||'').split(/\r?\n/).map(x=>x.trim().slice(0,80)).filter(Boolean))].slice(0,100);if(!categories.length)categories=C.CATEGORIES.slice();C.setRecord(state,'settings',{startDate:start,rate,target,reserve,categories},device);
    for(const a of accs()){let opening=fd.get('open-'+a.id)===''?null:Number(fd.get('open-'+a.id)),name=String(fd.get('name-'+a.id)||a.name).trim();C.setRecord(state,'account:'+a.id,{...a,name:name||a.name,currency:fd.get('cur-'+a.id)||a.currency,opening,saving:fd.has('save-'+a.id)},device)}
    const ok=persist();render();if(ok)notify('Paramètres enregistrés');return;
  }
  if(f.id==='bank-form'){let a=acc(accountId);if(!a)return;C.setRecord(state,'account:'+a.id,{...a,bankActual:Number(fd.get('actual')),bankDate:today()},device);const ok=persist();render();if(ok)notify('Contrôle enregistré');return}
  if(f.id==='login-form'){
    let error=$('#login-error'),button=f.querySelector('button[type=submit]');button.disabled=true;error.hidden=true;
    try{await cloud.login(String(fd.get('email')),String(fd.get('password')));render();notify('Compte connecté')}
    catch(err){
      let msg='Connexion impossible. Réessaie ou vérifie Internet.';
      if(err.message?.startsWith('Cet appareil'))msg=err.message;
      else if(err.code==='invalid_credentials')msg='Adresse e-mail ou mot de passe incorrect (invalid_credentials).';
      else if(err.code==='email_not_confirmed')msg='Adresse e-mail non confirmée (email_not_confirmed).';
      else if(err.status===429)msg='Trop de tentatives. Réessaie plus tard (HTTP 429).';
      else if(err.status)msg='Connexion refusée (HTTP '+err.status+(err.code?' · '+err.code:'')+').';
      else if(err instanceof TypeError)msg='Connexion au serveur impossible. Vérifie Internet (erreur réseau).';
      error.textContent=msg;error.hidden=false;button.disabled=false
    }
  }
});
$('#import-file').addEventListener('change',async e=>{
  let file=e.target.files?.[0];e.target.value='';if(!file)return;
  try{let incoming=JSON.parse(await file.text());if(!C.validateData(incoming))throw Error('format');if(!confirm('Importer cette sauvegarde ? Les données seront fusionnées, en conservant la version la plus récente de chaque élément.'))return;state=C.mergeData(state,{schema:incoming.schema,records:incoming.records});persist();render();notify('Sauvegarde importée')}
  catch{notify('Fichier de sauvegarde Nest invalide.')}
});
dialog.addEventListener('cancel',()=>{editing=null});
window.addEventListener('online',()=>cloud.sync());
document.addEventListener('visibilitychange',()=>{if(!document.hidden)cloud.sync()});
setInterval(()=>cloud.sync(),30000);
render();persist(false);cloud.sync();
if('serviceWorker'in navigator&&location.protocol.startsWith('http'))navigator.serviceWorker.register('./sw.js').catch(()=>{});

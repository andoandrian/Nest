export const SCHEMA=1;
export const CATEGORIES=['Alimentation','Abonnements','Maison','Électricité / eau','Internet','Enfants','Bébé','Sport','Transport','Santé','Animaux','Loisirs','Shopping','Frais bancaires','Épargne','Autres'];
export const DEFAULT_ACCOUNTS=[
  {id:'bmoi',name:'BMOI principal',currency:'Ar',opening:null,saving:false,color:'#8ba691'},
  {id:'pierre',name:'BMOI Pierre',currency:'Ar',opening:null,saving:true,color:'#b6c5ad'},
  {id:'revolut',name:'Revolut',currency:'EUR',opening:null,saving:true,color:'#a9a5c2'},
  {id:'boa',name:'BOA',currency:'EUR',opening:null,saving:true,color:'#c9b896'},
  {id:'mvola',name:'MVola',currency:'Ar',opening:null,saving:false,color:'#d7be78'}
];
export const RECURRENCES={none:'Une seule fois',weekly:'Chaque semaine',monthly:'Chaque mois',quarterly:'Tous les 3 mois',annual:'Chaque année'};
export const fmt=(n,c='Ar')=>n===null||!Number.isFinite(n)?'À renseigner':new Intl.NumberFormat('fr-FR',{maximumFractionDigits:c==='EUR'?2:0}).format(Math.abs(n)).replace(/\u202f/g,'\u00a0')+' '+(c==='EUR'?'€':'Ar');
export const signed=(n,c='Ar')=>n===null||!Number.isFinite(n)?'À renseigner':(n<0?'−':'')+fmt(n,c);
export const ymd=(d=new Date())=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
export const dateUTC=s=>new Date(s+'T12:00:00Z');
export function shiftDay(s,n){let d=dateUTC(s);d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
export function monthStart(s){return s.slice(0,7)+'-01'}
export function shiftMonth(s,n){let d=dateUTC(monthStart(s));d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,10)}
export const monthEnd=s=>shiftDay(shiftMonth(s,1),-1);
export const monthTitle=s=>dateUTC(monthStart(s)).toLocaleDateString('fr-FR',{month:'long',year:'numeric',timeZone:'UTC'});
export const dayTitle=s=>dateUTC(s).toLocaleDateString('fr-FR',{day:'numeric',month:'short',timeZone:'UTC'});
export const uid=()=>globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
export const clone=x=>JSON.parse(JSON.stringify(x));
export function makeDefault(today=ymd()){
  let records={settings:{stamp:0,device:'',value:{startDate:monthStart(today),rate:null,target:null,reserve:0,categories:CATEGORIES.slice()}}};
  DEFAULT_ACCOUNTS.forEach(a=>records['account:'+a.id]={stamp:0,device:'',value:clone(a)});
  return {schema:SCHEMA,records};
}
export function get(data,key){const r=data.records[key];return r&&!r.deleted?r.value:null;}
export function entries(data,prefix){return Object.entries(data.records).filter(([k,r])=>k.startsWith(prefix)&&!r.deleted).map(([key,r])=>({key,...r.value}));}
export function settings(data){return get(data,'settings')||makeDefault().records.settings.value;}
export const accounts=data=>entries(data,'account:').map(a=>({...a,id:a.id||a.key.slice(8)})).sort((a,b)=>{let ai=DEFAULT_ACCOUNTS.findIndex(x=>x.id===a.id),bi=DEFAULT_ACCOUNTS.findIndex(x=>x.id===b.id);return (ai<0?100:ai)-(bi<0?100:bi)||a.name.localeCompare(b.name)});
export const account=(data,id)=>get(data,'account:'+id);
export const items=data=>entries(data,'tx:');
export const notes=data=>entries(data,'note:').sort((a,b)=>a.title.localeCompare(b.title));
function nextStamp(data){let max=0;for(const r of Object.values(data.records))max=Math.max(max,r.stamp||0);return Math.max(Date.now(),max+1);}
export function setRecord(data,key,value,device){data.records[key]={stamp:nextStamp(data),device,value:clone(value)};return data}
export function deleteRecord(data,key,device){data.records[key]={stamp:nextStamp(data),device,deleted:true};return data}
export function mergeData(a,b){let out={schema:SCHEMA,records:{...a.records}};for(const [k,r] of Object.entries(b.records)){let old=out.records[k];if(!old||r.stamp>old.stamp||(r.stamp===old.stamp&&String(r.device||'')>=String(old.device||'')))out.records[k]=clone(r)}return out}
function stable(value){if(Array.isArray(value))return value.map(stable);if(value&&typeof value==="object")return Object.fromEntries(Object.keys(value).sort().map(k=>[k,stable(value[k])]));return value}
export function canonical(data){return JSON.stringify(stable(data.records))}
export function validDate(x){return typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&x>='2000-01-01'&&x<='2100-12-31'&&Number.isFinite(dateUTC(x).getTime())&&dateUTC(x).toISOString().slice(0,10)===x}
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const nonneg=n=>finite(n)&&n>=0;
const money=n=>finite(n)&&n>0&&n<=1e14;
const short=(s,n=160)=>typeof s==='string'&&s.length<=n;
const cur=c=>c==='Ar'||c==='EUR';
export function validateData(d){
  if(!d||d.schema!==SCHEMA||!d.records||typeof d.records!=='object'||Array.isArray(d.records)||Object.keys(d.records).length>100000)return false;
  for(const [k,r] of Object.entries(d.records)){
    if(!/^(settings|account:[\w-]+|tx:[\w-]+|occ:[\w-]+@\d{4}-\d{2}-\d{2}|note:[\w-]+)$/.test(k)||!r||!Number.isSafeInteger(r.stamp)||r.stamp<0||!short(r.device||'',100))return false;
    if(r.deleted)continue;
    const v=r.value;if(!v||typeof v!=='object')return false;
    if(k==='settings'&&(!validDate(v.startDate)||(v.rate!==null&&!money(v.rate))||(v.target!==null&&!money(v.target))||!nonneg(v.reserve??0)||(v.categories!==undefined&&(!Array.isArray(v.categories)||v.categories.length>100||v.categories.some(x=>!short(x,80))))))return false;
    if(k.startsWith('account:')&&(!short(v.name,80)||!v.name.trim()||!cur(v.currency)||(v.opening!==null&&!finite(v.opening))||typeof v.saving!=='boolean'))return false;
    if(k.startsWith('tx:')&&(!['income','expense','transfer'].includes(v.type)||!short(v.name,160)||!validDate(v.date)||!money(v.amount)||!cur(v.currency)||!short(v.account,100)||!Object.hasOwn(RECURRENCES,v.repeat)||!short(v.note||'',5000)||(v.endDate&&!validDate(v.endDate))||(v.type==='transfer'&&(!short(v.toAccount,100)||!money(v.received)||v.toAccount===v.account))))return false;
    if(k.startsWith('occ:')&&((v.amount!==undefined&&!money(v.amount))||(v.received!==undefined&&!money(v.received))||(v.name!==undefined&&!short(v.name,160))||(v.note!==undefined&&!short(v.note,5000))))return false;
    if(k.startsWith('note:')&&(!short(v.title,160)||!short(v.text,50000)))return false;
  }
  return !!get(d,'settings')&&DEFAULT_ACCOUNTS.every(a=>!!account(d,a.id))&&items(d).every(t=>account(d,t.account)&& (t.type!=='transfer'||account(d,t.toAccount)));
}
function monthlyDate(start,n){let original=dateUTC(start),d=dateUTC(shiftMonth(start,n));let last=dateUTC(monthEnd(ymdUTC(d))).getUTCDate();d.setUTCDate(Math.min(original.getUTCDate(),last));return ymdUTC(d)}
function ymdUTC(d){return d.toISOString().slice(0,10)}
export function scheduledDates(t,from,to){
  let first=t.date,last=t.endDate&&t.endDate<to?t.endDate:to;if(first>last||from>last)return [];
  if(t.repeat==='none')return first>=from?[first]:[];
  let out=[];
  if(t.repeat==='weekly'){
    let days=Math.floor((dateUTC(from)-dateUTC(first))/86400000),n=Math.max(0,Math.ceil(days/7)),d=shiftDay(first,n*7);
    while(d<=last){if(d>=from)out.push(d);d=shiftDay(d,7)}
  }else{
    const step={monthly:1,quarterly:3,annual:12}[t.repeat];if(!step)return[];
    const months=(Number(from.slice(0,4))-Number(first.slice(0,4)))*12+Number(from.slice(5,7))-Number(first.slice(5,7));
    let n=Math.max(0,Math.floor(months/step))*step,d=monthlyDate(first,n);
    while(d<=last){if(d>=from)out.push(d);n+=step;d=monthlyDate(first,n)}
  }
  return out;
}
export function occurrences(data,from,to){
  const out=[];
  for(const t of items(data)){
    const id=t.id||t.key.slice(3);
    for(const d of scheduledDates(t,from,to)){
      let key=id+'@'+d,o=get(data,'occ:'+key)||{};
      if(o.cancelled)continue;
      out.push({...t,...o,id,key,scheduled:d,date:d,paid:typeof o.paid==='boolean'?o.paid:d===t.date&&!!t.paid});
    }
  }
  return out.sort((a,b)=>a.date.localeCompare(b.date)||a.name.localeCompare(b.name));
}
export const ledgerEnd=(data,today=ymd())=>{
  let dates=[today,...items(data).map(t=>t.date),...Object.keys(data.records).filter(k=>k.startsWith('occ:')).map(k=>k.split('@')[1])];
  return dates.sort().at(-1);
};
export function ledger(data,today=ymd()){return occurrences(data,settings(data).startDate,ledgerEnd(data,today))}
export function balance(data,id,rows=ledger(data)){
  const a=account(data,id);if(!a||a.opening===null)return null;
  let value=a.opening;
  for(const t of rows.filter(r=>r.paid)){
    if(t.account===id)value+=(t.type==='income'?1:-1)*t.amount;
    if(t.type==='transfer'&&t.toAccount===id)value+=t.received;
  }
  return value;
}
export function groupExpense(t){return t.account==='revolut'?'revolut':t.nature==='fixed'?'fixed':'monthly'}
export function totals(rows,rate){
  const ar=rows.filter(t=>t.currency==='Ar').reduce((s,t)=>s+t.amount,0);
  const eur=rows.filter(t=>t.currency==='EUR').reduce((s,t)=>s+t.amount,0);
  return {ar,eur,converted:eur===0?ar:rate?ar+eur*rate:null};
}
export function accountTotal(data,aa,rows=ledger(data)){
  let ar=0,eur=0,missing=0;
  for(const a of aa){let b=balance(data,a.id,rows);if(b===null){missing++;continue}if(a.currency==='EUR')eur+=b;else ar+=b}
  return {ar,eur,missing,converted:eur===0?ar:settings(data).rate?ar+eur*settings(data).rate:null};
}
export function monthly(data,month,today=ymd()){
  const from=monthStart(month),to=monthEnd(month),start=settings(data).startDate;
  const rows=occurrences(data,from<start?start:from,to),expenses=rows.filter(t=>t.type==='expense'),income=rows.filter(t=>t.type==='income');
  const rate=settings(data).rate,allLedger=ledger(data,today),allAccounts=accounts(data);
  const spend=allAccounts.filter(a=>!a.saving),aggregate=accountTotal(data,spend,allLedger);
  const overdue=occurrences(data,start,shiftDay(from,-1)).filter(t=>!t.paid&&t.type==='expense');
  const pending=expenses.concat(overdue).filter(t=>!t.paid&&spend.some(a=>a.id===t.account));
  const due=totals(pending,rate),available=aggregate.missing||aggregate.converted===null||due.converted===null?null:aggregate.converted-due.converted-(settings(data).reserve||0);
  return {rows,expenses,income,overdue,rate,ledger:allLedger,balance:aggregate,due,available,groups:{fixed:expenses.filter(t=>groupExpense(t)==='fixed'),monthly:expenses.filter(t=>groupExpense(t)==='monthly'),revolut:expenses.filter(t=>groupExpense(t)==='revolut')},expTotal:totals(expenses,rate),expPaid:totals(expenses.filter(t=>t.paid),rate),incomeTotal:totals(income,rate),incomePaid:totals(income.filter(t=>t.paid),rate)};
}
export function occurrenceEdit(data,t,fields,device){const k='occ:'+t.key,old=get(data,k)||{};return setRecord(data,k,{...old,...fields},device)}
export function csv(rows){
  const q=x=>{let v=String(x??'');if(typeof x==='string'&&/^[=+@\-\t\r]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'};
  return '\ufeff'+[['Date','Type','Libellé','Catégorie','Compte','Montant','Devise','Validé','Vers le compte','Montant reçu','Notes'],...rows.map(t=>[t.date,t.type==='expense'?'Dépense':t.type==='income'?'Revenu':'Transfert',t.name,t.category,t.accountName||t.account,t.amount,t.currency==='EUR'?'EUR':'MGA',t.paid?'Oui':'Non',t.toAccountName||t.toAccount||'',t.received??'',t.note])].map(r=>r.map(q).join(';')).join('\r\n');
}

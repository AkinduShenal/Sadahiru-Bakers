import {seed} from './seed.mjs';

export class DomainError extends Error { constructor(message,status=400){super(message);this.status=status;} }
export function assert(ok,msg,status=400){if(!ok)throw new DomainError(msg,status);}
export function integer(n,name,min=0,max=100_000_000_000){assert(Number.isSafeInteger(n)&&n>=min&&n<=max,`${name} is outside the allowed range.`);return n;}
export function decimal(value,places=2){
  const s=String(value).trim(); assert(new RegExp(`^\\d+(?:\\.\\d{1,${places}})?$`).test(s),`Enter a positive number with at most ${places} decimal places.`);
  const [whole,fraction='']=s.split('.'); return integer(Number(whole)*10**places+Number(fraction.padEnd(places,'0')),'Amount');
}
export function roundRatio(n,d){return Number((BigInt(n)+BigInt(d)/2n)/BigInt(d));}
export function today(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Colombo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
export function date(value,latest=today()) {assert(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value,'Choose a valid calendar date.');assert(value>='2020-01-01'&&value<=latest,`Date must be between 2020-01-01 and ${latest}.`);return value;}
function text(v,name,max=150){assert(typeof v==='string'&&v.trim().length>0&&v.trim().length<=max,`${name} is required (maximum ${max} characters).`);return v.trim();}
// Missing fields retain the original workbook policy for old employee records/backups.
export function payRules(e){return {
  basePayMode:e.basePayMode??(e.role==='delivery'?'daily':'monthly'),
  commissionMode:e.commissionMode??(e.role==='delivery'?'flat':'none'),
  commissionBasis:e.commissionBasis??'excess',
  targetCents:e.targetCents,commissionBps:e.commissionBps,
  commissionTiers:e.commissionTiers??[],
  fixedCommissionTiers:e.fixedCommissionTiers??[],
  targetBonusMode:e.targetBonusMode??'none',targetBonusTiers:e.targetBonusTiers??[],
  halfDayMode:e.halfDayMode??'half',halfDayTargetMode:e.halfDayTargetMode??'full'
};}
export function commissionForSales(e,salesCents,override=null,attendanceUnits=null){
  integer(salesCents,'Daily sales');
  assert(override===null||(typeof override==='object'&&!Array.isArray(override)),'Invalid daily commission override.');
  let policy=payRules(e);
  if(override){
    assert(override&&typeof override==='object'&&!Array.isArray(override),'Invalid daily commission override.');
    assert(['excess','all'].includes(override.basis),'Choose the daily commission calculation basis.');
    override={rateBps:integer(override.rateBps,'Daily commission percentage',0,10000),targetCents:integer(override.targetCents,'Daily sales target'),basis:override.basis,reason:text(override.reason,'Reason for daily rate',500)};
    policy={...policy,commissionMode:'flat',commissionBps:override.rateBps,targetCents:override.targetCents,commissionBasis:override.basis};
  }
  const halfTarget=policy.halfDayTargetMode==='half'&&attendanceUnits===1;
  // A manually entered daily target already describes that day; do not halve it again.
  const commissionThreshold=n=>halfTarget&&!override?roundRatio(n,2):n;
  const bonusThreshold=n=>halfTarget?roundRatio(n,2):n;
  const breakdown=[];
  if(policy.commissionMode==='flat'){
    const threshold=commissionThreshold(policy.targetCents);
    const eligibleCents=policy.commissionBasis==='all'?(salesCents>=threshold?salesCents:0):Math.max(0,salesCents-threshold);
    breakdown.push({fromCents:threshold,toCents:null,eligibleCents,rateBps:policy.commissionBps});
  }else if(policy.commissionMode==='tiers'){
    const tiers=policy.commissionTiers.map(t=>({...t,fromCents:commissionThreshold(t.fromCents)}));
    if(policy.commissionBasis==='all'){
      const tier=tiers.filter(t=>salesCents>=t.fromCents).at(-1);
      if(tier)breakdown.push({fromCents:tier.fromCents,toCents:null,eligibleCents:salesCents,rateBps:tier.rateBps});
    }else for(let i=0;i<tiers.length;i++){
      const tier=tiers[i],toCents=tiers[i+1]?.fromCents??null;
      const eligibleCents=Math.max(0,Math.min(salesCents,toCents??salesCents)-tier.fromCents);
      if(eligibleCents>0)breakdown.push({fromCents:tier.fromCents,toCents,eligibleCents,rateBps:tier.rateBps});
    }
  }else if(policy.commissionMode==='fixed'){
    const tier=policy.fixedCommissionTiers.filter(t=>salesCents>=commissionThreshold(t.fromCents)).at(-1);
    if(tier)breakdown.push({fromCents:commissionThreshold(tier.fromCents),toCents:null,eligibleCents:salesCents,amountCents:tier.amountCents});
  }
  // Round the total once per day; rounding each band can create or lose cents.
  const weighted=breakdown.reduce((n,b)=>n+(b.rateBps===undefined?0n:BigInt(b.eligibleCents)*BigInt(b.rateBps)),0n);
  const commissionCents=policy.commissionMode==='fixed'?(breakdown[0]?.amountCents??0):roundRatio(weighted,10000);
  const reached=policy.targetBonusMode==='none'?[]:policy.targetBonusTiers.filter(t=>salesCents>=bonusThreshold(t.fromCents));
  const selected=policy.targetBonusMode==='cumulative'?reached:reached.slice(-1);
  const bonusBreakdown=selected.map(t=>({...t,effectiveTargetCents:bonusThreshold(t.fromCents)}));
  const bonusCents=bonusBreakdown.reduce((n,t)=>n+t.amountCents,0);
  const first=policy.commissionMode==='tiers'?policy.commissionTiers[0]?.fromCents:policy.commissionMode==='fixed'?policy.fixedCommissionTiers[0]?.fromCents:policy.targetCents;
  return {commissionCents,bonusCents,commissionBps:policy.commissionMode==='flat'?policy.commissionBps:null,targetCents:commissionThreshold(first??0),commissionSnapshot:structuredClone(policy),commissionBreakdown:breakdown,commissionOverride:override,bonusBreakdown,attendanceUnits};
}
export function project(events){
  const s=structuredClone(seed);Object.assign(s,{revision:events.at(-1)?.seq||0,events,attendance:[],delivery:[],advances:[],payments:[],invoices:[],production:[],movements:[],settlements:[],voids:[],settings:{business:seed.business}});
  const voided=new Set(events.filter(e=>e.kind==='void').map(e=>e.data.target));
  const maps={employee:'employees',product:'products',material:'materials',location:'locations'};
  for(const e of events){
    if(maps[e.kind]){const a=s[maps[e.kind]],i=a.findIndex(x=>x.id===e.data.id);if(i<0)a.push(e.data);else a[i]={...a[i],...e.data};}
    else if(e.kind==='settings')s.settings={...s.settings,...e.data};
    else if(e.kind==='void')s.voids.push(e);
    else if(!voided.has(e.id)){
      const data={...e.data,eventId:e.id,createdAt:e.created_at};
      if(e.kind==='attendance'){s.attendance=s.attendance.filter(a=>!(a.employeeId===data.employeeId&&a.date===data.date));s.attendance.push(data);if(data.salesAdjustment){const sale=s.delivery.find(d=>d.eventId===data.salesAdjustment.eventId);if(sale)Object.assign(sale,data.salesAdjustment.calculation,{lastAdjustmentEventId:e.id});}}
      else if(e.kind==='delivery'){s.delivery=s.delivery.filter(a=>!(a.employeeId===data.employeeId&&a.date===data.date));s.delivery.push(data);}
      else if(e.kind==='production'){s.production=s.production.filter(a=>!(a.productId===data.productId&&a.date===data.date));s.production.push(data);}
      else {const k={advance:'advances',payment:'payments',invoice:'invoices',stock:'movements',settlement:'settlements'}[e.kind];if(k)s[k].push(data);}
    }
  }
  return s;
}
export function lastSettlement(s,employeeId){return s.settlements.filter(x=>x.employeeId===employeeId).sort((a,b)=>b.through.localeCompare(a.through))[0];}
export function payroll(s,employeeId,through=today()){
  const employee=s.employees.find(e=>e.id===employeeId);assert(employee,'Employee not found.');
  const last=lastSettlement(s,employeeId);const after=last?.through||'0000-00-00';
  const within=x=>x.employeeId===employeeId&&x.date>after&&x.date<=through;
  const attendance=s.attendance.filter(within),deliveries=s.delivery.filter(within),advances=s.advances.filter(within);
  // Round cumulative earnings, then subtract the rounded settled portion. Split settlements
  // must not create or lose cents for salaries such as 62,000 / 30.
  const beforeNumerator=s.attendance.filter(a=>a.employeeId===employeeId&&a.date<=after).reduce((n,a)=>n+a.baseNumerator,0);
  const baseCents=roundRatio(beforeNumerator+attendance.reduce((n,a)=>n+a.baseNumerator,0),60)-roundRatio(beforeNumerator,60);
  const commissionCents=deliveries.reduce((n,d)=>n+d.commissionCents,0),bonusCents=deliveries.reduce((n,d)=>n+(d.bonusCents??0),0),advanceCents=advances.reduce((n,a)=>n+a.amountCents,0);
  const carryCents=last?.carryCents||0,netCents=baseCents+commissionCents+bonusCents-advanceCents+carryCents;
  return {employeeId,employee:employee.name,role:employee.role,through,after,days:attendance.reduce((n,a)=>n+a.units/2,0),baseCents,commissionCents,bonusCents,advanceCents,carryCents,netCents,payableCents:Math.max(0,netCents),debtCents:Math.max(0,-netCents),attendanceCount:attendance.length};
}
export function stockAt(s,materialId,through='9999-12-31'){return s.movements.filter(x=>x.materialId===materialId&&x.date<=through).reduce((n,m)=>n+(m.direction==='in'?m.quantityMilli:-m.quantityMilli),0);}
export function invoiceBalance(s,invoiceId){const i=s.invoices.find(x=>x.eventId===invoiceId);assert(i,'Invoice not found.');return i.amountCents-s.payments.filter(x=>x.invoiceId===invoiceId).reduce((n,p)=>n+p.amountCents,0);}
export function productionTotals(d){const destinations=Object.values(d.allocations||{}).reduce((a,b)=>a+b,0);return {destinations,difference:d.produced-destinations-d.sold-d.remaining,status:d.produced-destinations-d.sold-d.remaining===0?'OK':'CHECK'};}
export function cashLedger(s){return [
  ...s.payments.map(p=>({...p,category:p.category||'Invoice payment'})),
  ...s.advances.map(a=>({...a,direction:'out',category:'Salary advance',party:s.employees.find(e=>e.id===a.employeeId)?.name})),
  ...s.settlements.filter(x=>x.paidCents>0).map(p=>({...p,date:p.paymentDate,direction:'out',amountCents:p.paidCents,category:'Payroll payment',party:s.employees.find(e=>e.id===p.employeeId)?.name}))
].sort((a,b)=>b.date.localeCompare(a.date)||b.createdAt.localeCompare(a.createdAt));}
function unlocked(s,employeeId,on){assert(!lastSettlement(s,employeeId)||on>lastSettlement(s,employeeId).through,'This date is in a settled payroll period. Earlier records are locked.');}
function employee(s,id){const e=s.employees.find(x=>x.id===id);assert(e&&e.active,'Choose an active employee.');return e;}
function account(value){assert(['cash','bank'].includes(value),'Choose Cash or Bank.');return value;}
export function validateCommand(s,kind,p){
  assert(p&&typeof p==='object'&&!Array.isArray(p),'Invalid record.');
  const note=typeof p.note==='string'?p.note.trim().slice(0,500):'';
  if(kind==='employee'){
    const existing=s.employees.find(x=>x.id===p.id);const id=existing?.id||`EMP-${crypto.randomUUID().slice(0,8)}`;
    assert(['regular','delivery'].includes(p.role),'Choose employee type.');
    const previous=payRules(existing||p);
    const basePayMode=p.basePayMode??previous.basePayMode,commissionMode=p.commissionMode??previous.commissionMode,commissionBasis=p.commissionBasis??previous.commissionBasis;
    assert(['monthly','daily','none'].includes(basePayMode),'Choose monthly basic pay, daily basic pay or no basic pay.');
    assert(['none','flat','tiers','fixed'].includes(commissionMode),'Choose no commission, a percentage rate, percentage bands or fixed cash bands.');
    assert(['excess','all'].includes(commissionBasis),'Choose commission on excess sales / sales bands or whole sales.');
    const rawTiers=p.commissionTiers??previous.commissionTiers;
    assert(Array.isArray(rawTiers)&&rawTiers.length<=20,'Use at most 20 sales bands.');
    const commissionTiers=rawTiers.map(t=>{assert(t&&typeof t==='object','Invalid sales band.');return {fromCents:integer(t.fromCents,'Sales band starts at'),rateBps:integer(t.rateBps,'Sales band commission percentage',0,10000)};});
    for(let i=1;i<commissionTiers.length;i++)assert(commissionTiers[i].fromCents>commissionTiers[i-1].fromCents,'Sales bands must be in ascending order with no duplicate thresholds.');
    assert(commissionMode!=='tiers'||commissionTiers.length>0,'Add at least one sales band.');
    const cashBands=(rows,label)=>{assert(Array.isArray(rows)&&rows.length<=20,`Use at most 20 ${label} bands.`);const bands=rows.map(t=>{assert(t&&typeof t==='object',`Invalid ${label} band.`);return {fromCents:integer(t.fromCents,`${label} sales threshold`),amountCents:integer(t.amountCents,`${label} amount`)};});for(let i=1;i<bands.length;i++)assert(bands[i].fromCents>bands[i-1].fromCents,`${label} bands must be in ascending order with no duplicate thresholds.`);return bands;};
    const fixedCommissionTiers=cashBands(p.fixedCommissionTiers??previous.fixedCommissionTiers,'Fixed commission');
    const targetBonusTiers=cashBands(p.targetBonusTiers??previous.targetBonusTiers,'Target bonus');
    const targetBonusMode=p.targetBonusMode??previous.targetBonusMode,halfDayMode=p.halfDayMode??previous.halfDayMode,halfDayTargetMode=p.halfDayTargetMode??previous.halfDayTargetMode;
    assert(['none','highest','cumulative'].includes(targetBonusMode),'Choose no target bonus, highest reached bonus or cumulative bonuses.');
    assert(['half','custom'].includes(halfDayMode),'Choose half-day basic at 50% or a custom half-day amount.');
    assert(['full','half'].includes(halfDayTargetMode),'Choose full targets or 50% targets on half days.');
    assert(commissionMode!=='fixed'||fixedCommissionTiers.length>0,'Add at least one fixed commission cash band.');
    assert(targetBonusMode==='none'||targetBonusTiers.length>0,'Add at least one target bonus band.');
    assert(commissionMode!=='fixed'||targetBonusMode==='none','Fixed cash commission already pays the sales milestone. Disable the separate target bonus to avoid counting the same reward twice.');
    if(existing&&!p.active){const balance=payroll(s,id);assert(balance.netCents===0&&!balance.attendanceCount&&!balance.advanceCents&&!balance.commissionCents&&!balance.bonusCents,'Settle all payroll records and recover advance balances before deactivating this employee.');}
    if(p.startDate){date(p.startDate);assert(![...s.attendance,...s.delivery,...s.advances].some(x=>x.employeeId===id&&x.date<p.startDate),'Start date cannot be after existing employee records.');}
    const fullDayCents=integer(p.fullDayCents,'Full day pay');
    return {id,name:text(p.name,'Employee name'),role:p.role,salaryCents:integer(p.salaryCents,'Monthly salary'),fullDayCents,halfDayCents:halfDayMode==='half'?roundRatio(fullDayCents,2):integer(p.halfDayCents,'Half day pay'),targetCents:integer(p.targetCents,'Sales target'),commissionBps:integer(p.commissionBps,'Commission percentage',0,10000),basePayMode,commissionMode,commissionBasis,commissionTiers,fixedCommissionTiers,targetBonusMode,targetBonusTiers,halfDayMode,halfDayTargetMode,active:!!p.active,startDate:p.startDate?date(p.startDate):existing?.startDate||null};
  }
  if(kind==='product'){assert(s.products.some(x=>x.id===p.id),'Product not found.');return {id:p.id,name:text(p.name,'Product name')};}
  if(kind==='material'){const m=s.materials.find(x=>x.id===p.id);assert(m,'Material not found.');const unit=text(p.unit,'Unit',15);assert(unit===m.unit||!s.movements.some(x=>x.materialId===m.id),'The unit cannot change after stock movements have been recorded.');return {id:p.id,name:text(p.name,'Material name'),unit,reorderMilli:integer(p.reorderMilli,'Reorder level'),configured:true};}
  if(kind==='location'){assert(s.locations.some(x=>x.id===p.id),'Location not found.');return {id:p.id,name:text(p.name,'Location name')};}
  if(kind==='settings')return {business:text(p.business,'Business name')};
  if(kind==='attendance'){
    const e=employee(s,p.employeeId),on=date(p.date);unlocked(s,e.id,on);assert(!e.startDate||on>=e.startDate,'Attendance predates the employee start date.');integer(p.units,'Attendance',0,2);
    const {basePayMode,halfDayMode}=payRules(e);
    const baseNumerator=basePayMode==='none'?0:basePayMode==='daily'?(halfDayMode==='half'?e.fullDayCents*p.units*30:(p.units===2?e.fullDayCents:p.units===1?e.halfDayCents:0)*60):e.salaryCents*p.units;
    const sale=s.delivery.find(d=>d.employeeId===e.id&&d.date===on);
    const snapshot=sale?.commissionSnapshot;
    const salesAdjustment=snapshot?.halfDayTargetMode==='half'?{eventId:sale.eventId,calculation:commissionForSales(snapshot,sale.salesCents,sale.commissionOverride??null,p.units)}:null;
    return {employeeId:e.id,date:on,units:p.units,baseNumerator,note,rateSnapshot:{role:e.role,basePayMode,halfDayMode,salaryCents:e.salaryCents,fullDayCents:e.fullDayCents,halfDayCents:halfDayMode==='half'?roundRatio(e.fullDayCents,2):e.halfDayCents},...(salesAdjustment?{salesAdjustment}:{})};
  }
  if(kind==='delivery'){
    const e=employee(s,p.employeeId),rules=payRules(e);assert(e.role==='delivery'||rules.commissionMode!=='none'||rules.targetBonusMode!=='none','Choose a delivery employee or an employee with commission or target bonus enabled.');const on=date(p.date);unlocked(s,e.id,on);
    const attendance=s.attendance.find(a=>a.employeeId===e.id&&a.date===on);
    assert(rules.halfDayTargetMode!=='half'||attendance,'Mark attendance for this employee and date first; half-day targets depend on it.');
    const salesCents=integer(p.salesCents,'Daily sales');return {employeeId:e.id,date:on,salesCents,...commissionForSales(e,salesCents,p.commissionOverride??null,attendance?.units??null),note};
  }
  if(kind==='advance'){
    const e=employee(s,p.employeeId),on=date(p.date);unlocked(s,e.id,on);return {employeeId:e.id,date:on,amountCents:integer(p.amountCents,'Advance',1),account:account(p.account),note};
  }
  if(kind==='settlement'){
    const e=employee(s,p.employeeId),through=date(p.through);unlocked(s,e.id,through);const paymentDate=date(p.paymentDate);assert(paymentDate>=through,'Payment date must be on or after the paid-through date.');
    const calc=payroll(s,e.id,through);assert(calc.attendanceCount>0||calc.advanceCents>0||calc.commissionCents>0||calc.bonusCents>0,'No new attendance, advances, commission or target bonus to settle.');
    // Each day must be explicitly marked; blank days must never silently be treated as absent.
    const earliest=[through,...s.attendance.filter(x=>x.employeeId===e.id).map(x=>x.date),...s.advances.filter(x=>x.employeeId===e.id).map(x=>x.date),...s.delivery.filter(x=>x.employeeId===e.id).map(x=>x.date)].sort()[0];
    const first=calc.after==='0000-00-00'?(e.startDate||earliest.slice(0,7)+'-01'):new Date(Date.parse(calc.after+'T00:00:00Z')+86400000).toISOString().slice(0,10);
    for(let d=first;d<=through;d=new Date(Date.parse(d+'T00:00:00Z')+86400000).toISOString().slice(0,10))assert(s.attendance.some(a=>a.employeeId===e.id&&a.date===d),`Mark attendance for ${e.name} on ${d} before settlement (use Absent for days off).`);
    assert(p.expectedNetCents===calc.netCents,'Payroll has changed. Refresh and review the amount before recording payment.',409);
    return {...calc,paymentDate,paidCents:calc.payableCents,carryCents:Math.min(0,calc.netCents),account:account(p.account),note,reference:text(p.reference,'Payment reference')};
  }
  if(kind==='invoice'){
    assert(['receivable','payable'].includes(p.direction),'Choose customer or supplier.');const on=date(p.date),dueDate=date(p.dueDate,'2100-12-31');assert(dueDate>=on,'Due date cannot be before the invoice date.');const reference=text(p.reference,'Invoice reference'),party=text(p.party,'Customer / supplier');assert(!s.invoices.some(i=>i.direction===p.direction&&i.party.toLowerCase()===party.toLowerCase()&&i.reference.toLowerCase()===reference.toLowerCase()),'This invoice reference already exists for this customer / supplier.');return {direction:p.direction,party,reference,date:on,dueDate,amountCents:integer(p.amountCents,'Invoice total',1),note};
  }
  if(kind==='payment'){
    const on=date(p.date),amountCents=integer(p.amountCents,'Payment amount',1);assert(['in','out'].includes(p.direction),'Choose money in or money out.');
    if(p.invoiceId){const i=s.invoices.find(x=>x.eventId===p.invoiceId);assert(i,'Invoice not found.');assert(on>=i.date,'Payment date cannot be before the invoice date.');assert(p.direction===(i.direction==='receivable'?'in':'out'),'Payment direction does not match invoice.');assert(amountCents<=invoiceBalance(s,p.invoiceId),'Payment exceeds the outstanding invoice balance.');return {date:on,amountCents,direction:p.direction,party:i.party,invoiceId:p.invoiceId,category:'Invoice payment',reference:text(p.reference,'Reference'),account:account(p.account),note};}
    const categories=p.direction==='in'?['Sales collection','Other income','Opening funds']:['Raw materials','Utilities','Transport','Rent','Other expense'];assert(categories.includes(p.category),'Choose a valid payment category.');
    return {date:on,amountCents,direction:p.direction,category:p.category,party:text(p.party,'Paid by / paid to'),reference:text(p.reference,'Reference'),account:account(p.account),note};
  }
  if(kind==='production'){
    assert(s.products.some(x=>x.id===p.productId),'Product not found.');const on=date(p.date);const allocations={};for(const l of s.locations)allocations[l.id]=integer(p.allocations?.[l.id]||0,'Allocated quantity',0,10000000);
    return {date:on,productId:p.productId,produced:integer(p.produced,'Produced',0,10000000),allocations,sold:integer(p.sold,'Counter sales quantity',0,10000000),remaining:integer(p.remaining,'Remaining',0,10000000),note};
  }
  if(kind==='stock'){
    const m=s.materials.find(x=>x.id===p.materialId);assert(m&&m.configured,'Configure the material name and unit first.');const on=date(p.date);assert(['in','out'].includes(p.direction),'Choose received or used.');const quantityMilli=integer(p.quantityMilli,'Quantity',1);
    if(p.direction==='out'){
      const future=s.movements.filter(x=>x.materialId===m.id&&x.date>=on).map(x=>x.date);for(const d of [on,...future])assert(stockAt(s,m.id,d)>=quantityMilli,'Usage would make stock negative on '+d+'. Record received stock first.');
    }
    return {materialId:m.id,date:on,direction:p.direction,quantityMilli,note};
  }
  if(kind==='void'){
    const target=s.events.find(e=>e.id===p.target);assert(target&&!s.voids.some(v=>v.data.target===p.target),'Record missing or already reversed.');assert(['advance','payment','invoice','stock'].includes(target.kind),'This record cannot be reversed here.');
    if(target.kind==='advance')unlocked(s,target.data.employeeId,target.data.date);
    if(target.kind==='invoice')assert(!s.payments.some(p=>p.invoiceId===target.id),'Reverse linked payments before reversing the invoice.');
    if(target.kind==='stock'&&target.data.direction==='in')for(const d of [target.data.date,...s.movements.filter(m=>m.materialId===target.data.materialId&&m.date>=target.data.date).map(m=>m.date)])assert(stockAt(s,target.data.materialId,d)>=target.data.quantityMilli,'Reversing this receipt would make stock negative.');
    return {target:target.id,reason:text(p.reason,'Reversal reason',500)};
  }
  throw new DomainError('Unknown operation.');
}

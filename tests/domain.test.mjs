import {test} from 'node:test';
import assert from 'node:assert/strict';
import {project,validateCommand,payroll,stockAt,invoiceBalance,cashLedger,productionTotals,decimal} from '../src/domain.mjs';

function fixture(){const events=[];return {get state(){return project(events);},add(kind,payload){const data=validateCommand(project(events),kind,payload);const e={seq:events.length+1,id:crypto.randomUUID(),kind,data,actor:'test',created_at:new Date().toISOString()};events.push(e);return e;}};}
const att=(f,units,date='2026-01-01',employeeId='EMP001')=>f.add('attendance',{employeeId,date,units});
const adv=(f,amountCents,date='2026-01-01',employeeId='EMP001')=>f.add('advance',{employeeId,date,amountCents,account:'cash'});
function settle(f,id='EMP001',through='2026-01-01'){const p=payroll(f.state,id,through);return f.add('settlement',{employeeId:id,through,paymentDate:through,account:'cash',reference:'SAL-'+through,expectedNetCents:p.netCents});}

test('exact decimal conversion rejects exponent, invalid precision, negatives and unsafe amounts',()=>{
  assert.equal(decimal('0.29'),29);assert.equal(decimal('1.001',3),1001);assert.equal(decimal('100'),10000);
  for(const input of ['0.001','-1','1e3','NaN','Infinity','', '100000000000000'])assert.throws(()=>decimal(input));
});
test('explicit custom half day preserves 1,500; daily target applies separately to each sales entry',()=>{
  const f=fixture();f.add('employee',{...f.state.employees[0],halfDayMode:'custom'});att(f,2);att(f,1,'2026-01-02');
  f.add('delivery',{employeeId:'EMP001',date:'2026-01-01',salesCents:3000000});
  f.add('delivery',{employeeId:'EMP001',date:'2026-01-02',salesCents:2000000});
  adv(f,100000);
  const p=payroll(f.state,'EMP001','2026-01-02');assert.equal(p.days,1.5);assert.equal(p.baseCents,400000);assert.equal(p.commissionCents,50000);assert.equal(p.netCents,350000);
});
test('commission at and below target is zero; above-target cents round half up',()=>{
  const f=fixture();assert.equal(f.add('delivery',{employeeId:'EMP001',date:'2026-01-01',salesCents:2500000}).data.commissionCents,0);
  assert.equal(f.add('delivery',{employeeId:'EMP001',date:'2026-01-01',salesCents:2500005}).data.commissionCents,1);
});
test('daily delivery updates replace the current total, never add duplicates',()=>{
  const f=fixture();for(const salesCents of [3000000,4000000])f.add('delivery',{employeeId:'EMP001',date:'2026-01-01',salesCents});assert.equal(f.state.delivery.length,1);assert.equal(payroll(f.state,'EMP001','2026-01-01').commissionCents,150000);assert.equal(f.state.events.length,2);
});
test('regular salary / 30 aggregates before rounding and includes half days',()=>{
  const f=fixture();att(f,2,'2026-01-01','EMP005');att(f,1,'2026-01-02','EMP005');assert.equal(payroll(f.state,'EMP005','2026-01-02').baseCents,310000);
});
test('split settlements preserve cumulative cents for repeating daily rates',()=>{
  const f=fixture();att(f,2,'2026-01-01','EMP005');const first=settle(f,'EMP005');assert.equal(first.data.paidCents,206667);
  att(f,2,'2026-01-02','EMP005');const second=settle(f,'EMP005','2026-01-02');assert.equal(second.data.paidCents,206666);
  att(f,2,'2026-01-03','EMP005');assert.equal(settle(f,'EMP005','2026-01-03').data.paidCents,206667);assert.equal(f.state.settlements.reduce((n,p)=>n+p.paidCents,0),620000);
});
test('advance is deducted exactly once, payroll paid period is locked, no double cash expense',()=>{
  const f=fixture();att(f,2);adv(f,100000);settle(f);assert.equal(payroll(f.state,'EMP001','2026-01-01').netCents,0);
  assert.equal(cashLedger(f.state).reduce((n,p)=>n+p.amountCents,0),250000);
  assert.throws(()=>att(f,1),/settled payroll/);assert.throws(()=>adv(f,1000),/settled payroll/);assert.throws(()=>settle(f),/settled payroll/);
  att(f,2,'2026-01-02');assert.equal(payroll(f.state,'EMP001','2026-01-02').netCents,250000);
});
test('advance debt survives zero-cash settlement and month boundaries',()=>{
  const f=fixture();att(f,0);adv(f,400000);const s=settle(f);assert.equal(s.data.paidCents,0);assert.equal(s.data.carryCents,-400000);
  att(f,2,'2026-02-01');assert.equal(payroll(f.state,'EMP001','2026-02-01').netCents,-150000);
  assert.throws(()=>f.add('employee',{...f.state.employees[0],active:false}),/recover advance/);
});
test('missing attendance blocks salary settlement instead of silently assuming absence',()=>{
  const f=fixture();att(f,2,'2026-01-02');assert.throws(()=>settle(f,'EMP001','2026-01-02'),/2026-01-01/);
});
test('rate edits preserve saved pay and commission snapshots',()=>{
  const f=fixture();att(f,2);f.add('delivery',{employeeId:'EMP001',date:'2026-01-01',salesCents:3000000});
  f.add('employee',{...f.state.employees[0],fullDayCents:900000,commissionBps:5000});
  assert.equal(payroll(f.state,'EMP001','2026-01-01').baseCents,250000);assert.equal(payroll(f.state,'EMP001','2026-01-01').commissionCents,50000);
  att(f,2,'2026-01-02');assert.equal(payroll(f.state,'EMP001','2026-01-02').baseCents,1150000);
});
test('calendar validation handles leap days and rejects overflow / future dates',()=>{
  const f=fixture();assert.throws(()=>att(f,2,'2026-02-30'),/valid calendar/);assert.throws(()=>att(f,2,'2025-02-29'),/valid calendar/);assert.throws(()=>att(f,2,'2099-01-01'),/Date must/);att(f,2,'2024-02-29');assert.equal(f.state.attendance[0].date,'2024-02-29');
});
test('production reconciles shops, orders, vehicles, counter sales and remaining',()=>{
  const example={produced:100,allocations:{S1:10,S2:10,S3:10,O1:10,O2:10,V1:10,V2:10},sold:10,remaining:20};assert.equal(productionTotals(example).difference,0);assert.equal(productionTotals({...example,remaining:19}).status,'CHECK');
});
test('stock decimal receipts / usage, no negatives, protected receipt reversal and units',()=>{
  const f=fixture();f.add('material',{id:'RM001',name:'Flour',unit:'kg',reorderMilli:5000});
  const receipt=f.add('stock',{materialId:'RM001',date:'2026-01-01',direction:'in',quantityMilli:100125});
  f.add('stock',{materialId:'RM001',date:'2026-01-02',direction:'out',quantityMilli:20125});assert.equal(stockAt(f.state,'RM001'),80000);
  assert.throws(()=>f.add('stock',{materialId:'RM001',date:'2026-01-03',direction:'out',quantityMilli:80001}),/negative/);
  assert.throws(()=>f.add('void',{target:receipt.id,reason:'Wrong receipt'}),/negative/);
  assert.throws(()=>f.add('material',{id:'RM001',name:'Flour',unit:'g',reorderMilli:5}),/unit cannot change/);
});
test('backdated stock usage checks all subsequent dates',()=>{
  const f=fixture();f.add('material',{id:'RM001',name:'Flour',unit:'kg',reorderMilli:0});f.add('stock',{materialId:'RM001',date:'2026-01-01',direction:'in',quantityMilli:10000});f.add('stock',{materialId:'RM001',date:'2026-01-02',direction:'out',quantityMilli:10000});f.add('stock',{materialId:'RM001',date:'2026-01-03',direction:'in',quantityMilli:10000});assert.throws(()=>f.add('stock',{materialId:'RM001',date:'2026-01-01',direction:'out',quantityMilli:1}),/negative on 2026-01-02/);
});
test('partial invoice payments reconcile and overpayment / wrong direction are rejected',()=>{
  const f=fixture();const invoice=f.add('invoice',{direction:'receivable',party:'Shop A',reference:'INV-001',date:'2026-01-01',dueDate:'2026-01-31',amountCents:100000});
  const data={date:'2026-01-02',direction:'in',invoiceId:invoice.id,amountCents:40000,account:'bank',reference:'BANK-1'};const payment=f.add('payment',data);
  assert.equal(invoiceBalance(f.state,invoice.id),60000);assert.throws(()=>f.add('payment',{...data,amountCents:60001}),/exceeds/);assert.throws(()=>f.add('payment',{...data,direction:'out'}),/direction/);
  assert.throws(()=>f.add('void',{target:invoice.id,reason:'Wrong invoice'}),/linked payments/);
  f.add('void',{target:payment.id,reason:'Bank reversal'});assert.equal(invoiceBalance(f.state,invoice.id),100000);assert.equal(cashLedger(f.state).length,0);
});
test('void preserves history while removing advance from current payroll and cash',()=>{
  const f=fixture();const a=adv(f,100000);f.add('void',{target:a.id,reason:'Entered twice'});assert.equal(f.state.events.length,2);assert.equal(f.state.advances.length,0);assert.equal(payroll(f.state,'EMP001','2026-01-01').advanceCents,0);assert.throws(()=>f.add('void',{target:a.id,reason:'Again'}),/already reversed/);
});
test('source masters retain exact known salaries without importing sample transactions',()=>{
  const s=project([]);assert.equal(s.employees.length,19);assert.equal(s.employees.filter(e=>e.active).length,9);assert.equal(s.employees.filter(e=>e.role==='delivery').length,4);assert.equal(s.products.length,25);assert.equal(s.materials.length,30);assert.equal(s.locations.length,14);assert.equal(s.production.length,0);assert.equal(s.payments.length,0);assert.equal(s.employees[4].salaryCents,6200000);
});

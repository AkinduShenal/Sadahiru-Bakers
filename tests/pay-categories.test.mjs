import {test} from 'node:test';
import assert from 'node:assert/strict';
import {project,validateCommand,payroll,commissionForSales,cashLedger} from '../src/domain.mjs';

const bonusBands=[{fromCents:1000000,amountCents:10000},{fromCents:2000000,amountCents:20000}];
function fixture(){const events=[];return {get state(){return project(events);},add(kind,payload){const data=validateCommand(this.state,kind,payload),event={seq:events.length+1,id:crypto.randomUUID(),kind,data,actor:'test',created_at:new Date().toISOString()};events.push(event);return event;},employee(changes,id='EMP001'){return this.add('employee',{...this.state.employees.find(e=>e.id===id),...changes});},attendance(units=2,date='2026-01-01'){return this.add('attendance',{employeeId:'EMP001',date,units});},sales(salesCents,extra={}){return this.add('delivery',{employeeId:'EMP001',date:'2026-01-01',salesCents,...extra});},pay(){return payroll(this.state,'EMP001','2026-01-01');}};}
function daily(f,extra={}){f.employee({basePayMode:'daily',fullDayCents:200000,halfDayMode:'half',targetCents:1000000,commissionBps:1000,commissionMode:'flat',commissionBasis:'excess',...extra});}

test('category 1 pays the highest reached fixed cash milestone once, in addition to basic',()=>{
  const f=fixture();daily(f,{commissionMode:'fixed',fixedCommissionTiers:bonusBands});f.attendance();
  for(const [sales,commission,total]of [[500000,0,200000],[1000000,10000,210000],[1500000,10000,210000],[2000000,20000,220000],[3000000,20000,220000]]){f.sales(sales);assert.equal(f.pay().commissionCents,commission);assert.equal(f.pay().bonusCents,0);assert.equal(f.pay().netCents,total);}
});
test('category 2 retains full basic below target and adds percentage only on excess sales',()=>{
  const f=fixture();daily(f);f.attendance();for(const [sales,total]of [[500000,200000],[1000000,200000],[1500000,250000],[2000000,300000]]){f.sales(sales);assert.equal(f.pay().netCents,total);}
});
test('category 3 commission-only pays 10% of all 20,000 sales, with no basic',()=>{
  const f=fixture();daily(f,{basePayMode:'none',commissionBasis:'all',targetCents:0});f.attendance();f.sales(2000000);assert.equal(f.pay().baseCents,0);assert.equal(f.pay().commissionCents,200000);assert.equal(f.pay().netCents,200000);
});
test('default half-day basic is 50%: full 2,000, half 1,000 and absent zero',()=>{
  const f=fixture();daily(f,{commissionMode:'none'});for(const [units,expected]of [[2,200000],[1,100000],[0,0]]){f.attendance(units);assert.equal(f.pay().baseCents,expected);}assert.equal(f.state.employees[0].halfDayCents,100000);
});
test('new attendance uses 50% even when the original source master had a different half-day amount',()=>{
  const f=fixture();f.attendance(1);assert.equal(f.pay().baseCents,125000);assert.equal(f.state.employees[0].halfDayCents,150000);
});
test('old attendance snapshots keep their historical custom amount after the new default',()=>{
  const events=[{seq:1,id:'legacy',kind:'attendance',actor:'test',created_at:'2026-01-01T00:00:00Z',data:{employeeId:'EMP001',date:'2026-01-01',units:1,baseNumerator:150000*60,rateSnapshot:{fullDayCents:250000,halfDayCents:150000}}}];assert.equal(payroll(project(events),'EMP001','2026-01-01').baseCents,150000);
});
test('two half days retain exact cents instead of rounding each half-day upward',()=>{
  const f=fixture();daily(f,{fullDayCents:200001});f.attendance(1);f.attendance(1,'2026-01-02');assert.equal(payroll(f.state,'EMP001','2026-01-02').baseCents,200001);
});
test('target bonus qualifies at equality and highest-only does not add earlier rewards',()=>{
  const f=fixture();daily(f,{commissionMode:'none',targetBonusMode:'highest',targetBonusTiers:bonusBands});f.attendance();for(const [sales,bonus]of [[999999,0],[1000000,10000],[1999999,10000],[2000000,20000]]){f.sales(sales);assert.equal(f.pay().bonusCents,bonus);assert.equal(f.pay().netCents,200000+bonus);}
});
test('cumulative target bonuses add all reached milestones only when explicitly selected',()=>{
  const f=fixture();daily(f,{commissionMode:'none',targetBonusMode:'cumulative',targetBonusTiers:bonusBands});f.sales(2000000);assert.equal(f.pay().bonusCents,30000);assert.equal(f.state.delivery[0].bonusBreakdown.length,2);
});
test('percentage commission and an independent target bonus both enter payroll exactly once',()=>{
  const f=fixture();daily(f,{targetBonusMode:'highest',targetBonusTiers:bonusBands});f.attendance();f.sales(1500000);f.sales(1500000);assert.equal(f.state.delivery.length,1);assert.equal(f.pay().baseCents,200000);assert.equal(f.pay().commissionCents,50000);assert.equal(f.pay().bonusCents,10000);assert.equal(f.pay().netCents,260000);
});
test('fixed cash commission rejects a separate target bonus to prevent duplicate milestone rewards',()=>{
  const f=fixture();assert.throws(()=>daily(f,{commissionMode:'fixed',fixedCommissionTiers:bonusBands,targetBonusMode:'highest',targetBonusTiers:bonusBands}),/twice/);
});
test('half-day targets remain full by default and can explicitly be reduced to 50%',()=>{
  const f=fixture();daily(f,{targetBonusMode:'highest',targetBonusTiers:bonusBands});f.attendance(1);f.sales(750000);assert.equal(f.pay().netCents,100000);
  f.employee({halfDayTargetMode:'half'});f.sales(750000);assert.equal(f.state.delivery[0].targetCents,500000);assert.equal(f.pay().commissionCents,25000);assert.equal(f.pay().bonusCents,10000);assert.equal(f.pay().netCents,135000);
});
test('half-day target policy requires attendance before a sales entry',()=>{
  const f=fixture();daily(f,{halfDayTargetMode:'half'});assert.throws(()=>f.sales(1500000),/Mark attendance/);
});
test('attendance edits recalculate half-day commission and bonus with the saved policy, not new settings',()=>{
  const f=fixture();daily(f,{halfDayTargetMode:'half',targetBonusMode:'highest',targetBonusTiers:bonusBands});f.attendance(1);f.sales(750000);
  f.employee({commissionBps:5000,targetCents:0,targetBonusTiers:[{fromCents:0,amountCents:99999}]});f.attendance(2);assert.equal(f.pay().netCents,200000);assert.equal(f.pay().bonusCents,0);
  const change=f.attendance(1);assert.equal(f.pay().netCents,135000);assert.equal(f.state.delivery[0].commissionSnapshot.commissionBps,1000);assert.equal(f.state.delivery[0].lastAdjustmentEventId,change.id);assert.equal(change.data.salesAdjustment.calculation.bonusCents,10000);
});
test('a new sales record after attendance uses current rules while replacing the same day once',()=>{
  const f=fixture();daily(f,{halfDayTargetMode:'half'});f.attendance(1);f.sales(750000);f.employee({commissionBps:2000});f.sales(750000);f.attendance(2);f.attendance(1);assert.equal(f.state.delivery.length,1);assert.equal(f.pay().commissionCents,50000);
});
test('an explicit day override target is not halved again; independent bonus targets can still halve',()=>{
  const f=fixture();daily(f,{halfDayTargetMode:'half',targetBonusMode:'highest',targetBonusTiers:bonusBands});f.attendance(1);f.sales(1500000,{commissionOverride:{rateBps:1000,targetCents:1000000,basis:'excess',reason:'Actual target for today'}});assert.equal(f.pay().commissionCents,50000);assert.equal(f.pay().bonusCents,20000);
});
test('regular staff with only target bonuses are eligible for daily sales recording',()=>{
  const f=fixture();f.employee({targetBonusMode:'highest',targetBonusTiers:bonusBands},'EMP005');const sale=f.add('delivery',{employeeId:'EMP005',date:'2026-01-01',salesCents:2000000});assert.equal(sale.data.commissionCents,0);assert.equal(sale.data.bonusCents,20000);
});
test('settlement includes target bonus, deducts advance once, and locks dependent attendance',()=>{
  const f=fixture();daily(f,{halfDayTargetMode:'half',startDate:'2026-01-01',targetBonusMode:'highest',targetBonusTiers:bonusBands});f.attendance(1);f.sales(750000);f.add('advance',{employeeId:'EMP001',date:'2026-01-01',amountCents:10000,account:'cash'});const calc=f.pay();assert.equal(calc.netCents,125000);
  const payment=f.add('settlement',{employeeId:'EMP001',through:'2026-01-01',paymentDate:'2026-01-01',account:'cash',reference:'SAL-001',expectedNetCents:125000});assert.equal(payment.data.bonusCents,10000);assert.equal(payment.data.paidCents,125000);assert.equal(f.pay().netCents,0);assert.equal(cashLedger(f.state).reduce((n,p)=>n+p.amountCents,0),135000);assert.throws(()=>f.attendance(2),/settled/);
});
test('invalid cash bands, bonus modes and half-day settings are rejected',()=>{
  const f=fixture();for(const changes of [{commissionMode:'fixed',fixedCommissionTiers:[]},{fixedCommissionTiers:[{fromCents:-1,amountCents:1}]},{fixedCommissionTiers:[{fromCents:0,amountCents:0.1}]},{fixedCommissionTiers:[bonusBands[1],bonusBands[0]]},{targetBonusMode:'highest',targetBonusTiers:[]},{targetBonusMode:'mystery'},{targetBonusTiers:[bonusBands[0],bonusBands[0]]},{targetBonusTiers:[{fromCents:0,amountCents:-1}]},{halfDayMode:'mystery'},{halfDayTargetMode:'mystery'}])assert.throws(()=>daily(f,changes));
});

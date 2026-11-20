// Source: supplied Employees!A4:B22 and Setup / Materials masters. No transaction rows are imported.
export const seed = {
  business: 'Sadahiru Bakers',
  employees: [
    ['Kasun',75000],['Nimal',75000],['Sunil',75000],['Saman',75000],
    ['Ruwan',62000],['Chathura',57000],['Dinesh',54000],['Harsha',51000],['Pradeep',59000],
    ...Array.from({length:10},(_,i)=>[`Employee ${i+11}`,0])
  ].map(([name,salary],i)=>({id:`EMP${String(i+1).padStart(3,'0')}`,name,salaryCents:salary*100,role:i<4?'delivery':'regular',fullDayCents:250000,halfDayCents:150000,targetCents:2500000,commissionBps:1000,active:i<9,startDate:null})),
  products: Array.from({length:25},(_,i)=>({id:`ITM${String(i+1).padStart(3,'0')}`,name:`Item ${i+1}`})),
  materials: Array.from({length:30},(_,i)=>({id:`RM${String(i+1).padStart(3,'0')}`,name:`Material ${i+1}`,unit:'kg',reorderMilli:0,configured:false})),
  locations: [ ...Array.from({length:5},(_,i)=>({id:`S${i+1}`,name:`Shop ${i+1}`,type:'shop'})), ...Array.from({length:4},(_,i)=>({id:`O${i+1}`,name:`Order ${i+1}`,type:'order'})), ...Array.from({length:5},(_,i)=>({id:`V${i+1}`,name:`Vehicle ${i+1}`,type:'vehicle'})) ]
};

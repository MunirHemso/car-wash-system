import React,{useMemo,useState} from 'react';
import {CalendarDays,Printer,FileDown,Share2,CarFront,Wallet,Coins,HandCoins,Landmark,ChartNoAxesCombined,Layers3,ReceiptText,TrendingUp,CheckCircle2} from 'lucide-react';
import './AccountingReports.css';

const dateStr=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const money=n=>Number(n||0).toLocaleString('en-US',{maximumFractionDigits:2});
const val=n=>Number(n||0);
const dateOf=x=>String(x.date||x.startDate||x.endDate||x.recordedAt||'').slice(0,10);
const sortByDate=(a,b)=>dateOf(b).localeCompare(dateOf(a));
const method=x=>String(x.method||'');
const fmtMethod=x=>method(x)==='كاش'?'كاش':method(x)==='بنك'?'بنك':method(x)==='دين'?'دين':method(x)||'—';
const sv=(s)=>String(s||'غير محدد');
function Donut({parts,total,colors,center}) {
  let acc=0;
  const gradient=parts.length?parts.map((n,i)=>{const start=acc;acc+=total?100*n/total:0;return `${colors[i%colors.length]} ${start}% ${acc}%`}).join(','):'#e7f1fa 0% 100%';
  return <div className="ar-donut" style={{background:`conic-gradient(${gradient})`}}><div><b>{center}</b><small>من الإجمالي</small></div></div>;
}
function Chart({rows}) {
  const grouped={};rows.forEach(r=>{const k=dateOf(r);if(k)grouped[k]=(grouped[k]||0)+1;});
  const days=Object.entries(grouped).sort((a,b)=>a[0].localeCompare(b[0])).slice(-12);
  if(!days.length)return <div className="ar-chart-empty">ما في عمليات غسيل خلال هالفترة</div>;
  const max=Math.max(1,...days.map(x=>x[1]));
  const points=days.map((d,i)=>`${35+(days.length===1?225:i*450/(days.length-1))},${155-d[1]/max*115}`).join(' ');
  return <svg viewBox="0 0 520 205" role="img" aria-label="عدد عمليات الغسيل حسب التاريخ" preserveAspectRatio="none">
    {[40,78,116,155].map(y=><line key={y} x1="32" y1={y} x2="500" y2={y} stroke="#e3edf6" strokeWidth="1"/>)}
    <polyline points={points} fill="none" stroke="#0a80df" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round"/>
    {days.map((d,i)=><g key={d[0]}><circle cx={35+(days.length===1?225:i*450/(days.length-1))} cy={155-d[1]/max*115} r="5" fill="#0a80df" stroke="white" strokeWidth="2"/><text x={35+(days.length===1?225:i*450/(days.length-1))} y="187" textAnchor="middle" fontSize="10" fill="#506982">{d[0].slice(5)}</text></g>)}
  </svg>;
}
export default function AccountingReports({data,shopName,currency,translateService,onPrint,onShare}){
  const [range,setRange]=useState('today');
  const [from,setFrom]=useState(dateStr(new Date()));
  const [to,setTo]=useState(dateStr(new Date()));
  const [tab,setTab]=useState('washes');
  const [view,setView]=useState('overview');
  const [search,setSearch]=useState('');
  const period=useMemo(()=>{
    const today=new Date(),end=dateStr(today);let start=end,finish=end;
    if(range==='yesterday'){today.setDate(today.getDate()-1);start=finish=dateStr(today);}
    if(range==='week'){today.setDate(today.getDate()-6);start=dateStr(today);}
    if(range==='month'){today.setDate(1);start=dateStr(today);}
    if(range==='year'){today.setMonth(0,1);start=dateStr(today);}
    if(range==='custom'){start=from;finish=to;}
    return {start,finish};
  },[range,from,to]);
  const {start,finish}=period;
  const match=x=>{const d=dateOf(x);return !!d&&d>=start&&d<=finish;};
  const washes=(data.washes||[]).filter(match).sort(sortByDate);
  const expenses=(data.expenses||[]).filter(match).sort(sortByDate);
  const repayments=(data.repayments||[]).filter(match).sort(sortByDate);
  const debts=(data.debts||[]).filter(d=>dateOf(d)?dateOf(d)<=finish:true);
  const washesCount=washes.length;
  const cash=washes.filter(w=>method(w)==='كاش').reduce((n,w)=>n+val(w.paid),0)+repayments.filter(r=>method(r)==='كاش').reduce((n,r)=>n+val(r.amount),0);
  const bank=washes.filter(w=>method(w)==='بنك').reduce((n,w)=>n+val(w.paid),0)+repayments.filter(r=>method(r)==='بنك').reduce((n,r)=>n+val(r.amount),0);
  const received=cash+bank,spent=expenses.reduce((n,e)=>n+val(e.amount),0),net=received-spent;
  const washGross=washes.reduce((n,w)=>n+val(w.price),0);
  const openDebt=debts.reduce((n,d)=>n+val(d.amount),0);
  const services={};washes.forEach(w=>{const key=translateService(w.service)||sv(w.service);services[key]=(services[key]||0)+1;});
  const serviceEntries=Object.entries(services).sort((a,b)=>b[1]-a[1]);
  const searchMatch=x=>!search||JSON.stringify(x).toLowerCase().includes(search.toLowerCase());
  const lists={washes,expenses,debts,repayments};
  const tabs=[['washes','تفاصيل الغسيل',CarFront],['expenses','المصاريف',ReceiptText],['debts','الديون',HandCoins],['repayments','التحصيلات',Coins]];
  const headings={washes:['التاريخ والوقت','رقم السيارة','الماركة','نوع الخدمة','الأجرة','طريقة الدفع'],expenses:['التاريخ','البيان','التصنيف','المبلغ'],debts:['التاريخ','العميل','المتبقي'],repayments:['التاريخ','العميل','طريقة التحصيل','المبلغ']};
  const cells={
    washes:w=>[dateOf(w)+' '+(w.endTime||w.startTime||''),w.plate||'—',w.carModel||'—',translateService(w.service)||sv(w.service),money(w.price)+' '+currency,fmtMethod(w)],
    expenses:e=>[dateOf(e),e.title||e.notes||'—',e.category||'—',money(e.amount)+' '+currency],
    debts:d=>[dateOf(d)||'—',d.debtorName||'—',money(d.amount)+' '+currency],
    repayments:r=>[dateOf(r),r.debtorName||'—',fmtMethod(r),money(r.amount)+' '+currency]
  };
  const cards=[
    ['إجمالي المقبوضات',received,Layers3,'mint'],
    ['إجمالي المصروفات',spent,ReceiptText,'rose'],
    ['إجمالي الغسيل',washGross,CarFront,'sky'],
    ['صافي النقد',net,TrendingUp,'green'],
    ['النقد (الكاش)',cash,Wallet,'aqua'],
    ['التحويل البنكي',bank,Landmark,'sand'],
    ['إجمالي الديون المتبقية',openDebt,HandCoins,'lilac'],
    ['عدد السيارات المغسولة',washesCount,CarFront,'violet',true]
  ];
  return <div className="ar-root" dir="rtl">
    <div className="ar-mode-tabs">
      {[[ 'overview','كشف الحسابات',Layers3],['details','تقارير تفصيلية',ChartNoAxesCombined],['stats','تقارير إحصائية',TrendingUp]].map(([key,label,Icon])=><button type="button" key={key} className={view===key?'active':''} onClick={()=>setView(key)}><Icon size={19}/>{label}</button>)}
    </div>
    <div className="ar-filter">
      <div className="ar-periods">{[['today','اليوم'],['yesterday','أمس'],['week','هذا الأسبوع'],['month','هذا الشهر'],['year','هذا العام'],['custom','فترة مخصصة']].map(([key,label])=><button type="button" key={key} className={range===key?'active':''} onClick={()=>setRange(key)}>{label}</button>)}</div>
      {range==='custom'&&<div className="ar-dates"><label>من <input aria-label="من تاريخ" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>إلى <input aria-label="إلى تاريخ" type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></div>}
      <div className="ar-export"><button type="button" onClick={()=>onPrint(start,finish)}><FileDown size={18}/> تصدير PDF</button><button type="button" onClick={()=>onPrint(start,finish)}><Printer size={18}/> طباعة</button><button type="button" onClick={onShare}><Share2 size={18}/> مشاركة</button></div>
    </div>
    <p className="ar-date-caption"><CalendarDays size={15}/> عرض البيانات من {start} إلى {finish} · {shopName}</p>
    <div className="ar-summary">{cards.map(([label,value,Icon,color,isCount])=><div className={'ar-metric '+color} key={label}><div className="ar-metric-label"><Icon size={24}/><span>{label}</span></div><strong>{money(value)} {!isCount&&<small>{currency}</small>}</strong></div>)}</div>
    <div className="ar-charts">
      <section className="ar-chart-card"><h3><CarFront size={19}/> توزيع الخدمات</h3>{serviceEntries.length?<div className="ar-chart-body"><Donut parts={serviceEntries.map(s=>s[1])} total={washesCount} colors={['#128af0','#ffc247','#b679e7','#19bd9c','#fb819b']} center={washesCount}/><div className="ar-legend">{serviceEntries.slice(0,5).map(([name,n],i)=><div key={name}><i style={{background:['#128af0','#ffc247','#b679e7','#19bd9c','#fb819b'][i]}}/>{name}<b>{Math.round(n/washesCount*100)}%</b></div>)}</div></div>:<div className="ar-chart-empty">لا توجد خدمات مسجلة</div>}</section>
      <section className="ar-chart-card"><h3><Wallet size={19}/> توزيع المقبوضات</h3><div className="ar-chart-body"><Donut parts={[cash,bank]} total={received} colors={['#11b45a','#168cf0']} center={money(received)}/><div className="ar-legend"><div><i style={{background:'#11b45a'}}/>كاش<b>{received?Math.round(cash/received*100):0}%</b></div><div><i style={{background:'#168cf0'}}/>بنك<b>{received?Math.round(bank/received*100):0}%</b></div></div></div></section>
      <section className="ar-chart-card ar-trend"><h3><ChartNoAxesCombined size={19}/> أداء الغسيل خلال الفترة</h3><Chart rows={washes}/></section>
    </div>
    <section className="ar-ledger">
      <div className="ar-ledger-tabs">{tabs.map(([key,label,Icon])=><button key={key} type="button" className={tab===key?'active':''} onClick={()=>setTab(key)}><Icon size={17}/>{label}</button>)}</div>
      <div className="ar-ledger-top"><strong>{tabs.find(x=>x[0]===tab)[1]} <small>({lists[tab].length})</small></strong><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="بحث في السجلات..." aria-label="بحث في السجلات"/></div>
      <div className="ar-table-scroll"><table><thead><tr><th>#</th>{headings[tab].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{lists[tab].filter(searchMatch).length?lists[tab].filter(searchMatch).map((row,i)=><tr key={row.id||i}><td>{i+1}</td>{cells[tab](row).map((cell,j)=><td key={j}>{cell}</td>)}</tr>):<tr><td colSpan={headings[tab].length+1} className="ar-empty">ما في سجلات ضمن الفترة المحددة</td></tr>}</tbody></table></div>
      <div className="ar-ledger-foot"><span>إجمالي السجلات: {lists[tab].filter(searchMatch).length}</span><button type="button" onClick={()=>onPrint(start,finish)}><FileDown size={17}/> تصدير التقرير PDF</button></div>
    </section>
    <p className="ar-footnote"><CheckCircle2 size={16}/> جميع الأرقام محسوبة من الحركات المسجلة فعلياً. الديون غير المحصلة لا تدخل ضمن المقبوضات، وصافي النقد = المقبوضات − المصاريف.</p>
  </div>;
}

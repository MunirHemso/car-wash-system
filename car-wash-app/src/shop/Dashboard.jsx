import {useState, useEffect} from 'react';
import {
  CarFront, CalendarDays, Calendar, CalendarRange, CalendarClock, ListFilter, Wallet,
  HandCoins, Database, Award, Clock3, Armchair, SprayCan, ShoppingBag, ChartColumn,
  ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Search, UsersRound, Banknote,
  Printer, Share2, Trash2, Edit3, Droplets, Sparkles, Plus, UserRound
} from 'lucide-react';
import {periods, localDay, dashboardData} from './metrics';
import {labels} from './labels';
import photo from './assets/bmw-wash.webp';

const fmt = new Intl.NumberFormat('en-US',{maximumFractionDigits:2});
const number = x => fmt.format(x);
const locales = {ar:'ar-EG-u-nu-latn', en:'en-GB', tr:'tr-TR'};
const dates = (day, lang, options) => new Date(day.slice(0,10)+'T12:00:00').toLocaleDateString(locales[lang], options);
const icons = [CalendarDays, CalendarRange, Calendar, ChartColumn];
const cards = [
  ['count',CarFront,'sky','activity'], ['net',Wallet,'mint','accounting'],
  ['debt',HandCoins,'gold','debts'], ['spent',Database,'lilac','expenses']
];

function Hero({l}) {
  return <section className="cw-hero">
    <img className="cw-car" src={photo} alt={l.vehicle} width="898" height="211" fetchPriority="high"/>
    <svg className="cw-wave" viewBox="0 0 700 215" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 140C108 132 170 5 289 -20H-10Z"/>
      <path d="M0 191C132 138 201 204 300 215S484 159 600 186Q671 190 716 139V238H0Z"/>
      <path d="M0 211Q82 160 201 199T369 207Q443 181 559 212T735 161V245H0Z"/>
    </svg>
    <div className="cw-intro">
      <strong dir="ltr">BURUJ DEV · CAR WASH</strong>
      <h1>{l.welcome} <span aria-hidden="true">👋</span></h1>
      <p>{l.description}</p>
    </div>
  </section>;
}

function PeriodPicker({l, lang, period, changePeriod, day, setDay, range}) {
  const brief = date => dates(date,lang,{day:'numeric',month:'short'});
  const end = new Date(range[1]+'T12:00:00');
  end.setDate(end.getDate()-1);
  const dateText = period==='week' ? brief(range[0])+' – '+brief(localDay(end))
    : dates(day,lang,{year:'numeric',month:period==='year'?undefined:'long',day:period==='day'?'numeric':undefined});
  return <section className="cw-filter" aria-label={l.period}>
    <span><ListFilter/>{l.period}</span>
    <div className="cw-tabs">
      {periods.map((key,i) => {
        const Icon = [CalendarDays, CalendarRange, CarFront, CalendarClock][i];
        return <button type="button" key={key} onClick={() => changePeriod(key)} aria-pressed={period===key}>
          <Icon/>{l.btns[i]}
        </button>;
      })}
    </div>
    <div className="cw-dates">
      <label><CalendarDays/>{dateText}
        <input type="date" aria-label={l.date} value={day} max={localDay()}
          onClick={e => { if (!e.defaultPrevented && e.isTrusted) e.currentTarget.showPicker?.(); }}
          onChange={e => { if(e.target.value && e.target.validity.valid) setDay(e.target.value); }}/>
      </label>
      {day!==localDay() && <button onClick={() => setDay('')}>{l.today}</button>}
    </div>
  </section>;
}

function Trend({current, previous, inverse, title}) {
  if (previous<=0 || current===previous) return null;
  const change = Math.round(100*(current-previous)/previous);
  if (!change) return null;
  const Icon = change>0 ? ArrowUp : ArrowDown;
  return <small dir="ltr" title={title} className={(change>0)!==inverse?'cw-good':'cw-bad'}>
    <Icon/>{Math.abs(change)}%
  </small>;
}

function ServiceIcon({name}) {
  const Icon = /تلميع|kuaför|detail/i.test(name)?SprayCan:/داخلي|iç|interior/i.test(name)?Armchair:
    /محرك|motor|engine/i.test(name)?Droplets:CarFront;
  return <Icon/>;
}

function Empty({Icon, children, action, caption}) {
  return <div className="cw-empty"><Icon/><span>{children}</span>
    {action && <button onClick={action}><Plus/>{caption}</button>}
  </div>;
}

function Customers({data,l,t}) {
  const [query,setQuery] = useState('');
  const people = new Map();
  for (const row of [...data.debts, ...data.repayments, ...data.washes]) {
    const name = row.debtorName || row.customerName;
    const phone = row.phone || row.debtorPhone || '';
    const id = phone || name;
    if (!id || people.has(id)) continue;
    people.set(id,{name,phone});
  }
  return <section className="cw-panel">
    <p>{l.customersHint}</p>
    <label className="cw-search"><Search/><input placeholder={l.search} value={query} onChange={e=>setQuery(e.target.value)}/></label>
    {!people.size && <Empty Icon={UsersRound}>{l.noCustomers}</Empty>}
    {[...people.entries()].filter(([,item]) => (item.name+' '+item.phone).toLowerCase().includes(query.trim().toLowerCase())).map(([id,item]) =>
      <div className="cw-contact" key={id}><UserRound/><b>{item.name || t.car}</b>
        {item.phone && <a dir="ltr" href={'tel:'+item.phone.replace(/[^0-9+]/g,'')}>{item.phone}</a>}
      </div>)}
  </section>;
}

export function Dashboard({tab, data, lang, t, period, changePeriod, anchor, setAnchor, navigate,
  translateService, translatePayment, invoice, edit, share, remove}) {
  const [today,setToday] = useState(localDay);
  const [query,setQuery] = useState('');
  const [all,setAll] = useState(false);
  const [limit,setLimit] = useState(30);
  useEffect(() => {
    const update = () => setToday(localDay());
    const timer = setInterval(update, 60000);
    window.addEventListener('focus',update);
    return () => { clearInterval(timer); window.removeEventListener('focus',update); };
  }, []);
  const l = labels[lang] || labels.ar;
  if (tab==='customers') return <Customers data={data} t={t} l={l}/>;
  const day = anchor || today;
  const home = tab==='dashboard';
  const log = tab==='activity';
  const {selected,previous,range,revenue,items,services} = dashboardData(data,day,all?'all':period);
  const suffix = l.btns[periods.indexOf(period)];
  const title = (key) => {
    if (lang !== 'ar') return l[key] + ' · ' + suffix;
    if (key === 'best') return l.best + ' ل' + suffix.slice(1);
    if (key === 'recent') return 'آخر عمليات ' + suffix;
    if (key === 'net') return l.net + ' ' + ['اليومي','الأسبوعي','الشهري','السنوي'][periods.indexOf(period)];
    return (key === 'spent' ? 'مصاريف' : l[key]) + ' ' + suffix;
  };
  const Arrow = t.dir==='rtl'?ChevronLeft:ChevronRight;
  const shortDate = date => dates(date,lang,{day:'numeric',month:'short'});
  const matching = log && query.trim() ? items.filter(({row}) =>
    [row.plate,row.service,row.title,row.debtorName,row.carModel,translateService(row.service)]
      .some(field=>field?.toLowerCase().includes(query.trim().toLowerCase()))) : items;
  return <div className="cw-dashboard">
    {home && <Hero l={l}/>}
    <PeriodPicker l={l} lang={lang} period={all?'':period} range={range} changePeriod={key=>{
      setAll(false);changePeriod(key);setLimit(30);
    }} day={day} setDay={d=>{setAnchor(d);setAll(false);}}/>
    {home && <>
      <section className="cw-metrics" aria-live="polite" key={day+period}>
        {cards.map(([key,Icon,color,target]) => <button key={key} className={'cw-stat '+color}
          onClick={() => navigate(target)} title={key==='net'?l.paid+' '+number(selected.receipts)+' − '+l.spent+' '+number(selected.spent):l[target]}>
          <span className="cw-stat-text">
            <b>{key==='debt' ? l.debt : title(key)}</b>
            <strong><bdi dir="ltr">{number(selected[key])}</bdi> <small>{key==='count'?l.unit:t.currency}</small></strong>
          </span>
          <span className="cw-stat-symbol"><Icon/>
            {key!=='debt' && <Trend current={selected[key]} previous={previous[key]} inverse={key==='spent'} title={l.previous}/>}
          </span>
        </button>)}
      </section>
      <section className="cw-metrics cw-totals" aria-label={l.revenue}>
        {periods.map((key,i) => {
          const Icon = icons[i];
          return <button key={key} className="cw-stat" aria-pressed={key===period} onClick={()=>changePeriod(key)}>
            <span className="cw-stat-text"><b>{l.revenue} {l.btns[i]}</b>
              <strong><bdi dir="ltr">{number(revenue[key])}</bdi> <small>{t.currency}</small></strong>
            </span><Icon/>
          </button>;
        })}
      </section>
    </>}
    <div className={home?'cw-insights':'cw-details'}>
      {(home || log) && <section className="cw-panel">
        <h2><Clock3/>{home?title('recent'):all?l.activity:(lang==='ar'?title('count'):title('activity'))}
          {home?<button onClick={()=>navigate('activity')}>{l.all}<Arrow/></button>:<small>{number(items.length)}</small>}
        </h2>
        {log && <div className="cw-log-tools">
          <label className="cw-search"><Search/><input value={query} placeholder={l.search} onChange={e=>setQuery(e.target.value)}/></label>
          <button aria-pressed={all} onClick={()=>setAll(!all)}>{l.allDates}</button>
        </div>}
        {!matching.length && <Empty Icon={CarFront} action={home?()=>navigate('washes'):null} caption={l.start}>{l.noItems}</Empty>}
        {matching.slice(0,home?4:limit).map(({row,kind,time,value}) => {
          const wash = kind==='washes';
          const expense = kind==='expenses';
          const Icon = wash?CarFront:expense?ShoppingBag:Banknote;
          const label = wash?[translateService(row.service)||l.washes, row.plate && '\u2066'+row.plate+'\u2069'].filter(Boolean).join(' · ')
            : expense ? row.title || row.category || l.expenses : [l.repayments,row.debtorName].filter(Boolean).join(' · ');
          const credit = wash && row.method==='دين';
          return <div key={kind+row.id} className="cw-entry">
            <div className="cw-activity">
              <Icon className={expense?'cw-bad':credit?'cw-owed':''}/>
              <time dateTime={row.date}>{home?shortDate(row.date):row.date} <bdi>{time.slice(0,5)}</bdi></time>
              <strong title={label}>{label}</strong>
              <b className={expense?'cw-minus':credit?'cw-credit':'cw-plus'}>
                <bdi dir="ltr">{value>0&&!credit?'+':''}{number(value)}</bdi> <small>{credit?t.debt:t.currency}</small>
              </b>
            </div>
            {log && wash && <div className="cw-entry-buttons">
              <span>{row.carModel} · {translatePayment(row.method)}</span>
              <button onClick={()=>invoice(row)} aria-label={t.printInvoiceBtn}><Printer/></button>
              <button onClick={()=>share(row)} aria-label="WhatsApp"><Share2/></button>
              <button onClick={()=>edit(row)} aria-label={t.edit}><Edit3/></button>
              <button onClick={()=>remove(row.shopId,row.id)} aria-label={t.delete || 'Delete'}><Trash2/></button>
            </div>}
          </div>;
        })}
        {log && matching.length>limit && <button className="cw-more" onClick={()=>setLimit(limit+30)}>{l.more}</button>}
      </section>}
      {!log && <section className="cw-panel">
        <h2><Award/>{title('best')}
          {home && <button onClick={()=>navigate('services')}>{l.all}<Arrow/></button>}
        </h2>
        {!services.length && <Empty Icon={Sparkles}>{l.noServices}</Empty>}
        {services.slice(0,home?4:undefined).map(({name,count,revenue:total})=>
          <div className="cw-service" key={name}>
            <ServiceIcon name={name}/>
            <strong>{translateService(name) || l.other}</strong>
            <span>{number(count)} {l.unit}</span>
            {!home && <span>{number(total)} {t.currency}</span>}
            <b dir="ltr">{Math.round(count*100/selected.count)}%</b>
          </div>)}
      </section>}
    </div>
  </div>;
}

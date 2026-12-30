import {useState, useEffect} from 'react';
import {
  CarFront, CalendarDays, Calendar, CalendarRange, CalendarClock, ListFilter, Wallet,
  HandCoins, Database, Award, Clock3, Armchair, SprayCan, ShoppingBag, ChartColumn,
  ArrowDown, ArrowUp, Banknote,
  Droplets, Sparkles, Plus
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
  ['count',CarFront,'sky','washes'], ['net',Wallet,'mint','accounting'],
  ['debt',HandCoins,'gold','debts'], ['spent',Database,'lilac','expenses']
];

function Hero({l, lang, ownerName}) {
  const [hour,setHour] = useState(() => new Date().getHours());
  useEffect(() => {
    const refresh = () => setHour(new Date().getHours());
    const timer = setInterval(refresh, 60000);
    window.addEventListener('focus',refresh);
    document.addEventListener('visibilitychange',refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus',refresh);
      document.removeEventListener('visibilitychange',refresh);
    };
  }, []);
  const name = (ownerName || '').trim();
  const greeting = lang === 'tr'
    ? (hour < 12 ? 'Günaydın' : hour < 18 ? 'İyi günler' : 'İyi akşamlar')
    : lang === 'en'
      ? (hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening')
      : (hour < 12 ? 'صباح الخير' : hour < 18 ? 'مساء الخير' : 'مساء الخير');
  const welcome = name ? greeting + (lang === 'ar' ? ' يا ' : ', ') + name : greeting;
  return <section className="cw-hero">
    <img className="cw-car" src={photo} alt={l.vehicle} width="898" height="211" fetchPriority="high"/>
    <svg className="cw-wave" viewBox="0 0 700 215" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 140C108 132 170 5 289 -20H-10Z"/>
      <path d="M0 191C132 138 201 204 300 215S484 159 600 186Q671 190 716 139V238H0Z"/>
      <path d="M0 211Q82 160 201 199T369 207Q443 181 559 212T735 161V245H0Z"/>
    </svg>
    <div className="cw-intro">
      <strong dir="ltr">BURUJ DEV · CAR WASH</strong>
      <h1>{welcome} <span aria-hidden="true">👋</span></h1>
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

export function Dashboard({data, lang, t, ownerName, period, changePeriod, anchor, setAnchor, navigate,
  translateService}) {
  const [today,setToday] = useState(localDay);
  const [limit,setLimit] = useState(4);
  useEffect(() => {
    const update = () => setToday(localDay());
    const timer = setInterval(update, 60000);
    window.addEventListener('focus',update);
    return () => { clearInterval(timer); window.removeEventListener('focus',update); };
  }, []);
  const l = labels[lang] || labels.ar;
  const day = anchor || today;
  const {selected,previous,range,revenue,items,services} = dashboardData(data,day,period);
  const suffix = l.btns[periods.indexOf(period)];
  const title = (key) => {
    if (lang !== 'ar') return l[key] + ' · ' + suffix;
    if (key === 'best') return l.best + ' ل' + suffix.slice(1);
    if (key === 'recent') return 'آخر عمليات ' + suffix;
    if (key === 'net') return l.net + ' ' + ['اليومي','الأسبوعي','الشهري','السنوي'][periods.indexOf(period)];
    return (key === 'spent' ? 'مصاريف' : l[key]) + ' ' + suffix;
  };
  const shortDate = date => dates(date,lang,{day:'numeric',month:'short'});
  return <div className="cw-dashboard">
    <Hero l={l} lang={lang} ownerName={ownerName}/>
    <PeriodPicker l={l} lang={lang} period={period} range={range} changePeriod={changePeriod} day={day} setDay={setAnchor}/>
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
    <div className="cw-insights">
      <section className="cw-panel">
        <h2><Clock3/>{title('recent')}</h2>
        {!items.length && <Empty Icon={CarFront} action={()=>navigate('washes')} caption={l.start}>{l.noItems}</Empty>}
        {items.slice(0,limit).map(({row,kind,time,value}) => {
          const wash = kind==='washes';
          const expense = kind==='expenses';
          const Icon = wash?CarFront:expense?ShoppingBag:Banknote;
          const label = wash?[translateService(row.service)||l.washes, row.plate && '\u2066'+row.plate+'\u2069'].filter(Boolean).join(' · ')
            : expense ? row.title || row.category || l.expenses : [l.repayments,row.debtorName].filter(Boolean).join(' · ');
          const credit = wash && row.method==='دين';
          return <div key={kind+row.id} className="cw-entry">
            <div className="cw-activity">
              <Icon className={expense?'cw-bad':credit?'cw-owed':''}/>
              <time dateTime={row.date}>{shortDate(row.date)} <bdi>{time.slice(0,5)}</bdi></time>
              <strong title={label}>{label}</strong>
              <b className={expense?'cw-minus':credit?'cw-credit':'cw-plus'}>
                <bdi dir="ltr">{value>0&&!credit?'+':''}{number(value)}</bdi> <small>{credit?t.debt:t.currency}</small>
              </b>
            </div>
          </div>;
        })}
        {items.length>limit && <button className="cw-more" onClick={()=>setLimit(limit+30)}>{l.more}</button>}
      </section>
      <section className="cw-panel">
        <h2><Award/>{title('best')}</h2>
        {!services.length && <Empty Icon={Sparkles}>{l.noServices}</Empty>}
        {services.slice(0,4).map(({name,count})=>
          <div className="cw-service" key={name}>
            <ServiceIcon name={name}/>
            <strong>{translateService(name) || l.other}</strong>
            <span>{number(count)} {l.unit}</span>
            <b dir="ltr">{Math.round(count*100/selected.count)}%</b>
          </div>)}
      </section>
    </div>
  </div>;
}

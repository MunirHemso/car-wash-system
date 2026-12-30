import {useState, useEffect, useRef} from 'react';
import {
  House, CarFront, Coins, ShoppingBag, ChartColumn,
  Settings, Bell, UserRound, Menu, X, Moon, Sun, LogOut, Globe, Wallet, ChevronDown
} from 'lucide-react';
import logo from './assets/buruj.svg';
import {labels} from './labels';

const sections = {
  dashboard:House, washes:CarFront,
  debts:Coins, expenses:ShoppingBag, accounting:Wallet, profile:Settings
};
const quick = ['dashboard','washes','expenses','debts'];

export function ShopShell({user, lang, t, tab, navigate, notices, logout, children}) {
  const l = labels[lang] || labels.ar;
  const drawer = useRef(null);
  const [night, setNight] = useState(() => {
    try { return localStorage.getItem('carWash_theme') === 'night'; } catch { return false; }
  });
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    const screen = window.matchMedia('(min-width: 960px)');
    const close = () => { if (screen.matches) drawer.current?.close(); };
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    screen.addEventListener('change', close);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
      screen.removeEventListener('change', close);
    };
  }, []);
  function changeTheme() {
    setNight(!night);
    try { localStorage.setItem('carWash_theme', night?'light':'night'); } catch { /* Local preference is optional. */ }
  }
  function go(key) {
    drawer.current?.close();
    navigate(key);
  }
  function link(key) {
    const Icon = sections[key];
    return <button key={key} type="button" onClick={() => go(key)} aria-current={key===tab?'page':undefined}>
      <Icon aria-hidden="true" strokeWidth={2.05} fill={key==='dashboard' && tab===key?'currentColor':'none'}/>
      <span>{key==='accounting'?(lang==='ar'?'كشف الحسابات والتقارير':lang==='tr'?'Hesap ve Raporlar':'Statements & Reports'):l[key]}</span>
    </button>;
  }
  const menu = <>
    <button className="cw-brand" onClick={() => go('dashboard')} aria-label={l.dashboard}>
      <img src={logo} alt="" width="118" height="45"/>
      <strong>BURUJ DEV</strong><small>CAR WASH</small>
    </button>
    <nav className="cw-links" aria-label={l.menu}>{Object.keys(sections).map(link)}</nav>
    <button type="button" className="cw-logout-side" onClick={logout} title={t.logout}><LogOut aria-hidden="true"/><span>{t.logout}</span></button>
    <div className="cw-end" aria-hidden="true"><img src={logo} alt=""/><i/><i/><i/></div>
  </>;
  const Active = sections[tab] || Bell;
  return <div className={'cw-shell'+(night?' cw-night':'')} dir={t.dir} lang={lang}>
    <aside className="cw-side">{menu}</aside>
    <dialog ref={drawer} className="cw-drawer" aria-label={l.menu} onClick={e => {
      if (e.target === drawer.current) drawer.current.close();
    }}>
      <div>
        <button className="cw-icon cw-close" aria-label={l.close} onClick={() => drawer.current.close()}><X/></button>
        {menu}
      </div>
    </dialog>
    <header className="cw-header">
      <button className="cw-icon cw-menu" aria-label={l.menu} onClick={() => drawer.current.showModal()}><Menu/></button>
      <div className={'cw-status'+(online?'':' offline')}>
        <i/>{online?l.online+' · '+l.connected:l.offline}
      </div>
      <div className="cw-user-tools">
        <button type="button" className="cw-icon cw-logout-mobile" aria-label={t.logout} title={t.logout} onClick={logout}><LogOut/></button>
        <button className="cw-user" onClick={() => go('profile')} aria-label={l.profile}>
          <span><strong>{user.ownerName || user.email}</strong><small>{t.ownerSubtitle}</small></span>
          <span className="cw-icon"><UserRound/></span>
        </button>
        <button className="cw-icon" aria-label={l.alerts} onClick={() => go('alerts')}>
          <Bell/>{notices>0 && <i className="cw-alert-dot"/>}
        </button>
        <button className="cw-icon" aria-label={night?l.light:l.dark} title={night?l.light:l.dark} onClick={changeTheme}>
          {night?<Sun/>:<Moon/>}
        </button>
      </div>
    </header>
    <main className={tab==='dashboard'?'cw-main':'cw-main cw-page'} key={tab}>
      {tab!=='dashboard' && <h1 className="cw-title"><Active/>{tab==='accounting'?(lang==='ar'?'كشف الحسابات والتقارير':lang==='tr'?'Hesap ve Raporlar':'Statements & Reports'):l[tab]}</h1>}
      {children}
    </main>
    <nav className="cw-quick" aria-label={l.menu}>{quick.map(link)}</nav>
  </div>;
}

export function Preferences({account, lang, t, changeLanguage, logout}) {
  const l = labels[lang] || labels.ar;
  const plan = account.subscriptionType || t.trialPackageName || '';
  return <div className="cw-prefs">
    <div><Wallet/><span>{t.packageCounterLabel} <b>{plan.split('(')[0].trim()}</b></span></div>
    {account.subscriptionExpiry && <div>{t.expiresIn} <b dir="ltr">{account.subscriptionExpiry}</b></div>}
    <label><Globe/>{l.language}
      <select value={lang} onChange={e => changeLanguage(e.target.value)}>
        <option value="ar">العربية</option><option value="tr">Türkçe</option><option value="en">English</option>
      </select><ChevronDown/>
    </label>
    <button onClick={logout}><LogOut/>{t.logout}</button>
  </div>;
}

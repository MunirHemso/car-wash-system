import React, {useEffect,useState} from 'react';
import {Download, Smartphone} from 'lucide-react';

let installPrompt = null;
const change = () => window.dispatchEvent(new Event('buruj-pwa-change'));
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  installPrompt = event;
  change();
});
window.addEventListener('appinstalled', () => {
  installPrompt = null;
  change();
});
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const words = {
  ar: {install:'تثبيت التطبيق على الجهاز',ios:'على iPhone: افتح الموقع في Safari، اضغط مشاركة ثم «إضافة إلى الشاشة الرئيسية» وفعّل «فتح كتطبيق ويب» إذا ظهر.',other:'على Android: افتح قائمة Chrome ⋮ واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».',close:'إغلاق'},
  tr: {install:'Uygulamayı cihazına yükle',ios:'iPhone: Safari’de Paylaş > Ana Ekrana Ekle. Varsa Web Uygulaması Olarak Aç seçeneğini etkinleştir.',other:'Android: Chrome ⋮ menüsünden Uygulamayı yükle veya Ana ekrana ekle seçeneğini seç.',close:'Kapat'},
  en: {install:'Install the app',ios:'iPhone: in Safari, tap Share > Add to Home Screen. Enable Open as Web App if shown.',other:'Android: in Chrome, open ⋮ and choose Install app or Add to Home screen.',close:'Close'}
};
export default function PwaInstall({lang='ar'}) {
  const [installed,setInstalled] = useState(standalone);
  const [guide,setGuide] = useState(false);
  const [busy,setBusy] = useState(false);
  useEffect(() => {
    const media=window.matchMedia('(display-mode: standalone)');
    const refresh=()=>setInstalled(standalone());
    window.addEventListener('buruj-pwa-change',refresh);
    const installedEvent=()=>{setInstalled(true);setGuide(false);};
    window.addEventListener('appinstalled',installedEvent);
    media.addEventListener?.('change',refresh);
    return ()=>{window.removeEventListener('buruj-pwa-change',refresh);window.removeEventListener('appinstalled',installedEvent);media.removeEventListener?.('change',refresh);};
  },[]);
  const t=words[lang]||words.ar;
  if(installed) return null;
  async function install(){
    if(!installPrompt){setGuide(true);return;}
    const prompt=installPrompt;installPrompt=null;setBusy(true);
    try{await prompt.prompt();const choice=await prompt.userChoice;if(choice.outcome==='accepted'){setGuide(false);setInstalled(true);}else setGuide(true);}
    catch{setGuide(true);}finally{setBusy(false);}
  }
  return <div className="mt-5 pt-4 border-t border-slate-100">
    <button type="button" disabled={busy} onClick={install} className="w-full flex items-center justify-center gap-2 py-3 px-3 font-bold text-sm text-sky-700 bg-sky-50 hover:bg-sky-100 rounded-2xl transition"><Download size={18}/>{t.install}</button>
    {guide&&<div role="status" className="mt-3 rounded-xl border border-sky-100 bg-white p-3 text-xs leading-relaxed text-slate-600 space-y-2"><Smartphone size={18} className="text-sky-600"/><p>{t.ios}</p><p>{t.other}</p><button type="button" onClick={()=>setGuide(false)} className="text-sky-700 font-bold">{t.close}</button></div>}
  </div>;
}

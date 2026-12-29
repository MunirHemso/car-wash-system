import {useRef,useState,useEffect} from 'react';
import {Camera,ImagePlus,X,LoaderCircle} from 'lucide-react';
import './plate.css';

const copy = {
  ar:['تصوير النمرة','اختيار صورة','خلّي النمرة كاملة داخل الإطار','التقاط','عم نقرأ النمرة…','راجع النمرة قبل الحفظ','ما قدرنا نقرأ النمرة. قرّب الكاميرا أو اكتبها يدوياً.','الكاميرا غير متاحة. اختر صورة أو اكتب النمرة.','إلغاء','تفاصيل إضافية'],
  tr:['Plakayı tara','Fotoğraf seç','Plakayı çerçeveye hizalayın','Fotoğraf çek','Plaka okunuyor…','Kaydetmeden önce plakayı kontrol edin','Okunamadı. Yaklaşın veya elle yazın.','Kamera açılamadı. Fotoğraf seçin veya elle yazın.','İptal','Ek bilgiler'],
  en:['Scan plate','Choose photo','Fit the whole plate inside the frame','Capture','Reading plate…','Check the plate before saving','Try a closer photo or enter the plate manually.','Camera unavailable. Choose a photo or type the plate.','Cancel','Extra details']
};
export const detailsLabel = lang => (copy[lang] || copy.ar)[9];

const logoCopy = {
  ar:['تصوير الشعار','وسّط الشعار وخليه يملأ الإطار','عم نتعرّف على الشعار…','تأكّد من الماركة المختارة','الشعار غير واضح. جرّب مرة تانية أو اختَر الماركة.','الكاميرا غير متاحة. اختر صورة أو حدّد الماركة.'],
  tr:['Logoyu tara','Logoyu ortalayın ve çerçeveyi doldurun','Logo okunuyor…','Markayı kontrol edin','Tekrar deneyin ya da markayı seçin.','Kamera açılamadı. Fotoğraf veya marka seçin.'],
  en:['Scan badge','Center the badge and fill the frame','Reading badge…','Check the selected make','Try again or select the make.','Camera unavailable. Choose a photo or make.']
};
export default function PlateField({lang,label,value,onChange,bike,busy,setBusy,brands,brand,setBrand,brandLabel}) {
  const l = copy[lang] || copy.ar;
  const b = logoCopy[lang] || logoCopy.ar;
  const [logo,setLogo]=useState(false);
  const dialog=useRef(), video=useRef(), frame=useRef(), file=useRef(), request=useRef(), stream=useRef();
  const [hint,setHint]=useState(null);
  const [useNative,setUseNative]=useState(false);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    if(!value && !brand)setHint(null);
  },[value,brand]);
  function stopCamera(){
    stream.current?.getTracks().forEach(track=>track.stop());
    stream.current=null;
    if(video.current) video.current.srcObject=null;
  }
  function cancel(){
    request.current?.abort();
    request.current=null;
    stopCamera();
    dialog.current?.close();
    setBusy(false);
    setHint(null);
  }
  useEffect(()=>()=>{
    request.current?.abort();
    stopCamera();
    setBusy(false);
  },[setBusy]);

  async function openCamera(forLogo){
    cancel();
    setLogo(forLogo);
    if(useNative || !navigator.mediaDevices?.getUserMedia || !dialog.current.showModal){
      file.current.setAttribute('capture','environment');
      file.current.click();
      return;
    }
    const job=new AbortController();
    request.current=job;
    setReady(false);
    dialog.current.showModal();
    try {
      const media=await navigator.mediaDevices.getUserMedia({audio:false,video:{
        facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}
      }});
      if(job.signal.aborted){media.getTracks().forEach(t=>t.stop());return;}
      stream.current=media;
      video.current.srcObject=media;
      await video.current.play();
      if(!job.signal.aborted) setReady(true);
    } catch {
      if(!job.signal.aborted){cancel();setUseNative(true);setHint(7);}
    }
  }

  async function scan(source){
    cancel();
    const job=new AbortController();
    request.current=job;
    setBusy(true);
    const timeout=setTimeout(()=>{
      if(request.current===job){cancel();setHint(6);}
    },45000);
    try {
      const image = source instanceof File ? await createImageBitmap(source) : source;
      try {
        if(job.signal.aborted)return;
        const result=logo
          ? await (await import('./brandReader')).readBrand(image,brands,job.signal)
          : await (await import('./plateReader')).readPlate(image,bike,job.signal);
        if(job.signal.aborted)return;
        if(result) (logo?setBrand:onChange)(result);
        setHint(result?5:6);
      } finally {image.close?.();}
    } catch {
      if(!job.signal.aborted)setHint(6);
    } finally {
      clearTimeout(timeout);
      if(request.current===job){request.current=null;setBusy(false);}
    }
  }

  function capture(){
    const el=video.current;
    if(!el.videoWidth || !el.videoHeight) return;
    const box=el.getBoundingClientRect(), area=frame.current.getBoundingClientRect();
    const scale=Math.max(box.width/el.videoWidth,box.height/el.videoHeight);
    const w=area.width/scale, h=area.height/scale;
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(w);canvas.height=Math.round(h);
    canvas.getContext('2d').drawImage(el,(el.videoWidth-w)/2,(el.videoHeight-h)/2,w,h,0,0,canvas.width,canvas.height);
    scan(canvas);
  }
  const controls = forLogo => <div className="plate-actions">
      <button type="button" disabled={busy && logo!==forLogo}
        onClick={()=>busy?cancel():openCamera(forLogo)}>
        {busy && logo===forLogo?<LoaderCircle className="animate-spin"/>:<Camera/>}
        {busy && logo===forLogo?l[8]:forLogo?b[0]:l[0]}
      </button>
      <button type="button" aria-label={l[1]+' · '+(forLogo?brandLabel:label)} disabled={busy}
        onClick={()=>{setLogo(forLogo);setHint(null);file.current.removeAttribute('capture');file.current.click();}}><ImagePlus/></button>
    </div>;
  return <div className="plate-entry">
    <input hidden ref={file} type="file" accept="image/*" onChange={e=>{
      const photo=e.target.files?.[0]; e.target.value=''; if(photo)scan(photo);
    }}/>
    <div className="plate-row">{controls(false)}
    <input className="plate-number" type="text" aria-label={label} placeholder={label} value={value}
      readOnly={busy} dir="auto" required autoCapitalize="characters" autoComplete="off"
      onChange={e=>{setHint(null);onChange(e.target.value);}}/></div>
    {!bike && <div className="plate-row">{controls(true)}
      <select aria-label={brandLabel} value={brand} disabled={busy} onChange={e=>{setHint(null);setBrand(e.target.value);}}>
        <option value="">{lang==='ar'?'ماركة السيارة':brandLabel}</option>
        {brands.map(x=><option key={x}>{x}</option>)}
      </select>
    </div>}
    <div role="status" className={hint===5?'plate-ok':''}>{busy?(logo?b[2]:l[4]):hint && (logo?b[hint-2]:l[hint])}</div>
    <dialog className="plate-camera" ref={dialog} onCancel={cancel} aria-label={logo?b[0]:l[0]}>
      <div><strong>{logo?b[1]:l[2]}</strong><button type="button" aria-label={l[8]} onClick={cancel}><X/></button></div>
      <section>
        <video ref={video} muted autoPlay playsInline/>
        <i ref={frame} className={logo?'plate-logo':bike?'plate-bike':''}/>
      </section>
      <button type="button" disabled={!ready} onClick={capture}><Camera/>{l[3]}</button>
    </dialog>
  </div>;
}

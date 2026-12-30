import {useRef,useState,useEffect} from 'react';
import {Camera,ImagePlus,X,LoaderCircle} from 'lucide-react';
import './plate.css';

const copy = {
  ar:['تصوير النمرة','اختيار صورة','خلّي النمرة كاملة داخل الإطار','التقاط','عم نقرأ النمرة…','راجع النمرة قبل الحفظ','ما قدرنا نقرأ النمرة. قرّب الكاميرا أو اكتبها يدوياً.','الكاميرا غير متاحة. اختر صورة أو اكتب النمرة.','إلغاء','تفاصيل إضافية'],
  tr:['Plakayı tara','Fotoğraf seç','Plakayı çerçeveye hizalayın','Fotoğraf çek','Plaka okunuyor…','Kaydetmeden önce plakayı kontrol edin','Okunamadı. Yaklaşın veya elle yazın.','Kamera açılamadı. Fotoğraf seçin veya elle yazın.','İptal','Ek bilgiler'],
  en:['Scan plate','Choose photo','Fit the whole plate inside the frame','Capture','Reading plate…','Check the plate before saving','Try a closer photo or enter the plate manually.','Camera unavailable. Choose a photo or type the plate.','Cancel','Extra details']
};
export const detailsLabel = lang => (copy[lang] || copy.ar)[9];
const feedback = {
  ar:['الصورة الملتقطة','وصلت الصورة، بس ما تعرّفنا على النمرة. صوّر من أقرب أو اكتبها يدوياً.','تعذّر التقاط الصورة أو فتحها. جرّب كاميرا الهاتف.','وصلت الصورة، بس أداة القراءة ما اشتغلت. تحقّق من الاتصال وأعد المحاولة.','انتهت مهلة القراءة. جرّب قراءة الصورة مجدداً.','كاميرا الهاتف','إعادة القراءة','إزالة المعاينة'],
  en:['Captured photo','Photo received. Move closer or type the plate.','Unable to capture or open photo. Try the phone camera.','Photo received. Reader unavailable. Check your connection and retry.','Reading timed out. Retry the photo.','Phone camera','Retry scan','Remove preview'],
  tr:['Çekilen fotoğraf','Fotoğraf alındı. Yaklaşın veya plakayı yazın.','Fotoğraf alınamadı. Telefon kamerasını deneyin.','Fotoğraf alındı. Okuyucu çalışmadı. Bağlantınızı kontrol edin.','Okuma zaman aşımına uğradı.','Telefon kamerası','Tekrar oku','Önizlemeyi kaldır']
};

async function snapshot(source){
  if(!(source instanceof File))return source;
  const url=URL.createObjectURL(source);
  try{
    const img=new Image();
    img.src=url;
    await img.decode();
    const scale=Math.min(1,1920/Math.max(img.naturalWidth,img.naturalHeight));
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(img.naturalWidth*scale);
    canvas.height=Math.round(img.naturalHeight*scale);
    canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
    return canvas;
  }finally{URL.revokeObjectURL(url);}
}

const logoCopy = {
  ar:['تصوير الشعار','وسّط الشعار وخليه يملأ الإطار','عم نتعرّف على الشعار…','تأكّد من الماركة المختارة','الشعار غير واضح. جرّب مرة تانية أو اختَر الماركة.','الكاميرا غير متاحة. اختر صورة أو حدّد الماركة.'],
  tr:['Logoyu tara','Logoyu ortalayın ve çerçeveyi doldurun','Logo okunuyor…','Markayı kontrol edin','Tekrar deneyin ya da markayı seçin.','Kamera açılamadı. Fotoğraf veya marka seçin.'],
  en:['Scan badge','Center the badge and fill the frame','Reading badge…','Check the selected make','Try again or select the make.','Camera unavailable. Choose a photo or make.']
};
export default function PlateField({lang,label,value,onChange,bike,busy,setBusy,brands,brand,setBrand,brandLabel}) {
  const l = copy[lang] || copy.ar;
  const b = logoCopy[lang] || logoCopy.ar;
  const f = feedback[lang] || feedback.ar;
  const [photo,setPhoto]=useState(null);
  const [logo,setLogo]=useState(false);
  const dialog=useRef(), video=useRef(), frame=useRef(), file=useRef(), request=useRef(), stream=useRef();
  const [hint,setHint]=useState(null);
  const [choices,setChoices]=useState([]);
  function chooseBrand(name){
    setBrand(name);
    setChoices([]);
    setHint(null);
  }
  const [useNative,setUseNative]=useState(false);
  const [ready,setReady]=useState(false);
  useEffect(()=>{
    if(!value && !brand){setHint(null);setPhoto(null);}
  },[value,brand]);
  function stopCamera(){
    stream.current?.getTracks().forEach(track=>track.stop());
    stream.current=null;
    if(video.current) video.current.srcObject=null;
  }
  function cancel(){
    setChoices([]);
    request.current?.abort();
    request.current=null;
    stopCamera();
    dialog.current?.close?.();
    setBusy(false);
    setHint(null);
  }
  useEffect(()=>()=>{
    request.current?.abort();
    stopCamera();
    setBusy(false);
  },[setBusy]);

  function nativeCamera(){
    file.current.setAttribute('capture','environment');
    file.current.click();
  }
  async function openCamera(forLogo){
    cancel();
    setPhoto(null);
    setLogo(forLogo);
    if(useNative || !navigator.mediaDevices?.getUserMedia || !dialog.current.showModal){
      nativeCamera();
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
      if(!job.signal.aborted && video.current.readyState>=2) setReady(true);
    } catch {
      if(!job.signal.aborted){cancel();setUseNative(true);setHint(7);}
    }
  }

  async function scan(source){
    cancel();
    if(source instanceof File)setPhoto(null);
    const job=new AbortController();
    request.current=job;
    setBusy(true);
    let captured=false;
    const timeout=setTimeout(()=>{
      if(request.current===job){cancel();setHint(captured?10:8);}
    },45000);
    try {
        const image = await snapshot(source);
        if(job.signal.aborted)return;
        const thumb=document.createElement('canvas');
        const ratio=Math.min(1,480/Math.max(image.width,image.height));
        thumb.width=Math.max(1,Math.round(image.width*ratio));
        thumb.height=Math.max(1,Math.round(image.height*ratio));
        thumb.getContext('2d').drawImage(image,0,0,thumb.width,thumb.height);
        const preview=thumb.toDataURL('image/jpeg',.56);
        if(preview==='data:,')throw Error('Empty capture');
        setPhoto({image,preview});
        captured=true;
        let suggestions=[];
        const result=logo
          ? await (await import('./brandReader')).readBrand(image,brands,job.signal,items=>{suggestions=items;})
          : await (await import('./plateReader')).readPlate(image,bike,job.signal,false,source===photo?.image);
        if(job.signal.aborted)return;
        if(logo && result && brand && result!==brand){
          setChoices([result,brand]);
          setHint(6);
          return;
        }
        if(logo)setChoices(suggestions);
        if(result) (logo?setBrand:onChange)(result);
        setHint(result?5:6);
    } catch {
      if(!job.signal.aborted)setHint(captured?9:8);
    } finally {
      clearTimeout(timeout);
      if(request.current===job){request.current=null;setBusy(false);}
    }
  }

  function capture(){
    const el=video.current;
    try {
    if(!el.videoWidth || !el.videoHeight || el.readyState<2) throw Error('Frame unavailable');
    const box=el.getBoundingClientRect(), area=frame.current.getBoundingClientRect();
    const scale=Math.max(box.width/el.videoWidth,box.height/el.videoHeight);
    const w=area.width/scale, h=area.height/scale;
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(w);canvas.height=Math.round(h);
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(el,(el.videoWidth-w)/2,(el.videoHeight-h)/2,w,h,0,0,canvas.width,canvas.height);
    // Read the frame before releasing the Android video track.
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    if(!pixels.some((v,i)=>i%4!==3 && v>5))throw Error('Blank frame');
    scan(canvas);
    }catch{cancel();setHint(8);}
  }
  const controls = forLogo => <div className="plate-actions">
      <button type="button" disabled={busy && logo!==forLogo}
        onClick={()=>busy?cancel():openCamera(forLogo)}>
        {busy && logo===forLogo?<LoaderCircle className="animate-spin"/>:<Camera/>}
        {busy && logo===forLogo?l[8]:forLogo?b[0]:l[0]}
      </button>
      <button type="button" aria-label={l[1]+' · '+(forLogo?brandLabel:label)} disabled={busy}
        onClick={()=>{setChoices([]);setPhoto(null);setLogo(forLogo);setHint(null);file.current.removeAttribute('capture');file.current.click();}}><ImagePlus/></button>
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
      <select aria-label={brandLabel} value={brand} disabled={busy} onChange={e=>chooseBrand(e.target.value)}>
        <option value="">{lang==='ar'?'ماركة السيارة':brandLabel}</option>
        {brands.map(x=><option key={x}>{x}</option>)}
      </select>
    </div>}
    {photo && <div className="plate-preview">
      <img src={photo.preview} alt={f[0]}/>
      <button type="button" aria-label={f[7]} onClick={()=>{cancel();setPhoto(null);}}><X/></button>
    </div>}
    <div role="status" className={hint===5?'plate-ok':''}>
      {choices.length ? ({ar:'ما غيّرنا الماركة. اختَر الماركة الصحيحة أو حدّدها من القائمة.',en:'Make unchanged. Confirm the make or select it from the list.',tr:'Marka değişmedi. Doğru markayı onaylayın veya listeden seçin.'})[lang]
        :busy?(logo?b[2]:l[4]):hint>=8?f[hint-6]:hint===6&&!logo?f[1]:hint && (logo?b[hint-2]:l[hint])}
    </div>
    {!!choices.length && <div className="plate-retry brand-choices">
      {choices.map(name=><button type="button" key={name} onClick={()=>chooseBrand(name)}>{name}</button>)}
    </div>}
    {!busy && !choices.length && hint>=6 && <div className="plate-retry">
      <button type="button" onClick={nativeCamera}><Camera/>{f[5]}</button>
      {photo && <button type="button" onClick={()=>scan(photo.image)}>{f[6]}</button>}
    </div>}
    <dialog className="plate-camera" ref={dialog} onCancel={cancel} aria-label={logo?b[0]:l[0]}>
      <div><strong>{logo?b[1]:l[2]}</strong><button type="button" aria-label={l[8]} onClick={cancel}><X/></button></div>
      <section>
        <video ref={video} muted autoPlay playsInline onPlaying={()=>setReady(true)}/>
        <i ref={frame} className={logo?'plate-logo':bike?'plate-bike':''}/>
      </section>
      <button type="button" disabled={!ready} onClick={capture}><Camera/>{l[3]}</button>
    </dialog>
  </div>;
}

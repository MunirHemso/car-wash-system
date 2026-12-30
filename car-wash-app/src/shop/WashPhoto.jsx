import {Camera,ImagePlus} from 'lucide-react';

// Re-encode from decoded pixels (no EXIF), prefer the smaller format at
// each quality tier, and bound the actual data URL stored in JSON.
export async function compressPhoto(file){
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();
    img.src=url;
    await img.decode();
    const canvas=document.createElement('canvas');
    const ctx=canvas.getContext('2d');
    for(const [edge,q] of [[300,.48],[256,.41],[208,.38],[160,.34],[112,.3]]){
      const ratio=Math.min(1,edge/Math.max(img.naturalWidth,img.naturalHeight));
      canvas.width=Math.max(1,Math.round(img.naturalWidth*ratio));
      canvas.height=Math.max(1,Math.round(img.naturalHeight*ratio));
      ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const best=['image/webp','image/jpeg'].map(type=>canvas.toDataURL(type,q))
        .filter(s=>/^data:image\/(webp|jpeg);base64,/.test(s)).sort((a,b)=>a.length-b.length)[0];
      if(best?.length<=10922)return best;
    }
    throw Error('Photo too large');
  }finally{URL.revokeObjectURL(url);}
}

export function WashPhoto({label,value,onPhoto,disabled}){
  return <div className="flex items-center gap-2">
    {value && <img className="w-16 h-14 rounded-xl object-contain" alt={label} src={value}/>}
    <label className="flex flex-1 items-center justify-center gap-2 py-3 rounded-xl bg-blue-50 text-blue-700 text-xs font-bold cursor-pointer">
      <Camera size={18}/>{label} {value?'✓':''}
      <input hidden disabled={disabled} type="file" accept="image/*" capture="environment" onChange={onPhoto}/>
    </label>
    <label className="p-3 bg-slate-100 text-slate-700 rounded-xl cursor-pointer">
      <ImagePlus size={18}/><input aria-label={label} hidden disabled={disabled} type="file" accept="image/*" onChange={onPhoto}/>
    </label>
  </div>
}

export const washText={
 ar:['استلام المركبة','بدء الغسيل','قيد الغسيل','إتمام الغسيل','تأكيد التسليم','رجوع','يُسجّل تاريخ ووقت الاستلام تلقائياً','يُسجّل تاريخ ووقت التسليم تلقائياً','أضف الصورة المطلوبة','اختر طريقة الدفع','المركبة مسجّلة قيد الغسيل','تم تسليم المركبة مسبقاً','تم الاستلام','أدخل النمرة والماركة والخدمة','اختر المركبة لإتمام الغسيل'],
 tr:['Araç kabul','Yıkamayı başlat','Yıkanıyor','Yıkamayı bitir','Teslimi onayla','Geri','Giriş tarihi ve saati otomatik kaydedilir','Teslim tarihi ve saati otomatik kaydedilir','Fotoğraf ekleyin','Ödeme yöntemi seçin','Araç zaten yıkanıyor','Araç teslim edilmiş','Araç alındı','Plaka, marka ve hizmet girin','Teslim edilecek aracı seçin'],
 en:['Check in','Start wash','In progress','Finish wash','Confirm handover','Back','Arrival time and date are recorded automatically','Handover time and date are recorded automatically','Add the required photo','Choose payment method','Already in progress','Already completed','Checked in','Enter plate, make and service','Select a vehicle to finish']
};

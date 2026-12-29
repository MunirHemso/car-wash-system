import {createWorker, PSM} from 'tesseract.js';
import {arabicSerial} from './arabicDigits';

export function plateCandidate(raw) {
  const text = raw.normalize('NFKC').toUpperCase()
    .replace(/[٠-٩۰-۹]/g, c => String(c.charCodeAt(0) & 15))
    .replace(/[\u200e\u200f\u202a-\u202e]/g,'')
    .replace(/[^A-Z0-9\u0621-\u064a]+/g,' ').trim();
  const latin = text.replace(/[\u0621-\u064a ]/g,'').replace(/^(TR|SYR?)/,'');
  const tr = latin.match(/^(0[1-9]|[1-7]\d|8[01])([A-Z]{1,3})(\d{2,5})$/);
  if (tr && latin.length>=7 && latin.length<=8) return tr.slice(1).join(' ');
  // Preserve leading zeroes and avoid inventing letters for numeric plates.
  const clean = text.replace(/\b(SYR|SY|SYRIA)\b/g,'').replace(/سورية|سوريا/g,'').trim();
  const digits = clean.replace(/\D/g,'');
  if (digits.length<3 || digits.length>8) return '';
  if (/^\d[\d ]+$/.test(clean)) return digits;
  if (/^[A-Z]{1,3} ?\d{3,7}$|^\d{3,7} ?[A-Z]{1,3}$/.test(clean)) return clean;
  if (/^[\u0621-\u064a0-9 ]+$/.test(clean) && clean.length<=18) return clean;
  return '';
}

function prepare(source) {
  const factor = Math.min(1480/source.width, 940/source.height, 3);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(source.width*factor);
  canvas.height = Math.round(source.height*factor);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.filter = 'grayscale(1) contrast(145%)';
  ctx.drawImage(source,0,0,canvas.width,canvas.height);
  return canvas;
}

export function readBadgeText(source,signal){
  return readPlate(source,false,signal,true);
}

export async function readPlate(source, multiLine, signal, badge=false) {
  if(signal.aborted) return '';
  const root = new URL('/plate-ocr/', location.href).href;
  const canvas = prepare(source);
  if(!badge){
    const digits=arabicSerial(canvas);
    if(digits)return plateCandidate(digits);
  }
  const worker = await createWorker(badge?'eng':['eng','ara'],1,{
    workerPath:root+'worker.min.js', workerBlobURL:false, corePath:root, langPath:root,
    errorHandler:()=>{}
  });
  const stop = () => worker.terminate();
  signal.addEventListener('abort',stop,{once:true});
  try {
    if (signal.aborted) return '';
    const modes = multiLine ? [PSM.SINGLE_BLOCK, PSM.SINGLE_LINE] : [PSM.SINGLE_LINE, PSM.SINGLE_BLOCK];
    for (const mode of modes) {
      await worker.setParameters({tessedit_pageseg_mode:mode});
      const {data} = await worker.recognize(canvas);
      if(badge && data.confidence>=40 && data.text.trim()) return data.text;
      if(badge) continue;
      const result = plateCandidate(data.text);
      if (result && data.confidence>=32) return result;
    }
    return '';
  } finally {
    signal.removeEventListener('abort',stop);
    await worker.terminate();
  }
}

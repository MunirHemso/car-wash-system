import {createWorker, PSM} from 'tesseract.js';
import {arabicSerial,segments} from './arabicDigits';

export function plateCandidate(raw) {
  const text = raw.normalize('NFKC').toUpperCase()
    .replace(/[٠-٩۰-۹]/g, c => String(c.charCodeAt(0) & 15))
    .replace(/[\u200e\u200f\u202a-\u202e]/g,'')
    .replace(/[^A-Z0-9\u0621-\u064a]+/g,' ').trim();
  const latin = text.replace(/[\u0621-\u064a ]/g,'').replace(/^(TR|SYR?)/,'');
  const tr = latin.match(/^(0[1-9]|[1-7]\d|8[01])([A-Z]{1,3})(\d{2,5})$/);
  if (tr && latin.length>=6 && latin.length<=8) return tr.slice(1).join(' ');
  // Preserve leading zeroes and avoid inventing letters for numeric plates.
  const clean = text.replace(/\b(SYR|SY|SYRIA)\b/g,'').replace(/سورية|سوريا/g,'').trim();
  const digits = clean.replace(/\D/g,'');
  if (digits.length<3 || digits.length>8) return '';
  if (/^\d[\d ]+$/.test(clean)) return digits;
  if (/^[A-Z]{1,3} ?\d{3,7}$|^\d{3,7} ?[A-Z]{1,3}$/.test(clean)) return clean;
  if (/^[\u0621-\u064a0-9 ]+$/.test(clean) && clean.length<=18) return clean;
  return '';
}

function prepare(source, retry) {
  const factor = Math.min(1480/source.width, 940/source.height, 3);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(source.width*factor);
  canvas.height = Math.round(source.height*factor);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.filter = retry ? 'grayscale(1) contrast(190%) brightness(120%)' : 'grayscale(1) contrast(145%)';
  ctx.drawImage(source,0,0,canvas.width,canvas.height);
  return canvas;
}

// Isolate a row of similarly sized characters, leaving out frames, screws
// and country strips. Keep the full photo for multi-line and Arabic reads.
function characterRow(canvas) {
  const {width:w,height:h}=canvas;
  const boxes=segments(canvas).filter(b=>b.h>h*.12 && b.h<h*.94 &&
    b.h>22 && b.w/b.h>.08 && b.w/b.h<1.25);
  if(boxes.length<3 || boxes.length>120)return null;
  let line=[];
  for(const base of boxes) {
    const row=boxes.filter(b=>Math.abs(b.h-base.h)<base.h*.27 &&
      Math.abs(b.top+b.h/2-base.top-base.h/2)<base.h*.32);
    if(row.length>line.length)line=row;
  }
  if(line.length<3 || line.length>9)return null;
  const top=Math.min(...line.map(b=>b.top)), bottom=Math.max(...line.map(b=>b.top+b.h));
  const left=line[0].x, right=Math.max(...line.map(b=>b.x+b.w));
  if(right-left<(bottom-top)*1.4)return null;
  const pad=Math.round((bottom-top)*.2);
  const crop=document.createElement('canvas');
  crop.width=right-left+2*pad;
  crop.height=bottom-top+2*pad;
  const ctx=crop.getContext('2d');
  ctx.fillStyle='white';
  ctx.fillRect(0,0,crop.width,crop.height);
  ctx.drawImage(canvas,left,top,right-left,bottom-top,pad,pad,right-left,bottom-top);
  return crop;
}

export function readBadgeText(source,signal){
  return readPlate(source,false,signal,true);
}

export async function readPlate(source, multiLine, signal, badge=false, retry=false) {
  if(signal.aborted) return '';
  const root = new URL('/plate-ocr/', location.href).href;
  const canvas = prepare(source,retry);
  const row=!badge && !multiLine ? characterRow(canvas) : null;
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
    const attempts=modes.map(mode=>[canvas,mode]);
    if(row)attempts.unshift([row,PSM.SINGLE_LINE]);
    for (const [input,mode] of attempts) {
      if(signal.aborted)return '';
      await worker.setParameters({tessedit_pageseg_mode:mode});
      const {data} = await worker.recognize(input);
      if(badge && data.confidence>=40 && data.text.trim()) return data.text;
      if(badge) continue;
      const result = plateCandidate(data.text);
      if(input===row && !/^\d{2} [A-Z]{1,3} \d{2,5}$/.test(result))continue;
      if (result && data.confidence>=32) return result;
    }
    return '';
  } finally {
    signal.removeEventListener('abort',stop);
    await worker.terminate();
  }
}

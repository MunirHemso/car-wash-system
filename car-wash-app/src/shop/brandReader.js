import {siAlfaromeo,siAudi,siBmw,siChevrolet,siCitroen,siDacia,siFiat,siFord,siHonda,siHyundai,siJeep,siKia,siLandrover,siMazda,siMercedes,siMg,siMini,siMitsubishi,siNissan,siOpel,siPeugeot,siPorsche,siRenault,siSeat,siSkoda,siSubaru,siSuzuki,siTesla,siToyota,siVolkswagen,siVolvo} from 'simple-icons';
const badges=[siAlfaromeo,siAudi,siBmw,siChevrolet,siCitroen,siDacia,siFiat,siFord,siHonda,siHyundai,siJeep,siKia,siLandrover,siMazda,siMercedes,siMg,siMini,siMitsubishi,siNissan,siOpel,siPeugeot,siPorsche,siRenault,siSeat,siSkoda,siSubaru,siSuzuki,siTesla,siToyota,siVolkswagen,siVolvo];
const normalize = s=>s.normalize('NFD').toUpperCase().replace(/[^A-Z0-9]/g,'');
const size=96;

// Compare edges instead of colours so a light badge on dark paint also matches.
function signature(ctx){
  const pixels=ctx.getImageData(0,0,size,size).data;
  const gray=new Float32Array(size*size);
  for(let i=0;i<gray.length;i++)greyPixel(i);
  function greyPixel(i){gray[i]=(pixels[i*4]+pixels[i*4+1]*2+pixels[i*4+2])/4;}
  const hist=new Float32Array(12*12*4);
  for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++){
    const i=y*size+x, dx=gray[i+1]-gray[i-1], dy=gray[i+size]-gray[i-size];
    const weight=Math.hypot(dx,dy);
    if(weight<14)continue;
    const bin=Math.round(4*Math.atan2(dy,dx)/Math.PI+4)%4;
    const u=x/8-.5,v=y/8-.5;
    for(let a=Math.floor(u);a<=Math.ceil(u);a++)for(let b=Math.floor(v);b<=Math.ceil(v);b++){
      if(a>=0 && b>=0 && a<12 && b<12)hist[4*(12*b+a)+bin]+=weight*(1-Math.abs(a-u))*(1-Math.abs(b-v));
    }
  }
  const length=Math.hypot(...hist)||1;
  return hist.map(n=>n/length);
}

function canvas(){
  const c=document.createElement('canvas');
  c.width=c.height=size;
  return c.getContext('2d',{willReadFrequently:true});
}
let templates;
function references(){
  const ctx=canvas();
  const list=[];
  for(const badge of badges){
    const path=new Path2D(badge.path);
    for(const scale of [.64,.74,.84,.94]){
      ctx.fillStyle='white';
      ctx.fillRect(0,0,size,size);
      ctx.save();
      ctx.translate(size*(1-scale)/2,size*(1-scale)/2);
      ctx.scale(4*scale,4*scale);
      ctx.fillStyle='black';
      ctx.fill(path);
      ctx.restore();
      list.push({slug:badge.slug,hist:signature(ctx)});
    }
  }
  return list;
}
export async function readBrand(image,brands,signal){
  templates??=references();
  const ctx=canvas();
  const side=Math.max(image.width,image.height);
  const scores=new Map();
  ctx.imageSmoothingQuality='high';
  for(const x of [-4,0,4])for(const y of [-4,0,4]){
    ctx.fillStyle='white';
    ctx.fillRect(0,0,size,size);
    const w=image.width*size/side,h=image.height*size/side;
    ctx.drawImage(image,(size-w)/2+x,(size-h)/2+y,w,h);
    const observed=signature(ctx);
    for(const {slug,hist} of templates){
      let dot=0;
      for(let i=0;i<hist.length;i++)dot+=hist[i]*observed[i];
      scores.set(slug,Math.max(scores.get(slug)||0,dot));
    }
  }
  const [[slug,score],[,runner]]=Array.from(scores).sort((a,b)=>b[1]-a[1]);
  if(score>.60 && score-runner>.055){
    const matched=brands.find(b=>normalize(b).startsWith(slug.toUpperCase()));
    if(matched)return matched;
  }
  const {readBadgeText}=await import('./plateReader');
  const text=normalize(await readBadgeText(image,signal));
  return brands.find(b=>b!=='Other' && [normalize(b),...(b==='Mercedes-Benz'?['MERCEDES']:[])].includes(text)) || '';
}

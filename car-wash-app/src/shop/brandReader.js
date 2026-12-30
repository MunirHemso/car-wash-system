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
    for(const scale of [.43,.53,.62,.70,.78,.86,.94]){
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
// A round outline alone cannot separate BMW from other badges. Verify the
// alternating centre colours and the surrounding dark annulus independently.
function hasBmwRoundel(ctx){
  const pixels=ctx.getImageData(0,0,size,size).data;
  const colors=new Uint8Array(size*size);
  for(let i=0;i<colors.length;i++){
    const r=pixels[i*4],g=pixels[i*4+1],b=pixels[i*4+2];
    if(b>75 && b-r>40 && b-g>15 && g>=r-10)colors[i]=1;
    else if(Math.min(r,g,b)>125 && Math.max(r,g,b)-Math.min(r,g,b)<58)colors[i]=2;
    else if(Math.max(r,g,b)<117)colors[i]=3;
  }
  // Sample well inside each quarter to tolerate reflections and metal dividers.
  for(let radius=28;radius>=10;radius-=2){
    for(let cy=36;cy<=60;cy+=2)for(let cx=36;cx<=60;cx+=2){
      const at=(x,y)=>colors[Math.round(cy+radius*y)*size+Math.round(cx+radius*x)];
      if(at(-.34,-.34)!==1 || at(.34,.34)!==1 ||
         at(.34,-.34)!==2 || at(-.34,.34)!==2)continue;
      let correct=0,ring=0;
      for(let q=0;q<4;q++){
        const sx=q%2?1:-1,sy=q<2?1:-1;
        const expected=sx===sy?1:2;
        for(const [x,y] of [[.2,.49],[.49,.2],[.48,.48],[.24,.65],[.65,.24]]){
          if(at(sx*x,sy*y)===expected)correct++;
        }
        for(const [x,y] of [[1.26,.18],[.18,1.26],[.9,.9],[1.15,.65],[.65,1.15]]){
          if(at(sx*x,sy*y)===3)ring++;
        }
      }
      if(correct>=17 && ring>=11)return true;
    }
  }
  return false;
}

export async function readBrand(image,brands,signal,suggest=()=>{}){
  const ctx=canvas();
  const side=Math.max(image.width,image.height);
  const w=image.width*size/side,h=image.height*size/side;
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(image,(size-w)/2,(size-h)/2,w,h);
  if(brands.includes('BMW') && hasBmwRoundel(ctx))return 'BMW';
  if(brands.includes('Mercedes-Benz') && hasStar(image))return 'Mercedes-Benz';
  templates??=references();
  const scores=new Map();
  for(const x of [-8,-4,0,4,8])for(const y of [-8,-4,0,4,8]){
    // Pad with a sampled background colour, not a copy of the badge.
    if(x===-8 && y===-8){
      const [r,g,b]=ctx.getImageData(Math.ceil((size-w)/2),Math.ceil((size-h)/2),1,1).data;
      ctx.fillStyle='rgb('+r+','+g+','+b+')';
    }
    ctx.fillRect(0,0,size,size);
    ctx.drawImage(image,(size-w)/2+x,(size-h)/2+y,w,h);
    const observed=signature(ctx);
    for(const {slug,hist} of templates){
      let dot=0;
      for(let i=0;i<hist.length;i++)dot+=hist[i]*observed[i];
      scores.set(slug,Math.max(scores.get(slug)||0,dot));
    }
  }
  const ranked=Array.from(scores).sort((a,b)=>b[1]-a[1]);
  const [[slug,score],[,runner]]=ranked;
  const nameFor=key=>brands.find(b=>normalize(b)===(key==='mercedes'?'MERCEDESBENZ':key.toUpperCase()));
  const matched=nameFor(slug);
  const round=slug==='bmw'||slug==='nissan';
  // Require the actual name or a human confirmation for Nissan.
  if(matched && slug!=='nissan' && score>(round ? .88 : .76) && score-runner>(round ? .14 : .10))return matched;
  const choices=ranked.filter(([,s])=>s>=.53 && score-s<.12)
    .slice(0,3).map(([key])=>nameFor(key)).filter(Boolean);
  if(round && choices.length){
    for(const brand of ['BMW','Nissan']){
      if(brands.includes(brand) && !choices.includes(brand))choices.splice(1,0,brand);
    }
  }
  if(!choices.length || ['nissan','ford','jeep','fiat','kia'].includes(slug)){
    try {
      const {readBadgeText}=await import('./plateReader');
      const text=normalize(await readBadgeText(image,signal));
      const literal=brands.find(b=>b!=='Other' && [normalize(b),...(b==='Mercedes-Benz'?['MERCEDES']:[])].includes(text));
      if(literal && (!choices.length || choices.includes(literal)))return literal;
    }catch(error){if(!choices.length)throw error;}
  }
  suggest(choices.slice(0,3));
  return '';
}

// Locate small badges away from the centre. Check both polarities of the
// outer ring, all three spokes and the empty sectors between them.
function hasStar(image){
  const c=document.createElement('canvas');
  const scale=Math.min(1,400/Math.max(image.width,image.height));
  const w=c.width=Math.round(image.width*scale),h=c.height=Math.round(image.height*scale);
  if(Math.min(w,h)<26)return false;
  const ctx=c.getContext('2d');
  ctx.drawImage(image,0,0,w,h);
  const rgba=ctx.getImageData(0,0,w,h).data;
  const gray=new Uint8Array(w*h);
  for(let i=0;i<gray.length;i++)gray[i]=(rgba[4*i]+2*rgba[4*i+1]+rgba[4*i+2])/4;
  const seen=new Uint8Array(w*h),queue=new Int32Array(w*h);
  for(const polarity of [1,-1])for(const threshold of [65,105,145,185]){
    seen.fill(0);
    for(let i=0;i<gray.length;i++){
      if(seen[i]||polarity*(gray[i]-threshold)>0)continue;
      let left=w,right=0,top=h,bottom=0,len=1;
      queue[0]=i;seen[i]=1;
      for(let j=0;j<len;j++){
        const p=queue[j],x=p%w,y=Math.floor(p/w);
        left=Math.min(x,left);right=Math.max(x,right);top=Math.min(top,y);bottom=Math.max(bottom,y);
        for(const n of [p-1,p+1,p-w,p+w]){
          if(n<0||n>=gray.length||seen[n]||polarity*(gray[n]-threshold)>0)continue;
          seen[n]=1;queue[len++]=n;
        }
      }
      const dx=right-left,dy=bottom-top;
      if(dx<25||dy<25||dx/dy<.76||dx/dy>1.28||len<dx*1.6||len>dx*dy*.49)continue;
      const sample=(a,r)=>gray[Math.round((top+bottom+dy*r*Math.sin(a))/2)*w+Math.round((left+right+dx*r*Math.cos(a))/2)];
      let ring=0;
      for(let i=0;i<48;i++){
        const a=i*Math.PI/24;
        if([.89,.94,.98].some(r=>polarity*(sample(a,r)-threshold)<=0))ring++;
      }
      if(ring<39)continue;
      for(let turn=-.25;turn<=.26;turn+=.05){
        let count=0;
        for(let arm=0;arm<3;arm++){
          const a=turn-Math.PI/2+arm*2*Math.PI/3;
          let hits=0;
          for(const r of [.25,.36,.46,.56,.66,.76,.82]){
            const peak=Math.min(...[-.08,0,.08].map(offset=>polarity*sample(a+offset,r)));
            const base=Math.min(...[-.92,.92,-.54,.54].map(offset=>polarity*sample(a+offset,r)));
            if(base-peak>39 && base>polarity*threshold && peak<=polarity*threshold+15)hits++;
          }
          if(hits>=5)count++;
        }
        if(count===3)return true;
      }
    }
  }
  return false;
}

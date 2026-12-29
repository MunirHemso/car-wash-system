// For tightly framed numeric plates, compare separated glyphs against local
// Arabic-Indic fonts. General OCR sometimes mistakes several digits for 1.
export function segments(canvas) {
  const {width:w,height:h}=canvas;
  const pixels=canvas.getContext('2d').getImageData(0,0,w,h).data;
  const boxes=[];
  const stack=new Int32Array(w*h);
  function add(i){
    if(pixels[i*4]>=115)return;
    pixels[i*4]=255;
    stack[length++]=i;
  }
  let length=0;
  for(let i=0;i<w*h;i++){
    if(pixels[i*4]>=115)continue;
    let left=w,right=-1,top=h,bottom=-1;
    add(i);
    while(length){
      const pos=stack[--length],x=pos%w,y=Math.floor(pos/w);
      left=Math.min(left,x);right=Math.max(right,x);
      top=Math.min(top,y);bottom=Math.max(bottom,y);
      if(x>0)add(pos-1);
      if(x<w-1)add(pos+1);
      if(y>0)add(pos-w);
      if(y<h-1)add(pos+w);
    }
    if(bottom-top>h*.06 && right-left>w*.005){
      boxes.push({x:left,top,w:right-left+1,h:bottom-top+1});
    }
  }
  return boxes.sort((a,b)=>a.x-b.x);
}

function sample(source,b){
  const c=document.createElement('canvas');
  c.width=20;c.height=28;
  const ctx=c.getContext('2d');
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(source,b.x,b.top,b.w,b.h,0,0,c.width,c.height);
  const rgba=ctx.getImageData(0,0,c.width,c.height).data;
  const values=new Float32Array(c.width*c.height);
  for(let i=0;i<values.length;i++)values[i]=1-rgba[4*i]/255;
  return values;
}

let refs;
function buildRefs(){
  const c=document.createElement('canvas');
  c.width=160;c.height=190;
  const ctx=c.getContext('2d');
  const list=[];
  for(const font of ['Buruj','Arial','sans-serif','Tahoma','serif'])for(const weight of [400,700]){
    ctx.font=weight+' 120px '+font;
    for(const digit of '٠١٢٣٤٥٦٧٨٩'){
      ctx.fillStyle='white';ctx.fillRect(0,0,160,190);
      ctx.fillStyle='black';ctx.fillText(digit,35,140);
      const boxes=segments(c);
      if(boxes.length===1)list.push({digit,values:sample(c,boxes[0]),ratio:boxes[0].w/boxes[0].h});
    }
  }
  return list;
}

export function arabicSerial(canvas){
  const boxes=segments(canvas);
  if(boxes.length<3 || boxes.length>8)return '';
  const height=Math.max(...boxes.map(b=>b.h));
  if(height<canvas.height*.21)return '';
  refs??=buildRefs();
  let text='',total=0;
  for(const box of boxes){
    const pixels=sample(canvas,box);
    let best=Infinity,match='';
    for(const {digit,values,ratio} of refs){
      if((box.h<height*.55)!==(digit==='٠'))continue;
      let diff=0;
      for(let i=0;i<values.length;i++)diff+=Math.abs(values[i]-pixels[i]);
      const error=diff/values.length+.1*Math.abs(Math.log((box.w/box.h)/ratio));
      if(error<best){best=error;match=digit;}
    }
    if(best>.21)return '';
    text+=match;total+=best;
  }
  return total/boxes.length<.12 ? text : '';
}

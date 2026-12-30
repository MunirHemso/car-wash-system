// Compact bilingual invoice/report images for WhatsApp sharing.
// Rendered on the user's device; no customer data is uploaded to an image service.
const labelSets={
 ar:{invoice:'فاتورة غسيل سيارة',report:'تقرير الأداء المالي والتشغيلي',invoiceNo:'رقم الفاتورة',date:'التاريخ',vehicle:'معلومات السيارة',plate:'رقم اللوحة',brand:'الماركة',service:'الخدمة',time:'وقت الدخول والخروج',payment:'طريقة الدفع',total:'إجمالي الأجرة',due:'المبلغ المستحق',done:'تم إكمال خدمة الغسيل',thanks:'شكراً لثقتكم بنا',receipts:'المقبوضات',expenses:'المصروفات',net:'صافي النقد',cash:'كاش',bank:'بنك',debt:'الديون',cars:'السيارات المغسولة',period:'الفترة',unpaid:'غير مدفوع'},
 tr:{invoice:'Araç Yıkama Faturası',report:'Mali ve Operasyon Raporu',invoiceNo:'Fatura No',date:'Tarih',vehicle:'Araç Bilgileri',plate:'Plaka',brand:'Marka',service:'Hizmet',time:'Giriş ve çıkış saati',payment:'Ödeme yöntemi',total:'Toplam tutar',due:'Ödenecek tutar',done:'Yıkama işlemi tamamlandı',thanks:'Bizi tercih ettiğiniz için teşekkür ederiz',receipts:'Tahsilatlar',expenses:'Giderler',net:'Net nakit',cash:'Nakit',bank:'Banka',debt:'Borçlar',cars:'Yıkanan araçlar',period:'Dönem',unpaid:'Ödenmedi'},
 en:{invoice:'Car Wash Invoice',report:'Financial and Operations Report',invoiceNo:'Invoice No.',date:'Date',vehicle:'Vehicle Information',plate:'Plate',brand:'Brand',service:'Service',time:'Start and finish',payment:'Payment method',total:'Total',due:'Amount due',done:'Wash completed',thanks:'Thank you for choosing us',receipts:'Receipts',expenses:'Expenses',net:'Net cash',cash:'Cash',bank:'Bank',debt:'Debts',cars:'Cars washed',period:'Period',unpaid:'Unpaid'}
};
function canvasSetup(){const canvas=document.createElement('canvas');canvas.width=900;canvas.height=1320;const c=canvas.getContext('2d');return {canvas,c};}
function round(c,x,y,w,h,r,color){c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();}
function txt(c,text,x,y,size=28,color='#103453',bold=true,align='right'){c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';c.font=`${bold?'700':'400'} ${size}px system-ui,Arial,sans-serif`;c.fillText(String(text??'—'),x,y,780);}
function row(c,l,v,y,rtl){const x=rtl?820:80;const opp=rtl?80:820;txt(c,l,x,y,25,'#54718b',false,rtl?'right':'left');txt(c,v,opp,y,28,'#103453',true,rtl?'left':'right');c.strokeStyle='#e5eff8';c.beginPath();c.moveTo(80,y+32);c.lineTo(820,y+32);c.stroke();}
function header(c,title,shop,rtl){const g=c.createLinearGradient(0,0,900,300);g.addColorStop(0,'#07316c');g.addColorStop(1,'#028cbd');round(c,0,0,900,300,0,g);txt(c,'BURUJ DEV',rtl?810:90,66,40,'#fff',true,rtl?'right':'left');txt(c,'C A R  W A S H',rtl?810:90,112,19,'#b6eaf9',true,rtl?'right':'left');txt(c,title,rtl?810:90,193,39,'#fff',true,rtl?'right':'left');txt(c,shop,rtl?810:90,249,26,'#d4f2ff',false,rtl?'right':'left');}
function footer(c,thanks,rtl){round(c,0,1200,900,120,0,'#07376c');txt(c,thanks,450,1240,25,'#fff',true,'center');txt(c,'BURUJ DEV · CAR WASH',450,1285,22,'#9ee7f7',true,'center');}
function exportFile(canvas,name){return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(new File([blob],name,{type:'image/png'})):reject(new Error('Image creation failed')),'image/png'));}
export async function createInvoiceImage(inv,{lang='ar',shopName='',currency='TL',service='',method='' }={}){
 const t=labelSets[lang]||labelSets.ar,rtl=lang==='ar', {canvas,c}=canvasSetup();round(c,0,0,900,1320,0,'#eaf7ff');header(c,t.invoice,shopName||inv.shopName||'BURUJ DEV',rtl);
 round(c,44,330,812,146,22,'#fff');txt(c,t.invoiceNo,rtl?810:90,375,24,'#527a99',false,rtl?'right':'left');txt(c,'#'+String(inv.invoiceNumber||inv.id||inv.plate||'—').slice(0,24),rtl?810:90,425,32,'#0b69b5',true,rtl?'right':'left');txt(c,String(inv.date||new Date().toISOString().slice(0,10)),rtl?90:810,388,26,'#123e60',true,rtl?'left':'right');
 round(c,44,496,812,480,22,'#fff');txt(c,t.vehicle,rtl?810:90,544,31,'#007bb5',true,rtl?'right':'left');row(c,t.plate,inv.plate||'—',613,rtl);row(c,t.brand,inv.carModel||'—',689,rtl);row(c,t.service,service||inv.service||'—',765,rtl);row(c,t.time,`${inv.startTime||'—'} — ${inv.endTime||'—'}`,841,rtl);row(c,t.payment,method||inv.method||'—',917,rtl);
 const debt=inv.method==='دين';round(c,44,997,812,176,22,debt?'#fff0ed':'#e3faed');txt(c,debt?t.due:t.total,rtl?810:90,1045,27,debt?'#b74739':'#117848',true,rtl?'right':'left');txt(c,`${Number(inv.price||0).toLocaleString(lang==='tr'?'tr-TR':'en-US')} ${currency}`,rtl?810:90,1114,52,debt?'#ad382c':'#086b46',true,rtl?'right':'left');footer(c,debt?t.unpaid:t.thanks,rtl);return exportFile(canvas,`BURUJ-INV-${String(inv.plate||'car').replace(/[^a-z0-9]/gi,'-')}.png`);
}
export async function createReportImage(data,{lang='ar',currency='TL'}={}){
 const t=labelSets[lang]||labelSets.ar,rtl=lang==='ar';
 const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1680;
 const c=canvas.getContext('2d');const money=n=>Number(n||0).toLocaleString(lang==='tr'?'tr-TR':lang==='ar'?'ar-EG':'en-US',{maximumFractionDigits:2})+' '+currency;
 const direction=rtl?'right':'left',edge=rtl?1000:80;
 const write=(value,x,y,size=30,color='#102e50',weight=700,align='left')=>{c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;c.font=`${weight} ${size}px system-ui,Arial,sans-serif`;c.fillText(String(value??'—'),x,y,920);};
 const panel=(x,y,w,h,color='#fff',border='#d9e8f4')=>{c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,22);c.fill();c.strokeStyle=border;c.lineWidth=2;c.stroke();};
 const gradient=c.createLinearGradient(0,0,1080,360);gradient.addColorStop(0,'#092b61');gradient.addColorStop(0.7,'#0863a4');gradient.addColorStop(1,'#06a9c7');
 c.fillStyle='#eaf6ff';c.fillRect(0,0,1080,1680);c.fillStyle=gradient;c.fillRect(0,0,1080,335);
 c.strokeStyle='#56dafa';c.lineWidth=8;c.beginPath();c.moveTo(0,296);c.bezierCurveTo(280,230,550,390,1080,270);c.stroke();
 write('BURUJ DEV',80,65,42,'#fff',800);write('C A R   W A S H',80,108,18,'#b7eaff',700);
 write(t.report,edge,196,43,'#fff',800,direction);write(data.shopName||'BURUJ DEV',edge,260,30,'#e0f7ff',500,direction);
 panel(45,355,990,102);write(t.period,rtl?975:100,389,24,'#57758e',600,direction);write(`${data.fromD||'—'}  —  ${data.toD||'—'}`,rtl?975:100,430,30,'#0a4776',800,direction);
 const cards=[
 [t.receipts,Number(data.totalRevenue||0),'#e2f9e9','#087c45','◉'],
 [t.expenses,Number(data.totalExpenses||0),'#fff0f1','#a52e43','▤'],
 [t.net,Number(data.netProfit||0),'#e5f3ff','#1264a4','↗'],
 [t.cash,Number(data.cashTotal||0),'#e0f8f3','#087e70','▣'],
 [t.bank,Number(data.bankTotal||0),'#fff5de','#8b6109','▥'],
 [t.debt,Number(data.debtTotal||0),'#f0e9ff','#6945a7','◇']
 ];
 cards.forEach(([name,value,bg,color,symbol],i)=>{const col=i%2,row=Math.floor(i/2),x=45+col*504,y=482+row*185;panel(x,y,486,168,bg);
 write(symbol,x+36,y+50,43,color,800);write(name,x+104,y+47,25,color,700);
 write(money(value),x+38,y+115,40,color,800);});
 const y=1060;const small=[[t.cars,data.totalWashes||0,'🚗'],[lang==='tr'?'Otomobiller':lang==='ar'?'السيارات':'Cars',data.totalCarsCount||0,'●'],[lang==='tr'?'Motosikletler':lang==='ar'?'الدراجات النارية':'Motorcycles',data.totalBikesCount||0,'●']];
 small.forEach(([name,val,sym],i)=>{let x=45+i*336;panel(x,y,318,150,'#fff');write(name,x+24,y+45,23,'#36638b',700);write(val,x+24,y+105,46,'#0a76b5',800);});
 panel(45,1235,990,275,'#fff');write(lang==='tr'?'Tahsilat Dağılımı':lang==='ar'?'توزيع المقبوضات':'Receipt Breakdown',rtl?985:90,1283,30,'#0c4778',800,direction);
 const total=Number(data.cashTotal||0)+Number(data.bankTotal||0);
 const entries=[[t.cash,Number(data.cashTotal||0),'#08a77c'],[t.bank,Number(data.bankTotal||0),'#128bd3']];
 entries.forEach(([label,value,color],i)=>{const yy=1350+i*80;write(label,95,yy,25,'#274a68',700);write(money(value),985,yy,25,'#173b5a',700,'right');c.fillStyle='#e7eff6';c.beginPath();c.roundRect(95,yy+23,890,16,8);c.fill();if(total>0){c.fillStyle=color;c.beginPath();c.roundRect(95,yy+23,Math.max(2,890*value/total),16,8);c.fill();}});
 const footer=c.createLinearGradient(0,1520,1080,1680);footer.addColorStop(0,'#063367');footer.addColorStop(1,'#0676ac');c.fillStyle=footer;c.fillRect(0,1535,1080,145);write('BURUJ DEV · CAR WASH',540,1589,37,'#fff',800,'center');write(lang==='tr'?'Araç Yıkama Yönetim Sistemi':lang==='ar'?'نظام إدارة مغاسل السيارات':'Car Wash Management System',540,1634,22,'#c2efff',500,'center');
 return exportFile(canvas,'BURUJ-REPORT.png');
}
export async function shareImageFile(file,message,phone=''){
 if(navigator.canShare?.({files:[file]})&&navigator.share){try{await navigator.share({files:[file],title:'BURUJ DEV',text:message});return 'shared';}catch(e){if(e.name==='AbortError')return 'cancelled';}}
 const url=URL.createObjectURL(file);const a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
 const clean=String(phone||'').replace(/\D/g,'');window.open(`https://api.whatsapp.com/send?${clean.length>=10?'phone='+clean+'&':''}text=${encodeURIComponent(message)}`,'_blank');return 'downloaded';
}

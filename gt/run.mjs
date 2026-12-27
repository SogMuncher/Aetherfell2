import { chromium } from 'playwright';
const on=['--enable-unsafe-webgpu','--enable-features=Vulkan','--use-webgpu-adapter=swiftshader','--use-angle=swiftshader','--enable-unsafe-swiftshader'];
for (const [name,args] of [['with',on],['without',['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-features=WebGPU']]]) {
  const b=await chromium.launch({channel:'chromium',args}); const p=await b.newPage({viewport:{width:900,height:1000}});
  p.on('console',m=>console.log('OUT',name,m.type(),m.text().slice(0,300))); p.on('pageerror',e=>console.log('OUT err',e.message));
  if(name==='without') await p.addInitScript(()=>{delete Navigator.prototype.gpu});
  await p.goto('file://'+process.cwd()+'/gt/t.html'); await p.click('#go');
  await p.waitForFunction(()=>window.result,null,{timeout:400000});
  console.log('OUT',name,JSON.stringify(await p.evaluate(()=>window.result))); 
  if(name==='with'){const s=await p.evaluate(()=>['ca','cb'].map(i=>{const c=document.createElement('canvas');c.width=480;c.height=270;c.getContext('2d').drawImage(document.getElementById(i),0,0,480,270);return c.toDataURL('image/jpeg',.6)}));s.forEach((x,i)=>console.log('PIC'+i+' '+x.split(',')[1]));}
  await b.close();
}

import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage','--lang=ar-EG']});
const p=await b.newPage(); await p.setViewport({width:1440,height:900});
await p.goto(BASE+'/work',{waitUntil:'networkidle2',timeout:45000});
await new Promise(r=>setTimeout(r,1800));
const info = await p.evaluate(()=>{
  const el=document.querySelector('.bi-ar');
  if(!el)return null;
  const r=el.getBoundingClientRect();
  const cs=getComputedStyle(el);
  let node=el, path=[];
  for(let i=0;i<5&&node;i++){ path.push(node.tagName+'.'+(typeof node.className==='string'?node.className:'')); node=node.parentElement; }
  return {text:el.textContent.trim().slice(0,50), color:cs.color, rect:{x:r.x,y:r.y,w:r.width,h:r.height}, path};
});
console.log(JSON.stringify(info));
if(info) await p.screenshot({path:'/downloads/screens/contrast-work2.png', clip:{x:Math.max(0,info.rect.x-60), y:Math.max(0,info.rect.y-60), width:Math.min(900,info.rect.w+120), height:Math.min(300,info.rect.h+120)}});
await b.close();

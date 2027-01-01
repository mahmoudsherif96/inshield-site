import puppeteer from 'puppeteer-core';
const BASE='http://127.0.0.1:8099';
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:'new',args:['--no-sandbox','--disable-dev-shm-usage']});
const p=await b.newPage(); await p.setViewport({width:1280,height:900});
for (const url of ['/', '/models', '/brands', '/about']) {
  await p.goto(BASE+url,{waitUntil:'networkidle2',timeout:60000});
  await new Promise(r=>setTimeout(r,1500));
  const out = await p.evaluate(()=>{
    const cls = (el)=> (el.className && typeof el.className==='string') ? '.'+el.className.trim().split(/\s+/).slice(0,2).join('.') : el.tagName.toLowerCase();
    const cards = {};
    const secs = {};
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el);
      const r = parseFloat(cs.borderTopLeftRadius)||0;
      const bg = cs.backgroundColor;
      const hasBg = bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent';
      const rect = el.getBoundingClientRect();
      if (r >= 8 && hasBg && rect.width > 120 && rect.height > 60) {
        const k = cls(el)+' r='+Math.round(r);
        cards[k] = (cards[k]||0)+1;
      }
    }
    const main = document.querySelector('main') || document.body;
    let i=0;
    for (const el of main.children) {
      const cs = getComputedStyle(el);
      const k = cls(el)+' mt='+cs.marginTop+' pt='+cs.paddingTop;
      if (i<8) secs[k]=(secs[k]||0)+1;
      i++;
    }
    return {cards: Object.entries(cards).sort((a,b)=>b[1]-a[1]).slice(0,10), secs: Object.entries(secs), bodyBg: getComputedStyle(document.body).backgroundColor, mainTag: main.tagName+'.'+(main.className||'')};
  });
  console.log('==', url, 'bodyBg', out.bodyBg, 'main', out.mainTag);
  console.log(' cards:', JSON.stringify(out.cards));
  console.log(' secs:', JSON.stringify(out.secs));
}
await b.close();

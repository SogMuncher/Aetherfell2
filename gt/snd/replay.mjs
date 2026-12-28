import { chromium } from 'playwright'; import http from 'node:http'; import { readFileSync } from 'node:fs';
const dir=process.argv[2]; const srv=http.createServer((q,r)=>{try{r.end(readFileSync(q.url==='/'?new URL('./replay.html',import.meta.url):dir+q.url))}catch{r.statusCode=404;r.end()}}).listen(8123);
const b=await chromium.launch({channel:'chromium'});
for(const n of process.argv.slice(3)){const p=await b.newPage();p.on('pageerror',e=>console.log('OUT err',e.message));await p.goto('http://localhost:8123/');
  try{console.log('OUT',JSON.stringify(await p.evaluate((x)=>play(x),n)));}catch(e){console.log('OUT fail',n,e.message.slice(0,300));} await p.close();}
await b.close();srv.close();

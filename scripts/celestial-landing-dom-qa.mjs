// Headless DOM exercise; not a substitute for Chromium or physical-device QA.
const {Window}=await import(process.env.HAPPY_DOM_MODULE || 'happy-dom');
import {createServer} from 'vite';
const win=new Window({url:'http://localhost:3000/'});
for(const key of ['window','document','Image','navigator','HTMLElement','HTMLCanvasElement','HTMLDialogElement','Event','CustomEvent','Blob','FileReader','DOMException','AbortController','matchMedia','innerWidth','innerHeight']) {
 try {Object.defineProperty(globalThis,key,{value:key==='window'?win:typeof win[key]==='function'&&key==='matchMedia'?win[key].bind(win):win[key],configurable:true,writable:true});} catch {}
}
globalThis.innerWidth=390;globalThis.innerHeight=844;
if(!win.HTMLDialogElement.prototype.showModal) win.HTMLDialogElement.prototype.showModal=function(){this.open=true};
if(!win.HTMLDialogElement.prototype.close) win.HTMLDialogElement.prototype.close=function(){this.open=false};
let frame,t=0;
globalThis.requestAnimationFrame=callback=>{frame=callback;return 1};
globalThis.cancelAnimationFrame=()=>{};
const server=await createServer({root:new URL('../',import.meta.url).pathname,server:{middlewareMode:true,watch:null,hmr:false},appType:'custom'});
try {
 const {LANDING_CARDS}=await server.ssrLoadModule('/src/landing/landing-cards.js');
 const {runLanding}=await server.ssrLoadModule('/src/landing/landing-ui.js');
 const get=id=>document.getElementById('landing-'+id);
 const step=n=>{for(let i=0;i<n&&frame;i++){const f=frame;frame=null;f(t+=50);}};
 const all=Object.keys(LANDING_CARDS).filter(id=>id!=='moon'&&id!=='venus');
 for(const id of all){
  let payload;
  frame=null;
  const done=runLanding({card:LANDING_CARDS[id],reduced:true,onDeploy:p=>payload=p});
  await Promise.resolve();
  step(6000);
  const card=LANDING_CARDS[id];
  if(card.vehicle==='probe') {await done;if(payload?.kind!=='gas-probe')throw Error(id+' payload');}
  else {
   if(document.getElementById('landing')?.dataset.phase!=='result')throw Error(id+' result: '+document.getElementById('landing')?.dataset.phase);
   get('look').click();get('sky').click();get('close').click();
   get('drop').click();get('release').click();step(1500);
   if(!get('white').textContent.includes('초'))throw Error(id+' drop');
   get('close').click();get('journal').click();
   await new Promise(r=>setTimeout(r,10));
   if(!get('records'))throw Error(id+' journal');
   get('close').click();get('deploy').click();await done;
   if(payload?.kind!=='surface'||payload.card.id!==id)throw Error(id+' surface handoff');
  }
  console.log('PASS',id);
 }
 console.log('PASS '+all.length+' DOM flows');
} finally {await server.close(); await win.happyDOM.close();}

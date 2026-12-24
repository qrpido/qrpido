import assert from 'node:assert/strict';
import fs from 'node:fs';
import {webcrypto} from 'node:crypto';
globalThis.crypto??=webcrypto;
const base=new URL('../../public/',import.meta.url);
const html=fs.readFileSync(new URL('pyrorig.html',base),'utf8');
assert.doesNotMatch(html,/<style\b|\s(?:style|on\w+)\s*=|<script(?![^>]*src=)/i);
for(const [,path] of html.matchAll(/(?:href|src)="([^"]+)"/g)){const clean=path.replace(/^\//,'').split('?')[0];assert(fs.existsSync(new URL(clean,base)),path);}
// Dobles locales para almacenamiento, imagen y navegación.
const dbs=new Map();
const indexedDB={
 deleteDatabase:n=>dbs.delete(n),
 open(n){
  const req={result:{objectStoreNames:{contains:k=>dbs.get(n)?.has(k)},createObjectStore:k=>dbs.get(n).set(k,new Map()),close(){},
   transaction(){
    let data=structuredClone(dbs.get(n)),pending=0,stop=false;
    function run(f){
     pending++;
     const r={};
     queueMicrotask(()=>{
       if(stop)return;
       r.result=structuredClone(f());r.onsuccess?.();
       if(!--pending&&!stop){dbs.set(n,data);t.oncomplete()}
     });return r;
    }
    const t={abort(){stop=true;t.onabort()},objectStore:k=>{
      const m=data.get(k);
      return {delete:i=>run(()=>m.delete(i)),add:(o,i)=>run(()=>{assert(!m.has(i));m.set(i,o)}),put:(o,i)=>run(()=>{m.set(i,o)}),get:i=>run(()=>m.get(i)),getAll:r=>run(()=>[...m].filter(([k])=>!r||(k>=r.lo&&k<=r.hi)).map(x=>x[1]))};
    }};return t;
   }}};
  queueMicrotask(()=>{if(!dbs.has(n)){dbs.set(n,new Map());req.onupgradeneeded()}req.onsuccess()});return req;
 }};
global.IDBKeyRange={bound:(lo,hi)=>({lo,hi})};global.Image=class {set src(x){this.naturalWidth=7;this.naturalHeight=5;this.onload()}};global.document={createElement:()=>({getContext:()=>({drawImage(){},fillRect(){}}),toBlob:ok=>ok(new Blob([Uint8Array.of(137,80,78,71,1,2,3,4,5)]))})};
const ui={},make=()=>({value:'',dataset:{},className:'',children:[],append(...a){this.children.push(...a)},setAttribute(){},prepend(){},addEventListener(){},replaceChildren(...a){this.children=a},showModal(){this.open=true},close(){this.open=false}})
const get=s=>ui[s]??=make()
const tabs=['home','story','assets','copies'].map(v=>Object.assign(make(),{dataset:{v}}))
const doc={querySelector:get,querySelectorAll:s=>s==='[data-v]'?tabs:[],createElementNS:make,createElement:make,addEventListener(){}},win={addEventListener(){}}
win.parent=win
globalThis.indexedDB=indexedDB;
const {prueba}=await import('../../public/pyrorig/tests/diagnostico.mjs');
const result=await prueba();
assert.equal(result,'LOTE07_OK 194/194');
console.log('SIM',result);
globalThis.document=doc;globalThis.window=win;
await import('../../public/pyrorig/app.mjs');
const tick=()=>new Promise(r=>setImmediate(r))
await tick();assert(!get('#home').hidden)
get('#new').onclick();get('form input').value='Prueba';get('form').onsubmit({preventDefault(){}})
await tick();assert(!get('#story').hidden);assert.equal(get('#title').textContent,'Prueba')
get('textarea').value='Idea';await get('textarea').oninput()
tabs[2].onclick();assert(!get('#assets').hidden)
tabs[3].onclick();assert(!get('#copies').hidden)
tabs[0].onclick();await get('nav').children[0].onclick();assert.equal(get('textarea').value,'Idea')
console.log('UI_SIM_OK')
let archivo;
doc.createElement=t=>t==='a'?{click(){archivo=this.href}}:make();
const esperar=globalThis.setTimeout;
globalThis.setTimeout=(...args)=>esperar(...args).unref();
await get('#export').onclick();
globalThis.setTimeout=esperar;
assert(archivo?.startsWith('blob:'),get('#status').textContent);
const {resolveObjectURL}=await import('node:buffer');
get('#file').files=[resolveObjectURL(archivo)];
await get('#file').onchange();
URL.revokeObjectURL(archivo);
assert.match(get('#receipt').textContent,/Copia abierta/);
assert.equal(get('textarea').value,'Idea');
assert.equal(get('nav').children.length,2);
console.log('COPIA_SIM_OK');
await get('#abrirElenco').onclick();
get('#reparto').children[0].onclick();
get('#actorNombre').value='Vera';
get('#hocico').onclick();
await get('#guardarActor').onclick();
assert.match(get('#status').textContent,/Personaje guardado/);
await get('#abrirElenco').onclick();
assert.match(get('#reparto').children[1].textContent,/Vera/);
console.log('ELENCO_SIM_OK');
const {segmentos}=await import('../../public/pyrorig/factory/esqueleto.mjs');
const {pivotes}=await import('../../public/pyrorig/factory/catalogo.mjs');
const puntos=pivotes.map((k,i)=>({k,x:i*3,y:i*4}));
assert.equal(segmentos({puntos}).length,16);
assert.equal(segmentos({puntos:puntos.filter(p=>p.k!=='codoDel')}).length,14);
assert.equal(segmentos({puntos})[0].longitud,5);
console.log('ESQUELETO_OK');

const manPwa=JSON.parse(fs.readFileSync(new URL('pyrorig/manifest.json',base),'utf8'));
assert.equal(manPwa.start_url,'/pyrorig');assert.equal(manPwa.scope,'/pyrorig');
assert.match(html,/manifest-src 'self'/);
const swSrc=fs.readFileSync(new URL('pyrorig/sw-pyrorig.js',base),'utf8');
assert.match(swSrc,/pyrorig-offline-v70/);assert.match(swSrc,/\/pyrorig\/render\/salida\.mjs/);
const fbCfg=JSON.parse(fs.readFileSync(new URL('../firebase.json',base),'utf8'));
assert(fbCfg.hosting.headers.some(h=>h.source==='/pyrorig/sw-pyrorig.js'&&h.headers.some(x=>x.key==='Service-Worker-Allowed'&&x.value==='/pyrorig')));
console.log('PWA_OK');

assert.match(html,/cloudfunctions\.net/);assert.match(html,/id="boveda"/);
assert(fs.existsSync(new URL('pyrorig/connectors/boveda-ia.mjs',base)));
assert(fs.existsSync(new URL('pyrorig/ui/boveda.mjs',base)));
console.log('BOVEDA_IA_OK');

assert.match(html,/script\.google\.com/);assert.match(html,/id="buzon"/);assert.match(html,/id="genGuionIa"/);
assert(fs.existsSync(new URL('pyrorig/storage/proyecto.mjs',base)));
assert(fs.existsSync(new URL('pyrorig/connectors/buzon-drive.mjs',base)));
assert(fs.existsSync(new URL('pyrorig/ui/buzon.mjs',base)));
assert(fs.existsSync(new URL('pyrorig/factory/autovincular.mjs',base)));
console.log('PROYECTO_MULTI_OK');

assert(html.includes('id="compartir"')&&html.includes('id="nubeListaDlg"')&&html.includes('storage.googleapis.com'));
assert(fs.existsSync(new URL('pyrorig/connectors/compartido.mjs',base)));
assert(fs.existsSync(new URL('pyrorig/ui/compartir.mjs',base)));
assert(fs.readFileSync(new URL('../firestore.rules',base),'utf8').includes('match /pyrorig_proyectos/{proyectoId}'));
assert(fs.readFileSync(new URL('../storage.rules',base),'utf8').includes('match /pyrorig/{proyectoId}/{allPaths=**}'));
console.log('COMPARTIDO_CORTE_A_OK');

assert(fs.existsSync(new URL('../functions/pyrorig-puente.cjs',base)));
assert(fs.readFileSync(new URL('../firebase.json',base),'utf8').includes('/pyrorig-api/agente'));
assert(fs.readFileSync(new URL('../firestore.rules',base),'utf8').includes('match /pyrorig_agentes_vault/{agenteId}'));
console.log('PUENTE_AGENTE_CORTE_C_OK');

assert(html.includes('id="promptMaestroDlg"')&&html.includes('id="promptIaBtn"')&&html.includes('id="traerCambiosBtn"'));
assert(fs.existsSync(new URL('pyrorig/ui/prompt-maestro.mjs',base)));
console.log('PROMPT_MAESTRO_OK');

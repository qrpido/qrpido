// Smoke opcional: carga en Chromium los módulos de Compositor de un checkout PIRO.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const prueba = path.resolve(__dirname, '../..');
const baseRepo = process.env.PIRO_REPO;
if (!baseRepo) throw Error('Falta PIRO_REPO: ruta del checkout. El Compositor se lee de su HEAD sin modificarlo.');
const permitidos = new Set(['piro-compositor.js','piro-manos.js','piro-certificador-v3.js','piro-suelo-compositor-v1.js','piro-manos-boca-compositor-v1.js','piro-cadera-compositor-v1.js']);
const fuente = Object.fromEntries([...permitidos].map(n=>[n,execFileSync('git',['-C',baseRepo,'show','HEAD:public/'+n])]));
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname,'direccion-telefono-fixture.json')));
const srv = http.createServer((req,res)=>{
   const n=new URL(req.url,'http://127.0.0.1').pathname.slice(1);
   if(n==='core-db.js')return res.writeHead(200,{'Content-Type':'application/javascript'}).end('export default {};');
   if(n==='piro-direccion-v1.js')return res.writeHead(200,{'Content-Type':'application/javascript'}).end(fs.readFileSync(path.join(prueba,'public',n)));
   if(permitidos.has(n))return res.writeHead(200,{'Content-Type':'application/javascript'}).end(fuente[n]);
   if(!n)return res.writeHead(200,{'Content-Type':'text/html'}).end('<!DOCTYPE html>');
   return res.writeHead(404).end();
});
(async()=>{
 await new Promise(r=>srv.listen(0,'127.0.0.1',r)); let browser;
 try{
   browser=await chromium.launch({executablePath:process.env.CHROMIUM,args:['--no-sandbox']});
   const page=await browser.newPage(), url='http://127.0.0.1:'+srv.address().port;
   await page.route('**/*',r=>r.request().url().startsWith(url+'/')?r.continue():r.abort());
   await page.goto(url);
   const contract = await page.evaluate(async idea=>{
     const D=await import('/piro-direccion-v1.js'),C=await import('/piro-compositor.js');
     const sc=id=>D.escenasDireccionPiro(D.proponerDireccionPiro(idea)).find(s=>s.id===id);
     const entrada=sc('entrada'), a=C.normalizarActoresEscena(entrada)[0];
     const actos=[0.75,2.2].map(t=>C.evaluarAnimacionActorPiro(a,entrada,t,false).actuacionActiva);
     const props=[['reacciona',0.05],['reacciona',0.5],['detalle',0.1]].map(([id,t])=>C.evaluarEventosObjetosActorPiro(sc(id),'per_sostiene',t).map(x=>x.anclaje));
     const paneos=['pregunta','responde'].map(id=>C.calcularCamara25DPiro(sc(id),0,false).panX);
     const descubre=C.calcularCamara25DPiro(sc('no_esta'),0.3,false).zoom;
     // Transferencia posterior: como el evaluador filtra por actor antes de reconstruir historial,
     // el antiguo portador debe quedar explícitamente invisible.
     const otra=structuredClone(idea);
     otra.beats.splice(6,0,{id:'traspaso',tipo:'reaccion',actor:'per_busca',prop:'telefono_lab',anclaje:'mano_tras'});
     const paso=D.escenasDireccionPiro(D.proponerDireccionPiro(otra)).find(s=>s.id==='traspaso');
     const visible=id=>C.evaluarEventosObjetosActorPiro(paso,id,0.6).filter(x=>x.visible!==false).map(x=>x.anclaje);
     return {actos,props,paneos,descubre,traspaso:[visible('per_sostiene'),visible('per_busca')]};
   },fixture);
   assert.deepEqual(contract.actos,['caminar','ninguna']);
   assert.deepEqual(contract.props,[[],['mano_del'],['mano_del']]);
   assert.deepEqual(contract.paneos,[34,-34]);
   assert(contract.descubre>1.36);
   assert.deepEqual(contract.traspaso,[[],['mano_tras']]);
   console.log(JSON.stringify({base:execFileSync('git',['-C',baseRepo,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),...contract,ok:true},null,2));
 }finally{await browser?.close();srv.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

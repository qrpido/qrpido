'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
const assert=require('node:assert/strict'),{test}=require('node:test');
const p=require('../../.github/scripts/piro-fase4-manifest.cjs');
const repo=path.resolve(__dirname,'../..'),m=p.loadManifest();
const bytes=(rev,name)=>execFileSync('git',['show',rev+':'+name],{cwd:repo,maxBuffer:3_000_000});
const initialFile=()=>new Map([['/index.html','1'.repeat(64)],['/edt.html','2'.repeat(64)],['/pos.html','3'.repeat(64)],
 ...m.archivos.filter(x=>x.base).map(x=>[x.ruta,x.base.sha256GzipNivel9])]);
const config={cleanUrls:true,rewrites:[{glob:'/edt-api/inicio/crear',function:'apertura'}],
 headers:[{glob:'/inventario',headers:{'Cache-Control':'private'}}]};
const mapFromPlan=(x)=>new Map(x.files);
const hashed=x=>({configSha:p.configHash(x.config),filesSha:p.inventoryHash(x.files)});
function mockHost(){ 
 let i=0; const releases=[],records=new Map(),uploads=[],reads=[],mutations=[];
 const create=(cfg,files=new Map(),status='CREATED')=>{
  const version='sites/geo-katu/versions/mock-'+(++i);
  records.set(version,{config:structuredClone(cfg),files:new Map(files),status}); 
  return version;
 };
 const activation=(version)=>{
  assert.equal(records.get(version).status,'FINALIZED');
  const name='sites/geo-katu/channels/live/releases/mock-'+(releases.length+1);
  releases.push({name,version:{name:version}});
  return releases.at(-1);
 };
 activation(create(config,initialFile(),'FINALIZED'));
 async function get(route,q){
  reads.push(route);
  if(route===p.live)return {release:structuredClone(releases.at(-1))};
  if(route==='/projects/geo-katu'+p.site)return {name:'projects/123/sites/geo-katu'};
  const id=route.replace(/^\//,'').replace(/\/files$/,'');
  const record=records.get(id);
  assert(record,route);
  if(route.endsWith('/files')){
   const rows=[...record.files].map(([path,hash])=>({path,hash}));
   const start=Number(q?.pageToken||0),sz=3;
   return {files:rows.slice(start,start+sz),...start+sz<rows.length?{nextPageToken:String(start+sz)}:{}};
  }
  return {name:id,status:record.status,config:structuredClone(record.config)};
 }
 // Exclusión deliberadamente de juguete: solo para escritores que pasan por este objeto.
 // No existe un equivalente acreditado para REST, la consola, CLIs o workflows independientes.
 let owner=null;
 const exclusive=async(fn)=>{
  if(owner)throw Error('MOCK_OCUPADO');
  owner=Symbol('turno');
  try{return await fn(owner);}finally{owner=null;}
 };
 const requireLock=key=>{if(!owner||key!==owner)throw Error('MOCK_SIN_EXCLUSION');};
 async function apply(key,plan,baseline,blobs,options={}){
  requireLock(key);
  const current=await p.leerVivo(get);
  if(!p.same(baseline,current))throw Error('MOCK_BASE_CAMBIO');
  const next=create(plan.config);mutations.push('prepare');
  const r=records.get(next);r.files=mapFromPlan(plan);
  const allowedBlobs=new Set(m.archivos.map(x=>x[plan.rollback?'base':'candidato']?.sha256GzipNivel9).filter(Boolean));
  for(const h of options.uploadRequired||[]){
   if(!allowedBlobs.has(h)||!blobs?.has(h)||p.sha(blobs.get(h))!==h)throw Error('MOCK_UPLOAD_AJENO');
   uploads.push(h);
  }
  r.status='FINALIZED';
  if(options.alterStaging)options.alterStaging(r);
  const ready=await p.readInventory(get,next);
  if(p.inventoryHash(ready)!==plan.filesSha||p.configHash(r.config)!==plan.configSha)throw Error('MOCK_STAGING_DIFIERE');
  requireLock(key);
  if(!p.same(await p.leerVivo(get),baseline))throw Error('MOCK_BASE_CAMBIO');
  // No comparar y escribir por HTTP; solo mock con exclusión global entre escritores simulados.
  mutations.push('release');
  activation(next);
  return p.leerVivo(get);
 }
 const otro=async(fn)=>exclusive(async key=>{
  requireLock(key);const s=await p.leerVivo(get);fn(s);
  activation(create(s.config,s.files,'FINALIZED'));return p.leerVivo(get);
 });
 return {get,exclusive,apply,otro,releases,uploads,reads,mutations};
}
const payload=v=>Object.fromEntries(m.archivos.filter(x=>x[v]).map(x=>[x.rutaPublica,bytes(v==='base'?p.baseGit:p.candidateGit,x.git)]));
function publicMock(v,{change}={}){
 const map=payload(v); let n=0;
 return Object.assign(async (url,opts)=>{
  ++n;assert.equal(opts.redirect,'manual');
  const file=map[url.pathname];
  const value={status:file?200:404,arrayBuffer:async()=>file};
  return change?.(url,value)||value;
 },{count:()=>n});
}
test('manifest sellado y nueve paths Git regulares, huellas raw/gzip exactas en ambas revisiones',()=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'piro-asset-'));
 try {
  fs.mkdirSync(tmp+'/public');
  for(const r of m.archivos)fs.writeFileSync(tmp+'/'+r.git,bytes(p.candidateGit,r.git));
  const blobs=p.readReleaseAssets({root:tmp,readGit:bytes});
  assert.equal(blobs.candidate.size,9);assert.equal(blobs.original.size,5);
  assert.throws(()=>p.loadManifest(Buffer.from(JSON.stringify({...m,archivos:m.archivos.slice(1)}))),/PIRO_MANIFIESTO_NO_SELLADO/);
  fs.writeFileSync(tmp+m.archivos[0].git.replace(/^public/,'/public'),'no coincide');
  assert.throws(()=>p.readReleaseAssets({root:tmp,readGit:bytes}),/PIRO_RAW_DISTINTO/);
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
test('preflight paginado comprueba 18 GET públicos canónicos y no escribe',async()=>{
 const h=mockHost(),http=publicMock('base');
 const {before,plan}=await p.preflight({get:h.get,http});
 assert.equal(http.count(),18);assert.equal(h.releases.length,1);assert.deepEqual(h.mutations,[]);
 assert(h.reads.filter(x=>x.endsWith('/files')).length>2);
 assert.equal(plan.files.size,before.files.size+4);assert.equal(plan.configSha,before.configSha);
});
test('aborta con raw público distinto, alta existente, hash de reemplazo obsoleto o config mutable',async()=>{
 const h=mockHost();
 await assert.rejects(()=>p.preflight({get:h.get,http:publicMock('base',{change:(u,r)=>u.pathname==='/piro-editor'?
  {...r,arrayBuffer:async()=>Buffer.from('cambió')}:r})}),/PIRO_HTTP_SHA_DISTINTA/);
 await h.otro(s=>s.files.set('/piro-hibrido-registro-v1.js','6'.repeat(64)));
 await assert.rejects(()=>p.preflight({get:h.get,http:publicMock('base')}),/PIRO_BASE_EN_CONFLICTO .*piro-hibrido-registro/);
 const a=mockHost();
 await a.otro(s=>s.files.set('/piro-editor.html','a'.repeat(64)));
 await assert.rejects(()=>p.preflight({get:a.get,http:publicMock('base')}),/PIRO_BASE_EN_CONFLICTO .*piro-editor/);
 const b=mockHost();
 const change=publicMock('base',{change:(u,r)=>r});
 let moved=false;
 await assert.rejects(()=>p.preflight({get:b.get,http:async(u,opts)=>{
  if(!moved){moved=true;await b.otro(s=>s.config.cleanUrls=false);}return change(u,opts);
 }}),/PIRO_LIVE_CAMBIO_TRAS_PREFLIGHT/);
});
test('bloquea inventario truncado, paths duplicados y token de paginación repetido',async()=>{
 const h=mockHost();
 await assert.rejects(()=>p.leerVivo((r,q)=>r.endsWith('/files')?{files:[]}:h.get(r,q)),/PIRO_INVENTARIO_INCOMPLETO/);
 await assert.rejects(()=>p.readInventory(async()=>({files:[{path:'/a',hash:'3'.repeat(64)},{path:'/a',hash:'3'.repeat(64)}]}),'sites/geo-katu/versions/mock-1'),/PIRO_INVENTARIO_NO_VERIFICABLE/);
 await assert.rejects(()=>p.readInventory(async()=>({nextPageToken:'loop'}),'sites/geo-katu/versions/mock-1'),/PIRO_PAGINACION_REPETIDA/);
});
test('simula release exacto: preserva cualquier hash y config ajenos, sin subir blobs externos',async()=>{
 const h=mockHost(),{before,plan}=await p.preflight({get:h.get,http:publicMock('base')});
 const entry=m.archivos[0], payload=require('node:zlib').gzipSync(bytes(p.candidateGit,entry.git),{level:9}), hash=entry.candidato.sha256GzipNivel9;
 const out=await h.exclusive(k=>h.apply(k,plan,before,new Map([[hash,payload]]),{uploadRequired:[hash]}));
 assert.deepEqual(hashed(out),hashed(plan));
 for(const [ruta,hash] of before.files) if(!Object.hasOwn(p.allow,ruta)) assert.equal(out.files.get(ruta),hash);
 for(const r of m.archivos)assert.equal(out.files.get(r.ruta),r.candidato.sha256GzipNivel9);
 assert.deepEqual(out.config,config);assert.equal(h.releases.length,2);assert.deepEqual(h.uploads,[hash]);
});
test('staging no publica con blob ajeno/huella incorrecta, divergencia o sin exclusión',async()=>{
 const h=mockHost(),{before,plan}=await p.preflight({get:h.get,http:publicMock('base')});
 await assert.rejects(()=>h.apply(null,plan,before),/MOCK_SIN_EXCLUSION/);
 const foreignBytes=Buffer.from('contenido ajeno, aunque su SHA concuerde'),foreign=p.sha(foreignBytes);
 await assert.rejects(()=>h.exclusive(k=>h.apply(k,plan,before,new Map([[foreign,foreignBytes]]),{uploadRequired:[foreign]})),/MOCK_UPLOAD_AJENO/);
 await assert.rejects(()=>h.exclusive(k=>h.apply(k,plan,before,new Map(),{uploadRequired:[foreign]})),/MOCK_UPLOAD_AJENO/);
 await assert.rejects(()=>h.exclusive(k=>h.apply(k,plan,before,new Map([[foreign,Buffer.from('bytes incorrectos')]]),{uploadRequired:[foreign]})),/MOCK_UPLOAD_AJENO/);
 await assert.rejects(()=>h.exclusive(k=>h.apply(k,plan,before,new Map(),{alterStaging:r=>r.files.set('/edt.html','f'.repeat(64))})),/MOCK_STAGING_DIFIERE/);
 assert.equal(h.releases.length,1);
});
test('reversa usa latest: devuelve cinco hashes y retira solo cuatro altas; conserva despliegue ajeno posterior',async()=>{
 const h=mockHost(),{before,plan}=await p.preflight({get:h.get,http:publicMock('base')});
 await h.exclusive(k=>h.apply(k,plan,before));
 const other=await h.otro(s=>{s.files.set('/pos.html','7'.repeat(64));s.files.set('/otra-app/nuevo.js','8'.repeat(64));s.config.headers.push({glob:'/otra-app',headers:{'Cache-Control':'no-store'}});});
 const inverse=p.deltaVivo({...other,rollback:true});
 const undone=await h.exclusive(k=>h.apply(k,inverse,other));
 assert.deepEqual(undone.config,other.config);
 assert.deepEqual(undone.files,new Map([...other.files].filter(([k])=>!Object.hasOwn(p.allow,k)).concat([...before.files].filter(([k])=>Object.hasOwn(p.allow,k)))));
 assert.equal(undone.files.get('/pos.html'),'7'.repeat(64));assert(undone.files.has('/otra-app/nuevo.js'));
});
test('despliegue posterior con conflicto PIRO se detiene; no usa toda la versión anterior',async()=>{
 const h=mockHost(),{before,plan}=await p.preflight({get:h.get,http:publicMock('base')});
 await h.exclusive(k=>h.apply(k,plan,before));
 const newer=await h.otro(s=>s.files.set('/piro-editor.html','b'.repeat(64)));
 assert.throws(()=>p.deltaVivo({...newer,rollback:true}),/PIRO_REVERSA_CONFLICTO .*piro-editor/);
 assert.equal(h.releases.length,3);assert.equal((await p.leerVivo(h.get)).files.get('/piro-editor.html'),'b'.repeat(64));
});
test('un movimiento posterior al preflight niega release; otro escritor simulado no cruza la reserva',async()=>{
 const h=mockHost(),{before,plan}=await p.preflight({get:h.get,http:publicMock('base')});
 await h.otro(s=>s.files.set('/pos.html','9'.repeat(64)));
 await assert.rejects(()=>h.exclusive(k=>h.apply(k,plan,before)),/MOCK_BASE_CAMBIO/);
 const locked=h.exclusive(async()=>{await assert.rejects(()=>h.otro(()=>{}),/MOCK_OCUPADO/);});
 await locked;assert.deepEqual(h.mutations,[]);assert.equal(h.releases.length,2);
});
test('CLI niega publicar y rollback aun con pretendida exclusión; se detiene antes de credenciales',async()=>{
 for(const argv of [['--publicar'],['--rollback'],['--no-es-un-modo']])
 await assert.rejects(()=>p.cli(argv,new Proxy({},{get(){throw Error('ENTORNO TOCADO');}})),/PIRO_LIVE_ESCRITURA_BLOQUEADA/);
 await assert.rejects(()=>p.cli([],{}),/PIRO_WORKFLOW_NO_AUTORIZADO/);
});

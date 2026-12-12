'use strict';

// Ronda PIRO 4b6fd8d · verificación de solo lectura + plan puro de marcha/reversa.
// La exclusión global del canal live no está acreditada. Este CLI NO puede escribir.
const fs=require('node:fs'), path=require('node:path');
const {execFileSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {gzipSync}=require('node:zlib');
const project='geo-katu', site='/sites/'+project, live=site+'/channels/live';
const baseGit='503ef62d0515c7cba8f0d9ea097caa2cfe6bdf84';
const candidateGit='a94987c79702399c941f12304f181d664c9ad59e';
const manifestSha='4fed23f5899ba7e8e4e99cd1d46cc58e21048fb183109e27db461d675591d472';
const allow=Object.freeze({
 '/piro-compositor.js':'reemplazo','/piro-drive-sync.js':'reemplazo','/piro-editor.html':'reemplazo','/piro-fabrica.html':'reemplazo',
 '/piro-hibrido-exposiciones-v1.js':'alta','/piro-hibrido-registro-v1.js':'alta','/piro-ojos-integridad.js':'alta',
 '/piro-proyecto-apertura-v1.js':'alta','/piro-shell.html':'reemplazo'
});
const origins=['https://www.geokatu.com','https://geo-katu.web.app'];
const hex=/^[a-f0-9]{64}$/;
const sha=b=>createHash('sha256').update(b).digest('hex');
const ok=(p,c)=>{if(!p)throw Error(c);};
const canonical=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?
 Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);
const configHash=config=>sha(canonical(config));
const inventoryHash=m=>sha(JSON.stringify([...m.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0)));
const versionOK=n=>typeof n==='string'&&/^sites\/geo-katu\/versions\/[a-z0-9_-]{5,120}$/i.test(n);
const releaseOK=n=>typeof n==='string'&&/^(?:projects\/(?:geo-katu|[0-9]+)\/)?sites\/geo-katu\/(?:channels\/live\/)?releases\/[a-z0-9_-]{1,120}$/i.test(n);
const same=(a,b)=>a.release===b.release&&a.version===b.version&&a.configSha===b.configSha&&a.filesSha===b.filesSha;

function loadManifest(bytes=fs.readFileSync(path.join(__dirname,'../manifests/piro-fase4-4b6fd8d.json'))){
 ok(Buffer.isBuffer(bytes)&&sha(bytes)===manifestSha,'PIRO_MANIFIESTO_NO_SELLADO');
 const m=JSON.parse(bytes);
 ok(m.tipo==='PIRO.Hosting.Manifest'&&m.version===1&&m.baseGit===baseGit&&m.candidatoGit===candidateGit,'PIRO_MANIFIESTO_INCOMPATIBLE');
 ok(Array.isArray(m.archivos)&&m.archivos.length===Object.keys(allow).length,'PIRO_LISTA_NUEVE_EXACTA');
 const seen=new Set();
 for(const r of m.archivos){
  const def=(x)=>x&&Number.isSafeInteger(x.bytes)&&x.bytes>0&&x.bytes<=2_000_000&&hex.test(x.sha256)&&
   Number.isSafeInteger(x.bytesGzipNivel9)&&x.bytesGzipNivel9>0&&hex.test(x.sha256GzipNivel9);
  ok(Object.hasOwn(allow,r.ruta)&&!seen.has(r.ruta)&&r.operacion===allow[r.ruta]&&
   r.git==='public'+r.ruta&&r.rutaPublica===r.ruta.replace(/\.html$/,'')&&def(r.candidato)&&
   (r.operacion==='alta'?r.base===null:(def(r.base)&&r.base.sha256!==r.candidato.sha256)),'PIRO_RUTA_NO_CERTIFICADA');
  seen.add(r.ruta);
 }
 return m;
}
function checkedBytes(b,d,route){
 ok(Buffer.isBuffer(b)&&b.length===d.bytes&&sha(b)===d.sha256,'PIRO_RAW_DISTINTO '+route);
 const gz=gzipSync(b,{level:9});
 ok(gz.length===d.bytesGzipNivel9&&sha(gz)===d.sha256GzipNivel9,'PIRO_GZIP_DISTINTO '+route);
 return gz;
}
function readReleaseAssets({root,manifest=loadManifest(),readGit,checkRuntime=true}){
 if(checkRuntime)ok(process.version===manifest.huellas.node&&process.versions.zlib===manifest.huellas.zlib,'PIRO_NODE_ZLIB_NO_SELLADOS');
 const git=readGit||((rev,file)=>execFileSync('git',['show',rev+':'+file],{cwd:root,maxBuffer:3_000_000,stdio:['ignore','pipe','ignore']}));
 const original=new Map(),candidate=new Map();
 for(const f of manifest.archivos){
  const local=path.join(root,f.git);
  ok(fs.lstatSync(local).isFile(),'PIRO_ARCHIVO_NO_REGULAR '+f.ruta);
  const a=checkedBytes(fs.readFileSync(local),f.candidato,f.ruta);
  checkedBytes(git(candidateGit,f.git),f.candidato,f.ruta);
  candidate.set(f.candidato.sha256GzipNivel9,a);
  if(f.base)original.set(f.base.sha256GzipNivel9,checkedBytes(git(baseGit,f.git),f.base,f.ruta));
 }
 return {candidate,original};
}

function deltaVivo({files,config,manifest=loadManifest(),rollback=false}){
 ok(typeof rollback==='boolean'&&files instanceof Map&&config&&typeof config==='object'&&!Array.isArray(config),'PIRO_SNAPSHOT_INVALIDO');
 const next=new Map(files);
 for(const r of manifest.archivos){
  ok(Object.hasOwn(allow,r.ruta)&&r.operacion===allow[r.ruta],'PIRO_RUTA_NO_CERTIFICADA');
  const actual=files.get(r.ruta), base=r.base?.sha256GzipNivel9, candidato=r.candidato.sha256GzipNivel9;
  ok(actual===(rollback?candidato:base)&&(actual!==undefined||!files.has(r.ruta)),
   (rollback?'PIRO_REVERSA_CONFLICTO ':'PIRO_BASE_EN_CONFLICTO ')+r.ruta);
  if(rollback&&!base)next.delete(r.ruta);else next.set(r.ruta,rollback?base:candidato);
 }
 ok(next.size===files.size+(rollback?-4:4)&&[...files].every(([k,v])=>Object.hasOwn(allow,k)||next.get(k)===v),'PIRO_DELTA_FUERA_DE_LISTA');
 return {files:next,config:structuredClone(config),configSha:configHash(config),filesSha:inventoryHash(next),rollback};
}
async function readInventory(get,version){
 const m=new Map(),visited=new Set();let token;
 for(let i=0;i<200;i++){
  const r=await get('/'+version+'/files',{pageSize:1000,...token?{pageToken:token}:{}});
  ok(r&&(!r.files||Array.isArray(r.files)),'PIRO_INVENTARIO_NO_VERIFICABLE');
  for(const f of r.files||[]){
   ok(typeof f.path==='string'&&/^\/[^?#\\\u0000-\u001f]+$/.test(f.path)&&
    !f.path.split('/').some(x=>x==='.'||x==='..')&&hex.test(f.hash)&&!m.has(f.path),'PIRO_INVENTARIO_NO_VERIFICABLE');
   m.set(f.path,f.hash);
  }
  token=r.nextPageToken;
  if(!token)return m;
  ok(typeof token==='string'&&token.length<=2048&&!visited.has(token),'PIRO_PAGINACION_REPETIDA');visited.add(token);
 }
 throw Error('PIRO_PAGINACION_LIMITE');
}
async function leerVivo(get){
 const active=await get(live);
 const release=active?.release?.name,version=active?.release?.version?.name;
 ok(releaseOK(release)&&versionOK(version),'PIRO_LIVE_NO_IDENTIFICADO');
 const v=await get('/'+version);
 ok(v?.name===version&&v.status==='FINALIZED'&&v.config&&typeof v.config==='object'&&!Array.isArray(v.config),'PIRO_CONFIG_VIVA_NO_VERIFICABLE');
 const files=await readInventory(get,version);
 ok(files.has('/index.html')&&files.has('/edt.html')&&files.has('/pos.html'),'PIRO_INVENTARIO_INCOMPLETO');
 const ending=await get(live);
 ok(ending?.release?.name===release&&ending.release?.version?.name===version,'PIRO_LIVE_CAMBIO_DURANTE_LECTURA');
 const config=structuredClone(v.config);
 return {release,version,files,config,configSha:configHash(config),filesSha:inventoryHash(files)};
}
async function verificarPublico(manifest,{http=fetch,contrato='base'}={}){
 ok(['base','candidato'].includes(contrato),'PIRO_VERIFICACION_MODO');
 for(const origin of origins)for(const r of manifest.archivos){
  const d=r[contrato], u=new URL(r.rutaPublica,origin);
  u.searchParams.set('check',String(Date.now()));
  const res=await http(u,{cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(12000)});
  ok(res.status===(d?200:404),'PIRO_HTTP_NO_COINCIDE '+u.host+r.rutaPublica);
  if(d){const b=Buffer.from(await res.arrayBuffer());ok(b.length===d.bytes&&sha(b)===d.sha256,'PIRO_HTTP_SHA_DISTINTA '+u.host+r.rutaPublica);}
 }
}
async function preflight({get,http,manifest=loadManifest()}){
 const s=await get('/projects/'+project+site);
 ok(typeof s?.name==='string'&&/^projects\/(?:geo-katu|[0-9]+)\/sites\/geo-katu$/.test(s.name),'PIRO_SITIO_INCORRECTO');
 const before=await leerVivo(get);
 const plan=deltaVivo({...before,manifest});
 await verificarPublico(manifest,{http,contrato:'base'});
 const after=await leerVivo(get);
 ok(same(before,after),'PIRO_LIVE_CAMBIO_TRAS_PREFLIGHT');
 return {before,plan};
}

// Opciones negativas explícitas. Ni esta CLI ni el YAML poseen una vía de mutación.
async function cli(argv=process.argv.slice(2),env=process.env){
 ok(argv.length===0,'PIRO_LIVE_ESCRITURA_BLOQUEADA_EXCLUSION_NO_ACREDITADA');
 ok(env.GITHUB_ACTIONS==='true'&&env.GITHUB_REPOSITORY==='qrpido/qrpido'&&
  ['refs/heads/rescate-mapas','refs/heads/piro/integracion-ronda2'].includes(env.GITHUB_REF)&&env.PIRO_HOSTING_SCOPE==='piro-fase4-manifest'&&
  /^[a-f0-9]{40}$/.test(env.GITHUB_SHA||''),'PIRO_WORKFLOW_NO_AUTORIZADO');
 const root=path.resolve(__dirname,'../..');
 const git=args=>execFileSync('git',args,{cwd:root,stdio:['ignore','pipe','ignore']}).toString().trim();
 ok(git(['rev-parse','HEAD'])===env.GITHUB_SHA,'PIRO_CHECKOUT_NO_COINCIDE');
 git(['merge-base','--is-ancestor',candidateGit,env.GITHUB_SHA]);
 const pinnedChanged=git(['diff','--name-only',baseGit,candidateGit,'--','public/']).split('\n').sort();
 ok(canonical(pinnedChanged)===canonical(Object.keys(allow).map(r=>'public'+r).sort()),'PIRO_DIFF_CANDIDATO_NO_CERTIFICADO');
 const manifest=loadManifest();
 readReleaseAssets({root,manifest});
 const old=require('./piro-fase4-hosting.cjs');
 const api=await old.makeClient();
 const {before,plan}=await preflight({get:(route,q)=>api.req('GET',route,undefined,q),manifest});
 console.log(JSON.stringify({modo:'solo_validar',publicacion:'BLOQUEADA_EXCLUSION_GLOBAL_NO_ACREDITADA',
  candidato:candidateGit,release:before.release,version:before.version,archivosAntes:before.files.size,
  archivosPlan:plan.files.size,configSha:plan.configSha,inventarioAntes:before.filesSha,inventarioPlan:plan.filesSha}));
}
module.exports={loadManifest,readReleaseAssets,deltaVivo,leerVivo,readInventory,verificarPublico,preflight,cli,same,canonical,
  configHash,inventoryHash,allow,live,site,baseGit,candidateGit,sha};
if(require.main===module)cli().catch(e=>{console.error('::error::'+String(e?.message||'Preflight detenido').replace(/[\r\n]/g,' '));process.exitCode=1;});

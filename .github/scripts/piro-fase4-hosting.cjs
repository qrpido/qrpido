'use strict';
// PIRO Fase 4: retiro aislado de cuatro rutas; los seis módulos quedan intactos.
// Solo se usa desde deploy-hosting.yml, con la cuenta que ya usa el workflow.
const fs=require('node:fs'),path=require('node:path');
const {createHash,sign}=require('node:crypto');
const project='geo-katu', site='/sites/'+project, live=site+'/channels/live';
const origins=['https://www.geokatu.com','https://geo-katu.web.app'];
const edt404=['/edt-api/inicio/mis-proyectos','/edt-api/inicio/crear'];
const sourceCommit='be4084477619536d71e5f848cbea3b9c2f31a07f';
const known=Object.freeze({
 "piro-chincheta-v1.js": "6b847a711cdc92bb51a3c791485750d68a620dbbd0b96945f4ac66d528c94270",
 "piro-edt-bridge-v1.js": "08e8c9992095a59eabd0ec2db380141c2d32b47c8294c432bd707396efbbe6c8",
 "piro-export-master-v1.js": "af8da6f8df243f8d828074f89844224baf4a17c099462c6cc54326aac37cbd1a",
 "piro-timeline-v1.js": "89e7181d82efb134bff049e49623891f0427d648a1a72cd66e922d8e0581cbed",
 "piro-universo-ui-v1.js": "c34b00d0a2585391ebd8aacc9ff7b0d5c6aab4aab40d08438c751090170dcb94",
 "piro-universo-v1.js": "2e256754c54e80f872ea785e2d7aeca980e777f6192fed3d705f7ac1341f95b7"
});
const retired=Object.freeze({
 "piro-play-horizontal-v1.js": "2b2e2d38776f62f97b2811cfff50958001a0dda09590d32571301f653ba84716",
 "piro-play-v1.js": "60f3efb42d29a9861be23fdf2ce3c62ab65805c7c389518b737dff280836b86a",
 "piro-play.css": "37ee075898f6be2f4600e40756093f0bbd8c646d8c240cdf9aa50d1383cd6472",
 "piro-play.html": "ef689838fd40f5e55e3b25013758dd60ec9dda187be5a8636ec5fe83bb683afa"
});
const removed=Object.keys(retired).map(p=>'/'+p);
const missing=[...removed,'/piro-play'];
const title='P4-LIMPIEZA-01: retiro aislado de cuatro rutas, sin cambios de configuración';
const apiOrigin='https://firebasehosting.googleapis.com';
const sha=b=>createHash('sha256').update(b).digest('hex');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const requireOk=(b,e)=>{if(!b)throw Error(e);};
const versionName=v=>typeof v==='string'&&/^sites\/geo-katu\/versions\/[a-z0-9_-]{5,120}$/i.test(v);
const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);

async function makeClient(){
 const tokenUrl='https://oauth2.googleapis.com/token';
 let auth;try{auth=JSON.parse(process.env.PIRO_FIREBASE_SERVICE_ACCOUNT||'');}catch{}
 requireOk(auth?.type==='service_account'&&auth.project_id===project&&typeof auth.client_email==='string'&&typeof auth.private_key==='string','El secreto existente no corresponde al proyecto geo-katu.');
 // Credenciales solo en memoria. Nunca se imprimen el contenido, JWT ni respuestas de error.
 delete process.env.PIRO_FIREBASE_SERVICE_ACCOUNT;
 const now=Math.floor(Date.now()/1000), enc=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const data=enc({alg:'RS256',typ:'JWT'})+'.'+enc({iss:auth.client_email,aud:tokenUrl,scope:'https://www.googleapis.com/auth/firebase.hosting',iat:now,exp:now+600});
 let assertion;try{assertion=data+'.'+sign('RSA-SHA256',Buffer.from(data),auth.private_key).toString('base64url');}catch{throw Error('No se pudo utilizar el secreto existente de Firebase.');}
 const oauth=await fetch(tokenUrl,{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion}),redirect:'error',signal:AbortSignal.timeout(20000)});
 requireOk(oauth.ok,'OAuth de Firebase rechazó la cuenta existente (HTTP '+oauth.status+').');
 const {access_token}=await oauth.json();
 requireOk(typeof access_token==='string'&&/^[A-Za-z0-9_.~+\/-]+$/.test(access_token),'Token OAuth inesperado.');
 const headers={Authorization:'Bearer '+access_token};
 return {
  async req(method,route,body,queryParams){
   const url=new URL(apiOrigin+'/v1beta1'+route);for(const [k,v] of Object.entries(queryParams||{}))url.searchParams.set(k,v);
   const req=await fetch(url,{method,headers:{...headers,...body?{'Content-Type':'application/json'}:{}},...body?{body:JSON.stringify(body)}:{},redirect:'error',signal:AbortSignal.timeout(30000)});
   requireOk(req.ok,'Hosting rechazó '+method+' '+route+' (HTTP '+req.status+').');
   return req.json();
  }
 };
}
async function deploy({api,assets,apply=false,out=console.log,pause=sleep,verify=publicVerify}){
 certify(assets);
 requireOk(typeof apply==='boolean','PIRO_MODO_INVALIDO');
 const siteInfo=await api.req('GET','/projects/'+project+site);
 requireOk(typeof siteInfo?.name==='string'&&/^projects\/(geo-katu|[0-9]+)\/sites\/geo-katu$/.test(siteInfo.name),'El sitio activo no coincide con geo-katu.');
 const actual=()=>api.req('GET',live);
 const baseline=await actual(), base=baseline?.release?.version?.name;
 requireOk(versionName(base)&&baseline.release.name,'No pude identificar la publicación activa.');
 const before=await api.req('GET','/'+base);
 requireOk(before?.name===base&&before.status==='FINALIZED'&&before.config&&typeof before.config==='object'&&!Array.isArray(before.config),'PIRO_CONFIG_VIVA_NO_VERIFICABLE');
 const fingerprint=stable(before.config),configSha=sha(Buffer.from(fingerprint));
 async function readFiles(v){
  const m=new Map(),tokens=new Set();let pageToken, loops=0;
  do{
   requireOk(++loops<=200,'Inventario demasiado grande o paginación repetida.');
   const r=await api.req('GET','/'+v+'/files',undefined,{pageSize:1000,...pageToken?{pageToken}:{}});
   requireOk(r&&(!r.files||Array.isArray(r.files)),'PIRO_INVENTARIO_NO_VERIFICABLE');
   for(const f of r.files||[]){
    requireOk(typeof f.path==='string'&&f.path.startsWith('/')&&/^[a-f0-9]{64}$/.test(f.hash)&&!m.has(f.path),'El inventario no se puede verificar.');
    m.set(f.path,f.hash);
   }
   pageToken=r.nextPageToken||null;
   if(pageToken){requireOk(typeof pageToken==='string'&&!tokens.has(pageToken),'PIRO_PAGINACION_REPETIDA');tokens.add(pageToken);}
  }while(pageToken);
  return m;
 }
 const old=await readFiles(base);
 requireOk(old.size>100&&old.has('/index.html')&&old.has('/edt.html'),'No coincide con el Hosting actual esperado.');
 requireOk(Object.keys(assets).every(p=>old.has(p)),'PIRO_MODULO_CONSERVADO_AUSENTE');
 const present=removed.filter(p=>old.has(p));
 requireOk(present.length===0||present.length===removed.length,'PIRO_RETIRO_PARCIAL_NO_AUTORIZADO');
 requireOk(!['/piro-play','/piro-play/index.html'].some(p=>old.has(p)),'PIRO_RUTA_ALTERNATIVA_FUERA_DE_ALCANCE');
 const expected=new Map([...old].filter(([p])=>!removed.includes(p)));
 requireOk(old.size-expected.size===present.length&&[...expected].every(([p,h])=>old.get(p)===h),'PIRO_PLAN_RETIRO_NO_COINCIDE');
 async function assertLive(){
  const current=await actual();
  requireOk(current?.release?.name===baseline.release.name&&current.release.version?.name===base,'PIRO_VERSION_VIVA_CAMBIO');
 }
 await verify(assets,{phase:present.length?'before':'after'});
 await assertLive();
 if(!present.length){
  out(JSON.stringify({modo:'ya_retirado',base,sourceCommit,configSha,huellasPorDominio:6,edt404:true}));return;
 }
 out(JSON.stringify({modo:apply?'preparacion':'solo_validar',base,sourceCommit,archivosBase:old.size,archivosFinales:expected.size,bajas:present,configSha,huellasPorDominio:6,edt404:true}));
 if(!apply)return;
 // Reconstruye desde el inventario vivo, reutilizando los hashes existentes.
 const staging=await api.req('POST',site+'/versions',{config:JSON.parse(fingerprint)});
 const newName=staging?.name;
 requireOk(versionName(newName)&&newName!==base&&staging?.status==='CREATED','Firebase no confirmó una versión en preparación.');
 requireOk(stable(staging.config)===fingerprint,'La versión en preparación no conserva la configuración activa.');
 const rows=[...expected];
 for(let start=0;start<rows.length;start+=500){
  const res=await api.req('POST','/'+newName+':populateFiles',{files:Object.fromEntries(rows.slice(start,start+500))});
  requireOk(res&&(!res.uploadRequiredHashes||(Array.isArray(res.uploadRequiredHashes)&&!res.uploadRequiredHashes.length)),'PIRO_RETIRO_NO_PERMITE_CARGAS');
 }
 const complete=await api.req('PATCH','/'+newName,{status:'FINALIZED'},{updateMask:'status'});
 requireOk(complete?.name===newName&&complete.status==='FINALIZED'&&stable(complete.config)===fingerprint,'La versión no conserva la configuración.');
 const ready=await readFiles(newName);
 requireOk(ready.size===expected.size&&[...expected].every(([k,v])=>ready.get(k)===v),'El inventario difiere del retiro exacto de cuatro rutas. No se publicó.');
 const beforeRelease=await api.req('GET','/'+base);
 requireOk(beforeRelease?.status==='FINALIZED'&&stable(beforeRelease.config)===fingerprint,'PIRO_CONFIG_VIVA_CAMBIO');
 await assertLive();
 out('Versión anterior para revertir desde la consola: '+base.split('/').pop());
 const release=await api.req('POST',live+'/releases',{message:title},{versionName:newName});
 requireOk(release?.version?.name===newName&&release.name,'Firebase no confirmó el lanzamiento; compruébalo antes de repetir.');
 out('Lanzamiento confirmado: '+String(release.name));
 await verify(assets,{phase:'after'});
 const active=await actual();
 requireOk(active?.release?.name===release.name&&active.release.version?.name===newName,'PIRO_VERSION_ACTIVA_CAMBIO_TRAS_PUBLICAR');
 out(JSON.stringify({modo:'confirmado',sourceCommit,version:newName,release:release.name,configSha,archivosBase:old.size,archivosFinales:ready.size,bajas:present,huellasPorDominio:6,edt404:true}));
}
async function publicVerify(assets,{http=fetch,attempts=6,pause=sleep,phase='after'}={}){
 requireOk(['before','after'].includes(phase),'PIRO_FASE_INVALIDA');
 const targets=[
  ...edt404.map(p=>({p,status:404})),
  ...Object.entries(assets).map(([p,b])=>({p,status:200,digest:sha(b)})),
  ...(phase==='after'?missing.map(p=>({p,status:404})):Object.entries(retired).map(([file,digest])=>({
   p:file.endsWith('.html')?'/piro-play':'/'+file,status:200,digest
  })))
 ];
 let failures=[];
 for(let i=0;i<attempts;i++){
  failures=(await Promise.all(origins.flatMap(origin=>targets.map(async ({p,status,digest})=>{
   const u=new URL(p,origin);
   u.searchParams.set('check',String(Date.now())+'-'+i);
   try{
    const r=await http(u,{cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});
    if(r.status!==status)return u.host+p+'='+r.status+' (esperado '+status+')';
    if(digest&&sha(Buffer.from(await r.arrayBuffer()))!==digest)return u.host+p+'=SHA-256 distinto';
   }catch{return u.host+p+'=error de red';}
  })))).filter(Boolean);
  if(!failures.length)return;
  if(i+1<attempts)await pause(3000);
 }
 throw Error('PIRO_VERIFICACION_'+phase.toUpperCase()+': '+failures.join('; '));
}
function certify(assets){
 const actual=Object.keys(assets).sort(),expected=Object.keys(known).sort().map(k=>'/'+k);
 requireOk(actual.join('|')===expected.join('|'),'PIRO_INVENTARIO_NO_COINCIDE');
 for(const [p,b] of Object.entries(assets))requireOk(Buffer.isBuffer(b)&&sha(b)===known[p.slice(1)],'PIRO_SHA_NO_COINCIDE '+p);
}
function readAssets(dir=path.resolve(__dirname,'../../public')){
 const assets=Object.fromEntries(Object.keys(known).map(k=>{
  const f=path.join(dir,k);
  requireOk(fs.lstatSync(f).isFile(),'PIRO_ARCHIVO_NO_REGULAR '+k);
  return ['/'+k,fs.readFileSync(f)];
 }));
 certify(assets);return assets;
}
module.exports={deploy,sha,readAssets,publicVerify,sourceCommit};
if(require.main===module)(async()=>{
 requireOk(process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_REPOSITORY==='qrpido/qrpido'&&process.env.GITHUB_REF==='refs/heads/rescate-mapas'&&process.env.PIRO_HOSTING_SCOPE==='piro-fase4','El publicador solo puede ejecutarse en el workflow autorizado de qrpido/qrpido.');
 const arg=process.argv.slice(2);requireOk(arg.length===0||(arg.length===1&&arg[0]==='--publicar'),'Modo no autorizado.');
 const assets=readAssets();
 await deploy({api:await makeClient(),assets,apply:arg[0]==='--publicar'});
})().catch(e=>{console.error('::error::'+String(e?.message||'La operación se detuvo.').replace(/[\r\n]/g,' '));process.exitCode=1;});

'use strict';
// PIRO Fase 4: únicamente las diez altas certificadas de CHG-413.
// Solo se usa desde deploy-hosting.yml, con la cuenta que ya usa el workflow.
const fs=require('node:fs'),path=require('node:path');
const {createHash,sign}=require('node:crypto'),{gzipSync}=require('node:zlib');
const project='geo-katu', site='/sites/'+project, live=site+'/channels/live';
const href='https://www.geokatu.com/piro-play.html';
const origins=['https://www.geokatu.com','https://geo-katu.web.app'];
const edt404=['/edt-api/inicio/mis-proyectos','/edt-api/inicio/crear'];
const sourceCommit='be4084477619536d71e5f848cbea3b9c2f31a07f';
const known=Object.freeze({
 "piro-chincheta-v1.js": "6b847a711cdc92bb51a3c791485750d68a620dbbd0b96945f4ac66d528c94270",
 "piro-edt-bridge-v1.js": "08e8c9992095a59eabd0ec2db380141c2d32b47c8294c432bd707396efbbe6c8",
 "piro-export-master-v1.js": "af8da6f8df243f8d828074f89844224baf4a17c099462c6cc54326aac37cbd1a",
 "piro-play-horizontal-v1.js": "2b2e2d38776f62f97b2811cfff50958001a0dda09590d32571301f653ba84716",
 "piro-play-v1.js": "60f3efb42d29a9861be23fdf2ce3c62ab65805c7c389518b737dff280836b86a",
 "piro-play.css": "37ee075898f6be2f4600e40756093f0bbd8c646d8c240cdf9aa50d1383cd6472",
 "piro-play.html": "ef689838fd40f5e55e3b25013758dd60ec9dda187be5a8636ec5fe83bb683afa",
 "piro-timeline-v1.js": "89e7181d82efb134bff049e49623891f0427d648a1a72cd66e922d8e0581cbed",
 "piro-universo-ui-v1.js": "c34b00d0a2585391ebd8aacc9ff7b0d5c6aab4aab40d08438c751090170dcb94",
 "piro-universo-v1.js": "2e256754c54e80f872ea785e2d7aeca980e777f6192fed3d705f7ac1341f95b7"
});
const title='CHG-414: PIRO Fase 4, diez altas sin cambios de configuración';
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
  },
  async upload(url,hash,body){
   const u=new URL(url);
   requireOk(u.protocol==='https:'&&u.hostname==='upload-firebasehosting.googleapis.com'&&!u.port&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/upload\/sites\/geo-katu\/versions\/[a-z0-9_-]+\/files\/?$/i.test(u.pathname),'Url de carga no corresponde a geo-katu.');
   u.pathname=u.pathname.replace(/\/$/,'')+'/'+hash;
   const r=await fetch(u,{method:'POST',body,headers:{...headers,'Content-Type':'application/octet-stream'},redirect:'error',signal:AbortSignal.timeout(30000)});
   requireOk(r.ok,'Firebase rechazó un archivo (HTTP '+r.status+').');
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
 const old=await readFiles(base), e=Object.entries(assets);
 requireOk(old.size>100&&old.has('/index.html')&&old.has('/edt.html'),'No coincide con el Hosting actual esperado.');
 const content=new Map(e.map(([p,bytes])=>[p,gzipSync(bytes,{level:9})]));
 const add=new Map([...content].map(([p,gz])=>[p,sha(gz)])), conflicts=[...add.keys()].filter(p=>old.has(p));
 async function assertLive(){
  const current=await actual();
  requireOk(current?.release?.name===baseline.release.name&&current.release.version?.name===base,'PIRO_VERSION_VIVA_CAMBIO');
 }
 await verify({}, {onlyEdt:true,attempts:2});
 await assertLive();
 if(conflicts.length){
  requireOk(conflicts.length===add.size&&conflicts.every(p=>add.get(p)===old.get(p)),'PIRO_RUTA_EXISTENTE_NO_SE_SOBRESCRIBE');
  await verify(assets);
  out(JSON.stringify({modo:'ya_publicado',base,sourceCommit,configSha,huellasPorDominio:10,edt404:true}));return;
 }
 out(JSON.stringify({modo:apply?'preparacion':'solo_validar',base,sourceCommit,archivosBase:old.size,altas:e.length,configSha,edt404:true}));
 if(!apply)return;
 // Reconstruye desde el inventario vivo, reutilizando los hashes existentes.
 const staging=await api.req('POST',site+'/versions',{config:JSON.parse(fingerprint)});
 const newName=staging?.name;
 requireOk(versionName(newName)&&newName!==base&&staging?.status==='CREATED','Firebase no confirmó una versión en preparación.');
 requireOk(stable(staging.config)===fingerprint,'La versión en preparación no conserva la configuración activa.');
 const expected=new Map([...old,...add]);
 const rows=[...expected];
 const gzipByHash=new Map([...content].map(([p,b])=>[add.get(p),b]));
 const uploaded=new Set();
 for(let start=0;start<rows.length;start+=500){
  const res=await api.req('POST','/'+newName+':populateFiles',{files:Object.fromEntries(rows.slice(start,start+500))});
  requireOk(res&&(!res.uploadRequiredHashes||Array.isArray(res.uploadRequiredHashes)),'PIRO_CARGA_NO_VERIFICABLE');
  for(const h of res.uploadRequiredHashes||[]){
   requireOk(gzipByHash.has(h),'PIRO_CARGA_AJENA_RECHAZADA');
   if(!uploaded.has(h)){await api.upload(res.uploadUrl,h,gzipByHash.get(h));uploaded.add(h);}
  }
 }
 const complete=await api.req('PATCH','/'+newName,{status:'FINALIZED'},{updateMask:'status'});
 requireOk(complete?.name===newName&&complete.status==='FINALIZED'&&stable(complete.config)===fingerprint,'La versión no conserva la configuración.');
 const ready=await readFiles(newName);
 requireOk(ready.size===expected.size&&[...expected].every(([k,v])=>ready.get(k)===v),'El nuevo inventario difiere fuera de las rutas EDT. No se publicó.');
 const beforeRelease=await api.req('GET','/'+base);
 requireOk(beforeRelease?.status==='FINALIZED'&&stable(beforeRelease.config)===fingerprint,'PIRO_CONFIG_VIVA_CAMBIO');
 await assertLive();
 out('Versión anterior para revertir desde la consola: '+base.split('/').pop());
 const release=await api.req('POST',live+'/releases',{message:title},{versionName:newName});
 requireOk(release?.version?.name===newName&&release.name,'Firebase no confirmó el lanzamiento; compruébalo antes de repetir.');
 out('Lanzamiento confirmado: '+String(release.name));
 await verify(assets);
 const active=await actual();
 requireOk(active?.release?.name===release.name&&active.release.version?.name===newName,'PIRO_VERSION_ACTIVA_CAMBIO_TRAS_PUBLICAR');
 out(JSON.stringify({modo:'confirmado',sourceCommit,version:newName,release:release.name,configSha,archivosBase:old.size,altas:10,huellasPorDominio:10,edt404:true,url:href}));
}
async function publicVerify(assets,{http=fetch,attempts=6,pause=sleep,onlyEdt=false}={}){
 for(let i=0;i<attempts;i++){
  const checks=await Promise.all(origins.flatMap(origin=>[
   ...edt404.map(p=>({origin,p,status:404})),
   ...onlyEdt?[]:Object.entries(assets).map(([p,b])=>({origin,p,status:200,digest:sha(b)}))
  ]).map(async ({origin,p,status,digest})=>{
   try{
    const u=new URL(p,origin);
    if(digest)u.searchParams.set('sha',digest.slice(0,16));
    const r=await http(u,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
    return r.status===status&&(!digest||sha(Buffer.from(await r.arrayBuffer()))===digest);
   }catch{return false;}
  }));
  if(checks.every(Boolean))return;
  if(i+1<attempts)await pause(3000);
 }
 throw Error(onlyEdt?'PIRO_REWRITES_EDT_BASE_NO_404':'PIRO_PRUEBA_PUBLICA_INCOMPLETA: verificar versión antes de reintentar.');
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

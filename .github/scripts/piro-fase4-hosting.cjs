'use strict';
// P4-ACOPLE-01: reemplaza solo el shell y añade su módulo nativo.
// Solo se usa desde deploy-hosting.yml, con la cuenta que ya usa el workflow.
const fs=require('node:fs'),path=require('node:path');
const {createHash,sign}=require('node:crypto');
const {gzipSync}=require('node:zlib');
const project='geo-katu', site='/sites/'+project, live=site+'/channels/live';
const origins=['https://www.geokatu.com','https://geo-katu.web.app'];
const edt404=['/edt-api/inicio/mis-proyectos','/edt-api/inicio/crear'];
const sourceCommit='9d4093a45a93d230f2b96aa2c910aa8d3af38268';
const shell='/piro-shell.html', modulo='/piro-shell-universo-v1.js';
const baseShellSha='3b0e134939c6b03dd4a078a84a218941074a670e1e6f23c6130616a595a7b7e5';
const certified=Object.freeze({[shell]:'dbfe372c83d296e750d736af64600aa6a9bbabd9bb555162d76145ec7f84e151',[modulo]:'96304565cd8561761d9c799029021f005efadbb97a2cc7fa3ca8dd4181913725'});
const known=Object.freeze({
 "piro-chincheta-v1.js": "6b847a711cdc92bb51a3c791485750d68a620dbbd0b96945f4ac66d528c94270",
 "piro-edt-bridge-v1.js": "08e8c9992095a59eabd0ec2db380141c2d32b47c8294c432bd707396efbbe6c8",
 "piro-export-master-v1.js": "af8da6f8df243f8d828074f89844224baf4a17c099462c6cc54326aac37cbd1a",
 "piro-timeline-v1.js": "89e7181d82efb134bff049e49623891f0427d648a1a72cd66e922d8e0581cbed",
 "piro-universo-ui-v1.js": "c34b00d0a2585391ebd8aacc9ff7b0d5c6aab4aab40d08438c751090170dcb94",
 "piro-universo-v1.js": "2e256754c54e80f872ea785e2d7aeca980e777f6192fed3d705f7ac1341f95b7"
});
const missing=['/piro-play','/piro-play.html','/piro-play.css','/piro-play-v1.js','/piro-play-horizontal-v1.js'];
const title='P4-ACOPLE-01: Crea tu Universo en PIRO Shell';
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
  async upload(url,version,hash,body){
   const u=new URL(url);
   const expected='/upload/'+version+'/files';
   requireOk(versionName(version)&&/^[a-f0-9]{64}$/.test(hash)&&sha(body)===hash&&
    u.origin==='https://upload-firebasehosting.googleapis.com'&&!u.username&&!u.password&&!u.search&&!u.hash&&
    [expected,expected+'/'].includes(u.pathname),'URL de carga no corresponde a esta versión de geo-katu.');
   u.pathname=expected+'/'+hash;
   const r=await fetch(u,{method:'POST',body,headers:{...headers,'Content-Type':'application/octet-stream'},redirect:'error',signal:AbortSignal.timeout(30000)});
   requireOk(r.ok,'Firebase rechazó un archivo (HTTP '+r.status+').');
  }
 };
}
async function deploy({api,assets,apply=false,out=console.log,verify=publicVerify,expectedHashes=certified}){
 certify(assets,expectedHashes);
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
 requireOk(old.size>100&&old.has('/index.html')&&old.has('/edt.html')&&old.has(shell),'No coincide con el Hosting actual esperado.');
 requireOk(Object.keys(known).every(p=>old.has('/'+p)),'PIRO_MODULO_CONSERVADO_AUSENTE');
 requireOk([...missing,'/piro-play/index.html'].every(p=>!old.has(p)),'PIRO_PLAY_REAPARECIO');
 const blobs=new Map(), cambios=new Map();
 for(const [p,bytes] of Object.entries(assets)){
  const gz=gzipSync(bytes,{level:9}), h=sha(gz);
  blobs.set(h,gz); cambios.set(p,h);
 }
 const yaPublicado=[...cambios].every(([p,h])=>old.get(p)===h);
 requireOk(yaPublicado||(!old.has(modulo)&&old.get(shell)!==cambios.get(shell)),'PIRO_ACOPLE_RUTA_EN_CONFLICTO');
 const expected=new Map([...old,...cambios]);
 async function assertLive(){
  const current=await actual();
  requireOk(current?.release?.name===baseline.release.name&&current.release.version?.name===base,'PIRO_VERSION_VIVA_CAMBIO');
 }
 // La huella del HTML público original es una precondición de reemplazo.
 await verify(assets,{phase:yaPublicado?'after':'before'});
 await assertLive();
 const huellas=Object.fromEntries(Object.entries(assets).map(([p,b])=>[p,sha(b)]));
 if(yaPublicado){
  out(JSON.stringify({modo:'ya_publicado',base,sourceCommit,configSha,huellas,edt404:true}));return;
 }
 requireOk(expected.size===old.size+1&&[...old].every(([p,h])=>p===shell||expected.get(p)===h),'PIRO_ACOPLE_PLAN_INVALIDO');
 out(JSON.stringify({modo:apply?'preparacion':'solo_validar',base,sourceCommit,archivosBase:old.size,archivosFinales:expected.size,reemplazos:[shell],altas:[modulo],huellas,configSha,edt404:true}));
 if(!apply)return;
 // Reconstruye desde el inventario vivo; solo permite subir los dos blobs certificados.
 const staging=await api.req('POST',site+'/versions',{config:JSON.parse(fingerprint)});
 const newName=staging?.name;
 requireOk(versionName(newName)&&newName!==base&&staging?.status==='CREATED','Firebase no confirmó una versión en preparación.');
 requireOk(stable(staging.config)===fingerprint,'La versión en preparación no conserva la configuración activa.');
 const rows=[...expected], uploaded=new Set();
 for(let start=0;start<rows.length;start+=500){
  const res=await api.req('POST','/'+newName+':populateFiles',{files:Object.fromEntries(rows.slice(start,start+500))});
  requireOk(res&&(!res.uploadRequiredHashes||Array.isArray(res.uploadRequiredHashes)),'PIRO_CARGA_NO_VERIFICABLE');
  const uploads=res.uploadRequiredHashes||[];
  requireOk(uploads.every(h=>blobs.has(h)),'PIRO_CARGA_AJENA_RECHAZADA');
  for(const h of uploads)if(!uploaded.has(h)){
   await api.upload(res.uploadUrl,newName,h,blobs.get(h)); uploaded.add(h);
  }
 }
 const complete=await api.req('PATCH','/'+newName,{status:'FINALIZED'},{updateMask:'status'});
 requireOk(complete?.name===newName&&complete.status==='FINALIZED'&&stable(complete.config)===fingerprint,'La versión no conserva la configuración.');
 const ready=await readFiles(newName);
 requireOk(ready.size===expected.size&&[...expected].every(([k,v])=>ready.get(k)===v),'El inventario difiere del acople exacto de dos rutas. No se publicó.');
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
 out(JSON.stringify({modo:'confirmado',sourceCommit,version:newName,release:release.name,configSha,archivosBase:old.size,archivosFinales:ready.size,reemplazos:[shell],altas:[modulo],huellas,edt404:true}));
}
async function publicVerify(assets,{http=fetch,attempts=6,pause=sleep,phase='after'}={}){
 requireOk(['before','after'].includes(phase),'PIRO_FASE_INVALIDA');
 const targets=[
  ...[...edt404,...missing].map(p=>({p,status:404})),
  ...Object.entries(known).map(([name,digest])=>({p:'/'+name,status:200,digest})),
  {p:'/piro-shell',status:200,digest:phase==='before'?baseShellSha:sha(assets[shell])},
  {p:shell,status:301,redirect:'/piro-shell'},
  phase==='before'?{p:modulo,status:404}:{p:modulo,status:200,digest:sha(assets[modulo])}
 ];
 let failures=[];
 for(let i=0;i<attempts;i++){
  failures=(await Promise.all(origins.flatMap(origin=>targets.map(async ({p,status,digest,redirect})=>{
   const u=new URL(p,origin);
   u.searchParams.set('check',String(Date.now())+'-'+i);
   try{
    const r=await http(u,{cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)});
    if(r.status!==status)return u.host+p+'='+r.status+' (esperado '+status+')';
    if(redirect){
     const location=r.headers.get('location');
     if(!location)return u.host+p+'=redirección sin destino';
     const dest=new URL(location,u);
     if(dest.origin!==origin||dest.pathname!==redirect||dest.username||dest.password||dest.hash)
      return u.host+p+'=redirección fuera del shell canónico';
    }
    if(digest&&sha(Buffer.from(await r.arrayBuffer()))!==digest)return u.host+p+'=SHA-256 distinto';
   }catch{return u.host+p+'=error de red';}
  })))).filter(Boolean);
  if(!failures.length)return;
  if(i+1<attempts)await pause(3000);
 }
 throw Error('PIRO_VERIFICACION_'+phase.toUpperCase()+': '+failures.join('; '));
}
function certify(assets,expectedHashes){
 const candidates=[shell,modulo].sort(), actual=Object.keys(assets).sort();
 requireOk(actual.length===2&&actual.every((p,i)=>p===candidates[i]),'PIRO_ACOPLE_RUTAS_NO_COINCIDEN');
 for(const [p,b] of Object.entries(assets)){
  requireOk(/^[a-f0-9]{64}$/.test(expectedHashes?.[p]),'PIRO_ACOPLE_HUELLA_NO_SELLADA '+p);
  requireOk(Buffer.isBuffer(b)&&b.length>0&&b.length<=2_000_000&&sha(b)===expectedHashes[p],'PIRO_ACOPLE_HUELLA_NO_COINCIDE '+p);
 }
}
function readAssets(dir=path.resolve(__dirname,'../../public')){
 for(const [name,h] of Object.entries(known)){
  const f=path.join(dir,name);
  requireOk(fs.lstatSync(f).isFile()&&sha(fs.readFileSync(f))===h,'PIRO_MODULO_SELLADO_DISTINTO '+name);
 }
 const assets=Object.fromEntries([shell,modulo].map(p=>{
  const f=path.join(dir,p.slice(1));
  requireOk(fs.lstatSync(f).isFile(),'PIRO_ARCHIVO_NO_REGULAR '+p);
  return [p,fs.readFileSync(f)];
 }));
 certify(assets,certified);return assets;
}
module.exports={deploy,sha,readAssets,publicVerify,sourceCommit,baseShellSha,known,makeClient};
if(require.main===module)(async()=>{
 requireOk(process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_REPOSITORY==='qrpido/qrpido'&&process.env.GITHUB_REF==='refs/heads/rescate-mapas'&&process.env.PIRO_HOSTING_SCOPE==='piro-fase4','El publicador solo puede ejecutarse en el workflow autorizado de qrpido/qrpido.');
 const arg=process.argv.slice(2);requireOk(arg.length===0||(arg.length===1&&arg[0]==='--publicar'),'Modo no autorizado.');
 const assets=readAssets();
 await deploy({api:await makeClient(),assets,apply:arg[0]==='--publicar'});
})().catch(e=>{console.error('::error::'+String(e?.message||'La operación se detuvo.').replace(/[\r\n]/g,' '));process.exitCode=1;});

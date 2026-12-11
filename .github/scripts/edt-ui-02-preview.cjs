'use strict';
// Candidato de EDT-UI-02, solo en un canal temporal de Hosting; ni live ni Functions.
const fs=require('node:fs'),path=require('node:path');
const {createHash,sign}=require('node:crypto'),{gzipSync}=require('node:zlib');
const project='geo-katu', site='/sites/'+project, channelId='edt-ui-02', preview=site+'/channels/'+channelId;
const prefix='/edt-studio/', apiOrigin='https://firebasehosting.googleapis.com';
const sha=b=>createHash('sha256').update(b).digest('hex');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const requireOk=(b,e)=>{if(!b)throw Error(e);};
const versionName=v=>typeof v==='string'&&/^sites\/geo-katu\/versions\/[a-z0-9_-]{5,120}$/i.test(v);
const known=Object.freeze({"index.html": "65c7382f66bd66d03b1a63cb4ef722020139d8b66e3e3f9172746ccab7395322", "app-UI02.js": "1bcdbbf96e5b3878543d95234e9d46d46b14ab496dafe67f0ee650effe3cb13b", "edt-UI02.css": "c88fb53ba1629add231f35b65dfc4a9babed724b28cc4ea9b92030e7a90688f0"});
const cfg={cleanUrls:true,headers:[
 {glob:'**',headers:{'X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Cache-Control':'no-store'}}
]};
async function makeClient(){
 const tokenUrl='https://oauth2.googleapis.com/token';
 let auth;try{auth=JSON.parse(process.env.EDT_FIREBASE_SERVICE_ACCOUNT||'');}catch{}
 requireOk(auth?.type==='service_account'&&auth.project_id===project&&typeof auth.client_email==='string'&&typeof auth.private_key==='string','El secreto existente no corresponde al proyecto geo-katu.');
 // Credenciales solo en memoria. Nunca se imprimen el contenido, JWT ni respuestas de error.
 delete process.env.EDT_FIREBASE_SERVICE_ACCOUNT;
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
   if(!req.ok){const error=Error('Hosting rechazó '+method+' '+route+' (HTTP '+req.status+').');error.status=req.status;throw error;}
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
async function deploy({api,assets,apply=false,out=console.log,verify=publicVerify}){
 const siteInfo=await api.req('GET','/projects/'+project+site);
 requireOk(typeof siteInfo?.name==='string'&&/^projects\/(geo-katu|[0-9]+)\/sites\/geo-katu$/.test(siteInfo.name),'Identidad del sitio no coincide.');
 out('Proyecto: geo-katu; canal temporal '+channelId+'; '+Object.keys(assets).length+' archivos solo de EDT; live no se modifica.');
 if(!apply)return;
 const liveBefore=await api.req('GET',site+'/channels/live');
 requireOk(versionName(liveBefore?.release?.version?.name),'No se pudo comprobar la versión live.');
 let chan;
 try{chan=await api.req('GET',preview)}catch(e){if(e.status!==404)throw e;chan=await api.req('POST',site+'/channels',{ttl:'604800s',retainedReleaseCount:2},{channelId});}
 const origin=new URL(chan.url);
 requireOk('/'+chan.name===preview&&origin.protocol==='https:'&&/^geo-katu--edt-ui-02-[a-z0-9]+\.web\.app$/.test(origin.hostname)&&origin.origin===chan.url.replace(/\/$/,'')&&!origin.port&&!origin.username&&!origin.password,'URL no corresponde al canal temporal esperado.');
 const stage=await api.req('POST',site+'/versions',{config:cfg});
 const v=stage?.name;requireOk(versionName(v)&&stage.status==='CREATED','No se confirmó versión en preparación.');
 const compressed=new Map(Object.entries(assets).map(([p,b])=>[p,gzipSync(b,{level:9})]));
 const hashes=Object.fromEntries([...compressed].map(([p,b])=>[p,sha(b)]));
 const byHash=new Map([...compressed].map(([p,b])=>[hashes[p],b]));
 const populated=await api.req('POST','/'+v+':populateFiles',{files:hashes});
 for(const h of new Set(populated.uploadRequiredHashes||[])){
   requireOk(byHash.has(h),'Firebase pidió un archivo fuera de EDT.');
   await api.upload(populated.uploadUrl,h,byHash.get(h));
 }
 const finalized=await api.req('PATCH','/'+v,{status:'FINALIZED'},{updateMask:'status'});
 requireOk(finalized.status==='FINALIZED','No se finalizó.');
 const inventory=await api.req('GET','/'+v+'/files',undefined,{pageSize:1000});
 const files=inventory.files||[];
 requireOk(!inventory.nextPageToken&&files.length===Object.keys(hashes).length&&new Set(files.map(x=>x.path)).size===files.length&&files.every(x=>Object.hasOwn(hashes,x.path)&&hashes[x.path]===x.hash),'Inventario fuera de alcance.');
 const release=await api.req('POST',preview+'/releases',{message:'EDT-UI-02 · candidato visual sin integración de cuenta ni agente'},{versionName:v});
 requireOk(release?.version?.name===v,'No se confirmó el lanzamiento al canal temporal.');
 const liveAfter=await api.req('GET',site+'/channels/live');
 requireOk(liveAfter?.release?.version?.name===liveBefore.release.version.name,'El Hosting live cambió en paralelo; este flujo escribió solo al canal temporal.');
 const url=await verify(origin,assets);
 out('PREVISUALIZACION_EDT '+url);out('CADUCIDAD_EDT '+(chan.expireTime||'7 días'));
 return url;
}
async function publicVerify(origin,assets){
 for(let attempt=0;attempt<7;attempt++){
  let all=true;
  for(const [p,b] of Object.entries(assets)){
   try{
    const url=new URL(p===prefix+'index.html'?prefix:p,origin);
    const res=await fetch(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(9000)});
    if(!res.ok||sha(Buffer.from(await res.arrayBuffer()))!==sha(b)){all=false;break;}
   }catch{all=false;break;}
  }
  if(all)return new URL(prefix,origin).href;
  if(attempt<6)await sleep(3000);
 }
 throw Error('La previsualización todavía no devolvió las huellas esperadas.');
}
function readAssets(){
 const dir=path.resolve(__dirname,'../../docs/edt-ui-02/candidato'), files=Object.keys(known);
 requireOk(files.includes('index.html')&&files.length>=3&&files.length<=16,'Faltan archivos aprobados.');
 return Object.fromEntries(files.map(name=>{
  requireOk(/^[a-zA-Z0-9_.-]+$/.test(name)&&!name.startsWith('.'),'Ruta no permitida.');
  const f=path.join(dir,name);
  requireOk(fs.lstatSync(f).isFile(),'No se admite enlace ni carpeta.');
  const b=fs.readFileSync(f);
  requireOk(sha(b)===known[name],'SHA-256 distinto para '+name);
  return [prefix+name,b];
 }));
}
module.exports={deploy,sha,readAssets};
if(require.main===module)(async()=>{
 requireOk(process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_REPOSITORY==='qrpido/qrpido'&&process.env.GITHUB_REF==='refs/heads/rescate-mapas','Este flujo solo se ejecuta en la rama autorizada.');
 const a=process.argv.slice(2);requireOk(a.length===0||(a.length===1&&a[0]==='--preview'),'Modo no autorizado.');
 await deploy({api:await makeClient(),assets:readAssets(),apply:a.length===1});
})().catch(e=>{console.error('::error::'+String(e?.message||'Detenido').replace(/[\r\n]/g,' '));process.exitCode=1;});

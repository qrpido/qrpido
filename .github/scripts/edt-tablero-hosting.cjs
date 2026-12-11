'use strict';
// EDT Studio: publicación aditiva únicamente al sitio geo-katu.
// Solo se usa desde deploy-hosting.yml, con la cuenta que ya usa el workflow.
const fs=require('node:fs'),path=require('node:path');
const {createHash,sign}=require('node:crypto'),{gzipSync}=require('node:zlib');
const project='geo-katu', site='/sites/'+project, live=site+'/channels/live';
const href='https://www.geokatu.com/edt-studio';
const prefix='/edt-studio/';
const title='EDT Studio: tablero local, sin reemplazar rutas';
const apiOrigin='https://firebasehosting.googleapis.com';
const sha=b=>createHash('sha256').update(b).digest('hex');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const requireOk=(b,e)=>{if(!b)throw Error(e);};
const versionName=v=>typeof v==='string'&&/^sites\/geo-katu\/versions\/[a-z0-9_-]{5,120}$/i.test(v);
const stable=v=>JSON.stringify(v,(_,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,x[k]])):x);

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
 const siteInfo=await api.req('GET','/projects/'+project+site);
 requireOk(typeof siteInfo?.name==='string'&&/^projects\/(geo-katu|[0-9]+)\/sites\/geo-katu$/.test(siteInfo.name),'El sitio activo no coincide con geo-katu.');
 const actual=()=>api.req('GET',live);
 const baseline=await actual(), base=baseline?.release?.version?.name;
 requireOk(versionName(base)&&baseline.release.name,'No pude identificar la publicación activa.');
 const before=await api.req('GET','/'+base);
 requireOk(before?.status==='FINALIZED','La versión original no está finalizada.');
 const fingerprint=stable(before.config??{});
 async function readFiles(v){
  const m=new Map();let pageToken, loops=0;
  do{
   requireOk(++loops<=200,'Inventario demasiado grande o paginación repetida.');
   const r=await api.req('GET','/'+v+'/files',undefined,{pageSize:1000,...pageToken?{pageToken}:{}});
   for(const f of r.files||[]){
    requireOk(typeof f.path==='string'&&f.path.startsWith('/')&&/^[a-f0-9]{64}$/.test(f.hash)&&!m.has(f.path),'El inventario no se puede verificar.');
    m.set(f.path,f.hash);
   }
   pageToken=r.nextPageToken||null;
  }while(pageToken);
  return m;
 }
 const old=await readFiles(base), e=Object.entries(assets);
 requireOk(old.size>100&&old.has('/index.html')&&old.has('/edt.html'),'No coincide con el Hosting actual esperado.');
 const content=new Map(e.map(([p,bytes])=>[p,gzipSync(bytes,{level:9})]));
 const add=new Map([...content].map(([p,gz])=>[p,sha(gz)])), conflicts=[...old.keys()].filter(p=>p===prefix.slice(0,-1)||p.startsWith(prefix));
 if(conflicts.length){
  requireOk(conflicts.length===add.size&&conflicts.every(p=>add.get(p)===old.get(p)),'La ruta EDT ya existe con otro contenido; no se sobrescribirá.');
  if(apply)await verify(assets);
  out('La misma versión de EDT ya está en '+href);return;
 }
 out('Base activa: '+base+' | '+old.size+' archivos conservados | +'+e.length+' de EDT.');
 out('Único destino: '+href+' | Datos locales; URL de la interfaz pública.');
 if(!apply){out('Solo comprobación. Añade --publicar para ejecutar el cambio.');return;}
 let op=await api.req('POST',site+'/versions:clone',{sourceVersion:base,finalize:false});
 for(let i=0;!op?.done&&i<90;i++){
  requireOk(typeof op?.name==='string'&&/^(?:projects\/[a-z0-9_-]+\/sites\/geo-katu\/|sites\/geo-katu\/)?operations\/[a-z0-9_.-]+$/i.test(op.name),'Operación de clonado no reconocida.');
  await pause(1000);op=await api.req('GET','/'+op.name);
 }
 const newName=op?.response?.name??op?.response?.version?.name;
 requireOk(op?.done&&!op.error&&versionName(newName)&&newName!==base,'El clonado no se confirmó. No se publicó.');
 const staging=await api.req('GET','/'+newName);
 requireOk(staging?.status==='CREATED'&&stable(staging.config??{})===fingerprint,'El clon no conserva la configuración activa.');
 const res=await api.req('POST','/'+newName+':populateFiles',{files:Object.fromEntries(add)});
 const gzipByHash=new Map([...content].map(([p,b])=>[add.get(p),b]));
 for(const h of res.uploadRequiredHashes||[]){
  requireOk(gzipByHash.has(h),'Firebase pidió un archivo ajeno a EDT. Se detuvo.');
  await api.upload(res.uploadUrl,h,gzipByHash.get(h));
 }
 const complete=await api.req('PATCH','/'+newName,{status:'FINALIZED'},{updateMask:'status'});
 requireOk(complete?.status==='FINALIZED'&&stable(complete.config??{})===fingerprint,'La versión no conserva la configuración.');
 const ready=await readFiles(newName), expected=new Map([...old,...add]);
 requireOk(ready.size===expected.size&&[...expected].every(([k,v])=>ready.get(k)===v),'El nuevo inventario difiere fuera de las rutas EDT. No se publicó.');
 const current=await actual();
 requireOk(current?.release?.name===baseline.release.name&&current.release.version?.name===base,'Cambió Hosting durante la preparación. No se publicó.');
 out('Versión anterior para revertir desde la consola: '+base.split('/').pop());
 const release=await api.req('POST',live+'/releases',{message:title},{versionName:newName});
 requireOk(release?.version?.name===newName,'Firebase no confirmó el lanzamiento; compruébalo antes de repetir.');
 out('Lanzamiento confirmado: '+String(release.name));
 await verify(assets);
 out('EDT publicado y verificado: '+href);
}
async function publicVerify(assets){
 for(let attempt=0;attempt<7;attempt++){
  let done=true;
  for(const [p,b] of Object.entries(assets)){
   try{
    const url=p===prefix+'index.html'?new URL(href):new URL(p,'https://www.geokatu.com');
    url.searchParams.set('sha',sha(b).slice(0,12));
    const r=await fetch(url,{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
    if(!r.ok||sha(Buffer.from(await r.arrayBuffer()))!==sha(b)){done=false;break;}
   }catch{done=false;break;}
  }
  if(done)return;
  if(attempt<6)await sleep(3500);
 }
 throw Error('Firebase confirmó el lanzamiento, pero el dominio todavía no devolvió las tres huellas exactas.');
}
function readAssets(){
 const p=path.resolve(__dirname,'../../public/edt-studio');
 const known=Object.freeze({"app-ab86f8075b7d.js":"ab86f8075b7da904b087075888c4493b37fe7ccf09f6c5e31712de99e1f05bd6","edt-e3c89bf54c5b.css":"e3c89bf54c5b9565c04ba15abc0f3195454b8f8a1323166f245441f2529df3fa","index.html":"68efea55749d90255217048eea0095fe597d394bda885d0ca0085838ea260e98"});
 const actual=fs.readdirSync(p).sort(), files=Object.keys(known).sort();
 requireOk(actual.join('|')===files.join('|'),'La carpeta EDT no contiene exactamente los tres archivos aprobados.');
 return Object.fromEntries(files.map(name=>{
  const f=path.join(p,name);requireOk(fs.lstatSync(f).isFile(),'No se admite enlace ni carpeta.');
  const bytes=fs.readFileSync(f);requireOk(sha(bytes)===known[name],'SHA-256 distinto: '+name);
  return [prefix+name,bytes];
 }));
}
module.exports={deploy,sha,readAssets};
if(require.main===module)(async()=>{
 requireOk(process.env.GITHUB_ACTIONS==='true'&&process.env.GITHUB_REPOSITORY==='qrpido/qrpido'&&process.env.GITHUB_REF==='refs/heads/rescate-mapas','El publicador solo puede ejecutarse en el workflow autorizado de qrpido/qrpido.');
 const arg=process.argv.slice(2);requireOk(arg.length===0||(arg.length===1&&arg[0]==='--publicar'),'Modo no autorizado.');
 const assets=readAssets();
 await deploy({api:await makeClient(),assets,apply:arg[0]==='--publicar'});
})().catch(e=>{console.error(String(e?.message||'La operación se detuvo.'));process.exitCode=1;});

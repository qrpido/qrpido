'use strict';
const {createSign}=require('node:crypto');
const P='geo-katu', ACCOUNT='edt-runtime@geo-katu.iam.gserviceaccount.com';
(async()=>{
 const a=JSON.parse(process.env.EDT_EXISTING_GOOGLE_CREDENTIAL||'{}');
 delete process.env.EDT_EXISTING_GOOGLE_CREDENTIAL;
 if(a.type!=='service_account'||a.project_id!==P||!String(a.client_email).endsWith('.gserviceaccount.com'))throw Error('CREDENCIAL_NO_CORRESPONDE');
 const enc=v=>Buffer.from(JSON.stringify(v)).toString('base64url');
 const now=Math.floor(Date.now()/1000),url='https://oauth2.googleapis.com/token';
 const unsigned=enc({alg:'RS256',typ:'JWT'})+'.'+enc({iss:a.client_email,scope:'https://www.googleapis.com/auth/cloud-platform',aud:url,iat:now,exp:now+300});
 const jwt=unsigned+'.'+createSign('RSA-SHA256').update(unsigned).sign(a.private_key,'base64url');
 const oauth=await fetch(url,{method:'POST',body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:jwt}),redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!oauth.ok)throw Error('IDENTIDAD_HTTP_'+oauth.status);
 const {access_token:token}=await oauth.json();
 if(!token)throw Error('IDENTIDAD_SIN_TOKEN');
 async function get(url,body){
  const r=await fetch(url,{method:body?'POST':'GET',headers:{authorization:'Bearer '+token,...body?{'content-type':'application/json'}:{}},body:body?JSON.stringify(body):undefined,redirect:'error',signal:AbortSignal.timeout(15000)});
  if(!r.ok)return {status:r.status};
  return {status:r.status,json:await r.json()};
 }
 const using=['run.services.create','run.services.get','run.services.update','run.services.setIamPolicy','run.operations.get','cloudbuild.builds.create','serviceusage.services.use','artifactregistry.repositories.create'];
 const project=await get('https://cloudresourcemanager.googleapis.com/v1/projects/geo-katu:testIamPermissions',{permissions:using});
 const act=await get('https://iam.googleapis.com/v1/projects/geo-katu/serviceAccounts/'+encodeURIComponent(ACCOUNT)+':testIamPermissions',{permissions:['iam.serviceAccounts.actAs']});
 const APIs={};
 for(const name of ['run.googleapis.com','cloudbuild.googleapis.com','artifactregistry.googleapis.com']){
  const x=await get('https://serviceusage.googleapis.com/v1/projects/geo-katu/services/'+name);
  APIs[name]=x.json?.state||('HTTP '+x.status);
 }
 const granted=project.json?.permissions||[];
 console.log('PILOTO_EDT_CAPACIDADES '+JSON.stringify({proyecto:P,projectStatus:project.status,disponibles:granted,faltan:using.filter(x=>!granted.includes(x)),ejecutarComoServicio:act.json?.permissions?.includes('iam.serviceAccounts.actAs')??false,actAsStatus:act.status,APIs}));
})().catch(e=>{console.error('PRECHECK_ERROR '+(e.message?.match(/^[A-Z0-9_]+$/)?e.message:'NO_CONFIRMADO'));process.exitCode=1;});

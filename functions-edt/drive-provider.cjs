'use strict';
// Dedicated runtime calls IAM Credentials for an ACL-only reader. No downloaded key,
// user OAuth, delegation, list, arbitrary URL or file ID from the HTTP client.
const PROJECT='geo-katu';
const RUNTIME='edt-runtime@geo-katu.iam.gserviceaccount.com';
const READER='edt-drive-reader@geo-katu.iam.gserviceaccount.com';
const READ_SCOPE='https://www.googleapis.com/auth/drive.readonly';
const METADATA='http://metadata.google.internal/computeMetadata/v1/';
const IAM='https://iamcredentials.googleapis.com/v1/projects/-/serviceAccounts/';
const SHA_ID=/^[A-Za-z0-9_-]{10,128}$/;
const SCOPE_ID=/^[A-Za-z0-9_.-]{1,64}$/;
const err=code=>Object.assign(new Error(code),{code});
const isToken=s=>typeof s==='string'&&/^[A-Za-z0-9._~+\/-]{8,8192}={0,2}$/.test(s);
function makeTokenForDrive({env=process.env,fetcher=fetch,clock=Date.now}={}){
 let cache, pending;
 const {EDT_DRIVE_ALLOWED_FILE_ID:fileId,EDT_DRIVE_ALLOWED_SCOPE_ID:scopeId,EDT_DRIVE_READER_SA:reader}=env;
 const projectNames=[env.GOOGLE_CLOUD_PROJECT,env.GCLOUD_PROJECT].filter(Boolean);
 const configured=reader===READER&&SHA_ID.test(fileId||'')&&SCOPE_ID.test(scopeId||'')&&scopeId!=='.'&&scopeId!=='..'&&!/^__.*__$/.test(scopeId)&&!!env.K_SERVICE&&projectNames.every(x=>x===PROJECT);
 const call=(url,opt)=>fetcher(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(5000),...opt});
 const metadata=url=>call(METADATA+url,{headers:{'Metadata-Flavor':'Google'}});
 async function mint(){
  try{
   const [p,who]=await Promise.all([metadata('project/project-id'),metadata('instance/service-accounts/default/email')]);
   if(!p.ok||!who.ok||(await p.text()).trim()!==PROJECT||(await who.text()).trim()!==RUNTIME)throw err('CREDENCIAL_NO_DISPONIBLE');
   const src=await metadata('instance/service-accounts/default/token');
   if(!src.ok)throw err('CREDENCIAL_NO_DISPONIBLE');
   const {access_token}=await src.json();
   if(!isToken(access_token))throw err('CREDENCIAL_NO_DISPONIBLE');
   const out=await call(IAM+encodeURIComponent(reader)+':generateAccessToken',{
    method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+access_token},
    body:JSON.stringify({scope:[READ_SCOPE],lifetime:'300s'})
   });
   if(!out.ok)throw err('CREDENCIAL_NO_DISPONIBLE');
   const {accessToken,expireTime}=await out.json(), exp=Date.parse(expireTime);
   const now=clock();
   if(!isToken(accessToken)||!Number.isFinite(exp)||exp-now<15000||exp-now>310000)throw err('CREDENCIAL_EXPIRADA');
   return {value:accessToken,exp};
  }catch(e){throw err(e?.code==='CREDENCIAL_EXPIRADA'?'CREDENCIAL_EXPIRADA':'CREDENCIAL_NO_DISPONIBLE');}
 }
 return async function tokenForDrive(binding){
   if(!configured)throw err('CREDENCIAL_NO_DISPONIBLE');
   if(binding?.enabled!==true||binding.fileId!==fileId||binding.scopeId!==scopeId||
      typeof binding.ownerUid!=='string'||!binding.ownerUid||
      !Number.isSafeInteger(binding.generation)||binding.generation<1)throw err('NO_AUTORIZADO');
   const key=JSON.stringify([binding.ownerUid,binding.generation]);
   if(cache?.key===key&&cache.exp-clock()>=15000)return cache.value;
   if(pending?.key===key)return (await pending.job).value;
   const job=mint();
   pending={key,job};
   try{const result=await job;if(pending?.job===job)cache={key,...result};return result.value;}
   finally{if(pending?.job===job)pending=undefined;}
 };
}
module.exports={tokenForDrive:makeTokenForDrive(),makeTokenForDrive};

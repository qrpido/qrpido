import {createHash} from 'node:crypto';
const MAX=1024**2, driveId=/^[A-Za-z0-9_-]{10,128}$/, hashPattern=/^[0-9a-f]{64}$/;
const allowedMime=new Set(['application/json','text/plain','application/octet-stream']);
const sha=x=>createHash('sha256').update(x).digest('hex');
const problem=(code)=>Object.assign(new Error(code),{code});
const need=(ok,code)=>{if(!ok)throw problem(code)};
const signature=x=>JSON.stringify([x.fileId,x.generation,x.ownerUid,x.scopeId]);
const versionSig=x=>JSON.stringify([x.id,x.version,x.headRevisionId??null,x.sha256Checksum??null,x.mimeType,x.size,x.name]);
function validateBinding(b,scope){
 need(b?.enabled===true&&b.scopeId===scope&&typeof b.ownerUid==='string'&&driveId.test(b.fileId)&&Number.isSafeInteger(b.generation)&&b.generation>=1,'NO_AUTORIZADO');
 return b;
}
function checkMeta(m,id){
 need(m?.id===id&&!m.trashed&&!m.shortcutDetails,'ORIGEN_NO_DISPONIBLE');
 need(typeof m.version==='string'&&/^\d+$/.test(m.version),'VERSION_NO_VERIFICABLE');
 need(allowedMime.has(m.mimeType)&&typeof m.name==='string'&&m.name.toLowerCase().endsWith('.json'),'TIPO_DE_ARCHIVO_NO_ADMITIDO');
 need(/^\d+$/.test(String(m.size))&&Number(m.size)>0&&Number(m.size)<=MAX,'PLAN_EXCEDE_LIMITE');
 need(m.sha256Checksum==null||hashPattern.test(m.sha256Checksum),'HUELLA_DRIVE_INVALIDA');
 return m;
}
/**
 * Server-only. No fileId, URL, delegates or target supplied by browser besides its authenticated scope.
 * authorizeBinding must verify the actual Firebase owner and private per-file binding.
 * transactImport must re-read authorization and read bindingGuard inside the same transaction,
 * before writing (including reopens) and before registering any external side effect.
 * metadata/media are privileged Drive calls using a previously granted per-file credential.
 */
export function crearHidratadorEdt({authorizeBinding,metadata,media,validate,transactImport}){
 const loadBinding=async(s,c)=>validateBinding(await authorizeBinding(s,c),s);
 async function snapshot(scope,context){
  const bound=await loadBinding(scope,context);
  const a=checkMeta(await metadata(bound.fileId,bound),bound.fileId);
  const bytes=await media(bound.fileId,bound);
  need(bytes instanceof Uint8Array&&bytes.byteLength===Number(a.size)&&bytes.byteLength<=MAX,'TAMANO_O_VERSION_CAMBIO');
  const digest=sha(bytes);
  if(a.sha256Checksum)need(a.sha256Checksum===digest,'HUELLA_DRIVE_NO_COINCIDE');
  const b=checkMeta(await metadata(bound.fileId,bound),bound.fileId);
  need(versionSig(a)===versionSig(b),'VERSION_CAMBIO');
  need(signature(bound)===signature(await loadBinding(scope,context)),'NO_AUTORIZADO');
  const plan=await validate(bytes);
  return {bound,version:a.version,digest,bytes,name:plan.name??plan.plan?.name,count:(plan.tickets??plan.plan?.tickets)?.length};
 }
 return {
  // Preview is for an authorized user; never exposes Drive identifiers nor implicitly creates a project.
  async preview({scope,context}){
   const s=await snapshot(scope,context);
   const bindingGuard={generation:s.bound.generation,ownerUid:s.bound.ownerUid,fileId:s.bound.fileId};
   const planView=await transactImport({scope,context,bytes:s.bytes,decision:'vista',bindingGuard});
   return {name:s.name,count:s.count,sourceVersion:s.version,sourceSha:s.digest,sourceGeneration:s.bound.generation,sourceBindingSha:sha(signature(s.bound)),planView};
  },
  async importConfirmed({scope,context,sourceVersion,sourceSha,sourceGeneration,sourceBindingSha,decision='crear',originalId}){
   need(['crear','vincular','version'].includes(decision),'DECISION_REQUERIDA');
   need(typeof sourceVersion==='string'&&/^\d+$/.test(sourceVersion)&&hashPattern.test(sourceSha)&&Number.isSafeInteger(sourceGeneration)&&sourceGeneration>=1&&hashPattern.test(sourceBindingSha),'PREVISUALIZACION_REQUERIDA');
   const s=await snapshot(scope,context);
   need(s.version===sourceVersion&&s.digest===sourceSha&&s.bound.generation===sourceGeneration&&sha(signature(s.bound))===sourceBindingSha,'VERSION_CAMBIO');
   return transactImport({scope,context,bytes:s.bytes,decision,originalId,bindingGuard:{generation:s.bound.generation,ownerUid:s.bound.ownerUid,fileId:s.bound.fileId}});
  }
 };
}
// Direct Google Drive adapter for a server with an authorized, previously-granted OAuth scope.
// Token sourcing, lifecycle and Firebase configuration are deliberately NOT enabled here.
export function crearLeerDriveJson({getPerFileToken,fetcher=fetch}){
 async function request(fileId, query, bound){
  need(driveId.test(fileId)&&fileId===bound.fileId,'NO_AUTORIZADO');
  const token=await getPerFileToken(bound);
  need(typeof token==='string'&&token.length>0,'CREDENCIAL_NO_DISPONIBLE');
  const r=await fetcher(new URL('https://www.googleapis.com/drive/v3/files/'+encodeURIComponent(fileId)+'?'+query),{
   headers:{authorization:'Bearer '+token},cache:'no-store',redirect:'error'
  });
  if(!r.ok)throw problem('ORIGEN_NO_DISPONIBLE');
  return r;
 }
 return {
  async metadata(fileId,bound){
   const fields='id,name,mimeType,trashed,shortcutDetails,size,version,headRevisionId,sha256Checksum';
   return (await request(fileId,new URLSearchParams({fields}),bound)).json();
  },
  async media(fileId,bound){
   const r=await request(fileId,new URLSearchParams({alt:'media'}),bound);
   if(!r.body)throw problem('ORIGEN_NO_DISPONIBLE');
   const reader=r.body.getReader(),chunks=[];let size=0;
   try{
    for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;need(size<=MAX,'PLAN_EXCEDE_LIMITE');chunks.push(value)}
    return Buffer.concat(chunks,size);
   }catch(e){await reader.cancel().catch(()=>{});throw e}finally{reader.releaseLock()}
  }
 };
}

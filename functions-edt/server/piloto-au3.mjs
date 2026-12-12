const code=/^[A-Za-z0-9_-]{1,128}$/;
const authFormat=/^Bearer ([\w.-]{1,8192})$/;
const checkFormat=/^[\w.-]{1,8192}$/;
const names=new Set(['edt_espacios','edt_portal_perfiles','edt_fichas_skills','edt_vinculos_privados','edt_vinculos_usuarios']);
const actions=new Set(['abrirEntradaEdt','abrirProyectoEdt','crearProyectoEdt']);

export function leerPiloto(env){
 if(env.EDT_PILOTO_AU3_ON!=='true')return null;
 const ids=(env.EDT_PILOTO_AU3_UIDS??'').split(',');
 // Fail closed even when another agent runtime flag has been enabled.
 if(ids.length!==2||new Set(ids).size!==2||!ids.every(s=>code.test(s))||
    typeof env.EDT_ENTRADA_APP_ID!=='string'||!env.EDT_ENTRADA_APP_ID)return false;
 return Object.freeze({ids:new Set(ids),appId:env.EDT_ENTRADA_APP_ID});
}

export async function autorizarPiloto(req,{ids,appId},deps,method){
 const fail=(status,error)=>({status,error});
 if(req.method!=='POST')return fail(405,'METODO_NO_PERMITIDO');
 const raw=req.headers.authorization;
 const token=typeof raw==='string'?authFormat.exec(raw)?.[1]:null;
 if(!token||typeof deps.verifyToken!=='function')return fail(401,'NO_AUTENTICADO');
 let user;try{user=await deps.verifyToken(token,true);}catch{}
 if(!user?.uid)return fail(401,'NO_AUTENTICADO');
 if(user.aud!=='geo-katu'||user.email_verified!==true||!ids.has(user.uid))return fail(403,'NO_AUTORIZADO_PILOTO');
 const x=req.headers['x-firebase-appcheck'];let check;
 if(typeof x==='string'&&checkFormat.test(x)&&typeof deps.verifyAppCheck==='function'){
  try{check=await deps.verifyAppCheck(x);}catch{}
 }
 if(check?.appId!==appId)return fail(403,'APP_CHECK_NO_CONFIRMADO');
 if(method==='cuentaSync'){
  if(!(req.rawBody instanceof Uint8Array)||req.rawBody.byteLength>16384)return fail(413,'LIMITE_BYTES');
  let body;try{body=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(req.rawBody));}catch{}
  // Never allow migrations or imports in the restricted rehearsal.
  if(!actions.has(body?.action))return fail(403,'OPERACION_NO_PERMITIDA_PILOTO');
 }
 return {ok:true,verifyToken:async (input,checkRevoked)=>input===token&&checkRevoked===true?user:null,
  verifyAppCheck:async input=>input===x?check:null};
}
export function aislarDbPiloto(db){
 const root=db.collection('edt_au3_pilotos').doc('ensayo-v1');
 return Object.freeze({
  collection(name){if(!names.has(name))throw Error('COLECCION_NO_PERMITIDA_PILOTO');return root.collection(name);},
  runTransaction:db.runTransaction.bind(db),getAll:db.getAll.bind(db),
 });
}

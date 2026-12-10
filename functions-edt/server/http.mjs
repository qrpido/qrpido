import {makeImporter} from './import.mjs';
import {makeLegacyReserver} from './legacy-reservation.mjs';
import {demand,EdtError} from './validate.mjs';
/** Express/Firebase HTTPS request handler. No cross-origin allowlist by default. */
export function makeHandlers(deps){
 const importPlan=makeImporter(deps),reserve=makeLegacyReserver(deps);
 const wrap=fn=>async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  try{
   demand(req.method==='POST','METODO_NO_PERMITIDO',405);
   demand(req.headers['content-type']==='application/octet-stream','TIPO_NO_PERMITIDO',415);
   const authorization=req.headers.authorization;
   demand(typeof authorization==='string'&&/^Bearer [A-Za-z0-9_.-]+$/.test(authorization),'NO_AUTENTICADO',401);
   const token=authorization.slice(7);
   const data=await fn(req,token);
   return res.status(200).json(data);
  }catch(e){
   const intended=e instanceof EdtError;
   // Storage transport errors remain ambiguous: client reconsults the same key.
   return res.status(intended?e.status:503).json({error:intended?e.code:'RESULTADO_NO_CONFIRMADO'});
  }
 };
 return {
  importarEdt:wrap((r,token)=>importPlan({token,scopeId:r.headers['x-edt-ambito'],bytes:r.rawBody,
       decision:r.headers['x-edt-decision'],originalId:r.headers['x-edt-original']})),
  reservaMigracionEdt:wrap((r,token)=>reserve({token,bytes:r.rawBody,projectId:r.headers['x-edt-proyecto'],
       confirmarFirma:r.headers['x-edt-firma']}))
 };
}

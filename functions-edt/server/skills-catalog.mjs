import {digest} from './validate.mjs';
const freeze=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(freeze);Object.freeze(x);}return x;};
const operations=['leer','reclamar','entregar','publicar','consumir'];
const supportedWidths=[320,360,372,390,412];
const n=(defaultValue,min,max)=>({type:'integer',defaultValue,min,max});
const flag=defaultValue=>({type:'boolean',defaultValue});
const fixed=defaultValue=>({type:'fixed',defaultValue});
const choice=(defaultValue,values)=>({type:'choice',defaultValue,values});
const list=(defaultValue,values)=>({type:'list',defaultValue,values});
function entry(description,instructions,check,parameters){return {version:1,description,instructions,check,parameters};}
const evidenciaV1=entry('Registrar resultados','Registrar base, entorno, versiones, esperado/real, referencias, bloqueo y responsable.','Una segunda lectura reproduce el estado y evita repetir.',{guardarEnPrivado:fixed(true),capturas:n(2,0,20)});
const evidenciaV2={version:2,description:'Registrar resultados por operación',instructions:'Distinguir preparación, ejecución, verificación y publicación. Registrar esperado, observado, referencia sin secretos, causa confirmada o desconocida, responsable y condición de reanudación. Conservar el último recibo confirmado; no inferir un acuse.',check:'Una segunda lectura diferencia revisado, ejecutado y aprobado y no repite efectos. Si hay un bloqueo, queda en el ticket y se continúa por una operación independiente autorizada.',parameters:evidenciaV1.parameters};
export const catalog=freeze({
 'visual-movil':entry('Cambio de interfaz','Comparar PNG aprobado y candidato con los mismos datos; conservar estados, funciones y foco.','Mismo ancho, teclado, barra inferior y scroll interno.',{ancho:choice(372,supportedWidths),telefono:flag(false)}),
 persistencia:entry('Guardar, migrar o sincronizar','Definir dueño, identificador, revisión y operación. Confirmar antes de retirar el origen.','Recarga, corte, reintento y conflicto conservan los datos.',{soloVista:flag(true)}),
 identidad:entry('Sesión y preferencias','Usar la identidad de EDT, separar caché por usuario y comprobar permisos en servidor.','Dos cuentas y verificación después de cerrar sesión.',{sesionVerificada:fixed(true)}),
 agente:entry('Asignación y devolución','Comprobar identidad, alcance, reserva y revisión; guardar recepción y entrega.','Reintento no duplica; revocado no reclama; solo el dueño aprueba.',{acciones:list(['leer','reclamar','entregar'],operations),maxOperaciones:n(1,0,100)}),
 presupuesto:entry('Operaciones medidas','Reservar según la política vigente del dueño y conciliar por ID.','Dos solicitudes para el último cupo: una sola comienza.',{maxOperaciones:n(0,0,100),permitirGasto:flag(false)}),
 evidencia:{...evidenciaV2,versions:{1:evidenciaV1}},
 catalogo:entry('Configurar la ficha','Fijar versiones y parámetros exactos; no actualizar una referencia existente automáticamente.','La ficha anterior sigue resolviendo su versión; entrada inválida no se ejecuta.',{versionFija:fixed(true)})
});
const own=(x,k)=>Object.hasOwn(x,k);
const plain=x=>x&&typeof x==='object'&&!Array.isArray(x);
const exact=(x,keys)=>plain(x)&&Object.keys(x).every(k=>keys.includes(k));
const invalid=code=>{throw Object.assign(new Error(code),{code});};
function validate(spec,val){
 switch(spec.type){
  case 'boolean': if(typeof val==='boolean')return val;break;
  case 'integer': if(Number.isSafeInteger(val)&&val>=spec.min&&val<=spec.max)return val;break;
  case 'fixed': if(val===spec.defaultValue)return val;break;
  case 'choice': if(spec.values.includes(val))return val;break;
  case 'list': if(Array.isArray(val)&&val.length<=spec.values.length&&new Set(val).size===val.length&&val.every(x=>spec.values.includes(x)))return [...val].sort();break;
 }
 return invalid('PARAMETRO_INCOMPATIBLE');
}
export function fijarSkills(refs=[],fromCatalog=catalog){
 if(!Array.isArray(refs)||refs.length>7)return invalid('SELECCION_INVALIDA');
 const seen=new Set();
 return refs.map(ref=>{
  if(!exact(ref,['id','version','params'])||typeof ref.id!=='string'||!Number.isSafeInteger(ref.version)||seen.has(ref.id))return invalid('SELECCION_INVALIDA');
  seen.add(ref.id);
  if(!own(fromCatalog,ref.id))return invalid('VERSION_NO_DISPONIBLE');
  const versions=fromCatalog[ref.id], def=versions.version===ref.version?versions:versions.versions?.[ref.version];
  if(!def||def.version!==ref.version)return invalid('VERSION_NO_DISPONIBLE');
  if(!exact(ref.params??{},Object.keys(def.parameters)))return invalid('PARAMETRO_INCOMPATIBLE');
  const params=Object.fromEntries(Object.entries(def.parameters).map(([k,spec])=>[k,validate(spec,own(ref.params??{},k)?ref.params[k]:spec.defaultValue)]));
  return {id:ref.id,version:ref.version,params};
 });
}
export function planSkills(refs,policy,fromCatalog=catalog){
 // policy is the current authenticated owner's policy, resolved in the execution service.
 if(!plain(policy)||!Array.isArray(policy.allowedActions)||policy.allowedActions.some(x=>!operations.includes(x))||
    !Number.isSafeInteger(policy.maxOperations)||policy.maxOperations<0||typeof policy.allowCharge!=='boolean')return invalid('POLITICA_INVALIDA');
 let allowed=[...new Set(policy.allowedActions)].sort(), maxOperations=policy.maxOperations, allowCharge=policy.allowCharge;
 const pins=fijarSkills(refs??[],fromCatalog), checks=[], instructions=[];
 for(const p of pins){
  const d=fromCatalog[p.id].version===p.version?fromCatalog[p.id]:fromCatalog[p.id].versions[p.version];
  checks.push({skill:p.id,acceptance:d.check});instructions.push({skill:p.id,text:d.instructions,params:p.params});
  if(p.id==='agente'){allowed=allowed.filter(a=>p.params.acciones.includes(a));maxOperations=Math.min(maxOperations,p.params.maxOperaciones);}
  if(p.id==='presupuesto'){maxOperations=Math.min(maxOperations,p.params.maxOperaciones);allowCharge&&=p.params.permitirGasto;}
  if(p.id==='persistencia'&&p.params.soloVista){allowed=allowed.filter(a=>a==='leer');allowCharge=false;}
 }
 allowCharge&&=maxOperations>0&&allowed.includes('consumir');
 const effective={allowedActions:allowed,maxOperations,allowCharge};
 const hash=digest(JSON.stringify({pins,instructions,checks,effective}));
 return {pins,instructions,checks,effective,hash};
}

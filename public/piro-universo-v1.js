// P4-03: contrato de datos. Importar este módulo no toca DOM, red ni almacenamiento.
export const PIEZAS_KIT_PIRO = Object.freeze(['torso_base','pelvis_pantalon','cabeza_base','boca_3_4','hoja_manos_3x2','brazo_del_sup','brazo_del_inf','brazo_tras_sup','brazo_tras_inf','pierna_del_sup','pierna_del_inf','pierna_tras_sup','pierna_tras_inf']);
export const VISTAS_GIRO_PIRO = Object.freeze(['frente','perfil','espalda_3_4','espalda']);
export const ARQUETIPOS_PIRO = Object.freeze(['estandar_bipedo','alto_estilizado','robusto_compacto','juvenil_agil']);
export const CAPAS_ESCENARIO_PIRO = Object.freeze(['fondo','medio_opcional','primer_plano_opcional']);
export const RUTAS_ARTE_PIRO = Object.freeze(['api_paga_servidor','manual_json_prompts']);
const TIPO='piro_universo_v1', SLUG=/^[a-z0-9][a-z0-9_-]{1,48}$/, HASH=/^[0-9a-f]{64}$/;
const SECRETO=/(?:\b(?:gh[pousr]_[\w-]{12,}|github_pat_[\w-]{12,}|sk[-_][\w-]{12,}|AIza[\w-]{30,}|AKIA[A-Z0-9]{16}|xox[baprs]-[\w-]{12,}|eyJ[\w-]+\.[\w-]+\.[\w-]+|Bearer\s+\S{8,})|-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(?:api[ _-]?key|access[ _-]?token|refresh[ _-]?token|token|authorization|client[ _-]?secret|password|contraseña)\s*["']?\s*[:=]\s*["']?[^\s"'<>;,]{6,})/iu;
const NOTAS=Object.freeze({
  api_paga_servidor:'La generación externa requiere autorización y credenciales gestionadas solo en el servidor.',
  manual_json_prompts:'Exporta JSON y prompts sin credenciales. Carga las piezas PNG en lienzo 1000×1600.'
});
const es=(v,re)=>typeof v==='string'&&re.test(v);
const slugSeguro=v=>es(v,SLUG)&&!SECRETO.test(v);
const texto=(v,min=1,max=Infinity)=>typeof v==='string'&&!SECRETO.test(v)&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(v)&&[...v.trim()].length>=min&&[...v].length<=max;
const llano=v=>v!==null&&typeof v==='object'&&[null,Object.prototype].includes(Object.getPrototypeOf(v));
const propio=(o,k)=>Object.getOwnPropertyDescriptor(o,k);
function forma(o,requeridos,opcionales=[]){
  return llano(o)&&Reflect.ownKeys(o).every(k=>[...requeridos,...opcionales].includes(k)&&Object.hasOwn(propio(o,k),'value'))&&requeridos.every(k=>Object.hasOwn(o,k));
}
function lista(a,min,max=Infinity){
  return Array.isArray(a)&&Object.getPrototypeOf(a)===Array.prototype&&a.length>=min&&a.length<=max&&
    Reflect.ownKeys(a).length===a.length+1&&Array.from({length:a.length},(_,i)=>propio(a,i)).every(d=>d&&Object.hasOwn(d,'value'));
}
const unica=a=>new Set(a).size===a.length;
const igual=(a,b)=>lista(a,b.length,b.length)&&b.every((x,i)=>a[i]===x);
function utc(x){
  if(!es(x,/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?Z$/))return false;
  const d=new Date(x);return Number.isFinite(d.getTime())&&d.toISOString().slice(0,19)===x.slice(0,19);
}
const prioridad=()=>({fase_rapida_kit_jugable:{vista:'3_4',piezas_obligatorias:[...PIEZAS_KIT_PIRO]},fase_secundaria_giro_360:[...VISTAS_GIRO_PIRO]});
const base=['universo_id','nombre','creado_en','estetica_global','ruta_generacion_arte','escenarios','personajes'];
const esc=['escenario_id','nombre','contexto_narrativo','iluminacion','capas_requeridas','estado_montaje','fondo_sha256'];
const per=['personaje_id','nombre','rol_narrativo','contexto_personalidad','proporcion_arquetipo','vestuario_clave','prioridad_montaje','estado_montaje'];
function errorEsquema(u,entrada){
  if(!forma(u,entrada?base:[...base,'protocol','tipo','sha256_canonico'],entrada?['protocol','tipo']:[]))return 'campos_universo';
  if((Object.hasOwn(u,'protocol')&&u.protocol!=='EDT/1')||(Object.hasOwn(u,'tipo')&&u.tipo!==TIPO)||
    (!entrada&&!es(u.sha256_canonico,HASH))||!slugSeguro(u.universo_id)||!texto(u.nombre,2,80)||!utc(u.creado_en))return 'cabecera';
  const e=u.estetica_global,r=u.ruta_generacion_arte;
  if(!forma(e,['estilo_visual','paleta_hex','formato_salida','iluminacion_base'])||!texto(e.estilo_visual)||
    !texto(e.iluminacion_base)||!lista(e.paleta_hex,3,6)||!e.paleta_hex.every(x=>es(x,/^#[0-9A-Fa-f]{6}$/))||
    !forma(e.formato_salida,['relacion','fps'])||!['9:16','16:9','1:1'].includes(e.formato_salida.relacion)||
    ![24,30].includes(e.formato_salida.fps))return 'estetica';
  if(!forma(r,entrada?['modo']:['modo','nota_seguridad'],entrada?['nota_seguridad']:[])||!RUTAS_ARTE_PIRO.includes(r.modo)||
    (Object.hasOwn(r,'nota_seguridad')&&!texto(r.nota_seguridad)))return 'ruta_arte';
  if(!lista(u.escenarios,5)||!u.escenarios.every(s=>
    forma(s,entrada?esc.slice(0,4):esc,entrada?esc.slice(4):[])&&slugSeguro(s.escenario_id)&&texto(s.nombre,2,60)&&
    texto(s.contexto_narrativo,10,300)&&texto(s.iluminacion)&&
    (!Object.hasOwn(s,'capas_requeridas')||(lista(s.capas_requeridas,1,3)&&s.capas_requeridas[0]==='fondo'&&
    unica(s.capas_requeridas)&&s.capas_requeridas.every(v=>CAPAS_ESCENARIO_PIRO.includes(v))))&&
    (!Object.hasOwn(s,'estado_montaje')||['pendiente','generando','listo'].includes(s.estado_montaje))&&
    (!Object.hasOwn(s,'fondo_sha256')||s.fondo_sha256===null||es(s.fondo_sha256,HASH)))||
    !unica(u.escenarios.map(s=>s.escenario_id)))return 'escenarios';
  if(!lista(u.personajes,3)||!u.personajes.every(p=>{
    if(!forma(p,entrada?per.slice(0,6):per,entrada?['accesorio_principal',...per.slice(6)]:['accesorio_principal'])||
      !slugSeguro(p.personaje_id)||!texto(p.nombre,2,60)||!texto(p.rol_narrativo,3,80)||
      !texto(p.contexto_personalidad,10,300)||!ARQUETIPOS_PIRO.includes(p.proporcion_arquetipo)||
      !texto(p.vestuario_clave,5,200)||(Object.hasOwn(p,'accesorio_principal')&&!texto(p.accesorio_principal))||
      (Object.hasOwn(p,'estado_montaje')&&!['pendiente','kit_3_4_listo','completo_5_vistas'].includes(p.estado_montaje)))return false;
    if(entrada&&!Object.hasOwn(p,'prioridad_montaje'))return true;
    const m=p.prioridad_montaje;
    return forma(m,['fase_rapida_kit_jugable','fase_secundaria_giro_360'])&&
      forma(m.fase_rapida_kit_jugable,['vista','piezas_obligatorias'])&&m.fase_rapida_kit_jugable.vista==='3_4'&&
      igual(m.fase_rapida_kit_jugable.piezas_obligatorias,PIEZAS_KIT_PIRO)&&igual(m.fase_secundaria_giro_360,VISTAS_GIRO_PIRO);
  })||!unica(u.personajes.map(p=>p.personaje_id)))return 'personajes';
  return null;
}
function serial(v){
  if(Array.isArray(v))return '['+v.map(serial).join(',')+']';
  if(llano(v))return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+serial(v[k])).join(',')+'}';
  return JSON.stringify(v);
}
async function huella(u){
  const {sha256_canonico:omit,...contenido}=u;
  if(!globalThis.crypto?.subtle)throw new Error('sha256_no_disponible');
  const digest=await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(serial(contenido)));
  return [...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('');
}
export async function validarUniversoV1Piro(u){
  const error=errorEsquema(u,false);
  if(error)return {ok:false,error};
  const esperado=u.sha256_canonico;
  return await huella(u)===esperado?{ok:true}:{ok:false,error:'sha256_canonico'};
}
export async function construirUniversoV1Piro(entrada){
  const error=errorEsquema(entrada,true);
  if(error)throw new TypeError(error);
  const u=JSON.parse(serial(entrada));
  u.protocol='EDT/1'; u.tipo=TIPO;
  u.ruta_generacion_arte.nota_seguridad??=NOTAS[u.ruta_generacion_arte.modo];
  u.escenarios=u.escenarios.map(s=>({capas_requeridas:['fondo'],estado_montaje:'pendiente',fondo_sha256:null,...s}));
  u.personajes=u.personajes.map(p=>({estado_montaje:'pendiente',prioridad_montaje:prioridad(),...p}));
  u.sha256_canonico=await huella(u);
  return u;
}
async function verificado(u){
  const error=errorEsquema(u,false);
  if(error)throw new TypeError(error);
  const copia=JSON.parse(serial(u));
  if(!(await validarUniversoV1Piro(copia)).ok)throw new TypeError('sha256_canonico');
  return copia;
}
const criteriosVista=()=>['PNG RGBA de 1000 × 1600 con las 13 piezas obligatorias y sin fondo.', 'Calibrar las 6 estaciones de PIRO; verificar anclas, uniones y capas.', 'Calcular y contrastar SHA-256 sobre bytes reales de cada PNG.', 'Aprobar Ticket B únicamente con deriva medida de 0 px.'];
export async function generarPlanMontajeUniversoEdtPiro(universo){
  const u=await verificado(universo);
  if(u.escenarios.length+u.personajes.length*5>100)throw new RangeError('plan_excede_100_tickets');
  const tickets=[];
  const agregar=(id,title,goal,mission,criteria,deps=[])=>tickets.push({id,title,goal,mission,criteria,deps});
  const e=u.estetica_global;
  const guia=['Estilo: '+e.estilo_visual,'Paleta: '+e.paleta_hex.join(', '),'Luz base: '+e.iluminacion_base,'Salida: '+e.formato_salida.relacion+' a '+e.formato_salida.fps+' fps','Ruta: '+u.ruta_generacion_arte.modo].join('\n');
  const ficha=p=>[p.rol_narrativo,p.contexto_personalidad,'Arquetipo: '+p.proporcion_arquetipo,'Vestuario: '+p.vestuario_clave,p.accesorio_principal?'Accesorio: '+p.accesorio_principal:''].filter(Boolean).join('\n');
  const ola1='Ola 1: Kit Jugable 3/4 (objetivo <10 min)',ola2='Ola 2: Giro 360° en segundo plano';
  for(const s of u.escenarios)agregar('esc.'+s.escenario_id,'Fondo: '+s.nombre,
    [s.contexto_narrativo,'Iluminación: '+s.iluminacion,'Capas: '+s.capas_requeridas.join(', '),guia].join('\n'),
    ola1,['Entregar el fondo PNG y las capas seleccionadas; contrastar su SHA-256 sobre bytes reales.']);
  for(const p of u.personajes)agregar('kit.'+p.personaje_id,'Kit 3/4: '+p.nombre,
    ['Montar la vista 3_4 de '+p.nombre,'Piezas: '+PIEZAS_KIT_PIRO.join(', '),ficha(p),guia].join('\n'),ola1,criteriosVista());
  for(const p of u.personajes)for(const vista of VISTAS_GIRO_PIRO)agregar('giro.'+p.personaje_id+'.'+vista,
    p.nombre+' · '+vista,'Completar '+vista+' conservando la calibración del Kit 3/4 sin bloquear el uso de Ola 1.\n'+ficha(p)+'\n'+guia,
    ola2,criteriosVista(),['kit.'+p.personaje_id]);
  return {protocol:'EDT/1',type:'plan',name:u.nombre,
    goal:'Montar el universo '+u.universo_id+' en dos olas: kit jugable y giro 360°.',tickets};
}
export async function generarPaqueteManualPromptsUniversoPiro(universo){
  const u=await verificado(universo);
  if(u.ruta_generacion_arte.modo!=='manual_json_prompts')throw new TypeError('ruta_no_manual');
  const e=u.estetica_global;
  const comun={estilo:e.estilo_visual,paleta_hex:e.paleta_hex,iluminacion_base:e.iluminacion_base};
  return {universo_id:u.universo_id,sha256_canonico:u.sha256_canonico,modo:'manual_json_prompts',
    personajes:u.personajes.flatMap(p=>['3_4',...VISTAS_GIRO_PIRO].map(vista=>({
      personaje_id:p.personaje_id,vista,lienzo:{ancho:1000,alto:1600,formato:'PNG',alpha:true},
      piezas:PIEZAS_KIT_PIRO.map(slot=>({slot,prompt:[
        'Genera solo la pieza '+slot+' de '+p.nombre+' para la vista '+vista+'.',
        'Personaje: '+p.rol_narrativo+'; '+p.contexto_personalidad+'. Arquetipo '+p.proporcion_arquetipo+'.',
        'Vestuario: '+p.vestuario_clave+'.'+(p.accesorio_principal?' Accesorio: '+p.accesorio_principal+'.':''),
        'Estilo: '+comun.estilo+'; paleta '+comun.paleta_hex.join(', ')+'; luz '+comun.iluminacion_base+'.',
        'PNG RGBA 1000×1600, fondo transparente, conserva escala y pivotes del molde, sin texto ni guías.'
      ].join(' ')}))
    }))),
    escenarios:u.escenarios.map(s=>({escenario_id:s.escenario_id,formato:'PNG',formato_salida:e.formato_salida.relacion,
      capas:s.capas_requeridas.map(capa=>({capa,prompt:'Pinta solo '+capa+' para '+s.nombre+'. '+s.contexto_narrativo+
        ' Estética: '+comun.estilo+'; paleta '+comun.paleta_hex.join(', ')+'; luz '+s.iluminacion+
        '. PNG '+e.formato_salida.relacion+'; sin personajes ni texto. '+(capa==='fondo'?'Fondo completo.':'Con transparencia en la zona libre.') }))}))
  };
}


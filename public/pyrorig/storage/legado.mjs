import {obra} from '../core/obras.mjs';
import {nuevo,fichaValida} from '../factory/personajes.mjs';

const RE_HOCICO=/(perro|canin|dalmat|collie|lobo|zorro|gato|animal|caballo|hocico|antropomorf|dog|wolf|fox|cat|muzzle|snout|buho|búho|osa|oso)/i;

export function esLegadoPiro(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return false;
  if(raw.formato==='PYRORIG/obra/1')return false;
  if(raw.tipo==='piro_plantilla_encuesta_personaje_v1'||raw.tipo==='piro_encuesta_arquitecto_v2')return true;
  if(raw.tipo_doc==='biblioteca'&&Array.isArray(raw.personajes))return true;
  if(Array.isArray(raw.personajes)&&raw.personajes.length>0)return true;
  if(raw.encuesta_60_campos||raw.encuesta_v2||raw.blueprint_v2)return true;
  return false;
}

function mapearPersonajeLegado(p,idx){
  const enc=p?.encuesta_60_campos||p?.encuesta_v2||p||{};
  const nombre=String(p?.nombre||enc.nombre_personaje||('Personaje '+(idx+1))).trim().slice(0,80)||('Personaje '+(idx+1));
  const partes=[
    enc.especie,enc.subespecie_raza||p?.raza,enc.contextura||p?.contextura,
    enc.tono_piel_pelaje,enc.patron_manchas||p?.pelaje,enc.forma_rostro,
    enc.prenda_superior||p?.vestuario,enc.personalidad_3_rasgos||p?.personalidad
  ].map(x=>String(x||'').trim()).filter(Boolean);
  const rasgos=partes.join(' · ').slice(0,800);
  const esHoc=p?.modo_boca==='hocico'||p?.blueprint_v2?.reglas_rig?.modo_boca==='hocico'||RE_HOCICO.test(rasgos);
  return {...nuevo(),nombre,rasgos,boca:esHoc?'hocico':'plana',vistas:[]};
}

export function importarLegadoPiro(raw){
  const listaRaw=Array.isArray(raw.personajes)?raw.personajes:[raw];
  const elenco=fichaValida(listaRaw.slice(0,100).map(mapearPersonajeLegado));
  const nomObra=String(
    raw?.meta_proyecto?.nombre||raw?.proyecto||raw?.nombre||
    (elenco.length===1?elenco[0].nombre:'Biblioteca PIRO importada')
  ).trim().slice(0,100)||'Biblioteca PIRO';
  const resumen='Importado desde PIRO Studio clásico ('+elenco.length+' personaje(s)): '+elenco.map(x=>x.nombre).join(', ');
  return {...obra(nomObra,resumen.slice(0,150000)),elenco,escenas:[]};
}

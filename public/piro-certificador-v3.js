/**
 * PIRO-CERTIFICADOR V3 · Contrato 360° x 6 Estaciones, Auditoria de Cabeza 1:1,
 * Aprobaciones vinculadas a SHA granular, Audio Patron $0 y Perfil Vocal por Personaje.
 */

export const PIRO_V3_MOTOR_VERSION = 'v3.5-372';

export const PROPS_PATRON_V3 = {
  microfono: { id: 'microfono', nom: 'Micrófono', poseMano: 'agarre_cilindro', orden: 'sandwich', rotBrazo: -16, rotAntebrazo: -68, dx: 0, dy: 0, rot: 0, escala: 1.0 },
  megafono: { id: 'megafono', nom: 'Megáfono', poseMano: 'agarre_cilindro', orden: 'sandwich', rotBrazo: -24, rotAntebrazo: -82, dx: 6, dy: -4, rot: -12, escala: 1.15 },
  manguera: { id: 'manguera', nom: 'Manguera', poseMano: 'halar_gancho', orden: 'sandwich', rotBrazo: 8, rotAntebrazo: -48, dx: 0, dy: 6, rot: 22, escala: 1.0 },
  telefono: { id: 'telefono', nom: 'Teléfono', poseMano: 'pinza_celular', orden: 'sandwich', rotBrazo: -20, rotAntebrazo: -76, dx: 4, dy: -2, rot: -8, escala: 0.92 }
};

export const VISTAS_360_V3 = [
  { id: 'frente', nom: '0° Frente', angulo: 'frente', cabeza: 'cabeza_frente', cuerpo: 'cuerpo_frente', torso: 'torso_frente', maestra: 'maestro_frente', tieneCara: true },
  { id: '3_4', nom: '45° 3/4', angulo: '3_4_der', cabeza: 'cabeza_base', cuerpo: 'cuerpo_base', torso: 'torso_base', maestra: 'maestro_cuerpo', tieneCara: true },
  { id: 'perfil', nom: '90° Perfil', angulo: 'perfil_der', cabeza: 'cabeza_perfil', cuerpo: 'cuerpo_perfil', torso: 'torso_perfil', maestra: 'maestro_perfil', tieneCara: true },
  { id: 'espalda_3_4', nom: '135° Esp 3/4', angulo: 'espalda_3_4_der', cabeza: 'cabeza_espalda_3_4', cuerpo: 'cuerpo_espalda_3_4', torso: 'torso_espalda_3_4', maestra: 'maestro_espalda_3_4', tieneCara: false },
  { id: 'espalda', nom: '180° Espalda', angulo: 'espalda', cabeza: 'cabeza_espalda', cuerpo: 'cuerpo_espalda', torso: 'torso_espalda', maestra: 'maestro_espalda', tieneCara: false }
];

export const ESTACIONES_V3 = [
  { id: 'base', num: 1, nom: '1. Base 360°', requiereCara: false, desc: 'Maestra 1000x1600, molde sellado y piezas base obligatorias sin atajos.' },
  { id: 'brazos_dojo', num: 2, nom: '2. Brazos Dojo', requiereCara: false, desc: 'Artes marciales (guardia, jab 178°, gancho 132°, bloqueo alto y cruce).' },
  { id: 'piernas_rom', num: 3, nom: '3. Piernas ROM', requiereCara: false, desc: 'Correr, cuclillas, saltar y sentarse con suelo Z=0 y rodillas limpias.' },
  { id: 'manos_5d', num: 4, nom: '4. Manos 5D', requiereCara: false, desc: 'Paleta explicita (base/palma/dorso), escala y agarre cilindrico de prop.' },
  { id: 'rostro_miradas', num: 5, nom: '5. Rostro/Ojos', requiereCara: true, desc: 'Prueba Solo Cabeza limpia, 8 miradas, parpadeo y expresiones.' },
  { id: 'bocas_escena', num: 6, nom: '6. Bocas/Voz/Escena', requiereCara: true, desc: 'Cerrada/AA/OH en 2 fondos, perfil vocal, escena mesa y microfono.' }
];

export const ARQUETIPOS_VOCALES_V3 = {
  presentador_sereno: {
    nombre: 'Presentador Sereno',
    lipsync: { adelanto_ms: 45, hold_min_ms: 120, umbral_abrir: 0.14, umbral_cerrar: 0.085, corte_grave_hz: 520, corte_agudo_hz: 1800 },
    ritmo_actuacion: { cadencia_gesto_seg: 3.4, duracion_transicion_ms: 360, anticipacion_ms: 105, amplitud_cabeza: 0.85, amplitud_brazos: 0.80, parpadeo_seg: 3.7 }
  },
  reportera_agil: {
    nombre: 'Reportera Agil',
    lipsync: { adelanto_ms: 45, hold_min_ms: 105, umbral_abrir: 0.13, umbral_cerrar: 0.08, corte_grave_hz: 580, corte_agudo_hz: 1950 },
    ritmo_actuacion: { cadencia_gesto_seg: 2.6, duracion_transicion_ms: 310, anticipacion_ms: 95, amplitud_cabeza: 1.0, amplitud_brazos: 1.0, parpadeo_seg: 3.3 }
  },
  anciano_pausado: {
    nombre: 'Anciano Pausado',
    lipsync: { adelanto_ms: 55, hold_min_ms: 175, umbral_abrir: 0.15, umbral_cerrar: 0.095, corte_grave_hz: 440, corte_agudo_hz: 1650 },
    ritmo_actuacion: { cadencia_gesto_seg: 5.0, duracion_transicion_ms: 540, anticipacion_ms: 145, amplitud_cabeza: 0.65, amplitud_brazos: 0.58, parpadeo_seg: 4.8 }
  },
  joven_comedia: {
    nombre: 'Joven / Comedia',
    lipsync: { adelanto_ms: 40, hold_min_ms: 90, umbral_abrir: 0.125, umbral_cerrar: 0.075, corte_grave_hz: 560, corte_agudo_hz: 2050 },
    ritmo_actuacion: { cadencia_gesto_seg: 2.0, duracion_transicion_ms: 250, anticipacion_ms: 85, amplitud_cabeza: 1.18, amplitud_brazos: 1.15, parpadeo_seg: 3.0 }
  }
};

export function normalizarPerfilVocalV3(personaje) {
  const raw = (personaje && personaje.perfil_vocal && typeof personaje.perfil_vocal === 'object') ? personaje.perfil_vocal : {};
  const arqKey = ARQUETIPOS_VOCALES_V3[raw.arquetipo] ? raw.arquetipo : 'presentador_sereno';
  const base = ARQUETIPOS_VOCALES_V3[arqKey];
  const lsIn = (raw.lipsync && typeof raw.lipsync === 'object') ? raw.lipsync : {};
  const rtIn = (raw.ritmo_actuacion && typeof raw.ritmo_actuacion === 'object') ? raw.ritmo_actuacion : {};
  const cvIn = (raw.calibracion_vistas && typeof raw.calibracion_vistas === 'object') ? raw.calibracion_vistas : {};
  const normV = function(v) {
    const o = (v && typeof v === 'object') ? v : {};
    return {
      dx: Number.isFinite(Number(o.dx)) ? Number(o.dx) : 0,
      dy: Number.isFinite(Number(o.dy)) ? Number(o.dy) : 0,
      escala_boca: (Number(o.escala_boca) > 0.4 && Number(o.escala_boca) < 2.2) ? Number(o.escala_boca) : 1
    };
  };
  const clamp = function(val, mn, mx, def) {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(mn, Math.min(mx, n)) : def;
  };
  return {
    version: 1,
    arquetipo: arqKey,
    lipsync: {
      adelanto_ms: clamp(lsIn.adelanto_ms, -120, 140, base.lipsync.adelanto_ms),
      hold_min_ms: clamp(lsIn.hold_min_ms, 60, 260, base.lipsync.hold_min_ms),
      umbral_abrir: clamp(lsIn.umbral_abrir, 0.05, 0.45, base.lipsync.umbral_abrir),
      umbral_cerrar: clamp(lsIn.umbral_cerrar, 0.03, 0.35, base.lipsync.umbral_cerrar),
      corte_grave_hz: clamp(lsIn.corte_grave_hz, 280, 900, base.lipsync.corte_grave_hz),
      corte_agudo_hz: clamp(lsIn.corte_agudo_hz, 1200, 3200, base.lipsync.corte_agudo_hz)
    },
    ritmo_actuacion: {
      cadencia_gesto_seg: clamp(rtIn.cadencia_gesto_seg, 1.4, 7.5, base.ritmo_actuacion.cadencia_gesto_seg),
      duracion_transicion_ms: clamp(rtIn.duracion_transicion_ms, 160, 800, base.ritmo_actuacion.duracion_transicion_ms),
      anticipacion_ms: clamp(rtIn.anticipacion_ms, 40, 240, base.ritmo_actuacion.anticipacion_ms),
      amplitud_cabeza: clamp(rtIn.amplitud_cabeza, 0.2, 1.6, base.ritmo_actuacion.amplitud_cabeza),
      amplitud_brazos: clamp(rtIn.amplitud_brazos, 0.2, 1.6, base.ritmo_actuacion.amplitud_brazos),
      parpadeo_seg: clamp(rtIn.parpadeo_seg, 2.0, 6.5, base.ritmo_actuacion.parpadeo_seg)
    },
        calibracion_vistas: {
      frente: normV(cvIn.frente),
      '3_4': normV(cvIn['3_4']),
      perfil: normV(cvIn.perfil)
    }
  };
}

export function normalizarEstiloOjosV3(personaje) {
  const raw = (personaje && personaje.estilo_ojos && typeof personaje.estilo_ojos === 'object') ? personaje.estilo_ojos : {};
  const clamp = function(val, mn, mx, def) {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(mn, Math.min(mx, n)) : def;
  };
  const colRaw = String(raw.color_iris || '').trim();
  return {
    iris_ratio: clamp(raw.iris_ratio, 0.34, 0.72, 0.52),
    pupila_ratio: clamp(raw.pupila_ratio, 0.50, 0.92, 0.78),
    parpado_caida: clamp(raw.parpado_caida, 0.0, 0.55, 0.22),
    parpado_sombra: clamp(raw.parpado_sombra, 0.0, 0.45, 0.18),
    offset_y: clamp(raw.offset_y, -0.25, 0.25, -0.06),
        color_iris: /^#[0-9a-fA-F]{3,6}$/.test(colRaw) ? colRaw.toLowerCase() : ''
  };
}

export function normalizarCalibracionRomV3(personaje, vistaId) {
  const v = obtenerVistaDefV3(vistaId).id;
  const all = (personaje && personaje.calibracion_rom && typeof personaje.calibracion_rom === 'object') ? personaje.calibracion_rom : {};
  const raw = (all[v] && typeof all[v] === 'object') ? all[v] : {};
  const clamp = function(val, mn, mx, def) { const n = Number(val); return Number.isFinite(n) ? Math.max(mn, Math.min(mx, n)) : def; };
  return {
    joint_rad_codo: clamp(raw.joint_rad_codo, 16, 78, 36),
    joint_rad_rodilla: clamp(raw.joint_rad_rodilla, 18, 86, 40),
    pelvis_rx: clamp(raw.pelvis_rx, 24, 120, 56),
    pelvis_ry: clamp(raw.pelvis_ry, 24, 96, 42),
    pelvis_dy: clamp(raw.pelvis_dy, -30, 40, -2)
  };
}

export function normalizarAcoplePropV3(personaje, propId) {
  const pid = String(propId || '').trim();
  const base = PROPS_PATRON_V3[pid] || { id: pid || 'libre', nom: pid || 'Accesorio', poseMano: 'agarre_cilindro', orden: 'sandwich', rotBrazo: -16, rotAntebrazo: -64, dx: 0, dy: 0, rot: 0, escala: 1.0 };
  const map = (personaje && personaje.acoples_props && typeof personaje.acoples_props === 'object') ? personaje.acoples_props : {};
  const raw = (pid && map[pid] && typeof map[pid] === 'object') ? map[pid] : {};
  const clamp = function(val, mn, mx, def) { const n = Number(val); return Number.isFinite(n) ? Math.max(mn, Math.min(mx, n)) : def; };
  const orden = (raw.orden === 'frente' || raw.orden === 'detras' || raw.orden === 'sandwich') ? raw.orden : (base.orden || 'sandwich');
  const anclaje = raw.anclaje === 'mano_tras' ? 'mano_tras' : 'mano_del';
  return {
    id: pid || base.id,
    anclaje: anclaje,
    orden: orden,
    poseMano: String(raw.poseMano || base.poseMano || 'agarre_cilindro'),
    orient: (raw.orient === 'palma' || raw.orient === 'dorso' || raw.orient === 'canto') ? raw.orient : '',
    dx: clamp(raw.dx, -80, 80, base.dx || 0),
    dy: clamp(raw.dy, -80, 80, base.dy || 0),
    rot: clamp(raw.rot, -180, 180, base.rot || 0),
    escala: clamp(raw.escala, 0.35, 2.2, base.escala || 1.0),
    rotBrazo: clamp(raw.rotBrazo, -160, 120, base.rotBrazo || -16),
    rotAntebrazo: clamp(raw.rotAntebrazo, -150, 90, base.rotAntebrazo || -64)
  };
}

export function obtenerVistaDefV3(vistaId) {
  const s = String(vistaId || '3_4').toLowerCase();
  return VISTAS_360_V3.find(function(v) { return v.id === s; }) || VISTAS_360_V3[1];
}

export function obtenerSlotsEstacionVistaV3(vistaId, estacionId) {
  const v = obtenerVistaDefV3(vistaId);
  const prefO = v.id === '3_4' ? 'ojos_' : ('ojos_' + v.id + '_');
  const prefC = v.id === '3_4' ? 'cejas_' : ('cejas_' + v.id + '_');
  const prefB = v.id === '3_4' ? 'boca_' : ('boca_' + v.id + '_');
  if (estacionId === 'base') return [v.maestra, v.cuerpo, v.cabeza];
  if (estacionId === 'brazos_dojo') return ['brazo_del_sup', 'brazo_del_ant', 'brazo_tras_sup', 'brazo_tras_ant'];
  if (estacionId === 'piernas_rom') return [v.torso, 'pierna_del_sup', 'pierna_del_inf', 'pierna_tras_sup', 'pierna_tras_inf'];
  if (estacionId === 'manos_5d') return ['brazo_del_ant', 'brazo_tras_ant'];
  if (estacionId === 'rostro_miradas') return v.tieneCara ? [v.cabeza, prefO + 'neutro', prefO + 'cerrados', prefC + 'neutro'] : [];
  if (estacionId === 'bocas_escena') return v.tieneCara ? [v.cabeza, prefB + 'cerrada', prefB + 'aa', prefB + 'oh'] : [];
  return [];
}

function hashCortoObjV3(obj) {
  const s = JSON.stringify(obj || {});
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function shaNormalizadoV3(s) {
  const h = String(s || '').trim().toLowerCase();
  return /^[a-f0-9]{64}$/.test(h) ? h : '';
}

function firmaPiezaV3(pzs, slotKey, estricto) {
  const pz = pzs && pzs[slotKey];
  if (!pz || !pz.url) return '';
    if (estricto) return shaNormalizadoV3(pz.sha256);
  if (pz.sha256 && String(pz.sha256).trim().length >= 8) return String(pz.sha256).trim().toLowerCase();
  return 'url_' + hashCortoObjV3(String(pz.url) + '|' + (pz.assetRevision || pz.updatedAt || 0));
}

function normSlugV3(s) {
  return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

function esSlotMaestraValidoParaVistaV3(slot, v) {
  const s = normSlugV3(slot);
  if (s === normSlugV3(v.maestra)) return true;
  if (!/^(maestro|maestra|calco)_/.test(s)) return false;
  if (v.id === '3_4') return !/(frente|perfil|espalda)/.test(s);
  if (v.id === 'espalda') return s.includes('espalda') && !s.includes('espalda_3_4');
  return s.includes(v.id);
}

function resolverMaestraYSelloV3(p, v, pzs, estrictoVista, esV3) {
  const ctx = p._contexto_v3 || {};
  const pose = normSlugV3(ctx.pose || 'pose_a');
  const enc = normSlugV3(ctx.encuadre || 'cuerpo_entero');
  const proy = normSlugV3(ctx.proyecto);
  const lote = normSlugV3(ctx.lote);
  const matches = [];
  for (const m of Object.values(estrictoVista || {})) {
    if (!m || m.vista !== v.id || !m.aprobado_en || !m.zonas || !Object.keys(m.zonas).length) continue;
    if (String(m.personaje_id || '') !== String(p.id || '')) continue;
    if (normSlugV3(m.pose) !== pose || normSlugV3(m.encuadre) !== enc) continue;
    if ((proy && proy !== normSlugV3(m.proyecto_id)) || (lote && lote !== normSlugV3(m.lote_id))) continue;
    const ref = String(m.ref_slot || '').trim(), sha = shaNormalizadoV3(m.hash_imagen);
    if (!sha || !esSlotMaestraValidoParaVistaV3(ref,v)) continue;
    const slot = Array.from(new Set([ref,v.maestra])).find(function(k) {
      const z=pzs[k];
      if (!z || !z.url || firmaPiezaV3(pzs,k,esV3)!==sha) return false;
      const meta=z.contexto_molde_v3 || {};
      const fields=[[meta.proyecto,m.proyecto_id],[meta.lote || z.lote_id,m.lote_id],[meta.vista,m.vista],[meta.pose,m.pose],[meta.encuadre,m.encuadre]];
      return fields.every(function(x){return !x[0] || normSlugV3(x[0])===normSlugV3(x[1]);}) &&
        (!meta.molde || meta.molde===m.molde_id);
    });
    if (slot) matches.push({slot:slot,sha:sha,molde:m});
  }
  if (matches.length === 1) return matches[0];
  if (matches.length > 1) return Object.assign({},matches[0],{molde:null});
  const names=['maestro_'+v.id+'_'+pose+'_'+enc, v.maestra];
  if (!esV3) names.push(v.cuerpo);
  for (const slot of names) {
    const z=pzs[slot];
    if (!z || !z.url) continue;
    const m=z.contexto_molde_v3 || {};
    const fields=[[m.vista,v.id],[m.pose,pose],[m.encuadre,enc],[m.proyecto,proy],[m.lote || z.lote_id,lote]];
    if (fields.some(function(x){return x[0] && x[1] && normSlugV3(x[0])!==x[1];})) continue;
    const sha=firmaPiezaV3(pzs,slot,esV3);
    if (sha) return {slot:slot,sha:sha,molde:null};
  }
  return {slot:'',sha:'',molde:null};
}

export function obtenerChecksRequeridosEstacionV3(e) {
  return ({brazos_dojo:['dojo_ok'],piernas_rom:['piernas_ok'],manos_5d:['manos_agarre'],rostro_miradas:['solo_cab'],bocas_escena:['dos_fondos','escenas_reales']})[e] || [];
}
export function esPersonajeHocicoV3(p) {
  if (p?.modo_boca === 'calcomania') return false;
  if (p?.modo_boca === 'hocico') return true;
  const e=p?.encuesta_v2 || {};
  return /perro|canin|dalmat|collie|lobo|zorro|gato|animal|caballo|hocico|antropomorf|dog|wolf|fox|cat|muzzle|snout/i.test([e.especie,e.subespecie_raza,e.forma_rostro,p?.raza,p?.pelaje].join(' '));
}
function cajaValidaV3(c) {
  return c && [c.x,c.y,c.w,c.h].every(Number.isFinite) && c.x>=0 && c.y>=0 && c.w>=10 && c.h>=8 && c.x+c.w<=1000 && c.y+c.h<=1600;
}
export function evaluarGeometriaEstacionV3(p,vista,e,m,pzs=p?.piezas||{}) {
  const v=obtenerVistaDefV3(vista), zs=m?.zonas||{}, ps=m?.pivotes||{}, falt=[];
  if (!m) return {ok:false,faltantes:['molde_estricto']};
  const box=(...ks)=>ks.forEach(k=>{if(!cajaValidaV3(zs[k]?.caja))falt.push('caja:'+k);});
  const pts=(...ks)=>ks.forEach(k=>{
    const pt=ps[k] || (k==='cuello' ? m.cuello : null);
    const x=Array.isArray(pt)?pt[0]:pt?.x,y=Array.isArray(pt)?pt[1]:pt?.y;
    if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||x>=1000||y<0||y>=1600)falt.push('pivote:'+k);
  });
  if(e==='base'){box('cuerpo','cabeza');pts('cuello');}
  if(e==='brazos_dojo'){pts('hombro_delantero','codo_delantero','mano_delantera');if(v.id!=='perfil')pts('hombro_trasero','codo_trasero','mano_trasera');}
  if(e==='piernas_rom'){pts('cadera_delantera','rodilla_delantera','tobillo_delantero');if(v.id!=='perfil')pts('cadera_trasera','rodilla_trasera','tobillo_trasero');}
  if(e==='manos_5d'){pts('mano_delantera');if(v.id!=='perfil')pts('mano_trasera');}
  if(v.tieneCara && e==='rostro_miradas'){
    box('ojos','cejas');
    const k=v.id==='3_4'?'ojos_neutro':'ojos_'+v.id+'_neutro', o=pzs[k];
    if(o?.pupila_dinamica!==true || !Array.isArray(o?.escleroticas) || !o.escleroticas.length || !o.escleroticas.every(q=>[q?.cx,q?.cy,q?.rx,q?.ry].every(Number.isFinite)&&q.rx>0&&q.ry>0&&q.cx-q.rx>=0&&q.cy-q.ry>=0&&q.cx+q.rx<=1000&&q.cy+q.ry<=1600) || !firmaPiezaV3(pzs,k,true) || shaNormalizadoV3(o.escleroticas_sha)!==firmaPiezaV3(pzs,k,true)) falt.push('pupila_dinamica:'+k);
  }
  if(v.tieneCara && e==='bocas_escena')box('boca');
  if(v.tieneCara && esPersonajeHocicoV3(p)){
    if(['base','rostro_miradas','bocas_escena'].includes(e)) box('trufa_fija');
    if(e==='base'||e==='bocas_escena'){
      box('mandibula_mascara');
      const a=zs.trufa_fija?.caja,b=zs.mandibula_mascara?.caja;
      if(cajaValidaV3(a)&&cajaValidaV3(b)&&a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h)falt.push('mandibula_invade_trufa');
    }
  }
  return {ok:!falt.length,faltantes:falt};
}
function pruebaV3Faltantes(v,e,f,ch,a) {
  const fallos=[];
  if(f.geometria_faltantes.length) fallos.push('Falta geometría: '+f.geometria_faltantes.join(', '));
  const checks=obtenerChecksRequeridosEstacionV3(e).filter(k=>ch?.[k]!==true);
  if(checks.length)fallos.push('Faltan confirmaciones visuales: '+checks.join(', '));
  if(v.tieneCara && (e==='rostro_miradas' || e==='bocas_escena')){
    const h=a?.shas_auditados, keys=f.slots_auditoria;
    if(a?.estadoAuto!=='aprobado'||a?.okAuto!==true||!Array.isArray(a.bloqueos)||a.bloqueos.length||!Array.isArray(a.noVerificables)||a.noVerificables.length)fallos.push('Auditoría 1:1 no aprobada');
    else if(!h||!f.cabeza_sha||h.maestra_sha!==f.maestra_sha||h.cabeza_sha!==f.cabeza_sha||h.molde_sha!==f.molde_sha||
      keys.some(k=>!f.piezas_sha[k]||h.piezas_sha?.[k]!==f.piezas_sha[k]))fallos.push('Falta evidencia 1:1 con los SHA actuales');
  }
  return fallos;
}

export function calcularFirmasEstacionV3(personaje, vistaId, estacionId) {
  const p = personaje || {};
  const pzs = p.piezas || {};
  const v = obtenerVistaDefV3(vistaId);
  const slots = obtenerSlotsEstacionVistaV3(v.id, estacionId);
    const esV3 = p.rig_estandar === 'v3';
  let rawPiv = null;
  if (p.pivotes && typeof p.pivotes === 'object') rawPiv = p.pivotes;
  else if (p.pivotes_json) { try { rawPiv = JSON.parse(p.pivotes_json); } catch (eP) { rawPiv = null; } }
  const moldeVista = rawPiv && rawPiv._moldes ? (rawPiv._moldes[v.cabeza] || null) : null;
  const estrictoVista = rawPiv && rawPiv._moldes_estrictos ? Object.keys(rawPiv._moldes_estrictos).filter(function(k) { return k.indexOf(v.id + '|') === 0; }).reduce(function(acc, k) { acc[k] = rawPiv._moldes_estrictos[k]; return acc; }, {}) : null;
  const pivBaseSnap = (v.id === '3_4' && rawPiv) ? Object.keys(rawPiv).filter(function(k) { return k.indexOf('_') !== 0; }).reduce(function(acc, k) { acc[k] = rawPiv[k]; return acc; }, {}) : null;
    const maestraRes = resolverMaestraYSelloV3(p, v, pzs, estrictoVista, esV3);
  const maestraSha = maestraRes.sha;
  const piezasSha = {};
  const faltantes = [];
  for (let i = 0; i < slots.length; i++) {
    const sk = slots[i];
        const f = sk === v.maestra ? maestraSha : firmaPiezaV3(pzs, sk, esV3);
    if (f) piezasSha[sk] = f;
    else faltantes.push(sk);
  }
    const moldeSha = esV3
    ? (maestraRes.molde ? hashCortoObjV3({ e: maestraRes.molde, p: pivBaseSnap }) : '')
    : hashCortoObjV3({ m: moldeVista, e: estrictoVista, p: pivBaseSnap });
  if (esV3 && !maestraSha && !faltantes.includes(v.maestra)) faltantes.unshift(v.maestra);
    const estiloManoHash = estacionId === 'manos_5d' ? hashCortoObjV3({ m: p.estilo_mano || {}, a: p.acoples_props || {} }) : '';
  const romHash = (estacionId === 'brazos_dojo' || estacionId === 'piernas_rom') ? hashCortoObjV3(normalizarCalibracionRomV3(p, v.id)) : '';
  const estiloOjosHash = estacionId === 'rostro_miradas' ? hashCortoObjV3(normalizarEstiloOjosV3(p)) : '';
  const perfilVocalHash = estacionId === 'bocas_escena' ? hashCortoObjV3(normalizarPerfilVocalV3(p)) : '';
  return {
    vista: v.id,
    estacion: estacionId,
    motor_version: PIRO_V3_MOTOR_VERSION,
    maestra_slot: maestraRes.slot,
    cabeza_sha: firmaPiezaV3(pzs, v.cabeza, esV3),
    slots_auditoria: estacionId==='bocas_escena' ? slots.filter(k=>k!==v.cabeza) : [],
    geometria_faltantes: esV3 ? evaluarGeometriaEstacionV3(p,v.id,estacionId,maestraRes.molde,pzs).faltantes : [],
    maestra_sha: maestraSha,
    molde_sha: moldeSha,
    piezas_sha: piezasSha,
    faltantes: faltantes,
    estilo_mano_hash: estiloManoHash,
    rom_hash: romHash,
    estilo_ojos_hash: estiloOjosHash,
    perfil_vocal_hash: perfilVocalHash
  };
}

export function evaluarVigenciaEstacionV3(personaje, vistaId, estacionId) {
  const v = obtenerVistaDefV3(vistaId);
  const estDef = ESTACIONES_V3.find(function(e) { return e.id === estacionId; });
  if (!estDef) return { estado: 'pendiente', motivos: ['Estacion desconocida'] };
  if (estDef.requiereCara && !v.tieneCara) {
    return { estado: 'no_aplica', motivos: ['Vista posterior sin rostro visible'], firmasActuales: null, aprobacion: null };
  }
  const firmas = calcularFirmasEstacionV3(personaje, v.id, estacionId);
  const cert = personaje && personaje.certificacion_v3 && personaje.certificacion_v3.vistas && personaje.certificacion_v3.vistas[v.id];
  const aprob = (cert && cert[estacionId]) ? cert[estacionId] : null;
  if (!aprob || !aprob.aprobado) {
    if (firmas.geometria_faltantes.length) return {estado:'pendiente',motivos:['Falta geometría: '+firmas.geometria_faltantes.join(', ')],firmasActuales:firmas,aprobacion:aprob};
    return { estado: 'pendiente', motivos: firmas.faltantes.length ? ['Faltan piezas con SHA-256: ' + firmas.faltantes.join(', ')] : (personaje.rig_estandar === 'v3' && !firmas.molde_sha ? ['Falta sello único de la maestra y contexto vigentes'] : ['Pendiente de aprobacion visual']), firmasActuales: firmas, aprobacion: aprob };
  }
  const motivos = personaje?.rig_estandar==='v3' ? pruebaV3Faltantes(v,estacionId,firmas,aprob.checks_visuales,aprob.auditoria_resumen) : [];
  if (aprob.motor_version !== PIRO_V3_MOTOR_VERSION) motivos.push('Motor actualizado (' + (aprob.motor_version || '?') + ' -> ' + PIRO_V3_MOTOR_VERSION + ')');
    if (firmas.faltantes.length) motivos.push('Faltan piezas con firma válida: ' + firmas.faltantes.join(', '));
  if (personaje.rig_estandar === 'v3' && (!firmas.maestra_sha || !aprob.maestra_sha || !firmas.molde_sha)) motivos.push('Falta maestra o molde estricto del contexto vigente');
    if (firmas.maestra_slot && aprob.maestra_slot && aprob.maestra_slot !== firmas.maestra_slot) motivos.push('Cambio ref_slot de maestra (' + aprob.maestra_slot + ' -> ' + firmas.maestra_slot + ')');
  if (firmas.maestra_sha && aprob.maestra_sha && aprob.maestra_sha !== firmas.maestra_sha) motivos.push('Cambio SHA de maestra (' + (firmas.maestra_slot || v.maestra) + ')');
  if (firmas.molde_sha && (!aprob.molde_sha || aprob.molde_sha !== firmas.molde_sha)) motivos.push('Cambio molde_sha (pivotes/cajas/mascaras)');
  const prevPzs = aprob.piezas_sha || {};
  const allKeys = Array.from(new Set(Object.keys(prevPzs).concat(Object.keys(firmas.piezas_sha))));
  const cambiadas = [];
  allKeys.forEach(function(k) {
    if (String(prevPzs[k] || '') !== String(firmas.piezas_sha[k] || '')) cambiadas.push(k);
  });
  if (cambiadas.length) motivos.push('Cambio SHA en: ' + cambiadas.join(', '));
    if (estacionId === 'manos_5d' && aprob.estilo_mano_hash && aprob.estilo_mano_hash !== firmas.estilo_mano_hash) motivos.push('Cambio estilo_mano / acoples_props');
  if ((estacionId === 'brazos_dojo' || estacionId === 'piernas_rom') && aprob.rom_hash && aprob.rom_hash !== firmas.rom_hash) motivos.push('Cambio calibracion_rom');
  if (estacionId === 'rostro_miradas' && aprob.estilo_ojos_hash && aprob.estilo_ojos_hash !== firmas.estilo_ojos_hash) motivos.push('Cambio estilo_ojos');
  if (estacionId === 'bocas_escena' && aprob.perfil_vocal_hash && aprob.perfil_vocal_hash !== firmas.perfil_vocal_hash) motivos.push('Cambio perfil_vocal');
  return {
    estado: motivos.length === 0 ? 'vigente' : 'vencida',
    motivos: motivos,
    firmasActuales: firmas,
    aprobacion: aprob
  };
}

export function evaluarCertificacionV3Personaje(personaje, vistasFiltro) {
  const listaV = (Array.isArray(vistasFiltro) && vistasFiltro.length)
    ? vistasFiltro.map(obtenerVistaDefV3)
    : VISTAS_360_V3;
  const porVista = {};
  let totReq = 0, totOk = 0, totVenc = 0;
  const faltantesTxt = [];
  listaV.forEach(function(v) {
    const ests = {};
    let vReq = 0, vOk = 0;
    const vFalt = [];
    ESTACIONES_V3.forEach(function(e) {
      const ev = evaluarVigenciaEstacionV3(personaje, v.id, e.id);
      ests[e.id] = ev;
      if (ev.estado === 'no_aplica') return;
      vReq++; totReq++;
      if (ev.estado === 'vigente') { vOk++; totOk++; }
      else {
        if (ev.estado === 'vencida') totVenc++;
        vFalt.push(e.nom + ' [' + ev.estado + (ev.motivos[0] ? (': ' + ev.motivos[0]) : '') + ']');
      }
    });
    porVista[v.id] = { vista: v, estaciones: ests, ok: vOk, total: vReq, aprobada: vReq > 0 && vOk === vReq, faltantes: vFalt };
    if (vFalt.length) faltantesTxt.push(v.nom + ': ' + vFalt.slice(0, 2).join('; '));
  });
  return {
    motor_version: PIRO_V3_MOTOR_VERSION,
    okTodas: totReq > 0 && totOk === totReq,
    okVista: listaV.length === 1 ? Boolean(porVista[listaV[0].id] && porVista[listaV[0].id].aprobada) : (totReq > 0 && totOk === totReq),
    vigentes: totOk,
    vencidas: totVenc,
    totalRequeridas: totReq,
    porVista: porVista,
    faltantesResumen: faltantesTxt.join(' | ')
  };
}

export function construirAprobacionEstacionV3(personaje, vistaId, estacionId, checksVisuales, auditoriaOpt) {
    const firmas = calcularFirmasEstacionV3(personaje, vistaId, estacionId);
  if (personaje && personaje.rig_estandar === 'v3' && (firmas.faltantes.length || !firmas.maestra_sha || !firmas.molde_sha)) {
    throw new Error('V3 Estricto: faltan piezas con SHA-256 o sello de la maestra vigente');
  }
  if(personaje?.rig_estandar==='v3'){
    const f=pruebaV3Faltantes(obtenerVistaDefV3(vistaId),estacionId,firmas,checksVisuales,auditoriaOpt);
    if(f.length)throw new Error('V3 Estricto: '+f.join(' | '));
  }
  return {
    aprobado: true,
    vista: firmas.vista,
    estacion: estacionId,
    motor_version: firmas.motor_version,
    maestra_slot: firmas.maestra_slot || '',
    maestra_sha: firmas.maestra_sha,
    molde_sha: firmas.molde_sha,
    piezas_sha: firmas.piezas_sha,
        estilo_mano_hash: firmas.estilo_mano_hash,
    rom_hash: firmas.rom_hash,
    estilo_ojos_hash: firmas.estilo_ojos_hash,
    perfil_vocal_hash: firmas.perfil_vocal_hash,
    checks_visuales: Object.assign({}, checksVisuales || {}),
    auditoria_resumen: auditoriaOpt ? {estadoAuto:auditoriaOpt.estadoAuto,okAuto:auditoriaOpt.okAuto===true,shas_auditados:auditoriaOpt.shas_auditados||null,avisos:(auditoriaOpt.avisos||[]).slice(0,6),bloqueos:(auditoriaOpt.bloqueos||[]).slice(0,6),noVerificables:(auditoriaOpt.noVerificables||[]).slice(0,6)} : null,
    aprobado_en: new Date().toISOString()
  };
}

function bboxAlfaCanvas1000(data) {
  let minX = 1000, minY = 1600, maxX = -1, maxY = -1, px = 0;
  for (let y = 0; y < 1600; y++) {
    const ro = y * 1000;
    for (let x = 0; x < 1000; x++) {
      if (data[(ro + x) * 4 + 3] > 28) {
        px++;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  return maxX >= minX ? { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, px: px } : null;
}

function iouCajasV3(a, b) {
  if (!a || !b) return 0;
  const x0 = Math.max(a.x, b.x), y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.w, b.x + b.w), y1 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  const uni = (a.w * a.h) + (b.w * b.h) - inter;
  return uni > 0 ? (inter / uni) : 0;
}

export function compararTrufaRgbaV3(a,b,c) {
  const r={comparables:0,identicos:0,diffPx:0,borrados:0,agregados:0,alphaCambiados:0,colorCambiados:0,exacto:false};
  if(!cajaValidaV3(c)||a?.length!==6400000||b?.length!==6400000)return r;
  const x0=Math.floor(c.x),x1=Math.ceil(c.x+c.w),y0=Math.floor(c.y),y1=Math.ceil(c.y+c.h);
  let fuenteVisible=false;
  for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++){
    const i=(y*1000+x)*4, aa=a[i+3], ab=b[i+3];
    if(!aa&&!ab)continue;
    if(aa)fuenteVisible=true;
    r.comparables++;
    if(aa===ab&&a[i]===b[i]&&a[i+1]===b[i+1]&&a[i+2]===b[i+2]){r.identicos++;continue;}
    r.diffPx++;
    if(aa&&!ab)r.borrados++;else if(!aa&&ab)r.agregados++;else if(aa!==ab)r.alphaCambiados++;else r.colorCambiados++;
  }
  r.exacto=fuenteVisible&&r.diffPx===0;
  return r;
}
export function auditarRostroEnEspacioCabezaV3(cabezaImg, visemasMap, moldeCab, maestraImg, meta) {
  const out={okAuto:false,estadoAuto:'no_verificable',shas_auditados:null,avisos:[],bloqueos:[],noVerificables:[],bboxes:{},trufaDiff:{},trufaCabezaVsMaestra:null,tintaCabezaBocaPx:0};
  const leer=(ctx,img,nombre)=>{
    if(!ctx||!img||img._corsOk===false||(img.naturalWidth||img.width)!==1000||(img.naturalHeight||img.height)!==1600){
      out.noVerificables.push(nombre+': ausente, sin acceso RGBA o fuera de lienzo 1:1');return null;
    }
    try {ctx.clearRect(0,0,1000,1600);ctx.drawImage(img,0,0);return ctx.getImageData(0,0,1000,1600).data;}
    catch(e){out.noVerificables.push(nombre+': lectura RGBA fallida');return null;}
  };
  if(typeof document==='undefined'){out.noVerificables.push('Sin Canvas');return out;}
  const cv=document.createElement('canvas');cv.width=1000;cv.height=1600;
  const ctx=cv.getContext('2d',{willReadFrequently:true});
  const dCab=leer(ctx,cabezaImg,'Cabeza');
  if(!dCab)return out;
  const zs=moldeCab?.zonas||{};
  const trufaCaja=moldeCab?.zona_trufa_fija||zs.trufa_fija?.caja||null;
  if(meta?.requiereTrufa||trufaCaja){
    if(!cajaValidaV3(trufaCaja))out.noVerificables.push('Falta caja trufa_fija válida');
    else {
      const dMae=leer(ctx,maestraImg,'Maestra');
      if(dMae){
        const cmp=compararTrufaRgbaV3(dMae,dCab,trufaCaja);
        out.trufaCabezaVsMaestra=cmp;
        if(!cmp.exacto)out.bloqueos.push('Trufa vs maestra: '+cmp.diffPx+'/'+cmp.comparables+' px distintos o referencia vacía');
      }
    }
  }
  const mandCaja = (moldeCab && moldeCab.mascara_mandibula) || (zs.mandibula_mascara && zs.mandibula_mascara.caja) || (zs.boca && zs.boca.caja) || null;

  const vKeys = Array.from(new Set(Object.keys(visemasMap||{}).concat(meta?.slotsRequeridos||[])));
  const cvV = document.createElement('canvas'); cvV.width = 1000; cvV.height = 1600;
  const ctxV = cvV.getContext('2d', { willReadFrequently: true });

  vKeys.forEach(function(vk) {
    const imV = visemasMap[vk];
    const dV=leer(ctxV,imV,vk);
    if(!dV){cvV.width=1000;return;}
    const bb = bboxAlfaCanvas1000(dV);
    out.bboxes[vk] = bb;
    if (!bb) { out.bloqueos.push(vk + ': PNG vacio (0 px visibles).'); return; }
    if (trufaCaja && trufaCaja.w > 4 && trufaCaja.h > 4) {
      let diffT = 0;
      const x0 = Math.max(0, Math.floor(trufaCaja.x)), y0 = Math.max(0, Math.floor(trufaCaja.y));
      const x1 = Math.min(1000, Math.ceil(trufaCaja.x + trufaCaja.w)), y1 = Math.min(1600, Math.ceil(trufaCaja.y + trufaCaja.h));
      for (let py = y0; py < y1; py++) {
        const ro = py * 1000;
        for (let px = x0; px < x1; px++) {
          const i4 = (ro + px) * 4;
          if (dV[i4 + 3] > 0) {
            const dr = Math.abs(dV[i4] - dCab[i4]), dg = Math.abs(dV[i4 + 1] - dCab[i4 + 1]), db = Math.abs(dV[i4 + 2] - dCab[i4 + 2]);
            if (dr || dg || db || dV[i4+3] !== dCab[i4+3]) diffT++;
          }
        }
      }
      out.trufaDiff[vk] = diffT;
      if (diffT > 0) out.bloqueos.push(vk + ': altera ' + diffT + ' px en trufa_fija (espacio cabeza 1:1).');
    }
  });

  // Aviso critico de cajas alfa identicas entre visemas distintos (caso 76x22 de Lina)
  for (let i = 0; i < vKeys.length; i++) {
    for (let j = i + 1; j < vKeys.length; j++) {
      const k1 = vKeys[i], k2 = vKeys[j];
      const b1 = out.bboxes[k1], b2 = out.bboxes[k2];
      if (!b1 || !b2) continue;
      const iou = iouCajasV3(b1, b2);
      const dw = Math.abs(b1.w - b2.w), dh = Math.abs(b1.h - b2.h);
      const dx = Math.abs(b1.x - b2.x), dy = Math.abs(b1.y - b2.y);
      if (iou >= 0.85 || (dw <= 6 && dh <= 6 && dx <= 6 && dy <= 6)) {
        out.avisos.push('Caja alfa casi identica: ' + k1 + ' (' + b1.w + 'x' + b1.h + ') vs ' + k2 + ' (' + b2.w + 'x' + b2.h + ', IoU ' + iou.toFixed(2) + ') · verificar apertura real de mandibula.');
      }
    }
  }

  // Deteccion de posible sonrisa/comisura pintada en cabeza_base sola (dentro de zona de boca)
  let zChk = mandCaja;
  if (!zChk && vKeys.length) {
    const bbs = vKeys.map(function(k) { return out.bboxes[k]; }).filter(Boolean);
    if (bbs.length) {
      const mx0 = Math.min.apply(null, bbs.map(function(b) { return b.x; }));
      const my0 = Math.min.apply(null, bbs.map(function(b) { return b.y; }));
      const mx1 = Math.max.apply(null, bbs.map(function(b) { return b.x + b.w; }));
      const my1 = Math.max.apply(null, bbs.map(function(b) { return b.y + b.h; }));
      zChk = { x: mx0, y: my0, w: Math.max(10, mx1 - mx0), h: Math.max(10, my1 - my0) };
    }
  }
  if (zChk && zChk.w >= 12 && zChk.h >= 8) {
    const padX = Math.max(2, Math.round(zChk.w * 0.14)), padY = Math.max(2, Math.round(zChk.h * 0.16));
    const ix0 = Math.max(0, Math.floor(zChk.x + padX)), ix1 = Math.min(1000, Math.ceil(zChk.x + zChk.w - padX));
    const iy0 = Math.max(0, Math.floor(zChk.y + padY)), iy1 = Math.min(1600, Math.ceil(zChk.y + zChk.h - padY));
    let lumSum = 0, lumCnt = 0;
    for (let py = iy0; py < iy1; py++) {
      for (let px = ix0; px < ix1; px++) {
        const i4 = (py * 1000 + px) * 4;
        if (dCab[i4 + 3] > 180) {
          const l = (dCab[i4] + dCab[i4 + 1] + dCab[i4 + 2]) / 3;
          if (l > 75) { lumSum += l; lumCnt++; }
        }
      }
    }
    const lumPiel = lumCnt > 10 ? (lumSum / lumCnt) : 145;
    let tintaPx = 0;
    if (lumPiel > 80) {
      for (let py = iy0; py < iy1; py++) {
        for (let px = ix0; px < ix1; px++) {
          const i4 = (py * 1000 + px) * 4;
          if (dCab[i4 + 3] > 180) {
            const r = dCab[i4], g = dCab[i4 + 1], b = dCab[i4 + 2];
            const lum = (r + g + b) / 3, sat = Math.max(r, g, b) - Math.min(r, g, b);
            if (lum < 58 && sat < 32 && lum < (lumPiel - 32)) tintaPx++;
          }
        }
      }
    }
    out.tintaCabezaBocaPx = tintaPx;
    if (tintaPx >= 18) {
      out.avisos.push('Solo cabeza: ' + tintaPx + ' px de tinta oscura dentro de la zona de boca (posible sonrisa o comisura pintada en cabeza_base).');
    }
  }

  cv.width = 1; cv.height = 1; cvV.width = 1; cvV.height = 1;
  out.estadoAuto = out.bloqueos.length ? 'fallo' : out.noVerificables.length ? 'no_verificable' : 'aprobado';
  out.okAuto = out.estadoAuto==='aprobado';
  if(out.okAuto && meta?.shas) out.shas_auditados=meta.shas;
  return out;
}

let _audioPatronUrlCache = '';
export function crearAudioPatronSinteticoV3() {
  if (_audioPatronUrlCache) return { url: _audioPatronUrlCache, duracion: 6.0, marcas: [
    { t: 0.60, d: 0.70, w: 'aaa' },
    { t: 1.80, d: 0.70, w: 'eee' },
    { t: 3.00, d: 0.70, w: 'ooo' },
    { t: 4.20, d: 0.60, w: 'uuu' },
    { t: 4.90, d: 0.55, w: 'mama' }
  ] };
  const sr = 22050, dur = 6.0, len = Math.floor(sr * dur);
  const segs = [
    { t0: 0.60, t1: 1.30, f0: 155, f1: 780, f2: 1220, amp: 0.68 },
    { t0: 1.80, t1: 2.50, f0: 175, f1: 420, f2: 2200, amp: 0.52 },
    { t0: 3.00, t1: 3.70, f0: 145, f1: 460, f2: 880, amp: 0.62 },
    { t0: 4.20, t1: 4.80, f0: 140, f1: 330, f2: 720, amp: 0.48 },
    { t0: 4.90, t1: 5.45, f0: 160, f1: 760, f2: 1250, amp: 0.66 }
  ];
  const dataBytes = len * 2, buf = new Uint8Array(44 + dataBytes), dv = new DataView(buf.buffer);
  const wrS = function(off, s) { for (let i = 0; i < s.length; i++) buf[off + i] = s.charCodeAt(i); };
  wrS(0, 'RIFF'); dv.setUint32(4, 36 + dataBytes, true); wrS(8, 'WAVE'); wrS(12, 'fmt ');
  dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, sr, true); dv.setUint32(28, sr * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  wrS(36, 'data'); dv.setUint32(40, dataBytes, true);
  let pos = 44;
  for (let i = 0; i < len; i++) {
    const t = i / sr;
    let val = 0;
    for (let s = 0; s < segs.length; s++) {
      const g = segs[s];
      if (t >= g.t0 && t <= g.t1) {
        const edge = Math.min(1, (t - g.t0) / 0.04, (g.t1 - t) / 0.04);
        val = (Math.sin(2 * Math.PI * g.f0 * t) * 0.40 + Math.sin(2 * Math.PI * g.f1 * t) * 0.38 + Math.sin(2 * Math.PI * g.f2 * t) * 0.22) * g.amp * edge;
        break;
      }
    }
    const clamped = Math.max(-0.95, Math.min(0.95, val));
    dv.setInt16(pos, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    pos += 2;
  }
  const blob = new Blob([buf], { type: 'audio/wav' });
  _audioPatronUrlCache = URL.createObjectURL(blob);
  return crearAudioPatronSinteticoV3();
}

export function dibujarOverlayEscenaRealV3(ctx, modoEscena, wrDel) {
  if (!ctx || !modoEscena || modoEscena === 'ninguna') return;
  ctx.save();
  if (modoEscena === 'mesa') {
    const yMesa = 915;
    ctx.fillStyle = 'rgba(24, 36, 58, 0.96)';
    ctx.fillRect(0, yMesa, 1000, 1600 - yMesa);
    ctx.fillStyle = '#e4a53c';
    ctx.fillRect(0, yMesa, 1000, 14);
    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, yMesa); ctx.lineTo(1000, yMesa); ctx.stroke();
    ctx.fillStyle = 'rgba(243, 234, 215, 0.85)';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PRUEBA ESCENA REAL · MESA DE ESTUDIO (Y=' + yMesa + ')', 500, yMesa + 64);
  } else if (modoEscena === 'microfono' && wrDel) {
    ctx.translate(wrDel.x, wrDel.y);
    ctx.rotate(((Number(wrDel.rot) || 0) * Math.PI) / 180);
    ctx.fillStyle = '#1f2937';
    ctx.strokeStyle = '#090b10';
    ctx.lineWidth = 4;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-11, -128, 22, 198, 8);
    else ctx.rect(-11, -128, 22, 198);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#e4a53c';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(-24, -108, 48, 46, 6);
    else ctx.rect(-24, -108, 48, 46);
    ctx.fill(); ctx.stroke();
            ctx.fillStyle = '#334155';
    ctx.beginPath(); ctx.arc(0, -138, 26, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else if (modoEscena === 'asiento') {
    const y = 1095;
    ctx.fillStyle = 'rgba(30,41,59,0.55)';
    ctx.fillRect(260,y,480,34);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.setLineDash([12,8]);
    ctx.beginPath(); ctx.moveTo(220,y); ctx.lineTo(780,y); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 22px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('GUÍA ASIENTO (Y=' + y + ')',500,y-10);
  }
  ctx.restore();
}

export function dibujarOndaYVisemasV3(canvas, env, acusticoArr, tActualSeg, bocaActual, durFallback) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const W = canvas.width || 600, H = canvas.height || 68;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#070b14';
  ctx.fillRect(0, 0, W, H);
  const frames = (env && Array.isArray(env.frames)) ? env.frames : [];
  const vis = Array.isArray(acusticoArr) ? acusticoArr : ((env && Array.isArray(env.acustico)) ? env.acustico : []);
  const dur = (env && env.duracion > 0.1) ? env.duracion : (Number(durFallback) || 6.0);
  if (!frames.length) {
    ctx.fillStyle = '#64748b'; ctx.font = '700 11px monospace'; ctx.textAlign = 'center';
    ctx.fillText('Pulsa Play Prueba (Audio Patron $0) o carga un audio real para ver onda y visemas', W / 2, H / 2 + 4);
    return;
  }
  const colsVis = { boca_aa: '#f97316', boca_abierta: '#f97316', boca_oh: '#a855f7', boca_oo: '#8b5cf6', boca_ee: '#38bdf8', boca_s: '#0ea5e9', boca_media: '#22c55e', boca_cerrada: 'rgba(148,163,184,0.16)' };
  const n = frames.length, barW = W / Math.max(1, n), yWaveH = H - 20;
  for (let i = 0; i < n; i++) {
    const x = i * barW, v = vis[i] || 'boca_cerrada';
    ctx.fillStyle = colsVis[v] || '#22c55e';
    ctx.fillRect(x, yWaveH + 2, Math.max(1, barW + 0.5), 16);
    const amp = Math.max(0, Math.min(1, Number(frames[i]) || 0));
    const bh = Math.max(1, amp * (yWaveH - 6));
    ctx.fillStyle = v === 'boca_cerrada' ? 'rgba(148,163,184,0.38)' : 'rgba(248,250,252,0.85)';
    ctx.fillRect(x, yWaveH - bh, Math.max(1, barW * 0.8), bh);
  }
  const xPlay = Math.max(0, Math.min(W - 1, ((Number(tActualSeg) || 0) / Math.max(0.1, dur)) * W));
  ctx.fillStyle = '#ef4444';
  ctx.fillRect(xPlay - 1, 0, 2, H);
  ctx.fillStyle = 'rgba(7,11,20,0.82)';
  ctx.fillRect(4, 3, 215, 16);
  ctx.fillStyle = '#fde68a'; ctx.font = '800 10px monospace'; ctx.textAlign = 'left';
  ctx.fillText('t=' + (Number(tActualSeg) || 0).toFixed(2) + 's/' + dur.toFixed(1) + 's · ' + String(bocaActual || 'boca_cerrada'), 8, 14);
}

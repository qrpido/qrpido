/**
 * PIRO-CERTIFICADOR V3 · Contrato 360° x 6 Estaciones, Auditoria de Cabeza 1:1,
 * Aprobaciones vinculadas a SHA granular, Audio Patron $0 y Perfil Vocal por Personaje.
 */

export const PIRO_V3_MOTOR_VERSION = 'v3.8-392';
export const PIRO_GUION_PRUEBA_V3_VERSION = 'guion8s-v4';

export const PERFILES_PRODUCCION_V3 = {
  noticiero: { id: 'noticiero', nom: 'Noticiero (0°/45°/90°)', vistas: ['frente', '3_4', 'perfil'], es360: false },
  completo_360: { id: 'completo_360', nom: '360° Completo (5 vistas)', vistas: ['frente', '3_4', 'perfil', 'espalda_3_4', 'espalda'], es360: true }
};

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

export const ESTILOS_CAMINATA_V3 = {
  normal:        { id: 'normal',        nom: 'Normal (Base)',   ritmo: 1.00, zancada: 1.00, rebote: 1.00, torso:  1.00, braceo: 1.00 },
  lento_cansado: { id: 'lento_cansado', nom: 'Lento / Cansado', ritmo: 0.68, zancada: 0.78, rebote: 0.65, torso:  1.85, braceo: 0.45 },
  apuro_marcha:  { id: 'apuro_marcha',  nom: 'Apuro / Marcha',  ritmo: 1.35, zancada: 1.18, rebote: 1.15, torso:  1.45, braceo: 1.30 },
  arrogante:     { id: 'arrogante',     nom: 'Arrogante',       ritmo: 0.92, zancada: 1.08, rebote: 1.25, torso: -0.50, braceo: 0.85 },
  sigilo:        { id: 'sigilo',        nom: 'Sigilo',          ritmo: 0.72, zancada: 0.82, rebote: 0.40, torso:  2.20, braceo: 0.30 }
};

export function esPerfilCaminataNeutroV3(perf) {
  if (!perf || typeof perf !== 'object') return true;
  const est = String(perf.estilo || 'normal');
  const eq1 = function(v) { return Math.abs((Number.isFinite(Number(v)) ? Number(v) : 1) - 1) < 1e-6; };
  return est === 'normal' && eq1(perf.ritmo) && eq1(perf.zancada) && eq1(perf.rebote) && eq1(perf.torso) && eq1(perf.braceo);
}

export function normalizarPerfilCaminataV3(entrada) {
  const esPer = Boolean(entrada && typeof entrada === 'object' && ('piezas' in entrada || 'perfil_caminata' in entrada || 'rig_estandar' in entrada));
  const raw = esPer
    ? ((entrada.perfil_caminata && typeof entrada.perfil_caminata === 'object') ? entrada.perfil_caminata : null)
    : ((entrada && typeof entrada === 'object') ? entrada : null);
  if (!raw) {
    return { version: 1, estilo: 'normal', ritmo: 1, zancada: 1, rebote: 1, torso: 1, braceo: 1, modo_personalizado: false, esNeutro: true };
  }
  const estKey = ESTILOS_CAMINATA_V3[raw.estilo] ? raw.estilo : 'normal';
  const base = ESTILOS_CAMINATA_V3[estKey];
  const clampC = function(val, mn, mx, def) {
    const n = Number(val);
    return Number.isFinite(n) ? Number(Math.max(mn, Math.min(mx, n)).toFixed(3)) : def;
  };
  const out = {
    version: 1,
    estilo: estKey,
    ritmo: clampC(raw.ritmo, 0.50, 1.80, base.ritmo),
    zancada: clampC(raw.zancada, 0.65, 1.35, base.zancada),
    rebote: clampC(raw.rebote, 0.30, 1.40, base.rebote),
    torso: clampC(raw.torso, -1.00, 2.50, base.torso),
    braceo: clampC(raw.braceo, 0.20, 1.50, base.braceo),
    modo_personalizado: Boolean(raw.modo_personalizado)
  };
  out.esNeutro = esPerfilCaminataNeutroV3(out);
  return out;
}

export function resolverPerfilCaminataEventoV3(personaje, evOpt) {
  const basePer = normalizarPerfilCaminataV3(personaje);
  if (!evOpt || typeof evOpt !== 'object') return basePer;
  const sub = (evOpt.caminata && typeof evOpt.caminata === 'object')
    ? evOpt.caminata
    : ((evOpt.perfilCaminata && typeof evOpt.perfilCaminata === 'object') ? evOpt.perfilCaminata : null);
  const estEvRaw = String(evOpt.estiloCaminata || (sub && sub.estilo) || '').trim();
  const hayEstEv = Boolean(estEvRaw && estEvRaw !== 'heredar' && ESTILOS_CAMINATA_V3[estEvRaw]);
  const base = hayEstEv ? Object.assign({ version: 1, modo_personalizado: false }, ESTILOS_CAMINATA_V3[estEvRaw]) : basePer;
  const pick = function(kEv, kSub, fallback) {
    if (evOpt[kEv] !== undefined && evOpt[kEv] !== '' && evOpt[kEv] !== null) return evOpt[kEv];
    if (sub && sub[kSub] !== undefined && sub[kSub] !== '' && sub[kSub] !== null) return sub[kSub];
    return fallback;
  };
  const merged = {
    estilo: hayEstEv ? estEvRaw : base.estilo,
    ritmo: pick('ritmoCaminata', 'ritmo', base.ritmo),
    zancada: pick('zancadaCaminata', 'zancada', base.zancada),
    rebote: pick('reboteCaminata', 'rebote', base.rebote),
    torso: pick('torsoCaminata', 'torso', base.torso),
    braceo: pick('braceoCaminata', 'braceo', base.braceo),
    modo_personalizado: Boolean((sub && sub.modo_personalizado) || evOpt.ritmoCaminata !== undefined || evOpt.zancadaCaminata !== undefined || evOpt.reboteCaminata !== undefined || evOpt.torsoCaminata !== undefined || evOpt.braceoCaminata !== undefined || base.modo_personalizado)
  };
  return normalizarPerfilCaminataV3(merged);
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

export function obtenerLadosVisiblesVistaV3(vistaId, personajeOpt) {
  const v = obtenerVistaDefV3(vistaId);
  if (v.id !== 'perfil') return { delantero: 'visible', trasero: 'visible' };
  if (personajeOpt && typeof personajeOpt === 'object') {
    const pzs = personajeOpt.piezas || {};
    const slotsT = ['brazo_tras_sup', 'brazo_tras_ant', 'pierna_tras_sup', 'pierna_tras_inf'];
    const hayTras = slotsT.some(function(sk) {
      const pN = pzs[sk + '_perfil'];
      if (pN && pN.url) return true;
      return esReusoAutorizadoSlotV3(personajeOpt, 'perfil', sk);
    });
    if (hayTras) return { delantero: 'visible', trasero: 'visible' };
  }
  return { delantero: 'visible', trasero: 'oculto' };
}

export function esReusoAutorizadoSlotV3(personaje, vistaId, slotKey) {
  const v = obtenerVistaDefV3(vistaId);
  const map = personaje && personaje.reutilizaciones_autorizadas && personaje.reutilizaciones_autorizadas[v.id];
  return Boolean(map && map[slotKey] === true);
}

export function resolverSegmentoVistaV3(personaje, vistaId, slotBase, opts) {
  const v = obtenerVistaDefV3(vistaId);
  const o = opts || {};
  const esV3 = Boolean(o.estrictoV3 !== undefined ? o.estrictoV3 : (personaje && personaje.rig_estandar === 'v3'));
  const esTrasero = String(slotBase || '').indexOf('_tras_') >= 0;
  if (v.id === 'perfil' && esTrasero) {
    const pzsP = (personaje && personaje.piezas) || {};
    const skNatP = slotBase + '_perfil';
    const pzNatP = pzsP[skNatP];
    if (pzNatP && pzNatP.url) {
      const vNatP = normSlugV3(pzNatP.contexto_molde_v3 && pzNatP.contexto_molde_v3.vista);
      if (!vNatP || vNatP === 'perfil') {
        const fNatP = firmaPiezaV3(pzsP, skNatP, esV3);
        if (fNatP || !esV3) return { slotBase: slotBase, vista: v.id, visibilidad: 'visible', slotUsado: skNatP, sha: fNatP, origen: 'nativo', autorizado: true, motivo: '' };
        return { slotBase: slotBase, vista: v.id, visibilidad: 'visible', slotUsado: '', sha: '', origen: 'sin_sha', autorizado: false, motivo: skNatP + '(sin_sha256)' };
      }
    }
    if (esReusoAutorizadoSlotV3(personaje, 'perfil', slotBase)) {
      const skDelAlt = slotBase.replace('_tras_', '_del_');
      const candReuso = (pzsP[skDelAlt + '_perfil'] && pzsP[skDelAlt + '_perfil'].url) ? (skDelAlt + '_perfil')
        : ((pzsP[slotBase] && pzsP[slotBase].url) ? slotBase : ((pzsP[skDelAlt] && pzsP[skDelAlt].url) ? skDelAlt : ''));
      if (candReuso) {
        const fReP = firmaPiezaV3(pzsP, candReuso, esV3);
        if (fReP || !esV3) return { slotBase: slotBase, vista: v.id, visibilidad: 'visible', slotUsado: candReuso, sha: fReP, origen: 'reutilizado_autorizado', autorizado: true, motivo: '' };
        return { slotBase: slotBase, vista: v.id, visibilidad: 'visible', slotUsado: '', sha: '', origen: 'sin_sha', autorizado: false, motivo: candReuso + '(sin_sha256)' };
      }
    }
    return { slotBase: slotBase, vista: v.id, visibilidad: 'oculto', slotUsado: '', sha: '', origen: 'oculto', autorizado: true, motivo: '' };
  }
  const pzs = (personaje && personaje.piezas) || {};
  const esSeg = String(slotBase || '').indexOf('brazo_') === 0 || String(slotBase || '').indexOf('pierna_') === 0;
  const skNat = (esSeg && v.id !== '3_4') ? (slotBase + '_' + v.id) : slotBase;
  const pzNat = pzs[skNat];
  if (esSeg && v.id !== '3_4' && pzNat && pzNat.url) {
    const vNat = normSlugV3(pzNat.contexto_molde_v3 && pzNat.contexto_molde_v3.vista);
    if (!vNat || vNat === v.id) {
      const fNat = firmaPiezaV3(pzs, skNat, esV3);
      if (fNat || !esV3) {
        return { slotBase: slotBase, vista: v.id, visibilidad: 'visible', slotUsado: skNat, sha: fNat, origen: 'nativo', autorizado: true, motivo: '' };
      }
      return { slotBase: slotBase, vista: v.id, visibilidad: 'visible', slotUsado: '', sha: '', origen: 'sin_sha', autorizado: false, motivo: skNat + '(sin_sha256)' };
    }
  }
  const pzGen = pzs[slotBase];
  if (!pzGen || !pzGen.url) {
    return { slotBase: slotBase, vista: v.id, visibilidad: 'visible', slotUsado: '', sha: '', origen: 'faltante', autorizado: false, motivo: '' };
  }
  const vGen = normSlugV3(pzGen.contexto_molde_v3 && pzGen.contexto_molde_v3.vista);
  const fGen = firmaPiezaV3(pzs, slotBase, esV3);
  if (v.id === '3_4') {
    if (esV3 && vGen && vGen !== '3_4') {
      if (esReusoAutorizadoSlotV3(personaje, v.id, slotBase)) {
        return { slotBase: slotBase, vista: v.id, visibilidad: 'visible', slotUsado: fGen ? slotBase : '', sha: fGen, origen: fGen ? 'reutilizado_autorizado' : 'sin_sha', autorizado: Boolean(fGen), motivo: fGen ? '' : (slotBase + '(sin_sha256)') };
      }
      return { slotBase: slotBase, vista: v.id, visibilidad: 'visible', slotUsado: '', sha: '', origen: 'reuso_no_autorizado', autorizado: false, motivo: slotBase + '(de_' + vGen + ')' };
    }
    if (esV3 && !fGen) return { slotBase: slotBase, vista: v.id, visibilidad: 'visible', slotUsado: '', sha: '', origen: 'sin_sha', autorizado: false, motivo: slotBase + '(sin_sha256)' };
    return { slotBase: slotBase, vista: v.id, visibilidad: 'visible', slotUsado: slotBase, sha: fGen, origen: 'nativo', autorizado: true, motivo: '' };
  }
  if (vGen === v.id) {
    if (esV3 && !fGen) return { slotBase: slotBase, vista: v.id, visibilidad: 'visible', slotUsado: '', sha: '', origen: 'sin_sha', autorizado: false, motivo: slotBase + '(sin_sha256)' };
    return { slotBase: slotBase, vista: v.id, visibilidad: 'visible', slotUsado: slotBase, sha: fGen, origen: 'nativo', autorizado: true, motivo: '' };
  }
  if (!esV3) {
    return { slotBase: slotBase, vista: v.id, visibilidad: 'visible', slotUsado: slotBase, sha: fGen, origen: 'legado', autorizado: true, motivo: '' };
  }
  if (esReusoAutorizadoSlotV3(personaje, v.id, slotBase)) {
    if (!fGen) return { slotBase: slotBase, vista: v.id, visibilidad: 'visible', slotUsado: '', sha: '', origen: 'sin_sha', autorizado: false, motivo: slotBase + '(sin_sha256)' };
    return { slotBase: slotBase, vista: v.id, visibilidad: 'visible', slotUsado: slotBase, sha: fGen, origen: 'reutilizado_autorizado', autorizado: true, motivo: '' };
  }
  return { slotBase: slotBase, vista: v.id, visibilidad: 'visible', slotUsado: '', sha: '', origen: 'reuso_no_autorizado', autorizado: false, motivo: slotBase + '(de_' + (vGen || 'sin_vista') + ')' };
}

export function obtenerSlotsEstacionVistaV3(vistaId, estacionId) {
  const v = obtenerVistaDefV3(vistaId);
  const dosLados = v.id !== 'perfil';
  const prefO = v.id === '3_4' ? 'ojos_' : ('ojos_' + v.id + '_');
  const prefC = v.id === '3_4' ? 'cejas_' : ('cejas_' + v.id + '_');
  const prefB = v.id === '3_4' ? 'boca_' : ('boca_' + v.id + '_');
  if (estacionId === 'base') return [v.maestra, v.cuerpo, v.cabeza];
  if (estacionId === 'brazos_dojo') return dosLados ? ['brazo_del_sup', 'brazo_del_ant', 'brazo_tras_sup', 'brazo_tras_ant'] : ['brazo_del_sup', 'brazo_del_ant'];
  if (estacionId === 'piernas_rom') return dosLados ? [v.torso, 'pierna_del_sup', 'pierna_del_inf', 'pierna_tras_sup', 'pierna_tras_inf'] : [v.torso, 'pierna_del_sup', 'pierna_del_inf'];
  if (estacionId === 'manos_5d') return dosLados ? ['brazo_del_ant', 'brazo_tras_ant'] : ['brazo_del_ant'];
  if (estacionId === 'rostro_miradas') return v.tieneCara ? [v.cabeza, prefO + 'neutro', prefO + 'cerrados', prefC + 'neutro'] : [];
  if (estacionId === 'bocas_escena') return v.tieneCara ? [v.cabeza, prefB + 'cerrada', prefB + 'aa', prefB + 'oh', prefB + 'sonrisa', prefB + 'risa'] : [];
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
  const piezasSlots = {};
  const faltantes = [];
  const reusosNoAut = [];
  for (let i = 0; i < slots.length; i++) {
    const sk = slots[i];
    if (sk === v.maestra) {
      if (maestraSha) { piezasSha[sk] = maestraSha; piezasSlots[sk] = { slotUsado: maestraRes.slot || sk, origen: 'maestra' }; }
      else faltantes.push(sk);
      continue;
    }
    if (sk.indexOf('brazo_') === 0 || sk.indexOf('pierna_') === 0) {
      const seg = resolverSegmentoVistaV3(p, v.id, sk, { estrictoV3: esV3 });
      if (seg.visibilidad === 'oculto') continue;
      if (seg.origen === 'reuso_no_autorizado') { reusosNoAut.push(seg.motivo || sk); continue; }
      if (seg.sha) { piezasSha[sk] = seg.sha; piezasSlots[sk] = { slotUsado: seg.slotUsado, origen: seg.origen }; }
      else faltantes.push(sk);
      continue;
    }
    const f = firmaPiezaV3(pzs, sk, esV3);
    if (f) { piezasSha[sk] = f; piezasSlots[sk] = { slotUsado: sk, origen: 'nativo' }; }
    else faltantes.push(sk);
  }
  const moldeSha = esV3
    ? (maestraRes.molde ? hashCortoObjV3({ e: maestraRes.molde, p: pivBaseSnap }) : '')
    : hashCortoObjV3({ m: moldeVista, e: estrictoVista, p: pivBaseSnap });
  if (esV3 && !maestraSha && !faltantes.includes(v.maestra)) faltantes.unshift(v.maestra);
  const reusoHash = hashCortoObjV3((p.reutilizaciones_autorizadas && p.reutilizaciones_autorizadas[v.id]) || {});
  const estiloManoHash = estacionId === 'manos_5d' ? hashCortoObjV3({ m: p.estilo_mano || {}, a: p.acoples_props || {} }) : '';
  const romHash = (estacionId === 'brazos_dojo' || estacionId === 'piernas_rom') ? hashCortoObjV3(normalizarCalibracionRomV3(p, v.id)) : '';
  const estiloOjosHash = estacionId === 'rostro_miradas' ? hashCortoObjV3(normalizarEstiloOjosV3(p)) : '';
  const perfilVocalHash = estacionId === 'bocas_escena' ? hashCortoObjV3(normalizarPerfilVocalV3(p)) : '';
  const _perfCamF = estacionId === 'piernas_rom' ? normalizarPerfilCaminataV3(p) : null;
  const perfilCaminataHash = (_perfCamF && !_perfCamF.esNeutro) ? hashCortoObjV3({ e: _perfCamF.estilo, r: _perfCamF.ritmo, z: _perfCamF.zancada, b: _perfCamF.rebote, t: _perfCamF.torso, a: _perfCamF.braceo }) : '';
  return {
    vista: v.id,
    estacion: estacionId,
    motor_version: PIRO_V3_MOTOR_VERSION,
    lados_visibles: obtenerLadosVisiblesVistaV3(v.id),
    maestra_slot: maestraRes.slot,
    cabeza_sha: firmaPiezaV3(pzs, v.cabeza, esV3),
    slots_auditoria: estacionId==='bocas_escena' ? slots.filter(k=>k!==v.cabeza) : [],
    geometria_faltantes: esV3 ? evaluarGeometriaEstacionV3(p,v.id,estacionId,maestraRes.molde,pzs).faltantes : [],
    reusos_no_autorizados: reusosNoAut,
    reuso_hash: reusoHash,
    maestra_sha: maestraSha,
    molde_sha: moldeSha,
    piezas_sha: piezasSha,
    piezas_slots: piezasSlots,
    faltantes: faltantes,
    estilo_mano_hash: estiloManoHash,
    rom_hash: romHash,
    estilo_ojos_hash: estiloOjosHash,
    perfil_vocal_hash: perfilVocalHash,
    perfil_caminata_hash: perfilCaminataHash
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
    if (firmas.reusos_no_autorizados && firmas.reusos_no_autorizados.length) return { estado: 'pendiente', motivos: ['Reuso no autorizado en ' + v.id + ': ' + firmas.reusos_no_autorizados.join(', ')], firmasActuales: firmas, aprobacion: aprob };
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
  if (firmas.reusos_no_autorizados && firmas.reusos_no_autorizados.length) motivos.push('Reuso no autorizado en ' + v.id + ': ' + firmas.reusos_no_autorizados.join(', '));
  if (aprob.reuso_hash && aprob.reuso_hash !== firmas.reuso_hash) motivos.push('Cambio autorizacion de reuso');
  if (estacionId === 'rostro_miradas' && aprob.estilo_ojos_hash && aprob.estilo_ojos_hash !== firmas.estilo_ojos_hash) motivos.push('Cambio estilo_ojos');
  if (estacionId === 'bocas_escena' && aprob.perfil_vocal_hash && aprob.perfil_vocal_hash !== firmas.perfil_vocal_hash) motivos.push('Cambio perfil_vocal');
  if (estacionId === 'piernas_rom' && (aprob.perfil_caminata_hash || '') !== (firmas.perfil_caminata_hash || '')) motivos.push('Cambio perfil_caminata');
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
  if (personaje && personaje.rig_estandar === 'v3' && firmas.reusos_no_autorizados && firmas.reusos_no_autorizados.length) {
    throw new Error('V3 Estricto: reuso no autorizado (' + firmas.reusos_no_autorizados.join(', ') + ')');
  }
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
    reuso_hash: firmas.reuso_hash || '',
    estilo_ojos_hash: firmas.estilo_ojos_hash,
    perfil_vocal_hash: firmas.perfil_vocal_hash,
    perfil_caminata_hash: firmas.perfil_caminata_hash || '',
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

let _audioPatron8sUrlCache = '';
export function crearAudioPatronIntegrado8sV3() {
  const marcas = [
    { t: 2.15, d: 0.14, w: 'm', tipo: 'bilabial', visema: 'boca_cerrada' },
    { t: 2.29, d: 0.36, w: 'aaa', tipo: 'vocal', visema: 'boca_aa' },
    { t: 2.82, d: 0.52, w: 'como', tipo: 'pregunta' },
    { t: 3.55, d: 0.78, w: 'jajaja', tipo: 'risa', visema: 'boca_risa' },
    { t: 5.20, d: 0.14, w: 'p', tipo: 'bilabial', visema: 'boca_cerrada' },
    { t: 5.34, d: 0.36, w: 'aaa', tipo: 'vocal', visema: 'boca_aa' },
    { t: 6.05, d: 0.55, w: 'ooo', tipo: 'vocal', visema: 'boca_oh' }
  ];
  const ventanas = {
    bilabial: [[2.15, 2.22], [5.20, 5.27]],
    vocal_abierta: [[2.34, 2.56], [6.12, 6.50]],
    risa: [[3.58, 4.26]],
    caminata_prop: [[4.58, 7.25]]
  };
  if (_audioPatron8sUrlCache) return { url: _audioPatron8sUrlCache, duracion: 8.0, marcas: marcas, ventanas: ventanas };
  if (typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return { url: '', duracion: 8.0, marcas: marcas, ventanas: ventanas };
  }
  const sr = 22050, dur = 8.0, len = Math.floor(sr * dur);
  const segs = [
    { t0: 2.28, t1: 2.62, f0: 155, f1: 780, f2: 1220, amp: 0.68 },
    { t0: 2.84, t1: 3.34, f0: 150, f1: 470, f2: 910, amp: 0.64 },
    { t0: 3.56, t1: 3.74, f0: 170, f1: 810, f2: 1320, amp: 0.72 },
    { t0: 3.84, t1: 4.02, f0: 175, f1: 820, f2: 1340, amp: 0.70 },
    { t0: 4.12, t1: 4.32, f0: 168, f1: 790, f2: 1290, amp: 0.66 },
    { t0: 5.32, t1: 5.68, f0: 158, f1: 770, f2: 1240, amp: 0.66 },
    { t0: 6.06, t1: 6.60, f0: 144, f1: 450, f2: 860, amp: 0.62 }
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
        const edge = Math.min(1, (t - g.t0) / 0.03, (g.t1 - t) / 0.03);
        val = (Math.sin(2 * Math.PI * g.f0 * t) * 0.40 + Math.sin(2 * Math.PI * g.f1 * t) * 0.38 + Math.sin(2 * Math.PI * g.f2 * t) * 0.22) * g.amp * edge;
        break;
      }
    }
    const clamped = Math.max(-0.95, Math.min(0.95, val));
    dv.setInt16(pos, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    pos += 2;
  }
  _audioPatron8sUrlCache = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  return { url: _audioPatron8sUrlCache, duracion: 8.0, marcas: marcas, ventanas: ventanas };
}

export function crearGuionPruebaIntegrada8sV3(personaje, opts) {
  const o = opts || {};
  const perId = (personaje && personaje.id) || 'per_v3';
  const perfilId = PERFILES_PRODUCCION_V3[o.perfil] ? o.perfil : 'noticiero';
  const propId = String(o.propId || 'microfono').trim();
  const esPatron = Boolean(PROPS_PATRON_V3[propId]);
  const ac = propId ? normalizarAcoplePropV3(personaje, propId) : null;
  const aud = crearAudioPatronIntegrado8sV3();
  const evs = [
    { t: 0.00, actorId: perId, angulo: 'frente', cabeza: 'cabeza_frente', mirada: 'camara', ojos: 'neutro', cejas: 'cejas_neutro' },
    { t: 0.65, actorId: perId, angulo: '3_4_der', cabeza: 'cabeza_base', mirada: 'interlocutor' },
    { t: 1.30, actorId: perId, angulo: 'perfil_der', cabeza: 'cabeza_perfil', mirada: 'interlocutor' },
    { t: 1.85, actorId: perId, angulo: 'frente', cabeza: 'cabeza_frente', mirada: 'camara' },
    { t: 2.75, actorId: perId, cejas: 'cejas_duda_izq', mirada: 'camara' },
    { t: 3.50, dur: 0.90, actorId: perId, actuacion: 'reir', ojos: 'feliz', mirada: 'camara' },
    Object.assign({ t: 4.50, dur: 2.85, actorId: perId, angulo: '3_4_der', cabeza: 'cabeza_base', actuacion: 'caminar', ojos: 'neutro', cejas: 'cejas_neutro', manoTras: 'abierta', mirada: 'camara' }, o.perfilCaminata ? { caminata: o.perfilCaminata } : (o.estiloCaminata ? { estiloCaminata: o.estiloCaminata } : {})),
    { t: 7.35, dur: 0.65, actorId: perId, angulo: 'frente', cabeza: 'cabeza_frente', actuacion: 'ninguna', mirada: 'camara' }
  ];
  if (perfilId === 'completo_360') {
    evs.splice(3, 0,
      { t: 1.52, actorId: perId, angulo: 'espalda_3_4_der', cabeza: 'cabeza_espalda_3_4' },
      { t: 1.70, actorId: perId, angulo: 'espalda', cabeza: 'cabeza_espalda' }
    );
    evs.splice(evs.length - 1, 0,
      { t: 5.32, actorId: perId, angulo: 'perfil_der', cabeza: 'cabeza_perfil', mirada: 'interlocutor' },
      { t: 5.66, actorId: perId, angulo: 'perfil_izq', cabeza: 'cabeza_perfil', mirada: 'interlocutor' },
      { t: 6.04, actorId: perId, angulo: '3_4_der', cabeza: 'cabeza_base', mirada: 'camara' },
      { t: 6.58, actorId: perId, angulo: 'espalda_3_4_der', cabeza: 'cabeza_espalda_3_4' },
      { t: 6.96, actorId: perId, angulo: 'espalda', cabeza: 'cabeza_espalda' }
    );
  }
  const actorCfg = {
    id: perId, posicion: 'centro', cabeza: 'cabeza_frente', cuerpo: 'cuerpo_frente',
    angulo: 'frente', ojos: 'neutro', cejas: 'cejas_neutro', boca: 'boca_cerrada',
    mirada: 'camara', brazo: 'auto', brazoTras: 'auto', modoManos: 'rig_dedos',
    mano: ac ? ac.poseMano : 'agarre_cilindro', manoTras: 'relajada',
    rotBrazo: ac ? ac.rotBrazo : -16, rotAntebrazo: ac ? ac.rotAntebrazo : -68,
    propPatronV3: esPatron ? propId : '',
    acc: (!esPatron && propId && propId.indexOf('acc_') === 0) ? propId : '',
    prop: (!esPatron && propId && propId.indexOf('acc_') !== 0) ? propId : '',
    escala: 1
  };
  const escena = {
    id: 'v3_prueba_8s_' + perfilId,
    modo: 'rig', actor: perId, hablante: perId, camara: 'centro',
    duracion: 8.0, texto: 'Mama, ¿como? Jajaja, papa ooo.',
    marcas_voz: aud.marcas, audio_url: o.audioUrl || aud.url,
    vida_auto: true, cine_fx: false, on2s: false,
    actores: [actorCfg], eventos_actuacion: evs
  };
  const episodio = { id: 'ep_v3_banco_8s', aspecto: '9:16', idioma_activo: 'es', modo_lipsync: 'visemas', cine_fx: false, on2s: false, escenas: [escena] };
  return { version: PIRO_GUION_PRUEBA_V3_VERSION, perfil: PERFILES_PRODUCCION_V3[perfilId], propId: propId, duracion: 8.0, fps: 24, totalCuadros: 192, audio: aud, episodio: episodio, escena: escena };
}

export function medirBBoxSiluetaCanvasV3(ctx, W, H, bgRgb) {
  if (!ctx || !W || !H) return { ok: false, motivo: 'Sin contexto 2D' };
  try {
    const d = ctx.getImageData(0, 0, W, H).data;
    const bg = Array.isArray(bgRgb) ? bgRgb : [13, 17, 23];
    let minX = W, minY = H, maxX = -1, maxY = -1, px = 0;
    for (let y = 0; y < H; y += 2) {
      const ro = y * W;
      for (let x = 0; x < W; x += 2) {
        const i = (ro + x) * 4;
        if (d[i + 3] < 20) continue;
        if ((Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2])) > 26) {
          px++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || px < 25) return { ok: true, vacio: true, x: 0, y: 0, w: 0, h: 0, cx: 0, cy: 0, px: px };
    return { ok: true, vacio: false, x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1, cx: Math.round((minX + maxX) / 2), cy: Math.round((minY + maxY) / 2), px: px };
  } catch (e) {
    return { ok: false, motivo: 'Canvas sin lectura RGBA (CORS)' };
  }
}

function calcularDependenciasSelloIntegradoV3(personaje, perfilId, propId) {
  const perf = PERFILES_PRODUCCION_V3[perfilId] || PERFILES_PRODUCCION_V3.noticiero;
  const estFirmas = {};
  perf.vistas.forEach(function(vid) {
    estFirmas[vid] = {};
    const v = obtenerVistaDefV3(vid);
    ESTACIONES_V3.forEach(function(e) {
      if (e.requiereCara && !v.tieneCara) return;
      const f = calcularFirmasEstacionV3(personaje, vid, e.id);
      const _depEst = { maestra_sha: f.maestra_sha, molde_sha: f.molde_sha, piezas_sha: f.piezas_sha, reuso_hash: f.reuso_hash, rom_hash: f.rom_hash, estilo_mano_hash: f.estilo_mano_hash, estilo_ojos_hash: f.estilo_ojos_hash, perfil_vocal_hash: f.perfil_vocal_hash };
      if (f.perfil_caminata_hash) _depEst.perfil_caminata_hash = f.perfil_caminata_hash;
      estFirmas[vid][e.id] = _depEst;
    });
  });
  return {
    perfil: perf.id,
    vistas: perf.vistas.slice(),
    prop_hash: hashCortoObjV3(propId ? normalizarAcoplePropV3(personaje, propId) : {}),
    estaciones: estFirmas
  };
}

export function capturarHuellaCorridaIntegradaV3(personaje, opts) {
  const o = opts || {};
  const p = personaje || {};
  const ctxP = (p._contexto_v3 && typeof p._contexto_v3 === 'object') ? p._contexto_v3 : {};
  const perf = PERFILES_PRODUCCION_V3[o.perfil] || PERFILES_PRODUCCION_V3.noticiero;
  const propId = String(o.propId || 'microfono').trim();
  const deps = calcularDependenciasSelloIntegradoV3(p, perf.id, propId);
  const base = {
    personaje_id: String(p.id || ''),
    proyecto_id: normSlugV3(o.proyectoId || ctxP.proyecto || ''),
    fuente: String(o.fuente || ctxP.fuente || ''),
    lote_id: normSlugV3(o.loteId || ctxP.lote || ''),
    perfil: perf.id,
    prop_id: propId,
    motor_version: PIRO_V3_MOTOR_VERSION,
    compositor_version: String(o.compositorVersion || ''),
    guion_prueba_version: PIRO_GUION_PRUEBA_V3_VERSION,
    dependencias: deps
  };
  base.huella_hash = hashCortoObjV3(base);
  return base;
}

export function compararHuellaCorridaIntegradaV3(hA, hB) {
  const mots = [];
  if (!hA || !hB) return { igual: false, motivos: ['Falta huella inmutable de corrida'] };
  const campos = [
    ['personaje_id', 'Cambio de personaje'],
    ['proyecto_id', 'Cambio de proyecto'],
    ['fuente', 'Cambio de fuente'],
    ['lote_id', 'Cambio de lote'],
    ['perfil', 'Cambio de perfil de sello'],
    ['prop_id', 'Cambio de objeto/prop probado'],
    ['motor_version', 'Cambio de motor V3'],
    ['compositor_version', 'Cambio de compositor'],
    ['guion_prueba_version', 'Cambio de guion de prueba 8s']
  ];
  campos.forEach(function(c) {
    if (String(hA[c[0]] || '') !== String(hB[c[0]] || '')) mots.push(c[1] + ' (' + (hA[c[0]] || '?') + '->' + (hB[c[0]] || '?') + ')');
  });
  const dA = hA.dependencias || {}, dB = hB.dependencias || {};
  if (dA.prop_hash !== dB.prop_hash) mots.push('Cambio acople de prop (' + (hB.prop_id || 'prop') + ')');
  const vistas = Array.from(new Set((dA.vistas || []).concat(dB.vistas || [])));
  vistas.forEach(function(vid) {
    const eA = (dA.estaciones && dA.estaciones[vid]) || {};
    const eB = (dB.estaciones && dB.estaciones[vid]) || {};
    const eIds = Array.from(new Set(Object.keys(eA).concat(Object.keys(eB))));
    eIds.forEach(function(eid) {
      if (JSON.stringify(eA[eid] || {}) !== JSON.stringify(eB[eid] || {})) mots.push('Cambio dependencia en ' + vid + '/' + eid);
    });
  });
  return { igual: mots.length === 0, motivos: mots };
}

export function evaluarResultadoPruebaIntegrada8sV3(muestras, ctx) {
  const c = ctx || {};
  const fps = Math.max(1, Number(c.fps) || 24);
  const durEsperada = Math.max(0.5, Number(c.duracionSeg) || 8.0);
  const esperadosCuadros = Math.max(1, Number(c.esperadosCuadros) || Math.round(durEsperada * fps));
  const arr = Array.isArray(muestras) ? muestras : [];
  const perfDef = PERFILES_PRODUCCION_V3[c.perfil] || PERFILES_PRODUCCION_V3.noticiero;
  const crearRegla = function(id, nom, estRet) {
    return { id: id, nom: nom, estacionRetorno: estRet, estado: 'aprobado', primerCuadro: null, peorCuadro: null, duracionCuadros: 0, duracionSeg: 0, maxError: 0, vista: '', pieza: '', pivote: '', motivos: [], _frames: new Set() };
  };
  const marcar = function(reg, est, fIdx, tSeg, errVal, info) {
    if (est === 'fallo') reg.estado = 'fallo';
    else if (est === 'no_verificable' && reg.estado !== 'fallo') reg.estado = 'no_verificable';
    const fk = Number.isFinite(Number(fIdx)) ? Number(fIdx) : -1;
    if (fk >= 0 && !reg._frames.has(fk)) {
      reg._frames.add(fk);
      reg.duracionCuadros = reg._frames.size;
      reg.duracionSeg = Number((reg.duracionCuadros / fps).toFixed(2));
    }
    if (reg.primerCuadro === null) reg.primerCuadro = { cuadro: Math.max(0, fk), t: Number((tSeg || 0).toFixed(2)) };
    const evN = Number.isFinite(Number(errVal)) ? Number(errVal) : 1;
    if (reg.peorCuadro === null || evN >= reg.maxError) {
      reg.maxError = Number(evN.toFixed(2));
      reg.peorCuadro = { cuadro: Math.max(0, fk), t: Number((tSeg || 0).toFixed(2)), valor: reg.maxError };
      if (info && info.vista) reg.vista = info.vista;
      if (info && info.pieza) reg.pieza = info.pieza;
      if (info && info.pivote) reg.pivote = info.pivote;
    }
    if (info && info.motivo && reg.motivos.indexOf(info.motivo) < 0 && reg.motivos.length < 5) reg.motivos.push(info.motivo);
  };
  const rVistas = crearRegla('vistas_sin_sustitucion', 'Vistas y segmentos efectivos sin sustituciones', 'base');
  const rSilueta = crearRegla('continuidad_giro_silueta', 'Continuidad de silueta al girar', 'base');
  const rBrazos = crearRegla('pivotes_calibrados_brazos', 'Pivotes calibrados de brazos', 'brazos_dojo');
  const rPiernas = crearRegla('piernas_contacto_patinaje', 'Piernas: tobillo, apoyo y deriva en suelo', 'piernas_rom');
  const rManos = crearRegla('agarre_prop_y_mano_libre', 'Manos 5D: agarre relativo (pos/rot/esc) + mano libre', 'manos_5d');
  const rRostro = crearRegla('ojos_mirada_trufa_1a1', 'Rostro: ojos visibles, parpadeo, mirada y trufa 1:1', 'rostro_miradas');
  const rBocas = crearRegla('bocas_bilabial_risa', 'Bocas: bilabiales, vocales y boca de risa', 'bocas_escena');

  const vistosCuadros = new Set();
  const cobProblemas = [];
  if (arr.length !== esperadosCuadros) {
    cobProblemas.push('Cantidad de cuadros ' + arr.length + ' != ' + esperadosCuadros);
  }
  for (let ci = 0; ci < arr.length; ci++) {
    const mc = arr[ci];
    const fc = Number(mc && mc.cuadro);
    const tc = Number(mc && mc.t);
    if (!Number.isInteger(fc) || fc < 0 || fc >= esperadosCuadros) {
      cobProblemas.push('Cuadro fuera de rango en pos ' + ci + ': ' + String(mc && mc.cuadro));
      break;
    }
    if (vistosCuadros.has(fc)) {
      cobProblemas.push('Cuadro duplicado: f' + fc);
      break;
    }
    vistosCuadros.add(fc);
    if (fc !== ci) {
      cobProblemas.push('Secuencia desordenada o con hueco en pos ' + ci + ' (recibido f' + fc + ')');
      break;
    }
    const tEsp = fc / fps;
    if (!Number.isFinite(tc) || Math.abs(tc - tEsp) > 0.0025) {
      cobProblemas.push('Tiempo desfasado en f' + fc + ' (' + String(mc && mc.t) + ' vs ' + tEsp.toFixed(4) + ')');
      break;
    }
  }
  const coberturaValida = cobProblemas.length === 0 && vistosCuadros.size === esperadosCuadros;
  if (!coberturaValida) {
    marcar(rVistas, 'no_verificable', arr.length, arr.length / fps, Math.max(1, Math.abs(esperadosCuadros - vistosCuadros.size)), { motivo: 'Cobertura invalida 0..' + (esperadosCuadros - 1) + ': ' + cobProblemas[0] });
  }

  let prev = null, minMirX = 9, maxMirX = -9, minBrDel = 999, maxBrDel = -999, minBrTras = 999, maxBrTras = -999;
  let relBaseProp = null, nFramesProp = 0, nFramesPropTel = 0;
  let nFramesOjosVisibles = 0, nFramesParpadeo = 0, nFramesMirada = 0;
  let nFramesBilabial = 0, nFramesVocalAbierta = 0, nFramesRisa = 0;
  let huboCambioVista = false, lecturaSiluetaOk = false;
  let apoyoActivoPie = '', apoyoInicio = null;
  const _camSum = { frames: 0, framesLat: 0, framesProf: 0, estilo: 'normal', ritmo: 1, cadenciaPasosSeg: 0, velLatSum: 0, velLatMax: 0, pasoSum: 0, velProfMax: 0 };
  const vistasObservadas = new Set();

  for (let i = 0; i < arr.length; i++) {
    const m = arr[i], d = m && m.diagActor;
    const f = Number.isFinite(Number(m && m.cuadro)) ? Number(m.cuadro) : i;
    const t = Number.isFinite(Number(m && m.t)) ? Number(m.t) : (f / fps);
    const vAct = (m && m.vista) || '3_4';
    const vDefAct = obtenerVistaDefV3(vAct);
    vistasObservadas.add(vDefAct.id);
    if (!d) {
      marcar(rVistas, 'no_verificable', f, t, 1, { vista: vDefAct.id, motivo: 'Sin diagnóstico de actor en cuadro ' + f });
      prev = m; continue;
    }
    if (d.cabezaFallback || d.cuerpoFallback || d.cabezaEfectiva === 'ninguna' || d.cuerpoEfectivo === 'ninguna') {
      marcar(rVistas, 'fallo', f, t, 1, { vista: vDefAct.id, pieza: d.cabezaFallback ? d.cabezaSolicitada : d.cuerpoSolicitado, motivo: 'Sustitución/ausencia: ' + d.cabezaSolicitada + '->' + d.cabezaEfectiva + ' / ' + d.cuerpoSolicitado + '->' + d.cuerpoEfectivo });
    }
    if (d.segmentosEfectivos) {
      Object.keys(d.segmentosEfectivos).forEach(function(sk) {
        const sg = d.segmentosEfectivos[sk];
        if (!sg || sg.visibilidad === 'oculto') return;
        if (sg.origen === 'reuso_no_autorizado') marcar(rVistas, 'fallo', f, t, 1, { vista: vDefAct.id, pieza: sk, motivo: 'Segmento con reuso no autorizado: ' + (sg.motivo || sk) });
      });
    }
    if (m.silueta && m.silueta.ok === false) {
      marcar(rSilueta, 'no_verificable', f, t, 1, { vista: vDefAct.id, motivo: m.silueta.motivo || 'Silueta no legible' });
    } else if (m.silueta && m.silueta.ok && !m.silueta.vacio) {
      lecturaSiluetaOk = true;
      const cambioVistaOFlip = Boolean(prev && prev.diagActor && (prev.diagActor.cabezaEfectiva !== d.cabezaEfectiva || Boolean(prev.diagActor.flipX) !== Boolean(d.flipX)));
      const enVentanaGiro = Boolean(d.suelo && d.suelo.enVentanaGiro);
      if (prev && prev.diagActor && prev.silueta && prev.silueta.ok && !prev.silueta.vacio && (cambioVistaOFlip || enVentanaGiro)) {
        if (cambioVistaOFlip) huboCambioVista = true;
        const dTop = Math.abs(m.silueta.y - prev.silueta.y);
        const dCx = Math.abs(m.silueta.cx - prev.silueta.cx);
        const ratioH = Math.abs(m.silueta.h - prev.silueta.h) / Math.max(1, prev.silueta.h);
        if (dTop > 22 || dCx > 32 || ratioH > 0.16) {
          marcar(rSilueta, 'fallo', f, t, Math.max(dTop, dCx), { vista: vDefAct.id, pieza: d.cabezaEfectiva, motivo: 'Salto de silueta al girar (' + prev.diagActor.cabezaEfectiva + '->' + d.cabezaEfectiva + ': ΔY=' + dTop + 'px ΔX=' + dCx + 'px)' });
        }
      }
    }
    const po = d.pivotesOrigen || null;
    const trasVisBr = Boolean(d.segmentosEfectivos && d.segmentosEfectivos.brazo_tras_sup && d.segmentosEfectivos.brazo_tras_sup.visibilidad === 'visible');
    const trasVisPr = Boolean(d.segmentosEfectivos && d.segmentosEfectivos.pierna_tras_sup && d.segmentosEfectivos.pierna_tras_sup.visibilidad === 'visible');
    if (!po) {
      marcar(rBrazos, 'no_verificable', f, t, 1, { vista: vDefAct.id, motivo: 'Sin telemetría pivotesOrigen' });
    } else {
      const reqBr = (vDefAct.id === 'perfil' && !trasVisBr) ? ['hombroDel', 'codoDel', 'manoDel'] : ['hombroDel', 'codoDel', 'manoDel', 'hombroTras', 'codoTras', 'manoTras'];
      reqBr.forEach(function(pk) {
        if (po[pk] === 'default') marcar(rBrazos, 'fallo', f, t, 1, { vista: vDefAct.id, pivote: pk, motivo: 'Pivote ' + pk + ' en default (' + vDefAct.id + ')' });
      });
    }
    if (d.piernas && d.piernas.tobilloDel) {
      if (d.piernas.tobilloDel.origen === 'default') marcar(rPiernas, 'fallo', f, t, 1, { vista: vDefAct.id, pivote: 'tobillo_delantero', motivo: 'tobillo_delantero en default (' + vDefAct.id + ')' });
      if ((vDefAct.id !== 'perfil' || trasVisPr) && d.piernas.tobilloTras && d.piernas.tobilloTras.origen === 'default') marcar(rPiernas, 'fallo', f, t, 1, { vista: vDefAct.id, pivote: 'tobillo_trasero', motivo: 'tobillo_trasero en default (' + vDefAct.id + ')' });
    } else {
      marcar(rPiernas, 'no_verificable', f, t, 1, { vista: vDefAct.id, motivo: 'Sin telemetría de tobillos' });
    }
    if (!d.suelo || !d.suelo.suelaMundo || !Number.isFinite(d.suelo.suelaMundo.x) || !Number.isFinite(d.suelo.suelaMundo.y)) {
      marcar(rPiernas, 'no_verificable', f, t, 1, { vista: vDefAct.id, motivo: 'Sin telemetría de suelo en coordenadas de mundo' });
      apoyoActivoPie = ''; apoyoInicio = null;
    } else if (d.suelo.pieApoyo === 'vuelo' && (!d.suelo.enVuelo || (d.suelo.origenDel !== undefined && Math.abs(Number(d.suelo.gapPx) || 0) <= 1.0))) {
      marcar(rPiernas, 'fallo', f, t, 1, { vista: vDefAct.id, pivote: 'suela_vuelo', motivo: 'Clasificado en vuelo con gap vertical 0 px (sin despegue real)' });
      apoyoActivoPie = ''; apoyoInicio = null;
    } else if (Number(d.suelo.ikErrReachPx) > 3.0) {
      marcar(rPiernas, 'fallo', f, t, Number(d.suelo.ikErrReachPx), { vista: vDefAct.id, pivote: 'ik_alcance', motivo: 'Objetivo IK fuera de alcance (' + Number(d.suelo.ikErrReachPx).toFixed(2) + 'px)' });
      apoyoActivoPie = ''; apoyoInicio = null;
    } else if (!d.suelo.enVuelo && d.suelo.pieApoyo !== 'vuelo') {
      const _cdAct = d.suelo.caminataDiag || null;
      if (_cdAct) {
        _camSum.frames++;
        _camSum.estilo = _cdAct.estilo || _camSum.estilo;
        _camSum.ritmo = Number(_cdAct.ritmo) || _camSum.ritmo;
        _camSum.cadenciaPasosSeg = Number(_cdAct.cadenciaPasosSeg) || _camSum.cadenciaPasosSeg;
        const _vPx = Number(_cdAct.velocidadMundoPxSeg) || 0;
        const _pPx = Number(_cdAct.longitudPasoPx) || 0;
        if (vDefAct.id === 'frente' || vDefAct.id === 'espalda') {
          _camSum.framesProf++;
          _camSum.velProfMax = Math.max(_camSum.velProfMax, Math.abs(_vPx));
          if (Math.abs(_vPx) > 0.1) marcar(rPiernas, 'fallo', f, t, Math.abs(_vPx), { vista: vDefAct.id, pivote: 'velocidad_profundidad', motivo: 'Velocidad lateral no nula en ' + vDefAct.id + ': ' + _vPx.toFixed(2) + 'px/s' });
        } else {
          _camSum.framesLat++;
          _camSum.velLatSum += _vPx;
          _camSum.velLatMax = Math.max(_camSum.velLatMax, _vPx);
          _camSum.pasoSum += _pPx;
        }
      }
      const gAbs = Math.abs(Number(d.suelo.gapPx) || 0);
      if (gAbs > 3.0) marcar(rPiernas, 'fallo', f, t, gAbs, { vista: vDefAct.id, pivote: 'suela_' + d.suelo.pieApoyo, motivo: 'Separación vertical en apoyo: Δ' + gAbs.toFixed(1) + 'px' });
      if (d.suelo.pieApoyo === 'delantero' || d.suelo.pieApoyo === 'trasero') {
        const sAct = d.suelo.suelaMundo;
        if (apoyoActivoPie !== d.suelo.pieApoyo || !apoyoInicio) {
          apoyoActivoPie = d.suelo.pieApoyo;
          apoyoInicio = { x: sAct.x, y: sAct.y };
        } else {
          const prevS = (prev && prev.diagActor && prev.diagActor.suelo && prev.diagActor.suelo.suelaMundo) ? prev.diagActor.suelo.suelaMundo : null;
          const stepSlip = prevS ? Math.abs(sAct.x - prevS.x) : 0;
          const acumSlip = Math.hypot(sAct.x - apoyoInicio.x, sAct.y - apoyoInicio.y);
          if (stepSlip > 3.0 || acumSlip > 3.0) {
            const errSlip = Math.max(stepSlip, acumSlip);
            const motSlip = (stepSlip > 3.0 && acumSlip > 3.0)
              ? ('Patinaje y deriva en apoyo (' + apoyoActivoPie + '): ' + stepSlip.toFixed(1) + 'px/f, acum ' + acumSlip.toFixed(1) + 'px')
              : (stepSlip > 3.0
                ? ('Patinaje de pie en apoyo (' + apoyoActivoPie + '): ' + stepSlip.toFixed(1) + 'px/f')
                : ('Deriva acumulada en apoyo (' + apoyoActivoPie + '): ' + acumSlip.toFixed(1) + 'px'));
            marcar(rPiernas, 'fallo', f, t, errSlip, { vista: vDefAct.id, pivote: 'suela_' + apoyoActivoPie, motivo: motSlip });
          }
        }
      } else {
        apoyoActivoPie = ''; apoyoInicio = null;
      }
    } else {
      apoyoActivoPie = ''; apoyoInicio = null;
    }
    if (m.esperaProp) {
      nFramesProp++;
      const pa = d.propAnclaje;
      if (!pa) {
        marcar(rManos, 'no_verificable', f, t, 1, { vista: vDefAct.id, pieza: c.propId || 'prop', motivo: 'Sin telemetría propAnclaje en caminata' });
      } else if (!pa.dibujado) {
        marcar(rManos, 'fallo', f, t, 1, { vista: vDefAct.id, pieza: pa.propId || c.propId || 'prop', motivo: 'Objeto no dibujado en mano durante caminata' });
      } else if (![pa.relDx, pa.relDy, pa.relRot, pa.relEscala, pa.munecaX, pa.munecaY, pa.munecaRot].every(Number.isFinite)) {
        marcar(rManos, 'fallo', f, t, 1, { vista: vDefAct.id, pieza: pa.propId || 'prop', motivo: 'Transformación aplicada de prop inválida/NaN' });
      } else {
        nFramesPropTel++;
        if (!relBaseProp) relBaseProp = { dx: pa.relDx, dy: pa.relDy, rot: pa.relRot, escala: pa.relEscala };
        const dPosRot = Math.max(Math.abs(pa.relDx - relBaseProp.dx), Math.abs(pa.relDy - relBaseProp.dy), Math.abs(pa.relRot - relBaseProp.rot));
        const dEsc = Math.abs(pa.relEscala - relBaseProp.escala);
        if (dPosRot > 1.0) marcar(rManos, 'fallo', f, t, dPosRot, { vista: vDefAct.id, pieza: pa.propId, motivo: 'Desfase relativo objeto-mano: ' + dPosRot.toFixed(1) });
        if (dEsc > 0.02) marcar(rManos, 'fallo', f, t, dEsc, { vista: vDefAct.id, pieza: pa.propId, motivo: 'Cambio inesperado de escala en objeto: ' + relBaseProp.escala.toFixed(2) + '->' + pa.relEscala.toFixed(2) });
      }
      if (d.angulosBrazos && Number.isFinite(d.angulosBrazos.rotBrazo) && Number.isFinite(d.angulosBrazos.rotBrazoTras)) {
        minBrDel = Math.min(minBrDel, d.angulosBrazos.rotBrazo); maxBrDel = Math.max(maxBrDel, d.angulosBrazos.rotBrazo);
        minBrTras = Math.min(minBrTras, d.angulosBrazos.rotBrazoTras); maxBrTras = Math.max(maxBrTras, d.angulosBrazos.rotBrazoTras);
      }
    }
    if (vDefAct.tieneCara) {
      const ojEf = String(d.ojosEfectivos || '');
      if (!ojEf || ojEf === 'ninguno') {
        marcar(rRostro, 'fallo', f, t, 1, { vista: vDefAct.id, pieza: 'ojos_' + vDefAct.id, motivo: 'Ojos solicitados ausentes en vista facial (' + vDefAct.id + ')' });
      } else if (ojEf.indexOf('cerrad') >= 0) {
        nFramesParpadeo++;
      } else {
        nFramesOjosVisibles++;
        if (t <= 2.0) {
          nFramesMirada++;
          if (!d.ojosPupilas) marcar(rRostro, 'fallo', f, t, 1, { vista: vDefAct.id, pieza: ojEf, motivo: 'Sin pupila dinámica en ' + ojEf });
          if (d.miradaVec && Number.isFinite(d.miradaVec.x)) { minMirX = Math.min(minMirX, d.miradaVec.x); maxMirX = Math.max(maxMirX, d.miradaVec.x); }
        }
      }
    }
    if (m.esperaBilabial) {
      nFramesBilabial++;
      const bkB = String(d.bocaEfectiva || '');
      if (bkB.indexOf('cerrada') < 0 && bkB.indexOf('mbp') < 0) marcar(rBocas, 'fallo', f, t, 1, { vista: vDefAct.id, pieza: bkB, motivo: 'Bilabial sin cierre (' + bkB + ')' });
    }
    if (m.esperaVocalAbierta) {
      nFramesVocalAbierta++;
      const bkA = String(d.bocaEfectiva || '');
      if (bkA === 'ninguno' || bkA.indexOf('cerrada') >= 0 || bkA.indexOf('mbp') >= 0 || d.bocaFallback) {
        marcar(rBocas, 'fallo', f, t, 1, { vista: vDefAct.id, pieza: bkA, motivo: 'Vocal abierta falló o usó otra vista (' + bkA + ')' });
      }
    }
    if (m.esperaRisa) {
      nFramesRisa++;
      const bkR = String(d.bocaEfectiva || '');
      const ojR = String(d.ojosEfectivos || '');
      if (ojR.indexOf('feliz') < 0) marcar(rBocas, 'fallo', f, t, 1, { vista: vDefAct.id, pieza: ojR || 'ojos', motivo: 'Risa sin expresión feliz en ojos (' + ojR + ')' });
      if ((bkR.indexOf('risa') < 0 && bkR.indexOf('carcajada') < 0) || d.bocaFallback) {
        marcar(rBocas, 'fallo', f, t, 1, { vista: vDefAct.id, pieza: bkR || 'boca_risa', motivo: 'Risa sin boca de risa efectiva (' + bkR + ')' });
      }
    }
    prev = m;
  }

  perfDef.vistas.forEach(function(vReq) {
    if (!vistasObservadas.has(vReq)) marcar(rVistas, 'no_verificable', 0, 0, 1, { vista: vReq, motivo: 'Vista requerida del perfil no cubierta en la corrida: ' + vReq });
  });
  if (!lecturaSiluetaOk) marcar(rSilueta, 'no_verificable', 0, 0, 1, { motivo: 'No se pudo medir silueta en lienzo' });
  if (!huboCambioVista) marcar(rSilueta, 'no_verificable', 0, 0, 1, { motivo: 'No hubo cambio de vista efectivo en el recorrido' });
  if (nFramesProp === 0 || nFramesPropTel < 4) {
    marcar(rManos, 'no_verificable', 0, 4.5, 1, { motivo: 'Sin cobertura suficiente de caminata con telemetría válida de prop' });
  } else {
    if ((maxBrTras - minBrTras) < 2.5) marcar(rManos, 'fallo', arr[arr.length - 1].cuadro, 6.0, 0, { vista: '3_4', pivote: 'hombro_trasero', motivo: 'Brazo libre sin movimiento independiente en caminata' });
    if ((maxBrDel - minBrDel) > 26) marcar(rManos, 'fallo', arr[arr.length - 1].cuadro, 6.0, maxBrDel - minBrDel, { vista: '3_4', pivote: 'hombro_delantero', motivo: 'Brazo portador de prop oscila en exceso (' + (maxBrDel - minBrDel).toFixed(1) + '°)' });
  }
  if (nFramesOjosVisibles === 0 || nFramesMirada === 0) {
    marcar(rRostro, 'no_verificable', 0, 0, 1, { vista: 'frente', motivo: 'Cero cuadros con ojos visibles para verificar mirada' });
  } else {
    if (nFramesParpadeo === 0) marcar(rRostro, 'fallo', 0, 0.7, 1, { vista: 'frente', motivo: 'No se observó ningún cuadro de parpadeo real (ojos_cerrados)' });
    if ((maxMirX - minMirX) < 0.12) marcar(rRostro, 'fallo', 0, 0.7, maxMirX - minMirX, { vista: 'frente', motivo: 'Pupila sin recorrido medible entre cámara e interlocutor' });
  }
  const aud1a1 = c.auditorias1a1PorVista || {};
  perfDef.vistas.forEach(function(vid) {
    const vd = obtenerVistaDefV3(vid);
    if (!vd.tieneCara) return;
    const aV = aud1a1[vid] || null;
    if (!aV || aV.estadoAuto === 'no_verificable') marcar(rRostro, 'no_verificable', 0, 0, 1, { vista: vid, pieza: vd.cabeza, motivo: 'Trufa 1:1 RGBA no verificable en ' + vid });
    else if (aV.estadoAuto !== 'aprobado') marcar(rRostro, 'fallo', 0, 0, (aV.trufaCabezaVsMaestra && aV.trufaCabezaVsMaestra.diffPx) || 1, { vista: vid, pieza: vd.cabeza, motivo: 'Trufa 1:1 RGBA falló en ' + vid });
  });
  if (c.sinAudioDecodificado || nFramesBilabial === 0 || nFramesVocalAbierta === 0 || nFramesRisa === 0) {
    marcar(rBocas, 'no_verificable', 0, 2.2, 1, { motivo: 'Cobertura de audio/ventanas incompleta (bilabial:' + nFramesBilabial + ', vocal:' + nFramesVocalAbierta + ', risa:' + nFramesRisa + ')' });
  }
  const reglas = [rVistas, rSilueta, rBrazos, rPiernas, rManos, rRostro, rBocas].map(function(rg) {
    const cl = Object.assign({}, rg);
    delete cl._frames;
    return cl;
  });
  const hayFallo = reglas.some(function(r) { return r.estado === 'fallo'; });
  const hayNoVer = reglas.some(function(r) { return r.estado === 'no_verificable'; });
  return {
    estado: hayFallo ? 'fallo' : (hayNoVer ? 'no_verificable' : 'aprobado'),
    perfil: perfDef.id,
    propId: c.propId || 'microfono',
    compositor_version: c.compositorVersion || '',
    guion_prueba_version: PIRO_GUION_PRUEBA_V3_VERSION,
    motor_version: PIRO_V3_MOTOR_VERSION,
    fps: fps,
    totalCuadros: arr.length,
    esperadosCuadros: esperadosCuadros,
    cobertura_exacta: { ok: coberturaValida, unicos: vistosCuadros.size, esperados: esperadosCuadros, problemas: cobProblemas.slice(0, 4) },
    huella_corrida: c.huellaCorrida || null,
    resumen_caminata: _camSum.frames ? { estilo: _camSum.estilo, ritmo: _camSum.ritmo, cadenciaPasosSeg: _camSum.cadenciaPasosSeg, framesMedidos: _camSum.frames, framesLateral: _camSum.framesLat, framesProfundidad: _camSum.framesProf, velocidadMundoPxSegProm: _camSum.framesLat ? Number((_camSum.velLatSum / _camSum.framesLat).toFixed(2)) : 0, velocidadMundoPxSegMax: Number(_camSum.velLatMax.toFixed(2)), longitudPasoPxProm: _camSum.framesLat ? Number((_camSum.pasoSum / _camSum.framesLat).toFixed(2)) : 0, velocidadProfundidadMaxPxSeg: Number(_camSum.velProfMax.toFixed(2)) } : null,
    reglas: reglas,
    fallos: reglas.filter(function(r) { return r.estado === 'fallo'; }),
    noVerificables: reglas.filter(function(r) { return r.estado === 'no_verificable'; })
  };
}

export function construirSelloIntegradoV3(personaje, perfilId, propId, compositorVersion, resPrueba8s, checksVisuales) {
  const perf = PERFILES_PRODUCCION_V3[perfilId] || PERFILES_PRODUCCION_V3.noticiero;
  const cert = evaluarCertificacionV3Personaje(personaje, perf.vistas);
  if (!cert.okTodas) throw new Error('Faltan estaciones vigentes en ' + perf.nom + ': ' + cert.faltantesResumen);
  if (!resPrueba8s || resPrueba8s.estado !== 'aprobado') {
    throw new Error('Prueba integrada 8s debe estar en APROBADO (actual: ' + ((resPrueba8s && resPrueba8s.estado) || 'ausente') + ')');
  }
  const cobS = resPrueba8s.cobertura_exacta;
  if (!cobS || cobS.ok !== true || cobS.unicos !== resPrueba8s.esperadosCuadros || resPrueba8s.totalCuadros !== resPrueba8s.esperadosCuadros) {
    throw new Error('La corrida 8s no cumple cobertura exacta 0..' + ((resPrueba8s.esperadosCuadros || 192) - 1) + ' sin huecos ni duplicados.');
  }
  if (!resPrueba8s.huella_corrida) {
    throw new Error('La corrida 8s no incluye huella inmutable de dependencias.');
  }
  const huellaActual = capturarHuellaCorridaIntegradaV3(personaje, { perfil: perf.id, propId: propId, compositorVersion: compositorVersion });
  const cmpH = compararHuellaCorridaIntegradaV3(resPrueba8s.huella_corrida, huellaActual);
  if (!cmpH.igual) {
    throw new Error('Evidencia no corresponde al estado actual: ' + cmpH.motivos.join('; '));
  }
  const ch = checksVisuales || {};
  if (!ch.sin_doble_contorno || !ch.gesto_natural) {
    throw new Error('Faltan confirmaciones visuales (sin doble contorno + gesto/agarre natural)');
  }
  return {
    aprobado: true,
    perfil: perf.id,
    perfil_nombre: perf.nom,
    es_360: perf.es360,
    vistas_cubiertas: perf.vistas.slice(),
    prop_probado: propId || 'microfono',
    motor_version: PIRO_V3_MOTOR_VERSION,
    compositor_version: String(compositorVersion || ''),
    guion_prueba_version: PIRO_GUION_PRUEBA_V3_VERSION,
    huella_corrida_hash: resPrueba8s.huella_corrida.huella_hash,
    dependencias: resPrueba8s.huella_corrida.dependencias,
    checks_visuales: { sin_doble_contorno: true, gesto_natural: true },
    resumen_8s: { estado: 'aprobado', totalCuadros: resPrueba8s.totalCuadros || 0, fps: resPrueba8s.fps || 24 },
    aprobado_en: new Date().toISOString()
  };
}

export function evaluarSelloIntegradoV3(personaje, perfilId, compositorVersionActual) {
  const perf = PERFILES_PRODUCCION_V3[perfilId] || PERFILES_PRODUCCION_V3.noticiero;
  const cert = evaluarCertificacionV3Personaje(personaje, perf.vistas);
  const sello = personaje && personaje.certificacion_v3 && personaje.certificacion_v3.sello_integrado && personaje.certificacion_v3.sello_integrado[perf.id];
  if (!sello || !sello.aprobado) {
    return { estado: 'pendiente', perfil: perf, motivos: cert.okTodas ? ['Falta ejecutar y sellar Prueba Base 8s'] : ['Estaciones pendientes: ' + cert.faltantesResumen], sello: null };
  }
  const motivos = [];
  if (sello.motor_version !== PIRO_V3_MOTOR_VERSION) motivos.push('Cambio motor (' + sello.motor_version + '->' + PIRO_V3_MOTOR_VERSION + ')');
  if (compositorVersionActual && sello.compositor_version !== compositorVersionActual) motivos.push('Cambio compositor (' + (sello.compositor_version || '?') + '->' + compositorVersionActual + ')');
  if (sello.guion_prueba_version !== PIRO_GUION_PRUEBA_V3_VERSION) motivos.push('Cambio guion de prueba 8s');
  if (!cert.okTodas) motivos.push('Estaciones vencidas/pendientes: ' + cert.faltantesResumen);
  const depAct = calcularDependenciasSelloIntegradoV3(personaje, perf.id, sello.prop_probado);
  const depPrev = sello.dependencias || {};
  if (depPrev.prop_hash !== depAct.prop_hash) motivos.push('Cambio acople de objeto (' + (sello.prop_probado || 'prop') + ')');
  perf.vistas.forEach(function(vid) {
    const pV = (depPrev.estaciones && depPrev.estaciones[vid]) || {};
    const aV = (depAct.estaciones && depAct.estaciones[vid]) || {};
    Object.keys(aV).forEach(function(eid) {
      if (JSON.stringify(pV[eid] || {}) !== JSON.stringify(aV[eid] || {})) motivos.push('Cambio dependencia en ' + vid + '/' + eid);
    });
  });
  return { estado: motivos.length === 0 ? 'vigente' : 'vencida', perfil: perf, motivos: motivos, sello: sello };
}

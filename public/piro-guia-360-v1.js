/**
 * =============================================================================
 * PIRO STUDIO · CONTRATO DE GUIA MAESTRA 360° v1.1
 * =============================================================================
 * Modulo ES puro (100% Offline-First, cero dependencias externas).
 *
 * Principios de contrato (CHG-398 Rev 2):
 *   1. Lienzo canonico unico 1000x1600 (5:8 vertical) con linea de suelo en
 *      Y=1480 y escala comun entre las 5 vistas base (0°, 45°, 90°, 135°, 180°).
 *   2. IDs anatomicos estables izquierda/derecha (`hombro_izq`, `hombro_der`,
 *      etc.) desacoplados de la convencion visual `delantero/trasero` de cada
 *      vista, con mapeo determinista por vista.
 *   3. Cero coercion `Number(null) -> 0`: pivotes ocultos, ocluidos o con
 *      coordenadas `null`/`undefined`/`''` se conservan en `null` explicito.
 *   4. Separacion estricta entre pivotes medidos (`pivotes_anatomicos`) y
 *      estimaciones derivadas de cajas (`estimaciones_derivadas`).
 *   5. Orden de capas (`orden_capas`) explicito por vista.
 *   6. Auditoria de consistencia estrictamente de DETECCION (`noModificaArte: true`).
 *   7. Persistencia aislada bajo `_guia_360` (canonica `pose_a/cuerpo_entero`)
 *      y `_guia_360_contextos[pose|encuadre]` (otros contextos), sin modificar
 *      `_moldes` ni `_moldes_estrictos` ni alterar `molde_sha`.
 * =============================================================================
 */

export const PIRO_GUIA_360_VERSION = 'guia-360-v1.1';

export const LIENZO_GUIA_360_DEF = {
  width: 1000,
  height: 1600,
  ySueloPx: 1480,
  proporcion: '5:8'
};

export const VISTAS_GUIA_360_IDS = [
  'frente',
  '3_4',
  'perfil',
  'espalda_3_4',
  'espalda'
];

export const IDS_ANATOMICOS_360 = [
  'pelvis',
  'torso',
  'cuello',
  'cabeza_pivote',
  'mandibula_bisagra',
  'hombro_der',
  'codo_der',
  'muneca_der',
  'hombro_izq',
  'codo_izq',
  'muneca_izq',
  'cadera_der',
  'rodilla_der',
  'tobillo_der',
  'cadera_izq',
  'rodilla_izq',
  'tobillo_izq'
];

export const MAPA_DEL_TRAS_A_ANATOMICO_POR_VISTA = {
  frente: {
    anguloDeg: 0,
    tieneCara: true,
    ladoDelanteroEs: 'der',
    ladoTraseroEs: 'izq',
    traseroOcluidoPorDefecto: false,
    permiteEspejoParaOpuesto: false
  },
  '3_4': {
    anguloDeg: 45,
    tieneCara: true,
    ladoDelanteroEs: 'der',
    ladoTraseroEs: 'izq',
    traseroOcluidoPorDefecto: false,
    permiteEspejoParaOpuesto: true
  },
  perfil: {
    anguloDeg: 90,
    tieneCara: true,
    ladoDelanteroEs: 'der',
    ladoTraseroEs: 'izq',
    traseroOcluidoPorDefecto: true,
    permiteEspejoParaOpuesto: true
  },
  espalda_3_4: {
    anguloDeg: 135,
    tieneCara: false,
    ladoDelanteroEs: 'izq',
    ladoTraseroEs: 'der',
    traseroOcluidoPorDefecto: false,
    permiteEspejoParaOpuesto: true
  },
  espalda: {
    anguloDeg: 180,
    tieneCara: false,
    ladoDelanteroEs: 'izq',
    ladoTraseroEs: 'der',
    traseroOcluidoPorDefecto: false,
    permiteEspejoParaOpuesto: false
  }
};

export const ORDEN_CAPAS_POR_VISTA_360 = {
  frente: [
    'mano_izq', 'antebrazo_izq', 'brazo_izq',
    'pierna_inf_izq', 'pierna_sup_izq',
    'pierna_inf_der', 'pierna_sup_der',
    'pelvis', 'torso', 'cabeza', 'ojos', 'cejas', 'boca',
    'mano_der', 'antebrazo_der', 'brazo_der'
  ],
  '3_4': [
    'mano_izq', 'antebrazo_izq', 'brazo_izq',
    'pierna_inf_izq', 'pierna_sup_izq',
    'pelvis', 'torso',
    'pierna_inf_der', 'pierna_sup_der',
    'cabeza', 'ojos', 'cejas', 'boca',
    'mano_der', 'antebrazo_der', 'brazo_der'
  ],
  perfil: [
    'mano_izq', 'antebrazo_izq', 'brazo_izq',
    'pierna_inf_izq', 'pierna_sup_izq',
    'pelvis', 'torso',
    'pierna_inf_der', 'pierna_sup_der',
    'cabeza', 'ojos', 'cejas', 'boca',
    'mano_der', 'antebrazo_der', 'brazo_der'
  ],
  espalda_3_4: [
    'mano_der', 'antebrazo_der', 'brazo_der',
    'pierna_inf_der', 'pierna_sup_der',
    'pierna_inf_izq', 'pierna_sup_izq',
    'pelvis', 'torso', 'cabeza',
    'mano_izq', 'antebrazo_izq', 'brazo_izq'
  ],
  espalda: [
    'mano_der', 'antebrazo_der', 'brazo_der',
    'mano_izq', 'antebrazo_izq', 'brazo_izq',
    'pierna_inf_der', 'pierna_sup_der',
    'pierna_inf_izq', 'pierna_sup_izq',
    'pelvis', 'torso', 'cabeza'
  ]
};

export const LIMITES_CONSISTENCIA_GUIA_360_DEF = {
  maxDesvioSueloPx: 6,
  maxDesvioAlturaPct: 1.5,
  maxDesvioPelvisYPx: 18,
  maxDesvioCuelloYPx: 22,
  maxDesvioCoronillaYPx: 22
};

const MK_POR_VISTA = {
  frente: 'cabeza_frente',
  '3_4': 'cabeza_base',
  perfil: 'cabeza_perfil',
  espalda_3_4: 'cabeza_espalda_3_4',
  espalda: 'cabeza_espalda'
};

function aNumeroEstricto_(v) {
  if (v === null || v === undefined || typeof v === 'boolean') return NaN;
  if (typeof v === 'string') {
    const s = v.trim();
    if (!s) return NaN;
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }
  return (typeof v === 'number' && Number.isFinite(v)) ? v : NaN;
}

function normPtValido_(pt) {
  let x = NaN, y = NaN;
  if (Array.isArray(pt) && pt.length >= 2) {
    x = aNumeroEstricto_(pt[0]);
    y = aNumeroEstricto_(pt[1]);
  } else if (pt && typeof pt === 'object' && !Array.isArray(pt)) {
    x = aNumeroEstricto_(pt.x);
    y = aNumeroEstricto_(pt.y);
  }
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  if (x < 0 || x > LIENZO_GUIA_360_DEF.width || y < 0 || y > LIENZO_GUIA_360_DEF.height) return null;
  return [Math.round(x), Math.round(y)];
}

function normCajaValida_(c) {
  if (!c || typeof c !== 'object' || Array.isArray(c)) return null;
  const x = aNumeroEstricto_(c.x);
  const y = aNumeroEstricto_(c.y);
  const w = aNumeroEstricto_(c.w);
  const h = aNumeroEstricto_(c.h);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(w) || !Number.isFinite(h)) return null;
  if (w < 10 || h < 8 || x < 0 || y < 0 || x + w > LIENZO_GUIA_360_DEF.width || y + h > LIENZO_GUIA_360_DEF.height) return null;
  return { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h) };
}

function resolverMoldeVistaRaw_(vistaId, moldes, moldesEstrictos, pose, encuadre) {
  const pS = String(pose || 'pose_a');
  const eS = String(encuadre || 'cuerpo_entero');
  const cl = vistaId + '|' + pS + '|' + eS;
  if (moldesEstrictos && moldesEstrictos[cl]) return moldesEstrictos[cl];
  const baseMk = MK_POR_VISTA[vistaId] || 'cabeza_base';
  const mk = (pS === 'pose_a' && eS === 'cuerpo_entero') ? baseMk : (baseMk + '__' + pS + '__' + eS);
  if (moldes && moldes[mk]) return moldes[mk];
  return null;
}

/**
 * Construye el registro de una vista individual en IDs anatomicos estables.
 *   - Rechaza null/undefined/'' en coordenadas (nunca produce [0,0]).
 *   - Guarda en `pivotes_anatomicos` solo pivotes medidos o derivados de
 *     pivotes medidos (pelvis/torso), y separa en `estimaciones_derivadas`
 *     cualquier punto deducido de cajas (`mandibula_desde_caja_boca`,
 *     `cabeza_pivote_desde_caja`).
 */
export function construirRegistroVistaGuia360Piro(vistaId, moldeObj, pivotes34Opt) {
  const mapV = MAPA_DEL_TRAS_A_ANATOMICO_POR_VISTA[vistaId];
  if (!mapV) throw new Error('VISTA_GUIA_360_DESCONOCIDA: ' + String(vistaId));

  const m = (moldeObj && typeof moldeObj === 'object') ? moldeObj : null;
  const zs = (m && m.zonas && typeof m.zonas === 'object') ? m.zonas : {};
  const pvsRaw = (vistaId === '3_4' && pivotes34Opt && typeof pivotes34Opt === 'object')
    ? Object.assign({}, pivotes34Opt, (m && m.pivotes) || {})
    : ((m && m.pivotes && typeof m.pivotes === 'object') ? m.pivotes : {});

  const cajaCuerpo = normCajaValida_(zs.cuerpo && zs.cuerpo.caja);
  const cajaCabeza = normCajaValida_(zs.cabeza && zs.cabeza.caja);
  const cajaBoca = normCajaValida_(zs.boca && zs.boca.caja);

  const pivAnat = {};
  for (let i = 0; i < IDS_ANATOMICOS_360.length; i++) pivAnat[IDS_ANATOMICOS_360[i]] = null;

  const ladoDel = mapV.ladoDelanteroEs;
  const ladoTras = mapV.ladoTraseroEs;

  const asignarPar = function(prefAnat, keyDel, keyTras) {
    const ptDel = normPtValido_(pvsRaw[keyDel]);
    const ptTras = normPtValido_(pvsRaw[keyTras]);
    pivAnat[prefAnat + '_' + ladoDel] = ptDel;
    pivAnat[prefAnat + '_' + ladoTras] = ptTras;
  };

  asignarPar('hombro', 'hombro_delantero', 'hombro_trasero');
  asignarPar('codo', 'codo_delantero', 'codo_trasero');
  asignarPar('muneca', 'mano_delantera', 'mano_trasera');
  asignarPar('cadera', 'cadera_delantera', 'cadera_trasera');
  asignarPar('rodilla', 'rodilla_delantera', 'rodilla_trasera');
  asignarPar('tobillo', 'tobillo_delantero', 'tobillo_trasero');

  const ptCuello = normPtValido_((m && m.cuello) || pvsRaw.cuello);
  const ptCabMedido = normPtValido_(pvsRaw.cabeza_pivote);
  pivAnat.cuello = ptCuello;
  pivAnat.cabeza_pivote = ptCuello || ptCabMedido || null;

  // Pelvis y torso derivados solo desde pivotes medidos (nunca en vacio)
  const cDer = pivAnat.cadera_der;
  const cIzq = pivAnat.cadera_izq;
  if (cDer && cIzq) {
    pivAnat.pelvis = [Math.round((cDer[0] + cIzq[0]) * 0.5), Math.round((cDer[1] + cIzq[1]) * 0.5)];
  } else if (cDer || cIzq) {
    const cUn = cDer || cIzq;
    pivAnat.pelvis = [cUn[0], cUn[1]];
  }
  const hDer = pivAnat.hombro_der;
  const hIzq = pivAnat.hombro_izq;
  if (pivAnat.pelvis && ptCuello) {
    pivAnat.torso = [Math.round((pivAnat.pelvis[0] + ptCuello[0]) * 0.5), Math.round((pivAnat.pelvis[1] + ptCuello[1]) * 0.5)];
  } else if (hDer && hIzq) {
    pivAnat.torso = [Math.round((hDer[0] + hIzq[0]) * 0.5), Math.round((hDer[1] + hIzq[1]) * 0.5)];
  }

  // Mandibula medida vs estimacion derivada de cajaBoca (nunca mezclar!)
  const ptMandMedida = mapV.tieneCara ? normPtValido_(pvsRaw.mandibula_bisagra) : null;
  pivAnat.mandibula_bisagra = ptMandMedida;

  const estimaciones = {
    mandibula_desde_caja_boca: (mapV.tieneCara && !ptMandMedida && cajaBoca)
      ? [Math.round(cajaBoca.x + cajaBoca.w * 0.5), Math.round(cajaBoca.y)]
      : null,
    cabeza_pivote_desde_caja: (!pivAnat.cabeza_pivote && cajaCabeza)
      ? [Math.round(cajaCabeza.x + cajaCabeza.w * 0.5), Math.round(cajaCabeza.y + cajaCabeza.h * 0.85)]
      : null
  };

  const yCoronillaPx = cajaCabeza ? cajaCabeza.y : null;
  const ySueloMedidoPx = cajaCuerpo ? (cajaCuerpo.y + cajaCuerpo.h) : null;
  const alturaTotalPx = (yCoronillaPx !== null && ySueloMedidoPx !== null && ySueloMedidoPx > yCoronillaPx)
    ? (ySueloMedidoPx - yCoronillaPx)
    : null;
  const yPelvisPx = pivAnat.pelvis ? pivAnat.pelvis[1] : null;
  const yCuelloPx = pivAnat.cuello ? pivAnat.cuello[1] : null;

  const pivotesOcultos = [];
  if (!mapV.tieneCara) pivotesOcultos.push('mandibula_bisagra');
  if (mapV.traseroOcluidoPorDefecto) {
    const su = '_' + ladoTras;
    ['hombro', 'codo', 'muneca', 'cadera', 'rodilla', 'tobillo'].forEach(function(k) {
      if (pivAnat[k + su] === null) pivotesOcultos.push(k + su);
    });
  }

  const tieneMarcas = Boolean(cajaCuerpo || cajaCabeza || ptCuello || cDer || cIzq);

  return {
    vista: vistaId,
    anguloDeg: mapV.anguloDeg,
    tieneCara: mapV.tieneCara,
    permiteEspejoParaOpuesto: mapV.permiteEspejoParaOpuesto,
    presente: tieneMarcas,
    molde_id: (m && m.molde_id) ? String(m.molde_id) : '',
    hash_imagen: (m && m.hash_imagen) ? String(m.hash_imagen).toLowerCase() : '',
    orden_capas: (ORDEN_CAPAS_POR_VISTA_360[vistaId] || []).slice(),
    metricas_verticales: {
      yCoronillaPx: yCoronillaPx,
      yCuelloPx: yCuelloPx,
      yPelvisPx: yPelvisPx,
      ySueloMedidoPx: ySueloMedidoPx,
      alturaTotalPx: alturaTotalPx
    },
    pivotes_anatomicos: pivAnat,
    estimaciones_derivadas: estimaciones,
    pivotes_ocultos_null: pivotesOcultos
  };
}

/**
 * Audita consistencia geometrica entre las vistas calibradas de un contrato
 * Guia 360° SIN modificar, estirar ni desplazar arte ni pivotes.
 */
export function auditarConsistenciaGuia360Piro(contratoGuia, opts) {
  const lim = Object.assign({}, LIMITES_CONSISTENCIA_GUIA_360_DEF, opts || {});
  const vistasMap = (contratoGuia && contratoGuia.vistas) || {};
  const presentes = VISTAS_GUIA_360_IDS.filter(function(vid) {
    return vistasMap[vid] && vistasMap[vid].presente;
  });

  const desviaciones = [];
  const porVista = {};

  if (!presentes.length) {
    return {
      version: PIRO_GUIA_360_VERSION,
      ok: true,
      noModificaArte: true,
      estado: 'sin_vistas_calibradas',
      vistaReferencia: null,
      vistasCalibradas: 0,
      desviaciones: [],
      porVista: {}
    };
  }

  const refId = presentes.indexOf('3_4') >= 0 ? '3_4' : presentes[0];
  const refV = vistasMap[refId];
  const refM = refV.metricas_verticales || {};

  presentes.forEach(function(vid) {
    const vObj = vistasMap[vid];
    const mv = vObj.metricas_verticales || {};
    const vDesv = [];

    if (!vObj.tieneCara && vObj.pivotes_anatomicos && vObj.pivotes_anatomicos.mandibula_bisagra !== null) {
      vDesv.push({
        codigo: 'PIVOTE_OCULTO_INVENTADO',
        vista: vid,
        campo: 'mandibula_bisagra',
        detalle: 'mandibula_bisagra debe ser null en ' + vid
      });
    }

    if (mv.ySueloMedidoPx !== null) {
      const diffSuelo = Math.abs(mv.ySueloMedidoPx - LIENZO_GUIA_360_DEF.ySueloPx);
      if (diffSuelo > lim.maxDesvioSueloPx) {
        vDesv.push({
          codigo: 'DESVIO_SUELO_CANONICO',
          vista: vid,
          medidoPx: mv.ySueloMedidoPx,
          esperadoPx: LIENZO_GUIA_360_DEF.ySueloPx,
          deltaPx: diffSuelo,
          limitePx: lim.maxDesvioSueloPx,
          detalle: vid + ': suela en Y=' + mv.ySueloMedidoPx + ' (canonico ' + LIENZO_GUIA_360_DEF.ySueloPx + ', delta ' + diffSuelo + 'px)'
        });
      }
    }

    if (vid !== refId) {
      if (refM.alturaTotalPx && mv.alturaTotalPx) {
        const pctAlt = (Math.abs(mv.alturaTotalPx - refM.alturaTotalPx) * 100) / refM.alturaTotalPx;
        if (pctAlt > lim.maxDesvioAlturaPct) {
          vDesv.push({
            codigo: 'DESVIO_ALTURA_ENTRE_VISTAS',
            vista: vid,
            referencia: refId,
            medidoPx: mv.alturaTotalPx,
            referenciaPx: refM.alturaTotalPx,
            deltaPct: Number(pctAlt.toFixed(2)),
            limitePct: lim.maxDesvioAlturaPct,
            detalle: vid + ': altura ' + mv.alturaTotalPx + 'px vs ' + refId + ' ' + refM.alturaTotalPx + 'px (' + pctAlt.toFixed(2) + '% > ' + lim.maxDesvioAlturaPct + '%)'
          });
        }
      }
      if (refM.yPelvisPx !== null && mv.yPelvisPx !== null) {
        const dPel = Math.abs(mv.yPelvisPx - refM.yPelvisPx);
        if (dPel > lim.maxDesvioPelvisYPx) {
          vDesv.push({
            codigo: 'DESVIO_PELVIS_Y',
            vista: vid,
            referencia: refId,
            medidoPx: mv.yPelvisPx,
            referenciaPx: refM.yPelvisPx,
            deltaPx: dPel,
            limitePx: lim.maxDesvioPelvisYPx,
            detalle: vid + ': pelvis Y=' + mv.yPelvisPx + ' vs ' + refId + ' Y=' + refM.yPelvisPx + ' (delta ' + dPel + 'px > ' + lim.maxDesvioPelvisYPx + 'px)'
          });
        }
      }
      if (refM.yCuelloPx !== null && mv.yCuelloPx !== null) {
        const dCue = Math.abs(mv.yCuelloPx - refM.yCuelloPx);
        if (dCue > lim.maxDesvioCuelloYPx) {
          vDesv.push({
            codigo: 'DESVIO_CUELLO_Y',
            vista: vid,
            referencia: refId,
            medidoPx: mv.yCuelloPx,
            referenciaPx: refM.yCuelloPx,
            deltaPx: dCue,
            limitePx: lim.maxDesvioCuelloYPx,
            detalle: vid + ': cuello Y=' + mv.yCuelloPx + ' vs ' + refId + ' Y=' + refM.yCuelloPx + ' (delta ' + dCue + 'px > ' + lim.maxDesvioCuelloYPx + 'px)'
          });
        }
      }
      if (refM.yCoronillaPx !== null && mv.yCoronillaPx !== null) {
        const dCor = Math.abs(mv.yCoronillaPx - refM.yCoronillaPx);
        if (dCor > lim.maxDesvioCoronillaYPx) {
          vDesv.push({
            codigo: 'DESVIO_CORONILLA_Y',
            vista: vid,
            referencia: refId,
            medidoPx: mv.yCoronillaPx,
            referenciaPx: refM.yCoronillaPx,
            deltaPx: dCor,
            limitePx: lim.maxDesvioCoronillaYPx,
            detalle: vid + ': coronilla Y=' + mv.yCoronillaPx + ' vs ' + refId + ' Y=' + refM.yCoronillaPx + ' (delta ' + dCor + 'px > ' + lim.maxDesvioCoronillaYPx + 'px)'
          });
        }
      }
    }

    porVista[vid] = {
      ok: vDesv.length === 0,
      desviaciones: vDesv,
      metricas_verticales: mv
    };
    for (let i = 0; i < vDesv.length; i++) desviaciones.push(vDesv[i]);
  });

  return {
    version: PIRO_GUIA_360_VERSION,
    ok: desviaciones.length === 0,
    noModificaArte: true,
    estado: desviaciones.length === 0 ? 'consistente' : 'desviacion_detectada',
    vistaReferencia: refId,
    vistasCalibradas: presentes.length,
    desviaciones: desviaciones,
    porVista: porVista
  };
}

/**
 * Construye el contrato completo de Guia 360° para el contexto (`pose`, `encuadre`).
 */
export function construirContratoGuia360MoldePiro(moldes, pivotes34, opts) {
  const o = opts || {};
  const pose = String(o.pose || 'pose_a');
  const encuadre = String(o.encuadre || 'cuerpo_entero');
  const estr = (o.moldesEstrictos && typeof o.moldesEstrictos === 'object') ? o.moldesEstrictos : {};

  const vistas = {};
  for (let i = 0; i < VISTAS_GUIA_360_IDS.length; i++) {
    const vid = VISTAS_GUIA_360_IDS[i];
    const mRaw = resolverMoldeVistaRaw_(vid, moldes || {}, estr, pose, encuadre);
    vistas[vid] = construirRegistroVistaGuia360Piro(vid, mRaw, (vid === '3_4' && pose === 'pose_a' && encuadre === 'cuerpo_entero') ? pivotes34 : null);
  }

  const contrato = {
    version: PIRO_GUIA_360_VERSION,
    es_canonica: pose === 'pose_a' && encuadre === 'cuerpo_entero',
    pose: pose,
    encuadre: encuadre,
    lienzo: Object.assign({}, LIENZO_GUIA_360_DEF),
    ids_anatomicos: IDS_ANATOMICOS_360.slice(),
    orden_capas_por_vista: JSON.parse(JSON.stringify(ORDEN_CAPAS_POR_VISTA_360)),
    no_modifica_arte: true,
    vistas: vistas,
    actualizado_en: new Date().toISOString()
  };

  contrato.auditoria = auditarConsistenciaGuia360Piro(contrato, o.limites);
  return contrato;
}

/**
 * Escribe el contrato de Guia 360° en `rawPivotes` SIN tocar `_moldes`,
 * `_moldes_estrictos`, `_molde_activo_id` ni pivotes geometricos:
 *   - Si es contexto canonico (`pose_a` + `cuerpo_entero`), guarda en `raw._guia_360`.
 *   - Si es otro contexto (`reportaje`, `plano_medio`, etc.), guarda en
 *     `raw._guia_360_contextos[pose + '|' + encuadre]` SIN sobrescribir `raw._guia_360`.
 */
export function aplicarContratoGuia360EnPivotesRawPiro(rawPivotes, contratoGuia) {
  const out = (rawPivotes && typeof rawPivotes === 'object' && !Array.isArray(rawPivotes)) ? rawPivotes : {};
  if (!contratoGuia || typeof contratoGuia !== 'object') return out;
  const pose = String(contratoGuia.pose || 'pose_a');
  const enc = String(contratoGuia.encuadre || 'cuerpo_entero');
  if (pose === 'pose_a' && enc === 'cuerpo_entero') {
    out._guia_360 = contratoGuia;
  } else {
    if (!out._guia_360_contextos || typeof out._guia_360_contextos !== 'object' || Array.isArray(out._guia_360_contextos)) {
      out._guia_360_contextos = {};
    }
    out._guia_360_contextos[pose + '|' + enc] = contratoGuia;
  }
  return out;
}

/**
 * Extrae las lineas horizontales de referencia (coronilla, cuello, pelvis, suelo)
 * desde la vista de referencia para pintarlas como guia no destructiva en el Calibrador.
 */
export function obtenerGuiaHorizontalReferenciaPiro(contratoGuia) {
  const base = {
    vistaReferencia: null,
    ySueloPx: LIENZO_GUIA_360_DEF.ySueloPx,
    yCoronillaPx: null,
    yCuelloPx: null,
    yPelvisPx: null
  };
  if (!contratoGuia || !contratoGuia.vistas) return base;
  const refId = (contratoGuia.auditoria && contratoGuia.auditoria.vistaReferencia) ||
    (contratoGuia.vistas['3_4'] && contratoGuia.vistas['3_4'].presente ? '3_4' : null);
  if (!refId || !contratoGuia.vistas[refId]) return base;
  const mv = contratoGuia.vistas[refId].metricas_verticales || {};
  return {
    vistaReferencia: refId,
    ySueloPx: LIENZO_GUIA_360_DEF.ySueloPx,
    yCoronillaPx: mv.yCoronillaPx !== undefined ? mv.yCoronillaPx : null,
    yCuelloPx: mv.yCuelloPx !== undefined ? mv.yCuelloPx : null,
    yPelvisPx: mv.yPelvisPx !== undefined ? mv.yPelvisPx : null
  };
}

/**
 * Lee el contrato de Guia 360° de un personaje guardado.
 *   - Si coexisten `personaje.pivotes` legado (sin `_guia_360`) y `personaje.pivotes_json`
 *     con `_guia_360`, NO pierde el contrato de `pivotes_json`.
 *   - Si se pide un contexto no canonico `{ pose, encuadre }`, busca primero en
 *     `_guia_360_contextos[pose|encuadre]`.
 *   - Devuelve `null` si el personaje es legado sin contrato (ruta vieja intacta).
 */
export function leerContratoGuia360DePersonajePiro(personaje, ctxOpt) {
  if (!personaje || typeof personaje !== 'object') return null;
  const pose = ctxOpt && ctxOpt.pose ? String(ctxOpt.pose) : 'pose_a';
  const enc = ctxOpt && ctxOpt.encuadre ? String(ctxOpt.encuadre) : 'cuerpo_entero';
  const esCanon = pose === 'pose_a' && enc === 'cuerpo_entero';
  const ctxKey = pose + '|' + enc;

  const extraerDeFuente = function(obj) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    if (esCanon) {
      return (obj._guia_360 && typeof obj._guia_360 === 'object' && !Array.isArray(obj._guia_360)) ? obj._guia_360 : null;
    }
    if (obj._guia_360_contextos && typeof obj._guia_360_contextos === 'object' && obj._guia_360_contextos[ctxKey] && typeof obj._guia_360_contextos[ctxKey] === 'object') {
      return obj._guia_360_contextos[ctxKey];
    }
    return null;
  };

  // 1. Revisar `personaje.pivotes` si es objeto
  if (personaje.pivotes && typeof personaje.pivotes === 'object') {
    const hit1 = extraerDeFuente(personaje.pivotes);
    if (hit1) return hit1;
  }

  // 2. Fallback garantizado a `personaje.pivotes_json` (evita perder guia si `pivotes` es legado sin `_guia_360`)
  if (typeof personaje.pivotes_json === 'string' && personaje.pivotes_json.trim()) {
    try {
      const parsed = JSON.parse(personaje.pivotes_json);
      const hit2 = extraerDeFuente(parsed);
      if (hit2) return hit2;
    } catch (e) {}
  }

  return null;
}

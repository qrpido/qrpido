// PYRORIG · Evaluación estricta paso a paso con % de logro (0–100 %) para personajes y compuerta de salida.
import {solapa} from './rostro.mjs';
import {estadoVista} from './integridad.mjs';

export const PASOS_PERSONAJE = Object.freeze([
  {id: 'vistas', nombre: '1. Planos', max: 25},
  {id: 'pivotes', nombre: '2. Pivotes', max: 25},
  {id: 'despiece', nombre: '3. Despiece 2D', max: 25},
  {id: 'rostro', nombre: '4. Rostro', max: 25}
]);

const PIVOTES_BASE = ['cabeza_pivote', 'hombroDel', 'codoDel', 'pelvis', 'tobilloDel'];
const VISEMAS_ABIERTOS = ['boca_aa', 'boca_ee', 'boca_oh', 'boca_oo', 'boca_fv', 'boca_sh'];

export function evaluarPersonaje(f, indice = null) {
  const vistas = Array.isArray(f?.vistas) ? f.vistas : [];
  const esHocico = f?.boca === 'hocico';

  // Paso 1: Planos / Vistas (25 %) -> frente (15 %) + segundo plano 3/4 o perfil (10 %)
  const faltanVistas = [];
  const vistasValidas = indice
    ? vistas.filter(v => !estadoVista(v, indice))
    : vistas;
  const tieneFrente = vistasValidas.some(v => v.k === 'frente');
  const tieneSecundaria = vistasValidas.some(v => v.k !== 'frente');
  let pctVistas = 0;
  if (vistasValidas.length >= 2 && tieneFrente) pctVistas = 25;
  else if (vistasValidas.length >= 2) pctVistas = 20;
  else if (tieneFrente || vistasValidas.length === 1) pctVistas = 15;
  if (!tieneFrente) faltanVistas.push('vista frente');
  if (!tieneSecundaria) faltanVistas.push('segundo ángulo (3/4 o perfil)');
  if (indice && vistasValidas.length < vistas.length) faltanVistas.push('reparar referencia ausente');

  // Paso 2: Pivotes calibrados (25 %)
  const reqPiv = esHocico ? [...PIVOTES_BASE, 'mandibula_bisagra'] : PIVOTES_BASE;
  let mejorPiv = 0, mejorFaltanPiv = reqPiv;
  for (const v of vistas) {
    const ks = new Set((v.puntos || []).map(p => p.k));
    const faltan = reqPiv.filter(k => k === 'pelvis' ? !(ks.has('pelvis') || ks.has('caderaDel') || ks.has('cadera')) : !ks.has(k));
    const ok = reqPiv.length - faltan.length;
    if (ok > mejorPiv || (ok === mejorPiv && faltan.length < mejorFaltanPiv.length)) {
      mejorPiv = ok;
      mejorFaltanPiv = faltan;
    }
  }
  const pctPivotes = vistas.length ? Math.round((mejorPiv / reqPiv.length) * 25) : 0;
  const faltanPivotes = vistas.length
    ? mejorFaltanPiv.map(k => k.replaceAll('_', ' '))
    : ['asigna una vista antes de calibrar pivotes'];

  // Paso 3: Despiece 2D articulado (25 %)
  let pctDespiece = 0;
  let faltanDespiece = ['activa 2D articulado y recorta piezas'];
  for (const v of vistas) {
    const m = v.montaje;
    if (!m?.activo || !Array.isArray(m.huesos) || !m.huesos.length) continue;
    const conPieza = m.huesos.filter(b => b.pieza && (!indice || indice.has(b.pieza)));
    const pieles = new Set(m.huesos.filter(b => b.pieza && b.piel?.hijo).map(b => b.piel.hijo));
    const cubiertos = m.huesos.filter(b => (b.pieza && (!indice || indice.has(b.pieza))) || pieles.has(b.id));
    const tieneCabeza = conPieza.some(b => b.id === (m.cabezaFacial || 'cabeza_1'));
    const tieneTorso = conPieza.some(b => b.id === 'torso' || b.id === 'pelvis');
    const ramas = m.huesos.filter(b => /^(brazo|pierna)_\d+_/.test(b.id));
    const ramasCub = ramas.filter(b => cubiertos.includes(b));
    const ratioRamas = ramas.length ? ramasCub.length / ramas.length : (conPieza.length >= 2 ? 1 : 0);
    let score = 0;
    if (tieneCabeza) score += 6;
    if (tieneTorso) score += 5;
    score += Math.round(Math.min(1, ratioRamas) * 14);
    const faltan = [];
    if (!tieneCabeza) faltan.push('pieza de cabeza');
    if (!tieneTorso) faltan.push('pieza de torso');
    if (ramas.length && ramasCub.length < ramas.length) {
      faltan.push((ramas.length - ramasCub.length) + ' segmento(s) de extremidades');
    }
    if (score >= pctDespiece) {
      pctDespiece = Math.min(25, score);
      faltanDespiece = faltan;
    }
  }

  // Paso 4: Rostro y visemas (25 %)
  let pctRostro = 0;
  let faltanRostro = ['configura ojos y boca en Editar rostro'];
  for (const v of vistas) {
    const r = v.rostro;
    if (!r) continue;
    const cap = r.capas || {};
    const zon = r.zonas || {};
    let score = 0;
    const faltan = [];
    const tieneOjos = Boolean(cap.ojos_abiertos);
    const tieneCerrados = Boolean(cap.ojos_cerrados || (cap.parpado_izq && cap.parpado_der));
    if (tieneOjos) score += 5; else faltan.push('ojos abiertos');
    if (tieneCerrados) score += 3; else faltan.push('ojos cerrados o párpados');
    const tieneMbp = Boolean(cap.boca_mbp);
    const nAbiertas = VISEMAS_ABIERTOS.filter(k => Boolean(cap[k])).length;
    if (tieneMbp) score += 4; else faltan.push('boca MBP');
    score += Math.min(6, Math.round((Math.min(3, nAbiertas) / 3) * 6));
    if (nAbiertas < 3) faltan.push((3 - nAbiertas) + ' visema(s) abierto(s)');
    const tieneCejas = Boolean(cap.cejas || (cap.ceja_izq && cap.ceja_der));
    if (tieneCejas) score += 3; else faltan.push('cejas');
    if (esHocico) {
      const okHocico = Boolean(zon.trufa_fija && zon.mandibula_mascara && !solapa(zon.trufa_fija, zon.mandibula_mascara));
      if (okHocico) score += 4; else faltan.push('trufa fija y mandíbula sin solape');
    } else {
      score += 4;
    }
    if (score >= pctRostro) {
      pctRostro = Math.min(25, score);
      faltanRostro = faltan;
    }
  }

  const pasos = [
    {id: 'vistas', nombre: '1. Planos', pct: pctVistas, max: 25, completo: pctVistas === 25, faltan: faltanVistas},
    {id: 'pivotes', nombre: '2. Pivotes', pct: pctPivotes, max: 25, completo: pctPivotes === 25, faltan: faltanPivotes},
    {id: 'despiece', nombre: '3. Despiece 2D', pct: pctDespiece, max: 25, completo: pctDespiece === 25, faltan: faltanDespiece},
    {id: 'rostro', nombre: '4. Rostro', pct: pctRostro, max: 25, completo: pctRostro === 25, faltan: faltanRostro}
  ];
  const porcentaje = pasos.reduce((a, p) => a + p.pct, 0);
  const faltantes = pasos.filter(p => !p.completo).map(p => p.nombre + ' (' + p.pct + '/25 %): ' + p.faltan.join(', '));
  return {
    porcentaje,
    listo: porcentaje === 100,
    etiqueta: porcentaje === 100 ? 'Listo · 100 %' : 'Borrador · ' + porcentaje + ' %',
    pasos,
    faltantes
  };
}

export function evaluarCompuertaSalida(escenas, elenco = [], indice = null, reportesSupervisor = []) {
  const motivos = [];
  const revisados = new Set();
  for (const e of (escenas || [])) {
    const visibles = (e?.capas || []).filter(c => c.visible && c.actor);
    if (!visibles.length) {
      motivos.push((e?.nombre || 'Escena') + ': sin actor visible.');
      continue;
    }
    for (const c of visibles) {
      if (revisados.has(c.actor)) continue;
      revisados.add(c.actor);
      const f = (elenco || []).find(x => x.id === c.actor);
      if (!f) { motivos.push('Actor ausente en el elenco.'); continue; }
      const ev = evaluarPersonaje(f, indice);
      if (ev.pasos[2].pct < 25) {
        motivos.push(f.nombre + ' (' + ev.porcentaje + ' %): despiece 2D incompleto (' + ev.pasos[2].faltan.join(', ') + ').');
      }
    }
  }
  for (const rep of (reportesSupervisor || [])) {
    if (!rep) continue;
    for (const pr of (rep.problemas || [])) {
      if (pr.severidad === 'critico' || pr.tipo === 'sin_evidencia' || pr.tipo === 'pico_velocidad') {
        motivos.push('(c' + pr.cuadro + ') ' + pr.mensaje);
      }
    }
  }
  const unicos = [...new Set(motivos)];
  return {
    bloqueado: unicos.length > 0,
    motivos: unicos,
    resumen: unicos.length ? unicos.length + ' punto(s) pendiente(s) antes de exportar' : 'Listo para exportar'
  };
}

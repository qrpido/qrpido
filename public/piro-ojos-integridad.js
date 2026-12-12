// El sello vincula la geometría de los ojos al PNG exacto, no al nombre de la ranura.
export function esOjoPiro(slot) {
  return typeof slot === 'string' && /^ojos_[a-z0-9_]+$/.test(slot);
}
function shaOjoPiro(sha) {
  return typeof sha === 'string' && /^[a-f0-9]{64}$/i.test(sha) ? sha.toLowerCase() : '';
}
function mascarasOjoPiro(escleroticas) {
  if (!Array.isArray(escleroticas) || !escleroticas.length || escleroticas.length > 6) return [];
  if (!escleroticas.every(m => m && [m.cx, m.cy, m.rx, m.ry].every(Number.isFinite) &&
    m.cx > 0 && m.cx < 1000 && m.cy > 0 && m.cy < 1600 &&
    m.rx > 0 && m.rx <= 500 && m.ry > 0 && m.ry <= 800)) return [];
  return escleroticas.map(({ cx, cy, rx, ry }) => ({ cx, cy, rx, ry }));
}
export function sellarOjoPiro(slot, hashPng, escleroticas) {
  if (!esOjoPiro(slot)) return {};
  const sha256 = shaOjoPiro(hashPng), es_cerrados = slot.includes('cerrad');
  const mascara = !es_cerrados && sha256 ? mascarasOjoPiro(escleroticas) : [];
  return { sha256, es_cerrados, pupila_dinamica: mascara.length > 0, escleroticas: mascara, escleroticas_sha: mascara.length ? sha256 : '' };
}
export function proyectarOjoPiro(slot, pieza) {
  if (!esOjoPiro(slot)) return {};
  const sha = shaOjoPiro(pieza?.sha256);
  const ligado = sha && sha === shaOjoPiro(pieza?.escleroticas_sha) && pieza?.pupila_dinamica === true && !pieza?.es_cerrados;
  return sellarOjoPiro(slot, sha, ligado ? pieza.escleroticas : []);
}
export function resolverOjoActivoPiro(personaje, proyecto, slot, pieza) {
  if (!personaje?.ojos_sha_v1 || !esOjoPiro(slot) || !pieza) return pieza;
  const sello = proyectarOjoPiro(slot, pieza);
  const validId = s => typeof s === 'string' && /^[a-z0-9_]+$/.test(s);
  const url = !pieza.url && pieza.soloLocal === true && sello.sha256 && validId(proyecto) && validId(personaje.id) ?
    'piro-idb://rig_activo/' + proyecto + '/' + personaje.id + '/' + slot + '_' + sello.sha256 : pieza.url;
  return { ...pieza, ...sello, url };
}
export function resolverOjosActivosPiro(personaje, proyecto) {
  if (!personaje?.ojos_sha_v1 || !personaje.piezas) return personaje;
  const piezas = Object.fromEntries(Object.entries(personaje.piezas).map(([slot, pz]) =>
    [slot, resolverOjoActivoPiro(personaje, proyecto, slot, pz)]));
  return { ...personaje, piezas };
}

// El Buzón puede entregar por ID o por alias. Usar un alias solo si identifica a un actor.
export function actoresOjosSelladosPiro(personajes) {
  const slug = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
  const porActor = (Array.isArray(personajes) ? personajes : []).filter(p => p?.id).map(p => ({
    id: slug(p.id), estricto: p.ojos_sha_v1 === true,
    alias: new Set([p.nombre, p.encuesta_v2?.nombre_personaje].map(n => slug(n).replace(/_/g, '')).filter(Boolean))
  }));
  const aliasSeguros = new Map();
  const ids = [];
  for (const actor of porActor) {
    if (actor.estricto) ids.push(actor.id);
    for (const alias of actor.alias) aliasSeguros.set(alias, aliasSeguros.has(alias) ? null : actor);
  }
  return { ids, alias: [...aliasSeguros].filter(([, actor]) => actor?.estricto).map(([alias]) => alias) };
}

let ultimoAvisoOcularPiro = '';
export function avisarSellosOcularesPiro(resultado, mostrar) {
  const faltas = (resultado?.sellosPendientes || []).map(x => x.key + ':' + x.motivo).sort();
  const clave = faltas.join('|');
  if (clave === ultimoAvisoOcularPiro) return;
  ultimoAvisoOcularPiro = clave;
  if (clave && typeof mostrar === 'function') {
    mostrar('Buzón: ' + faltas.length + ' PNG ocular(es) sin sello vigente. Revisa el lote; no se cambiaron los datos de sus máscaras.');
  }
}

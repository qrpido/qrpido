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

// PIRO Editor: resolver apertura por identidad, nunca fabricar episodios al leer.
const arrays = ['personajes', 'escenarios', 'guiones'];
const textos = {
  listo: 'Nube OK',
  nuevo: 'Proyecto nuevo',
  sin_episodios: 'Sin episodios',
  hidratando: 'Cargando proyecto…',
  episodio_pendiente: 'Cargando episodio…',
  episodio_no_encontrado: 'Episodio no encontrado',
  episodio_no_disponible: 'No se pudo cargar el episodio',
  inexistente: 'Proyecto no encontrado',
  sin_acceso: 'Sin acceso al proyecto',
  local: 'Copia local · Solo lectura',
  carga_incompleta: 'Carga incompleta · Sin cambios',
  sin_conexion: 'Sin conexión · Sin copia local'
};
export function bibliotecaVaciaPiro() {
  return { tipo_doc: 'biblioteca', personajes: [], escenarios: [], props: [], guiones: [] };
}
export function mensajeAperturaPiro(estado) {
  return textos[estado] || textos.carga_incompleta;
}
export function validarBibliotecaPiro(data, docId, proyectoId) {
  return Boolean(data && typeof data === 'object' &&
    (!data.tipo_doc || data.tipo_doc === 'biblioteca') &&
    (!data.id || data.id === docId) &&
    (!data.meta_proyecto?.id || data.meta_proyecto.id === proyectoId) &&
    arrays.every(k => Array.isArray(data[k])) &&
    data.guiones.every(g => g && typeof g.id === 'string' && g.id.length > 0));
}
export function resolverAperturaPiro({ docId, proyectoId, remoto, cache, online, provision = '', episodioSolicitado = '', episodioPreferido = '' }) {
  const base = { docId, proyectoId, edicion: false, episodio: null, baseRevision: '', ausenteConfirmado: false };
  const local = validarBibliotecaPiro(cache, docId, proyectoId) ? cache : null;
  const nube = online && remoto?.origen === 'nube' && remoto?.success === true;
  const noExiste = nube && remoto.data === null;
  const dataOk = nube && validarBibliotecaPiro(remoto.data, docId, proyectoId);
  const error = String(remoto?.error || '');
  const acceso = /permission|autorizad|permiso|^401|^403/i.test(error);
  const fallido = !online ? 'sin_conexion' : noExiste ? 'inexistente' : acceso ? 'sin_acceso' : 'carga_incompleta';
  const nuevo = noExiste && !local && provision === docId && !episodioSolicitado;
  if (nuevo) return { ...base, estado: 'nuevo', biblioteca: bibliotecaVaciaPiro(), edicion: true, ausenteConfirmado: true };
  if (acceso) return { ...base, estado: 'sin_acceso', biblioteca: bibliotecaVaciaPiro() };
  const data = dataOk ? remoto.data : (noExiste ? null : local || (validarBibliotecaPiro(remoto?.data, docId, proyectoId) ? remoto.data : null));
  if (!data) return { ...base, estado: fallido, biblioteca: bibliotecaVaciaPiro() };
  const preferido = episodioSolicitado || episodioPreferido;
  const episodio = data.guiones.find(g => g.id === preferido) || (episodioSolicitado ? null : data.guiones[0] || null);
  const baseRevision = revisionBibliotecaPiro(data);
  if (episodioSolicitado && !episodio) return { ...base, estado: dataOk ? 'episodio_no_encontrado' : 'carga_incompleta', biblioteca: data, baseRevision };
  if (!dataOk) return { ...base, estado: 'local', biblioteca: data, episodio: episodio?.id || null, baseRevision };
  return { ...base, estado: episodio?._ep_sharded ? 'episodio_pendiente' : episodio ? 'listo' : 'sin_episodios', biblioteca: data,
    episodio: episodio?.id || null, edicion: !episodio?._ep_sharded, baseRevision };
}
function ordenCanonicoPiro(valor) {
  if (Array.isArray(valor)) return valor.map(ordenCanonicoPiro);
  if (!valor || typeof valor !== 'object') return valor;
  return Object.fromEntries(Object.keys(valor).sort().map(k => [k, ordenCanonicoPiro(valor[k])]));
}
export function revisionBibliotecaPiro(data) {
  if (!data) return '';
  if (data._doc_rev || data._storage_rev) return 'r:' + String(data._doc_rev || data._storage_rev);
  // Los documentos históricos no siempre traen revisión. Comparación del contenido
  // canónico (no solo de una fecha o conteo), sin modificar el documento.
  return 'd:' + JSON.stringify(ordenCanonicoPiro(data));
}
export function revisarGuardadoPiro(apertura, remoto, contenido) {
  if (!apertura?.edicion || !validarBibliotecaPiro(contenido, apertura.docId, apertura.proyectoId))
    return { ok: false, motivo: 'proyecto_no_editable' };
  if (remoto?.success !== true || remoto?.origen !== 'nube') return { ok: false, motivo: 'revalidacion_no_disponible' };
  if (apertura.ausenteConfirmado)
    return remoto.data === null ? { ok: true } : { ok: false, motivo: 'conflicto_creacion' };
  if (!validarBibliotecaPiro(remoto.data, apertura.docId, apertura.proyectoId) ||
      apertura.baseRevision !== revisionBibliotecaPiro(remoto.data)) return { ok: false, motivo: 'conflicto_revision' };
  if (remoto.data.guiones.length && !contenido.guiones.length) return { ok: false, motivo: 'biblioteca_vacia' };
  return { ok: true };
}

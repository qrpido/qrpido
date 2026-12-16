// GK-57 · Contrato de importación EDT-BRIDGE/1

export const MODOS_IMPORTACION = Object.freeze([
  'skip',
  'update',
  'fill_missing_proof'
]);

export function validarOrdenBuzon(
  orden,
  proyectoAutorizado
) {
  const fail = error => ({ ok: false, error });

  if (!orden || typeof orden !== 'object' ||
      Array.isArray(orden))
    return fail('ORDEN_INVALIDA');

  if (orden.protocol !== 'EDT-BRIDGE/1')
    return fail('PROTOCOLO_INVALIDO');

  if (typeof proyectoAutorizado !== 'string' ||
      !/^[A-Za-z0-9_-]{4,128}$/.test(proyectoAutorizado) ||
      orden.projectId !== proyectoAutorizado)
    return fail('PROYECTO_NO_AUTORIZADO');

  if (orden.op !== 'importar_lote')
    return fail('OPERACION_NO_PERMITIDA');

  const uuid =
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

  if (typeof orden.orderId !== 'string' ||
      !uuid.test(orden.orderId))
    return fail('ORDER_ID_INVALIDO');

  const p = orden.payload;

  if (!p || typeof p !== 'object' || Array.isArray(p))
    return fail('PAYLOAD_INVALIDO');

  const mode = p.onDuplicate === undefined
    ? 'skip'
    : p.onDuplicate;

  if (!MODOS_IMPORTACION.includes(mode))
    return fail('MODO_IMPORTACION_INVALIDO');

  if (p.plan?.projectId !== undefined &&
      p.plan.projectId !== proyectoAutorizado)
    return fail('PROYECTO_NO_AUTORIZADO');

  if (p.tickets !== undefined &&
      p.plan?.tickets !== undefined)
    return fail('LOTE_AMBIGUO');

  const tickets = p.tickets !== undefined
    ? p.tickets
    : p.plan?.tickets;

  if (!Array.isArray(tickets) ||
      !tickets.length || tickets.length > 100)
    return fail('LOTE_INVALIDO');

  const ids = new Set();

  for (const t of tickets) {
    if (!t || typeof t !== 'object' ||
        Array.isArray(t) ||
        typeof t.id !== 'string' ||
        !/^[A-Za-z0-9_.-]{2,64}$/.test(t.id) ||
        t.id === '..')
      return fail('CODIGO_INVALIDO');

    if (ids.has(t.id))
      return fail('TICKET_DUPLICADO');

    ids.add(t.id);

    if (mode === 'fill_missing_proof') {
      if (Object.keys(t).some(
          k => !['id','proof'].includes(k)))
        return fail('RECUPERACION_CAMPOS_INVALIDOS');

      if (typeof t.proof !== 'string' ||
          !t.proof.trim() ||
          t.proof.length > 12000)
        return fail('EVIDENCIA_INVALIDA');
    }
  }

  return {
    ok: true,
    projectId: proyectoAutorizado,
    orderId: orden.orderId,
    mode,
    total: tickets.length
  };
}

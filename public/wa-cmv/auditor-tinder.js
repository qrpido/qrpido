(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GeokatuWaAuditorTinder = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /**
   * Módulo desacoplado de Auditoría Humana tipo Tinder para Playbooks BLIB (GWA-10 r6).
   * - Emula (sin modificar) la mecánica táctil y visual de public/inmueble.html:
   *   .story-barras / .story-barra (.vista, .activa #ff6b00),
   *   translate3d(dx,0,0) rotate(dx*0.035deg), umbral Math.abs(dx) > 95,
   *   navigator.vibrate(25), sellos #sello-aprobar (#00ff64, -12deg) / #sello-editar (#ff6b00, 12deg),
   *   botón Rewind (#facc15) con pila de 20 niveles y .bottom-sheet-contenido con drag-handle.
   * - Pausa/reanudación con persistencia exacta de % y ultimo_indice por comercioId.
   * - Cero CDN, cero emojis nativos, cero alert/confirm/prompt.
   */

  const MAX_HISTORIAL_REWIND = 20;
  const UMBRAL_SWIPE_PX = 95;
  const STORAGE_AUDIT_PREFIX = 'geokatu_wa_auditoria_r6_';

  const ESTADOS_VALIDOS = Object.freeze(['pendiente', 'aprobada', 'personalizada', 'descartada']);

  function normalizarEstadoPlantilla(estado) {
    return ESTADOS_VALIDOS.includes(estado) ? estado : 'pendiente';
  }

  function interpolarVistaPrevia(texto, variables) {
    const vars = variables && typeof variables === 'object' ? variables : {};
    return String(texto || '').replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, function (_, clave) {
      if (Object.prototype.hasOwnProperty.call(vars, clave) && vars[clave] !== undefined && vars[clave] !== null && String(vars[clave]).trim() !== '') {
        return String(vars[clave]);
      }
      return '[' + clave + ']';
    });
  }

  function calcularResumenAuditoria(playbooks, prev) {
    const list = Array.isArray(playbooks) ? playbooks : [];
    const base = prev && typeof prev === 'object' ? prev : {};
    let aprobadas = 0;
    let personalizadas = 0;
    let descartadas = 0;

    list.forEach(function (pb) {
      const est = normalizarEstadoPlantilla(pb && pb.estado_auditoria);
      if (est === 'aprobada') aprobadas += 1;
      else if (est === 'personalizada') personalizadas += 1;
      else if (est === 'descartada') descartadas += 1;
    });

    const total = list.length;
    const revisadas = aprobadas + personalizadas + descartadas;
    const porcentaje = total > 0 ? Math.round((revisadas / total) * 100) : 0;
    const estado = total > 0 && revisadas >= total ? 'completada' : revisadas > 0 ? 'en_progreso' : 'pendiente';
    const ultimoIndice = Number.isInteger(base.ultimo_indice) && base.ultimo_indice >= 0
      ? Math.min(base.ultimo_indice, Math.max(0, total - 1))
      : 0;

    return {
      habilitada: base.habilitada !== false,
      solo_aprobadas: base.solo_aprobadas === true,
      estado,
      total,
      revisadas,
      aprobadas,
      personalizadas,
      descartadas,
      porcentaje,
      ultimo_indice: ultimoIndice,
      actualizado_en_ms: Date.now(),
    };
  }

  function siguienteIndicePendiente(playbooks, desde) {
    const list = Array.isArray(playbooks) ? playbooks : [];
    if (list.length === 0) return 0;
    const start = Math.max(0, Math.min(Number(desde) || 0, list.length - 1));
    for (let i = start; i < list.length; i += 1) {
      if (normalizarEstadoPlantilla(list[i].estado_auditoria) === 'pendiente') return i;
    }
    for (let i = 0; i < start; i += 1) {
      if (normalizarEstadoPlantilla(list[i].estado_auditoria) === 'pendiente') return i;
    }
    return Math.min(start, list.length - 1);
  }

  function crearSesionAuditoria({ comercioId, playbooks, auditoria }) {
    const list = Array.isArray(playbooks) ? playbooks : [];
    const resumen = calcularResumenAuditoria(list, auditoria);
    const indice = siguienteIndicePendiente(list, resumen.ultimo_indice);
    return {
      comercioId: String(comercioId || 'demo_comercio_local'),
      playbooks: list,
      indice,
      historial: [],
      resumen: Object.assign({}, resumen, { ultimo_indice: indice }),
    };
  }

  function registrarSnapshot(sesion, idx) {
    const pb = sesion.playbooks[idx];
    if (!pb) return;
    sesion.historial.push({
      indice: idx,
      plantillaId: pb.id,
      previo: {
        estado_auditoria: normalizarEstadoPlantilla(pb.estado_auditoria),
        activa: pb.activa !== false,
        texto: pb.texto || '',
        disparadores: Array.isArray(pb.disparadores) ? pb.disparadores.slice() : [],
        encabezado_opc: pb.encabezado_opc || '',
        cierre_opc: pb.cierre_opc || '',
        etiqueta_cierre: pb.etiqueta_cierre || null,
      },
    });
    if (sesion.historial.length > MAX_HISTORIAL_REWIND) {
      sesion.historial.shift();
    }
  }

  function aprobarActual(sesion) {
    const pb = sesion.playbooks[sesion.indice];
    if (!pb) return { ok: false, motivo: 'SIN_PLANTILLA' };
    registrarSnapshot(sesion, sesion.indice);
    pb.estado_auditoria = 'aprobada';
    pb.activa = true;
    const prox = siguienteIndicePendiente(sesion.playbooks, sesion.indice + 1);
    sesion.indice = prox;
    sesion.resumen = calcularResumenAuditoria(sesion.playbooks, Object.assign({}, sesion.resumen, { ultimo_indice: prox }));
    return { ok: true, accion: 'aprobada', plantillaId: pb.id, resumen: sesion.resumen };
  }

  function personalizarActual(sesion, cambios) {
    const pb = sesion.playbooks[sesion.indice];
    if (!pb) return { ok: false, motivo: 'SIN_PLANTILLA' };
    const patch = cambios && typeof cambios === 'object' ? cambios : {};
    registrarSnapshot(sesion, sesion.indice);

    if (typeof patch.texto === 'string' && patch.texto.trim()) {
      pb.texto = patch.texto.trim();
    }
    if (Array.isArray(patch.disparadores)) {
      pb.disparadores = patch.disparadores.map(function (d) { return String(d || '').trim(); }).filter(Boolean);
    } else if (typeof patch.disparadores === 'string') {
      pb.disparadores = patch.disparadores.split(',').map(function (d) { return d.trim(); }).filter(Boolean);
    }
    if (typeof patch.encabezado_opc === 'string') {
      pb.encabezado_opc = patch.encabezado_opc.trim();
    }
    if (typeof patch.cierre_opc === 'string') {
      pb.cierre_opc = patch.cierre_opc.trim();
    }
    if (patch.etiqueta_cierre !== undefined) {
      const et = String(patch.etiqueta_cierre || '').trim();
      pb.etiqueta_cierre = et || null;
    }

    pb.estado_auditoria = 'personalizada';
    pb.activa = true;
    const prox = siguienteIndicePendiente(sesion.playbooks, sesion.indice + 1);
    sesion.indice = prox;
    sesion.resumen = calcularResumenAuditoria(sesion.playbooks, Object.assign({}, sesion.resumen, { ultimo_indice: prox }));
    return { ok: true, accion: 'personalizada', plantillaId: pb.id, resumen: sesion.resumen };
  }

  function descartarActual(sesion) {
    const pb = sesion.playbooks[sesion.indice];
    if (!pb) return { ok: false, motivo: 'SIN_PLANTILLA' };
    registrarSnapshot(sesion, sesion.indice);
    pb.estado_auditoria = 'descartada';
    pb.activa = false;
    const prox = siguienteIndicePendiente(sesion.playbooks, sesion.indice + 1);
    sesion.indice = prox;
    sesion.resumen = calcularResumenAuditoria(sesion.playbooks, Object.assign({}, sesion.resumen, { ultimo_indice: prox }));
    return { ok: true, accion: 'descartada', plantillaId: pb.id, resumen: sesion.resumen };
  }

  function deshacerUltimo(sesion) {
    if (!Array.isArray(sesion.historial) || sesion.historial.length === 0) {
      return { ok: false, motivo: 'HISTORIAL_VACIO' };
    }
    const snap = sesion.historial.pop();
    const pb = sesion.playbooks[snap.indice];
    if (!pb) return { ok: false, motivo: 'INDICE_INVALIDO' };

    pb.estado_auditoria = snap.previo.estado_auditoria;
    pb.activa = snap.previo.activa;
    pb.texto = snap.previo.texto;
    pb.disparadores = snap.previo.disparadores.slice();
    pb.encabezado_opc = snap.previo.encabezado_opc;
    pb.cierre_opc = snap.previo.cierre_opc;
    pb.etiqueta_cierre = snap.previo.etiqueta_cierre;

    sesion.indice = snap.indice;
    sesion.resumen = calcularResumenAuditoria(sesion.playbooks, Object.assign({}, sesion.resumen, { ultimo_indice: snap.indice }));
    return { ok: true, accion: 'rewind', indice: snap.indice, plantillaId: pb.id, resumen: sesion.resumen };
  }

  function pausarYGuardar(sesion, storageImpl) {
    const store = storageImpl || (typeof window !== 'undefined' ? window.localStorage : null);
    sesion.resumen = calcularResumenAuditoria(
      sesion.playbooks,
      Object.assign({}, sesion.resumen, { ultimo_indice: sesion.indice })
    );
    const payload = {
      comercioId: sesion.comercioId,
      ultimo_indice: sesion.indice,
      resumen: sesion.resumen,
      guardado_en_ms: Date.now(),
    };
    if (store && typeof store.setItem === 'function') {
      try {
        store.setItem(STORAGE_AUDIT_PREFIX + sesion.comercioId, JSON.stringify(payload));
      } catch (_) {
        // Ignorar cuota llena en modo privado
      }
    }
    return payload;
  }

  function cargarProgresoLocal(comercioId, storageImpl) {
    const store = storageImpl || (typeof window !== 'undefined' ? window.localStorage : null);
    if (!store || typeof store.getItem !== 'function') return null;
    try {
      const raw = store.getItem(STORAGE_AUDIT_PREFIX + String(comercioId || ''));
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function vibrarFeedback() {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        navigator.vibrate(25);
      } catch (_) {
        // Ignorar navegadores sin vibración
      }
    }
  }

  function montarAuditorTinder({
    contenedor,
    bottomSheet,
    estadoTenant,
    onCambio,
    onPausar,
    onToast,
  }) {
    if (!contenedor || !estadoTenant) return null;

    const sesion = crearSesionAuditoria({
      comercioId: estadoTenant.comercioId,
      playbooks: estadoTenant.playbooks || [],
      auditoria: estadoTenant.auditoria_playbooks,
    });

    const guardadoPrevio = cargarProgresoLocal(estadoTenant.comercioId);
    if (guardadoPrevio && Number.isInteger(guardadoPrevio.ultimo_indice)) {
      sesion.indice = siguienteIndicePendiente(sesion.playbooks, guardadoPrevio.ultimo_indice);
      sesion.resumen = calcularResumenAuditoria(
        sesion.playbooks,
        Object.assign({}, sesion.resumen, { ultimo_indice: sesion.indice })
      );
    }

    let arrastrando = false;
    let inicioX = 0;
    let deltaX = 0;

    function notificar() {
      estadoTenant.auditoria_playbooks = sesion.resumen;
      pausarYGuardar(sesion);
      if (typeof onCambio === 'function') onCambio(sesion.resumen);
    }

    function abrirBottomSheet() {
      const pb = sesion.playbooks[sesion.indice];
      if (!pb || !bottomSheet) return;
      const inTxt = bottomSheet.querySelector('#audit-edit-texto');
      const inDisp = bottomSheet.querySelector('#audit-edit-disparadores');
      const inEnc = bottomSheet.querySelector('#audit-edit-encabezado');
      const inCie = bottomSheet.querySelector('#audit-edit-cierre');
      const inEti = bottomSheet.querySelector('#audit-edit-etiqueta');
      const titleEl = bottomSheet.querySelector('#audit-sheet-title');

      if (titleEl) titleEl.textContent = 'Personalizar · ' + (pb.titulo || pb.id);
      if (inTxt) inTxt.value = pb.texto || '';
      if (inDisp) inDisp.value = Array.isArray(pb.disparadores) ? pb.disparadores.join(', ') : '';
      if (inEnc) inEnc.value = pb.encabezado_opc || '';
      if (inCie) inCie.value = pb.cierre_opc || '';
      if (inEti) inEti.value = pb.etiqueta_cierre || '';
      bottomSheet.hidden = false;
      bottomSheet.classList.add('is-open');
    }

    function cerrarBottomSheet() {
      if (!bottomSheet) return;
      bottomSheet.classList.remove('is-open');
      bottomSheet.hidden = true;
    }

    function renderizar() {
      sesion.playbooks = Array.isArray(estadoTenant.playbooks) ? estadoTenant.playbooks : [];
      sesion.resumen = calcularResumenAuditoria(
        sesion.playbooks,
        Object.assign({}, estadoTenant.auditoria_playbooks, { ultimo_indice: sesion.indice })
      );

      const barrasHost = contenedor.querySelector('#audit-story-barras');
      const contadorEl = contenedor.querySelector('#audit-counter-label');
      const cardEl = contenedor.querySelector('#audit-swipe-card');
      const emptyEl = contenedor.querySelector('#audit-empty-state');
      const btnRewind = contenedor.querySelector('#btn-audit-rewind');
      const chkSolo = contenedor.querySelector('#chk-audit-solo-aprobadas');

      if (chkSolo) chkSolo.checked = sesion.resumen.solo_aprobadas === true;
      if (btnRewind) btnRewind.disabled = sesion.historial.length === 0;

      if (barrasHost) {
        barrasHost.textContent = '';
        sesion.playbooks.forEach(function (pb, i) {
          const seg = document.createElement('div');
          const est = normalizarEstadoPlantilla(pb.estado_auditoria);
          seg.className = 'story-barra' + (est !== 'pendiente' ? ' vista' : '') + (i === sesion.indice ? ' activa' : '');
          barrasHost.appendChild(seg);
        });
      }

      if (contadorEl) {
        contadorEl.textContent = sesion.resumen.total > 0
          ? `${sesion.resumen.revisadas} de ${sesion.resumen.total} auditadas (${sesion.resumen.porcentaje}%)`
          : 'Sin playbooks generados aún';
      }

      const pb = sesion.playbooks[sesion.indice];
      if (!pb || sesion.resumen.estado === 'completada') {
        if (cardEl) cardEl.hidden = true;
        if (emptyEl) {
          emptyEl.hidden = false;
          const title = emptyEl.querySelector('#audit-empty-title');
          const desc = emptyEl.querySelector('#audit-empty-desc');
          if (sesion.resumen.total === 0) {
            if (title) title.textContent = 'Fabrica tus Playbooks primero';
            if (desc) desc.textContent = 'Completa la Encuesta o pulsa Fabricar Playbooks para auditar tus respuestas una por una.';
          } else {
            if (title) title.textContent = 'Auditoría humana completada (100%)';
            if (desc) desc.textContent = `${sesion.resumen.aprobadas} aprobadas · ${sesion.resumen.personalizadas} personalizadas · ${sesion.resumen.descartadas} descartadas.`;
          }
        }
        return;
      }

      if (emptyEl) emptyEl.hidden = true;
      if (cardEl) {
        cardEl.hidden = false;
        cardEl.style.transform = 'translate3d(0px, 0px, 0px) rotate(0deg)';
        cardEl.style.transition = '';

        const sAprobar = cardEl.querySelector('#sello-aprobar');
        const sEditar = cardEl.querySelector('#sello-editar');
        if (sAprobar) sAprobar.style.opacity = '0';
        if (sEditar) sEditar.style.opacity = '0';

        const tituloEl = cardEl.querySelector('#audit-card-title');
        const capaChip = cardEl.querySelector('#audit-card-capa');
        const etiqChip = cardEl.querySelector('#audit-card-etiqueta');
        const clienteEl = cardEl.querySelector('#audit-msg-cliente');
        const botEl = cardEl.querySelector('#audit-msg-bot');

        if (tituloEl) tituloEl.textContent = pb.titulo || pb.id;
        if (capaChip) capaChip.textContent = pb.modo === 'capa0_fijo' ? 'Capa 0 ($0)' : 'Capa 1';
        if (etiqChip) {
          etiqChip.hidden = !pb.etiqueta_cierre;
          etiqChip.textContent = pb.etiqueta_cierre || '';
        }
        if (clienteEl) {
          const fallbackEjemplo = Array.isArray(pb.disparadores) && pb.disparadores[0]
            ? pb.disparadores[0]
            : 'Hola, necesito información';
          clienteEl.textContent = pb.ejemplo_cliente || fallbackEjemplo;
        }
        if (botEl) {
          const partes = [pb.encabezado_opc, pb.texto, pb.cierre_opc].filter(function (x) { return Boolean(x && String(x).trim()); });
          botEl.textContent = interpolarVistaPrevia(partes.join('\n\n'), estadoTenant.variables_negocio);
        }
      }
    }

    function aplicarAprobar() {
      const r = aprobarActual(sesion);
      if (!r.ok) return;
      vibrarFeedback();
      notificar();
      renderizar();
      if (typeof onToast === 'function') onToast('Plantilla aprobada.');
    }

    function aplicarRewind() {
      const r = deshacerUltimo(sesion);
      if (!r.ok) return;
      vibrarFeedback();
      notificar();
      renderizar();
      if (typeof onToast === 'function') onToast('Se deshizo la última revisión.');
    }

    // Gestos táctiles y de ratón sobre la tarjeta (idénticos a inmueble.html)
    const cardEl = contenedor.querySelector('#audit-swipe-card');
    if (cardEl) {
      const onStart = function (clientX) {
        arrastrando = true;
        inicioX = clientX;
        deltaX = 0;
        cardEl.style.transition = 'none';
      };

      const onMove = function (clientX) {
        if (!arrastrando) return;
        deltaX = clientX - inicioX;
        const rot = deltaX * 0.035;
        cardEl.style.transform = `translate3d(${deltaX}px, 0, 0) rotate(${rot}deg)`;

        const intensidad = Math.min(1, Math.abs(deltaX) / UMBRAL_SWIPE_PX);
        const sAprobar = cardEl.querySelector('#sello-aprobar');
        const sEditar = cardEl.querySelector('#sello-editar');
        if (sAprobar) sAprobar.style.opacity = deltaX > 15 ? String(intensidad) : '0';
        if (sEditar) sEditar.style.opacity = deltaX < -15 ? String(intensidad) : '0';
      };

      const onEnd = function () {
        if (!arrastrando) return;
        arrastrando = false;
        cardEl.style.transition = 'transform 0.22s ease';

        if (Math.abs(deltaX) > UMBRAL_SWIPE_PX) {
          if (deltaX > 0) {
            aplicarAprobar();
          } else {
            cardEl.style.transform = 'translate3d(0px, 0px, 0px) rotate(0deg)';
            const sEditar = cardEl.querySelector('#sello-editar');
            if (sEditar) sEditar.style.opacity = '0';
            vibrarFeedback();
            abrirBottomSheet();
          }
        } else {
          cardEl.style.transform = 'translate3d(0px, 0px, 0px) rotate(0deg)';
          const sAprobar = cardEl.querySelector('#sello-aprobar');
          const sEditar = cardEl.querySelector('#sello-editar');
          if (sAprobar) sAprobar.style.opacity = '0';
          if (sEditar) sEditar.style.opacity = '0';
        }
        deltaX = 0;
      };

      cardEl.addEventListener('touchstart', function (ev) {
        if (ev.touches && ev.touches[0]) onStart(ev.touches[0].clientX);
      }, { passive: true });
      cardEl.addEventListener('touchmove', function (ev) {
        if (ev.touches && ev.touches[0]) onMove(ev.touches[0].clientX);
      }, { passive: true });
      cardEl.addEventListener('touchend', onEnd);

      cardEl.addEventListener('mousedown', function (ev) { onStart(ev.clientX); });
      window.addEventListener('mousemove', function (ev) { if (arrastrando) onMove(ev.clientX); });
      window.addEventListener('mouseup', function () { if (arrastrando) onEnd(); });
    }

    // Botonera inferior de 3 botones + pausa + toggle solo_aprobadas
    const btnRewind = contenedor.querySelector('#btn-audit-rewind');
    const btnEdit = contenedor.querySelector('#btn-audit-edit');
    const btnApprove = contenedor.querySelector('#btn-audit-approve');
    const btnPause = contenedor.querySelector('#btn-audit-pause');
    const chkSolo = contenedor.querySelector('#chk-audit-solo-aprobadas');

    if (btnRewind) btnRewind.addEventListener('click', aplicarRewind);
    if (btnEdit) btnEdit.addEventListener('click', abrirBottomSheet);
    if (btnApprove) btnApprove.addEventListener('click', aplicarAprobar);
    if (btnPause) {
      btnPause.addEventListener('click', function () {
        const saved = pausarYGuardar(sesion);
        notificar();
        if (typeof onToast === 'function') {
          onToast(`Auditoría pausada al ${saved.resumen.porcentaje}%.`);
        }
        if (typeof onPausar === 'function') onPausar(saved.resumen);
      });
    }
    if (chkSolo) {
      chkSolo.addEventListener('change', function () {
        sesion.resumen.solo_aprobadas = chkSolo.checked;
        notificar();
      });
    }

    // Eventos del bottom-sheet de personalización
    if (bottomSheet) {
      const btnClose = bottomSheet.querySelector('#btn-audit-sheet-close');
      const btnDiscard = bottomSheet.querySelector('#btn-audit-sheet-discard');
      const formEdit = bottomSheet.querySelector('#form-audit-edit');

      if (btnClose) btnClose.addEventListener('click', cerrarBottomSheet);
      if (btnDiscard) {
        btnDiscard.addEventListener('click', function () {
          const r = descartarActual(sesion);
          cerrarBottomSheet();
          if (r.ok) {
            vibrarFeedback();
            notificar();
            renderizar();
            if (typeof onToast === 'function') onToast('Plantilla descartada y desactivada.');
          }
        });
      }
      if (formEdit) {
        formEdit.addEventListener('submit', function (ev) {
          ev.preventDefault();
          const cambios = {
            texto: (bottomSheet.querySelector('#audit-edit-texto') || {}).value || '',
            disparadores: (bottomSheet.querySelector('#audit-edit-disparadores') || {}).value || '',
            encabezado_opc: (bottomSheet.querySelector('#audit-edit-encabezado') || {}).value || '',
            cierre_opc: (bottomSheet.querySelector('#audit-edit-cierre') || {}).value || '',
            etiqueta_cierre: (bottomSheet.querySelector('#audit-edit-etiqueta') || {}).value || '',
          };
          const r = personalizarActual(sesion, cambios);
          cerrarBottomSheet();
          if (r.ok) {
            vibrarFeedback();
            notificar();
            renderizar();
            if (typeof onToast === 'function') onToast('Plantilla personalizada y aprobada.');
          }
        });
      }
    }

    renderizar();
    return {
      sesion,
      refrescar: renderizar,
      aprobarActual: aplicarAprobar,
      deshacerUltimo: aplicarRewind,
    };
  }

  return {
    MAX_HISTORIAL_REWIND,
    UMBRAL_SWIPE_PX,
    ESTADOS_VALIDOS,
    interpolarVistaPrevia,
    calcularResumenAuditoria,
    siguienteIndicePendiente,
    crearSesionAuditoria,
    aprobarActual,
    personalizarActual,
    descartarActual,
    deshacerUltimo,
    pausarYGuardar,
    cargarProgresoLocal,
    montarAuditorTinder,
  };
});

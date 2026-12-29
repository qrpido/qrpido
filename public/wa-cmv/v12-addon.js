(function () {
  'use strict';

  /**
   * GEOKATU GWA-12 Frontend Addon (Zero CDN, Zero Emojis, Zero alert/confirm/prompt).
   * Montado dentro de #view-estado .view-inner para respetar el layout Zero-Scroll de SA-12.
   */

  const PORTAL_BASE = '/api/wa/v11/';

  const CRC_TABLE = (function () {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i += 1) {
      let c = i;
      for (let k = 0; k < 8; k += 1) {
        c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      }
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i += 1) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function construirZipBlob(filesMap) {
    const enc = new TextEncoder();
    const localChunks = [];
    const centralChunks = [];
    let offset = 0;

    const entries = Object.entries(filesMap || {});
    for (let i = 0; i < entries.length; i += 1) {
      const nameBytes = enc.encode(entries[i][0]);
      const dataBytes = enc.encode(String(entries[i][1] || ''));
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      const lh = new ArrayBuffer(30 + nameBytes.length);
      const lv = new DataView(lh);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint16(10, 0, true);
      lv.setUint16(12, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      lv.setUint16(28, 0, true);
      new Uint8Array(lh, 30).set(nameBytes);

      localChunks.push(new Uint8Array(lh), dataBytes);

      const ch = new ArrayBuffer(46 + nameBytes.length);
      const cv = new DataView(ch);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint16(12, 0, true);
      cv.setUint16(14, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint16(30, 0, true);
      cv.setUint16(32, 0, true);
      cv.setUint16(34, 0, true);
      cv.setUint16(36, 0, true);
      cv.setUint32(38, 0, true);
      cv.setUint32(42, offset, true);
      new Uint8Array(ch, 46).set(nameBytes);

      centralChunks.push(new Uint8Array(ch));
      offset += 30 + nameBytes.length + size;
    }

    let centralSize = 0;
    for (let i = 0; i < centralChunks.length; i += 1) centralSize += centralChunks[i].length;

    const eocd = new ArrayBuffer(22);
    const ev = new DataView(eocd);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(4, 0, true);
    ev.setUint16(6, 0, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    ev.setUint16(20, 0, true);

    return new Blob([...localChunks, ...centralChunks, new Uint8Array(eocd)], { type: 'application/zip' });
  }

  async function obtenerToken() {
    if (window.GEOKATU_AUTH_CONTEXT && typeof window.GEOKATU_AUTH_CONTEXT.getIdToken === 'function') {
      return window.GEOKATU_AUTH_CONTEXT.getIdToken();
    }
    if (window.firebase && typeof window.firebase.auth === 'function') {
      const u = window.firebase.auth().currentUser;
      if (u && typeof u.getIdToken === 'function') return u.getIdToken();
    }
    return '';
  }

  async function llamarPortal(action, body) {
    const token = await obtenerToken();
    if (!token) throw new Error('Inicia sesion con Google primero.');
    const res = await window.fetch(PORTAL_BASE + action, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: 'Bearer ' + token,
      },
      body: JSON.stringify(body || {}),
    });
    const data = await res.json().catch(function () {
      return {};
    });
    if (!res.ok || !data.ok) {
      const det = Array.isArray(data.rechazadas) && data.rechazadas.length
        ? ' (' + data.rechazadas.join(', ') + ')'
        : '';
      throw new Error((data.error || 'Error HTTP ' + res.status) + det);
    }
    return data;
  }

  function el(tag, cls, txt) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (txt !== undefined) node.textContent = txt;
    return node;
  }

  function montarPanelV12() {
    if (document.getElementById('gk12-panel-root')) return;
    // Montar dentro de #view-estado .view-inner para respetar tabs y Zero-Scroll
    const host =
      document.querySelector('#view-estado .view-inner') ||
      document.querySelector('#view-estado') ||
      document.querySelector('main') ||
      document.body;

    const section = el('article', 'gk12-panel');
    section.id = 'gk12-panel-root';

    const header = el('div', 'gk12-header');
    const titleBox = el('div');
    titleBox.appendChild(el('h2', 'gk12-title', 'Motor Comercial GWA-12 · Conciliacion EDT, Buzz y Ciclo Frontera'));
    titleBox.appendChild(
      el('p', 'gk12-sub', 'Nucleo determinista sin custodia de dinero · Retomas 24h · Parches JSON validados')
    );

    const headActions = el('div', 'gk12-actions');
    const btnActivarV12 = el('button', 'gk12-btn gk12-btn-primary', 'Activar Motor v12');
    btnActivarV12.type = 'button';
    const btnRefrescar = el('button', 'gk12-btn', 'Actualizar cola');
    btnRefrescar.type = 'button';
    headActions.appendChild(btnActivarV12);
    headActions.appendChild(btnRefrescar);
    header.appendChild(titleBox);
    header.appendChild(headActions);
    section.appendChild(header);

    const statusBar = el('p', 'gk12-status', '');
    section.appendChild(statusBar);

    const setStatus = function (msg) {
      statusBar.textContent = msg;
    };

    const grid = el('div', 'gk12-grid');

    const cardTickets = el('div', 'gk12-card');
    cardTickets.appendChild(el('h3', '', 'Conciliacion de pagos (Tickets EDT)'));
    const listaTickets = el('div', 'gk12-list');
    listaTickets.appendChild(el('p', 'gk12-sub', 'Pulsa "Actualizar cola" para cargar tickets pendientes.'));
    cardTickets.appendChild(listaTickets);
    grid.appendChild(cardTickets);

    const cardBuzz = el('div', 'gk12-card');
    cardBuzz.appendChild(el('h3', '', 'Informe proactivo Buzz (0 PII)'));
    const listaBuzz = el('div', 'gk12-list');
    listaBuzz.appendChild(el('p', 'gk12-sub', 'Detecta franjas de abandono, agotados y friccion de pagos.'));
    cardBuzz.appendChild(listaBuzz);
    grid.appendChild(cardBuzz);

    const cardZip = el('div', 'gk12-card');
    cardZip.appendChild(el('h3', '', 'Ciclo Frontera (Exportar ZIP / Importar JSON)'));
    cardZip.appendChild(
      el('p', 'gk12-sub', 'Exporta metricas + instrucciones, audita con tu modelo frontera e importa el JSON resultante.')
    );
    const zipActions = el('div', 'gk12-actions');
    const btnExportZip = el('button', 'gk12-btn gk12-btn-primary', 'Exportar paquete .zip');
    btnExportZip.type = 'button';
    const btnImportJson = el('button', 'gk12-btn gk12-btn-ok', 'Importar parche .json');
    btnImportJson.type = 'button';
    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.json,application/json';
    fileInput.hidden = true;
    zipActions.appendChild(btnExportZip);
    zipActions.appendChild(btnImportJson);
    zipActions.appendChild(fileInput);
    cardZip.appendChild(zipActions);
    grid.appendChild(cardZip);

    section.appendChild(grid);
    if (host.classList && host.classList.contains('view-inner')) {
      const details = el('details', 'gk-accordion');
      details.setAttribute('data-accordion-for', 'gk12-panel-root');
      const summary = el('summary');
      summary.appendChild(el('span', '', 'Herramientas avanzadas · Conciliacion y auditoria'));
      summary.appendChild(el('span', 'gk-accordion-hint', 'Ver detalle'));
      details.appendChild(summary);
      details.appendChild(section);
      host.appendChild(details);
    } else {
      host.appendChild(section);
    }

    function renderTickets(tickets) {
      listaTickets.textContent = '';
      if (!tickets.length) {
        listaTickets.appendChild(el('p', 'gk12-sub', 'Sin tickets de conciliacion registrados todavia.'));
        return;
      }
      tickets.forEach(function (tk) {
        const row = el('div', 'gk12-row');
        const top = el('div', 'gk12-row-top');
        top.appendChild(el('span', '', (tk.ticket_id || tk.id) + ' · ' + (tk.order_id || '')));
        const pillCls =
          tk.status === 'APROBADO_CONCILIADO'
            ? 'gk12-pill gk12-pill-aprobado'
            : tk.status === 'PENDIENTE_REVISION'
              ? 'gk12-pill gk12-pill-pendiente'
              : 'gk12-pill gk12-pill-rechazado';
        top.appendChild(el('span', pillCls, tk.status));
        row.appendChild(top);

        row.appendChild(
          el(
            'p',
            'gk12-sub',
            'Monto: $' + Number(tk.amount_cop || 0).toLocaleString('es-CO') + ' · Ref: ' + (tk.reference_code || 'N/A')
          )
        );

        if (tk.status === 'PENDIENTE_REVISION') {
          const inlineForm = el('div', 'gk12-inline-form');
          const inpMonto = el('input', 'gk12-input');
          inpMonto.type = 'number';
          inpMonto.placeholder = 'Monto recibido COP';
          inpMonto.value = tk.amount_cop ? String(tk.amount_cop) : '';
          const inpNota = el('input', 'gk12-input');
          inpNota.type = 'text';
          inpNota.placeholder = 'Nota de verificacion';

          const resolver = async function (nuevoEstado) {
            setStatus('Aplicando ' + nuevoEstado + ' en ' + tk.ticket_id + '...');
            try {
              await llamarPortal('resolver-ticket', {
                ticketId: tk.ticket_id || tk.id,
                estado: nuevoEstado,
                montoRecibidoCop: inpMonto.value ? Number(inpMonto.value) : undefined,
                nota: inpNota.value.trim(),
              });
              setStatus('Ticket ' + tk.ticket_id + ' cerrado como ' + nuevoEstado + '. Bot notificando al cliente.');
              await cargarDatosV12();
            } catch (e) {
              setStatus('Error: ' + e.message);
            }
          };

          const bOk = el('button', 'gk12-btn gk12-btn-ok', 'Aprobar');
          bOk.type = 'button';
          bOk.addEventListener('click', function () { resolver('APROBADO_CONCILIADO'); });

          const bDif = el('button', 'gk12-btn gk12-btn-warn', 'Diferencia');
          bDif.type = 'button';
          bDif.addEventListener('click', function () { resolver('DIFERENCIA_MONTO'); });

          const bRej = el('button', 'gk12-btn gk12-btn-danger', 'Rechazar');
          bRej.type = 'button';
          bRej.addEventListener('click', function () { resolver('RECHAZADO_SIN_FONDO'); });

          inlineForm.appendChild(inpMonto);
          inlineForm.appendChild(inpNota);
          inlineForm.appendChild(bOk);
          inlineForm.appendChild(bDif);
          inlineForm.appendChild(bRej);
          row.appendChild(inlineForm);
        }

        listaTickets.appendChild(row);
      });
    }

    function renderBuzz(informe) {
      listaBuzz.textContent = '';
      if (!informe) {
        listaBuzz.appendChild(el('p', 'gk12-sub', 'Sin datos Buzz en este periodo.'));
        return;
      }
      const r = informe.resumen || {};
      listaBuzz.appendChild(
        el(
          'p',
          'gk12-sub',
          'Muestras: ' + (r.muestras_buzz || 0) + ' · Abandonos: ' + (r.abandonos_total || 0) + ' · Friccion pago: ' + (r.fricciones_pago || 0)
        )
      );
      const recs = Array.isArray(informe.recomendaciones) ? informe.recomendaciones : [];
      if (!recs.length) {
        listaBuzz.appendChild(el('p', 'gk12-sub', 'Operacion estable: sin alertas criticas este mes.'));
        return;
      }
      recs.forEach(function (rec) {
        const item = el('div', 'gk12-row');
        item.appendChild(el('strong', '', '[' + String(rec.area || 'general').toUpperCase() + '] ' + rec.hallazgo));
        item.appendChild(el('p', 'gk12-sub', rec.accion_sugerida));
        listaBuzz.appendChild(item);
      });
    }

    async function cargarDatosV12() {
      setStatus('Consultando cola EDT e informe Buzz...');
      try {
        const [tRes, bRes] = await Promise.all([
          llamarPortal('tickets-conciliacion', {}),
          llamarPortal('buzz-informe', {}),
        ]);
        renderTickets(tRes.tickets || []);
        renderBuzz(bRes.informe || null);
        setStatus('Datos GWA-12 actualizados.');
      } catch (e) {
        setStatus('Aviso: ' + e.message);
      }
    }

    btnRefrescar.addEventListener('click', cargarDatosV12);

    btnActivarV12.addEventListener('click', async function () {
      setStatus('Activando motor determinista GWA-12...');
      try {
        await llamarPortal('modo-comercial-v12', { v12_comercial: true });
        setStatus('Motor comercial determinista GWA-12 activado para tu comercio.');
      } catch (e) {
        setStatus('Error: ' + e.message);
      }
    });

    btnExportZip.addEventListener('click', async function () {
      setStatus('Generando paquete .zip de auditoria...');
      try {
        const data = await llamarPortal('exportar-paquete-ia', {});
        const blob = construirZipBlob(data.files || {});
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'geokatu-auditoria-ia-' + (data.comercioId || 'comercio') + '.zip';
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(function () { URL.revokeObjectURL(url); }, 3000);
        setStatus('Paquete .zip descargado con huella_buzz.json, reglas_actuales.json e instrucciones.');
      } catch (e) {
        setStatus('Error exportando .zip: ' + e.message);
      }
    });

    btnImportJson.addEventListener('click', function () {
      fileInput.value = '';
      fileInput.click();
    });

    fileInput.addEventListener('change', async function () {
      const f = fileInput.files && fileInput.files[0];
      if (!f) return;
      try {
        const rawText = await f.text();
        const parsed = JSON.parse(rawText);
        setStatus('Validando parche JSON contra allowlist estricta...');
        const res = await llamarPortal('importar-parche-ia', { patch: parsed });
        setStatus('Parche aplicado con exito en: ' + (res.aplicadas || []).join(', '));
      } catch (e) {
        setStatus('Parche rechazado: ' + e.message);
      }
    });

    const simMessages = document.getElementById('sim-messages');
    if (simMessages && simMessages.parentElement && !document.getElementById('gk12-qa-bar')) {
      simMessages.parentElement.classList.add('has-gk12-qa');
      const qaBar = el('div', 'gk12-qa-bar');
      qaBar.id = 'gk12-qa-bar';
      const qaLabel = el('span', '', 'Sandbox QA aislado · Turnos: 0 / 6');
      const btnResetQa = el('button', 'gk12-btn gk12-btn-primary', 'Reiniciar chat QA');
      btnResetQa.type = 'button';

      const actualizarContadorQa = function () {
        const turnos = simMessages.querySelectorAll('.sim-bubble-user').length;
        if (turnos >= 6) {
          qaLabel.textContent = 'Sandbox QA (' + turnos + ' turnos): Reinicia el chat para simular otro tipo de cliente.';
        } else {
          qaLabel.textContent = 'Sandbox QA aislado · Turnos: ' + turnos + ' / 6';
        }
      };

      const obs = new MutationObserver(actualizarContadorQa);
      obs.observe(simMessages, { childList: true });

      btnResetQa.addEventListener('click', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        const btnLimpiar = document.getElementById('btn-sim-reset');
        if (btnLimpiar) btnLimpiar.click();
        simMessages.textContent = '';
        qaLabel.textContent = 'Sandbox QA aislado · Turnos: 0 / 6 (Chat reiniciado)';
      });

      qaBar.appendChild(qaLabel);
      qaBar.appendChild(btnResetQa);
      simMessages.parentElement.insertBefore(qaBar, simMessages);
    }

    // Selector rapido de tipo de negocio en la encuesta (sincronizado con #select-modo-operativo)
    const wizShell = document.querySelector('#subpanel-encuesta .wizard-shell');
    const hiddenModo = document.getElementById('select-modo-operativo');
    if (wizShell && hiddenModo && !document.getElementById('gk12-wizard-mode-bar')) {
      const modos = [
        { val: 'comercio_ventas', label: 'Tienda' },
        { val: 'servicios_citas', label: 'Citas' },
        { val: 'soporte_campana', label: 'Soporte' },
        { val: 'atencion_general', label: 'General' },
      ];
      const bar = el('div', 'gk12-wizard-mode-bar');
      bar.id = 'gk12-wizard-mode-bar';
      bar.appendChild(el('span', 'gk12-wizard-mode-label', 'Modo:'));
      const pills = [];
      const syncPills = function () {
        const cur = hiddenModo.value || 'comercio_ventas';
        pills.forEach(function (p) {
          p.classList.toggle('is-active', p.dataset.modo === cur);
        });
      };
      modos.forEach(function (m) {
        const b = el('button', 'gk12-mode-pill', m.label);
        b.type = 'button';
        b.dataset.modo = m.val;
        b.addEventListener('click', function () {
          const optBtn = document.querySelector('.gk-tactile-select[data-for="select-modo-operativo"] [data-value="' + m.val + '"]');
          if (optBtn) {
            optBtn.click();
          } else {
            hiddenModo.value = m.val;
            hiddenModo.dispatchEvent(new Event('change', { bubbles: true }));
          }
          syncPills();
        });
        pills.push(b);
        bar.appendChild(b);
      });
      hiddenModo.addEventListener('change', syncPills);
      const mb = document.getElementById('modo-badge');
      if (mb) new MutationObserver(syncPills).observe(mb, { childList: true, characterData: true, subtree: true });
      syncPills();
      setTimeout(syncPills, 700);
      setTimeout(syncPills, 2000); /* v12d-p2-sync */
      wizShell.insertBefore(bar, wizShell.firstChild);
    }
  }

  if (window.firebase && typeof window.firebase.auth === 'function') {
    try {
      window.firebase.auth().onAuthStateChanged(function (u) {
        const mn = document.getElementById('v-meta-note');
        if (u && mn && /Primero inicia sesi/i.test(mn.textContent || '')) {
          mn.textContent = 'Sesión activa. Listo para conectar con Meta.';
        }
      });
    } catch (_) {}
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', montarPanelV12);
  } else {
    montarPanelV12();
  }
})();

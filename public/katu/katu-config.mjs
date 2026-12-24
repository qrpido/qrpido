// GEOKATU · Modulo Nativo Configuracion, Identidad y Branding en KATU (SA-12)
// Reemplaza oficina.html, oficina.js y gestion-negocio.html sin iframes ni dobles menus.
// 100% Offline-First, cero CDN, cero select nativo, cero dialogos nativos, cero emojis.

import {
  TEMAS_BRANDING,
  NICHOS_COMERCIALES,
  normalizarContextoNegocio,
  cargarContextoNegocioLocal,
  guardarContextoNegocioLocal,
  construirVariablesAgenteDesdeContexto,
} from './katu-bus.mjs?v=sa12';

import {
  aplicarContextoAPerfilWhatsApp,
  sincronizarConfigNube,
  cargarConfigNube,
} from './katu-nube.mjs?v=sa12';

export const EQUIPO_STORAGE_KEY = 'geokatu.katu.equipo.v1';
export const SEDES_STORAGE_KEY = 'geokatu.katu.sedes.v1';
export const MIN_MS_CONFIRMAR_BORRADO = 250;

export const ROLES_EQUIPO = Object.freeze([
  Object.freeze({ id: 'cajero', titulo: 'Cajero POS', permisos: ['pos', 'catalogo'] }),
  Object.freeze({ id: 'bodega', titulo: 'Operario WMS', permisos: ['wms'] }),
  Object.freeze({ id: 'mixto', titulo: 'Tienda + Bodega', permisos: ['pos', 'wms', 'catalogo'] }),
  Object.freeze({ id: 'admin', titulo: 'Administrador', permisos: ['pos', 'wms', 'catalogo', 'whatsapp', 'config'] }),
]);

export const TIPOS_SEDE = Object.freeze([
  Object.freeze({ id: 'piso_venta', titulo: 'Piso de venta' }),
  Object.freeze({ id: 'bodega', titulo: 'Bodega' }),
  Object.freeze({ id: 'sucursal', titulo: 'Sucursal completa' }),
]);

export function generarPinOperarioSeguro() {
  const buf = new Uint32Array(1);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(buf);
    return String(1000 + (buf[0] % 9000));
  }
  return String(1000 + Math.floor(Math.random() * 9000));
}

export function normalizarOperario(raw = {}) {
  const rolValido = ROLES_EQUIPO.some((r) => r.id === raw.rol) ? raw.rol : 'cajero';
  const pinLimpio = String(raw.pin || '').replace(/\D+/g, '').slice(0, 4);
  return {
    id: String(raw.id || 'op_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)).trim().slice(0, 48),
    nombre: String(raw.nombre || '').trim().slice(0, 80),
    telefono: String(raw.telefono || '').replace(/\D+/g, '').slice(0, 15),
    rol: rolValido,
    pin: pinLimpio.length === 4 ? pinLimpio : generarPinOperarioSeguro(),
    sedeId: String(raw.sedeId || 'principal').trim().slice(0, 48) || 'principal',
    horario: String(raw.horario || '08:00 - 18:00').trim().slice(0, 32),
    activo: raw.activo !== false,
    actualizadoEnMs: Number(raw.actualizadoEnMs || Date.now()) || Date.now(),
  };
}

export function normalizarSede(raw = {}) {
  const tipoValido = TIPOS_SEDE.some((t) => t.id === raw.tipo) ? raw.tipo : 'piso_venta';
  return {
    id: String(raw.id || 'sede_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)).trim().slice(0, 48),
    nombre: String(raw.nombre || 'Sede Principal').trim().slice(0, 60) || 'Sede Principal',
    tipo: tipoValido,
    direccion: String(raw.direccion || '').trim().slice(0, 120),
    activa: raw.activa !== false,
  };
}

export function cargarEquipoLocal(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(EQUIPO_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.map(normalizarOperario) : [];
  } catch {
    return [];
  }
}

export function guardarEquipoLocal(lista, storage = globalThis.localStorage) {
  const clean = (Array.isArray(lista) ? lista : []).slice(0, 100).map(normalizarOperario);
  try {
    storage?.setItem(EQUIPO_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignorar cuota
  }
  return clean;
}

export function cargarSedesLocal(storage = globalThis.localStorage) {
  try {
    const raw = storage?.getItem(SEDES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map(normalizarSede);
    }
  } catch {
    // Usar default
  }
  return [
    normalizarSede({ id: 'principal', nombre: 'Sede Principal', tipo: 'piso_venta', direccion: '' }),
    normalizarSede({ id: 'bodega_central', nombre: 'Bodega Central', tipo: 'bodega', direccion: '' }),
  ];
}

export function guardarSedesLocal(lista, storage = globalThis.localStorage) {
  const clean = (Array.isArray(lista) ? lista : []).slice(0, 30).map(normalizarSede);
  if (!clean.length) clean.push(normalizarSede({ id: 'principal', nombre: 'Sede Principal', tipo: 'piso_venta' }));
  try {
    storage?.setItem(SEDES_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignorar cuota
  }
  return clean;
}

/**
 * Reasigna la sede activa si fue eliminada para evitar referencias huerfanas en cabecera y variables_negocio.
 */
export function resolverSedeActivaTrasBorrado(ctxActual, sedesRestantes = []) {
  const c = normalizarContextoNegocio(ctxActual);
  const lista = Array.isArray(sedesRestantes) && sedesRestantes.length
    ? sedesRestantes
    : [normalizarSede({ id: 'principal', nombre: 'Sede Principal', tipo: 'piso_venta' })];
  const existe = lista.find((s) => s.id === c.sedeActivaId);
  if (existe) {
    return { cambiado: false, contexto: c };
  }
  const nueva = lista[0];
  return {
    cambiado: true,
    contexto: normalizarContextoNegocio({
      ...c,
      sedeActivaId: nueva.id,
      sedeActivaNombre: nueva.nombre,
    }),
  };
}

/**
 * Fusiona un cambio de chip (24h, nicho, tema) preservando integramente los textos del borrador.
 */
export function aplicarCambioBorradorIdentidad(borradorActual, cambios = {}) {
  const base = borradorActual && typeof borradorActual === 'object' ? borradorActual : {};
  return {
    ...base,
    ...cambios,
  };
}

/**
 * Renderiza el modulo nativo Configuracion, Identidad y Branding dentro de un contenedor DOM.
 */
export function renderVistaConfiguracionKatu(container, {
  projectTitle = 'Mi Negocio',
  onVolverEdt = () => {},
  onAbrirModulo = () => {},
  onAviso = () => {},
  onContextoActualizado = () => {},
  onSincronizarNube = null,
} = {}) {
  if (!container) return;

  let ctx = cargarContextoNegocioLocal();
  if (ctx.nombre === 'Mi Negocio' && projectTitle && projectTitle !== 'Proyecto Principal' && projectTitle !== 'KATU') {
    ctx = normalizarContextoNegocio({ ...ctx, nombre: projectTitle });
  }
  let equipo = cargarEquipoLocal();
  let sedes = cargarSedesLocal();

  // Sanear sede huerfana al montar si existia de una sesion anterior
  const saneoSede = resolverSedeActivaTrasBorrado(ctx, sedes);
  if (saneoSede.cambiado) {
    ctx = guardarContextoNegocioLocal(saneoSede.contexto);
    aplicarContextoAPerfilWhatsApp(ctx);
  }

  const uiState = container._katuCfgState || {
    tab: 'identidad',
    rolNuevo: 'cajero',
    tipoSedeNueva: 'piso_venta',
    confirmDelOp: '',
    confirmDelOpTs: 0,
    confirmDelSede: '',
    confirmDelSedeTs: 0,
    syncEstado: 'local',
    hidratoNube: false,
    draftIdentidad: { ...ctx },
    draftEquipo: { nombre: '', telefono: '', pin: generarPinOperarioSeguro(), horario: '08:00 - 18:00' },
    draftSede: { nombre: '', direccion: '' },
  };
  if (!uiState.draftIdentidad) uiState.draftIdentidad = { ...ctx };
  if (!uiState.draftEquipo) uiState.draftEquipo = { nombre: '', telefono: '', pin: generarPinOperarioSeguro(), horario: '08:00 - 18:00' };
  if (!uiState.draftSede) uiState.draftSede = { nombre: '', direccion: '' };
  container._katuCfgState = uiState;

  async function sincronizarAhora({ silencioso = false } = {}) {
    uiState.syncEstado = 'sincronizando';
    dibujar();
    const res = await sincronizarConfigNube({ ctx, equipo, sedes });
    uiState.syncEstado = res.ok ? 'nube' : 'local_pendiente';
    dibujar();
    if (!silencioso) {
      onAviso(res.ok ? 'Identidad, equipo y sedes respaldados en Firestore.' : 'Guardado local (sin sesion o sin red).');
    }
  }

  function guardarYPropagar(nuevoCtx, aviso = 'Configuracion guardada.') {
    ctx = guardarContextoNegocioLocal(nuevoCtx);
    uiState.draftIdentidad = { ...ctx };
    aplicarContextoAPerfilWhatsApp(ctx);
    onContextoActualizado(ctx);
    if (typeof onSincronizarNube === 'function') {
      void onSincronizarNube({ ctx, equipo, sedes });
    }
    void sincronizarAhora({ silencioso: true });
    onAviso(aviso);
    dibujar();
  }

  if (!uiState.hidratoNube) {
    uiState.hidratoNube = true;
    void cargarConfigNube(ctx).then((res) => {
      if (res.ok && res.contexto && res.contexto.actualizadoEnMs > ctx.actualizadoEnMs) {
        const ajustado = resolverSedeActivaTrasBorrado(res.contexto, sedes).contexto;
        ctx = guardarContextoNegocioLocal(ajustado);
        uiState.draftIdentidad = { ...ctx };
        uiState.syncEstado = 'nube';
        onContextoActualizado(ctx);
        dibujar();
      } else if (res.ok) {
        uiState.syncEstado = 'nube';
        dibujar();
      }
    });
  }

  function dibujar() {
    container.replaceChildren();

    // Barra superior compacta
    const head = document.createElement('div');
    head.className = 'sa-stage-bar';
    const tg = document.createElement('div');
    tg.className = 'sa-stage-title';
    const h2 = document.createElement('strong');
    h2.textContent = 'Configuracion y Branding · ' + ctx.nombre;
    const sm = document.createElement('small');
    sm.textContent = `Nicho: ${ctx.nicho} · Sede activa: ${ctx.sedeActivaNombre}`;
    tg.append(h2, sm);

    const ctrls = document.createElement('div');
    ctrls.className = 'sa-stage-controls';

    const pill = document.createElement('span');
    pill.className = 'sa-sync-pill';
    pill.dataset.estado = uiState.syncEstado;
    pill.textContent =
      uiState.syncEstado === 'nube'
        ? 'Firestore OK'
        : uiState.syncEstado === 'sincronizando'
          ? 'Guardando...'
          : 'Local offline';

    const btnSync = document.createElement('button');
    btnSync.type = 'button';
    btnSync.className = 'btn sm ghost';
    btnSync.textContent = 'Sincronizar';
    btnSync.addEventListener('click', () => void sincronizarAhora({ silencioso: false }));

    const btnBack = document.createElement('button');
    btnBack.type = 'button';
    btnBack.className = 'btn sm primary';
    btnBack.textContent = 'KATU';
    btnBack.addEventListener('click', onVolverEdt);

    ctrls.append(pill, btnSync, btnBack);
    head.append(tg, ctrls);
    container.append(head);

    const body = document.createElement('div');
    body.className = 'sa-tablas-body';

    // Selector de sub-secciones con chips tactiles (0 select nativo)
    const tabsRow = document.createElement('div');
    tabsRow.className = 'sa-chips-row';
    const tabs = [
      ['identidad', 'Identidad y Branding'],
      ['equipo', `Equipo (${equipo.length})`],
      ['sedes', `Sedes y Bodegas (${sedes.length})`],
      ['conexiones', 'Puentes y Agente'],
    ];
    for (const [id, lbl] of tabs) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.setAttribute('aria-pressed', String(uiState.tab === id));
      chip.textContent = lbl;
      chip.addEventListener('click', () => {
        uiState.tab = id;
        uiState.confirmDelOp = '';
        uiState.confirmDelSede = '';
        dibujar();
      });
      tabsRow.append(chip);
    }
    body.append(tabsRow);

    if (uiState.tab === 'identidad') {
      const draft = uiState.draftIdentidad;
      const card = document.createElement('section');
      card.className = 'card sa-cfg-card';

      const title = document.createElement('h3');
      title.className = 'sa-wa-title';
      title.textContent = 'ADN del Negocio (alimenta KATU, Catalogo y WhatsApp)';
      card.append(title);

      const grid = document.createElement('div');
      grid.className = 'sa-cfg-grid';

      const mkField = (key, label, type, value, placeholder) => {
        const wrap = document.createElement('label');
        wrap.className = 'sa-field';
        const sp = document.createElement('span');
        sp.textContent = label;
        const inp = document.createElement('input');
        inp.type = type;
        inp.value = String(value ?? '');
        inp.placeholder = placeholder;
        inp.addEventListener('input', () => {
          uiState.draftIdentidad[key] = inp.value;
        });
        wrap.append(sp, inp);
        return { wrap, inp };
      };

      const fNombre = mkField('nombre', 'Nombre comercial', 'text', draft.nombre, 'Ej. Clinica Sonrisa Pinares');
      const fSlogan = mkField('slogan', 'Eslogan corto', 'text', draft.slogan, 'Ej. Odontologia moderna en Pereira');
      const fWa = mkField('whatsapp', 'WhatsApp del negocio (con 57)', 'tel', draft.whatsapp, '573001234567');
      const fDir = mkField('direccion', 'Direccion fisica', 'text', draft.direccion, 'Ej. Cra 14 # 12-40, Pinares');
      const fPlus = mkField('plusCode', 'Plus Code (opcional)', 'text', draft.plusCode, 'Ej. R769+XX Pereira');
      const fIg = mkField('instagram', 'Instagram (sin @)', 'text', draft.instagram, 'minegocio_pereira');
      const fIni = mkField('horaInicio', 'Hora apertura', 'time', draft.horaInicio, '08:00');
      const fFin = mkField('horaFin', 'Hora cierre', 'time', draft.horaFin, '19:00');

      const capturarInputs = () => {
        uiState.draftIdentidad = aplicarCambioBorradorIdentidad(uiState.draftIdentidad, {
          nombre: fNombre.inp.value,
          slogan: fSlogan.inp.value,
          whatsapp: fWa.inp.value,
          direccion: fDir.inp.value,
          plusCode: fPlus.inp.value,
          instagram: fIg.inp.value,
          horaInicio: fIni.inp.value,
          horaFin: fFin.inp.value,
        });
      };

      grid.append(
        fNombre.wrap, fSlogan.wrap, fWa.wrap, fDir.wrap,
        fPlus.wrap, fIg.wrap, fIni.wrap, fFin.wrap,
      );
      card.append(grid);

      // Chip horario 24h (preserva todo lo tecleado en borrador)
      const row24 = document.createElement('div');
      row24.className = 'sa-chips-row';
      const chip24 = document.createElement('button');
      chip24.type = 'button';
      chip24.className = 'chip sa-mini-chip';
      chip24.setAttribute('aria-pressed', String(Boolean(draft.horario24h)));
      chip24.textContent = draft.horario24h ? 'Atencion 24 horas: ACTIVO' : 'Atencion 24 horas: NO';
      chip24.addEventListener('click', () => {
        capturarInputs();
        uiState.draftIdentidad = aplicarCambioBorradorIdentidad(uiState.draftIdentidad, {
          horario24h: !uiState.draftIdentidad.horario24h,
        });
        dibujar();
      });
      row24.append(chip24);
      card.append(row24);

      // Nicho por chips (preserva borrador)
      const nichoLbl = document.createElement('span');
      nichoLbl.className = 'sa-section-label';
      nichoLbl.textContent = 'Rubro / Nicho comercial';
      const nichoRow = document.createElement('div');
      nichoRow.className = 'sa-chips-row';
      for (const n of NICHOS_COMERCIALES) {
        const cBtn = document.createElement('button');
        cBtn.type = 'button';
        cBtn.className = 'chip sa-mini-chip';
        cBtn.setAttribute('aria-pressed', String(draft.nicho === n));
        cBtn.textContent = n;
        cBtn.addEventListener('click', () => {
          capturarInputs();
          uiState.draftIdentidad = aplicarCambioBorradorIdentidad(uiState.draftIdentidad, { nicho: n });
          dibujar();
        });
        nichoRow.append(cBtn);
      }
      card.append(nichoLbl, nichoRow);

      // Tema visual (Branding) por chips (preserva borrador)
      const temaLbl = document.createElement('span');
      temaLbl.className = 'sa-section-label';
      temaLbl.textContent = 'Estetica / Tema de vitrina';
      const temaRow = document.createElement('div');
      temaRow.className = 'sa-chips-row';
      for (const t of TEMAS_BRANDING) {
        const tBtn = document.createElement('button');
        tBtn.type = 'button';
        tBtn.className = 'chip sa-mini-chip';
        tBtn.setAttribute('aria-pressed', String(draft.tema === t.id));
        tBtn.textContent = t.titulo;
        tBtn.addEventListener('click', () => {
          capturarInputs();
          uiState.draftIdentidad = aplicarCambioBorradorIdentidad(uiState.draftIdentidad, {
            tema: t.id,
            colorPrimario: t.acento,
          });
          dibujar();
        });
        temaRow.append(tBtn);
      }
      card.append(temaLbl, temaRow);

      const foot = document.createElement('div');
      foot.className = 'row-between sa-wa-foot';
      const btnSave = document.createElement('button');
      btnSave.type = 'button';
      btnSave.className = 'btn sm primary';
      btnSave.textContent = 'Guardar identidad y propagar';
      btnSave.addEventListener('click', () => {
        capturarInputs();
        guardarYPropagar(
          {
            ...ctx,
            ...uiState.draftIdentidad,
          },
          'Identidad y branding guardados y propagados a KATU.',
        );
      });
      foot.append(btnSave);
      card.append(foot);
      body.append(card);
    } else if (uiState.tab === 'equipo') {
      const card = document.createElement('section');
      card.className = 'card sa-cfg-card';

      const headEq = document.createElement('div');
      headEq.className = 'row-between';
      const h3 = document.createElement('h3');
      h3.className = 'sa-wa-title';
      h3.textContent = 'Equipo y Operarios';
      const linkEmp = document.createElement('a');
      linkEmp.className = 'btn sm ghost sa-link-btn';
      linkEmp.href = '/oficinaempleado';
      linkEmp.target = '_blank';
      linkEmp.rel = 'noopener';
      linkEmp.textContent = 'Portal empleado';
      headEq.append(h3, linkEmp);
      card.append(headEq);

      const formGrid = document.createElement('div');
      formGrid.className = 'sa-cfg-grid';
      const inNom = document.createElement('input');
      inNom.type = 'text';
      inNom.value = uiState.draftEquipo.nombre;
      inNom.placeholder = 'Nombre del operario';
      inNom.addEventListener('input', () => { uiState.draftEquipo.nombre = inNom.value; });

      const inTel = document.createElement('input');
      inTel.type = 'tel';
      inTel.value = uiState.draftEquipo.telefono;
      inTel.placeholder = 'Telefono (opcional)';
      inTel.addEventListener('input', () => { uiState.draftEquipo.telefono = inTel.value; });

      const inPin = document.createElement('input');
      inPin.type = 'text';
      inPin.maxLength = 4;
      inPin.value = uiState.draftEquipo.pin;
      inPin.placeholder = 'PIN 4 digitos';
      inPin.addEventListener('input', () => { uiState.draftEquipo.pin = inPin.value; });

      const inHor = document.createElement('input');
      inHor.type = 'text';
      inHor.value = uiState.draftEquipo.horario;
      inHor.placeholder = 'Turno / Horario';
      inHor.addEventListener('input', () => { uiState.draftEquipo.horario = inHor.value; });

      formGrid.append(inNom, inTel, inPin, inHor);
      card.append(formGrid);

      const rolRow = document.createElement('div');
      rolRow.className = 'sa-chips-row';
      for (const r of ROLES_EQUIPO) {
        const rb = document.createElement('button');
        rb.type = 'button';
        rb.className = 'chip sa-mini-chip';
        rb.setAttribute('aria-pressed', String(uiState.rolNuevo === r.id));
        rb.textContent = r.titulo;
        rb.addEventListener('click', () => {
          uiState.rolNuevo = r.id;
          dibujar();
        });
        rolRow.append(rb);
      }
      card.append(rolRow);

      const btnAddOp = document.createElement('button');
      btnAddOp.type = 'button';
      btnAddOp.className = 'btn sm primary';
      btnAddOp.textContent = '+ Registrar operario';
      btnAddOp.addEventListener('click', () => {
        const nombre = inNom.value.trim();
        if (!nombre) {
          onAviso('Escribe el nombre del operario.');
          return;
        }
        equipo = guardarEquipoLocal([
          ...equipo,
          normalizarOperario({
            nombre,
            telefono: inTel.value,
            pin: inPin.value,
            rol: uiState.rolNuevo,
            sedeId: ctx.sedeActivaId,
            horario: inHor.value,
          }),
        ]);
        uiState.draftEquipo = { nombre: '', telefono: '', pin: generarPinOperarioSeguro(), horario: '08:00 - 18:00' };
        uiState.confirmDelOp = '';
        if (typeof onSincronizarNube === 'function') void onSincronizarNube({ ctx, equipo, sedes });
        void sincronizarAhora({ silencioso: true });
        onAviso('Operario registrado.');
        dibujar();
      });
      card.append(btnAddOp);

      const list = document.createElement('div');
      list.className = 'sa-cfg-list';
      if (!equipo.length) {
        const empty = document.createElement('small');
        empty.className = 'sa-wa-sub';
        empty.textContent = 'Aun no hay operarios registrados. Agrega cajeros o personal de bodega.';
        list.append(empty);
      } else {
        for (const op of equipo) {
          const item = document.createElement('div');
          item.className = 'sa-cfg-item';
          const info = document.createElement('div');
          const st = document.createElement('strong');
          st.textContent = `${op.nombre} · PIN ${op.pin}`;
          const sm = document.createElement('small');
          const rolTxt = ROLES_EQUIPO.find((r) => r.id === op.rol)?.titulo || op.rol;
          sm.textContent = `${rolTxt} · ${op.horario}`;
          info.append(st, sm);

          const acts = document.createElement('div');
          acts.className = 'row-gap';
          const confirmando = uiState.confirmDelOp === op.id;

          if (confirmando) {
            const btnCancel = document.createElement('button');
            btnCancel.type = 'button';
            btnCancel.className = 'btn sm ghost';
            btnCancel.textContent = 'Cancelar';
            btnCancel.addEventListener('click', () => {
              uiState.confirmDelOp = '';
              uiState.confirmDelOpTs = 0;
              dibujar();
            });
            acts.append(btnCancel);
          }

          const btnDel = document.createElement('button');
          btnDel.type = 'button';
          btnDel.className = confirmando ? 'btn sm primary sa-del-confirm' : 'btn sm ghost sa-del-btn';
          btnDel.dataset.confirmar = String(confirmando);
          btnDel.textContent = confirmando ? 'Confirmar' : 'Quitar';
          btnDel.addEventListener('click', (ev) => {
            ev.stopPropagation();
            if (uiState.confirmDelOp !== op.id) {
              uiState.confirmDelOp = op.id;
              uiState.confirmDelOpTs = Date.now();
              onAviso(`Pulsa Confirmar para retirar a ${op.nombre}.`);
              dibujar();
              return;
            }
            if (Date.now() - uiState.confirmDelOpTs < MIN_MS_CONFIRMAR_BORRADO) return;
            equipo = guardarEquipoLocal(equipo.filter((x) => x.id !== op.id));
            uiState.confirmDelOp = '';
            uiState.confirmDelOpTs = 0;
            void sincronizarAhora({ silencioso: true });
            onAviso('Operario retirado.');
            dibujar();
          });
          acts.append(btnDel);
          item.append(info, acts);
          list.append(item);
        }
      }
      card.append(list);
      body.append(card);
    } else if (uiState.tab === 'sedes') {
      const card = document.createElement('section');
      card.className = 'card sa-cfg-card';
      const h3 = document.createElement('h3');
      h3.className = 'sa-wa-title';
      h3.textContent = 'Sedes, Piso de Venta y Bodegas';
      card.append(h3);

      const sGrid = document.createElement('div');
      sGrid.className = 'sa-cfg-grid';
      const inNomS = document.createElement('input');
      inNomS.type = 'text';
      inNomS.value = uiState.draftSede.nombre;
      inNomS.placeholder = 'Nombre (ej. Bodega Cuba)';
      inNomS.addEventListener('input', () => { uiState.draftSede.nombre = inNomS.value; });

      const inDirS = document.createElement('input');
      inDirS.type = 'text';
      inDirS.value = uiState.draftSede.direccion;
      inDirS.placeholder = 'Direccion o referencia';
      inDirS.addEventListener('input', () => { uiState.draftSede.direccion = inDirS.value; });

      sGrid.append(inNomS, inDirS);
      card.append(sGrid);

      const tipoRow = document.createElement('div');
      tipoRow.className = 'sa-chips-row';
      for (const ts of TIPOS_SEDE) {
        const tb = document.createElement('button');
        tb.type = 'button';
        tb.className = 'chip sa-mini-chip';
        tb.setAttribute('aria-pressed', String(uiState.tipoSedeNueva === ts.id));
        tb.textContent = ts.titulo;
        tb.addEventListener('click', () => {
          uiState.tipoSedeNueva = ts.id;
          dibujar();
        });
        tipoRow.append(tb);
      }
      card.append(tipoRow);

      const btnAddSede = document.createElement('button');
      btnAddSede.type = 'button';
      btnAddSede.className = 'btn sm primary';
      btnAddSede.textContent = '+ Agregar sede / bodega';
      btnAddSede.addEventListener('click', () => {
        const nombre = inNomS.value.trim();
        if (!nombre) {
          onAviso('Escribe el nombre de la sede o bodega.');
          return;
        }
        sedes = guardarSedesLocal([
          ...sedes,
          normalizarSede({ nombre, tipo: uiState.tipoSedeNueva, direccion: inDirS.value }),
        ]);
        uiState.draftSede = { nombre: '', direccion: '' };
        uiState.confirmDelSede = '';
        void sincronizarAhora({ silencioso: true });
        onAviso('Sede creada.');
        dibujar();
      });
      card.append(btnAddSede);

      const list = document.createElement('div');
      list.className = 'sa-cfg-list';
      for (const s of sedes) {
        const item = document.createElement('div');
        item.className = 'sa-cfg-item';
        const info = document.createElement('div');
        const st = document.createElement('strong');
        st.textContent = s.nombre + (ctx.sedeActivaId === s.id ? ' (Activa)' : '');
        const sm = document.createElement('small');
        const tipoTxt = TIPOS_SEDE.find((t) => t.id === s.tipo)?.titulo || s.tipo;
        sm.textContent = [tipoTxt, s.direccion].filter(Boolean).join(' · ');
        info.append(st, sm);

        const acts = document.createElement('div');
        acts.className = 'row-gap';
        if (ctx.sedeActivaId !== s.id) {
          const btnUse = document.createElement('button');
          btnUse.type = 'button';
          btnUse.className = 'btn sm ghost';
          btnUse.textContent = 'Activar';
          btnUse.addEventListener('click', () => {
            guardarYPropagar({ ...ctx, sedeActivaId: s.id, sedeActivaNombre: s.nombre }, `Sede activa: ${s.nombre}`);
          });
          acts.append(btnUse);
        }
        if (sedes.length > 1) {
          const confirmando = uiState.confirmDelSede === s.id;
          if (confirmando) {
            const btnCancel = document.createElement('button');
            btnCancel.type = 'button';
            btnCancel.className = 'btn sm ghost';
            btnCancel.textContent = 'Cancelar';
            btnCancel.addEventListener('click', () => {
              uiState.confirmDelSede = '';
              uiState.confirmDelSedeTs = 0;
              dibujar();
            });
            acts.append(btnCancel);
          }
          const btnDel = document.createElement('button');
          btnDel.type = 'button';
          btnDel.className = confirmando ? 'btn sm primary sa-del-confirm' : 'btn sm ghost sa-del-btn';
          btnDel.textContent = confirmando ? 'Confirmar' : 'Quitar';
          btnDel.addEventListener('click', (ev) => {
            ev.stopPropagation();
            if (uiState.confirmDelSede !== s.id) {
              uiState.confirmDelSede = s.id;
              uiState.confirmDelSedeTs = Date.now();
              onAviso(`Pulsa Confirmar para eliminar ${s.nombre}.`);
              dibujar();
              return;
            }
            if (Date.now() - uiState.confirmDelSedeTs < MIN_MS_CONFIRMAR_BORRADO) return;
            sedes = guardarSedesLocal(sedes.filter((x) => x.id !== s.id));
            uiState.confirmDelSede = '';
            uiState.confirmDelSedeTs = 0;
            const reasig = resolverSedeActivaTrasBorrado(ctx, sedes);
            if (reasig.cambiado) {
              guardarYPropagar(reasig.contexto, `Sede eliminada. Sede activa: ${reasig.contexto.sedeActivaNombre}.`);
              return;
            }
            void sincronizarAhora({ silencioso: true });
            onAviso('Sede eliminada.');
            dibujar();
          });
          acts.append(btnDel);
        }
        item.append(info, acts);
        list.append(item);
      }
      card.append(list);
      body.append(card);
    } else {
      const card = document.createElement('section');
      card.className = 'card sa-cfg-card';
      const h3 = document.createElement('h3');
      h3.className = 'sa-wa-title';
      h3.textContent = 'Puentes de KATU (Agente WhatsApp, WMS, KYC y Pagos)';
      card.append(h3);

      const vars = construirVariablesAgenteDesdeContexto(ctx);
      const pre = document.createElement('pre');
      pre.className = 'sa-cfg-pre';
      pre.textContent = JSON.stringify(vars, null, 2);
      card.append(pre);

      const row = document.createElement('div');
      row.className = 'sa-chips-row';

      const btnPushWa = document.createElement('button');
      btnPushWa.type = 'button';
      btnPushWa.className = 'btn sm primary';
      btnPushWa.textContent = 'Aplicar al Agente WhatsApp';
      btnPushWa.addEventListener('click', () => {
        aplicarContextoAPerfilWhatsApp(ctx);
        onContextoActualizado(ctx);
        onAviso('Variables del negocio aplicadas al perfil del Agente WhatsApp.');
      });

      const btnWa = document.createElement('button');
      btnWa.type = 'button';
      btnWa.className = 'btn sm ghost';
      btnWa.textContent = 'Abrir Agente';
      btnWa.addEventListener('click', () => onAbrirModulo('whatsapp'));

      const btnWms = document.createElement('button');
      btnWms.type = 'button';
      btnWms.className = 'btn sm ghost';
      btnWms.textContent = 'Abrir WMS Produccion';
      btnWms.addEventListener('click', () => onAbrirModulo('wms'));

      const linkKyc = document.createElement('a');
      linkKyc.className = 'btn sm ghost sa-link-btn';
      linkKyc.href = '/kyc';
      linkKyc.textContent = 'Verificacion KYC (GEO)';

      const linkPas = document.createElement('a');
      linkPas.className = 'btn sm ghost sa-link-btn';
      linkPas.href = '/pasarelas';
      linkPas.textContent = 'Pasarelas de Pago';

      row.append(btnPushWa, btnWa, btnWms, linkKyc, linkPas);
      card.append(row);
      body.append(card);
    }

    container.append(body);
  }

  dibujar();
}

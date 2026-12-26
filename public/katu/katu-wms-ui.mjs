// GEOKATU · Interfaz Movil WMS de Produccion (SA-12)
// Cero CDN, cero select nativo, cero alert/confirm/prompt, cero emojis.

import {
  EVENTOS_KATU,
  cargarContextoNegocioLocal,
  crearBusKatu,
} from './katu-bus.mjs?v=sa12';

import {
  CAUSAS_SALIDA, ambitoWms, fijarAmbitoWms,
  normalizarProductoWms,
  cargarInventarioWmsLocal,
  guardarInventarioWmsLocal,
  cargarKardexLocal,
  guardarKardexLocal,
  aplicarMovimientoWms,
  calcularResumenWms,
  filtrarProductosWms,
  exportarKardexCsv,
} from './katu-wms.mjs?v=sa12';

import {
  cargarColaWmsLocal,
  encolarOperacionWms,
  fusionarInventariosWms,
  drenarColaWmsNube,
  cargarInventarioWmsNube,
  suscribirSesionFirebase,
} from './katu-nube.mjs?v=sa12';

const state = {
  productos: cargarInventarioWmsLocal(),
  kardex: cargarKardexLocal(),
  vista: 'inventario',
  filtro: 'todos',
  busqueda: '',
  productoActivoId: '',
  modoAccion: 'traslado_a_piso',
  causaSalida: 'venta',
  scannerActivo: false,
  html5Qr: null,
  editandoId: '',
  syncEstado: 'local',
  pendientesSync: cargarColaWmsLocal().length,
};

const bus = crearBusKatu({
  onMensaje(msg) {
    if (msg.type === EVENTOS_KATU.CONTEXTO_NEGOCIO) {
      actualizarSubtituloSede();
    }
  },
});

function fmtCop(n) {
  try {
    return new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(Number(n || 0));
  } catch {
    return String(n || 0);
  }
}

function toast(msg) {
  const el = document.getElementById('wms-toast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  window.clearTimeout(toast._t);
  toast._t = window.setTimeout(() => {
    el.hidden = true;
  }, 2400);
}

function actualizarEstadoSyncUi() {
  const pill = document.getElementById('wms-sync-pill');
  if (!pill) return;
  state.pendientesSync = cargarColaWmsLocal().length;
  if (state.syncEstado === 'sincronizando') {
    pill.textContent = 'Sincronizando...';
    pill.className = 'wms-pill';
  } else if (state.pendientesSync > 0) {
    pill.textContent = `Cola: ${state.pendientesSync}`;
    pill.className = 'wms-pill warn';
  } else if (state.syncEstado === 'nube') {
    pill.textContent = 'Nube OK';
    pill.className = 'wms-pill ok';
  } else {
    pill.textContent = 'Local';
    pill.className = 'wms-pill';
  }
}

async function sincronizarWmsConNube({ silencioso = false, descargar = false } = {}) {
  const cuenta=ambitoWms();
  if(!cuenta || state.syncEstado==='sincronizando')return;
  state.syncEstado = 'sincronizando';
  actualizarEstadoSyncUi();

  const drain = await drenarColaWmsNube();
  if(cuenta!==ambitoWms())return;
  if(drain.revisiones?.size){
    for(const p of state.productos)if(drain.revisiones.has(p.id))p.revisionNube=drain.revisiones.get(p.id);
    guardarInventarioWmsLocal(state.productos);
  }
  if(drain.conflicto)toast('Conflicto de inventario. Revisa el saldo con el titular antes de continuar.');
  if (descargar) {
    const pull = await cargarInventarioWmsNube();
    if(cuenta!==ambitoWms())return;
    if (pull.ok && pull.productos.length > 0) {
      state.productos = guardarInventarioWmsLocal(
        fusionarInventariosWms(state.productos, pull.productos, cargarColaWmsLocal()),
      );
    }
  }

  state.pendientesSync = cargarColaWmsLocal().length;
  state.syncEstado = drain.ok && state.pendientesSync === 0 ? 'nube' : 'local';
  actualizarEstadoSyncUi();
  if (descargar) render();
  if (!silencioso) {
    toast(
      drain.ok
        ? 'WMS sincronizado con Firestore.'
        : `Guardado local (${state.pendientesSync} pendientes de subir).`,
    );
  }
}

function actualizarSubtituloSede() {
  const sub = document.getElementById('wms-sede-sub');
  if (!sub) return;
  const ctx = cargarContextoNegocioLocal();
  sub.textContent = `${ctx.nombre} · ${ctx.sedeActivaNombre} · Offline-First`;
}

function descargarCsv(nombre, contenido) {
  const blob = new Blob([contenido], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function detenerScanner() {
  const box = document.getElementById('wms-scanner-box');
  if (box) box.hidden = true;
  state.scannerActivo = false;
  if (state.html5Qr) {
    const inst = state.html5Qr;
    state.html5Qr = null;
    try {
      void inst.stop().then(() => inst.clear()).catch(() => {});
    } catch {
      // Ignorar
    }
  }
}

function alternarScanner() {
  if (state.scannerActivo) {
    detenerScanner();
    return;
  }
  const box = document.getElementById('wms-scanner-box');
  if (!box) return;
  if (typeof window.Html5Qrcode !== 'function') {
    toast('Escaner local no disponible en este navegador. Usa el buscador por SKU.');
    return;
  }
  box.hidden = false;
  state.scannerActivo = true;
  const qr = new window.Html5Qrcode('wms-qr-reader');
  state.html5Qr = qr;
  qr.start(
    { facingMode: 'environment' },
    { fps: 10, qrbox: { width: 220, height: 140 } },
    (decodedText) => {
      const codigo = String(decodedText || '').trim();
      detenerScanner();
      if (!codigo) return;
      state.busqueda = codigo;
      const inp = document.getElementById('wms-search');
      if (inp) inp.value = codigo;
      const hit = state.productos.find((p) => p.sku.toLowerCase() === codigo.toLowerCase());
      if (hit) {
        state.productoActivoId = hit.id;
        toast(`SKU encontrado: ${hit.nombre}`);
      } else {
        abrirPanelNuevo(codigo);
        toast(`Codigo ${codigo} no existe. Listo para alta rapida.`);
      }
      render();
    },
    () => {},
  ).catch(() => {
    detenerScanner();
    toast('No se pudo abrir la camara. Verifica permiso de camara.');
  });
}

function abrirPanelNuevo(skuSugerido = '', producto = null) {
  const sheet = document.getElementById('wms-sheet-sku');
  if (!sheet) return;
  state.editandoId = producto ? producto.id : '';
  const titulo = document.getElementById('wms-sheet-title');
  if (titulo) titulo.textContent = producto ? 'Editar producto' : 'Nuevo producto / SKU';

  const setVal = (id, val) => {
    const el = document.getElementById(id);
    if (el) el.value = val;
  };
  setVal('sku-codigo', producto ? producto.sku : skuSugerido);
  setVal('sku-nombre', producto ? producto.nombre : '');
  setVal('sku-categoria', producto ? producto.categoria : 'General');
  setVal('sku-precio', producto ? String(producto.precio) : '');
  setVal('sku-piso', producto ? String(producto.stockPiso) : '0');
  setVal('sku-bodega', producto ? String(producto.stockBodega) : '0');
  setVal('sku-minimo', producto ? String(producto.minimo) : '3');
  setVal('sku-ubicacion', producto ? producto.ubicacion : 'B1-A1');
  sheet.hidden = false;
}

function cerrarPanelNuevo() {
  const sheet = document.getElementById('wms-sheet-sku');
  if (sheet) sheet.hidden = true;
  state.editandoId = '';
}

function guardarProductoDesdeSheet() {
  const val = (id) => (document.getElementById(id)?.value || '').trim();
  const nombre = val('sku-nombre');
  if (!nombre) {
    toast('Escribe el nombre del producto.');
    return;
  }
  const ctx = cargarContextoNegocioLocal();
  const nuevo = normalizarProductoWms({
    revisionNube:state.productos.find(p=>p.id===state.editandoId)?.revisionNube,
    id: state.editandoId || 'sku_' + Date.now(),
    sku: val('sku-codigo') || 'SKU-' + String(Date.now()).slice(-4),
    nombre,
    categoria: val('sku-categoria') || 'General',
    precio: Number(val('sku-precio') || 0),
    stockPiso: Number(val('sku-piso') || 0),
    stockBodega: Number(val('sku-bodega') || 0),
    minimo: Number(val('sku-minimo') || 3),
    ubicacion: val('sku-ubicacion') || 'B1-A1',
    sedeId: ctx.sedeActivaId,
  });

  const idx = state.productos.findIndex((p) => p.id === nuevo.id);
  if (idx >= 0) state.productos[idx] = nuevo;
  else state.productos.unshift(nuevo);

  state.productos = guardarInventarioWmsLocal(state.productos);
  encolarOperacionWms({ tipo: 'producto_upsert', id: nuevo.id, payload: nuevo });
  void sincronizarWmsConNube({ silencioso: true });
  bus.emitir(EVENTOS_KATU.CATALOGO_ACTUALIZADO, { totalSkus: state.productos.length, sku: nuevo.sku });
  cerrarPanelNuevo();
  toast(idx >= 0 ? 'Producto actualizado.' : 'Producto agregado al WMS.');

  render();
}

function ejecutarMovimientoEnActivo(productoId, cantidad, nota = '') {
  const idx = state.productos.findIndex((p) => p.id === productoId);
  if (idx < 0) return;
  const zona = state.modoAccion === 'entrada_piso' || state.modoAccion === 'salida_piso' ? 'piso' : 'bodega';
  const tipo =
    state.modoAccion.startsWith('entrada')
      ? 'entrada'
      : state.modoAccion.startsWith('salida')
        ? 'salida'
        : state.modoAccion;

  try {
    const res = aplicarMovimientoWms(state.productos[idx], {
      tipo,
      zona,
      cantidad,
      causa: tipo === 'salida' ? state.causaSalida : tipo,
      nota,
    });
    state.productos[idx] = res.producto;
    state.productos = guardarInventarioWmsLocal(state.productos);
    state.kardex.unshift(res.movimiento);
    state.kardex = guardarKardexLocal(state.kardex);
    encolarOperacionWms({ tipo: 'producto_upsert', id: res.producto.id, soloStock: true, payload: res.producto });
    encolarOperacionWms({ tipo: 'kardex_create', id: res.movimiento.id, payload: res.movimiento });
    void sincronizarWmsConNube({ silencioso: true });
    bus.emitir(EVENTOS_KATU.STOCK_MOVIDO, {
      sku: res.producto.sku,
      saldoPiso: res.producto.stockPiso,
      saldoBodega: res.producto.stockBodega,
      saldoTotal: res.producto.stockTotal,
    });
    toast(`Movimiento aplicado · Piso: ${res.producto.stockPiso} | Bodega: ${res.producto.stockBodega}`);
    render();
  } catch (err) {
    const msgMap = {
      STOCK_INSUFICIENTE_PISO: 'Stock insuficiente en piso de venta.',
      STOCK_INSUFICIENTE_BODEGA: 'Stock insuficiente en bodega.',
      CANTIDAD_INVALIDA: 'Ingresa una cantidad mayor a 0.',
    };
    toast(msgMap[err?.message] || 'No se pudo aplicar el movimiento.');
  }
}

function render() {
  actualizarSubtituloSede();
  actualizarEstadoSyncUi();
  const res = calcularResumenWms(state.productos);

  const setTxt = (id, t) => {
    const el = document.getElementById(id);
    if (el) el.textContent = t;
  };
  setTxt('kpi-skus', String(res.totalSkus));
  setTxt('kpi-piso', String(res.totalPiso));
  setTxt('kpi-bodega', String(res.totalBodega));
  setTxt('kpi-alertas', String(res.alertasBajo));

  // Tabs Inventario vs Kardex
  document.querySelectorAll('[data-wms-tab]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.wmsTab === state.vista));
  });
  document.querySelectorAll('[data-wms-filter]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.wmsFilter === state.filtro));
  });

  const panelInv = document.getElementById('wms-panel-inventario');
  const panelKdx = document.getElementById('wms-panel-kardex');
  if (panelInv) panelInv.hidden = state.vista !== 'inventario';
  if (panelKdx) panelKdx.hidden = state.vista !== 'kardex';

  if (state.vista === 'inventario') {
    const list = document.getElementById('wms-lista');
    if (!list) return;
    list.replaceChildren();
    const filtrados = filtrarProductosWms(state.productos, { busqueda: state.busqueda, filtro: state.filtro });
    if (!filtrados.length) {
      const empty = document.createElement('div');
      empty.className = 'wms-card wms-empty';
      empty.textContent = 'Sin productos que coincidan con el filtro actual.';
      list.append(empty);
      return;
    }

    for (const p of filtrados) {
      const card = document.createElement('article');
      card.className = 'wms-card' + (p.stockTotal <= p.minimo ? ' is-low' : '');

      const top = document.createElement('div');
      top.className = 'wms-row-between';

      const meta = document.createElement('div');
      meta.className = 'wms-meta';
      const st = document.createElement('strong');
      st.textContent = p.nombre;
      const sm = document.createElement('small');
      sm.textContent = `${p.sku} · ${p.ubicacion} · $${fmtCop(p.precio)} COP`;
      meta.append(st, sm);

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'wms-btn ghost sm';
      editBtn.textContent = 'Editar';
      editBtn.addEventListener('click', () => abrirPanelNuevo('', p));

      top.append(meta, editBtn);
      card.append(top);

      // Badges de stock Piso vs Bodega
      const badges = document.createElement('div');
      badges.className = 'wms-badges';
      const bPiso = document.createElement('span');
      bPiso.className = 'wms-pill';
      bPiso.textContent = `Piso: ${p.stockPiso}`;
      const bBod = document.createElement('span');
      bBod.className = 'wms-pill';
      bBod.textContent = `Bodega: ${p.stockBodega}`;
      const bTot = document.createElement('span');
      bTot.className = 'wms-pill' + (p.stockTotal <= p.minimo ? ' warn' : ' ok');
      bTot.textContent = p.stockTotal <= p.minimo ? `Bajo (${p.stockTotal}/${p.minimo})` : `Total: ${p.stockTotal}`;
      badges.append(bPiso, bBod, bTot);
      card.append(badges);

      // Boton abrir/cerrar acciones rapidas
      const actToggle = document.createElement('button');
      actToggle.type = 'button';
      actToggle.className = 'wms-btn primary sm full';
      const abierto = state.productoActivoId === p.id;
      actToggle.textContent = abierto ? 'Ocultar movimientos' : 'Mover / Ajustar stock';
      actToggle.addEventListener('click', () => {
        state.productoActivoId = abierto ? '' : p.id;
        render();
      });
      card.append(actToggle);

      if (abierto) {
        const panel = document.createElement('div');
        panel.className = 'wms-action-box';

        const modos = [
          ['traslado_a_piso', 'Bodega -> Piso'],
          ['traslado_a_bodega', 'Piso -> Bodega'],
          ['entrada_bodega', '+ Entrada Bodega'],
          ['entrada_piso', '+ Entrada Piso'],
          ['salida_piso', '- Salida Piso'],
          ['salida_bodega', '- Salida Bodega'],
        ];
        const mRow = document.createElement('div');
        mRow.className = 'wms-chips';
        for (const [mId, mLbl] of modos) {
          const mb = document.createElement('button');
          mb.type = 'button';
          mb.className = 'wms-chip';
          mb.setAttribute('aria-pressed', String(state.modoAccion === mId));
          mb.textContent = mLbl;
          mb.addEventListener('click', () => {
            state.modoAccion = mId;
            render();
          });
          mRow.append(mb);
        }
        panel.append(mRow);

        if (state.modoAccion.startsWith('salida')) {
          const cRow = document.createElement('div');
          cRow.className = 'wms-chips';
          for (const c of CAUSAS_SALIDA) {
            const cb = document.createElement('button');
            cb.type = 'button';
            cb.className = 'wms-chip';
            cb.setAttribute('aria-pressed', String(state.causaSalida === c.id));
            cb.textContent = c.titulo;
            cb.addEventListener('click', () => {
              state.causaSalida = c.id;
              render();
            });
            cRow.append(cb);
          }
          panel.append(cRow);
        }

        const ctrl = document.createElement('div');
        ctrl.className = 'wms-move-row';
        const inCant = document.createElement('input');
        inCant.type = 'number';
        inCant.min = '1';
        inCant.step = '1';
        inCant.value = '1';
        inCant.placeholder = 'Cantidad';
        const inNota = document.createElement('input');
        inNota.type = 'text';
        inNota.placeholder = 'Nota opcional';
        const btnGo = document.createElement('button');
        btnGo.type = 'button';
        btnGo.className = 'wms-btn primary sm';
        btnGo.textContent = 'Aplicar';
        btnGo.addEventListener('click', () => {
          ejecutarMovimientoEnActivo(p.id, Number(inCant.value || 0), inNota.value);
        });
        ctrl.append(inCant, inNota, btnGo);
        panel.append(ctrl);

        card.append(panel);
      }

      list.append(card);
    }
  } else {
    const kList = document.getElementById('wms-kardex-lista');
    if (!kList) return;
    kList.replaceChildren();
    if (!state.kardex.length) {
      const empty = document.createElement('div');
      empty.className = 'wms-card wms-empty';
      empty.textContent = 'Aun no hay movimientos en el Kardex.';
      kList.append(empty);
      return;
    }
    for (const m of state.kardex.slice(0, 120)) {
      const item = document.createElement('div');
      item.className = 'wms-card wms-kdx-item';
      const top = document.createElement('div');
      top.className = 'wms-row-between';
      const st = document.createElement('strong');
      st.textContent = `${m.nombre} (${m.sku})`;
      const tag = document.createElement('span');
      tag.className = 'wms-pill';
      tag.textContent = `${m.tipo} · ${m.cantidad}`;
      top.append(st, tag);

      const sub = document.createElement('small');
      const fecha = new Date(Number(m.timestampMs || 0)).toLocaleString('es-CO');
      sub.textContent = `${fecha} · Piso:${m.saldoPiso} | Bodega:${m.saldoBodega} · ${m.causa}`;
      item.append(top, sub);
      kList.append(item);
    }
  }
}

function init() {
  document.getElementById('wms-search')?.addEventListener('input', (ev) => {
    state.busqueda = String(ev.target?.value || '');
    render();
  });
  document.querySelectorAll('[data-wms-tab]').forEach((b) => {
    b.addEventListener('click', () => {
      state.vista = b.dataset.wmsTab || 'inventario';
      render();
    });
  });
  document.querySelectorAll('[data-wms-filter]').forEach((b) => {
    b.addEventListener('click', () => {
      state.filtro = b.dataset.wmsFilter || 'todos';
      render();
    });
  });
  document.getElementById('btn-wms-nuevo')?.addEventListener('click', () => abrirPanelNuevo());
  document.getElementById('btn-wms-scan')?.addEventListener('click', () => alternarScanner());
  document.getElementById('btn-wms-scan-stop')?.addEventListener('click', () => detenerScanner());
  document.getElementById('btn-sku-cancel')?.addEventListener('click', () => cerrarPanelNuevo());
  document.getElementById('btn-sku-save')?.addEventListener('click', () => guardarProductoDesdeSheet());
  document.getElementById('btn-kdx-csv')?.addEventListener('click', () => {
    descargarCsv('geokatu_kardex.csv', exportarKardexCsv(state.kardex));
    toast('Kardex exportado a CSV.');
  });

  document.getElementById('btn-wms-sync')?.addEventListener('click', () => {
    void sincronizarWmsConNube({ silencioso: false, descargar: true });
  });
  window.addEventListener('online', () => {
    void sincronizarWmsConNube({ silencioso: true, descargar: false });
  });
  void suscribirSesionFirebase((user) => {
    if((user?.uid||'')!==ambitoWms()){
      fijarAmbitoWms(user?.uid);
      cerrarPanelNuevo();
      state.editandoId=state.productoActivoId='';
      state.productos=cargarInventarioWmsLocal();
      state.kardex=cargarKardexLocal();
      state.syncEstado='local';
      render();actualizarEstadoSyncUi();
    }
    if (!user) return;
    void sincronizarWmsConNube({ silencioso: true, descargar: true });
  });

  render();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}

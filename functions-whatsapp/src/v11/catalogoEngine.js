'use strict';

const crypto = require('node:crypto');
const { FieldValue: { increment: inc } } = require('firebase-admin/firestore');
const { normalizarTextoMatch: n } = require('../playbooks/playbookEngine');
const { obtenerPeriodoMensual } = require('../telemetry/usageCounters');
const { buildButtons, buildOptions } = require('./interactive');
const { leerReglasComercio, seleccionarVentaCruzada } = require('../v12/commercialEngine');
const { consultarProductosAcotados } = require('../comercio/catalogoIndex');

const DRAFT_TTL_MS = 15 * 60000;
const STOP_CAT = new Set([
  'hola', 'buenas', 'buenos', 'dias', 'tardes', 'noches', 'por', 'favor', 'tienen', 'tienes',
  'hay', 'venden', 'maneja', 'manejan', 'precio', 'precios', 'cuanto', 'vale', 'valen',
  'cuesta', 'cuestan', 'sale', 'salen', 'disponible', 'disponibles', 'disponibilidad',
  'stock', 'existencias', 'catalogo', 'productos', 'producto', 'menu', 'lista', 'quiero',
  'quisiera', 'pedir', 'pedido', 'comprar', 'ordenar', 'encargar', 'dame', 'llevo',
  'llevar', 'necesito', 'busco', 'buscando', 'ver', 'mostrar', 'muestrame', 'unidades',
  'unidad', 'para', 'con', 'los', 'las', 'una', 'uno', 'unos', 'unas', 'del', 'que',
]);

function formatoCop(valor, moneda = 'COP') {
  const num = Math.round(Number(valor || 0));
  return `$${num.toLocaleString('es-CO')} ${moneda}`;
}

async function leerProductosTenant(db, comercioId, objetivo, resumen = false, opciones = {}) {
  const res = await consultarProductosAcotados({
    db,
    comercioId,
    tenant: opciones.tenant || null,
    objetivo,
    tokens: Array.isArray(opciones.tokens) ? opciones.tokens : [],
    queryNorm: opciones.queryNorm || '',
    resumen,
    maxCandidatos: opciones.maxCandidatos || 5,
    fetchJson: opciones.fetchJson || null,
    ahoraMs: opciones.ahoraMs || Date.now(),
    metricas: opciones.metricas || null,
  });
  return res.items;
}

function detectarIntencionCatalogo(normText) {
  if (/\b(descuento|rebaja|reembolso|devolucion|garantia|gratis)\b/.test(normText)) return null;
  if (/\b(pedir|pedido|comprar|ordenar|encargar|dame\s+\d+|quiero\s+\d+|llevo\s+\d+)\b/.test(normText)) {
    return 'pedir';
  }
  if (/\b(catalogo|productos?|precio|precios|cuanto\s+(vale|valen|cuesta|cuestan|sale|salen)|disponible|disponibles|disponibilidad|stock|existencias|tienen|venden|menu|lista\s+de\s+precios)\b/.test(normText)) {
    return 'consultar';
  }
  return null;
}

function extraerCantidadYTerminos(normText) {
  let cantidad = 1;
  const cantM = normText.match(/\b(?:pedir|comprar|ordenar|encargar|quiero|dame|llevo|necesito|de)\s+(\d{1,2})\b/)
    || normText.match(/\b(\d{1,2})\s+(?:unidades?\s+de\s+)?[a-z]{3,}/);
  if (cantM) {
    const c = Math.floor(Number(cantM[1]));
    if (c >= 1 && c <= 50) cantidad = c;
  }
  const tokens = [...new Set(
    normText
      .split(' ')
      .filter((w) => w.length >= 2 && !/^\d+$/.test(w) && !STOP_CAT.has(w))
  )];
  return { cantidad, tokens };
}

function extraerSeleccionDraft(normText) {
  let qty = 1;
  const qM = normText.match(/\b(\d{1,2})\s+(?:de\s+)?(?:la|el|opcion)\b/)
    || normText.match(/\b(?:quiero|dame|pedir|llevo)\s+(\d{1,2})\b/);
  if (qM) {
    const nq = Math.floor(Number(qM[1]));
    if (nq >= 1 && nq <= 50) qty = nq;
  }
  let idx = -1;
  if (/\b(primera|primero|opcion\s+1|la\s+1|el\s+1)\b/.test(normText) || normText === '1') idx = 0;
  else if (/\b(segunda|segundo|opcion\s+2|la\s+2|el\s+2)\b/.test(normText) || normText === '2') idx = 1;
  else if (/\b(tercera|tercero|opcion\s+3|la\s+3|el\s+3)\b/.test(normText) || normText === '3') idx = 2;
  else if (/\b(cuarta|cuarto|opcion\s+4|la\s+4|el\s+4)\b/.test(normText) || normText === '4') idx = 3;
  else if (/\b(quinta|quinto|opcion\s+5|la\s+5|el\s+5)\b/.test(normText) || normText === '5') idx = 4;
  return { idx, qty };
}

function buscarEnCatalogo(productos, tokens) {
  if (!tokens.length) return [];
  const scored = [];
  for (const p of productos) {
    const nomN = n(p.nombre);
    const skuN = n(p.sku);
    const catN = n(p.categoria);
    const descN = n(p.descripcion).slice(0, 200);
    let score = 0;
    let hits = 0;
    for (const tok of tokens) {
      if (skuN === tok) { score += 100; hits += 1; }
      else if (nomN.split(' ').includes(tok)) { score += 40; hits += 1; }
      else if (nomN.includes(tok)) { score += 25; hits += 1; }
      else if (catN.includes(tok)) { score += 15; hits += 1; }
      else if (descN.includes(tok)) { score += 8; hits += 1; }
    }
    if (score > 0) scored.push({ p, score, hits });
  }
  scored.sort((a, b) => b.hits - a.hits || b.score - a.score || (b.p.disponible ? 1 : 0) - (a.p.disponible ? 1 : 0));
  return scored;
}

function lineaProducto(p, idx = null) {
  const pref = idx !== null ? `${idx + 1}. ` : '- ';
  const precioTxt = p.precio !== null ? formatoCop(p.precio, p.moneda) : 'Precio por confirmar';
  const stockTxt = p.disponible ? 'Disponible' : 'Agotado';
  return `${pref}${p.nombre}: ${precioTxt} | ${stockTxt}`;
}

function construirInteractivoProductos(texto, productos) {
  const disponibles = productos.filter((p) => p.disponible).slice(0, 5);
  if (!disponibles.length) return null;
  const opts = disponibles.map((p) => ({
    id: `cat:order:${p.productoId}:1`,
    title: disponibles.length <= 3 ? `Pedir ${p.nombre}`.slice(0, 20) : p.nombre.slice(0, 24),
    description: `${formatoCop(p.precio, p.moneda)} · Disponible`,
  }));
  return buildOptions(texto, opts, {
    listButton: 'Elegir producto',
    sectionTitle: 'Disponibles hoy',
    footer: 'Toca un producto para pre-orden',
  });
}

async function crearPreordenItem({ db, tenant, comercioId, nombreNegocio, item, cantidad, chat, sim, nowMs, metricas = null }) {
  if (item.precio === null) {
    return {
      text: `El producto "${item.nombre}" no tiene precio oficial configurado aun. Paso tu solicitud a un asesor de ${nombreNegocio}.`,
      human: true,
      why: 'precio_no_configurado',
      layer: 'HUMANO',
      draft: null,
    };
  }
  if (item.stock < cantidad) {
    const msgStock = item.stock === 0
      ? `Disculpa, "${item.nombre}" esta agotado en este momento en ${nombreNegocio}.`
      : `No tenemos suficiente cantidad de "${item.nombre}" para completar ese pedido en este momento.`;
    return {
      text: msgStock,
      interactive: item.stock > 0
        ? buildButtons(msgStock, [
            { id: 'cat:list', title: 'Ver catalogo' },
            { id: 'sys:humano', title: 'Hablar con asesor' },
          ])
        : buildButtons(msgStock, [{ id: 'cat:list', title: 'Ver catalogo' }]),
      draft: null,
      human: false,
      layer: 'CATALOGO_TX',
      ids: ['tx_preorden_sin_stock'],
      tags: ['@Consulta'],
    };
  }

  const subtotal = Math.round(item.precio * cantidad * 100) / 100;
  let preordenId = sim
    ? `PO-SIM-${comercioId.slice(0, 6).toUpperCase()}`
    : `PO-${comercioId.slice(0, 8)}-${nowMs}-${crypto.randomBytes(3).toString('hex')}`;

  if (!sim && tenant.reservasGK && tenant.capacidades?.preordenes !== false) {
    try {
      const o=await require('../comercio/pedidos').reservar({db,uid:comercioId,chat,
        nonce:tenant.mensajeGK||preordenId,lineas:[[item.productoId,cantidad,item.precio]],nowMs,metricas});
      if(o.estado!=='pendiente_confirmacion')return {text:'El pedido ya se procesó. Estado '+o.estado,human:false,layer:'CATALOGO_TX'};
      preordenId=o.preordenId;
    } catch(e) {
      if(!e.publicCode)throw e;
      return {text:'No se reservó el producto. Un asesor revisará la disponibilidad.',human:true,why:'reserva',layer:'HUMANO'};
    }
  } else if (!sim && tenant.capacidades?.preordenes !== false) {
    const periodo = obtenerPeriodoMensual(nowMs);
    const batch = db.batch();
    batch.set(db.collection('wa_preordenes').doc(preordenId), {
      preordenId,
      comercioId,
      conversacionId: chat || 'v11',
      cliente_chat_hash: chat || 'anon',
      estado: 'pendiente_confirmacion',
      desconto_stock: false,
      items: [{
        productoId: item.productoId,
        sku: item.sku,
        nombre: item.nombre,
        cantidad,
        precio_unitario_oficial: item.precio,
        subtotal_oficial: subtotal,
        moneda: item.moneda,
      }],
      subtotal_oficial: subtotal,
      costo_domicilio_oficial: 0,
      total_oficial: subtotal,
      moneda: item.moneda,
      creado_en_ms: nowMs,
      actualizado_en_ms: nowMs,
    });
    batch.set(
      db.collection('wa_telemetria_uso').doc(`${comercioId}_${periodo}`),
      { comercioId, periodo, preordenes_creadas: inc(1), actualizado_en_ms: nowMs },
      { merge: true }
    );
    await batch.commit();
  }

  const reglasPre = tenant.v12_comercial === true ? await leerReglasComercio(db, comercioId) : {};
  const crossPre = seleccionarVentaCruzada(item, reglasPre);
  const crossPreTxt = crossPre ? `\n- Sugerencia adicional: ${crossPre}` : '';
  const text = `Pre-orden registrada en ${nombreNegocio}.\n- Codigo: ${preordenId}\n- Producto: ${cantidad} x ${item.nombre}\n- Total oficial: ${formatoCop(subtotal, item.moneda)}${crossPreTxt}\n- Estado: ${tenant.reservasGK && !sim ? "reserva de 15 minutos, " : ""}pendiente de confirmacion del comercio (no descuenta inventario definitivo hasta confirmacion).${sim ? ' [Simulacion]' : ''}`;
  return {
    text,
    interactive: buildButtons(text, [
      { id: `po:mode:${preordenId}:recogida`, title: 'Recoger en tienda' },
      { id: `po:mode:${preordenId}:domicilio`, title: 'A domicilio' },
      { id: `po:cancel:${preordenId}`, title: 'Cancelar pedido' },
    ]),
    draft: { kind: 'preorden_entrega', preordenId, until: nowMs + DRAFT_TTL_MS },
    human: false,
    layer: 'CATALOGO_TX',
    ids: ['tx_preorden_creada'],
    tags: ['@Pedido'],
    preordenId,
  };
}

async function manejarCatalogoV11({ db, tenant, message = '', norm, chat = '', sim = false, nowMs = Date.now(), actionId = '', draft = null, metricas = null }) {
  if (!db || !tenant?.comercioId || tenant?.capacidades?.catalogo_stock !== true) return null;

  const comercioId = tenant.comercioId;
  const nombreNegocio = tenant.variables_negocio?.nombre_negocio || tenant.config?.nombre_comercial || 'nuestra tienda';
  const act = String(actionId || '').trim();
  const activeDraft = draft && Number(draft.until || 0) > nowMs ? draft : null;

  // 0a. Botones de modalidad o cancelacion sobre pre-orden recien creada
  const mPoMode = act.match(/^po:mode:([A-Za-z0-9_-]{4,64}):(recogida|domicilio)$/);
  if (mPoMode) {
    const [, preordenId, modalidad] = mPoMode;
    if (modalidad === 'recogida') {
      if (!sim) {
        if(!await require('../comercio/pedidos').modificarChat(db,comercioId,chat,preordenId,{modalidad:'recogida'}))return {text:'El pedido no está disponible para este cambio.',human:false,layer:'CATALOGO_TX'};
      }
      return {
        text: `Perfecto, registramos tu pre-orden ${preordenId} para recogida en tienda en ${nombreNegocio}.${sim ? ' [Simulacion]' : ''}`,
        human: false,
        layer: 'CATALOGO_TX',
        ids: ['tx_preorden_recogida'],
        tags: ['@Pedido'],
        draft: null,
      };
    }
    return {
      text: `Excelente, enviaremos tu pre-orden ${preordenId} a domicilio. Escribenos tu direccion exacta y nombre en un solo mensaje.`,
      human: false,
      layer: 'CATALOGO_TX',
      ids: ['tx_preorden_pedir_dir'],
      tags: ['@Pedido'],
      draft: { kind: 'preorden_dir', preordenId, until: nowMs + DRAFT_TTL_MS },
    };
  }

  const mPoCancel = act.match(/^po:cancel:([A-Za-z0-9_-]{4,64})$/);
  if (mPoCancel) {
    const preordenId = mPoCancel[1];
    if (!sim) {
      if(!await require('../comercio/pedidos').modificarChat(db,comercioId,chat,preordenId,null))return {text:'El pedido no está disponible para este cambio.',human:false,layer:'CATALOGO_TX'};
    }
    const text = `Tu pre-orden ${preordenId} en ${nombreNegocio} fue cancelada.${sim ? ' [Simulacion]' : ''}`;
    return {
      text,
      interactive: buildButtons(text, [{ id: 'cat:list', title: 'Ver catalogo' }]),
      human: false,
      layer: 'CATALOGO_TX',
      ids: ['tx_preorden_cancelada'],
      tags: ['@Cancela'],
      draft: null,
    };
  }

  // 0b. Captura de direccion en draft preorden_dir
  if (!act && activeDraft?.kind === 'preorden_dir' && activeDraft.preordenId) {
    const direccion = String(message || '').trim().slice(0, 300);
    if (direccion.length >= 5) {
      if (!sim) {
        if(!await require('../comercio/pedidos').modificarChat(db,comercioId,chat,activeDraft.preordenId,{modalidad:'domicilio',direccion}))return {text:'El pedido no está disponible para este cambio.',human:false,layer:'CATALOGO_TX'};
      }
      return {
        text: `Direccion registrada para tu pre-orden ${activeDraft.preordenId} en ${nombreNegocio}: "${direccion}". El comercio te confirmara el despacho por este chat.${sim ? ' [Simulacion]' : ''}`,
        human: false,
        layer: 'CATALOGO_TX',
        ids: ['tx_preorden_dir_guardada'],
        tags: ['@Pedido'],
        draft: null,
      };
    }
  }

  // 0c. Respuesta textual corta a draft preorden_entrega ("recoger" / "domicilio")
  if (!act && activeDraft?.kind === 'preorden_entrega' && activeDraft.preordenId) {
    if (/\b(recog\w*|tienda|punto)\b/.test(norm)) {
      return manejarCatalogoV11({ db, tenant, message, norm, chat, sim, nowMs, actionId: `po:mode:${activeDraft.preordenId}:recogida` });
    }
    if (/\b(domicilio|envio|enviar|casa)\b/.test(norm)) {
      return manejarCatalogoV11({ db, tenant, message, norm, chat, sim, nowMs, actionId: `po:mode:${activeDraft.preordenId}:domicilio` });
    }
  }

  const mostrador=require('../comercio/mostrador');
  if(act==='gk:horario'||(!act&&/^(?:hola )?(?:horarios?|estan abiertos?|estan atendiendo|hay servicio|a que hora (?:abren|cierran))$/.test(norm))){
    const r=mostrador.horario(tenant,nowMs);
    if(r)return r;
    if(act==='gk:horario')return {text:'Un asesor te confirmará el horario.',human:true,layer:'HUMANO',draft:null};
  }
  norm=norm.replace(/\b(?:tienn|tienem|tienenx)\b/g,'tienen').replace(/\b(?:qro|kiero)\b/g,'quiero').replace(/\b(?:precIo|presio)\b/gi,'precio').replace(/^hay /,'tienen ');
  // 1. Determinar intencion desde boton directo, draft de productos o texto
  const mCatOrder = act.match(/^cat:order:([^:]{1,80}):(\d{1,2})$/);
  let intencion = act === 'cat:list' ? 'consultar' : mCatOrder ? 'pedir' : detectarIntencionCatalogo(norm);
  let draftSel = null;

  if (!intencion && !act && activeDraft?.kind === 'catalogo_items' && Array.isArray(activeDraft.items)) {
    const sel = extraerSeleccionDraft(norm);
    if (sel.idx >= 0 && activeDraft.items[sel.idx]) {
      intencion = 'pedir';
      draftSel = { productoId: activeDraft.items[sel.idx].productoId, cantidad: sel.qty };
    }
  }

  if(!intencion&&activeDraft?.fallosGK&&!act&&norm.split(' ').length<=4&&!/\b(pago|cita|asesor|direccion|horario|gracias|cancelar|adios|domicilio)\b/.test(norm))intencion='consultar';
  if (!intencion) return null;

  const objetivo = mCatOrder ? mCatOrder[1] : draftSel?.productoId;
  const { cantidad, tokens } = act === 'cat:list' ? { cantidad: 1, tokens: [] } : extraerCantidadYTerminos(norm);
  const esListadoGeneral = act === 'cat:list' || (!objetivo && tokens.length === 0);
  const resConsulta = await consultarProductosAcotados({
    db,
    comercioId,
    tenant,
    objetivo,
    tokens,
    queryNorm: tokens.join(' '),
    resumen: esListadoGeneral,
    maxCandidatos: 5,
    ahoraMs: nowMs,
    metricas,
  });
  const productos = resConsulta.items || [];
  const indiceIncompleto = Boolean(resConsulta.indiceIncompleto);
  if (!productos.length) {
    return {
      text: `Aun no hay productos cargados en el catalogo digital de ${nombreNegocio}. Dejo tu consulta a cargo de un asesor para ayudarte.`,
      human: true,
      why: 'catalogo_vacio',
      layer: 'HUMANO',
      draft: null,
    };
  }

  // Orden directa por boton o seleccion de draft
  if (mCatOrder || draftSel) {
    const targetId = mCatOrder ? mCatOrder[1] : draftSel.productoId;
    const targetQty = Math.max(1, Math.min(50, Number(mCatOrder ? mCatOrder[2] : draftSel.cantidad)));
    const found = productos.find((p) => p.productoId === targetId);
    if (!found) {
      const text = `Ese producto ya no figura activo en ${nombreNegocio}.`;
      return {
        text,
        interactive: buildButtons(text, [{ id: 'cat:list', title: 'Ver catalogo' }]),
        draft: null,
        human: false,
        layer: 'CATALOGO_TX',
        ids: ['tx_catalogo_no_encontrado'],
        tags: ['@Consulta'],
      };
    }
    if (metricas) metricas.lecturas_validacion_pedido = (metricas.lecturas_validacion_pedido || 0) + 1;
    return crearPreordenItem({ db, tenant, comercioId, nombreNegocio, item: found, cantidad: targetQty, chat, sim, nowMs, metricas });
  }

  const scored = buscarEnCatalogo(productos, tokens);

  if(tokens.length&&!scored.length&&productos.some(p=>p.disponible))
    return mostrador.falta(productos,activeDraft,nowMs);
  if(scored.length&&!scored[0].p.disponible&&tenant.reservasGK)
    return mostrador.falta(productos,activeDraft,nowMs,scored[0].p.nombre);
  // 2. Consulta de catalogo / precio / stock
  if (intencion === 'consultar') {
    if (!tokens.length) {
      const top = productos.filter((p) => p.disponible).slice(0, 5);
      const muestra = top.length ? top : productos.slice(0, 5);
      const urlCat = tenant.variables_negocio?.url_catalogo || `https://www.geokatu.com/negocio?id=${encodeURIComponent(comercioId)}`;
      const text = `Catalogo vigente de ${nombreNegocio}:\n${muestra.map((p, i) => lineaProducto(p, i)).join('\n')}\n\nCatalogo completo: ${urlCat}`;
      return {
        text,
        interactive: construirInteractivoProductos(text, muestra),
        draft: { kind: 'catalogo_items', items: muestra.map((p) => ({ productoId: p.productoId, nombre: p.nombre })), until: nowMs + DRAFT_TTL_MS },
        human: false,
        layer: 'CATALOGO_TX',
        ids: ['tx_catalogo_lista'],
        tags: ['@Consulta'],
      };
    }

    if (!scored.length) {
      const disp = productos.filter((p) => p.disponible).slice(0, 3);
      if (indiceIncompleto) {
        const urlCat = tenant.variables_negocio?.url_catalogo || `https://www.geokatu.com/negocio?id=${encodeURIComponent(comercioId)}`;
        const text = `En este momento no podemos verificar todo el catálogo completo para "${tokens.join(' ')}" en ${nombreNegocio}. Puedes consultarlo directo aquí: ${urlCat} o te conecto con un asesor.`;
        return {
          text,
          interactive: buildButtons(text, [{ id: 'cat:list', title: 'Ver destacados' }, { id: 'sys:humano', title: 'Hablar con asesor' }]),
          draft: null,
          human: false,
          layer: 'CATALOGO_TX',
          ids: ['tx_catalogo_por_confirmar'],
          tags: ['@Consulta'],
        };
      }
      const alt = disp.length ? `\n\nProductos disponibles ahora:\n${disp.map((p, i) => lineaProducto(p, i)).join('\n')}` : '';
      const text = `No encontramos "${tokens.join(' ')}" en el inventario oficial de ${nombreNegocio}.${alt}`;
      return {
        text,
        interactive: construirInteractivoProductos(text, disp),
        draft: disp.length ? { kind: 'catalogo_items', items: disp.map((p) => ({ productoId: p.productoId, nombre: p.nombre })), until: nowMs + DRAFT_TTL_MS } : null,
        human: false,
        layer: 'CATALOGO_TX',
        ids: ['tx_catalogo_no_encontrado'],
        tags: ['@Consulta'],
      };
    }

    const top = scored.slice(0, 5).map((x) => x.p);
    const text = `Disponibilidad oficial en ${nombreNegocio}:\n${top.map((p, i) => lineaProducto(p, i)).join('\n')}`;
    return {
      text,
      interactive: construirInteractivoProductos(text, top),
      draft: { kind: 'catalogo_items', items: top.map((p) => ({ productoId: p.productoId, nombre: p.nombre })), until: nowMs + DRAFT_TTL_MS },
      human: false,
      layer: 'CATALOGO_TX',
      ids: ['tx_catalogo_consulta'],
      tags: ['@Consulta'],
    };
  }

  // 3. Crear pre-orden por texto
  if (!scored.length) {
    const disp = productos.filter((p) => p.disponible).slice(0, 4);
    const reglasV12 = tenant.v12_comercial === true ? await leerReglasComercio(db, comercioId) : {};
    if (!disp.length) {
      const muestra = productos.slice(0, 4);
      const altVals = Object.values(reglasV12.out_of_stock_alternatives || {});
      const altTxt = altVals.length ? `\nAlternativa sugerida: ${altVals[0]}` : '';
      const listaTxt = muestra.length ? `\n${muestra.map((p, i) => lineaProducto(p, i)).join('\n')}` : '';
      const text = `En este momento no hay unidades con stock disponible en ${nombreNegocio}.${listaTxt}${altTxt}\nSi prefieres salir, escribe "cancelar conversación".`;
      return {
        text,
        draft: null,
        human: false,
        layer: 'CATALOGO_TX',
        ids: ['tx_preorden_sin_disponibles'],
        tags: ['@Consulta'],
      };
    }
    const cross = seleccionarVentaCruzada(disp[0], reglasV12);
    const crossTxt = cross ? `\nComplemento sugerido: ${cross}` : '';
    const text = `Elige el producto que deseas pedir en ${nombreNegocio}:\n${disp.map((p, i) => lineaProducto(p, i)).join('\n')}${crossTxt}`;
    return {
      text,
      interactive: construirInteractivoProductos(text, disp),
      draft: { kind: 'catalogo_items', items: disp.map((p) => ({ productoId: p.productoId, nombre: p.nombre })), until: nowMs + DRAFT_TTL_MS },
      human: false,
      layer: 'CATALOGO_TX',
      ids: ['tx_preorden_aclarar'],
      tags: ['@Consulta'],
    };
  }

  if (scored.length > 1 && scored[0].score === scored[1].score) {
    const cand = scored.slice(0, 3).map((x) => x.p);
    const text = `Encontramos varias opciones parecidas en ${nombreNegocio}. Elige cual prefieres:\n${cand.map((p, i) => lineaProducto(p, i)).join('\n')}`;
    return {
      text,
      interactive: construirInteractivoProductos(text, cand),
      draft: { kind: 'catalogo_items', items: cand.map((p) => ({ productoId: p.productoId, nombre: p.nombre })), until: nowMs + DRAFT_TTL_MS },
      human: false,
      layer: 'CATALOGO_TX',
      ids: ['tx_preorden_desambiguar'],
      tags: ['@Consulta'],
    };
  }

  if (metricas) metricas.lecturas_validacion_pedido = (metricas.lecturas_validacion_pedido || 0) + 1;
  return crearPreordenItem({ db, tenant, comercioId, nombreNegocio, item: scored[0].p, cantidad, chat, sim, nowMs, metricas });
}

module.exports = {
  leerProductosTenant,
  detectarIntencionCatalogo,
  manejarCatalogoV11,
};

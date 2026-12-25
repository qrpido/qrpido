// GEOKATU Agent Bus v1 · Protocolo Dual JSON-Primero (Humano: HTML / Agente: JSON)
// Offline-First, 0 CDN, 0 emojis, 0 dialogos nativos, cadena de custodia SHA-256.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(root);
  } else {
    root.GEOKATU_AGENT = factory(root);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (G) {
  'use strict';

  var VERSION = 1;
  var MAX_BATCH = 25;
  var MAX_RECEIPTS = 60;
  var STORAGE_PREFIX = 'geokatu_agent_chain_v1:';
  var SECRET_RE = /(?:gh[pousr]_[A-Za-z0-9_]{12,}|github_pat_[A-Za-z0-9_]{12,}|sk[-_][A-Za-z0-9_-]{12,}|AIza[A-Za-z0-9_-]{30,}|AKIA[A-Z0-9]{16}|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+|Bearer\s+\S{8,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/;

  // Gramatica ordenada de codigos y flags -> traductor local ($0 tokens IA)
  var FLAG_LEXICON = Object.freeze({
    // Modulos
    EDT: 'En EDT',
    WA: 'En WhatsApp 24/7',
    PYRO: 'En PYRORIG',
    POS: 'En POS/Catalogo',
    // Acciones
    CREAR: 'se creo registro',
    ACTUALIZAR: 'se actualizo estado',
    CERRAR: 'se cerro operacion',
    APROBAR: 'se aprobo entrega',
    RECHAZAR: 'se rechazo con motivo',
    REVERTIR: 'se revirtio cambio previo',
    AUDITAR: 'se ejecuto auditoria',
    SIMULAR: 'se corrio simulacion',
    CAPA_AJUSTE: 'se ajusto posicion o escala de capa PNG',
    LUZ_CAMARA: 'se calibro foco de luz o camara',
    CHROMA_OK: 'se valido recorte chroma limpio',
    AGENDA_TX: 'se opero reserva atomica de agenda',
    CATALOGO_TX: 'se actualizo producto o stock',
    CIERRE_DIARIO: 'se consolido cierre diario',
    // Estados / Cualificadores
    OFFLINE: 'en modo local offline',
    NUBE: 'sincronizado en nube',
    VERIFICADO: 'con verificacion determinista',
    SIN_CAMBIOS: 'sin diferencias detectadas',
    PENDIENTE_HUMANO: 'pendiente de aprobacion humana',
    AUTO_AGENTE: 'ejecutado por agente via JSON',
    BLOQUEADO: 'detenido por bloqueo operativo'
  });

  var OP_LABELS = Object.freeze({
    'ping': 'verificacion de bus',
    'estado': 'lectura de estado compacto',
    'manifiesto': 'consulta de capacidades',
    'recibos': 'consulta de cadena de custodia',
    'ticket.crear': 'creacion de ticket',
    'ticket.actualizar': 'actualizacion de ticket',
    'ticket.flags': 'registro de huella y flags en ticket',
    'ticket.cerrar': 'cierre de ticket',
    'cierre.consolidar': 'consolidacion de cierre diario',
    'tenant.estado': 'consulta de comercio WhatsApp',
    'playbook.listar': 'lectura de respuestas del asistente',
    'playbook.aprobar_lote': 'aprobacion en lote de respuestas',
    'simulador.probar': 'prueba de chat en simulador',
    'agenda.consultar': 'consulta de disponibilidad de agenda',
    'escena.estado': 'lectura de escena y capas',
    'escena.geometria': 'auditoria matematica de capas y huecos',
    'capa.transformar': 'ajuste de capa PNG',
    'luz.foco': 'ajuste de foco e iluminacion',
    'camara.encuadre': 'ajuste de encuadre de camara',
    'api.puente': 'envio de orden JSON a servidor'
  });

  function isoAhora() {
    return new Date().toISOString();
  }

  function clonarSeguro(val) {
    try {
      return JSON.parse(JSON.stringify(val === undefined ? null : val));
    } catch {
      return null;
    }
  }

  function contieneSecreto(val) {
    if (val == null) return false;
    try {
      var texto = typeof val === 'string' ? val : JSON.stringify(val);
      return SECRET_RE.test(texto);
    } catch {
      return false;
    }
  }

  function normalizarFlags(flags) {
    if (!Array.isArray(flags)) return [];
    var out = [];
    for (var i = 0; i < flags.length && out.length < 12; i++) {
      var code = String(flags[i] || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '').slice(0, 32);
      if (code) out.push(code);
    }
    return out;
  }

  // Motor traductor local ($0 IA): respeta el orden exacto de los codigos/flags
  function describeFlags(flags, op) {
    var list = normalizarFlags(flags);
    var partes = [];
    for (var i = 0; i < list.length; i++) {
      var code = list[i];
      partes.push(FLAG_LEXICON[code] || code.toLowerCase().replace(/_/g, ' '));
    }
    if (!partes.length && op && OP_LABELS[op]) {
      partes.push(OP_LABELS[op]);
    }
    var huella = list.join('|');
    var frase = partes.length ? partes.join('; ') + '.' : 'Accion registrada.';
    return { huella: huella, texto: frase, orden: list };
  }

  function diffCompacto(antes, despues) {
    var a = antes && typeof antes === 'object' ? antes : {};
    var b = despues && typeof despues === 'object' ? despues : {};
    var keys = Object.keys(a).concat(Object.keys(b));
    var vistos = Object.create(null);
    var cambios = {};
    var count = 0;
    for (var i = 0; i < keys.length; i++) {
      var k = keys[i];
      if (vistos[k] || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      vistos[k] = true;
      var va = JSON.stringify(a[k]);
      var vb = JSON.stringify(b[k]);
      if (va !== vb) {
        cambios[k] = { antes: a[k] === undefined ? null : a[k], despues: b[k] === undefined ? null : b[k] };
        count++;
      }
    }
    return { total: count, campos: cambios };
  }

  function canonicalizar(obj) {
    if (obj === null || typeof obj !== 'object') return JSON.stringify(obj);
    if (Array.isArray(obj)) return '[' + obj.map(canonicalizar).join(',') + ']';
    var ks = Object.keys(obj).sort();
    var body = [];
    for (var i = 0; i < ks.length; i++) {
      body.push(JSON.stringify(ks[i]) + ':' + canonicalizar(obj[ks[i]]));
    }
    return '{' + body.join(',') + '}';
  }

  async function sha256Hex(payload) {
    var txt = typeof payload === 'string' ? payload : canonicalizar(payload);
    if (G.crypto && G.crypto.subtle && typeof TextEncoder !== 'undefined') {
      try {
        var data = new TextEncoder().encode(txt);
        var buf = await G.crypto.subtle.digest('SHA-256', data);
        var bytes = new Uint8Array(buf);
        var hex = '';
        for (var i = 0; i < bytes.length; i++) {
          hex += bytes[i].toString(16).padStart(2, '0');
        }
        return 'sha256:' + hex;
      } catch {
        // fallback debajo
      }
    }
    // Fallback determinista offline si crypto.subtle no esta disponible
    var h = 2166136261;
    for (var j = 0; j < txt.length; j++) {
      h ^= txt.charCodeAt(j);
      h = Math.imul(h, 16777619);
    }
    return 'fnv1a:' + (h >>> 0).toString(16).padStart(8, '0');
  }

  function leerCadenaLocal(modulo) {
    try {
      if (!G.localStorage) return { lastHash: 'GENESIS', items: [] };
      var raw = G.localStorage.getItem(STORAGE_PREFIX + modulo);
      if (!raw) return { lastHash: 'GENESIS', items: [] };
      var parsed = JSON.parse(raw);
      return {
        lastHash: String(parsed.lastHash || 'GENESIS'),
        items: Array.isArray(parsed.items) ? parsed.items : []
      };
    } catch {
      return { lastHash: 'GENESIS', items: [] };
    }
  }

  function guardarCadenaLocal(modulo, estadoCadena) {
    try {
      if (!G.localStorage) return;
      G.localStorage.setItem(STORAGE_PREFIX + modulo, JSON.stringify({
        lastHash: estadoCadena.lastHash,
        items: estadoCadena.items.slice(-MAX_RECEIPTS)
      }));
    } catch {
      // Cuota llena o entorno sin storage
    }
  }

  function detectarModuloActual() {
    var path = G.location && G.location.pathname ? String(G.location.pathname).toLowerCase() : '';
    if (path.indexOf('pyrorig') !== -1 || G.PYRORIG_STATE) return 'pyrorig';
    if (path.indexOf('whatsapp') !== -1 || path.indexOf('wa-cmv') !== -1 || G.GeokatuWaAuditorTinder) return 'wa_cmv';
    if (path.indexOf('edt') !== -1) return 'edt';
    return 'core';
  }

  function crearBus() {
    var modulos = Object.create(null);
    var cadenasMem = Object.create(null);

    function obtenerCadena(modulo) {
      if (!cadenasMem[modulo]) {
        cadenasMem[modulo] = leerCadenaLocal(modulo);
      }
      return cadenasMem[modulo];
    }

    function registerModule(nombre, spec) {
      var id = String(nombre || '').trim().toLowerCase();
      if (!id || !spec || typeof spec !== 'object') {
        throw new Error('Modulo invalido para GEOKATU_AGENT.registerModule');
      }
      modulos[id] = {
        id: id,
        version: String(spec.version || '1.0'),
        descripcion: String(spec.descripcion || ''),
        flagsRecomendados: normalizarFlags(spec.flagsRecomendados || []),
        opsMeta: clonarSeguro(spec.opsMeta || {}),
        state: typeof spec.state === 'function' ? spec.state : function () { return {}; },
        handlers: spec.handlers && typeof spec.handlers === 'object' ? spec.handlers : {}
      };
      return true;
    }

    function manifest(moduloOpt) {
      var target = moduloOpt ? String(moduloOpt).toLowerCase() : detectarModuloActual();
      var registrados = Object.keys(modulos);
      var mod = modulos[target];
      return {
        bus: 'GEOKATU_AGENT',
        v: VERSION,
        moduloActivo: target,
        modulosDisponibles: registrados,
        regla: 'Operar via JSON (manifest/state/exec/batch) sin leer DOM ni simular clics.',
        operaciones: mod ? Object.keys(mod.handlers) : [],
        esquemas: mod ? mod.opsMeta : {},
        flagsPermitidos: Object.keys(FLAG_LEXICON),
        flagsModulo: mod ? mod.flagsRecomendados : []
      };
    }

    async function state(scope, moduloOpt) {
      var target = moduloOpt ? String(moduloOpt).toLowerCase() : detectarModuloActual();
      var mod = modulos[target];
      if (!mod) {
        return { ok: false, error: 'MODULO_NO_REGISTRADO', modulo: target };
      }
      var data = await mod.state(scope || 'resumen');
      return {
        ok: true,
        modulo: target,
        scope: scope || 'resumen',
        ts: isoAhora(),
        datos: clonarSeguro(data)
      };
    }

    async function exec(cmd) {
      if (!cmd || typeof cmd !== 'object') {
        return { ok: false, error: 'COMANDO_INVALIDO' };
      }
      if (contieneSecreto(cmd)) {
        return { ok: false, error: 'SECRETO_BLOQUEADO_EN_PAYLOAD' };
      }
      var modulo = String(cmd.modulo || detectarModuloActual()).toLowerCase();
      var op = String(cmd.op || '').trim();
      var mod = modulos[modulo];
      if (!mod) {
        return { ok: false, error: 'MODULO_NO_REGISTRADO', modulo: modulo };
      }
      var handler = mod.handlers[op];
      if (typeof handler !== 'function') {
        return {
          ok: false,
          error: 'OPERACION_NO_SOPORTADA',
          modulo: modulo,
          op: op,
          disponibles: Object.keys(mod.handlers)
        };
      }

      var actor = String(cmd.actor || 'agente_json').slice(0, 64);
      var ticketId = cmd.ticketId ? String(cmd.ticketId).slice(0, 64) : null;
      var flags = normalizarFlags(cmd.flags || []);
      var ts = isoAhora();
      var cadena = obtenerCadena(modulo);
      var prevHash = cadena.lastHash;

      try {
        var res = await handler(cmd.datos || {}, {
          modulo: modulo,
          op: op,
          actor: actor,
          ticketId: ticketId,
          flags: flags,
          bus: api
        });

        var resultado = res && typeof res === 'object' ? res : { valor: res };
        var ok = resultado.ok !== false;
        var diff = resultado.antes !== undefined || resultado.despues !== undefined
          ? diffCompacto(resultado.antes, resultado.despues)
          : null;
        var flagsFinal = normalizarFlags(resultado.flags || flags);
        var traduccion = describeFlags(flagsFinal, op);

        var cuerpoRecibo = {
          v: VERSION,
          modulo: modulo,
          op: op,
          ok: ok,
          actor: actor,
          ticketId: ticketId,
          huella: traduccion.huella,
          texto: traduccion.texto,
          diff: diff,
          resumen: clonarSeguro(resultado.resumen !== undefined ? resultado.resumen : resultado.datos),
          prevHash: prevHash,
          ts: ts
        };
        var hash = await sha256Hex(cuerpoRecibo);
        var recibo = Object.assign({}, cuerpoRecibo, { hash: hash });

        if (ok) {
          cadena.lastHash = hash;
          cadena.items.push(recibo);
          if (cadena.items.length > MAX_RECEIPTS) {
            cadena.items = cadena.items.slice(-MAX_RECEIPTS);
          }
          guardarCadenaLocal(modulo, cadena);
        }
        return recibo;
      } catch (err) {
        return {
          ok: false,
          modulo: modulo,
          op: op,
          ticketId: ticketId,
          error: err && err.message ? String(err.message).slice(0, 180) : 'ERROR_EJECUCION',
          ts: ts
        };
      }
    }

    async function batch(cmds, opts) {
      if (!Array.isArray(cmds) || !cmds.length) {
        return { ok: false, error: 'BATCH_VACIO', resultados: [] };
      }
      if (cmds.length > MAX_BATCH) {
        return { ok: false, error: 'BATCH_EXCEDE_LIMITE', max: MAX_BATCH, resultados: [] };
      }
      var stopOnError = !(opts && opts.continueOnError === true);
      var resultados = [];
      var fallos = 0;
      for (var i = 0; i < cmds.length; i++) {
        var r = await exec(cmds[i]);
        resultados.push(r);
        if (!r.ok) {
          fallos++;
          if (stopOnError) break;
        }
      }
      return {
        ok: fallos === 0,
        ejecutados: resultados.length,
        totalSolicitados: cmds.length,
        fallos: fallos,
        resultados: resultados
      };
    }

    function receipts(moduloOpt, limitOpt) {
      var target = moduloOpt ? String(moduloOpt).toLowerCase() : detectarModuloActual();
      var limit = Math.max(1, Math.min(MAX_RECEIPTS, Number(limitOpt) || 20));
      var cadena = obtenerCadena(target);
      return {
        modulo: target,
        lastHash: cadena.lastHash,
        total: cadena.items.length,
        items: cadena.items.slice(-limit)
      };
    }

    async function verifyChain(moduloOpt) {
      var target = moduloOpt ? String(moduloOpt).toLowerCase() : detectarModuloActual();
      var cadena = obtenerCadena(target);
      var esperadoPrev = 'GENESIS';
      for (var i = 0; i < cadena.items.length; i++) {
        var item = cadena.items[i];
        if (item.prevHash !== esperadoPrev) {
          return { ok: false, indice: i, error: 'PREV_HASH_ROTO' };
        }
        var copia = Object.assign({}, item);
        delete copia.hash;
        var calc = await sha256Hex(copia);
        if (calc !== item.hash) {
          return { ok: false, indice: i, error: 'HASH_ALTERADO' };
        }
        esperadoPrev = item.hash;
      }
      return { ok: true, modulo: target, verificados: cadena.items.length, lastHash: esperadoPrev };
    }

    var api = {
      version: VERSION,
      registerModule: registerModule,
      manifest: manifest,
      state: state,
      exec: exec,
      batch: batch,
      receipts: receipts,
      verifyChain: verifyChain,
      describeFlags: describeFlags,
      detectarModuloActual: detectarModuloActual,
      FLAG_LEXICON: FLAG_LEXICON
    };

    // --- Adaptadores base por defecto (se enriquecen con hooks en vivo de cada app) ---

    registerModule('pyrorig', {
      version: '1.0',
      descripcion: 'Control JSON de escenas, capas PNG, iluminacion y auditoria geometrica de PYRORIG.',
      flagsRecomendados: ['PYRO', 'CAPA_AJUSTE', 'LUZ_CAMARA', 'CHROMA_OK', 'VERIFICADO', 'AUTO_AGENTE'],
      opsMeta: {
        'escena.estado': { datos: 'ninguno', salida: 'Resumen de obra, escena, frame y piezas sin DOM' },
        'escena.geometria': { datos: 'ninguno', salida: 'Metricas de canvas/cajas para detectar huecos' }
      },
      state: function () {
        var st = typeof G.GEOKATU_APP_CONTEXT === 'function'
          ? G.GEOKATU_APP_CONTEXT()
          : (G.PYRORIG_STATE || {});
        return {
          conectado: Boolean(st && Object.keys(st).length),
          contexto: st || {}
        };
      },
      handlers: {
        'escena.estado': function () {
          var st = typeof G.GEOKATU_APP_CONTEXT === 'function'
            ? G.GEOKATU_APP_CONTEXT()
            : (G.PYRORIG_STATE || {});
          return { ok: true, resumen: st || {}, flags: ['PYRO', 'AUDITAR', 'VERIFICADO'] };
        },
        'escena.geometria': function () {
          var doc = G.document;
          var canvas = doc ? doc.querySelector('canvas') : null;
          var rect = canvas && canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : null;
          return {
            ok: true,
            resumen: {
              tieneCanvas: Boolean(canvas),
              anchoPx: canvas ? canvas.width : 0,
              altoPx: canvas ? canvas.height : 0,
              viewport: rect ? { w: Math.round(rect.width), h: Math.round(rect.height) } : null
            },
            flags: ['PYRO', 'AUDITAR', 'VERIFICADO']
          };
        }
      }
    });

    registerModule('wa_cmv', {
      version: '1.0',
      descripcion: 'Operacion JSON de WhatsApp 24/7: estado, playbooks, agenda y simulador.',
      flagsRecomendados: ['WA', 'APROBAR', 'SIMULAR', 'AGENDA_TX', 'CATALOGO_TX', 'VERIFICADO'],
      opsMeta: {
        'tenant.estado': { datos: '{ comercioId? }', salida: 'Resumen local del comercio sin secretos' },
        'playbook.listar': { datos: '{ comercioId? }', salida: 'Lista compacta de respuestas y estado' }
      },
      state: function () {
        var comercioId = G.GEOKATU_AUTH_CONTEXT && G.GEOKATU_AUTH_CONTEXT.comercioId
          ? String(G.GEOKATU_AUTH_CONTEXT.comercioId)
          : '';
        return {
          comercioId: comercioId,
          tieneWizard: Boolean(G.GeokatuWaWizard),
          tieneAuditor: Boolean(G.GeokatuWaAuditorTinder)
        };
      },
      handlers: {
        'tenant.estado': function (datos) {
          var cid = String((datos && datos.comercioId) || (G.GEOKATU_AUTH_CONTEXT && G.GEOKATU_AUTH_CONTEXT.comercioId) || '');
          var resumen = { comercioId: cid, modo: 'local_resumen', tieneAuditor: Boolean(G.GeokatuWaAuditorTinder) };
          if (cid && G.localStorage) {
            try {
              var raw = G.localStorage.getItem('geokatu_wa_cmv_' + cid);
              if (raw) {
                var parsed = JSON.parse(raw);
                resumen.modoOperativo = parsed.modo_operativo || null;
                resumen.playbooks = Array.isArray(parsed.playbooks) ? parsed.playbooks.length : 0;
              }
            } catch {
              // Ignorar JSON corrupto
            }
          }
          return { ok: true, resumen: resumen, flags: ['WA', 'AUDITAR', 'VERIFICADO'] };
        }
      }
    });

    registerModule('edt', {
      version: '1.0',
      descripcion: 'Caja negra auditable: tickets por tipo, gramatica de flags y cadena de custodia.',
      flagsRecomendados: ['EDT', 'CREAR', 'ACTUALIZAR', 'CERRAR', 'CIERRE_DIARIO', 'VERIFICADO'],
      opsMeta: {
        'ticket.flags': { datos: '{ ticketId, flags: string[], resumen? }', salida: 'Recibo encadenado con traduccion local $0 IA' }
      },
      state: function () {
        var cadena = obtenerCadena('edt');
        return {
          recibosLocales: cadena.items.length,
          lastHash: cadena.lastHash,
          puenteEmbed: Boolean(G.GEOKATU_EDT_BRIDGE)
        };
      },
      handlers: {
        'ticket.flags': function (datos, ctx) {
          var flags = normalizarFlags((datos && datos.flags) || ctx.flags);
          if (!flags.length) {
            return { ok: false, resumen: { error: 'FLAGS_REQUERIDOS' } };
          }
          return {
            ok: true,
            resumen: {
              ticketId: (datos && datos.ticketId) || ctx.ticketId || null,
              nota: datos && datos.nota ? String(datos.nota).slice(0, 200) : null
            },
            flags: flags
          };
        }
      }
    });

    return api;
  }

  var instancia = crearBus();
  instancia.crearBus = crearBus;

  // Drenar registros encolados antes de que cargara agent-bus.js
  if (Array.isArray(G.__GEOKATU_AGENT_QUEUE__)) {
    var pendientes = G.__GEOKATU_AGENT_QUEUE__.splice(0);
    for (var qi = 0; qi < pendientes.length; qi++) {
      var entry = pendientes[qi];
      try {
        if (typeof entry === 'function') entry(instancia);
        else if (entry && entry.nombre && entry.spec) instancia.registerModule(entry.nombre, entry.spec);
      } catch {
        // Aislar error de un adaptador individual
      }
    }
  }

  // Puente RPC JSON mismo-origen (permite a EDT comandar iframes de pyrorig / wa-cmv sin tocar DOM)
  if (typeof G.addEventListener === 'function' && G.location && G.location.origin) {
    G.addEventListener('message', function (ev) {
      if (!ev || ev.origin !== G.location.origin) return;
      var msg = ev.data;
      if (!msg || msg.type !== 'geokatu:agent:rpc' || !msg.id) return;
      var allowed = { manifest: 1, state: 1, exec: 1, batch: 1, receipts: 1, verifyChain: 1, describeFlags: 1 };
      var reply = function (ok, data, error) {
        try {
          if (ev.source && typeof ev.source.postMessage === 'function') {
            ev.source.postMessage({
              type: 'geokatu:agent:rpc:res',
              id: String(msg.id),
              ok: Boolean(ok),
              data: data === undefined ? null : data,
              error: error || null
            }, ev.origin);
          }
        } catch {
          // Fuente cerrada
        }
      };
      if (!allowed[msg.method] || typeof instancia[msg.method] !== 'function') {
        reply(false, null, 'METODO_RPC_NO_PERMITIDO');
        return;
      }
      var args = Array.isArray(msg.args) ? msg.args : [];
      Promise.resolve()
        .then(function () { return instancia[msg.method].apply(instancia, args); })
        .then(function (res) { reply(true, res, null); })
        .catch(function (err) { reply(false, null, err && err.message ? String(err.message).slice(0, 160) : 'ERROR_RPC'); });
    });
  }

  return instancia;
});

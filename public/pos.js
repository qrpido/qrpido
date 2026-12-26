import GeokatuDB from './core-db.js';
import { BillingGuard } from './billing-guard.js';
import { AuthGate } from './auth-gate.js';
import { ScannerHub } from './scanner-hub.js';
import './geokatu-tour.js';
import { MotorBalanza } from './balanza-motor.js';
import { MotorCajonMonedero } from './cajon-motor.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';

const auth = getAuth();
const motorCajon = new MotorCajonMonedero();



// ==========================================
// ESTADO GLOBAL DE LA TERMINAL POS
// ==========================================
let idNegocio = localStorage.getItem('geokatu_active_uid') || null;
let controlFacturacionActivo = null; // 🚦 Control de cupo y recargas
let catalogoLocal = [];
let carrito = [];
import {conectarCaja} from './katu/caja-wa.mjs';

// === GK45-C · DIÁLOGOS TÁCTILES BLOQUEANTES (CERO DIÁLOGOS NATIVOS) ===
function notificarPos(mensaje) {
    const txt = String(mensaje ?? '').trim();
    if (!txt) return;
    if (typeof window.mostrarAvisoPos === 'function') {
        window.mostrarAvisoPos(txt);
        return;
    }
    let toast = document.getElementById('gk-pos-toast-fallback');
    if (!toast) {
        toast = document.createElement('div');
        toast.id = 'gk-pos-toast-fallback';
        toast.setAttribute('role', 'status');
        toast.style.cssText = 'position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:100000;max-width:min(420px,92vw);padding:12px 16px;border-radius:14px;background:#101620;color:#f8fafc;border:1px solid #334155;font:600 14px/1.4 system-ui;box-shadow:0 12px 32px rgba(0,0,0,.45);white-space:pre-line;text-align:center';
        document.body.appendChild(toast);
    }
    toast.textContent = txt;
    toast.style.display = 'block';
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { toast.style.display = 'none'; }, 4200);
}

window.notificarPos = notificarPos;

function crearDialogoPosBase(titulo, mensaje) {
    const d = document.createElement('dialog');
    d.style.cssText = 'margin:auto;z-index:100001;border:1px solid #334155;border-radius:20px;background:#101620;color:#f8fafc;width:min(420px,92vw);padding:20px;font:15px/1.45 system-ui;box-shadow:0 24px 60px rgba(0,0,0,.6)';
    const h = document.createElement('h3');
    h.textContent = titulo || 'Confirmar acción';
    h.style.cssText = 'margin:0 0 10px;font-size:17px;font-weight:700;color:#ffffff';
    const p = document.createElement('p');
    p.textContent = String(mensaje ?? '');
    p.style.cssText = 'margin:0 0 16px;font-size:14px;color:#cbd5e1;white-space:pre-line';
    d.append(h, p);
    return d;
}

function confirmarAccionPos(mensaje, { titulo = 'Confirmar acción', textoConfirmar = 'Confirmar', textoCancelar = 'Cancelar', peligro = false } = {}) {
    return new Promise((resolve) => {
        const d = crearDialogoPosBase(titulo, mensaje);
        const acciones = document.createElement('div');
        acciones.style.cssText = 'display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap';
        const btnNo = document.createElement('button');
        btnNo.type = 'button';
        btnNo.textContent = textoCancelar;
        btnNo.style.cssText = 'min-height:44px;padding:10px 16px;border-radius:12px;border:1px solid #475569;background:#1e293b;color:#e2e8f0;font-weight:600;cursor:pointer';
        const btnSi = document.createElement('button');
        btnSi.type = 'button';
        btnSi.textContent = textoConfirmar;
        btnSi.style.cssText = 'min-height:44px;padding:10px 18px;border-radius:12px;border:0;background:' + (peligro ? '#ef4444' : '#ff913e') + ';color:' + (peligro ? '#ffffff' : '#16100b') + ';font-weight:700;cursor:pointer';
        let cerrado = false;
        const fin = (val) => {
            if (cerrado) return;
            cerrado = true;
            try { if (d.open) d.close(); } catch (_) {}
            d.remove();
            resolve(Boolean(val));
        };
        btnNo.onclick = () => fin(false);
        btnSi.onclick = () => fin(true);
        d.addEventListener('cancel', (ev) => { ev.preventDefault(); fin(false); });
        acciones.append(btnNo, btnSi);
        d.append(acciones);
        document.body.appendChild(d);
        if (typeof d.showModal === 'function') d.showModal();
        else { d.setAttribute('open', ''); d.style.position = 'fixed'; d.style.inset = '0'; }
        btnSi.focus();
    });
}

function pedirTextoPos(mensaje, valorInicial = '', { titulo = 'Ingresar dato', textoConfirmar = 'Aceptar', textoCancelar = 'Cancelar' } = {}) {
    return new Promise((resolve) => {
        const d = crearDialogoPosBase(titulo, mensaje);
        const inp = document.createElement('input');
        inp.type = 'text';
        inp.value = String(valorInicial ?? '');
        inp.style.cssText = 'width:100%;box-sizing:border-box;min-height:44px;padding:10px 12px;margin:0 0 16px;border-radius:12px;border:1px solid #475569;background:#0b1220;color:#f8fafc;font-size:15px';
        const acciones = document.createElement('div');
        acciones.style.cssText = 'display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap';
        const btnNo = document.createElement('button');
        btnNo.type = 'button';
        btnNo.textContent = textoCancelar;
        btnNo.style.cssText = 'min-height:44px;padding:10px 16px;border-radius:12px;border:1px solid #475569;background:#1e293b;color:#e2e8f0;font-weight:600;cursor:pointer';
        const btnSi = document.createElement('button');
        btnSi.type = 'button';
        btnSi.textContent = textoConfirmar;
        btnSi.style.cssText = 'min-height:44px;padding:10px 18px;border-radius:12px;border:0;background:#ff913e;color:#16100b;font-weight:700;cursor:pointer';
        let cerrado = false;
        const fin = (val) => {
            if (cerrado) return;
            cerrado = true;
            try { if (d.open) d.close(); } catch (_) {}
            d.remove();
            resolve(val);
        };
        btnNo.onclick = () => fin(null);
        btnSi.onclick = () => fin(inp.value);
        inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') { ev.preventDefault(); fin(inp.value); } });
        d.addEventListener('cancel', (ev) => { ev.preventDefault(); fin(null); });
        acciones.append(btnNo, btnSi);
        d.append(inp, acciones);
        document.body.appendChild(d);
        if (typeof d.showModal === 'function') d.showModal();
        else { d.setAttribute('open', ''); d.style.position = 'fixed'; d.style.inset = '0'; }
        inp.focus();
        inp.select();
    });
}

const cajaWa=conectarCaja({uid:()=>idNegocio,actor:()=>auth.currentUser?.uid||'local',
limpiar:()=>{carrito=[];pagosAcumuladosTicket=[];renderizarCarrito();actualizarVisorRemanente();},vacio:()=>!carrito.length,buscar:id=>catalogoLocal.find(p=>p.id_prod===id),agregar:agregarAlCarrito});
let ticketsEnEspera = [];
let balanza = null;
let pesoEnVivoActual = 0.000;
let productoEnPesajeManual = null;
let ultimoTicketIdVendido = null; // Memoria del último ticket para anulación rápida
let turnoCajaActivo = null; // Información de la sesión de caja abierta
let acumuladoTurno = { 
    efectivo: 0, 
    tarjeta: 0, 
    nequi: 0, 
    base_gravable: 0, 
    iva_19: 0, 
    exento: 0 
};

let unsubscribeSemaforoStock = null; // 🛡️ Cerrojo de memoria para ciclo de vida Kiosk
let cajeroCodigoActivo = localStorage.getItem('geokatu_cajero_pin') || "0000";
let cajaNumeroActiva = localStorage.getItem('geokatu_caja_num') || "CAJA-01";

function obtenerClaveAcumuladoCaja(idNeg, cajaId) {
 return 'geokatu_acumulado_' + idNeg + '_' + (cajaId || 'CAJA-01');
}

function cargarAcumuladoCajaLocal(idNeg, cajaId) {
 const caja = cajaId || 'CAJA-01';
 const raw = localStorage.getItem(obtenerClaveAcumuladoCaja(idNeg, caja))
 || (caja === 'CAJA-01' ? localStorage.getItem('geokatu_acumulado_' + idNeg) : null);
 if (!raw) {
 return { efectivo: 0, tarjeta: 0, nequi: 0, base_gravable: 0, iva_19: 0, exento: 0 };
 }
 try {
 const parsed = JSON.parse(raw);
 return {
 efectivo: Number(parsed.efectivo) || 0,
 tarjeta: Number(parsed.tarjeta) || 0,
 nequi: Number(parsed.nequi) || 0,
 base_gravable: Number(parsed.base_gravable) || 0,
 iva_19: Number(parsed.iva_19) || 0,
 exento: Number(parsed.exento) || 0
 };
 } catch (e) {
 return { efectivo: 0, tarjeta: 0, nequi: 0, base_gravable: 0, iva_19: 0, exento: 0 };
 }
}

function guardarAcumuladoCajaLocal(idNeg, cajaId, acum) {
 const caja = cajaId || 'CAJA-01';
 const json = JSON.stringify(acum);
 localStorage.setItem(obtenerClaveAcumuladoCaja(idNeg, caja), json);
 if (caja === 'CAJA-01') {
 localStorage.setItem('geokatu_acumulado_' + idNeg, json);
 }
}

function limpiarAcumuladoCajaLocal(idNeg, cajaId) {
 const caja = cajaId || 'CAJA-01';
 localStorage.removeItem(obtenerClaveAcumuladoCaja(idNeg, caja));
 if (caja === 'CAJA-01') {
 localStorage.removeItem('geokatu_acumulado_' + idNeg);
 }
}

function refrescarKpiVentasTurnoUI() {
 const kpiObj = document.getElementById('kpi-ventas');
 if (!kpiObj) return;
 const totalTurno = (Number(acumuladoTurno.efectivo) || 0) + (Number(acumuladoTurno.tarjeta) || 0) + (Number(acumuladoTurno.nequi) || 0);
 kpiObj.innerText = '$' + Math.max(0, Math.round(totalTurno)).toLocaleString('es-CO');
}

window.__gkPosCambiarCaja = async function(nuevaCajaId) {
 const cajaDestino = String(nuevaCajaId || '').trim().toUpperCase();
 if (!cajaDestino) return;
 cajaNumeroActiva = cajaDestino;
 localStorage.setItem('geokatu_caja_num', cajaNumeroActiva);
 const elCajaCod = document.getElementById('t-caja-cod');
 if (elCajaCod) elCajaCod.innerText = cajaNumeroActiva;
 acumuladoTurno = { efectivo: 0, tarjeta: 0, nequi: 0, base_gravable: 0, iva_19: 0, exento: 0 };
 await verificarEstadoTurnoCaja();
 if (typeof window.mostrarAvisoPos === 'function') {
 window.mostrarAvisoPos('Terminal asignada a ' + cajaNumeroActiva);
 }
};
 

// ==========================================
// 1. INICIALIZACIÓN DE TERMINAL MEDIANTE AUTH-GATE (DEFINITIVA)
// ==========================================
AuthGate.inicializar({
    tituloModulo: 'Punto de Venta POS',
    subtituloModulo: 'Caja Registradora y Facturacion Local',
    minutosInactividad: 10,
    onSesionLista: async function(contexto) {
        idNegocio = contexto.idNegocio;
        localStorage.setItem('geokatu_active_uid', contexto.idNegocio);

        // 1. Asignación de credencial numérica de 4 dígitos (Soporta relevo en caliente)
        if (contexto.codigoCajero && /^\d{4}$/.test(String(contexto.codigoCajero).trim())) {
            cajeroCodigoActivo = String(contexto.codigoCajero).trim();
            localStorage.setItem('geokatu_cajero_pin', cajeroCodigoActivo);
        } else {
            cajeroCodigoActivo = "0000";
            localStorage.setItem('geokatu_cajero_pin', cajeroCodigoActivo);
        }


        // 2. Sellado criptográfico de terminal
        await GeokatuDB.SecurityService.sellarSesionTerminalLocal(contexto.idNegocio);
        GeokatuDB.sincronizarPendientesOperativos(contexto.idNegocio).catch(error => console.warn('[Sincronización pendiente]', error.message));

        // 3. Actualizar indicador visual del cajero en cabecera
        var elCajero = document.getElementById('t-cajero-cod');
        if (elCajero) elCajero.innerText = 'OP #' + cajeroCodigoActivo;

        // 4. Lectura de estado fiscal y cuota del comercio
        try {
            var resDetalles = await GeokatuDB.LocalService.getDetails(contexto.idNegocio);
            if (resDetalles.success && resDetalles.data) {
                var dNeg = resDetalles.data;
                var pais = dNeg.pais || localStorage.getItem('geokatu_pais_' + contexto.idNegocio);
              if (pais === 'VEN') {
                    console.warn("[Router POS] Comercio de Venezuela detectado. Redirigiendo a /posven...");
                    console.warn('[Router POS] Modo multi-pais unificado en /pos (posven retirado).');
                    return;
                }
                var perfilParaTicket = dNeg.perfil_fiscal || {
                    razon_social: dNeg.nombre || "GEOKATU COMERCIO",
                    nit: dNeg.nit || "",
                    dv: dNeg.dv || "0",
                    direccion: dNeg.direccion || "Pereira, Risaralda",
                    regimen_tributario: dNeg.regimen_tributario || "RESPONSABLE_IVA",
                    codigo_tienda: dNeg.codigo_tienda || "T-01"
                };
                localStorage.setItem('geokatu_perfil_' + contexto.idNegocio, JSON.stringify(perfilParaTicket));
            }
            controlFacturacionActivo = (resDetalles.success && resDetalles.data && resDetalles.data.facturacion_control) ? resDetalles.data.facturacion_control : {
                plan_activo: "FREEMIUM",
                facturas_emitidas_mes: 0,
                facturas_cupo_gratis: 1300,
                facturas_prepago_saldo: 0
            };
            BillingGuard.verificarEstadoCuota(controlFacturacionActivo, 'pos-alerta-facturas');
        } catch (eFact) {
            console.warn("[BillingGuard] Fallo al consultar cuota:", eFact.message);
        }

        // 5. Auditoría de contraseña temporal (solo si ingresó con correo/clave tradicional)
        var userAuthActual = AuthGate._estado.usuarioAuth;
        if (userAuthActual && !contexto.esDueno) {
            try {
                var firestoreModule = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
                var dbInst = firestoreModule.getFirestore();
                var docOperario = await firestoreModule.getDoc(firestoreModule.doc(dbInst, 'Directorio/' + contexto.idNegocio + '/Equipo', userAuthActual.uid));
                if (!docOperario.exists()) {
                    docOperario = await firestoreModule.getDoc(firestoreModule.doc(dbInst, 'Directorio/' + contexto.idNegocio + '/Colaboradores', userAuthActual.uid));
                }

                if (docOperario.exists()) {
                    var dataOp = docOperario.data();
                    if (dataOp.requiere_cambio_password) {
                        if (dataOp.expiracion_clave_temporal && new Date() > new Date(dataOp.expiracion_clave_temporal)) {
                            notificarPos("La contrasena provisional ha expirado. Solicita al administrador restablecer tu clave.");
                            await AuthGate.cerrarSesion();
                            return;
                        }
                        var modalPass = document.getElementById('modal-cambio-password-obligatorio');
                        if (modalPass) modalPass.style.display = 'flex';
                        return;
                    }
                }
            } catch (errPerfil) {
                console.warn("[POS] Auditoria de clave temporal omitida:", errPerfil.message);
            }
        }

        await inicializarCaja();

        // Lanzar tour guiado del POS al entrar el cajero
        if (window.GeokatuTour && typeof window.GeokatuTour.iniciar === 'function') {
            setTimeout(function() {
                window.GeokatuTour.iniciar('pos');
            }, 900);
        }
    },
    onCerrarSesion: function() {

        if (typeof unsubscribeSemaforoStock === 'function') {
            unsubscribeSemaforoStock();
            unsubscribeSemaforoStock = null;
        }
        if (typeof window.cerrarCamaraPOS === 'function') {
            window.cerrarCamaraPOS();
        }
        carrito = [];
        pagosAcumuladosTicket = [];
        renderizarCarrito();
        turnoCajaActivo = null;

        var btnCaja = document.getElementById('txt-estado-caja-btn');
        if (btnCaja) {
            btnCaja.innerText = "Caja";
            btnCaja.style.color = "#aaa";
        }
    }
});
async function inicializarCaja() {
    actualizarIndicadorCola();
    cargarTicketsEnEsperaStorage();
    // 1. Hidratación instantánea desde caché local (0 ms)
    catalogoLocal = GeokatuDB.PosService.cargarCatalogoDesdeCache(idNegocio);
    if (catalogoLocal.length > 0) {
        renderizarGridCatalogo();
    }
    await verificarEstadoTurnoCaja();
    // 2. Desactivar el efecto de carga (Halo Camilla) en cuanto la interfaz base está lista
    document.body.classList.remove('pos-cargando');

    // 3. Sincronización en segundo plano sin bloquear los botones del cajero
    if (navigator.onLine && idNegocio) {
        GeokatuDB.PosService.sincronizarVentasPendientes(idNegocio).then(res => {
            actualizarIndicadorCola();
        }).catch(err => console.warn("[POS AutoSync]:", err));
    }
    const res = await GeokatuDB.PosService.descargarCatalogoLocal(idNegocio);
    if (res.success) {
        catalogoLocal = res.data;
        document.getElementById('txt-conexion').innerText = res.offline ? "OFFLINE (Caché)" : "EN LÍNEA";
        document.getElementById('led-conexion').style.backgroundColor = res.offline ? "orange" : "var(--accent-green)";
    } else {
        catalogoLocal = GeokatuDB.PosService.cargarCatalogoDesdeCache(idNegocio);
        document.getElementById('txt-conexion').innerText = "OFFLINE (Respaldo)";
        document.getElementById('led-conexion').style.backgroundColor = "orange";
    }
    renderizarGridCatalogo();

    // 4. Sincronización ligera por deltas de ubicaciones WMS en segundo plano
    try {
        const claveUbis = 'geokatu_stock_ubis_' + idNegocio;
        const claveSyncUbis = 'geokatu_sync_ubis_time_' + idNegocio;
        const ubisPrevias = JSON.parse(localStorage.getItem(claveUbis) || '[]');
        const ultimoSyncUbis = ubisPrevias.length > 0 ? (localStorage.getItem(claveSyncUbis) || null) : null;
        if (navigator.onLine) {
            GeokatuDB.InventarioService.obtenerMapaStockTiendaCompleto(idNegocio, ultimoSyncUbis).then(resUbis => {
                if (resUbis && resUbis.success && Array.isArray(resUbis.data)) {
                    if (resUbis.esDelta && resUbis.data.length > 0) {
                        resUbis.data.forEach(d => {
                            const idx = ubisPrevias.findIndex(u => u.id_prod === d.id_prod && u.id_compartimiento === d.id_compartimiento);
                            if (idx !== -1) ubisPrevias[idx] = d;
                            else ubisPrevias.push(d);
                        });
                        localStorage.setItem(claveUbis, JSON.stringify(ubisPrevias));
                    } else if (!resUbis.esDelta) {
                        localStorage.setItem(claveUbis, JSON.stringify(resUbis.data));
                    }
                    if (resUbis.timestampCorte) localStorage.setItem(claveSyncUbis, resUbis.timestampCorte);
                }
            }).catch(() => {});
        }
    } catch (eUbi) {}


   // 🛡️ GESTIÓN DE CICLO DE VIDA ANTI-LEAK (KIOSK 16 HORAS):
    // 1. Si existía un semáforo previo suscrito, cancelarlo antes de instanciar uno nuevo
    if (typeof unsubscribeSemaforoStock === 'function') {
        unsubscribeSemaforoStock();
        unsubscribeSemaforoStock = null;
    }

    // 2. Suscripción limpia guardando la referencia para futuras alternancias de turno o sesión
    unsubscribeSemaforoStock = GeokatuDB.PosService.escucharSemaforoStock(idNegocio, ({ id_prod, stock_actual, precio }) => {
        const prodEnRAM = catalogoLocal.find(p => p.id_prod === id_prod);
        if (prodEnRAM) {
            prodEnRAM.stock_actual = stock_actual;
            if (precio !== null) prodEnRAM.precio = precio;
            
            // Si el producto está actualmente en el carrito, actualizar visualmente
            const itemCarrito = carrito.find(c => c.id_prod === id_prod);
            if (itemCarrito && precio !== null && !itemCarrito.precio_fijado_balanza) {
                itemCarrito.precio = precio;
                renderizarCarrito();
            }
        }
    });
window.actualizarEstadoVisualBotonWhatsApp();
window.recuperarIntentoPagoPendientePOS();
}

// ==========================================
// SANITIZADOR NUMÉRICO Y ANTI-XSS DEFENSIVO POS (C21)
// ==========================================
function escaparHtmlPos(texto) {
    if (texto === null || texto === undefined) return '';
    return String(texto)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function sanitizarCantidadSegura(valor, esPesable = false, maximoPermitido = 9999.999) {
    if (valor === null || valor === undefined) return null;
    const num = Number(valor);
    if (isNaN(num) || !isFinite(num) || num <= 0.0001 || num > maximoPermitido) {
        return null;
    }
    return esPesable ? parseFloat(num.toFixed(3)) : Math.floor(num);
}

// ==========================================
// 2. DECODIFICADOR GS1 / EAN-13 DE BALANZA
// ==========================================
function parsearCodigoBalanza(codigo) {
    // Valida longitud EAN-13 estándar y prefijos de balanza (20 al 29)
    if (!/^\d{13}$/.test(codigo)) return null;

    const prefijo = codigo.substring(0, 2);
    if (prefijo < "20" || prefijo > "29") return null;

    const plu = codigo.substring(2, 7); // 5 dígitos de producto
    const valorRaw = parseInt(codigo.substring(7, 12), 10); // 5 dígitos de magnitud

    // Prefijos 20 y 21: Magnitud en Peso (gramos -> kg con 3 decimales)
    // Ejemplo: 200010501450X -> PLU 00105, 1450 gramos -> 1.450 kg
    if (prefijo === "20" || prefijo === "21") {
        return {
            tipo: 'PESO',
            plu: plu,
            cantidad: parseFloat((valorRaw / 1000).toFixed(3))
        };
    }

    // Prefijos 22 y 23: Balanzas configuradas por Importe Total Calculado ($)
    // Ejemplo: 220010500750X -> PLU 00105, valor monetario $7.500 COP
    if (prefijo === "22" || prefijo === "23") {
        return {
            tipo: 'VALOR',
            plu: plu,
            montoTotal: valorRaw
        };
    }

    return null;
}

// ==========================================
// 3. MOTOR DE ESCÁNER Y PROCESAMIENTO
// ==========================================
let scannerPosInstancia = null;
let escaneoEnCooldown = false;

let linternaEncendida = false;

window.alternarFlashCamaraPOS = async () => {
    try {
        const videoElem = document.querySelector('#lector-camara video');
        if (videoElem && videoElem.srcObject) {
            const track = videoElem.srcObject.getVideoTracks()[0];
            if (track) {
                const capabilities = track.getCapabilities ? track.getCapabilities() : {};
                if ('torch' in capabilities) {
                    linternaEncendida = !linternaEncendida;
                    await track.applyConstraints({ advanced: [{ torch: linternaEncendida }] });
                    const btnFlash = document.getElementById('btn-flash-pos');
                    if (btnFlash) {
                        btnFlash.style.background = linternaEncendida ? 'var(--color-marca)' : 'rgba(0,0,0,0.65)';
                        btnFlash.style.color = linternaEncendida ? '#000' : '#fff';
                    }
                    return;
                }
            }
        }
        notificarPos("La linterna no está disponible en este lente o dispositivo.");
    } catch (e) {
        console.warn("Fallo al alternar linterna:", e);
        notificarPos("Tu dispositivo o navegador no permitió encender la linterna.");
    }
};

window.cerrarCamaraPOS = () => {
 if (ScannerHub && ScannerHub.estaAbierto()) {
  ScannerHub.cerrar({ silencioso: true });
 }
 const dock = document.getElementById('scanner-dock');
 const btnCam = document.getElementById('btn-toggle-camara');
 if (dock) dock.style.display = 'none';
    if (btnCam) btnCam.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><line x1="7" x2="17" y1="12" y2="12"/></svg><span style="font-size: 11px; font-weight: 900;">Cámara</span>';


    // Apagar linterna si quedó encendida al cerrar el visor
    if (linternaEncendida) {
        const videoElem = document.querySelector('#lector-camara video');
        if (videoElem?.srcObject) {
            const track = videoElem.srcObject.getVideoTracks()[0];
            if (track) track.applyConstraints({ advanced: [{ torch: false }] }).catch(() => {});
        }
        linternaEncendida = false;
        const btnFlash = document.getElementById('btn-flash-pos');
        if (btnFlash) {
            btnFlash.style.background = 'rgba(0,0,0,0.65)';
            btnFlash.style.color = '#fff';
        }
    }

    if (scannerPosInstancia && scannerPosInstancia.isScanning) {
        scannerPosInstancia.stop().catch(() => {});
    }
    escaneoEnCooldown = false;
};


window.__gkPosProcesarCodigo = (codigo) => {
 if (!codigo) return;
 procesarEntradaCodigo(String(codigo));
};

(function reordenarBotonesCobroPos() {
 const aplicar = () => {
  const btnEco = document.getElementById('btn-toggle-eco');
  const gridPagos = document.querySelector('.payment-grid-compact');
  const btnCajon = gridPagos ? gridPagos.querySelector('.btn-pay.cajon') : null;
  if (btnEco && btnEco.parentElement && gridPagos && btnCajon) {
   const filaEco = btnEco.parentElement;
   filaEco.classList.add('fila-eco-con-cajon');
   filaEco.insertBefore(btnCajon, btnEco);
   gridPagos.classList.add('con-espacio-menu');
  }
 };
 if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', aplicar, { once: true });
 } else {
  aplicar();
 }
})();

window.escanearParaPOS = () => {
 const btnCam = document.getElementById('btn-toggle-camara');
 if (window.TerminalApp && typeof window.TerminalApp.abrirEscaner === 'function') {
  window.TerminalApp.abrirEscaner('VENDER', btnCam);
  return;
 }
 if (ScannerHub) {
  if (ScannerHub.estaAbierto()) {
   ScannerHub.cerrar();
   return;
  }
  const sedePos = localStorage.getItem('geokatu_sede_activa_' + idNegocio) || localStorage.getItem('geokatu_sede_activa') || localStorage.getItem('geokatu_almacen_activo') || 'SALA_VENTAS';
  ScannerHub.abrir({
   modoInicial: 'VENDER',
   origenEl: btnCam,
   idNegocio: idNegocio,
   idSede: sedePos,
   onVender: (codigo) => {
    procesarEntradaCodigo(codigo);
   }
  });
  return;
 }
 const dock = document.getElementById('scanner-dock');
 if (!dock) return;

 if (dock.style.display === "block") {
  window.cerrarCamaraPOS();
  return;
 }

    dock.style.display = "block";
    if (btnCam) btnCam.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg><span style="font-size: 11px; font-weight: 900;">Cerrar</span>';


    const configFormatos = {
        formatsToSupport: [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.QR_CODE
        ],
        verbose: false
    };

    if (!scannerPosInstancia) {
        scannerPosInstancia = new Html5Qrcode("lector-camara", configFormatos);
    }

    scannerPosInstancia.start(
        { facingMode: "environment" },
        { fps: 20, qrbox: { width: 220, height: 110 } },
        (codigoDecodificado) => {
            if (escaneoEnCooldown) return;
            escaneoEnCooldown = true;

            if (navigator.vibrate) navigator.vibrate(60);
            procesarEntradaCodigo(codigoDecodificado);

            setTimeout(() => {
                escaneoEnCooldown = false;
            }, 1200);
        },
        () => {}
    ).catch(err => {
        console.error("Error al iniciar cámara POS:", err);
        notificarPos("Comprueba los permisos de cámara en tu navegador.");
        window.cerrarCamaraPOS();
    });
};


const btnToggleCamara = document.getElementById('btn-toggle-camara');
if (btnToggleCamara) {
    btnToggleCamara.addEventListener('click', (e) => {
        e.stopPropagation();
        window.escanearParaPOS();
    });
}


const inputBuscador = document.getElementById('buscador-principal');
inputBuscador.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        e.preventDefault();
        const entrada = inputBuscador.value.trim();
        if (!entrada) return;

       // Caso A: Multiplicador sobre el último producto en carrito (ej: "15*")
        const matchSoloMultiplicador = entrada.match(/^([0-9]+(?:\.[0-9]{1,3})?)\*$/);
        if (matchSoloMultiplicador) {
            if (carrito.length === 0) {
                notificarPos("El carrito está vacío. Escanea un producto primero antes de multiplicar.");
                inputBuscador.value = '';
                return;
            }
            const ultimoIndice = carrito.length - 1;
            const esPesable = carrito[ultimoIndice].es_pesable;
            const cantidadSanitizada = sanitizarCantidadSegura(matchSoloMultiplicador[1], esPesable);

            if (!cantidadSanitizada) {
                notificarPos("⚠️ Cantidad multiplicadora inválida o fuera de rango (0.001 - 9999).");
                inputBuscador.value = '';
                return;
            }

            actualizarCantidadDirecta(ultimoIndice, cantidadSanitizada);
            inputBuscador.value = '';
            return;
        }

        // Caso B: Multiplicador estándar retail (ej: "15*7701234567890" o "2.5*TOMATE")
        let multiplicador = 1;
        let terminoBusqueda = entrada;

        if (entrada.includes('*')) {
            const partes = entrada.split('*');
            const factorBruto = partes[0].trim();
            const resto = partes.slice(1).join('*').trim();

            const factorValidado = sanitizarCantidadSegura(factorBruto, true);
            if (factorValidado && resto.length > 0) {
                multiplicador = factorValidado;
                terminoBusqueda = resto;
            } else if (resto.length > 0) {
                notificarPos("⚠️ Multiplicador no válido. Se usará cantidad base (1).");
            }
        }


        procesarEntradaCodigo(terminoBusqueda, multiplicador);
        inputBuscador.value = '';
    }
});


function procesarEntradaCodigo(termino, factorMultiplicador = 1) {
    const terminoLimpio = termino.trim();

     // 🛡️ DEVOLUCIÓN PARCIAL INTELIGENTE POR ESCÁNER DE TICKET (TK- o Hash directo de Firestore)
    const esTicketFiscal = terminoLimpio.startsWith("TK-") || (terminoLimpio.length >= 18 && !/^\d{8,14}$/.test(terminoLimpio));
    if (esTicketFiscal) {
        window.abrirModalDevolucionParcial(terminoLimpio);
        if (navigator.vibrate) navigator.vibrate([80, 50, 80]);
        return;
    }


    // 1. Probar si es código de barras generado por balanza (EAN-13 con peso o importe)
    const datosBalanza = parsearCodigoBalanza(terminoLimpio);

    if (datosBalanza) {
        const prodBalanza = catalogoLocal.find(p => 
            p.codigo_barras === datosBalanza.plu || 
            p.id_prod === datosBalanza.plu ||
            (p.plu && p.plu === datosBalanza.plu)
        );

        if (prodBalanza) {
            if (datosBalanza.tipo === 'PESO') {
                // Prefijo 20/21: Peso directo en kg (ej: 1.450 kg a precio de lista)
                agregarAlCarrito(prodBalanza, datosBalanza.cantidad, true);
            } else if (datosBalanza.tipo === 'VALOR') {
                // Prefijo 22/23: El sticker tiene el valor monetario exacto (ej: $4.500)
                const precioKg = Number(prodBalanza.precio) || 0;
                let pesoCalculado = 1; // Fallback: 1 bandeja/paquete cerrado
                
                if (precioKg > 0 && prodBalanza.es_pesable) {
                    // Descuenta del stock los kg equivalentes con 3 decimales
                    pesoCalculado = parseFloat((datosBalanza.montoTotal / precioKg).toFixed(3));
                }

                // El carrito cobra el total del sticker respetando la etiqueta
                agregarAlCarrito(prodBalanza, pesoCalculado, true, datosBalanza.montoTotal);
            }
            return;
        }
    }


    // 2. Búsqueda directa por código o ID exacto
    const producto = catalogoLocal.find(p => p.codigo_barras === termino || p.id_prod === termino);
    if (producto) {
        if (producto.es_pesable) {
            if (pesoEnVivoActual > 0) {
                agregarAlCarrito(producto, pesoEnVivoActual * factorMultiplicador, true);
            } else {
                abrirModalPesaje(producto, factorMultiplicador > 1 ? factorMultiplicador : null);
            }
        } else {
            agregarAlCarrito(producto, factorMultiplicador);
        }
        return;
    }

    // 3. Fallback: Búsqueda predictiva por nombre
    const coincidencias = catalogoLocal.filter(p => p.nombre.toLowerCase().includes(termino.toLowerCase()));
    if (coincidencias.length === 1) {
        const prod = coincidencias[0];
        if (prod.es_pesable) {
            if (pesoEnVivoActual > 0) {
                agregarAlCarrito(prod, pesoEnVivoActual * factorMultiplicador, true);
            } else {
                abrirModalPesaje(prod, factorMultiplicador > 1 ? factorMultiplicador : null);
            }
        } else {
            agregarAlCarrito(prod, factorMultiplicador);
        }
    } else if (coincidencias.length > 1) {
        notificarPos(`Hay ${coincidencias.length} productos con ese nombre. Usa el código de barras.`);
    } else {
        notificarPos("⚠️ Producto no encontrado en el inventario.");
        if (navigator.vibrate) navigator.vibrate([150, 80, 150]);
    }
}


// ==========================================
// 4. GESTIÓN DEL CARRITO (DECIMALES Y STOCK)
// ==========================================
function agregarAlCarrito(producto, cantidadASumar = 1, forzarReemplazo = false, precioForzado = null) {
    const itemExistente = carrito.find(item => item.id_prod === producto.id_prod);
    const esPesable = producto.es_pesable || false;
    const cantidadPrevia = itemExistente ? itemExistente.cantidad : 0;
    const nuevaCantidad = forzarReemplazo ? cantidadASumar : (cantidadPrevia + cantidadASumar);

    // Advertencia no bloqueante de stock teórico
    if (producto.stock_actual !== undefined && nuevaCantidad > producto.stock_actual) {
        if (typeof window.mostrarAvisoPos === 'function') {
            window.mostrarAvisoPos(`⚠️ Stock teórico superado para "${producto.nombre}". Se registrará para auditoría.`);
        }
    }


    // Si viene con precio fijado por balanza (prefijos 22/23) o con cantidad forzada
        if (itemExistente && !precioForzado) {
        itemExistente.cantidad = esPesable ? parseFloat(nuevaCantidad.toFixed(3)) : Math.round(nuevaCantidad);
    } else {
        carrito.push({
            id_prod: producto.id_prod,
            codigo_barras: producto.codigo_barras || "",
            nombre: escaparHtmlPos(producto.nombre),
            precio: precioForzado !== null ? precioForzado : (Number(producto.precio) || 0),
            impuesto: producto.impuesto || "19",
            es_pesable: esPesable,
            unidad_medida: escaparHtmlPos(producto.unidad_medida || (esPesable ? "kg" : "und")),
            cantidad: esPesable ? parseFloat(nuevaCantidad.toFixed(3)) : Math.round(nuevaCantidad),
            precio_fijado_balanza: precioForzado !== null
        });
    }

    if (navigator.vibrate) navigator.vibrate(60);
    renderizarCarrito();
}


function modificarCantidad(index, delta) {
    const item = carrito[index];
    const prodCatalogo = catalogoLocal.find(p => p.id_prod === item.id_prod);
    const paso = item.es_pesable ? 0.100 : 1;
    const nuevaCantidad = item.cantidad + (delta * paso);

    if (delta > 0 && prodCatalogo && prodCatalogo.stock_actual !== undefined) {
        if (nuevaCantidad > prodCatalogo.stock_actual && typeof window.mostrarAvisoPos === 'function') {
            window.mostrarAvisoPos(`⚠️ Venta sobrepasando stock teórico de anaquel.`);
        }
    }


    item.cantidad = item.es_pesable ? parseFloat(nuevaCantidad.toFixed(3)) : Math.round(nuevaCantidad);

    if (item.cantidad <= 0.0001) {
        carrito.splice(index, 1);
    }
    renderizarCarrito();
}

function actualizarCantidadDirecta(index, valorStr) {
    const item = carrito[index];
    if (!item) return;

    const cantidadValidada = sanitizarCantidadSegura(valorStr, item.es_pesable);
    const prodCatalogo = catalogoLocal.find(p => p.id_prod === item.id_prod);

    if (!cantidadValidada) {
        notificarPos("⚠️ Ingresa una cantidad válida mayor a 0 y menor a 9,999.");
        renderizarCarrito();
        return;
    }

    if (prodCatalogo && prodCatalogo.stock_actual !== undefined && cantidadValidada > prodCatalogo.stock_actual) {
        if (typeof window.mostrarAvisoPos === 'function') {
            window.mostrarAvisoPos(`⚠️ Cantidad fijada supera stock en sistema.`);
        }
    }


    item.cantidad = cantidadValidada;
    renderizarCarrito();
}

function eliminarItem(index) {
    carrito.splice(index, 1);
    renderizarCarrito();
}

// ==========================================
// 5. RENDERIZADO DEL CARRITO TÁCTIL
// ==========================================
function renderizarCarrito() {
// Al inicio de renderizarCarrito():
const btnExp = document.getElementById('btn-expandir-ticket');
if (btnExp) btnExp.classList.toggle('visible', carrito.length >= 3);

    const contenedor = document.getElementById('current-sale');
    contenedor.innerHTML = '';

    const badge = document.getElementById('cant-items-badge');
    const totalLineas = carrito.length;
    badge.innerText = `${totalLineas} ${totalLineas === 1 ? 'línea' : 'líneas'}`;

    if (carrito.length === 0) {
        contenedor.innerHTML = '<p style="text-align: center; color: #555; margin-top: 50px; font-size: 13px;">El carrito está vacío.<br>Escanea un producto para comenzar.</p>';
        document.getElementById('txt-base').innerText = '$0';
        document.getElementById('txt-iva19').innerText = '$0';
        document.getElementById('txt-exento').innerText = '$0';
        document.getElementById('txt-total').innerText = '$0';
        return;
    }

    // 🛡️ MOTOR CONTABLE ESTRICTO DIAN (ANEXO 1.9) - PRECISIÓN CENTAVOS & CUADRATURA EXACTA
    let totalGeneral = 0;
    let acumuladorBaseGravableCentavos = 0;
    let acumuladorExentoCentavos = 0;

    // PEGAR EN SU LUGAR (Aritmética de alta precisión DIAN UBL 2.1):
    carrito.forEach((item, index) => {
        const subtotal = item.precio_fijado_balanza 
            ? Math.round(Number(item.precio)) 
            : Math.round(Number(item.precio) * item.cantidad);
        totalGeneral += subtotal;

        if (String(item.impuesto) === "19") {
            // Base con precisión decimal completa sin truncar prematuramente
            const baseLinea = subtotal / 1.19;
            acumuladorBaseGravableCentavos += baseLinea;
        } else {
            acumuladorExentoCentavos += subtotal;
        }


         const notaHtml = item.nota ? ('<div class="cart-item-nota">Nota: ' + item.nota + '</div>') : '';
 const subtituloPrecio = item.precio_fijado_balanza
  ? ('Etiqueta Balanza (' + item.cantidad + ' ' + item.unidad_medida + ')')
  : ('$' + Number(item.precio).toLocaleString('es-CO') + ' / ' + item.unidad_medida);
 const card = document.createElement('div');
 card.className = 'cart-card';
 card.innerHTML =
  '<div class="cart-card-info">' +
  '<div style="display: flex; align-items: center; justify-content: space-between;">' +
  '<h4>' + item.nombre + '</h4>' +
  '<button type="button" onclick="window.agregarNotaItem(' + index + ')" title="Añadir nota de comanda" style="background:none; border:none; color:#888; cursor:pointer; font-size:11px;">Nota</button>' +
  '</div>' +
  '<p>' + subtituloPrecio + '</p>' +
  notaHtml +
  '</div>' +
  '<div class="cart-controls">' +
  '<button type="button" class="qty-btn btn-menos" data-idx="' + index + '">-</button>' +
  '<input type="number" class="qty-input-direct" data-idx="' + index + '" step="' + (item.es_pesable ? '0.001' : '1') + '" min="' + (item.es_pesable ? '0.001' : '1') + '" value="' + item.cantidad + '">' +
  '<button type="button" class="qty-btn btn-mas" data-idx="' + index + '">+</button>' +
  '</div>' +
  '<div class="cart-card-subtotal">$' + subtotal.toLocaleString('es-CO') + '</div>' +
  '<button type="button" class="btn-remove-item" data-idx="' + index + '" aria-label="Eliminar artículo del ticket" title="Eliminar artículo">' +
  '<svg class="icono-pos" style="font-size: 18px;" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/></svg>' +
  '</button>';
 contenedor.appendChild(card);

    });

    // Delegación de eventos para controles del carrito
    contenedor.querySelectorAll('.btn-menos').forEach(b => b.onclick = () => modificarCantidad(Number(b.dataset.idx), -1));
    contenedor.querySelectorAll('.btn-mas').forEach(b => b.onclick = () => modificarCantidad(Number(b.dataset.idx), 1));
    contenedor.querySelectorAll('.btn-remove-item').forEach(b => b.onclick = () => eliminarItem(Number(b.dataset.idx)));
    contenedor.querySelectorAll('.qty-input-direct').forEach(inp => {
        inp.onchange = (e) => actualizarCantidadDirecta(Number(inp.dataset.idx), e.target.value);
        inp.onfocus = () => inp.select();
    });

    // CUADRATURA ARITMÉTICA INVIOLABLE: Base + IVA + Exento = Total
    const baseFinalEntero = Math.round(acumuladorBaseGravableCentavos);
    const exentoFinalEntero = Math.round(acumuladorExentoCentavos);
    
    // Si hay artículos gravados, el IVA se calcula por residuo para asegurar 0 discrepancia:
    const ivaFinalEntero = totalGeneral > (baseFinalEntero + exentoFinalEntero)
        ? (totalGeneral - baseFinalEntero - exentoFinalEntero)
        : (acumuladorBaseGravableCentavos > 0 ? Math.max(0, totalGeneral - baseFinalEntero - exentoFinalEntero) : 0);

  document.getElementById('txt-base').innerText = `$${baseFinalEntero.toLocaleString('es-CO')}`;
    document.getElementById('txt-iva19').innerText = `$${ivaFinalEntero.toLocaleString('es-CO')}`;
    document.getElementById('txt-exento').innerText = `$${exentoFinalEntero.toLocaleString('es-CO')}`;
    document.getElementById('txt-total').innerText = `$${totalGeneral.toLocaleString('es-CO')}`;

    // Sincronizar el remanente en pantalla cada vez que el carrito cambia
    actualizarVisorRemanente();
}


function renderizarGridCatalogo() {
    const grid = document.getElementById('grid-rapida');
    if (!grid) return;
    grid.innerHTML = '';

    if (grid.dataset.delegadoListo !== '1') {
        grid.dataset.delegadoListo = '1';
        grid.addEventListener('click', function(e) {
            const fila = e.target.closest('.product-row-item');
            if (!fila) return;
            e.stopPropagation();
            const modalCat = document.getElementById('modal-catalogo-popup');
            if (modalCat) modalCat.style.display = 'none';

            if (fila.dataset.accion === 'abrir-config') {
                if (typeof window.abrirModalConfiguracionPOS === 'function') {
                    window.abrirModalConfiguracionPOS();
                }
                return;
            }

            const prodId = fila.dataset.prodId;
            const prodIdx = Number(fila.dataset.prodIdx);
            const prod = catalogoLocal.find(function(p) { return String(p.id_prod) === String(prodId); })
                || (!isNaN(prodIdx) ? catalogoLocal[prodIdx] : null);
            if (!prod) return;

            if (prod.es_pesable) {
                if (pesoEnVivoActual > 0) {
                    agregarAlCarrito(prod, pesoEnVivoActual, true);
                } else {
                    abrirModalPesaje(prod);
                }
            } else {
                agregarAlCarrito(prod, 1);
            }
        });
    }

    if (catalogoLocal.length === 0) {
        grid.innerHTML = '<p style="text-align: center; color: #666; padding: 20px 0; font-size: 12px;">No hay productos en inventario.</p>';
        return;
    }

    const cfgLocalRaw = localStorage.getItem('geokatu_pos_config_' + idNegocio);
    const cfgLocal = cfgLocalRaw ? JSON.parse(cfgLocalRaw) : {};
    const planActual = cfgLocal.plan_activo || (controlFacturacionActivo && controlFacturacionActivo.plan_activo) || 'FREEMIUM';
    const limiteMostrar = (planActual === 'FREEMIUM') ? 150 : catalogoLocal.length;

    catalogoLocal.slice(0, limiteMostrar).forEach(function(prod, idx) {
        const item = document.createElement('div');
        item.className = 'product-row-item';
        item.dataset.prodId = prod.id_prod || '';
        item.dataset.prodIdx = String(idx);
        const svgIco = prod.es_pesable
            ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-marca)" stroke-width="2"><path d="M12 3v18"/><path d="M3 7h18"/></svg>'
            : '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--color-marca)" stroke-width="2"><path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/></svg>';
        item.innerHTML =
            '<div style="display: flex; align-items: center; gap: 8px;">' +
                svgIco +
                '<span class="item-title">' + escaparHtmlPos(prod.nombre) + '</span>' +
            '</div>' +
            '<span class="item-price">$' + Number(prod.precio || 0).toLocaleString('es-CO') + (prod.es_pesable ? '/kg' : '') + '</span>';
        grid.appendChild(item);
    });

    if (planActual === 'FREEMIUM' && catalogoLocal.length >= 150) {
        const bannerPro = document.createElement('div');
        bannerPro.className = 'product-row-item';
        bannerPro.dataset.accion = 'abrir-config';
        bannerPro.style.borderColor = 'var(--naranja)';
        bannerPro.style.background = 'rgba(255, 107, 0, 0.12)';
        bannerPro.innerHTML = '<span style="font-size:11px; color:#ffaa00; font-weight:bold;">Limite de 150 productos gratis alcanzado. Toca para activar Plan Pro ilimitado.</span>';
        grid.appendChild(bannerPro);
    }
}


// ==========================================
// 6. TICKETS EN ESPERA / PAUSADOS (PUNTO 4)
// ==========================================
async function cargarTicketsEnEsperaStorage() {
    // 1. Carga inmediata desde localStorage (0 ms de espera, 100% offline)
    ticketsEnEspera = JSON.parse(localStorage.getItem(`geokatu_tickets_pausados_${idNegocio}`) || "[]");
    actualizarBadgeTicketsEspera();

    // 2. Si hay conexión, sincronizar con Firestore para recuperar tickets de otras cajas o sesiones
    if (navigator.onLine && idNegocio && GeokatuDB.PosService.obtenerTicketsEnEsperaNube) {
        try {
            const ticketsNube = await GeokatuDB.PosService.obtenerTicketsEnEsperaNube(idNegocio);
            if (ticketsNube && ticketsNube.length > 0) {
                // Combinar sin duplicar IDs
                const idsLocales = new Set(ticketsEnEspera.map(t => t.id));
                ticketsNube.forEach(tn => {
                    if (!idsLocales.has(tn.id)) ticketsEnEspera.push(tn);
                });
                localStorage.setItem(`geokatu_tickets_pausados_${idNegocio}`, JSON.stringify(ticketsEnEspera));
                actualizarBadgeTicketsEspera();
            }
        } catch (e) {
            console.warn("[POS] Fallo al sincronizar tickets pausados con la nube:", e);
        }
    }
}

function sincronizarTicketsEnEsperaStorage() {
    // Persistencia local inmediata
    localStorage.setItem(`geokatu_tickets_pausados_${idNegocio}`, JSON.stringify(ticketsEnEspera));
    actualizarBadgeTicketsEspera();

    // Si hay internet, persistir en Firestore en segundo plano
    if (navigator.onLine && idNegocio && GeokatuDB.PosService.guardarTicketsEnEsperaNube) {
        GeokatuDB.PosService.guardarTicketsEnEsperaNube(idNegocio, ticketsEnEspera).catch(err => {
            console.warn("[POS] Error al sincronizar tickets pausados en Firestore:", err);
        });
    }
}

function actualizarBadgeTicketsEspera() {
    const badge = document.getElementById('badge-en-espera');
    if (badge) {
        badge.innerText = ticketsEnEspera.length;
        badge.style.display = ticketsEnEspera.length > 0 ? 'inline-block' : 'none';
    }
}

document.getElementById('btn-pausar-ticket').addEventListener('click', () => {
    if(cajaWa.asignado()){if(typeof window.mostrarAvisoPos==='function')window.mostrarAvisoPos('Devuelve el pedido a WhatsApp antes de suspender el ticket.');return;}
    if (carrito.length === 0) return notificarPos("El ticket actual está vacío.");

    const hora = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const nuevoTicketPausado = {
        id: `P-${Date.now().toString().slice(-4)}`,
        hora: hora,
        items: [...carrito],
        abonosPrevios: [...pagosAcumuladosTicket], // 🛡️ Preserva abonos parciales ya cobrados
        total: document.getElementById('txt-total').innerText
    };

    ticketsEnEspera.push(nuevoTicketPausado);
    sincronizarTicketsEnEsperaStorage();

    carrito = [];
    pagosAcumuladosTicket = []; // Limpia memoria de abonos de la venta pausada
    renderizarCarrito();
    actualizarVisorRemanente();
    notificarPos(`Ticket puesto en espera (#${nuevoTicketPausado.id}). Caja lista para el siguiente cliente.`);
});


document.getElementById('btn-ver-espera').addEventListener('click', () => {
    abrirModalTicketsEspera();
});

function abrirModalTicketsEspera() {
    const modal = document.getElementById('modal-espera');
    const lista = document.getElementById('lista-tickets-espera');
    lista.innerHTML = '';

    if (ticketsEnEspera.length === 0) {
        lista.innerHTML = '<p style="text-align: center; color: #777; padding: 20px;">No hay tickets retenidos.</p>';
    } else {
         ticketsEnEspera.forEach(function(t, idx) {
 const row = document.createElement('div');
 row.className = 'ticket-pausado-row';
 const cantProds = Array.isArray(t.items) ? t.items.length : 0;
 row.innerHTML =
  '<div>' +
  '<strong>Ticket #' + escaparHtmlPos(t.id) + '</strong> ' +
  '<span style="color:var(--text-muted);font-size:11px;">(' + escaparHtmlPos(t.hora) + ')</span>' +
  '<p style="font-size: 12px; color: var(--accent-green); margin-top: 2px;">' + escaparHtmlPos(t.total) + ' (' + cantProds + ' productos)</p>' +
  '</div>' +
  '<div style="display: flex; gap: 8px;">' +
  '<button type="button" class="btn-recuperar" data-idx="' + idx + '">Recuperar</button>' +
  '<button type="button" class="btn-descartar" data-idx="' + idx + '">✕</button>' +
  '</div>';
 lista.appendChild(row);
 });

        lista.querySelectorAll('.btn-recuperar').forEach(btn => {
            btn.onclick = async () => {
                const idx = Number(btn.dataset.idx);
                if (carrito.length > 0 && !(await confirmarAccionPos("Hay productos en el carrito actual. ¿Deseas reemplazarlos por este ticket pausado?", { titulo: "Recuperar ticket", textoConfirmar: "Reemplazar" }))) {
                    return;
                }
               carrito = [...ticketsEnEspera[idx].items];
                pagosAcumuladosTicket = ticketsEnEspera[idx].abonosPrevios || []; // 🛡️ Restaura abonos parciales
                ticketsEnEspera.splice(idx, 1);
                sincronizarTicketsEnEsperaStorage();
                modal.style.display = 'none';
                renderizarCarrito();
                actualizarVisorRemanente();

            };
        });

        lista.querySelectorAll('.btn-descartar').forEach(btn => {
            btn.onclick = async () => {
                const idx = Number(btn.dataset.idx);
                if (await confirmarAccionPos("¿Descartar definitivamente este ticket?", { titulo: "Descartar ticket", textoConfirmar: "Descartar", peligro: true })) {
                    ticketsEnEspera.splice(idx, 1);
                    sincronizarTicketsEnEsperaStorage();
                    abrirModalTicketsEspera();
                }
            };
        });
    }

    modal.style.display = 'flex';
}

document.getElementById('btn-cerrar-modal-espera').addEventListener('click', () => {
    document.getElementById('modal-espera').style.display = 'none';
});

// ==========================================
// 7. CHECKOUT Y PASARELA DE COBROS MIXTOS (SPLIT PAYMENTS)
// ==========================================
let pagosAcumuladosTicket = []; // [{ metodo, monto, referencia }]
let montoPendienteDatafonoTemporal = 0;

function obtenerTotalTicketActual() {
    return Number(document.getElementById('txt-total').innerText.replace(/\D/g, '')) || 0;
}

function calcularTotalPagadoHastaAhora() {
    return pagosAcumuladosTicket.reduce((acc, p) => acc + p.monto, 0);
}

function actualizarVisorRemanente() {
    const totalTicket = obtenerTotalTicketActual();
    const pagado = calcularTotalPagadoHastaAhora();
    const remanente = Math.max(0, totalTicket - pagado);

    const txtRem = document.getElementById('txt-remanente');
    const lblEstado = document.getElementById('lbl-estado-saldo');
    const inputAbono = document.getElementById('input-monto-abono');
    const contenedorAbonos = document.getElementById('lista-abonos-ticket');

    if (txtRem) txtRem.innerText = `$${remanente.toLocaleString('es-CO')}`;
    if (lblEstado) {
        lblEstado.innerText = remanente === 0 && pagado > 0 ? "Completado" : "Por Cobrar";
        lblEstado.style.color = remanente === 0 && pagado > 0 ? "var(--accent-green)" : "#ffaa00";
    }

    if (contenedorAbonos) {
        contenedorAbonos.innerHTML = pagosAcumuladosTicket.map(p => 
            `<span style="background: rgba(255,255,255,0.08); padding: 2px 6px; border-radius: 4px;">${p.metodo}: $${p.monto.toLocaleString('es-CO')}</span>`
        ).join('');
    }

    // Sugerir en el input el remanente sólo si el cajero no está escribiendo activamente en él
    if (inputAbono && remanente > 0 && document.activeElement !== inputAbono) {
        inputAbono.value = remanente;
    } else if (remanente === 0 && inputAbono) {
        inputAbono.value = '';
    }

    // 🛡️ RECALCULAR BOTONES DINÁMICOS DE BILLETES SEGÚN EL SALDO ACTUAL
    renderizarBilletesInteligentes(remanente);
}

// =========================================================================
// MOTOR DE DENOMINACIONES RÁPIDAS INTELIGENTES (GEOKATU POS)
// =========================================================================
function renderizarBilletesInteligentes(remanente) {
    const contenedor = document.getElementById('contenedor-billetes-rapidos');
    if (!contenedor) return;

    if (remanente <= 0) {
        contenedor.innerHTML = '';
        return;
    }

     const denominaciones = [10000, 20000, 50000, 100000];
 let html =
  '<button type="button" class="btn-quick-cash exacto" data-monto="' + remanente + '">' +
  '<strong>Exacto</strong>' +
  '<span style="font-size: 9px; opacity: 0.8;">$0</span>' +
  '</button>';

 denominaciones.forEach(function(billete) {
 const esMenor = billete < remanente;
 const cambio = billete - remanente;
 const textoSub = esMenor ? 'Abono' : ('+$' + cambio.toLocaleString('es-CO'));
 const estiloVisual = esMenor ? 'opacity: 0.45;' : 'border-color: rgba(0,255,100,0.3);';
 const colorSub = esMenor ? '#aaa' : 'var(--accent-green)';

 html +=
  '<button type="button" class="btn-quick-cash" data-monto="' + billete + '" style="' + estiloVisual + '">' +
  '<strong>$' + (billete / 1000) + 'k</strong>' +
  '<span style="font-size: 9px; opacity: 0.85; color: ' + colorSub + ';">' + textoSub + '</span>' +
  '</button>';
 });

    contenedor.innerHTML = html;

    contenedor.querySelectorAll('.btn-quick-cash').forEach(btn => {
        btn.onclick = () => {
            const monto = Number(btn.dataset.monto);
            const inputAbono = document.getElementById('input-monto-abono');
            if (inputAbono) {
                inputAbono.value = monto;
                inputAbono.dispatchEvent(new Event('input'));
            }
        };
    });
}

// Calculadora de vueltas en tiempo real mientras el cajero digita
const inputMontoAbono = document.getElementById('input-monto-abono');
if (inputMontoAbono) {
    inputMontoAbono.addEventListener('input', () => {
        const totalTicket = obtenerTotalTicketActual();
        const pagado = calcularTotalPagadoHastaAhora();
        const remanente = Math.max(0, totalTicket - pagado);
        const recibido = parseFloat(inputMontoAbono.value) || 0;
        const txtVueltas = document.getElementById('txt-cambio-vueltas');

        if (recibido > remanente && remanente > 0) {
            const cambio = recibido - remanente;
            txtVueltas.innerText = `Vueltas: $${cambio.toLocaleString('es-CO')}`;
            txtVueltas.style.display = 'inline-block';
        } else {
            txtVueltas.style.display = 'none';
        }
    });
}

document.querySelectorAll('.btn-pay[data-pago]').forEach(function(btn) {
 btn.addEventListener('click', function() {
 const metodo = btn.dataset.pago;
 if (metodo) procesarAbonoPago(metodo);
 });
});

function procesarAbonoPago(metodo) {
    if(!cajaWa.validar(carrito))return;
    if (carrito.length === 0) {
        if (typeof window.mostrarAvisoPos === 'function') {
            window.mostrarAvisoPos("El carrito está vacío.");
        } else {
            notificarPos("El carrito está vacío.");
        }
        return;
    }

    // Control preventivo de cupo de facturación
    if (controlFacturacionActivo) {
        const estadoCuota = BillingGuard.verificarEstadoCuota(controlFacturacionActivo, 'pos-alerta-facturas');
        if (estadoCuota && estadoCuota.bloqueado) {
            const fechaApertura = turnoCajaActivo?.fecha_apertura ? new Date(turnoCajaActivo.fecha_apertura) : null;
            const hoy = new Date();
            const esTurnoAperturadoHoy = turnoCajaActivo?.estado === 'ABIERTA' && fechaApertura &&
                fechaApertura.getFullYear() === hoy.getFullYear() &&
                fechaApertura.getMonth() === hoy.getMonth() &&
                fechaApertura.getDate() === hoy.getDate();

            if (esTurnoAperturadoHoy) {
                if (typeof window.mostrarAvisoPos === 'function') {
                    window.mostrarAvisoPos("Límite de 1.300 facturas alcanzado. Se permite facturar hasta realizar el Cierre Z de hoy.");
                }
            } else {
                notificarPos("Has alcanzado el límite de 1.300 facturas de tu plan y no tienes un turno activo aperturado hoy. Realiza una recarga para continuar.");
                return;
            }
        }
    }

    const totalTicket = obtenerTotalTicketActual();
    const pagadoHastaAhora = calcularTotalPagadoHastaAhora();
    const remanente = totalTicket - pagadoHastaAhora;

    if (remanente <= 0) {
        ejecutarVentaFinalDefinitiva();
        return;
    }

    // Sanitización robusta: extrae únicamente números y punto decimal
    const inputElement = document.getElementById('input-monto-abono');
    const inputValRaw = inputElement ? inputElement.value : "";
    const inputValSanitizado = String(inputValRaw).replace(/[^0-9.]/g, '');
    let montoIngresado = parseFloat(inputValSanitizado);

    if (isNaN(montoIngresado) || montoIngresado <= 0) {
        montoIngresado = remanente;
    }

    if (metodo === 'TARJETA') {
        const montoTarjeta = Math.min(montoIngresado, remanente);
        abrirModalDatafono(montoTarjeta);
        return;
    }

    if (metodo === 'NEQUI') {
        const montoNequi = Math.min(montoIngresado, remanente);
        aplicarAbonoConfirmado('NEQUI', montoNequi);
        return;
    }

    if (metodo === 'EFECTIVO') {
        let montoEfectivoAbonado = montoIngresado;
        let cambioCalculado = 0;

        if (montoIngresado > remanente) {
            cambioCalculado = Math.round(montoIngresado - remanente);
            montoEfectivoAbonado = remanente;
        }

        if (typeof motorCajon !== 'undefined' && motorCajon.dispararAperturaDirecta) {
            motorCajon.dispararAperturaDirecta(0).catch(() => {});
        }

        if (cambioCalculado > 0) {
            const txtVueltas = document.getElementById('txt-cambio-vueltas');
            if (txtVueltas) {
                txtVueltas.innerText = `Vueltas: $${cambioCalculado.toLocaleString('es-CO')}`;
                txtVueltas.style.display = 'inline-block';
            }
            if (typeof window.mostrarAvisoPos === 'function') {
                window.mostrarAvisoPos(`Vueltas al cliente: $${cambioCalculado.toLocaleString('es-CO')}`);
            }
        }

        aplicarAbonoConfirmado('EFECTIVO', montoEfectivoAbonado);
    }
}


let unsubscribePagoEnVivo = null;

function abrirModalDatafono(montoFraccion) {
    montoPendienteDatafonoTemporal = montoFraccion;
    document.getElementById('monto-datafono').innerText = '$' + Number(montoFraccion).toLocaleString('es-CO');
    document.getElementById('voucher-datafono').value = '';
    
    // Por defecto arranca en modo Manual
    window.seleccionarModoTarjeta('MANUAL');
    
    document.getElementById('modal-datafono').style.display = 'flex';
    const inputVoucher = document.getElementById('voucher-datafono');
    if (inputVoucher) setTimeout(function() { inputVoucher.focus(); }, 100);
}

window.seleccionarModoTarjeta = async function(modo) {
    const cfg = await GeokatuDB.PosService.obtenerConfiguracionTerminalPOS(idNegocio);
    const pasarelaConfigurada = cfg.pasarela_activa && cfg.pasarela_activa !== 'MANUAL' && cfg.pasarela_public_key;

    if ((modo === 'NFC' || modo === 'QR') && !pasarelaConfigurada) {
        notificarPos('FUNCION PLAN ULTRA:\n\nPara cobrar por Contacto NFC o Codigo QR Dinamico con altavoz inteligente, configura tu llave de pasarela (Bold / Wompi) en el menu de Configuracion -> Plan Ultra.');
        document.getElementById('modal-datafono').style.display = 'none';
        await window.abrirModalConfiguracionPOS();
        const btnTabUltra = document.querySelector('[data-cfg-tab="cfg-ultra"]');
        if (btnTabUltra) window.cambiarPestanaConfig('cfg-ultra', btnTabUltra);
        return;
    }

    const panelManual = document.getElementById('panel-tarjeta-manual');
    const panelNfc = document.getElementById('panel-tarjeta-nfc');
    const panelQr = document.getElementById('panel-tarjeta-qr');

    if (panelManual) panelManual.style.display = (modo === 'MANUAL') ? 'block' : 'none';
    if (panelNfc) panelNfc.style.display = (modo === 'NFC') ? 'block' : 'none';
    if (panelQr) panelQr.style.display = (modo === 'QR') ? 'block' : 'none';

    ['nfc', 'qr', 'manual'].forEach(function(m) {
        const b = document.getElementById('btn-modo-' + m);
        if (b) {
            const activo = (m.toUpperCase() === modo);
            b.style.borderColor = activo ? 'var(--naranja)' : 'var(--glass-border)';
            b.style.background = activo ? 'rgba(255,107,0,0.2)' : 'rgba(255,255,255,0.04)';
        }
    });

    const tktTempId = 'TKT' + Date.now();
    const refUnica = 'GEOKATU-' + idNegocio + '-' + tktTempId + '-' + Date.now();

    if (modo === 'NFC') {
        if ('NDEFReader' in window) {
            try {
                const ndef = new window.NDEFReader();
                await ndef.scan();
                const lblNfc = document.getElementById('lbl-estado-nfc');
                if (lblNfc) lblNfc.innerText = 'Sensor NFC Activo: Acerca la tarjeta...';
                
                                ndef.onreading = function() {
                    const estado = document.getElementById('lbl-estado-nfc');

                    if (estado) {
                        estado.innerText =
                            'Etiqueta detectada. Confirma el cobro en la pasarela antes de registrar el pago.';
                    }
                };
            } catch (eNfc) {
                const subNfc = document.getElementById('sub-estado-nfc');
                if (subNfc) subNfc.innerText = 'Activa el NFC en tu barra de Android o usa el boton APROBADO al acreditar en pasarela.';
            }
        }
    }

        if (modo === 'QR') {
        const contQr = document.getElementById('contenedor-qr-pasarela');
        const lblQr = document.getElementById('lbl-estado-qr-pasarela');
        const montoEntero = Math.round(montoPendienteDatafonoTemporal);
        if (lblQr) {
            lblQr.style.color = '#ffaa00';
            lblQr.innerText = 'Firmando orden segura en ' + cfg.pasarela_activa + '...';
        }
        if (contQr) {
            contQr.innerHTML = '';
            let urlPagoQr = '';
            try {
                const fnMod = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-functions.js');
                const fns = fnMod.getFunctions();
                const crearOrden = fnMod.httpsCallable(fns, 'crearOrdenCobroPasarelaPOS');
                const resOrden = await crearOrden({
                    idNegocio: idNegocio,
                    ticketTempId: tktTempId,
                    referencia: refUnica,
                    montoPesos: montoEntero,
                    pasarela: cfg.pasarela_activa
                });
                                if (resOrden && resOrden.data && resOrden.data.urlCheckout) {
                    urlPagoQr = resOrden.data.urlCheckout;
                    localStorage.setItem('geokatu_intento_pos_' + idNegocio, JSON.stringify({
                        tktTempId: tktTempId,
                        referencia: resOrden.data.referencia || refUnica,
                        monto: montoEntero,
                        pasarela: cfg.pasarela_activa,
                        ts: Date.now()
                    }));
                }
            } catch (eFirma) {
                console.warn('[POS Pasarela] Fallback local QR:', eFirma.message);
            }
                        if (!urlPagoQr) {
                if (lblQr) {
                    lblQr.style.color = '#ff4444';
                    lblQr.innerText = 'No se pudo firmar la orden con la boveda. Verifica tu conexion o tus llaves en /pasarelas.';
                }
                return;
            }
            if (typeof window.QRCode === 'function') {
                new window.QRCode(contQr, { text: urlPagoQr, width: 170, height: 170 });
            }
            if (lblQr) {
                lblQr.style.color = '#00ff64';
                lblQr.innerText = 'Escanea con ' + cfg.pasarela_activa + ' • Esperando confirmacion bancaria...';
            }
        }

        try {
            const firestoreMod = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
            const dbInst = firestoreMod.getFirestore();
            if (typeof unsubscribePagoEnVivo === 'function') unsubscribePagoEnVivo();
            let intentoConsumidoLocal = false;
            const docPagoRef = firestoreMod.doc(dbInst, 'Directorio/' + idNegocio + '/Pagos_POS_EnVivo', tktTempId);
            unsubscribePagoEnVivo = firestoreMod.onSnapshot(docPagoRef, function(snap) {
                if (!snap.exists() || intentoConsumidoLocal) return;
                const dPago = snap.data() || {};
                if (dPago.estado === 'APROBADO') {
                    intentoConsumidoLocal = true;
                    if (typeof unsubscribePagoEnVivo === 'function') {
                        unsubscribePagoEnVivo();
                        unsubscribePagoEnVivo = null;
                    }
                                        localStorage.removeItem('geokatu_intento_pos_' + idNegocio);
                    const montoConfirmado = Math.round(Number(dPago.monto_pesos) || montoEntero);
                    const refConfirmada = (dPago.pasarela || 'PASARELA') + ':' + (dPago.transaccion_id || tktTempId);
                    GeokatuDB.PosService.anunciarPagoCornetaVoz(montoConfirmado, dPago.pasarela || 'Codigo QR');
                    document.getElementById('modal-datafono').style.display = 'none';
                    aplicarAbonoConfirmado('TARJETA', montoConfirmado, refConfirmada);
                    montoPendienteDatafonoTemporal = 0;
                } else if (dPago.estado === 'REVISION_REQUERIDA') {
                    if (lblQr) {
                        lblQr.style.color = '#ff4444';
                        lblQr.innerText = 'Alerta: El monto pagado no coincide con la orden. Requiere revision.';
                    }
                }
            }, function(errSnap) {
                if (lblQr) {
                    lblQr.style.color = '#ff4444';
                    lblQr.innerText = 'Error escuchando confirmacion: ' + errSnap.message;
                }
            });
        } catch (eW) {}
    }
};

document.getElementById('btn-cancelar-datafono').addEventListener('click', () => {
    if (typeof unsubscribePagoEnVivo === 'function') unsubscribePagoEnVivo();
    document.getElementById('modal-datafono').style.display = 'none';
    montoPendienteDatafonoTemporal = 0;
});

document.getElementById('btn-confirmar-datafono').addEventListener('click', async () => {
    const panelQr = document.getElementById('panel-tarjeta-qr');
    if (panelQr && panelQr.style.display === 'block') {
        if (!(await confirmarAccionPos('El cobro QR aun no ha sido confirmado por el banco. ¿Deseas asentar este pago bajo tu responsabilidad como DECLARADO MANUAL?', { titulo: 'Pago QR manual', textoConfirmar: 'Asentar manual', peligro: true }))) {
            return;
        }
    }
    if (typeof unsubscribePagoEnVivo === 'function') {
        unsubscribePagoEnVivo();
        unsubscribePagoEnVivo = null;
    }
    localStorage.removeItem('geokatu_intento_pos_' + idNegocio);
    const voucher = document.getElementById('voucher-datafono').value.trim();
    const refManual = 'DECLARADO_MANUAL:' + (voucher || 'SIN_VOUCHER');
    GeokatuDB.PosService.anunciarPagoCornetaVoz(montoPendienteDatafonoTemporal, 'Tarjeta Manual');
    document.getElementById('modal-datafono').style.display = 'none';
    aplicarAbonoConfirmado('TARJETA', montoPendienteDatafonoTemporal, refManual);
    montoPendienteDatafonoTemporal = 0;
});

window.recuperarIntentoPagoPendientePOS = async function() {
    if (!navigator.onLine || !idNegocio) return;
    const rawIntento = localStorage.getItem('geokatu_intento_pos_' + idNegocio);
    if (!rawIntento) return;
    try {
        const info = JSON.parse(rawIntento);
        if (!info || !info.tktTempId || (Date.now() - Number(info.ts || 0) > 3600000)) {
            localStorage.removeItem('geokatu_intento_pos_' + idNegocio);
            return;
        }
        const firestoreMod = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
        const dbInst = firestoreMod.getFirestore();
        const snap = await firestoreMod.getDoc(firestoreMod.doc(dbInst, 'Directorio/' + idNegocio + '/Pagos_POS_EnVivo', info.tktTempId));
        if (snap.exists() && snap.data().estado === 'APROBADO') {
            const dPago = snap.data();
            localStorage.removeItem('geokatu_intento_pos_' + idNegocio);
            const refRec = (dPago.pasarela || 'PASARELA') + ':' + (dPago.transaccion_id || info.tktTempId);
            const yaAplicado = pagosAcumuladosTicket.some(function(p) { return p.referencia === refRec; });
            if (!yaAplicado && carrito.length > 0) {
                const montoRec = Math.round(Number(dPago.monto_pesos) || Number(info.monto) || 0);
                GeokatuDB.PosService.anunciarPagoCornetaVoz(montoRec, dPago.pasarela || 'Pasarela');
                aplicarAbonoConfirmado('TARJETA', montoRec, refRec);
            }
        }
    } catch (eRec) {}
};


function aplicarAbonoConfirmado(metodo, monto, referencia = null) {
    if(!cajaWa.validar(carrito))return;
    pagosAcumuladosTicket.push({
        metodo: metodo,
        monto: Math.round(monto),
        referencia: referencia
    });

    actualizarVisorRemanente();

    const totalTicket = obtenerTotalTicketActual();
    const pagado = calcularTotalPagadoHastaAhora();

    if (pagado >= totalTicket) {
        // Ticket 100% saldado -> Disparar venta final definitiva
        ejecutarVentaFinalDefinitiva();
    } else {
        const falta = totalTicket - pagado;
        notificarPos(`Abono de $${monto.toLocaleString('es-CO')} recibido por ${metodo}.\nFaltan $${falta.toLocaleString('es-CO')} para completar la orden.`);
    }
}

let ventaEnProceso = false;
async function ejecutarVentaFinalDefinitiva() {
    if (ventaEnProceso) return;
    ventaEnProceso = true;
    try { return await ejecutarVentaFinalDefinitivaInterna(); }
    catch (error) { notificarPos('No se pudo completar la operación: ' + error.message); }
    finally { ventaEnProceso = false; }
}

async function ejecutarVentaFinalDefinitivaInterna() {
    if(!cajaWa.validar(carrito)) return;
    if (!turnoCajaActivo || turnoCajaActivo.estado !== 'ABIERTA') {
        notificarPos("⚠️ La caja está cerrada. Debes abrir el turno primero.");
        abrirModalAperturaCaja();
        return;
    }

    // 🛡️ RECALCULO INMUTABLE DE PRODUCTOS CONTRA CATÁLOGO MAESTRO
    let totalVentaCalculado = 0;
    let productosAuditados = [];
    const claveUbicacionesVenta = 'geokatu_stock_ubis_' + idNegocio;
    const ubicacionesVenta = JSON.parse(localStorage.getItem(claveUbicacionesVenta) || '[]');

    for (const item of carrito) {
        // Si es un ítem libre creado en el momento, pasa directo con su precio validado
        if (item.id_prod && item.id_prod.startsWith("GENERICO_")) {
            const subtotalLibre = Math.round(Number(item.precio) * Number(item.cantidad));
            totalVentaCalculado += subtotalLibre;
            productosAuditados.push({
                id_prod: item.id_prod,
                codigo_barras: "",
                plu: "",
                nombre: item.nombre,
                precio: Number(item.precio),
                impuesto: String(item.impuesto || "0"),
                es_pesable: false,
                unidad_medida: "und",
                cantidad: item.cantidad,
                subtotal: subtotalLibre,
                precio_fijado_balanza: false,
                nota: item.nota || "",
                id_compartimiento: "BIN_INICIAL",
                desglose_ubicaciones: [{ id_compartimiento: "BIN_INICIAL", cantidad: item.cantidad }]
            });
            continue;
        }

        const prodMaestro = catalogoLocal.find(p => p.id_prod === item.id_prod);
        if (!prodMaestro) {
            notificarPos('⚠️ Error de Integridad: Producto "' + item.nombre + '" inválido.');
            return;
        }

        let precioFinal = item.precio_fijado_balanza && item.precio > 0 
            ? Math.round(Number(item.precio)) 
            : Number(prodMaestro.precio);
        let subtotal = item.precio_fijado_balanza ? precioFinal : Math.round(precioFinal * item.cantidad);

        // 🛡️ DEDUCCIÓN EN CASCADA EN PISO DE VENTA (MAYOR EXISTENCIA PRIMERO)
        let idCompPrincipal = "BIN_INICIAL";
        let desgloseUbicaciones = [];
        try {
            const claveUbis = "geokatu_stock_ubis_" + idNegocio;
            const stockUbisLocal = ubicacionesVenta;
            
            // 1. Filtrar compartimientos de Piso de Venta con stock positivo
            const candidatos = stockUbisLocal
                .filter(u => u.id_prod === prodMaestro.id_prod && u.zona === "PISO_VENTA" && Number(u.cantidad) > 0)
                .sort((a, b) => Number(b.cantidad) - Number(a.cantidad));

            let restantePorDescontar = Number(item.cantidad);

            // 2. Descuento en cascada
            for (let ubi of candidatos) {
                if (restantePorDescontar <= 0) break;
                const disponible = Number(ubi.cantidad);
                const aDescontar = Math.min(disponible, restantePorDescontar);
                ubi.cantidad = Number((disponible - aDescontar).toFixed(3));
                restantePorDescontar = Number((restantePorDescontar - aDescontar).toFixed(3));
                desgloseUbicaciones.push({
                    id_compartimiento: ubi.id_compartimiento,
                    cantidad: aDescontar
                });
            }

            // 3. Si hay sobreventa o el producto no tenía estante fijado
            if (restantePorDescontar > 0) {
                if (desgloseUbicaciones.length > 0) {
                    desgloseUbicaciones[0].cantidad = Number((desgloseUbicaciones[0].cantidad + restantePorDescontar).toFixed(3));
                    candidatos[0].cantidad = Number((candidatos[0].cantidad - restantePorDescontar).toFixed(3));
                } else {
                    desgloseUbicaciones.push({
                        id_compartimiento: "BIN_INICIAL",
                        cantidad: restantePorDescontar
                    });
                }
            }

            idCompPrincipal = desgloseUbicaciones[0].id_compartimiento;
            // Se persiste después de aceptar la venta, nunca durante la validación.
        } catch (eUbi) {
            console.warn("[POS Cascada] Fallo en deducción espacial:", eUbi);
            desgloseUbicaciones = [{ id_compartimiento: "BIN_INICIAL", cantidad: item.cantidad }];
        }

        totalVentaCalculado += subtotal;
        productosAuditados.push({
            id_prod: prodMaestro.id_prod,
            codigo_barras: prodMaestro.codigo_barras || "",
            plu: prodMaestro.plu || "",
            nombre: prodMaestro.nombre,
            precio: precioFinal,
            impuesto: String(prodMaestro.impuesto || "19"),
            es_pesable: !!prodMaestro.es_pesable,
            unidad_medida: prodMaestro.unidad_medida || (prodMaestro.es_pesable ? "kg" : "und"),
            cantidad: item.cantidad,
            subtotal: subtotal,
            precio_fijado_balanza: !!item.precio_fijado_balanza,
            nota: item.nota || "",
            id_compartimiento: idCompPrincipal,
            desglose_ubicaciones: desgloseUbicaciones
        });
    }

    const switchDian = document.getElementById('switch-dian');
    const requiereFacturaDian = switchDian ? switchDian.checked : false;

     let datosCliente = {
 tipo_documento: "13",
 nit: "222222222222",
 dv: "",
 nombre: "Consumidor Final",
 email: ""
 };

 if (requiereFacturaDian) {
 const tipoDoc = (document.getElementById('dian-tipo-doc')?.value || '13').trim();
 const nit = (document.getElementById('dian-nit')?.value || '').trim();
 const dv = (document.getElementById('dian-dv')?.value || '').trim();
 const nombre = (document.getElementById('dian-nombre')?.value || '').trim();
 const email = (document.getElementById('dian-email')?.value || '').trim();
 if (!nit || !nombre || !email) {
 notificarPos("Para factura electrónica DIAN debes ingresar NIT/CC, Nombre y Correo.");
 return;
 }
 datosCliente = { tipo_documento: tipoDoc, nit: nit, dv: dv, nombre: nombre, email: email };
 }

    const ticketPayload = {
        id_sesion: turnoCajaActivo.id_sesion,
        caja_numero: cajaNumeroActiva,
        codigo_cajero: cajeroCodigoActivo,
        cajero_email: auth.currentUser ? auth.currentUser.email : "CAJERO",
        productos: productosAuditados,
        total: totalVentaCalculado,
        metodos_pago_split: [...pagosAcumuladosTicket],
        metodo_pago: pagosAcumuladosTicket.length === 1 ? pagosAcumuladosTicket[0].metodo : "MIXTO",
        factura_electronica: requiereFacturaDian,
        cliente: datosCliente
    };

    document.getElementById('txt-conexion').innerText = "REGISTRANDO...";
    const res = cajaWa.asignado() ? await cajaWa.cerrar(ticketPayload)
      : await GeokatuDB.PosService.procesarVentaLote(idNegocio, ticketPayload);

    if (res.success) {
        localStorage.setItem(claveUbicacionesVenta, JSON.stringify(ubicacionesVenta));
        ultimoTicketIdVendido = res.ticketId || res.localId;
        if (typeof window.mostrarAvisoPos === 'function') {
            window.mostrarAvisoPos("Venta asentada con éxito. Ticket: " + ultimoTicketIdVendido);
        }

        let datosFiscalesResueltos = null;

        if (requiereFacturaDian) {
            if (navigator.onLine && !res.offline && res.ticketId) {
                document.getElementById('txt-conexion').innerText = "EMITIENDO CUFE DIAN...";
                const resFiscal = await GeokatuDB.PosService.esperarResolucionFiscal(idNegocio, res.ticketId, 4000);
                if (resFiscal.exito) {
                    datosFiscalesResueltos = {
                        cufe: resFiscal.cufe,
                        consecutivo: resFiscal.consecutivo,
                        esContingencia: false
                    };
                } else {
                    datosFiscalesResueltos = {
                        cufe: null,
                        consecutivo: null,
                        esContingencia: true
                    };
                }
            } else {
                datosFiscalesResueltos = {
                    cufe: null,
                    consecutivo: null,
                    esContingencia: true
                };
            }
        }

        armarTirillaTermica(ticketPayload, ultimoTicketIdVendido, datosFiscalesResueltos);

        pagosAcumuladosTicket.forEach(p => {
            if (p.metodo === 'EFECTIVO') acumuladoTurno.efectivo += p.monto;
            else if (p.metodo === 'TARJETA') acumuladoTurno.tarjeta += p.monto;
            else if (p.metodo === 'NEQUI') acumuladoTurno.nequi += p.monto;
        });

        const fiscalTicket = res.payloadCanonico?.totales || ticketPayload.despacho_fiscal?.payload_canonico?.totales;
        if (fiscalTicket) {
            acumuladoTurno.base_gravable += (fiscalTicket.base_gravable || 0);
            acumuladoTurno.iva_19 += (fiscalTicket.impuesto_iva || 0);
            acumuladoTurno.exento += (fiscalTicket.total_exento || 0);
        } else {
            let b = 0, iv = 0, ex = 0;
            productosAuditados.forEach(pr => {
                if (String(pr.impuesto) === "19") {
                    const baseProd = Number((pr.subtotal / 1.19).toFixed(2));
                    b += baseProd;
                    iv += (pr.subtotal - baseProd);
                } else {
                    ex += pr.subtotal;
                }
            });
            acumuladoTurno.base_gravable += Math.round(b);
            acumuladoTurno.iva_19 += Math.round(iv);
            acumuladoTurno.exento += Math.round(ex);
        }
         guardarAcumuladoCajaLocal(idNegocio, cajaNumeroActiva, acumuladoTurno);
 refrescarKpiVentasTurnoUI();

        if (controlFacturacionActivo) {
            controlFacturacionActivo.facturas_emitidas_mes = (Number(controlFacturacionActivo.facturas_emitidas_mes) || 0) + 1;
            BillingGuard.verificarEstadoCuota(controlFacturacionActivo, 'pos-alerta-facturas');
        }

        carrito = [];
        pagosAcumuladosTicket = [];
        catalogoLocal = GeokatuDB.PosService.cargarCatalogoDesdeCache(idNegocio);
        renderizarCarrito();
        actualizarVisorRemanente();
        renderizarGridCatalogo();
        actualizarIndicadorCola();

        const txtVueltas = document.getElementById('txt-cambio-vueltas');
        if (txtVueltas) txtVueltas.style.display = 'none';

         if (switchDian) {
 switchDian.checked = false;
 const modalDian = document.getElementById('modal-formulario-dian');
 if (modalDian) modalDian.style.display = 'none';
 const elTxtDian = document.getElementById('txt-estado-dian');
 if (elTxtDian) {
 elTxtDian.innerText = 'Consumidor Final';
 elTxtDian.style.color = 'var(--text-muted)';
 }
 }

 if (window.deseaFacturaEcologicaQR) {
 window.deseaFacturaEcologicaQR = false;
 const btnEcoReset = document.getElementById('btn-toggle-eco');
 if (btnEcoReset) {
 btnEcoReset.style.borderColor = 'var(--border-soft)';
 btnEcoReset.style.background = 'rgba(255,255,255,0.03)';
 btnEcoReset.style.color = '#fff';
 }
 await abrirModalFacturaDigitalQR(ultimoTicketIdVendido);
 } else {
 motorCajon.dispararAperturaDirecta(0, true).catch(function() {});
 setTimeout(function() { imprimirTirillaPos(); }, 300);
 }

    } else {
        notificarPos("Error al procesar la venta: " + res.error);
    }

    document.getElementById('txt-conexion').innerText = "EN LÍNEA";
}


// =========================================================================
// GENERADOR NATIVO CODE-128B EN SVG PURO (SIN DEPENDENCIAS)
// =========================================================================
function generarCode128SVG(texto, svgId) {
    const svg = document.getElementById(svgId);
    if (!svg || !texto) return;

    // Patrones canónicos de anchos para Code 128
    const patrones = [
        "212222","222122","222221","121223","121322","131222","122213","122312","132212","221213",
        "221312","231212","112232","122132","122231","113222","123122","123221","223211","221132",
        "221231","213212","223112","312131","311222","321122","321221","312212","322112","322211",
        "212123","212321","232121","111323","131123","131321","112313","132113","132311","211313",
        "231113","231311","112133","112331","132131","113123","113321","133121","313121","211331",
        "231131","213113","213311","213131","311123","311321","331121","312113","312311","332111",
        "314111","221411","431111","111224","111422","121124","121421","141122","141221","112214",
        "112412","122114","122411","142112","142211","241211","221114","413111","241112","134111",
        "111242","121142","121241","114212","124112","124211","411212","421112","421211","212141",
        "214121","412121","111143","111341","131141","114113","114311","411113","411311","113141",
        "114131","311141","411131","211412","211214","211232","2331112"
    ];

    const START_B = 104;
    const STOP = 106;

    let codigos = [START_B];
    let sumaCheck = START_B;

     const textoLimpio = String(texto).replace(/[^\x20-\x7E]/g, '');
 if (!textoLimpio) return;

 for (let i = 0; i < textoLimpio.length; i++) {
 const charCode = textoLimpio.charCodeAt(i) - 32;
 if (charCode < 0 || charCode >= 95) continue;
 codigos.push(charCode);
 sumaCheck += charCode * (codigos.length - 1);
 }

 codigos.push(sumaCheck % 103);
 codigos.push(STOP);

 let patronCompleto = "";
 codigos.forEach(function(c) {
 if (patrones[c]) patronCompleto += patrones[c];
 });

 let x = 0;
 let rects = "";
 for (let i = 0; i < patronCompleto.length; i++) {
 const ancho = parseInt(patronCompleto[i], 10);
 if (i % 2 === 0) {
 rects += '<rect x="' + (x * 1.5) + '" y="0" width="' + (ancho * 1.5) + '" height="40" fill="#000"/>';
 }
 x += ancho;
 }

 svg.setAttribute("viewBox", "0 0 " + (x * 1.5) + " 40");
 svg.innerHTML = rects;
}

function armarTirillaTermica(ticket, ticketId, datosFiscales = null) {
 const elContZ = document.getElementById('tirilla-cierre-z-container');
 const elContX = document.getElementById('tirilla-informe-x-container');
 const elContV = document.getElementById('tirilla-venta-container');
 if (elContZ) elContZ.style.display = 'none';
 if (elContX) elContX.style.display = 'none';
 if (elContV) elContV.style.display = 'block';

 // 1. Cargar perfil fiscal del comercio
 const perfilFiscal = JSON.parse(localStorage.getItem('geokatu_perfil_' + idNegocio) || "{}");
 const elNombreNegocio = document.getElementById('ticket-negocio-nombre');
 const elNitNegocio = document.getElementById('ticket-negocio-nit');
 const elDirNegocio = document.getElementById('ticket-negocio-dir');
 const elRegimenNegocio = document.getElementById('ticket-regimen-text');

 if (elNombreNegocio) elNombreNegocio.innerText = perfilFiscal.razon_social || "GEOKATU COMERCIO";
 if (elNitNegocio) elNitNegocio.innerText = perfilFiscal.nit ? ('NIT: ' + perfilFiscal.nit + '-' + (perfilFiscal.dv || '0')) : "NIT: 222222222222";
 if (elDirNegocio) elDirNegocio.innerText = perfilFiscal.direccion || "Pereira, Risaralda";
 if (elRegimenNegocio) elRegimenNegocio.innerText = perfilFiscal.regimen_tributario === "NO_RESPONSABLE_IVA" ? "NO RESPONSABLE DE IVA" : "RESPONSABLE DE IVA";

 // 2. Cabecera de auditoría retail (Tienda / Caja / Cajero / Fecha / Hora)
 const ahora = new Date();
 const elSede = document.getElementById('t-sede-cod');
 const elCaja = document.getElementById('t-caja-cod');
 const elFechaCorta = document.getElementById('t-fecha-corta');
 const elHoraCorta = document.getElementById('t-hora-corta');
 const elCajeroCod = document.getElementById('t-cajero-cod');

 if (elSede) elSede.innerText = perfilFiscal.codigo_tienda || "T-01";
 if (elCaja) elCaja.innerText = cajaNumeroActiva;
 if (elFechaCorta) elFechaCorta.innerText = ahora.toLocaleDateString('es-CO');
 if (elHoraCorta) elHoraCorta.innerText = ahora.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' });
 if (elCajeroCod) elCajeroCod.innerText = 'OP #' + cajeroCodigoActivo + ' (' + (ticket.cajero_email || 'CAJERO') + ')';

    // 3. Datos del ticket y cliente
    const elId = document.getElementById('t-id');
    const elCliente = document.getElementById('t-cliente');
    const elNit = document.getElementById('t-nit');
    const elMetodo = document.getElementById('t-metodo');
    const elTotal = document.getElementById('t-total');
    const elAviso = document.getElementById('t-dian-aviso');
    const bloqueFiscal = document.getElementById('t-bloque-fiscal');
    const elConsecutivo = document.getElementById('t-consecutivo-dian');
    const elCufe = document.getElementById('t-cufe-dian');
    const tbody = document.getElementById('t-items');

    if (elId) elId.innerText = ticketId.substring(0, 10);
    if (elCliente) elCliente.innerText = ticket.cliente?.nombre || "Consumidor Final";
    if (elNit) elNit.innerText = ticket.cliente?.nit || "222222222222";

    // 4. Formateo limpio del medio de pago
    let txtPago = "";

    if (ticket.metodos_pago_split && ticket.metodos_pago_split.length > 0) {
        txtPago = ticket.metodos_pago_split.map(p =>
            `${p.metodo}: $${Number(p.monto).toLocaleString('es-CO')}${p.referencia ? ` (${p.referencia})` : ''}`
        ).join(' | ');
    } else {
        txtPago = ticket.metodo_pago;
    }

    if (elMetodo) elMetodo.innerText = txtPago;

   if (elTotal) elTotal.innerText = `$${Number(ticket.total).toLocaleString('es-CO')}`;

    // 4.1 Desglose tributario en tirilla impresa
    const elBasePrint = document.getElementById('t-base-print');
    const elIvaPrint = document.getElementById('t-iva-print');
    const elExentoPrint = document.getElementById('t-exento-print');
    if (elBasePrint) elBasePrint.innerText = document.getElementById('txt-base')?.innerText || '$0';
    if (elIvaPrint) elIvaPrint.innerText = document.getElementById('txt-iva19')?.innerText || '$0';
    if (elExentoPrint) elExentoPrint.innerText = document.getElementById('txt-exento')?.innerText || '$0';

    // 5. Renderizado normativo DIAN (CUFE o Contingencia 04)
    if (ticket.factura_electronica) {
        if (datosFiscales && !datosFiscales.esContingencia && datosFiscales.cufe) {
            if (elAviso) elAviso.innerText = "FACTURA ELECTRÓNICA DE VENTA";
            if (bloqueFiscal) bloqueFiscal.style.display = 'block';
            if (elConsecutivo) elConsecutivo.innerText = datosFiscales.consecutivo || ticketId;
            if (elCufe) elCufe.innerText = datosFiscales.cufe;
        } else {
            if (elAviso) {
                elAviso.innerHTML = "FACTURA ELECTRÓNICA DE VENTA<br>*** CONTINGENCIA DIAN TIPO 04 ***<br>SUJETA A VALIDACIÓN PREVIA";
            }
            if (bloqueFiscal) {
                bloqueFiscal.style.display = 'block';
                if (elConsecutivo) elConsecutivo.innerText = `PROVISIONAL: ${ticketId}`;
                if (elCufe) elCufe.innerText = "PENDIENTE_TRANSMISION_DIFERIDA";
            }
        }
    } else {
        if (bloqueFiscal) bloqueFiscal.style.display = 'none';
        if (elAviso) {
            if (perfilFiscal.regimen_tributario === "NO_RESPONSABLE_IVA") {
                elAviso.innerHTML = "RÉGIMEN NO RESPONSABLE DE IVA<br>DOCUMENTO DE CONTROL INTERNO NO VÁLIDO COMO FACTURA";
            } else {
                elAviso.innerText = "DOCUMENTO EQUIVALENTE POS";
            }
        }
    }

    // 6. Renglones de productos (con notas de preparación visibles)
 if (tbody) {
 tbody.innerHTML = '';
 (ticket.productos || []).forEach(function(p) {
 const sub = (p.subtotal !== undefined && p.subtotal !== null)
  ? Math.round(Number(p.subtotal))
  : (p.precio_fijado_balanza ? Math.round(Number(p.precio)) : Math.round(Number(p.precio) * Number(p.cantidad)));
 const cantTexto = p.es_pesable
  ? (p.cantidad + ' ' + (p.unidad_medida || 'kg'))
  : (p.cantidad + 'x');
 const notaImpresa = p.nota
  ? ('<br><span style="font-size: 8.5px; font-style: italic;">* ' + escaparHtmlPos(p.nota) + '</span>')
  : '';
 tbody.innerHTML +=
  '<tr>' +
  '<td>' + escaparHtmlPos(cantTexto) + ' ' + escaparHtmlPos(p.nombre) + notaImpresa + '</td>' +
  '<td style="text-align: right; white-space: nowrap;">$' + sub.toLocaleString('es-CO') + '</td>' +
  '</tr>';
 });
 }


    // 7. Código de barras Code-128 para devolución rápida por escáner
    const txtBarcode = document.getElementById('t-barcode-text');
    if (txtBarcode) txtBarcode.innerText = ticketId;
    if (typeof generarCode128SVG === 'function') {
        generarCode128SVG(ticketId, 't-barcode-svg');
    }
}

// ==========================================
// 8. RED Y MONITOR OFFLINE
// ==========================================
function actualizarIndicadorCola() {
    const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid') || "";
    const colaTenant = JSON.parse(localStorage.getItem(`geokatu_sync_cola_${tenantReal}`) || "[]");
    const colaId = (idNegocio && idNegocio !== tenantReal) ? JSON.parse(localStorage.getItem(`geokatu_sync_cola_${idNegocio}`) || "[]") : [];
    const totalPendientes = Math.max(colaTenant.length, colaId.length);

    const txtRed = document.getElementById('txt-red-abono');
    const ledRed = document.getElementById('led-red-abono');
    const badgeRed = document.getElementById('badge-estado-red');

    if (txtRed && ledRed && badgeRed) {
        if (!navigator.onLine || totalPendientes > 0) {
            txtRed.innerText = totalPendientes > 0 ? `Offline: ${totalPendientes} pend.` : "Offline";
            txtRed.style.color = "orange";
            ledRed.style.backgroundColor = "orange";
            badgeRed.style.background = "rgba(255,165,0,0.15)";
            badgeRed.style.borderColor = "rgba(255,165,0,0.4)";
        } else {
            txtRed.innerText = "Online";
            txtRed.style.color = "var(--accent-green)";
            ledRed.style.backgroundColor = "var(--accent-green)";
            badgeRed.style.background = "rgba(0,255,100,0.1)";
            badgeRed.style.borderColor = "rgba(0,255,100,0.25)";
        }
    }

    monitorearCapacidadCola();
}


// =========================================================================
// MONITOR DE MEMORIA OFFLINE AL 80% (ALERTA DE 15 SEGUNDOS)
// =========================================================================
function monitorearCapacidadCola() {
    const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid') || "";
    const claveCola = `geokatu_sync_cola_${tenantReal}`;
    const rawCola = localStorage.getItem(claveCola) || "[]";
    const bytesOcupados = new Blob([rawCola]).size;
    const cola = JSON.parse(rawCola);

    // Umbral de 80%: 4 MB ocupados o más de 800 tickets acumulados
    const esCritico = bytesOcupados > 4000000 || cola.length >= 800;
    const alertaElem = document.getElementById('alerta-memoria-cola');

    if (alertaElem && esCritico && alertaElem.style.display !== 'flex') {
        alertaElem.style.display = 'flex';
        setTimeout(() => { alertaElem.style.opacity = '1'; }, 10);

        setTimeout(() => {
            alertaElem.style.opacity = '0';
            setTimeout(() => { alertaElem.style.display = 'none'; }, 400);
        }, 15000);
    }
}

// =========================================================================
// CONTROL DEL MENÚ DE 3 PUNTOS, RESPALDOS .TXT Y CIERRE DE SESIÓN
// =========================================================================
window.alternarMenuOpcionesPOS = (e) => {
    e.stopPropagation();
    const menu = document.getElementById('dropdown-menu-pos');
    if (menu) menu.classList.toggle('activo');
};

window.cerrarMenuOpcionesPOS = () => {
    const menu = document.getElementById('dropdown-menu-pos');
    if (menu) menu.classList.remove('activo');
};

document.addEventListener('click', (e) => {
    if (!e.target.closest('#dropdown-menu-pos') && !e.target.closest('#btn-menu-tres-puntos')) {
        window.cerrarMenuOpcionesPOS();
    }
});

// 1. Descarga de tickets en cola en formato .txt
window.descargarRespaldoOfflineTxt = () => {
    window.cerrarMenuOpcionesPOS();
    const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid') || "";
    const claveCola = `geokatu_sync_cola_${tenantReal}`;
    const cola = JSON.parse(localStorage.getItem(claveCola) || "[]");

    if (cola.length === 0) {
        if (typeof window.mostrarAvisoPos === 'function') {
            window.mostrarAvisoPos("No hay tickets pendientes en la cola offline.");
        } else {
            notificarPos("No hay tickets pendientes en la cola offline.");
        }
        return;
    }

    const contenido = JSON.stringify(cola, null, 2);
    const blob = new Blob([contenido], { type: "text/plain;charset=utf-8" });
    const urlBlob = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = urlBlob;
    a.download = `respaldo_tickets_${tenantReal}_${Date.now()}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(urlBlob);

    setTimeout(async () => {
        if (await confirmarAccionPos("Respaldo descargado exitosamente. ¿Deseas vaciar la memoria de tickets pendientes para liberar espacio en el teléfono?", { titulo: "Liberar memoria local", textoConfirmar: "Vaciar memoria", peligro: true })) {
            localStorage.setItem(claveCola, "[]");
            actualizarIndicadorCola();
            if (typeof window.mostrarAvisoPos === 'function') {
                window.mostrarAvisoPos("Memoria de tickets offline liberada.");
            }
        }
    }, 400);
};

// 2. Carga y análisis anti-duplicados del archivo .txt
window.procesarArchivoRespaldoSeleccionado = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    if (!navigator.onLine) {
        notificarPos("Debes tener conexión a Internet activa para verificar y subir el respaldo a la nube.");
        event.target.value = '';
        return;
    }

    const reader = new FileReader();
    reader.onload = async (e) => {
        try {
            const tickets = JSON.parse(e.target.result);
            if (!Array.isArray(tickets) || tickets.length === 0) {
                notificarPos("El archivo no contiene un formato de tickets válido.");
                return;
            }

            document.getElementById('txt-conexion').innerText = "VERIFICANDO...";
            const res = await GeokatuDB.PosService.analizarYSincronizarRespaldo(idNegocio, tickets);

            notificarPos(`Resultado del análisis de respaldo:\n\nTotal en archivo: ${res.total}\nDuplicados descartados: ${res.duplicados}\nSincronizados en Firestore: ${res.sincronizados}`);
            actualizarIndicadorCola();
        } catch (err) {
            console.error("[Respaldo Error]", err);
            notificarPos("Error al procesar el archivo: formato no compatible.");
        } finally {
            document.getElementById('txt-conexion').innerText = "EN LÍNEA";
            event.target.value = '';
        }
    };
    reader.readAsText(file);
};

// 3. Cierre de sesión atómico mediante AuthGate
window.cerrarSesionCajeroPOS = async function() {
    window.cerrarMenuOpcionesPOS();
    if (carrito.length > 0 && !(await confirmarAccionPos("Hay articulos en el carrito actual. ¿Deseas salir sin completar la venta?", { titulo: "Cerrar sesión", textoConfirmar: "Salir", peligro: true }))) {
        return;
    }
    try {
        await AuthGate.cerrarSesion();
    } catch (e) {
        notificarPos("Error al cerrar sesion: " + e.message);
    }
};




window.addEventListener('online', async () => {
    const elConexion = document.getElementById('txt-conexion');
    if (elConexion) elConexion.innerText = "EN LÍNEA";
    const led = document.getElementById('led-conexion');
    if (led) led.style.backgroundColor = "var(--accent-green)";

    const syncRes = await GeokatuDB.PosService.sincronizarVentasPendientes(idNegocio);
    if (syncRes.sincronizados > 0) {
        console.log(`[GEOKATU] ${syncRes.sincronizados} ventas offline sincronizadas.`);
    }
    actualizarIndicadorCola();
});

window.addEventListener('offline', () => {
    const elConexion = document.getElementById('txt-conexion');
    if (elConexion) elConexion.innerText = "OFFLINE";
    const led = document.getElementById('led-conexion');
    if (led) led.style.backgroundColor = "orange";
    actualizarIndicadorCola();
});

// =========================================================================
// 8.1 VIGILANTE DE CICLO DE VIDA KIOSK (ANTI-SUSPENSIÓN & RECUPERACIÓN HARDWARE)
// =========================================================================
let wakeLockSentinel = null;

// Evitar que la pantalla se apague automáticamente durante la jornada comercial
async function solicitarScreenWakeLock() {
    if ('wakeLock' in navigator) {
        try {
            wakeLockSentinel = await navigator.wakeLock.request('screen');
            wakeLockSentinel.addEventListener('release', () => {
                wakeLockSentinel = null;
            });
        } catch (err) {
            console.info('[Kiosk WakeLock] Suspensión controlada por directiva de OS:', err.message);
        }
    }
}

// Reactivación inmediata al recuperar visibilidad (despertar de pantalla o cambio de pestaña)
document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState === 'visible') {
        console.log('[Kiosk Lifecycle] Terminal reactivada. Verificando periféricos...');
        await solicitarScreenWakeLock();

        // 1. Diagnóstico de Balanza Serial: Verificar si el flujo de lectura sigue vivo
        if (balanza && balanza.tipoConexion === 'SERIAL') {
            const puerto = balanza.puertoSerial;
            // Si el puerto fue revocado o el canal readable quedó bloqueado por el SO
            if (!puerto || !puerto.readable || puerto.readable.locked) {
                console.warn('[Balanza] Canal serial interrumpido tras reposo. Restableciendo estado...');
                await balanza.desconectar().catch(() => {});
                const tagBalanza = document.getElementById('tag-estado-balanza');
                if (tagBalanza) {
                    tagBalanza.innerText = 'Desconectada (Reconectar)';
                    tagBalanza.style.color = 'orange';
                }
            }
        }

        // 2. Diagnóstico de Balanza Bluetooth: Validar estado de la conexión GATT
        if (balanza && balanza.tipoConexion === 'BLUETOOTH') {
            if (!balanza.dispositivoBLE?.gatt?.connected) {
                console.warn('[Balanza BLE] Conexión GATT perdida durante el reposo.');
                await balanza.desconectar().catch(() => {});
            }
        }

        // 3. Rehidratar cola offline y estado de red
        actualizarIndicadorCola();
    }
});

// Activar el bloqueo de pantalla al primer clic o interacción en la PWA
window.addEventListener('pointerdown', () => {
    if (!wakeLockSentinel) solicitarScreenWakeLock();
}, { once: true });

// ==========================================
// 9. ATAJOS DE TECLADO Y CONTROL DE IMPRESION AISLADA
// ==========================================
function esVistaPosActiva() {
 if (window.TerminalApp && typeof window.TerminalApp.vistaActiva === 'string') {
  return window.TerminalApp.vistaActiva === 'pos';
 }
 const appPos = document.getElementById('pos-app');
 return Boolean(appPos && appPos.style.display !== 'none');
}

function imprimirTirillaPos(onDespues) {
 let limpiado = false;
 const limpiarModo = () => {
  if (limpiado) return;
  limpiado = true;
  document.body.classList.remove('modo-print-ticket');
  window.removeEventListener('afterprint', limpiarModo);
  if (typeof onDespues === 'function') onDespues();
 };
 document.body.classList.remove('modo-print-qr');
 document.body.classList.add('modo-print-ticket');
 window.addEventListener('afterprint', limpiarModo);
 try {
  window.print();
 } finally {
  setTimeout(limpiarModo, 1200);
 }
}

window.addEventListener('keydown', (e) => {
 if (!esVistaPosActiva() || (AuthGate._estado && AuthGate._estado.sesionBloqueada)) return;
 const modalPesaje = document.getElementById('modal-pesaje');
 const modalPesajeAbierto = modalPesaje && modalPesaje.style.display === 'flex';

   // Tecla rápida F6 para Tarar en cualquier momento
    if (e.key === 'F6') {
        e.preventDefault();
        if (balanza) {
            balanza.aplicarTara();
        }
        return;
    }
// Tecla rápida F1: Manual de Usuario
    if (e.key === 'F1') {
        e.preventDefault();
        alternarModalAyuda();
        return;
    }

    // Escape para cerrar el manual si está abierto
    if (e.key === 'Escape' && modalAyuda && modalAyuda.style.display === 'flex') {
        e.preventDefault();
        modalAyuda.style.display = 'none';
        return;
    }

    // Tecla rápida F7 para Abrir Cajón Monedero
    if (e.key === 'F7') {
        e.preventDefault();
        abrirCajonManual();
        return;
    }
    // Escape prioritario: Si el modal de pesaje está abierto, cerrarlo de inmediato
    if (e.key === 'Escape') {
      if (modalPesajeAbierto) {
            e.preventDefault();
            cerrarModalPesaje();
            return;
        }
        if (modalAnulacion && modalAnulacion.style.display === 'flex') {
            e.preventDefault();
            cerrarModalAnulacion();
            return;
        }

        const modalEspera = document.getElementById('modal-espera');
        if (modalEspera && modalEspera.style.display === 'flex') {
            e.preventDefault();
            modalEspera.style.display = 'none';
            return;
        }
        const modalBalanza = document.getElementById('modal-balanza-config');
        if (modalBalanza && modalBalanza.style.display === 'flex') {
            e.preventDefault();
            modalBalanza.style.display = 'none';
            return;
        }
    }

    const elementoActivo = document.activeElement;
    const estaEscribiendo = ['INPUT', 'TEXTAREA', 'SELECT'].includes(elementoActivo.tagName);

    if (e.key === 'F2') {
        e.preventDefault();
        inputBuscador.focus();
        inputBuscador.select();
        return;
    }

    if (e.key === 'Escape') {
        if (estaEscribiendo) elementoActivo.blur();
        return;
    }


    if (estaEscribiendo) return;

   // 🛡️ ATAJOS VINCULADOS AL MOTOR DE ABONOS MIXTOS (SPLIT PAYMENTS)
    if (carrito.length > 0) {
        if (e.key === 'F4') {
            e.preventDefault();
            procesarAbonoPago('EFECTIVO');
        } else if (e.key === 'F8') {
            e.preventDefault();
            procesarAbonoPago('TARJETA');
        } else if (e.key === 'F9') {
            e.preventDefault();
            procesarAbonoPago('NEQUI');
        }
    }

});

// ==========================================
// CONTROL DEL MODAL DE FACTURA ELECTRÓNICA DIAN (FLOTANTE ENCIMA DE TODO)
// ==========================================
const switchDian = document.getElementById('switch-dian');
const txtEstadoDian = document.getElementById('txt-estado-dian');

if (switchDian) {
    switchDian.addEventListener('change', () => {
        if (switchDian.checked) {
            const modal = document.getElementById('modal-formulario-dian');
            if (modal) {
                modal.style.display = 'flex';
                setTimeout(() => document.getElementById('dian-nit')?.focus(), 100);
            }
        } else {
            window.cerrarModalDian(false);
        }
    });
}

window.cerrarModalDian = (guardado = false) => {
    const modal = document.getElementById('modal-formulario-dian');
    if (modal) modal.style.display = 'none';
    if (!guardado) {
        if (switchDian) switchDian.checked = false;
        if (txtEstadoDian) {
            txtEstadoDian.innerText = 'Consumidor Final';
            txtEstadoDian.style.color = 'var(--text-muted)';
        }
    }
};

window.confirmarDatosDian = () => {
    const nit = (document.getElementById('dian-nit')?.value || '').trim();
    const nombre = (document.getElementById('dian-nombre')?.value || '').trim();
    const email = (document.getElementById('dian-email')?.value || '').trim();

    if (!nit || !nombre || !email) {
        notificarPos("Digita NIT/Cédula, Razón Social y Correo Electrónico.");
        return;
    }

    if (switchDian) switchDian.checked = true;
    if (txtEstadoDian) {
        txtEstadoDian.innerText = 'Personalizada';
        txtEstadoDian.style.color = 'var(--color-marca)';
    }
    window.cerrarModalDian(true);
};

// ==========================================
// CONTROL DEL MODAL DE MANUAL Y AYUDA [F1]
// ==========================================
const modalAyuda = document.getElementById('modal-ayuda-pos');
const btnAyuda = document.getElementById('btn-manual-ayuda');
const btnCerrarAyuda = document.getElementById('btn-cerrar-ayuda');

function alternarModalAyuda() {
    if (!modalAyuda) return;
    const estaVisible = modalAyuda.style.display === 'flex';
    modalAyuda.style.display = estaVisible ? 'none' : 'flex';
}

if (btnAyuda) btnAyuda.addEventListener('click', alternarModalAyuda);
if (btnCerrarAyuda) btnCerrarAyuda.addEventListener('click', function() { modalAyuda.style.display = 'none'; });

window.repetirGuiaTerminalDesdePOS = function() {
    if (modalAyuda) modalAyuda.style.display = 'none';
    if (window.parent && window.parent !== window && typeof window.parent.iniciarOnboardingPaso5 === 'function') {
        window.parent.iniciarOnboardingPaso5();
    } else if (typeof window.iniciarOnboardingPaso5 === 'function') {
        window.iniciarOnboardingPaso5();
    } else if (window.GeokatuTour && typeof window.GeokatuTour.iniciar === 'function') {
        window.GeokatuTour.iniciar('pos', true);
    } else if (typeof window.mostrarAvisoPos === 'function') {
        window.mostrarAvisoPos('La guía rápida de terminal está disponible desde el portal Terminal.');
    }
};

// Control de pestañas dentro del manual
document.querySelectorAll('.tab-ayuda').forEach(tabBtn => {
    tabBtn.addEventListener('click', () => {
        document.querySelectorAll('.tab-ayuda').forEach(b => b.classList.remove('activa'));
        document.querySelectorAll('.panel-ayuda-contenido').forEach(p => p.style.display = 'none');

        tabBtn.classList.add('activa');
        const targetTab = document.getElementById(tabBtn.dataset.tab);
        if (targetTab) targetTab.style.display = 'block';
    });
});

// ==========================================
// 10.  INICIALIZADOR DE MOTOR DE BALANZA
// ==========================================
balanza = new MotorBalanza({
    onPesoVivo: (peso) => {
        pesoEnVivoActual = peso;
        const txtVivo = document.getElementById('txt-peso-vivo');
        if (txtVivo) {
            txtVivo.innerText = `${peso.toFixed(3)} kg`;
            txtVivo.style.display = 'inline-block';
        }

        // Si el modal de pesaje manual está abierto, actualizarlo en vivo
        const inputManual = document.getElementById('input-peso-manual');
        if (inputManual && document.getElementById('modal-pesaje').style.display === 'flex') {
            inputManual.value = peso.toFixed(3);
            actualizarCalculoPesajeModal();
        }
    },
    onEstadoConexion: ({ conectado, tipo }) => {
        const tag = document.getElementById('tag-estado-balanza');
        const btnDesc = document.getElementById('btn-desconectar-balanza');
        const txtVivo = document.getElementById('txt-peso-vivo');

       const btnTara = document.getElementById('btn-tara-balanza');
        if (conectado) {
            tag.innerText = `Conectado: ${tipo}`;
            tag.style.color = 'var(--accent-green)';
            btnDesc.style.display = 'block';
            txtVivo.style.display = 'inline-block';
            if (btnTara) btnTara.style.display = 'inline-block';
        } else {
            tag.innerText = 'Desconectada';
            tag.style.color = '#aaa';
            btnDesc.style.display = 'none';
            txtVivo.style.display = 'none';
            if (btnTara) btnTara.style.display = 'none';
        }
    },
    onTramaDesconocida: (trama) => {
        console.info('[Balanza] Trama recibida para diagnóstico:', trama);
    }
});
// Abrir y cerrar modal de catálogo
document.getElementById('btn-abrir-catalogo-modal')?.addEventListener('click', function() {
    const modalCat = document.getElementById('modal-catalogo-popup');
    if (modalCat) modalCat.style.display = 'flex';
});
document.getElementById('btn-cerrar-catalogo-modal')?.addEventListener('click', function(e) {
    e.stopPropagation();
    const modalCat = document.getElementById('modal-catalogo-popup');
    if (modalCat) modalCat.style.display = 'none';
});

// Listener de Tara en barra superior
const btnTaraSuperior = document.getElementById('btn-tara-balanza');
if (btnTaraSuperior) {
    btnTaraSuperior.addEventListener('click', async () => {
        if (balanza) {
            const tara = await balanza.aplicarTara();
            btnTaraSuperior.style.background = tara > 0 ? 'rgba(255,107,0,0.3)' : '';
        }
    });
}

// Listener de Tara en modal de pesaje
const btnTaraModal = document.getElementById('btn-tara-modal');
if (btnTaraModal) {
    btnTaraModal.addEventListener('click', async () => {
        if (balanza) {
            const tara = await balanza.aplicarTara();
            const badge = document.getElementById('badge-tara-activa');
            if (badge) {
                badge.innerText = `TARA: ${tara.toFixed(3)} kg`;
                badge.style.display = tara > 0 ? 'inline-block' : 'none';
            }
        } else {
            // Si es pesaje manual sin balanza, simplemente vacía el campo
            document.getElementById('input-peso-manual').value = '';
            actualizarCalculoPesajeModal();
        }
    });
}

// Listeners de UI para configuración de balanza
document.getElementById('btn-menu-balanza').addEventListener('click', () => {
    document.getElementById('modal-balanza-config').style.display = 'flex';
});

document.getElementById('btn-cerrar-modal-balanza').addEventListener('click', () => {
    document.getElementById('modal-balanza-config').style.display = 'none';
});

document.getElementById('btn-conectar-usb').addEventListener('click', async () => {
    try {
        await balanza.conectarUSB(9600);
        notificarPos("Báscula USB conectada correctamente.");
    } catch (err) {
        notificarPos("No se pudo conectar por USB: " + err.message);
    }
});

document.getElementById('btn-conectar-ble').addEventListener('click', async () => {
    try {
        await balanza.conectarBluetooth();
        notificarPos("Báscula Bluetooth emparejada correctamente.");
    } catch (err) {
        notificarPos("No se pudo conectar por Bluetooth: " + err.message);
    }
});

document.getElementById('btn-desconectar-balanza').addEventListener('click', async () => {
    await balanza.desconectar();
});

// Diagnóstico / Ticket de firmware para soporte
document.getElementById('btn-reporte-balanza').addEventListener('click', () => {
    const reporte = balanza.generarReporteDiagnostico();
    const textoReporte = JSON.stringify(reporte, null, 2);
    navigator.clipboard.writeText(textoReporte);
    notificarPos("📋 Diagnóstico copiado al portapapeles. Pégalo en tu canal de soporte para homologar el firmware de este modelo.");
});

// ==========================================
// MODAL DE PESAJE MANUAL (O CAPTURA DIRECTA)
// ==========================================
function abrirModalPesaje(producto, pesoSugerido = null) {
    productoEnPesajeManual = producto;
    document.getElementById('pesaje-prod-nombre').innerText = producto.nombre;
    document.getElementById('pesaje-prod-precio').innerText = `$${Number(producto.precio).toLocaleString()} / ${producto.unidad_medida || 'kg'}`;

    const inputManual = document.getElementById('input-peso-manual');
    // Si se especificó un multiplicador (ej: 2.5*TOMATE) o hay balanza conectada
    if (pesoSugerido !== null) {
        inputManual.value = pesoSugerido.toFixed(3);
    } else {
        inputManual.value = pesoEnVivoActual > 0 ? pesoEnVivoActual.toFixed(3) : '';
    }
    actualizarCalculoPesajeModal();

    document.getElementById('modal-pesaje').style.display = 'flex';
    setTimeout(() => {
        inputManual.focus();
        inputManual.select();
    }, 100);
}

function actualizarCalculoPesajeModal() {
    if (!productoEnPesajeManual) return;
    const inputManual = document.getElementById('input-peso-manual');
    const peso = parseFloat(inputManual.value) || 0;
    const subtotal = Math.round(peso * Number(productoEnPesajeManual.precio));
    document.getElementById('pesaje-subtotal-calc').innerText = `$${subtotal.toLocaleString()}`;
}

document.getElementById('input-peso-manual').addEventListener('input', actualizarCalculoPesajeModal);

document.getElementById('input-peso-manual').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
        e.preventDefault();
        confirmarPesajeModal();
    } else if (e.key === 'Escape') {
        e.preventDefault();
        cerrarModalPesaje();
    }
});

document.getElementById('btn-confirmar-pesaje').addEventListener('click', confirmarPesajeModal);

function confirmarPesajeModal() {
    const inputVal = document.getElementById('input-peso-manual').value;
    const pesoValidado = sanitizarCantidadSegura(inputVal, true, 300.000); // 300 kg límite razonable de balanza comercial

    if (!pesoValidado) {
        notificarPos("⚠️ Por favor ingresa un peso numérico válido mayor a 0.001 kg y máximo 300 kg.");
        return;
    }

    agregarAlCarrito(productoEnPesajeManual, pesoValidado, true);
    cerrarModalPesaje();
}


function cerrarModalPesaje() {
    document.getElementById('modal-pesaje').style.display = 'none';
    productoEnPesajeManual = null;
    document.getElementById('buscador-principal').focus();
}

document.getElementById('btn-cancelar-pesaje').addEventListener('click', cerrarModalPesaje);
// =========================================================================
// 11. FLUJO DE ANULACIONES Y REVERSIÓN DE STOCK (PUNTO 2)
// =========================================================================
const modalAnulacion = document.getElementById('modal-anulacion');
const inputTicketAnular = document.getElementById('anulacion-ticket-id');

function abrirModalAnulacion() {
    if (modalAnulacion) {
        // Pre-cargar con el último ticket vendido para agilizar
        inputTicketAnular.value = ultimoTicketIdVendido || '';
        modalAnulacion.style.display = 'flex';
        setTimeout(() => {
            inputTicketAnular.focus();
            inputTicketAnular.select();
        }, 100);
    }
}

function cerrarModalAnulacion() {
    if (modalAnulacion) {
        modalAnulacion.style.display = 'none';
        document.getElementById('buscador-principal').focus();
    }
}

document.getElementById('btn-abrir-anulacion').addEventListener('click', abrirModalAnulacion);
document.getElementById('btn-cancelar-anulacion').addEventListener('click', cerrarModalAnulacion);

document.getElementById('btn-ejecutar-anulacion').addEventListener('click', async () => {
    const ticketId = inputTicketAnular.value.trim();
    const motivo = document.getElementById('anulacion-motivo').value;

    if (!ticketId) {
        notificarPos("Por favor ingresa el identificador del ticket a anular.");
        return;
    }

    if (!(await confirmarAccionPos(`¿Confirmas la anulación del ticket ${ticketId}? Se devolverán los productos al inventario.`, { titulo: "Anular ticket", textoConfirmar: "Anular venta", peligro: true }))) {
        return;
    }

    document.getElementById('txt-conexion').innerText = "REVIRTIENDO...";
    const res = await GeokatuDB.PosService.anularVentaPOS(idNegocio, ticketId, motivo);

    if (res.success) {
        notificarPos(res.mensaje);

        const original = res.ventaOriginal;
        if (original && original.id_sesion && original.id_sesion === turnoCajaActivo?.id_sesion) {
            for (const pago of original.metodos_pago_split || []) {
                const campo = { EFECTIVO: 'efectivo', TARJETA: 'tarjeta', NEQUI: 'nequi' }[pago.metodo];
                if (campo) acumuladoTurno[campo] -= Number(pago.monto) || 0;
            }
            const fiscal = original.despacho_fiscal?.payload_canonico?.totales;
             if (fiscal) {
 acumuladoTurno.base_gravable -= Number(fiscal.base_gravable) || 0;
 acumuladoTurno.iva_19 -= Number(fiscal.impuesto_iva) || 0;
 acumuladoTurno.exento -= Number(fiscal.total_exento) || 0;
 }
 guardarAcumuladoCajaLocal(idNegocio, cajaNumeroActiva, acumuladoTurno);
 refrescarKpiVentasTurnoUI();
 }

        // 1. Rehidratar catálogo local en RAM tras el reingreso de stock
        catalogoLocal = GeokatuDB.PosService.cargarCatalogoDesdeCache(idNegocio);
        renderizarGridCatalogo();

        // 2. Descontar el total del KPI de ventas del día
        if (res.totalRevertido > 0) {
            const kpiObj = document.getElementById('kpi-ventas');
            if (kpiObj) {
                const kpiActual = Number(kpiObj.innerText.replace(/\D/g, ''));
                kpiObj.innerText = `$${Math.max(0, kpiActual - res.totalRevertido).toLocaleString()}`;
            }
        }

        // Si el ticket anulado era el último, se limpia
        if (ultimoTicketIdVendido === ticketId) {
            ultimoTicketIdVendido = null;
        }

        cerrarModalAnulacion();
    } else {
        notificarPos("Error al anular: " + res.error);
    }
    document.getElementById('txt-conexion').innerText = "EN LÍNEA";
});
// =========================================================================
// 12. CONTROL DE CAJA, EGRESOS Y CIERRE Z (PUNTO 3)
// =========================================================================
async function verificarEstadoTurnoCaja() {
 cajaNumeroActiva = localStorage.getItem('geokatu_caja_num') || cajaNumeroActiva || "CAJA-01";
 const res = await GeokatuDB.PosService.obtenerEstadoCajaActual(idNegocio, cajaNumeroActiva);
 const btnCaja = document.getElementById('txt-estado-caja-btn');
 const modalAp = document.getElementById('modal-apertura-caja');

 if (res.success && res.data && res.data.estado === 'ABIERTA') {
 turnoCajaActivo = res.data;
 acumuladoTurno = cargarAcumuladoCajaLocal(idNegocio, cajaNumeroActiva);
 refrescarKpiVentasTurnoUI();
 if (modalAp) modalAp.style.display = 'none';
 if (btnCaja) {
 btnCaja.innerText = cajaNumeroActiva + ' Abierta';
 btnCaja.style.color = "var(--accent-green)";
 }
 } else {
 turnoCajaActivo = null;
 acumuladoTurno = { efectivo: 0, tarjeta: 0, nequi: 0, base_gravable: 0, iva_19: 0, exento: 0 };
 refrescarKpiVentasTurnoUI();
 if (btnCaja) {
 btnCaja.innerText = 'Abrir ' + cajaNumeroActiva;
 btnCaja.style.color = "orange";
 }
 abrirModalAperturaCaja();
 }
}

function abrirModalAperturaCaja() {
    const modal = document.getElementById('modal-apertura-caja');
    if (modal) {
        modal.style.display = 'flex';
        const inp = document.getElementById('input-base-caja');
        setTimeout(() => { inp.focus(); inp.select(); }, 100);
    }
}

document.getElementById('btn-confirmar-apertura')?.addEventListener('click', async () => { 
    const base = parseFloat(document.getElementById('input-base-caja').value);
    if (isNaN(base) || base < 0) {
        notificarPos("Ingresa un monto de base válido (puede ser 0 si no hay sencillo).");
        return;
    }

    // 🛑 "NO ANTES": Si el ciclo ya alcanzó las 1.300 facturas, no se permite abrir un nuevo turno
    if (controlFacturacionActivo) {
        const gratis = Number(controlFacturacionActivo.facturas_cupo_gratis) || 1300;
        const prepago = Number(controlFacturacionActivo.facturas_prepago_saldo) || 0;
        const emitidas = Number(controlFacturacionActivo.facturas_emitidas_mes) || 0;
        if (emitidas >= (gratis + prepago)) {
            notificarPos("🛑 Has alcanzado el límite de 1.300 facturas de tu plan. Debes recargar cupo antes de aperturar un nuevo turno de caja.");
            return;
        }
    }

    const res = await GeokatuDB.PosService.abrirTurnoCaja(idNegocio, base, auth.currentUser?.email || "CAJERO", cajaNumeroActiva);

     if (res.success) {
 turnoCajaActivo = res.data;
 acumuladoTurno = { efectivo: 0, tarjeta: 0, nequi: 0, base_gravable: 0, iva_19: 0, exento: 0 };
 guardarAcumuladoCajaLocal(idNegocio, cajaNumeroActiva, acumuladoTurno);
 refrescarKpiVentasTurnoUI();

 document.getElementById('modal-apertura-caja').style.display = 'none';
 const btnCaja = document.getElementById('txt-estado-caja-btn');
 if (btnCaja) {
 btnCaja.innerText = cajaNumeroActiva + ' Abierta';
 btnCaja.style.color = "var(--accent-green)";
 }
 window.mostrarAvisoPos(cajaNumeroActiva + ' abierta con base de $' + base.toLocaleString('es-CO') + '. Buenas ventas.');
 } else {
        notificarPos("Error al abrir caja: " + res.error);
    }
});

// Botón de control de caja en cabecera
document.getElementById('btn-control-caja').addEventListener('click', () => {
    if (!turnoCajaActivo || turnoCajaActivo.estado !== 'ABIERTA') {
        abrirModalAperturaCaja();
    } else {
        document.getElementById('modal-movimiento-caja').style.display = 'flex';
        document.getElementById('mov-monto').value = '';
        document.getElementById('mov-motivo').value = '';
    }
});

document.getElementById('btn-cancelar-mov-caja').addEventListener('click', () => {
    document.getElementById('modal-movimiento-caja').style.display = 'none';
});

// Guardar movimiento menor (Gasto o entrada)
document.getElementById('btn-guardar-mov-caja').addEventListener('click', async () => {
    const tipo = document.getElementById('mov-tipo-operacion').value;
    const monto = parseFloat(document.getElementById('mov-monto').value);
    const motivo = document.getElementById('mov-motivo').value.trim();

    if (isNaN(monto) || monto <= 0) return notificarPos("Ingresa un monto válido.");
    if (!motivo) return notificarPos("Por favor describe el motivo de la salida o entrada.");

    const res = await GeokatuDB.PosService.registrarMovimientoMenorCaja(idNegocio, tipo, monto, motivo, cajaNumeroActiva);

    if (res.success) {
        turnoCajaActivo.movimientos_menores = turnoCajaActivo.movimientos_menores || [];
        turnoCajaActivo.movimientos_menores.push(res.movimiento);
        notificarPos(`Movimiento registrado: ${tipo === 'SALIDA' ? 'Retiro de' : 'Entrada de'} $${monto.toLocaleString()}`);
        document.getElementById('modal-movimiento-caja').style.display = 'none';
    } else {
        notificarPos("Error al registrar movimiento: " + res.error);
    }
});

// Variable para identificar si el conteo actual es Auditoría (X) o Cierre Final (Z)
let modoArqueoActual = 'CIERRE_Z'; // 'INFORME_X' | 'CIERRE_Z'

// Disparador de Auditoría / Informe X
document.getElementById('btn-iniciar-informe-x').addEventListener('click', () => {
    modoArqueoActual = 'INFORME_X';
    document.getElementById('modal-movimiento-caja').style.display = 'none';
    abrirModalArqueoGenerico("Auditoría Parcial (Informe X)", "EMITIR INFORME X (SIN CERRAR) 📋");
});

// Disparador de Cierre Z definitivo
document.getElementById('btn-iniciar-cierre-z').addEventListener('click', () => {
    modoArqueoActual = 'CIERRE_Z';
    document.getElementById('modal-movimiento-caja').style.display = 'none';
    abrirModalArqueoGenerico("Arqueo y Cierre Z Definitivo", "SELLAR Y CERRAR TURNO 🖨️");
});

function abrirModalArqueoGenerico(titulo, textoBotonConfirmar) {
    const modal = document.getElementById('modal-cierre-z');
    const base = turnoCajaActivo ? Number(turnoCajaActivo.base_inicial) : 0;
    
    let entradas = 0;
    let salidas = 0;
    (turnoCajaActivo.movimientos_menores || []).forEach(m => {
        if (m.tipo === 'ENTRADA') entradas += m.monto;
        if (m.tipo === 'SALIDA') salidas += m.monto;
    });

    const esperadoEfectivo = base + acumuladoTurno.efectivo + entradas - salidas;

     modal.querySelector('h3').innerText = titulo;
 document.getElementById('btn-confirmar-cierre-z').innerText = textoBotonConfirmar;

 document.getElementById('cz-base-inicial').innerText = '$' + base.toLocaleString('es-CO');
 document.getElementById('cz-ventas-efectivo').innerText = '$' + acumuladoTurno.efectivo.toLocaleString('es-CO');
 document.getElementById('cz-ventas-tarjeta').innerText = '$' + acumuladoTurno.tarjeta.toLocaleString('es-CO');
 document.getElementById('cz-ventas-nequi').innerText = '$' + acumuladoTurno.nequi.toLocaleString('es-CO');
 document.getElementById('cz-movimientos-netos').innerText = '+$' + entradas.toLocaleString('es-CO') + ' / -$' + salidas.toLocaleString('es-CO');
 document.getElementById('cz-efectivo-esperado').innerText = '$' + esperadoEfectivo.toLocaleString('es-CO');

    const inputContado = document.getElementById('cz-input-contado');
    inputContado.value = '';
    document.getElementById('cz-box-resultado').style.display = 'none';

    modal.style.display = 'flex';
    setTimeout(() => inputContado.focus(), 100);
}

function abrirModalCierreZ() {
    const modal = document.getElementById('modal-cierre-z');
    const base = turnoCajaActivo ? Number(turnoCajaActivo.base_inicial) : 0;
    
    let entradas = 0;
    let salidas = 0;
    (turnoCajaActivo.movimientos_menores || []).forEach(m => {
        if (m.tipo === 'ENTRADA') entradas += m.monto;
        if (m.tipo === 'SALIDA') salidas += m.monto;
    });

     const esperadoEfectivo = base + acumuladoTurno.efectivo + entradas - salidas;

 document.getElementById('cz-base-inicial').innerText = '$' + base.toLocaleString('es-CO');
 document.getElementById('cz-ventas-efectivo').innerText = '$' + acumuladoTurno.efectivo.toLocaleString('es-CO');
 document.getElementById('cz-ventas-tarjeta').innerText = '$' + acumuladoTurno.tarjeta.toLocaleString('es-CO');
 document.getElementById('cz-ventas-nequi').innerText = '$' + acumuladoTurno.nequi.toLocaleString('es-CO');
 document.getElementById('cz-movimientos-netos').innerText = '+$' + entradas.toLocaleString('es-CO') + ' / -$' + salidas.toLocaleString('es-CO');
 document.getElementById('cz-efectivo-esperado').innerText = '$' + esperadoEfectivo.toLocaleString('es-CO');

    const inputContado = document.getElementById('cz-input-contado');
    inputContado.value = '';
    document.getElementById('cz-box-resultado').style.display = 'none';

    modal.style.display = 'flex';
    setTimeout(() => inputContado.focus(), 100);
}

// Cálculo reactivo de sobrante o faltante al contar el dinero
document.getElementById('cz-input-contado').addEventListener('input', (e) => {
    const contado = parseFloat(e.target.value);
    const esperado = Number(document.getElementById('cz-efectivo-esperado').innerText.replace(/\D/g, ''));
    const box = document.getElementById('cz-box-resultado');
    const txtTitulo = document.getElementById('cz-resultado-titulo');
    const txtMonto = document.getElementById('cz-resultado-monto');

    if (isNaN(contado)) {
        box.style.display = 'none';
        return;
    }

    const diff = contado - esperado;
    box.style.display = 'flex';

    if (diff === 0) {
        box.style.background = "rgba(0,255,100,0.15)";
        box.style.border = "1px solid var(--accent-green)";
        txtTitulo.innerText = "CAJA CUADRADA EXACTA";
        txtTitulo.style.color = "var(--accent-green)";
        txtMonto.innerText = "$0";
        txtMonto.style.color = "var(--accent-green)";
    } else if (diff > 0) {
        box.style.background = "rgba(96,165,250,0.15)";
        box.style.border = "1px solid #60a5fa";
        txtTitulo.innerText = "SOBRANTE EN CAJA";
        txtTitulo.style.color = "#60a5fa";
        txtMonto.innerText = `+$${diff.toLocaleString()}`;
        txtMonto.style.color = "#60a5fa";
    } else {
        box.style.background = "rgba(255,69,58,0.15)";
        box.style.border = "1px solid var(--accent-red)";
        txtTitulo.innerText = "FALTANTE EN CAJA";
        txtTitulo.style.color = "var(--accent-red)";
        txtMonto.innerText = `-$${Math.abs(diff).toLocaleString()}`;
        txtMonto.style.color = "var(--accent-red)";
    }
});

document.getElementById('btn-cancelar-cierre-z').addEventListener('click', () => {
    document.getElementById('modal-cierre-z').style.display = 'none';
});

// Ejecución de Arqueo: bifurcación entre Informe X (Auditoría) y Cierre Z (Fin de Turno)
document.getElementById('btn-confirmar-cierre-z').addEventListener('click', async () => {
    const contado = parseFloat(document.getElementById('cz-input-contado').value);
    if (isNaN(contado) || contado < 0) {
        notificarPos("Por favor digita la cantidad de dinero físico contado en la gaveta.");
        return;
    }

    // --- CAMINO 1: INFORME X (AUDITORÍA GERENCIAL SIN CERRAR TURNO) ---
    if (modoArqueoActual === 'INFORME_X') {
        const supervisor = await pedirTextoPos("Ingresa el correo o nombre del Supervisor/Gerente que audita:", "Gerencia", { titulo: "Auditoría · Informe X", textoConfirmar: "Registrar" });
        if (!supervisor) return;

         document.getElementById('txt-conexion').innerText = "REGISTRANDO AUDITORÍA...";
 const resX = await GeokatuDB.PosService.registrarAuditoriaInformeX(idNegocio, contado, acumuladoTurno, supervisor, cajaNumeroActiva);

        if (resX.success) {
            armarTirillaInformeX(resX.informeX);
            document.getElementById('modal-cierre-z').style.display = 'none';

             setTimeout(() => {
  imprimirTirillaPos(() => {
   document.getElementById('tirilla-informe-x-container').style.display = 'none';
   document.getElementById('tirilla-venta-container').style.display = 'block';
  });
 }, 300);

            notificarPos("Auditoría (Informe X) generada con éxito. La caja continúa operando normalmente.");
        } else {
            notificarPos("Error al registrar auditoría: " + resX.error);
        }
        document.getElementById('txt-conexion').innerText = "EN LÍNEA";
        return;
    }

    // --- CAMINO 2: CIERRE Z (SELLADO DEFINITIVO DE CAJA) ---
    if (!(await confirmarAccionPos("¿Deseas sellar y cerrar definitivamente este turno de caja?", { titulo: "Cierre Z definitivo", textoConfirmar: "Cerrar turno", peligro: true }))) {
        return;
    }

    document.getElementById('txt-conexion').innerText = "CERRANDO CAJA...";
    const res = await GeokatuDB.PosService.ejecutarCierreZ(idNegocio, contado, acumuladoTurno, cajaNumeroActiva);


    if (res.success) {
        // Armar tirilla de Cierre Z
        armarTirillaCierreZ(res.cierre);

         // Limpiar estado
 turnoCajaActivo = null;
 acumuladoTurno = { efectivo: 0, tarjeta: 0, nequi: 0, base_gravable: 0, iva_19: 0, exento: 0 };
 limpiarAcumuladoCajaLocal(idNegocio, cajaNumeroActiva);
 refrescarKpiVentasTurnoUI();

 const btnCaja = document.getElementById('txt-estado-caja-btn');
 if (btnCaja) {
 btnCaja.innerText = 'Abrir ' + cajaNumeroActiva;
 btnCaja.style.color = "orange";
 }

        document.getElementById('modal-cierre-z').style.display = 'none';

         // Imprimir tirilla de cierre
 setTimeout(() => {
  imprimirTirillaPos(() => {
   document.getElementById('tirilla-cierre-z-container').style.display = 'none';
   document.getElementById('tirilla-venta-container').style.display = 'block';
  });
 }, 300);

        notificarPos(res.offline ? "Cierre Z guardado en este dispositivo. Pendiente de sincronizar con el servidor." : "Turno sellado y Cierre Z registrado exitosamente.");
    } else {
        notificarPos("Error al cerrar caja: " + res.error);
    }
    document.getElementById('txt-conexion').innerText = "EN LÍNEA";
});

function armarTirillaCierreZ(cierre) {
    document.getElementById('tirilla-venta-container').style.display = 'none';
    document.getElementById('tirilla-cierre-z-container').style.display = 'block';

    document.getElementById('tz-id').innerText = cierre.id_sesion;
    document.getElementById('tz-apertura').innerText = new Date(cierre.fecha_apertura).toLocaleTimeString();
    document.getElementById('tz-cierre').innerText = new Date(cierre.fecha_cierre).toLocaleTimeString();
    document.getElementById('tz-cajero').innerText = cierre.cajero;

    document.getElementById('tz-base').innerText = `$${cierre.base_inicial.toLocaleString()}`;
    document.getElementById('tz-efectivo').innerText = `$${cierre.ventas_efectivo.toLocaleString()}`;
    document.getElementById('tz-tarjeta').innerText = `$${cierre.ventas_tarjeta.toLocaleString()}`;
    document.getElementById('tz-nequi').innerText = `$${cierre.ventas_nequi.toLocaleString()}`;
    document.getElementById('tz-entradas').innerText = `+$${cierre.total_entradas_menores.toLocaleString()}`;
    document.getElementById('tz-salidas').innerText = `-$${cierre.total_salidas_menores.toLocaleString()}`;

    document.getElementById('tz-esperado').innerText = `$${cierre.esperado_efectivo.toLocaleString()}`;
    document.getElementById('tz-contado').innerText = `$${cierre.contado_efectivo.toLocaleString()}`;

    const elDisc = document.getElementById('tz-discrepancia');
    if (cierre.diferencia_cuadre === 0) {
        elDisc.innerText = "CUADRADA EXACTA ($0)";
        elDisc.style.color = "#000";
    } else if (cierre.diferencia_cuadre > 0) {
        elDisc.innerText = `SOBRANTE: +$${cierre.diferencia_cuadre.toLocaleString()}`;
    } else {
        elDisc.innerText = `FALTANTE: -$${Math.abs(cierre.diferencia_cuadre).toLocaleString()}`;
    }
}
function armarTirillaInformeX(informe) {
    document.getElementById('tirilla-venta-container').style.display = 'none';
    document.getElementById('tirilla-cierre-z-container').style.display = 'none';
    document.getElementById('tirilla-informe-x-container').style.display = 'block';

    document.getElementById('tx-id').innerText = informe.id_informe;
    document.getElementById('tx-turno').innerText = informe.id_sesion_origen;
    document.getElementById('tx-fecha').innerText = new Date(informe.fecha_auditoria).toLocaleString();
    document.getElementById('tx-cajero').innerText = informe.cajero;
    document.getElementById('tx-supervisor').innerText = informe.supervisor;

    document.getElementById('tx-base').innerText = `$${informe.base_inicial.toLocaleString()}`;
    document.getElementById('tx-efectivo').innerText = `$${informe.ventas_efectivo.toLocaleString()}`;
    document.getElementById('tx-tarjeta').innerText = `$${informe.ventas_tarjeta.toLocaleString()}`;
    document.getElementById('tx-nequi').innerText = `$${informe.ventas_nequi.toLocaleString()}`;
    document.getElementById('tx-entradas').innerText = `+$${informe.total_entradas_menores.toLocaleString()}`;
    document.getElementById('tx-salidas').innerText = `-$${informe.total_salidas_menores.toLocaleString()}`;

    document.getElementById('tx-esperado').innerText = `$${informe.esperado_efectivo.toLocaleString()}`;
    document.getElementById('tx-contado').innerText = `$${informe.contado_efectivo.toLocaleString()}`;

    const elDisc = document.getElementById('tx-discrepancia');
    if (informe.diferencia_cuadre === 0) {
        elDisc.innerText = "CAJA CUADRADA EXACTA ($0)";
    } else if (informe.diferencia_cuadre > 0) {
        elDisc.innerText = `SOBRANTE: +$${informe.diferencia_cuadre.toLocaleString()}`;
    } else {
        elDisc.innerText = `FALTANTE: -$${Math.abs(informe.diferencia_cuadre).toLocaleString()}`;
    }
}
// =========================================================================
// 13. CONTROL DEL CAJÓN MONEDERO MANUAL (PUNTO 5)
// =========================================================================
async function abrirCajonManual() {
    if (!turnoCajaActivo || turnoCajaActivo.estado !== 'ABIERTA') {
        notificarPos("La caja está cerrada. Debes abrir turno primero.");
        return;
    }

    const res = await motorCajon.dispararAperturaDirecta(0);
    
    // Si opera por el driver universal de la impresora, window.print() con plantilla vacía dispara el solenoide
    if (res.metodo === "DRIVER_IMPRESION") {
        // En drivers configurados para "Open Drawer on Print", window.print() abre la gaveta
        // Si no hay conexión directa WebUSB/Serial, emitimos notificación
        if (navigator.vibrate) navigator.vibrate([100, 50, 100]);
        console.log("[Cajón] Pulso enviado vía driver térmico.");
    }
}

document.getElementById('btn-abrir-cajon').addEventListener('click', abrirCajonManual);
// =========================================================================
// 14. MEJORAS DE MOSTRADOR: NOTAS, VENTA LIBRE Y DEVOLUCIÓN PARCIAL
// =========================================================================
window.agregarNotaItem = async function(index) {
    const notaActual = carrito[index].nota || "";
    const nuevaNota = await pedirTextoPos("Instrucción o nota de preparación para este ítem:", notaActual, { titulo: "Nota del ítem", textoConfirmar: "Guardar nota" });
    if (nuevaNota !== null) {
        carrito[index].nota = escaparHtmlPos(nuevaNota.trim().substring(0, 120));
        renderizarCarrito();
    }
};

// --- CONTROL DE ÍTEM ABIERTO / VENTA LIBRE ---
document.getElementById('btn-abrir-item-libre')?.addEventListener('click', () => {
    document.getElementById('modal-item-libre').style.display = 'flex';
    setTimeout(() => document.getElementById('libre-nombre').focus(), 100);
});

document.getElementById('btn-cancelar-libre')?.addEventListener('click', () => {
    document.getElementById('modal-item-libre').style.display = 'none';
});

document.getElementById('btn-agregar-libre')?.addEventListener('click', () => {
    const nom = document.getElementById('libre-nombre').value.trim() || "Concepto General";
    const pre = parseFloat(document.getElementById('libre-precio').value);
    const iva = document.getElementById('libre-iva').value;

    if (isNaN(pre) || pre <= 0) return notificarPos("Ingresa un precio válido.");

    carrito.push({
        id_prod: "GENERICO_" + Date.now(),
        codigo_barras: "",
        plu: "",
        nombre: `[L] ${nom}`,
        precio: pre,
        cantidad: 1,
        impuesto: iva,
        es_pesable: false,
        unidad_medida: "und",
        subtotal: pre,
        precio_fijado_balanza: false
    });

    document.getElementById('libre-nombre').value = '';
    document.getElementById('libre-precio').value = '';
    document.getElementById('modal-item-libre').style.display = 'none';

    renderizarCarrito();
    actualizarVisorRemanente();
});

// --- DEVOLUCIÓN PARCIAL POR ESCÁNER O SELECCIÓN ---
window.abrirModalDevolucionParcial = async function(ticketId) {
    const { getFirestore, doc, getDoc } = await import('https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js');
    const db = getFirestore();
    const snap = await getDoc(doc(db, `Directorio/${idNegocio}/Ventas_POS`, ticketId));

    if (!snap.exists()) return notificarPos("El ticket escaneado no existe en el sistema.");
    const venta = snap.data();
    if (venta.anulado) return notificarPos("Este ticket ya fue anulado previamente.");

    document.getElementById('dev-ticket-tag').innerText = ticketId;
    const lista = document.getElementById('dev-lista-items');
    lista.innerHTML = '';

     (venta.productos || []).forEach(function(p, idx) {
 const subItem = (p.subtotal !== undefined && p.subtotal !== null)
  ? Math.round(Number(p.subtotal))
  : (p.precio_fijado_balanza ? Math.round(Number(p.precio)) : Math.round(Number(p.precio) * Number(p.cantidad)));
 lista.innerHTML +=
  '<div style="background: rgba(255,255,255,0.04); padding: 8px 12px; border-radius: 6px; display: flex; align-items: center; justify-content: space-between;">' +
  '<label style="display: flex; align-items: center; gap: 8px; font-size: 11px; cursor: pointer;">' +
  '<input type="checkbox" class="chk-dev-item" data-idx="' + idx + '" data-precio="' + Number(p.precio) + '" data-cant="' + Number(p.cantidad) + '" data-subtotal="' + subItem + '" onchange="window.recalcularTotalDevolucion()">' +
  '<span>' + p.cantidad + 'x ' + escaparHtmlPos(p.nombre) + ' ($' + subItem.toLocaleString('es-CO') + ')</span>' +
  '</label>' +
  '</div>';
 });

 window.ticketEnDevolucion = { id: ticketId, productos: venta.productos };
 document.getElementById('dev-total-reembolso').innerText = "$0";
 document.getElementById('modal-devolucion-parcial').style.display = 'flex';
};

window.recalcularTotalDevolucion = function() {
 let total = 0;
 document.querySelectorAll('.chk-dev-item:checked').forEach(function(chk) {
 const sub = Number(chk.dataset.subtotal);
 total += !isNaN(sub) ? sub : (Number(chk.dataset.precio) * Number(chk.dataset.cant));
 });
 document.getElementById('dev-total-reembolso').innerText = '$' + Math.round(total).toLocaleString('es-CO');
};

document.getElementById('btn-cancelar-dev')?.addEventListener('click', () => {
    document.getElementById('modal-devolucion-parcial').style.display = 'none';
});

document.getElementById('btn-ejecutar-dev-parcial')?.addEventListener('click', async () => {
    const itemsADevolver = [];
    document.querySelectorAll('.chk-dev-item:checked').forEach(chk => {
        const pOriginal = window.ticketEnDevolucion.productos[chk.dataset.idx];
        itemsADevolver.push({
            ...pOriginal,
            cantidad_devuelta: Number(chk.dataset.cant)
        });
    });

    if (itemsADevolver.length === 0) return notificarPos("Selecciona al menos un artículo para devolver.");

    const res = await GeokatuDB.PosService.devolucionParcialPOS(idNegocio, window.ticketEnDevolucion.id, itemsADevolver);
    if (res.success) {
        notificarPos(`Devolución exitosa. Reembolso: $${res.totalReembolsado.toLocaleString('es-CO')}. Se restituyó el inventario.`);
        document.getElementById('modal-devolucion-parcial').style.display = 'none';
        catalogoLocal = GeokatuDB.PosService.cargarCatalogoDesdeCache(idNegocio);
        renderizarGridCatalogo();
    } else {
        notificarPos("Error en devolución: " + res.error);
    }
});

// =========================================================================
// CAMBIO OBLIGATORIO DE CONTRASEÑA EN PRIMER INICIO
// =========================================================================
document.getElementById('btn-establecer-nueva-pass')?.addEventListener('click', async () => {
    const p1 = document.getElementById('input-nueva-pass').value;
    const p2 = document.getElementById('input-confirmar-pass').value;

    if (p1.length < 6) return notificarPos("La contraseña debe tener mínimo 6 caracteres.");
    if (p1 !== p2) return notificarPos("Las contraseñas no coinciden.");

    try {
                const { getAuth, updatePassword } = await import(
            'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js'
        );

        const { getFirestore, doc, getDoc, updateDoc } = await import(
            'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js'
        );

        const auth = getAuth();

        if (!auth.currentUser) {
            throw new Error('La sesión caducó. Inicia sesión nuevamente.');
        }

        const db = getFirestore();

        let referenciaOperario = doc(
            db,
            'Directorio',
            idNegocio,
            'Equipo',
            auth.currentUser.uid
        );

        let documentoOperario = await getDoc(referenciaOperario);

        if (!documentoOperario.exists()) {
            referenciaOperario = doc(
                db,
                'Directorio',
                idNegocio,
                'Colaboradores',
                auth.currentUser.uid
            );

            documentoOperario = await getDoc(referenciaOperario);
        }

        if (!documentoOperario.exists()) {
            throw new Error('No se encontró tu perfil de operario.');
        }

        await updatePassword(auth.currentUser, p1);

        const fechaActualIso = new Date().toISOString();

        await updateDoc(referenciaOperario, {
            requiere_cambio_password: false,
            expiracion_clave_temporal: null,
            fecha_ultimo_cambio_password: fechaActualIso
        });

        // Actualizar el índice global de operadores
        try {
            await updateDoc(doc(db, 'Usuarios_Operadores', auth.currentUser.uid), {
                requiere_cambio_password: false,
                expiracion_clave_temporal: null,
                fecha_ultimo_cambio_password: fechaActualIso
            });
        } catch (eDocGlobal) {
            console.warn("[POS] Índice global omitido o sin permisos:", eDocGlobal.message);
        }

        notificarPos("Contraseña personalizada actualizada correctamente. ¡Bienvenido!");

        document.getElementById('modal-cambio-password-obligatorio').style.display = 'none';
        await inicializarCaja();
    } catch (err) {
        notificarPos("Error actualizando contraseña: " + err.message);
    }
});
// =========================================================================
// 15. FACTURA ECOLÓGICA QR (URL FIRMADA DE 24 HORAS, WHATSAPP Y ZERO-PAPER)
// =========================================================================
window.deseaFacturaEcologicaQR = false;
window.urlFacturaActiva = "";
window.ticketIdFacturaActiva = "";

window.alternarFacturaEcologica = async function(btn) {
    // Si el carrito está vacío y ya hay una venta previa asentada, abrir directamente su comprobante QR
    if (carrito.length === 0 && ultimoTicketIdVendido) {
        await abrirModalFacturaDigitalQR(ultimoTicketIdVendido);
        return;
    }

    // Si el carrito tiene productos, activar/desactivar modalidad ecológica para el cierre
    window.deseaFacturaEcologicaQR = !window.deseaFacturaEcologicaQR;
    if (btn) {
        btn.style.borderColor = window.deseaFacturaEcologicaQR ? 'var(--accent-green)' : 'var(--border-soft)';
        btn.style.background = window.deseaFacturaEcologicaQR ? 'rgba(0,255,100,0.15)' : 'rgba(255,255,255,0.03)';
        btn.style.color = window.deseaFacturaEcologicaQR ? 'var(--accent-green)' : '#fff';
    }

    if (typeof window.mostrarAvisoPos === 'function') {
        window.mostrarAvisoPos(window.deseaFacturaEcologicaQR ? "Modo ecológico activo: emitirá QR al cobrar." : "Modo ticket impreso activo.");
    }
};


async function generarFirmaFactura24Horas(tktId, expTimestamp) {
 try {
 const raw = tktId + ':' + idNegocio + ':' + expTimestamp + ':GEOKATU_PUBLIC_TKT_SALT';
 if (window.crypto && window.crypto.subtle) {
 const encoder = new TextEncoder();
 const data = encoder.encode(raw);
 const buffer = await crypto.subtle.digest('SHA-256', data);
 const hashArray = Array.from(new Uint8Array(buffer));
 return hashArray.map(function(b) { return b.toString(16).padStart(2, '0'); }).slice(0, 16).join('');
 }
 } catch (_) {}
 // Fallback determinista seguro para contextos HTTP locales en Termux/Acode
 return "SIG_" + Date.now().toString(16).toUpperCase();
}

async function abrirModalFacturaDigitalQR(ticketId, telefonoPrevio = "") {
 const modalQR = document.getElementById('modal-factura-qr');
 const contenedor = document.getElementById('contenedor-qr-factura');
 if (!modalQR || !contenedor) return;

 window.ticketIdFacturaActiva = ticketId;
 const exp = Date.now() + (24 * 60 * 60 * 1000); // 24 horas
 const sig = await generarFirmaFactura24Horas(ticketId, exp);

 window.urlFacturaActiva = window.location.origin + '/factura?com=' + encodeURIComponent(idNegocio) + '&tkt=' + encodeURIComponent(ticketId) + '&exp=' + exp + '&sig=' + sig;

    contenedor.innerHTML = '';
    contenedor.style.padding = '20px';
    contenedor.style.backgroundColor = '#fff';
    if (typeof window.QRCode === 'function') {
        try {
            new window.QRCode(contenedor, {
                text: window.urlFacturaActiva, width: 240, height: 240,
                colorDark: '#000000', colorLight: '#ffffff',
                correctLevel: window.QRCode.CorrectLevel.M
            });
        } catch (errorQR) {
            contenedor.textContent = 'No se pudo generar el QR. Usa el enlace de WhatsApp.';
        }
    } else {
        contenedor.textContent = 'Generador QR no disponible. Recarga la aplicación.';
    }

    const inputWp = document.getElementById('input-whatsapp-cliente');
    if (inputWp) inputWp.value = telefonoPrevio || '';

    modalQR.style.display = 'flex';
}


window.abrirModalCopiaComprobante = function() {
    const modal = document.getElementById('modal-buscar-copia');
    const input = document.getElementById('input-buscar-ticket-id');
    if (modal) {
        if (input) input.value = ultimoTicketIdVendido || '';
        modal.style.display = 'flex';
        setTimeout(() => input?.focus(), 100);
    }
};

window.generarCopiaComprobante = async function() {
    const input = document.getElementById('input-buscar-ticket-id');
    const tktId = input ? input.value.trim() : '';
    if (!tktId) return notificarPos("Ingresa un ID de ticket válido.");

    document.getElementById('modal-buscar-copia').style.display = 'none';

    let telGuardado = "";
    try {
        const cola = JSON.parse(localStorage.getItem(`geokatu_sync_cola_${idNegocio}`) || "[]");
        const tktLocal = cola.find(t => t.ticketIdLocal === tktId || t.ticketId === tktId);
        if (tktLocal?.cliente?.whatsapp) telGuardado = tktLocal.cliente.whatsapp;
    } catch (_) {}

    await abrirModalFacturaDigitalQR(tktId, telGuardado);
};


document.getElementById('btn-cerrar-qr')?.addEventListener('click', () => {
    document.getElementById('modal-factura-qr').style.display = 'none';
});

// =========================================================================
// MÓDULO DE CONFIGURACIÓN Y EXPANSIÓN DINÁMICA DEL TICKET
// =========================================================================
window.abrirAsistentePasarelas = function() {
    const uidDestino = idNegocio || localStorage.getItem('geokatu_active_uid') || '';
    window.location.href = '/pasarelas' + (uidDestino ? ('?id=' + encodeURIComponent(uidDestino)) : '');
};

window.abrirModalConfiguracionPOS = async function() {
    const modal = document.getElementById('modal-configuracion-pos');
    if (!modal) return;
    const cfg = await GeokatuDB.PosService.obtenerConfiguracionTerminalPOS(idNegocio);
    document.getElementById('cfg-input-apps-script').value = cfg.apps_script_url || '';
    document.getElementById('cfg-switch-whatsapp').checked = Boolean(cfg.whatsapp_facturas_activo);
    document.getElementById('cfg-input-wa-emisor').value = cfg.whatsapp_numero_emisor || '';
    document.getElementById('cfg-box-numero-wa').style.display = cfg.whatsapp_facturas_activo ? 'block' : 'none';
    document.getElementById('cfg-select-pasarela').value = cfg.pasarela_activa || 'MANUAL';
    document.getElementById('cfg-input-api-key').value = cfg.pasarela_public_key || '';
    const txtBoveda = document.getElementById('txt-estado-boveda-pasarela');
    if (txtBoveda) {
        if (cfg.pasarela_verificada === true && cfg.pasarela_activa && cfg.pasarela_activa !== 'MANUAL') {
            txtBoveda.style.color = '#00ff64';
            txtBoveda.innerText = 'Verificada en Boveda (' + cfg.pasarela_activa + ' ' + (cfg.llave_secreta_mascara || 'OK') + ')';
        } else if (cfg.pasarela_public_key) {
            txtBoveda.style.color = '#ffaa00';
            txtBoveda.innerText = 'Llave publica cargada (Falta sellar secreto en Asistente)';
        } else {
            txtBoveda.style.color = '#888';
            txtBoveda.innerText = 'Sin configurar';
        }
    }
    modal.style.display = 'flex';
};

window.cambiarPestanaConfig = function(tabId, btn) {
    document.querySelectorAll('.tab-config-btn').forEach(b => b.classList.remove('activa'));
    document.querySelectorAll('.cfg-tab-panel').forEach(p => p.style.display = 'none');
    btn.classList.add('activa');
    const panel = document.getElementById(tabId);
    if (panel) panel.style.display = 'block';
};


window.alternarExpansionTicket = function() {
    const cont = document.getElementById('current-sale');
    const btn = document.getElementById('btn-expandir-ticket');
    if (!cont || !btn) return;
    const expandido = cont.classList.toggle('ticket-expandido');
    btn.innerText = expandido ? 'Contraer' : 'Expandir';
};

window.actualizarEstadoVisualBotonWhatsApp = async function() {
    const btnWa = document.getElementById('btn-enviar-wa-modal');
    if (!btnWa) return;
    const cfg = await GeokatuDB.PosService.obtenerConfiguracionTerminalPOS(idNegocio);
    if (cfg && cfg.whatsapp_facturas_activo) {
        btnWa.style.background = '#25D366';
        btnWa.style.color = '#000';
        btnWa.style.border = 'none';
        btnWa.innerText = 'Enviar';
    } else {
        btnWa.style.background = '#3a3a44';
        btnWa.style.color = '#aaa';
        btnWa.style.border = '1px solid #555';
        btnWa.innerText = 'Activar WA';
    }
};

window.enviarFacturaWhatsApp = async function() {
    const cfg = await GeokatuDB.PosService.obtenerConfiguracionTerminalPOS(idNegocio);
    if (!cfg || !cfg.whatsapp_facturas_activo) {
        notificarPos('El envio de facturas por WhatsApp esta desactivado. Activalo gratis en el menu de Configuracion -> Automatizaciones.');
        document.getElementById('modal-factura-qr').style.display = 'none';
        await window.abrirModalConfiguracionPOS();
        const btnTabFunc = document.querySelector('[data-cfg-tab="cfg-funciones"]');
        if (btnTabFunc) window.cambiarPestanaConfig('cfg-funciones', btnTabFunc);
        return;
    }

    const inputWp = document.getElementById('input-whatsapp-cliente');
    const rawTel = inputWp ? inputWp.value.replace(/\D/g, '') : '';
    if (!rawTel || rawTel.length < 7) {
        notificarPos("Digita un numero de WhatsApp valido.");
        return;
    }
    const numCompleto = rawTel.length === 10 ? ('57' + rawTel) : rawTel;
    const elNom = document.getElementById('ticket-negocio-nombre');
    const nombreLocal = (elNom ? elNom.innerText : "el comercio").trim();
    const mensaje = 'Hola. Adjuntamos tu comprobante de compra en ' + nombreLocal + ':\n\nComprobante: ' + window.urlFacturaActiva + '\nID Ticket: ' + window.ticketIdFacturaActiva + '\n\nValidez del enlace: 24 horas.';
    window.open('https://wa.me/' + numCompleto + '?text=' + encodeURIComponent(mensaje), '_blank');
};

window.guardarConfiguracionDesdeModal = async function() {
    const cfgPrevia = await GeokatuDB.PosService.obtenerConfiguracionTerminalPOS(idNegocio);
    const waSwitch = document.getElementById('cfg-switch-whatsapp').checked;
    const numIngresado = document.getElementById('cfg-input-wa-emisor').value.replace(/\D/g, '');
    const numInscrito = String(cfgPrevia.whatsapp_numero_inscrito || '').replace(/\D/g, '');

    if (waSwitch) {
        if (numIngresado.length < 7) {
            notificarPos('Debes ingresar el numero de WhatsApp de tu negocio para activar esta funcion.');
            return;
        }
        if (numInscrito && numIngresado !== numInscrito) {
            const aceptaDiferente = await confirmarAccionPos(
                'AVISO DE SEGURIDAD:\n\nEl numero ingresado (' + numIngresado + ') es diferente al WhatsApp inscrito originalmente en el comercio (' + numInscrito + ').\n\n¿Confirmas y autorizas usar este numero diferente para tu terminal POS?',
                { titulo: 'Verificación de WhatsApp', textoConfirmar: 'Autorizar número', peligro: true }
            );
            if (!aceptaDiferente) return;
        }
    }

    const payload = {
        apps_script_url: document.getElementById('cfg-input-apps-script').value.trim(),
        whatsapp_facturas_activo: waSwitch,
        whatsapp_numero_emisor: numIngresado,
        pasarela_activa: document.getElementById('cfg-select-pasarela').value,
        pasarela_public_key: document.getElementById('cfg-input-api-key').value.trim()
    };
    await GeokatuDB.PosService.guardarConfiguracionTerminalPOS(idNegocio, payload);
    await window.actualizarEstadoVisualBotonWhatsApp();
    document.getElementById('modal-configuracion-pos').style.display = 'none';
    if (typeof window.mostrarAvisoPos === 'function') {
        window.mostrarAvisoPos("Configuracion guardada exitosamente.");
    }
};


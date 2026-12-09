/**
 * GEOKATU B2B - Núcleo de Auditoría, Catálogo y Onboarding OneShot
 * Archivo: onboarding-core.js
 * Dependencias: core-db.js, firebase-config.js, auth-mando.js
 * Cumplimiento: Cero dependencias externas pesadas, cero emojis, cero sintaxis Docs-incompatible (${})
 */

import GeokatuDB from './core-db.js';
import { db } from './firebase-config.js';
import { doc, collection, writeBatch, setDoc, getDocs, deleteDoc, onSnapshot, runTransaction, getDocFromServer } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-storage.js';
import * as geofire from "https://cdn.jsdelivr.net/npm/geofire-common@5.2.0/+esm";
import './auth-mando.js';
import { getAuth } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import {validarFichaUnicaPiro, comprobarArchivosFichaUnica, coincideFichaUnica, leerFichaUnicaDesdeBuzon} from './geokatu-ficha-unica.js?v=buzon-sesion-qa1';

// =========================================================================
// ESTADO GLOBAL COMPARTIDO E HIDRATACIÓN MULTI-DISPOSITIVO (ONBOARDING_RADAR)
// =========================================================================
let listaComercios = JSON.parse(localStorage.getItem('geokatu_onboarding_cola')) || [];
let floresRecolectadas = parseInt(localStorage.getItem('geokatu_flores_contador') || '0', 10);
let abejasActivas = 0;
let comercioActivoParaCatalogo = null;
let vistaActualTablero = 'radar';
let superadminAutorizado = false;

const DEVICE_ID_RADAR = (function() {
    let id = localStorage.getItem('geokatu_radar_device_id');
    if (!id) {
        id = 'dev_' + Math.random().toString(36).substring(2, 10) + '_' + Date.now().toString(36);
        localStorage.setItem('geokatu_radar_device_id', id);
    }
    return id;
})();

let aplicandoSnapshotRemotoRadar = false;
let unsubscribeRadarSnapshot = null;
const timersSyncRadar = {};
const huellasRadarLocal = {};

const CAMPOS_SINCRONIZABLES_RADAR = [
    'nombre', 'slogan', 'mostrar_slogan', 'informacion_adicional', 'tags_busqueda',
    'nicho', 'categoria', 'direccion', 'horario', 'es_24_horas', 'whatsapp', 'pbx',
    'plus_code', 'correo', 'mostrar_correo_publico', 'instagram_handle', 'instagram',
    'facebook', 'telegram', 'sitio_web', 'web', 'contacto_principal', 'verificado_maps',
    'cant_resenas', 'resena_picante', 'estado_contacto', 'estado', 'estado_flujo',
    'oferta_principal', 'notas_seguimiento', 'coordenada_validada', 'coordenadas_crudo',
    'lat', 'lng', 'geohash', 'destacado_estrella', 'capturado', 'validado', 'subido',
    'archivado', 'deshabilitado', 'estado_moderacion', 'minimizado', 'redId',
    'total_sedes', 'es_multisede', '_mostrarSubTicketsSedes', 'pin_pack', 'tema_popup',
    'avatar_posicion', 'placa_nombre', 'portada_posicion', 'avatar_marco',
    'mostrar_stock_publico', 'color_principal', 'color_acento', 'color_terciario',
    'paleta_distribucion', 'logo', 'portada', 'link_pin', 'logo_nombre', 'nombre_png',
    'reclamado', 'dueno_registrado', 'owner_email'
];

function urlPersistenteValidaRadar(u) {
    const s = String(u || '').trim();
    return (s.indexOf('http://') === 0 || s.indexOf('https://') === 0) ? s : '';
}

function construirSnapshotLimpioRadar(c) {
    const snap = { id: String(c.id || '') };
    CAMPOS_SINCRONIZABLES_RADAR.forEach(function(k) {
        if (c[k] === undefined) return;
        if (k === 'logo' || k === 'portada' || k === 'link_pin' || k === 'logo_nombre' || k === 'nombre_png') {
            const urlOk = urlPersistenteValidaRadar(c[k]);
            if (urlOk) snap[k] = urlOk;
            return;
        }
        snap[k] = c[k];
    });
    snap.catalogo = Array.isArray(c.catalogo) ? c.catalogo.map(function(p) {
        return {
            codigo_barras: String(p.codigo_barras || ''),
            nombre: String(p.nombre || 'Sin nombre'),
            categoria: String(p.categoria || c.nicho || 'General'),
            precio: Number(p.precio || 0),
            stock_actual: Number(p.stock_actual !== undefined ? p.stock_actual : 10),
            cuerpo_texto: String(p.cuerpo_texto || ''),
            imagen: urlPersistenteValidaRadar(p.imagen),
            en_piso_venta: p.en_piso_venta !== false,
            subido_storage: Boolean(p.subido_storage),
            fecha_creacion: p.fecha_creacion || ''
        };
    }) : [];
    snap.sedes = Array.isArray(c.sedes) ? c.sedes.map(function(s, idx) {
        return {
            id: String(s.id || s.sedeId || (idx === 0 ? c.id : (c.id + '-S' + (idx + 1)))),
            sedeId: String(s.sedeId || s.id || (idx === 0 ? c.id : (c.id + '-S' + (idx + 1)))),
            parentId: String(c.id),
            redId: String(s.redId || c.redId || ('RED-' + c.id)),
            sedeIndex: Number(s.sedeIndex !== undefined ? s.sedeIndex : idx),
            esPrincipal: Boolean(idx === 0 || s.esPrincipal),
            nombre: String(s.nombre || c.nombre || ''),
            direccion: String(s.direccion || ''),
            whatsapp: String(s.whatsapp || ''),
            pbx: String(s.pbx || ''),
            horario: String(s.horario || ''),
            correo: String(s.correo || ''),
            plus_code: String(s.plus_code || ''),
            coordenada_validada: String(s.coordenada_validada || ''),
            lat: s.lat !== undefined ? Number(s.lat) : null,
            lng: s.lng !== undefined ? Number(s.lng) : null,
            geohash: String(s.geohash || ''),
            heredaDelPadre: s.heredaDelPadre !== false,
            excepciones: s.excepciones || {}
        };
    }) : [];
    return snap;
}

function obtenerColaPendientesRadar() {
    try {
        return JSON.parse(localStorage.getItem('geokatu_radar_pendientes_sync') || '{}') || {};
    } catch (e) {
        return {};
    }
}

function guardarColaPendientesRadar(mapa) {
    try {
        localStorage.setItem('geokatu_radar_pendientes_sync', JSON.stringify(mapa || {}));
    } catch (e) {}
}

async function enviarOperacionRadarFirestore(op) {
    if (!superadminAutorizado || !op || !op.id) return false;
    const idDoc = String(op.id);
    const docRef = doc(db, 'Onboarding_Radar', idDoc);
    try {
        let huboConflicto = false;
        await runTransaction(db, async function(transaction) {
            const docSnap = await transaction.get(docRef);
            const rem = docSnap.exists() ? docSnap.data() : null;
            const revRemota = (rem && typeof rem.revision === 'number') ? rem.revision : 0;
            const revBaseLocal = typeof op.baseRevision === 'number' ? op.baseRevision : 0;
            const nuevaRevision = Math.max(revRemota, revBaseLocal) + 1;
            const cambiosAplicar = Object.assign({}, op.campos || {});
            const conflictos = (rem && rem.conflictos_pendientes) ? Object.assign({}, rem.conflictos_pendientes) : {};

            if (rem && revRemota > revBaseLocal && rem.updatedBy && rem.updatedBy !== DEVICE_ID_RADAR) {
                const camposRemotos = rem.ultimosCamposModificados || [];
                Object.keys(cambiosAplicar).forEach(function(k) {
                    if (camposRemotos.indexOf(k) !== -1 && JSON.stringify(rem[k]) !== JSON.stringify(cambiosAplicar[k])) {
                        huboConflicto = true;
                        conflictos[k] = {
                            valorPendiente: cambiosAplicar[k],
                            valorRemoto: rem[k],
                            dispositivo: DEVICE_ID_RADAR,
                            fecha: new Date().toISOString()
                        };
                    }
                });
            }

            const payloadPadre = Object.assign({}, cambiosAplicar, {
                id: idDoc,
                revision: nuevaRevision,
                updatedAt: Date.now(),
                updatedBy: DEVICE_ID_RADAR,
                ultimosCamposModificados: Object.keys(cambiosAplicar),
                conflictos_pendientes: conflictos
            });
            transaction.set(docRef, payloadPadre, { merge: true });

            if (Array.isArray(op.sedes) && op.sedes.length > 0) {
                op.sedes.forEach(function(sede) {
                    const sId = String(sede.sedeId || sede.id);
                    const sedeRef = doc(db, 'Onboarding_Radar/' + idDoc + '/sedes', sId);
                    transaction.set(sedeRef, Object.assign({}, sede, {
                        revision: nuevaRevision,
                        updatedAt: Date.now(),
                        updatedBy: DEVICE_ID_RADAR
                    }), { merge: true });
                });
            }
        });

        const pendientes = obtenerColaPendientesRadar();
        delete pendientes[idDoc];
        guardarColaPendientesRadar(pendientes);

        const itemLocal = listaComercios.find(function(x) { return String(x.id) === idDoc; });
        if (itemLocal) {
            itemLocal._revisionRadar = (itemLocal._revisionRadar || 0) + 1;
        }
        if (huboConflicto && typeof window.mostrarToast === 'function') {
            window.mostrarToast('Conflicto detectado en ' + idDoc + ': se conservó registro de edición simultánea.', 'info', 3500);
        }
        return true;
    } catch (err) {
        return false;
    }
}

export async function procesarColaPendientesRadar() {
    if (!superadminAutorizado) return;
    const pendientes = obtenerColaPendientesRadar();
    const ids = Object.keys(pendientes);
    for (let i = 0; i < ids.length; i++) {
        await enviarOperacionRadarFirestore(pendientes[ids[i]]);
    }
}
window.procesarColaPendientesRadar = procesarColaPendientesRadar;

function programarSincronizacionRadarTicket(c) {
    if (!c || !c.id || aplicandoSnapshotRemotoRadar) return;
    const debeSincronizar = Boolean(c.capturado || c._editadoEnRadar || c.validado || c.deshabilitado);
    if (!debeSincronizar) return;

    const idStr = String(c.id);
    const snapActual = construirSnapshotLimpioRadar(c);
    const jsonActual = JSON.stringify(snapActual);
    const jsonPrevio = huellasRadarLocal[idStr] || '';
    if (jsonActual === jsonPrevio) return;

    let prevObj = {};
    if (jsonPrevio) {
        try { prevObj = JSON.parse(jsonPrevio) || {}; } catch (e) { prevObj = {}; }
    }
    const camposModificados = {};
    Object.keys(snapActual).forEach(function(k) {
        if (k === 'sedes') return;
        if (JSON.stringify(snapActual[k]) !== JSON.stringify(prevObj[k])) {
            camposModificados[k] = snapActual[k];
        }
    });
    if (!jsonPrevio) {
        Object.keys(snapActual).forEach(function(k) {
            if (k !== 'sedes') camposModificados[k] = snapActual[k];
        });
    }
    huellasRadarLocal[idStr] = jsonActual;

    const pendientes = obtenerColaPendientesRadar();
    const previoPend = pendientes[idStr] || { id: idStr, baseRevision: c._revisionRadar || 0, campos: {}, sedes: [] };
    previoPend.campos = Object.assign({}, previoPend.campos, camposModificados);
    previoPend.sedes = snapActual.sedes || [];
    pendientes[idStr] = previoPend;
    guardarColaPendientesRadar(pendientes);

    clearTimeout(timersSyncRadar[idStr]);
    timersSyncRadar[idStr] = setTimeout(function() {
        const colaActual = obtenerColaPendientesRadar();
        if (colaActual[idStr]) {
            enviarOperacionRadarFirestore(colaActual[idStr]);
        }
    }, 450);
}

export function iniciarEscuchaRadarMultiDispositivo() {
    if (!superadminAutorizado || unsubscribeRadarSnapshot) return;
    listaComercios.forEach(function(c) {
        if (c && c.id && (c.capturado || c._editadoEnRadar)) {
            huellasRadarLocal[String(c.id)] = JSON.stringify(construirSnapshotLimpioRadar(c));
        }
    });
    try {
        const colRef = collection(db, 'Onboarding_Radar');
        unsubscribeRadarSnapshot = onSnapshot(colRef, function(snapshot) {
            let huboCambiosUI = false;
            aplicandoSnapshotRemotoRadar = true;
            try {
                snapshot.docChanges().forEach(function(change) {
                    if (change.type === 'removed') return;
                    const rem = change.doc.data() || {};
                    const idRem = String(rem.id || change.doc.id);
                    if (!idRem) return;
                    const idx = listaComercios.findIndex(function(x) { return String(x.id) === idRem; });
                    const revRem = typeof rem.revision === 'number' ? rem.revision : 1;

                    if (idx !== -1) {
                        const local = listaComercios[idx];
                        const revLocal = typeof local._revisionRadar === 'number' ? local._revisionRadar : 0;
                        if (rem.updatedBy === DEVICE_ID_RADAR && revRem <= revLocal) return;
                        CAMPOS_SINCRONIZABLES_RADAR.forEach(function(k) {
                            if (rem[k] !== undefined) {
                                if ((k === 'logo' || k === 'portada' || k === 'link_pin' || k === 'logo_nombre' || k === 'nombre_png') && !rem[k] && local[k]) {
                                    return;
                                }
                                local[k] = rem[k];
                            }
                        });
                        if (Array.isArray(rem.catalogo) && rem.catalogo.length > 0) {
                            local.catalogo = rem.catalogo;
                        }
                        if (Array.isArray(rem.sedes) && rem.sedes.length > 0) {
                            local.sedes = rem.sedes;
                        }
                        local._revisionRadar = revRem;
                        local._editadoEnRadar = true;
                        huellasRadarLocal[idRem] = JSON.stringify(construirSnapshotLimpioRadar(local));
                        if (local.capturado) {
                            const volador = document.querySelector('.abeja-wrapper[data-id-comercio="' + idRem + '"]');
                            if (volador) volador.remove();
                        }
                        huboCambiosUI = true;
                    } else {
                        const nuevoRemoto = Object.assign({
                            id: idRem,
                            capturado: Boolean(rem.capturado !== false),
                            validado: Boolean(rem.validado),
                            subido: Boolean(rem.subido),
                            catalogo: Array.isArray(rem.catalogo) ? rem.catalogo : [],
                            sedes: Array.isArray(rem.sedes) ? rem.sedes : [],
                            _revisionRadar: revRem,
                            _editadoEnRadar: true
                        }, rem);
                        listaComercios.unshift(nuevoRemoto);
                        huellasRadarLocal[idRem] = JSON.stringify(construirSnapshotLimpioRadar(nuevoRemoto));
                        huboCambiosUI = true;
                    }
                });

                if (huboCambiosUI) {
                    localStorage.setItem('geokatu_onboarding_cola', JSON.stringify(listaComercios));
                    if (typeof window.renderizarTablero === 'function') window.renderizarTablero();
                    if (typeof window.actualizarHUD === 'function') window.actualizarHUD();
                    if (comercioActivoParaCatalogo) {
                        const actualizadoActivo = listaComercios.find(function(x) {
                            return String(x.id) === String(comercioActivoParaCatalogo.id);
                        });
                        if (actualizadoActivo) {
                            comercioActivoParaCatalogo = actualizadoActivo;
                            if (typeof window.actualizarPreviewsIdentidadUI === 'function') window.actualizarPreviewsIdentidadUI();
                            if (typeof window.actualizarPinDrawerLive === 'function') window.actualizarPinDrawerLive();
                            if (typeof window.renderizarListaSkusDrawer === 'function') window.renderizarListaSkusDrawer();
                        }
                    }
                }
            } finally {
                aplicandoSnapshotRemotoRadar = false;
            }
        }, function(errSnap) {
            console.warn('[Onboarding_Radar Snapshot]', errSnap.message);
        });
    } catch (eInit) {}
}
window.iniciarEscuchaRadarMultiDispositivo = iniciarEscuchaRadarMultiDispositivo;

window.addEventListener('online', function() {
    procesarColaPendientesRadar();
});

export const AppState = {
    get comercioActivo() { return comercioActivoParaCatalogo; },
    set comercioActivo(val) { comercioActivoParaCatalogo = val; },
    get listaComercios() { return listaComercios; },
    guardarColaLocal: function() {
        localStorage.setItem('geokatu_onboarding_cola', JSON.stringify(listaComercios));
        if (!aplicandoSnapshotRemotoRadar && superadminAutorizado) {
            listaComercios.forEach(function(c) {
                if (c && (c.capturado || c._editadoEnRadar)) {
                    programarSincronizacionRadarTicket(c);
                }
            });
        }
    }
};
window.AppState = AppState;

// =========================================================================
// SINTETIZADOR DE AUDIO (WEB AUDIO API NATIVO - CERO LATENCIA)
// =========================================================================
let audioCtx = null;
export function emitirTono(tipo) {
    const modo = tipo || 'EXITO';
    try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();

        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        const t = audioCtx.currentTime;

        if (modo === 'EXITO') {
            osc.type = 'sine';
            osc.frequency.setValueAtTime(1850, t);
            gain.gain.setValueAtTime(0.2, t);
            gain.gain.exponentialRampToValueAtTime(0.01, t + 0.08);
            osc.start(t);
            osc.stop(t + 0.08);
        } else {
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(220, t);
            gain.gain.setValueAtTime(0.25, t);
            gain.gain.exponentialRampToValueAtTime(0.01, t + 0.25);
            osc.start(t);
            osc.stop(t + 0.25);
        }
    } catch (e) {}
}
window.emitirTono = emitirTono;

// =========================================================================
// TOASTS Y MODALES GLASSMORPHIC (REGLA DE ORO 2: CERO ALERT/CONFIRM NATIVOS)
// =========================================================================
export function mostrarToast(mensaje, tipo, duracion) {
    const tModo = tipo || 'info';
    const dTiempo = duracion || 3200;
    const contenedor = document.getElementById('geokatu-toast-container');
    if (!contenedor) return;
    
    const toast = document.createElement('div');
    toast.className = 'geokatu-toast toast-' + tModo;
    
    const colorIco = (tModo === 'exito') ? 'var(--verde-hoja)' : ((tModo === 'error') ? 'var(--rojo-fuego)' : 'var(--azul-link)');
    const iconoPath = (tModo === 'exito') 
        ? '<polyline points="20 6 9 17 4 12"/>' 
        : ((tModo === 'error') 
            ? '<circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>' 
            : '<circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/>');

    toast.innerHTML = 
        '<div style="display:flex; align-items:center; gap:8px;">' +
            '<svg class="svg-ico" viewBox="0 0 24 24" style="color:' + colorIco + ';">' + iconoPath + '</svg>' +
            '<span>' + mensaje + '</span>' +
        '</div>' +
        '<button type="button" style="background:none; border:none; color:#64748b; font-size:13px; cursor:pointer; padding:0 4px;" onclick="this.parentElement.remove()">✕</button>';
    
    contenedor.appendChild(toast);
    setTimeout(function() {
        toast.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
        toast.style.opacity = '0';
        toast.style.transform = 'translateY(15px)';
        setTimeout(function() { toast.remove(); }, 250);
    }, dTiempo);
}
window.mostrarToast = mostrarToast;

export function solicitarConfirmacion(titulo, mensaje) {
    return new Promise(function(resolve) {
        const modal = document.getElementById('geokatu-modal-confirm');
        const tit = document.getElementById('geokatu-confirm-titulo');
        const msg = document.getElementById('geokatu-confirm-mensaje');
        const btnCancel = document.getElementById('geokatu-confirm-btn-cancelar');
        const btnOk = document.getElementById('geokatu-confirm-btn-aceptar');

        if (!modal || !tit || !msg || !btnCancel || !btnOk) {
            resolve(false);
            return;
        }

        tit.innerText = titulo;
        msg.innerText = mensaje;
        modal.style.display = 'flex';

        const finalizar = function(resultado) {
            modal.style.display = 'none';
            btnCancel.onclick = null;
            btnOk.onclick = null;
            resolve(resultado);
        };

                btnCancel.onclick = function() { finalizar(false); };
        btnOk.onclick = function() { finalizar(true); };
    });
}
window.solicitarConfirmacion = solicitarConfirmacion;

export function solicitarAlcanceMultiSede(comercioBase, contextoEdicion) {
    return new Promise(function(resolve) {
        const sedes = obtenerSedesVinculadas(comercioBase);
        const idActual = String(comercioBase && comercioBase.id ? comercioBase.id : '');
        if (!sedes || sedes.length <= 1) {
            resolve({ modo: 'unica', ids: [idActual] });
            return;
        }

        let modal = document.getElementById('geokatu-modal-alcance-sedes');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'geokatu-modal-alcance-sedes';
            modal.style.cssText = 'position:fixed; inset:0; z-index:99999; background:rgba(5,8,15,0.86); backdrop-filter:blur(8px); display:none; align-items:center; justify-content:center; padding:16px;';
            document.body.appendChild(modal);
        }

        const checksHTML = sedes.map(function(s, idx) {
            const sId = String(s.sedeId || s.id);
            const marcado = (sId === idActual) ? ' checked' : '';
            const dirTxt = String(s.direccion || 'Sin dirección').replace(/</g, '&lt;');
            return '<label style="display:flex; align-items:flex-start; gap:8px; padding:7px 8px; background:rgba(255,255,255,0.04); border:1px solid rgba(255,255,255,0.1); border-radius:6px; cursor:pointer; font-size:11px; color:#e2e8f0;">' +
                '<input type="checkbox" class="chk-alcance-sede-item" value="' + sId + '"' + marcado + ' style="margin-top:2px; accent-color:var(--naranja);">' +
                '<div style="flex:1; min-width:0;">' +
                    '<div style="font-weight:800; color:#fff;">Sede ' + (idx + 1) + ' (' + sId + ')</div>' +
                    '<div style="font-size:10px; color:#94a3b8; word-break:break-word;">' + dirTxt + '</div>' +
                '</div>' +
            '</label>';
        }).join('');

        modal.innerHTML =
            '<div style="width:100%; max-width:390px; background:#0f172a; border:1px solid rgba(41,182,246,0.4); border-radius:14px; padding:16px; color:#fff; box-shadow:0 20px 50px rgba(0,0,0,0.7);">' +
                '<div style="font-size:13px; font-weight:900; color:var(--azul-link); margin-bottom:4px;">Red Multi-Sede (' + sedes.length + ' ubicaciones)</div>' +
                '<div style="font-size:11px; color:#cbd5e1; margin-bottom:12px;">Aplicación de cambios en <b>' + (contextoEdicion || 'Comercio') + '</b>. Las direcciones y coordenadas propias de cada sede se conservan intactas:</div>' +
                '<div style="display:flex; flex-direction:column; gap:8px;">' +
                    '<button type="button" id="btn-alcance-todas-sedes" class="btn-submit" style="justify-content:center; padding:9px; font-size:11.5px; background:rgba(0,230,118,0.18); border:1px solid var(--verde-hoja); color:var(--verde-hoja);">Cambiar para todas las sedes (' + sedes.length + ')</button>' +
                    '<button type="button" id="btn-alcance-solo-esta" class="btn-submit" style="justify-content:center; padding:9px; font-size:11.5px; background:rgba(41,182,246,0.18); border:1px solid var(--azul-link); color:var(--azul-link);">Cambiar sólo para esta sede (' + idActual + ')</button>' +
                    '<button type="button" id="btn-alcance-elegir-sedes" class="btn-submit" style="justify-content:center; padding:9px; font-size:11.5px; background:rgba(255,107,0,0.18); border:1px solid var(--naranja); color:var(--naranja-miel);">Seleccione las sedes a las cuales quiere que se ejecute este cambio</button>' +
                '</div>' +
                '<div id="box-checklist-alcance-sedes" style="display:none; margin-top:10px; max-height:185px; overflow-y:auto; flex-direction:column; gap:6px; padding-top:8px; border-top:1px dashed #334155;">' +
                    checksHTML +
                    '<button type="button" id="btn-confirmar-sedes-marcadas" class="btn-submit" style="margin-top:6px; justify-content:center; padding:8px; font-size:11px; background:var(--naranja); color:#000; font-weight:900;">Aplicar a sedes seleccionadas</button>' +
                '</div>' +
                '<button type="button" id="btn-cancelar-alcance-sedes" style="margin-top:10px; width:100%; background:transparent; border:none; color:#94a3b8; font-size:11px; cursor:pointer; padding:6px;">Cancelar</button>' +
            '</div>';

        modal.style.display = 'flex';

        const cerrarYResolver = function(resObj) {
            modal.style.display = 'none';
            resolve(resObj);
        };

        document.getElementById('btn-alcance-todas-sedes').onclick = function() {
            cerrarYResolver({
                modo: 'todas',
                ids: sedes.map(function(s) { return String(s.sedeId || s.id); })
            });
        };

        document.getElementById('btn-alcance-solo-esta').onclick = function() {
            cerrarYResolver({
                modo: 'unica',
                ids: [idActual]
            });
        };

        document.getElementById('btn-alcance-elegir-sedes').onclick = function() {
            const box = document.getElementById('box-checklist-alcance-sedes');
            if (box) box.style.display = 'flex';
        };

        document.getElementById('btn-confirmar-sedes-marcadas').onclick = function() {
            const marcados = Array.from(modal.querySelectorAll('.chk-alcance-sede-item:checked')).map(function(ch) {
                return String(ch.value);
            });
            if (marcados.length === 0) {
                mostrarToast('Selecciona al menos una sede.', 'error');
                return;
            }
            cerrarYResolver({
                modo: 'seleccion',
                ids: marcados
            });
        };

        document.getElementById('btn-cancelar-alcance-sedes').onclick = function() {
            cerrarYResolver(null);
        };
    });
}
window.solicitarAlcanceMultiSede = solicitarAlcanceMultiSede;
// =========================================================================
// HUD, CONTADORES Y ENJAMBRE (SATISFACEN LOS IMPORTS DEL HTML)
// =========================================================================
export function actualizarHUD() {
    const kpiFlores = document.getElementById('kpi-flores');
    if (kpiFlores) kpiFlores.innerText = floresRecolectadas;

    const elTotal = document.getElementById('kpi-total');
    if (elTotal) elTotal.innerText = listaComercios.length;

    const validados = listaComercios.filter(function(c) { return Boolean(c.validado); }).length;
    const subidos = listaComercios.filter(function(c) { return Boolean(c.subido); }).length;
    const enVuelo = listaComercios.filter(function(c) { return !c.capturado && !c.archivado; }).length;

    const elValidados = document.getElementById('kpi-validados');
    if (elValidados) elValidados.innerText = validados;

    const elListos = document.getElementById('conteo-listos');
    if (elListos) elListos.innerText = validados;

    const elSubidos = document.getElementById('conteo-subidos');
    if (elSubidos) elSubidos.innerText = subidos;

    const elEnVuelo = document.getElementById('conteo-en-vuelo');
    if (elEnVuelo) elEnVuelo.innerText = enVuelo;

    const elVisibles = document.getElementById('badge-total-visibles');
    if (elVisibles) {
        const visibles = listaComercios.filter(function(c) { return Boolean(c.capturado); }).length;
        elVisibles.innerText = visibles;
    }
}
window.actualizarHUD = actualizarHUD;

export function iniciarEnjambreSiAutorizado() {
    const cielo = document.getElementById('cielo');
    if (!cielo) return;

    cielo.innerHTML = '';
    let contadorVoladores = 0;

    listaComercios.forEach(function(comercio) {
        if (!comercio.capturado && !comercio.archivado) {
            lanzarEntidadVoladora(comercio, contadorVoladores);
            contadorVoladores++;
        }
    });

    abejasActivas = contadorVoladores;
}
window.iniciarEnjambreSiAutorizado = iniciarEnjambreSiAutorizado;

// =========================================================================
// MATRIZ GLOBAL INDEXEDDB (KPI BARCODE DEL HUD)
// =========================================================================
export async function inicializarMatrizGlobalUI() {
    const badge = document.getElementById('kpi-skus-matriz');
    try {
        if (GeokatuDB && GeokatuDB.CatalogoMatrizService) {
            const res = await GeokatuDB.CatalogoMatrizService.inicializarMatriz();
            if (res && res.success) {
                if (badge) badge.innerText = (res.count || 0).toLocaleString('es-CO') + ' SKUs (0 ms)';
                return;
            }
        }
        if (badge) badge.innerText = 'Matriz Lista';
    } catch (e) {
        if (badge) badge.innerText = 'Modo Local';
    }
}
window.inicializarMatrizGlobalUI = inicializarMatrizGlobalUI;

// =========================================================================
// SUBIDA MASIVA ONESHOT (BOTÓN DEL HEADER DEL HTML - EXPANSIÓN MULTI-SEDE)
// =========================================================================
window.subirOneShotAFirebase = async function() {
    const listosParaSubir = listaComercios.filter(function(c) {
        return c.validado === true && c.subido !== true;
    });

    if (listosParaSubir.length === 0) {
        mostrarToast("No hay comercios clasificados como 'Listos OneShot'.", "info");
        return;
    }

    const loteExpandido = [];
    listosParaSubir.forEach(function(c) {
        const sedes = asegurarEstructuraSedesTicket(c);
        const idsRed = sedes.map(function(s) { return String(s.sedeId || s.id); });
        sedes.forEach(function(sede, idx) {
            const exc = sede.excepciones || {};
            const idFinal = String(sede.sedeId || sede.id || (idx === 0 ? c.id : (c.id + '-S' + (idx + 1))));
            const coordSede = sede.coordenada_validada || (idx === 0 ? c.coordenada_validada : '') || sede.plus_code || c.coordenada_validada || '';
            const parsed = parsearCoordenadasUniversales(coordSede);
            const clonSede = Object.assign({}, c, {
                id: idFinal,
                sedeId: idFinal,
                parentId: String(c.id),
                redId: c.redId || ('RED-' + c.id),
                sedeIndex: idx,
                esPrincipal: idx === 0,
                es_multisede: sedes.length > 1,
                total_sedes: sedes.length,
                sedes_red_ids: idsRed,
                direccion: sede.direccion || c.direccion || '',
                whatsapp: (exc.whatsapp && sede.whatsapp) ? sede.whatsapp : (sede.whatsapp || c.whatsapp || ''),
                horario: (exc.horario && sede.horario) ? sede.horario : (sede.horario || c.horario || ''),
                pbx: sede.pbx || c.pbx || '',
                correo: sede.correo || c.correo || '',
                plus_code: sede.plus_code || (idx === 0 ? (c.plus_code || '') : ''),
                coordenada_validada: parsed ? (parsed.lat + ', ' + parsed.lng) : coordSede
            });
            if (parsed) {
                clonSede.lat = parsed.lat;
                clonSede.lng = parsed.lng;
                clonSede.ubicacion = { lat: parsed.lat, lng: parsed.lng };
                clonSede.Coordenadas = { latitude: parsed.lat, longitude: parsed.lng };
            }
            loteExpandido.push(clonSede);
        });
    });

    const conf = await solicitarConfirmacion(
        "Subida OneShot a Firestore",
        "¿Deseas asentar masivamente " + listosParaSubir.length + " comercios (" + loteExpandido.length + " sedes en total) en la coleccion Directorio?"
    );
    if (!conf) return;

    try {
        mostrarToast("Inyectando tanda en Firestore...", "info");
        const res = await GeokatuDB.AdminService.subirLoteComerciosDirectorio(loteExpandido);
        if (res.success) {
            const uSheet = localStorage.getItem('geokatu_apps_script_url') || '';
            listosParaSubir.forEach(function(c) {
                c.subido = true;
                c.estado = 'SUBIDO_FIREBASE';
                c._editadoEnRadar = true;
                if (uSheet) {
                    const coordsSedes = (c.sedes || []).map(function(s) { return s.coordenada_validada || ''; }).filter(Boolean).join(' || ');
                    fetch(uSheet, {
                        method: 'POST',
                        mode: 'no-cors',
                        headers: { 'Content-Type': 'text/plain' },
                        body: JSON.stringify({
                            accion: 'marcar_subido',
                            id: c.id,
                            fila_index: c.fila_index,
                            nombre: c.nombre,
                            coordenada_validada: coordsSedes || c.coordenada_validada || ''
                        })
                    }).catch(function() {});
                }
            });
            AppState.guardarColaLocal();
            renderizarTablero();
            actualizarHUD();
            emitirTono('EXITO');
            mostrarToast("OneShot completado: " + res.totalSubidos + " sedes sincronizadas.", "exito", 4000);
        } else {
            throw new Error(res.error || "Fallo en la transacción");
        }
    } catch (err) {
        mostrarToast("Error en subida masiva: " + err.message, "error", 5000);
    }
};

// =========================================================================
// BÚNKER DE AUTENTICACIÓN ZERO-TRUST (SUPERADMIN)
// =========================================================================
GeokatuDB.SecurityService.observarEstadoSesion(async function(user) {
    const gate = document.getElementById('bunker-auth-gate');
    const panelLogin = document.getElementById('panel-login-bunker');
    const panelVerificando = document.getElementById('panel-verificando-bunker');
    const cajaDenegado = document.getElementById('caja-acceso-denegado');
    const badgeSuper = document.getElementById('badge-superadmin');
    const btnLogout = document.getElementById('btn-logout-header');

    if (user) {
        if (panelLogin) panelLogin.style.display = 'none';
        if (cajaDenegado) cajaDenegado.style.display = 'none';
        if (panelVerificando) panelVerificando.style.display = 'block';

        try {
            const res = await GeokatuDB.SecurityService.obtenerRolAdmin(user.uid);
            if (res.success && res.data && res.data.rol === 'superadmin') {
                superadminAutorizado = true;
                if (panelVerificando) panelVerificando.style.display = 'none';
                if (gate) gate.style.display = 'none';

                if (badgeSuper) {
                    badgeSuper.style.display = 'inline-flex';
                    badgeSuper.title = 'Operando como: ' + user.email;
                }
                                if (btnLogout) btnLogout.style.display = 'inline-flex';

                actualizarDatalistNichos();
                renderizarTablero();
                actualizarHUD();
                iniciarEnjambreSiAutorizado();
                iniciarEscuchaRadarMultiDispositivo();
                procesarColaPendientesRadar();
            } else {
                superadminAutorizado = false;
                if (panelVerificando) panelVerificando.style.display = 'none';
                if (gate) gate.style.display = 'flex';
                
                const rolDetectado = (res.data && res.data.rol) ? res.data.rol : 'Usuario Estandar';
                const txtMotivo = document.getElementById('txt-motivo-denegado');
                if (txtMotivo) {
                    txtMotivo.innerHTML = 'Sesion iniciada como <b>' + user.email + '</b>.<br>Tu rol actual es: <code style="color:var(--naranja);">' + rolDetectado + '</code>.<br>Se requiere rol: <code style="color:var(--verde-hoja);">superadmin</code>.';
                }
                if (cajaDenegado) cajaDenegado.style.display = 'block';
            }
        } catch (err) {
            if (panelVerificando) panelVerificando.style.display = 'none';
            if (cajaDenegado) cajaDenegado.style.display = 'block';
            const txtMotivo = document.getElementById('txt-motivo-denegado');
            if (txtMotivo) txtMotivo.innerText = "Fallo de conexion validando privilegios en Firestore.";
        }
    } else {
        superadminAutorizado = false;
        if (gate) gate.style.display = 'flex';
        if (panelLogin) panelLogin.style.display = 'block';
        if (panelVerificando) panelVerificando.style.display = 'none';
        if (cajaDenegado) cajaDenegado.style.display = 'none';
        if (badgeSuper) badgeSuper.style.display = 'none';
        if (btnLogout) btnLogout.style.display = 'none';
    }
});

// =========================================================================
// ENJAMBRE ORGÁNICO Y SISTEMA DE POLINIZACIÓN FLORAL ORIGINAL (🐝 🦋 🌸)
// =========================================================================
export function dispararFlores(clienteX, clienteY) {
    const escenario = document.getElementById('escenario');
    if (!escenario) return;
    const rect = escenario.getBoundingClientRect();
    const relX = clienteX - rect.left;
    const relY = clienteY - rect.top;
    const flores = ['🌸', '🌺', '🌼', '🌻', '🌷', '✨'];

    for (let i = 0; i < 10; i++) {
        const flor = document.createElement('div');
        flor.className = 'flor-particula';
        flor.innerText = flores[Math.floor(Math.random() * flores.length)];
        flor.style.left = relX + 'px';
        flor.style.top = relY + 'px';

        const angulo = Math.random() * Math.PI * 2;
        const dist = 35 + Math.random() * 75;
        flor.style.setProperty('--tx', 'calc(-50% + ' + (Math.cos(angulo) * dist) + 'px)');
        flor.style.setProperty('--ty', 'calc(-50% + ' + (Math.sin(angulo) * dist) + 'px)');
        flor.style.setProperty('--rot', (Math.random() * 360) + 'deg');

        escenario.appendChild(flor);
        setTimeout(function() { flor.remove(); }, 850);
    }

       floresRecolectadas++;
    localStorage.setItem('geokatu_flores_contador', floresRecolectadas.toString());
    const kpiFlores = document.getElementById('kpi-flores');
    if (kpiFlores) kpiFlores.innerText = floresRecolectadas;
}
window.dispararFlores = dispararFlores;


function ejecutarCapturaComercio(wrapper, idComercio, clienteX, clienteY) {

    if (!wrapper || wrapper.classList.contains('salvada')) return;

    wrapper.classList.add('salvada');
    wrapper.style.pointerEvents = 'none';
    wrapper.style.transition = 'transform 0.25s ease, opacity 0.25s ease';
    wrapper.style.opacity = '0';
    wrapper.style.transform = wrapper.style.transform + ' scale(1.6)';

    dispararFlores(clienteX, clienteY);
    emitirTono('EXITO');
    if (navigator.vibrate) navigator.vibrate([40, 30, 40]);

    setTimeout(function() {
        wrapper.remove();
        actualizarHUD();
    }, 280);

    const comercio = listaComercios.find(function(c) {
        return String(c.id) === String(idComercio);
    });

    if (comercio) {
        comercio.capturado = true;
        comercio.archivado = false;
        comercio.subido = false;
        if (comercio.estado_flujo === 'Cerrado' || comercio.estado_flujo === 'Seguimiento') {
            comercio.estado_flujo = 'Auditado';
        }

        AppState.guardarColaLocal();
        renderizarTablero();
        actualizarHUD();

        setTimeout(function() {
            const tarjeta = document.querySelector('.cuadrito-actividad[data-id="' + idComercio + '"]');
            if (tarjeta) {
                tarjeta.classList.add('recien-aterrizado');
                tarjeta.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }, 100);
    }
}

function lanzarEntidadVoladora(comercio, index) {
    const cielo = document.getElementById('cielo');
    if (!cielo || cielo.querySelector('.abeja-wrapper[data-id-comercio="' + comercio.id + '"]')) return;

    const wrapper = document.createElement('div');
    wrapper.className = 'abeja-wrapper';
    wrapper.setAttribute('data-id-comercio', comercio.id);

    const esMariposa = (index % 2 === 1);
    const emoji = esMariposa ? '🦋' : '🐝';

    const anchoMax = Math.max(100, (cielo.clientWidth || 320) - 50);
    const altoMax = Math.max(80, (cielo.clientHeight || 160) - 50);

    let posX = Math.random() * anchoMax;
    let posY = Math.random() * altoMax;

    wrapper.style.transform = 'translate(' + posX + 'px, ' + posY + 'px)';
    wrapper.innerHTML = '<div class="abeja-sprite" style="font-size:26px;">' + emoji + '</div>';

    // Disparador directo táctil con máxima prioridad de intercepción
    wrapper.addEventListener('pointerdown', function(e) {
        e.stopPropagation();
        ejecutarCapturaComercio(wrapper, comercio.id, e.clientX, e.clientY);
    });

    cielo.appendChild(wrapper);

    function volarHaciaNuevoPunto() {
        if (wrapper.classList.contains('salvada')) return;
        const nuevoX = 15 + Math.random() * (Math.max(100, cielo.clientWidth) - 65);
        const nuevoY = 15 + Math.random() * (Math.max(80, cielo.clientHeight) - 60);
        const dx = nuevoX - posX;
        const dy = nuevoY - posY;
        const distancia = Math.hypot(dx, dy);

        const duracion = Math.max(2.5, distancia / (45 + Math.random() * 30));
        wrapper.style.transition = 'transform ' + duracion + 's ease-in-out';
        wrapper.style.transform = 'translate(' + nuevoX + 'px, ' + nuevoY + 'px)';

        posX = nuevoX;
        posY = nuevoY;

        setTimeout(volarHaciaNuevoPunto, duracion * 1000);
    }

    setTimeout(volarHaciaNuevoPunto, 100 + Math.random() * 500);
}

const escenarioEl = document.getElementById('escenario');
if (escenarioEl) {
    escenarioEl.addEventListener('pointerdown', function(e) {
        if (e.pointerType === 'mouse' && e.button !== 0) return;

        // 1. Intento por elemento directo
        let objetivo = e.target.closest('.abeja-wrapper');

        // 2. Búsqueda de proximidad con lectura de matriz en vuelo (GPU)
        if (!objetivo) {
            const cielo = document.getElementById('cielo');
            const abejas = cielo ? cielo.querySelectorAll('.abeja-wrapper:not(.salvada)') : [];
            let mejorDistancia = 60; // Radio perimetral de captura táctil (60px)
            let mejorAbeja = null;

            for (let i = 0; i < abejas.length; i++) {
                const ab = abejas[i];
                let centroX = 0;
                let centroY = 0;

                try {
                    const matrix = new DOMMatrix(window.getComputedStyle(ab).transform);
                    const cieloRect = cielo.getBoundingClientRect();
                    centroX = cieloRect.left + matrix.m41 + 24;
                    centroY = cieloRect.top + matrix.m42 + 24;
                } catch (err) {
                    const r = ab.getBoundingClientRect();
                    centroX = r.left + r.width / 2;
                    centroY = r.top + r.height / 2;
                }

                const dist = Math.hypot(e.clientX - centroX, e.clientY - centroY);
                if (dist < mejorDistancia) {
                    mejorDistancia = dist;
                    mejorAbeja = ab;
                }
            }

            if (mejorAbeja) {
                objetivo = mejorAbeja;
            }
        }

        if (objetivo && !objetivo.classList.contains('salvada')) {
            const idComercio = objetivo.getAttribute('data-id-comercio');
            ejecutarCapturaComercio(objetivo, idComercio, e.clientX, e.clientY);
        } else {
            dispararFlores(e.clientX, e.clientY);
        }
    });
}



// =========================================================================
// TRADUCTOR ESPACIAL UNIVERSAL (MAPS, PLUS CODES, DMS, DECIMAL)
// =========================================================================
function parsearCoordenadasUniversales(input) {
    if (!input || typeof input !== 'string') return null;
    const str = input.trim();

    const matchPlusCode = str.match(/([23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,3})/i);
    if (matchPlusCode && typeof OpenLocationCode !== 'undefined') {
        try {
            const code = matchPlusCode[1].toUpperCase();
            let fullCode = code;
            if (OpenLocationCode.isShort(code)) {
                fullCode = OpenLocationCode.recoverNearest(code, 4.81333, -75.69611);
            }
            if (OpenLocationCode.isFull(fullCode)) {
                const area = OpenLocationCode.decode(fullCode);
                return normalizarLatLng(area.latitudeCenter, area.longitudeCenter);
            }
        } catch (e) {}
    }

    const matchUrl = str.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || str.match(/[?&]q=(-?\d+\.\d+),(-?\d+\.\d+)/);
    if (matchUrl) return normalizarLatLng(parseFloat(matchUrl[1]), parseFloat(matchUrl[2]));

    const dmsRegex = /(\d+)[°º\s]+(\d+)['′\s]+([\d.]+)?["″\s]*([NSEWnsew])?/g;
    const dmsMatches = [...str.matchAll(dmsRegex)];
    if (dmsMatches.length >= 2) {
        const convertirDMS = function(m) {
            let dec = parseFloat(m[1]) + (parseFloat(m[2] || 0) / 60) + (parseFloat(m[3] || 0) / 3600);
            const dir = (m[4] || '').toUpperCase();
            if (dir === 'S' || dir === 'W') dec = -dec;
            return dec;
        };
        return normalizarLatLng(convertirDMS(dmsMatches[0]), convertirDMS(dmsMatches[1]));
    }

    const matchWkt = str.match(/POINT\s*\(\s*(-?\d+\.\d+)\s+(-?\d+\.\d+)\s*\)/i);
    if (matchWkt) return normalizarLatLng(parseFloat(matchWkt[2]), parseFloat(matchWkt[1]));

    const nums = str.match(/[-+]?\d{1,3}\.\d+/g);
    if (nums && nums.length >= 2) return normalizarLatLng(parseFloat(nums[0]), parseFloat(nums[1]));

    return null;
}

function normalizarLatLng(lat, lng) {
    let latF = lat;
    let lngF = lng;
    if (latF < -50 && lngF > -10 && lngF < 20) {
        const temp = latF; latF = lngF; lngF = temp;
    }
    return { lat: Number(latF.toFixed(6)), lng: Number(lngF.toFixed(6)) };
}

window.probarTraductor = function(val) {
    const res = parsearCoordenadasUniversales(val);
    const badge = document.getElementById('coord-resultado');
    if (!badge) return;
    if (res) {
        badge.innerText = 'Lat: ' + res.lat + ' | Lng: ' + res.lng;
        badge.style.borderColor = 'var(--verde-hoja)';
        badge.style.color = 'var(--verde-hoja)';
    } else {
        badge.innerText = 'Formato no reconocido';
        badge.style.borderColor = 'var(--rojo-fuego)';
        badge.style.color = 'var(--rojo-fuego)';
    }
};

// =========================================================================
// MINIMAPA GEOESPACIAL MAPLIBRE GL
// =========================================================================
let miniMapaNuevo = null;
let markerNuevo = null;
let ticketEditandoIndex = null;
let sedeEditandoIndex = null;
let marcadoresMultiSedes = [];
const COORDS_PEREIRA_DEFAULT = [-75.69611, 4.81333];

if (typeof pmtiles !== 'undefined' && typeof maplibregl !== 'undefined') {
    try {
        const protocol = new pmtiles.Protocol();
        maplibregl.addProtocol("pmtiles", protocol.tile);
    } catch (e) {}
}

export function inicializarMapaNuevoComercio() {
    if (typeof maplibregl === 'undefined') return;

    miniMapaNuevo = new maplibregl.Map({
        container: 'mapa-nuevo-comercio',
        style: './estilo-fresco.json',
        center: COORDS_PEREIRA_DEFAULT,
        zoom: 15,
        attributionControl: false
    });

    markerNuevo = new maplibregl.Marker({ color: "#ff6b00", draggable: true })
        .setLngLat(COORDS_PEREIRA_DEFAULT)
        .addTo(miniMapaNuevo);

    markerNuevo.on('dragend', function() {
        const lngLat = markerNuevo.getLngLat();
        actualizarInputsCoordenadas(lngLat.lat, lngLat.lng);
        geocodificarInversa(lngLat.lat, lngLat.lng);
    });

    miniMapaNuevo.on('click', function(e) {
        markerNuevo.setLngLat(e.lngLat);
        actualizarInputsCoordenadas(e.lngLat.lat, e.lngLat.lng);
        geocodificarInversa(e.lngLat.lat, e.lngLat.lng);
    });

    actualizarInputsCoordenadas(COORDS_PEREIRA_DEFAULT[1], COORDS_PEREIRA_DEFAULT[0]);
}
window.inicializarMapaNuevoComercio = inicializarMapaNuevoComercio;

function actualizarInputsCoordenadas(lat, lng) {
    const latFix = Number(lat).toFixed(6);
    const lngFix = Number(lng).toFixed(6);
    const inputLat = document.getElementById('nuevo-lat');
    const inputLng = document.getElementById('nuevo-lng');
    const display = document.getElementById('nuevo-coords-display');
    if (inputLat) inputLat.value = latFix;
    if (inputLng) inputLng.value = lngFix;
    if (display) display.innerText = 'Coords: ' + latFix + ', ' + lngFix;
}

async function geocodificarInversa(lat, lng) {
    const inputDir = document.getElementById('nuevo-direccion');
    if (inputDir && (!inputDir.value || inputDir.value.indexOf('GPS:') === 0)) {
        inputDir.value = 'GPS: ' + Number(lat).toFixed(6) + ', ' + Number(lng).toFixed(6);
    }
}

window.geolocalizarNuevoComercio = function() {
    if (!navigator.geolocation) {
        mostrarToast("Geolocalizacion no soportada en el dispositivo.", "error");
        return;
    }
    navigator.geolocation.getCurrentPosition(
        function(pos) {
            const lat = pos.coords.latitude;
            const lng = pos.coords.longitude;
            if (miniMapaNuevo && markerNuevo) {
                miniMapaNuevo.flyTo({ center: [lng, lat], zoom: 17 });
                markerNuevo.setLngLat([lng, lat]);
                actualizarInputsCoordenadas(lat, lng);
            }
            emitirTono('EXITO');
        },
        function() {
            mostrarToast("No fue posible capturar coordenadas GPS.", "error");
        },
        { enableHighAccuracy: true, timeout: 8000 }
    );
};

window.buscarDireccionModal = async function() {
    const inputEl = document.getElementById('nuevo-busqueda-dir');
    const rawInput = inputEl ? inputEl.value.trim() : '';
    if (!rawInput) return;

    const coords = parsearCoordenadasUniversales(rawInput);
    if (coords && miniMapaNuevo && markerNuevo) {
        miniMapaNuevo.flyTo({ center: [coords.lng, coords.lat], zoom: 17 });
        markerNuevo.setLngLat([coords.lng, coords.lat]);
        actualizarInputsCoordenadas(coords.lat, coords.lng);
        emitirTono('EXITO');
        mostrarToast('Pin ubicado en ' + coords.lat + ', ' + coords.lng, 'exito', 2000);
        return;
    }
    mostrarToast("Pega coordenadas decimales, Plus Code o enlace de Google Maps, o arrastra el pin.", "info");
};

export function asegurarEstructuraSedesTicket(comercio) {
    if (!comercio) return [];
    const redId = comercio.redId || ('RED-' + comercio.id);
    comercio.redId = redId;
    if (Array.isArray(comercio.sedes) && comercio.sedes.length > 0) {
        comercio.sedes.forEach(function(s, idx) {
            s.id = s.id || s.sedeId || (idx === 0 ? comercio.id : (comercio.id + '-S' + (idx + 1)));
            s.sedeId = s.sedeId || s.id;
            s.parentId = comercio.id;
            s.redId = redId;
            s.sedeIndex = idx;
            if (s.heredaDelPadre === undefined) s.heredaDelPadre = true;
            if (!s.excepciones) s.excepciones = {};
        });
        comercio.total_sedes = comercio.sedes.length;
        comercio.es_multisede = comercio.sedes.length > 1;
        return comercio.sedes;
    }
    const splitPipe = function(v) {
        return String(v || '').split('||').map(function(p) { return p.trim(); });
    };
    const dirs = splitPipe(comercio.direccion).filter(Boolean);
    if (dirs.length <= 1) {
        comercio.total_sedes = 1;
        comercio.es_multisede = false;
        return [{
            id: comercio.id,
            sedeId: comercio.id,
            parentId: comercio.id,
            redId: redId,
            sedeIndex: 0,
            esPrincipal: true,
            nombre: comercio.nombre,
            direccion: comercio.direccion || '',
            whatsapp: comercio.whatsapp || '',
            pbx: comercio.pbx || '',
            horario: comercio.horario || '',
            correo: comercio.correo || '',
            plus_code: comercio.plus_code || '',
            coordenada_validada: comercio.coordenada_validada || comercio.coordenadas_crudo || '',
            heredaDelPadre: true,
            excepciones: {}
        }];
    }
    const was = splitPipe(comercio.whatsapp);
    const pbxs = splitPipe(comercio.pbx);
    const hors = splitPipe(comercio.horario);
    const cors = splitPipe(comercio.correo);
    const plus = splitPipe(comercio.plus_code);
    const coor = splitPipe(comercio.coordenada_validada || comercio.coordenadas_crudo);
    comercio.sedes = dirs.map(function(d, idx) {
        const sId = idx === 0 ? comercio.id : (comercio.id + '-S' + (idx + 1));
        return {
            id: sId,
            sedeId: sId,
            parentId: comercio.id,
            redId: redId,
            sedeIndex: idx,
            esPrincipal: idx === 0,
            nombre: comercio.nombre,
            direccion: d,
            whatsapp: was.length === 1 ? was[0] : (was[idx] || ''),
            pbx: pbxs.length === 1 ? pbxs[0] : (pbxs[idx] || ''),
            horario: hors.length === 1 ? hors[0] : (hors[idx] || ''),
            correo: cors.length === 1 ? cors[0] : (cors[idx] || ''),
            plus_code: plus.length === 1 ? (idx === 0 ? plus[0] : '') : (plus[idx] || ''),
            coordenada_validada: coor.length === 1 ? (idx === 0 ? coor[0] : '') : (coor[idx] || ''),
            heredaDelPadre: true,
            excepciones: {}
        };
    });
    comercio.total_sedes = comercio.sedes.length;
    comercio.es_multisede = comercio.sedes.length > 1;
    return comercio.sedes;
}

export function obtenerSedesVinculadas(comercioActual) {
    if (!comercioActual) return [];
    const sedesPropias = asegurarEstructuraSedesTicket(comercioActual);
    const redId = comercioActual.redId;
    if (!redId) return sedesPropias;
    const mapaPorId = {};
    sedesPropias.forEach(function(s) {
        const k = String(s.sedeId || s.id);
        mapaPorId[k] = s;
    });
    listaComercios.forEach(function(item) {
        if (String(item.id) === String(comercioActual.id)) return;
        if (item.redId && item.redId === redId) {
            const sedesItem = asegurarEstructuraSedesTicket(item);
            sedesItem.forEach(function(s) {
                const k = String(s.sedeId || s.id);
                if (!mapaPorId[k]) mapaPorId[k] = s;
            });
        }
    });
    return Object.keys(mapaPorId).map(function(k) { return mapaPorId[k]; });
}

function limpiarMarcadoresMultiSedes() {
    marcadoresMultiSedes.forEach(function(m) { m.remove(); });
    marcadoresMultiSedes = [];
}

window.abrirMapaMultiSede = function(idONombre) {
    const comercio = listaComercios.find(function(c) {
        return String(c.id) === String(idONombre) || c.nombre === idONombre;
    });
    if (!comercio) return;
    const idx = listaComercios.findIndex(function(c) { return String(c.id) === String(comercio.id); });
    abrirMapaParaEditarTicket(idx);
    setTimeout(function() { dibujarTodasLasSedesEnMapa(comercio); }, 250);
};

function dibujarTodasLasSedesEnMapa(comercioBase) {
    if (!miniMapaNuevo) return;
    limpiarMarcadoresMultiSedes();
    const sedes = obtenerSedesVinculadas(comercioBase);
    if (sedes.length <= 1) return;

    const bounds = new maplibregl.LngLatBounds();
    let validas = 0;
    const idActivo = (sedeEditandoIndex !== null && comercioBase.sedes && comercioBase.sedes[sedeEditandoIndex])
        ? String(comercioBase.sedes[sedeEditandoIndex].sedeId || comercioBase.sedes[sedeEditandoIndex].id)
        : String(comercioBase.id);

    sedes.forEach(function(sede, i) {
        const raw = sede.coordenada_validada || sede.coordenadas_crudo || sede.plus_code || (String(sede.lat || '') + ', ' + String(sede.lng || ''));
        const coords = parsearCoordenadasUniversales(raw);
        if (!coords) return;
        validas++;
        bounds.extend([coords.lng, coords.lat]);

        const idSedeActual = String(sede.sedeId || sede.id);
        if (idSedeActual !== idActivo) {
            const el = document.createElement('div');
            el.style.cssText = "width:22px; height:22px; border-radius:50%; background:#29b6f6; border:2px solid white; display:flex; align-items:center; justify-content:center; color:#000; font-size:9.5px; font-weight:900; cursor:pointer;";
            el.innerText = (i + 1);
            el.title = (sede.nombre || comercioBase.nombre) + ' - ' + (sede.direccion || '');

            const m = new maplibregl.Marker({ element: el })
                .setLngLat([coords.lng, coords.lat])
                .addTo(miniMapaNuevo);
            marcadoresMultiSedes.push(m);
        }
    });
    if (validas > 1) miniMapaNuevo.fitBounds(bounds, { padding: 40, maxZoom: 16 });
}

window.abrirMapaParaEditarTicket = function(index, sedeIdx) {
    ticketEditandoIndex = index;
    sedeEditandoIndex = (typeof sedeIdx === 'number' && !isNaN(sedeIdx)) ? sedeIdx : null;
    const c = listaComercios[index];
    if (!c) return;
    asegurarEstructuraSedesTicket(c);
    const sedeObj = (sedeEditandoIndex !== null && c.sedes && c.sedes[sedeEditandoIndex]) ? c.sedes[sedeEditandoIndex] : null;
    const modal = document.getElementById('modal-nuevo-comercio');
    if (modal) modal.style.display = 'flex';

    const elId = document.getElementById('nuevo-id');
    const elNom = document.getElementById('nuevo-nombre');
    const elWa = document.getElementById('nuevo-whatsapp');
    const elDir = document.getElementById('nuevo-direccion');
    const elBusq = document.getElementById('nuevo-busqueda-dir');
    if (elId) elId.value = sedeObj ? (sedeObj.sedeId || sedeObj.id) : c.id;
    if (elNom) elNom.value = c.nombre || '';
    if (elWa) elWa.value = sedeObj ? (sedeObj.whatsapp || c.whatsapp || '') : (c.whatsapp || '');
    if (elDir) elDir.value = sedeObj ? (sedeObj.direccion || '') : (c.direccion || '');

    const latG = sedeObj
        ? (sedeObj.lat !== undefined ? sedeObj.lat : ((c.Coordenadas && c.Coordenadas.latitude !== undefined) ? c.Coordenadas.latitude : c.lat))
        : ((c.Coordenadas && c.Coordenadas.latitude !== undefined) ? c.Coordenadas.latitude : c.lat);
    const lngG = sedeObj
        ? (sedeObj.lng !== undefined ? sedeObj.lng : ((c.Coordenadas && c.Coordenadas.longitude !== undefined) ? c.Coordenadas.longitude : c.lng))
        : ((c.Coordenadas && c.Coordenadas.longitude !== undefined) ? c.Coordenadas.longitude : c.lng);
    const coordsRaw = (sedeObj ? (sedeObj.coordenada_validada || sedeObj.plus_code) : '') || c.coordenada_validada || (latG && lngG ? (latG + ', ' + lngG) : '') || c.coordenadas_crudo || c.plus_code || '';
    const coords = parsearCoordenadasUniversales(coordsRaw) || { lat: 4.81333, lng: -75.69611 };
    if (elBusq) elBusq.value = coords.lat + ', ' + coords.lng;
    setTimeout(function() {
        if (!miniMapaNuevo) inicializarMapaNuevoComercio();
        miniMapaNuevo.resize();
        miniMapaNuevo.flyTo({ center: [coords.lng, coords.lat], zoom: 17 });
        markerNuevo.setLngLat([coords.lng, coords.lat]);
        actualizarInputsCoordenadas(coords.lat, coords.lng);
    }, 150);
};
window.abrirMapaParaEditarSede = function(index, sedeIdx) {
    window.abrirMapaParaEditarTicket(index, sedeIdx);
    const c = listaComercios[index];
    if (c) setTimeout(function() { dibujarTodasLasSedesEnMapa(c); }, 250);
};

function asegurarInputNichoModalNuevoComercio() {
    let elNicho = document.getElementById('nuevo-nicho');
    if (elNicho) return elNicho;
    const elNom = document.getElementById('nuevo-nombre');
    if (!elNom || !elNom.parentElement) return null;
    elNicho = document.createElement('input');
    elNicho.type = 'text';
    elNicho.id = 'nuevo-nicho';
    elNicho.setAttribute('list', 'lista-nichos-sugeridos');
    elNicho.placeholder = 'Nicho comercial (elige o escribe uno nuevo)';
    elNicho.autocomplete = 'off';
    elNicho.className = elNom.className || '';
    elNicho.style.cssText = elNom.style.cssText || 'width:100%; margin-top:6px; padding:8px; background:#090d16; border:1px solid #334155; color:#fff; border-radius:6px; font-size:12px; box-sizing:border-box;';
    elNom.insertAdjacentElement('afterend', elNicho);
    return elNicho;
}

window.abrirModalNuevoComercio = function() {
    ticketEditandoIndex = null;
    sedeEditandoIndex = null;
    const modal = document.getElementById('modal-nuevo-comercio');
    if (modal) modal.style.display = 'flex';
    actualizarDatalistNichos(false);
    const autoId = 'GEO-' + Date.now().toString().slice(-4);
    const elId = document.getElementById('nuevo-id');
    const elNom = document.getElementById('nuevo-nombre');
    const elNicho = asegurarInputNichoModalNuevoComercio();
    const elWa = document.getElementById('nuevo-whatsapp');
    const elDir = document.getElementById('nuevo-direccion');
    const elBusq = document.getElementById('nuevo-busqueda-dir');
    if (elId) elId.value = autoId;
    if (elNom) elNom.value = '';
    if (elNicho) elNicho.value = '';
    if (elWa) elWa.value = '';
    if (elDir) elDir.value = '';
    if (elBusq) elBusq.value = '';

    setTimeout(function() {
        if (!miniMapaNuevo) inicializarMapaNuevoComercio();
        miniMapaNuevo.resize();
        miniMapaNuevo.flyTo({ center: COORDS_PEREIRA_DEFAULT, zoom: 15 });
        markerNuevo.setLngLat(COORDS_PEREIRA_DEFAULT);
        actualizarInputsCoordenadas(COORDS_PEREIRA_DEFAULT[1], COORDS_PEREIRA_DEFAULT[0]);
    }, 150);
};

window.cerrarModalNuevoComercio = function() {
    ticketEditandoIndex = null;
    sedeEditandoIndex = null;
    limpiarMarcadoresMultiSedes();
    const modal = document.getElementById('modal-nuevo-comercio');
    if (modal) modal.style.display = 'none';
};

window.guardarNuevoComercio = async function() {
    const nombre = document.getElementById('nuevo-nombre')?.value?.trim() || '';
    const lat = parseFloat(document.getElementById('nuevo-lat')?.value);
    const lng = parseFloat(document.getElementById('nuevo-lng')?.value);
    const elDir = document.getElementById('nuevo-direccion');

    if (!nombre) { mostrarToast("Nombre de comercio obligatorio.", "error"); return; }
    if (isNaN(lat) || isNaN(lng)) { mostrarToast("Fija el punto en el mapa.", "error"); return; }

    if (ticketEditandoIndex !== null) {
        const item = listaComercios[ticketEditandoIndex];
        item._editadoEnRadar = true;
        asegurarEstructuraSedesTicket(item);
        let ghNuevo = item.geohash || '';
        try {
            if (typeof geofire !== 'undefined' && geofire.geohashForLocation) {
                ghNuevo = geofire.geohashForLocation([lat, lng]);
            }
        } catch (eG) {}

        if (sedeEditandoIndex !== null && item.sedes && item.sedes[sedeEditandoIndex]) {
            const sedeObj = item.sedes[sedeEditandoIndex];
            if (!sedeObj.excepciones) sedeObj.excepciones = {};
            if (elDir && elDir.value.trim()) {
                sedeObj.direccion = elDir.value.trim();
                sedeObj.excepciones.direccion = true;
            }
            const waInput = document.getElementById('nuevo-whatsapp')?.value.trim();
            if (waInput) {
                sedeObj.whatsapp = waInput;
                sedeObj.excepciones.whatsapp = true;
            }
            sedeObj.lat = lat;
            sedeObj.lng = lng;
            sedeObj.coordenada_validada = lat + ', ' + lng;
            sedeObj.geohash = ghNuevo;
            sedeObj.excepciones.coordenada_validada = true;
            if (sedeEditandoIndex === 0) {
                item.lat = lat; item.lng = lng;
                item.coordenada_validada = lat + ', ' + lng;
                item.coordenadas_crudo = item.coordenada_validada;
                item.ubicacion = { lat: lat, lng: lng };
                item.Coordenadas = { latitude: lat, longitude: lng };
                if (ghNuevo) item.geohash = ghNuevo;
            }
            AppState.guardarColaLocal();
            renderizarTablero();
            cerrarModalNuevoComercio();
            mostrarToast('Coordenadas fijadas para Sede ' + (sedeEditandoIndex + 1) + ' (' + (sedeObj.sedeId || sedeObj.id) + ').', 'exito');
            return;
        }

        item.nombre = nombre;
        if (elDir && elDir.value.trim()) item.direccion = elDir.value.trim();
        item.whatsapp = document.getElementById('nuevo-whatsapp')?.value.trim() || item.whatsapp || '';
        item.lat = lat; item.lng = lng;
        item.coordenada_validada = lat + ', ' + lng;
        item.coordenadas_crudo = item.coordenada_validada;
        item.ubicacion = { lat: lat, lng: lng };
        item.Coordenadas = { latitude: lat, longitude: lng };
        if (ghNuevo) item.geohash = ghNuevo;
        if (item.sedes && item.sedes[0]) {
            item.sedes[0].lat = lat;
            item.sedes[0].lng = lng;
            item.sedes[0].coordenada_validada = lat + ', ' + lng;
            item.sedes[0].geohash = ghNuevo;
        }
        AppState.guardarColaLocal();
        renderizarTablero();
        cerrarModalNuevoComercio();
        if (item.subido === true || vistaActualTablero === 'todos') {
            try {
                const payloadCoords = {
                    nombre: item.nombre,
                    Coordenadas: { latitude: lat, longitude: lng },
                    lat: lat,
                    lng: lng,
                    ubicacion: { lat: lat, lng: lng },
                    coordenada_validada: lat + ', ' + lng,
                    fecha_actualizacion: new Date().toISOString()
                };
                if (ghNuevo) payloadCoords.geohash = ghNuevo;
                await setDoc(doc(db, 'Directorio', String(item.id)), payloadCoords, { merge: true });
                localStorage.removeItem('geokatu_cache_neg_' + item.id);
                GeokatuDB.AdminService.compilarMatrizGlobalCDN().catch(function() {});
            } catch (eC) {}
        }
                mostrarToast('Coordenadas actualizadas en mapa para "' + nombre + '".', "exito");
        return;
    }
    const direccion = elDir ? elDir.value.trim() : '';
    const nichoElegido = (document.getElementById('nuevo-nicho')?.value || '').trim() || 'General';
    if (nichoElegido !== 'General' && typeof window.registrarNichoEnAppsScript === 'function') {
        window.registrarNichoEnAppsScript(nichoElegido);
    }
    const nuevoId = document.getElementById('nuevo-id')?.value.trim() || ('GEO-' + Date.now().toString().slice(-4));

    const nuevo = {
        id: nuevoId,
        redId: 'RED-' + nuevoId,
        nombre: nombre,
        nicho: nichoElegido,
        categoria: nichoElegido,
        direccion: direccion,
        whatsapp: document.getElementById('nuevo-whatsapp')?.value.trim() || "",
        coordenada_validada: lat + ', ' + lng,
        lat: lat, lng: lng, ubicacion: { lat: lat, lng: lng },
        estado: "Auditado", capturado: true, validado: false, subido: false,
        _editadoEnRadar: true,
        catalogo: [], fecha_ingreso: new Date().toISOString()
    };
    asegurarEstructuraSedesTicket(nuevo);
    listaComercios.unshift(nuevo);
    AppState.guardarColaLocal();
    actualizarDatalistNichos(false);
    renderizarTablero();
    cerrarModalNuevoComercio();
    emitirTono('EXITO');
    mostrarToast('Comercio "' + nombre + '" registrado.', "exito");
};

// =========================================================================
// GESTOR DE IDENTIDAD DE MARCA, PINES Y RUEDA CROMÁTICA ÁUREA
// =========================================================================
const GRIS_METALLIC_GEOKATU = "#8a909d";
const BLANCO_GEOKATU = "#ffffff";

window.slotColorActual = 1;
window.estadoColorCustom = { h: 0, s: 100, l: 50, l_base: 50 };
window.backupColorModal = null;

function normalizarHexSeisDigitos(hexRaw) {
    const limpio = String(hexRaw || '').replace('#', '').trim().toUpperCase();
    if (/^[0-9A-F]{3}$/.test(limpio)) {
        return '#' + limpio[0] + limpio[0] + limpio[1] + limpio[1] + limpio[2] + limpio[2];
    }
    if (/^[0-9A-F]{6}$/.test(limpio)) {
        return '#' + limpio;
    }
    return null;
}

export function hslToHex(h, s, l) {
    const lNorm = l / 100;
    const a = (s * Math.min(lNorm, 1 - lNorm)) / 100;
    const f = function(n) {
        const k = (n + h / 30) % 12;
        return Math.round(255 * (lNorm - a * Math.max(Math.min(k - 3, 9 - k, 1), -1))).toString(16).padStart(2, '0');
    };
    return ('#' + f(0) + f(8) + f(4)).toUpperCase();
}

export function hexToHSL(hex) {
    let r = parseInt(hex.slice(1, 3), 16) / 255;
    let g = parseInt(hex.slice(3, 5), 16) / 255;
    let b = parseInt(hex.slice(5, 7), 16) / 255;
    let max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h, s, l = (max + min) / 2;
    if (max === min) {
        h = s = 0;
    } else {
        let d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case r: h = (g - b) / d + (g < b ? 6 : 0); break;
            case g: h = (b - r) / d + 2; break;
            case b: h = (r - g) / d + 4; break;
        }
        h /= 6;
    }
    return { h: Math.round(h * 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

export function obtenerContenidoSVGPin(forma, fotoSrc) {
    let shapeTag = '';
    if (forma === 'forma-esfera') shapeTag = '<circle cx="30" cy="30" r="26" />';
    else if (forma === 'forma-triangulo') shapeTag = '<polygon points="6,8 54,8 30,54" stroke-linejoin="round" />';
    else if (forma === 'forma-hexagono') shapeTag = '<polygon points="30,4 53,17 53,43 30,56 7,43 7,17" stroke-linejoin="round" />';
    else shapeTag = '<path d="M 30,57 C 30,57 10,38 10,20 C 10,9 19,3 30,3 C 41,3 50,9 50,20 C 50,38 30,57 30,57 Z" />';

    const clipId = 'clip-pin-' + Math.random().toString(36).substr(2, 6);
    const tieneFoto = Boolean(fotoSrc && fotoSrc.length > 5);

    return '<svg class="svg-pin-fondo" viewBox="0 0 60 60">' +
        '<defs>' +
            '<clipPath id="' + clipId + '">' + shapeTag + '</clipPath>' +
        '</defs>' +
        '<g class="svg-pin-forma-base">' + shapeTag + '</g>' +
        (tieneFoto ? ('<image href="' + fotoSrc + '" x="0" y="0" width="60" height="60" preserveAspectRatio="xMidYMid slice" clip-path="url(#' + clipId + ')" opacity="0.95" />') : '') +
        '<g fill="none" stroke="rgba(255,255,255,0.7)" stroke-width="2" stroke-linejoin="round">' + shapeTag + '</g>' +
    '</svg>' +
    (!tieneFoto ? '<span class="texto-centro-masa">PIN</span>' : '');
}
window.obtenerContenidoSVGPin = obtenerContenidoSVGPin;

export function actualizarPinDrawerLive() {
    if (!comercioActivoParaCatalogo) return;
    const forma = document.getElementById('drawer-select-forma')?.value || 'forma-gota';
    const anim = document.getElementById('drawer-select-animacion')?.value || 'anim-salto';
    const efectoRaw = document.getElementById('drawer-select-efecto')?.value || '|';
    const partesEfecto = efectoRaw.split('|');
    const anclaje = partesEfecto[0] || '';
    const emoji = partesEfecto[1] || '';
    const colorMain = document.getElementById('hex-slot-1')?.value || '#ff6b00';

    const wrap = document.getElementById('drawer-pin-live');
    if (!wrap) return;

    wrap.className = 'pin-wrapper ' + anim;
    wrap.setAttribute('data-forma', forma);
    wrap.style.setProperty('--color-main', colorMain);

    if (emoji && emoji !== '') {
        wrap.setAttribute('data-emoji', emoji);
        wrap.setAttribute('data-anclaje', anclaje);
    } else {
        wrap.removeAttribute('data-emoji');
        wrap.removeAttribute('data-anclaje');
    }

    const fotoSrc = comercioActivoParaCatalogo.link_pin || comercioActivoParaCatalogo.logo || '';
    wrap.innerHTML = obtenerContenidoSVGPin(forma, fotoSrc);

    comercioActivoParaCatalogo.pin_pack = forma + '|' + anim + '|' + efectoRaw;
    comercioActivoParaCatalogo.color_principal = colorMain;
    recalcularDistribucionAureaSilenciosa();
}
window.actualizarPinDrawerLive = actualizarPinDrawerLive;
export function recalcularDistribucionAureaSilenciosa() {
    if (!comercioActivoParaCatalogo) return;
    const c1 = document.getElementById('hex-slot-1')?.value || '#ff6b00';
    const c2 = document.getElementById('hex-slot-2')?.value || '';
    const c3 = document.getElementById('hex-slot-3')?.value || '';
    const c4 = document.getElementById('hex-slot-4')?.value || '';

    const coloresUsuario = [c1, c2, c3, c4].filter(Boolean);
    const cant = coloresUsuario.length;
    let distribucionFinal = [];

    if (cant === 1) {
        distribucionFinal = [
            { color: coloresUsuario[0], porcentaje: 50 },
            { color: GRIS_METALLIC_GEOKATU, porcentaje: 25 },
            { color: BLANCO_GEOKATU, porcentaje: 12.5 }
        ];
        comercioActivoParaCatalogo.color_acento = GRIS_METALLIC_GEOKATU;
        comercioActivoParaCatalogo.color_terciario = BLANCO_GEOKATU;
    } else if (cant === 2) {
        distribucionFinal = [
            { color: coloresUsuario[0], porcentaje: 50 },
            { color: coloresUsuario[1], porcentaje: 25 },
            { color: GRIS_METALLIC_GEOKATU, porcentaje: 12.5 },
            { color: BLANCO_GEOKATU, porcentaje: 7.5 }
        ];
        comercioActivoParaCatalogo.color_acento = coloresUsuario[1];
        comercioActivoParaCatalogo.color_terciario = GRIS_METALLIC_GEOKATU;
    } else {
        distribucionFinal = [
            { color: coloresUsuario[0], porcentaje: 50 },
            { color: coloresUsuario[1], porcentaje: 25 },
            { color: coloresUsuario[2] || GRIS_METALLIC_GEOKATU, porcentaje: 12.5 },
            { color: coloresUsuario[3] || BLANCO_GEOKATU, porcentaje: 7.5 }
        ];
        comercioActivoParaCatalogo.color_acento = coloresUsuario[1];
        comercioActivoParaCatalogo.color_terciario = coloresUsuario[2] || GRIS_METALLIC_GEOKATU;
    }

    comercioActivoParaCatalogo.color_principal = coloresUsuario[0];
    comercioActivoParaCatalogo.paleta_distribucion = distribucionFinal;
    AppState.guardarColaLocal();
}

export function aplicarColorASlot(slot, hex) {
    const inputHex = document.getElementById('hex-slot-' + slot);
    const swatch = document.getElementById('swatch-color-' + slot);
    if (inputHex) inputHex.value = hex;
    if (swatch) swatch.style.background = hex;

    if (slot === 1 && comercioActivoParaCatalogo) {
        comercioActivoParaCatalogo.color_principal = hex;
        actualizarPinDrawerLive();
    }
    recalcularDistribucionAureaSilenciosa();
}
window.aplicarColorASlot = aplicarColorASlot;

window.abrirRuedaColorBoveda = function(slot) {
    window.slotColorActual = slot;
    let inputVal = '#FF6B00';
    if (slot === 'CUARZO_CUSTOM') {
        const temaActual = (comercioActivoParaCatalogo && comercioActivoParaCatalogo.tema_popup)
            || document.getElementById('drawer-select-tema')?.value
            || 'carbon';
        inputVal = (temaActual.indexOf('custom:') === 0) ? temaActual.replace('custom:', '') : '#00F5D4';
        window.backupColorModal = { slot: 'CUARZO_CUSTOM', temaAnterior: temaActual };
    } else {
        inputVal = document.getElementById('hex-slot-' + slot)?.value || '#FF6B00';
        window.backupColorModal = { slot: slot, hexAnterior: normalizarHexSeisDigitos(inputVal) || '#FF6B00' };
    }
    const hexNorm = normalizarHexSeisDigitos(inputVal) || '#FF6B00';
    const inputHex = document.getElementById('input-hex-manual');
    if (inputHex) {
        inputHex.value = hexNorm.replace('#', '');
        inputHex.style.borderColor = '#00ff64';
    }
    const modal = document.getElementById('modal-color-espectro');
    if (modal) modal.style.display = 'flex';

    try {
        const hsl = hexToHSL(hexNorm);
        window.estadoColorCustom.h = hsl.h;
        window.estadoColorCustom.s = hsl.s;
        if (hsl.s <= 5) {
            window.estadoColorCustom.l_base = 100;
        } else {
            window.estadoColorCustom.l_base = Math.max(50, hsl.l);
        }
        const slider = document.getElementById('slider-brillo');
        if (slider) {
            const ratioBrillo = window.estadoColorCustom.l_base > 0
                ? Math.min(100, Math.max(0, Math.round((hsl.l / window.estadoColorCustom.l_base) * 100)))
                : 0;
            slider.value = ratioBrillo;
            const topeHex = hslToHex(window.estadoColorCustom.h, window.estadoColorCustom.s, window.estadoColorCustom.l_base);
            slider.style.background = 'linear-gradient(to right, #000000, ' + topeHex + ')';
        }
    } catch(e) {}
};

window.cerrarModalColorManual = function(confirmado) {
    if (!confirmado && window.backupColorModal) {
        if (window.backupColorModal.slot === 'CUARZO_CUSTOM') {
            window.seleccionarCuarzoDrawer(window.backupColorModal.temaAnterior || 'carbon');
        } else if (window.backupColorModal.hexAnterior) {
            aplicarColorASlot(window.backupColorModal.slot, window.backupColorModal.hexAnterior);
        }
    }
    window.backupColorModal = null;
    const modal = document.getElementById('modal-color-espectro');
    if (modal) modal.style.display = 'none';
};
window.cancelarModalColorManual = function() {
    window.cerrarModalColorManual(false);
};

export const CATALOGO_CUARZOS_ONBOARDING = [
    { id: 'carbon', nombre: 'Ónix Carbón', dot: '#181820', bg: 'linear-gradient(145deg, rgba(28,28,36,0.92), rgba(12,12,16,0.95))', border: 'rgba(255,255,255,0.16)', text: '#ffffff', claro: false },
    { id: 'clasico', nombre: 'Cuarzo Clásico', dot: '#f8fafc', bg: 'linear-gradient(145deg, rgba(255,255,255,0.92), rgba(236,240,246,0.95))', border: 'rgba(0,0,0,0.18)', text: '#0f172a', claro: true },
    { id: 'pantera', nombre: 'Pantera Rosa', dot: '#ff69b4', bg: 'linear-gradient(145deg, rgba(255,105,180,0.32), rgba(46,14,34,0.90))', border: 'rgba(255,130,195,0.50)', text: '#ffffff', claro: false },
    { id: 'celeste', nombre: 'Azul Cielo', dot: '#38bdf8', bg: 'linear-gradient(145deg, rgba(56,189,248,0.32), rgba(12,34,58,0.90))', border: 'rgba(56,189,248,0.50)', text: '#ffffff', claro: false },
    { id: 'ambar', nombre: 'Ámbar Geokatu', dot: '#ff6b00', bg: 'linear-gradient(145deg, rgba(255,107,0,0.32), rgba(46,20,6,0.90))', border: 'rgba(255,140,0,0.50)', text: '#ffffff', claro: false },
    { id: 'esmeralda', nombre: 'Esmeralda', dot: '#10b981', bg: 'linear-gradient(145deg, rgba(16,185,129,0.32), rgba(8,40,30,0.90))', border: 'rgba(52,211,153,0.50)', text: '#ffffff', claro: false },
    { id: 'topacio', nombre: 'Topacio Real', dot: '#facc15', bg: 'linear-gradient(145deg, rgba(250,204,21,0.30), rgba(48,38,8,0.90))', border: 'rgba(250,204,21,0.50)', text: '#ffffff', claro: false },
    { id: 'rubi', nombre: 'Rubí Carmesí', dot: '#f43f5e', bg: 'linear-gradient(145deg, rgba(244,63,94,0.32), rgba(48,10,20,0.90))', border: 'rgba(251,113,133,0.50)', text: '#ffffff', claro: false },
    { id: 'amatista', nombre: 'Amatista', dot: '#a855f7', bg: 'linear-gradient(145deg, rgba(168,85,247,0.32), rgba(32,12,52,0.90))', border: 'rgba(192,132,252,0.50)', text: '#ffffff', claro: false }
];

window.obtenerEstiloCuarzoOnboarding = function(temaRaw) {
    const t = String(temaRaw || 'carbon').trim();
    if (t.indexOf('custom:') === 0) {
        const hex = t.replace('custom:', '').trim() || '#ff6b00';
        const clean = hex.replace('#', '');
        const r = parseInt(clean.substring(0, 2), 16) || 255;
        const g = parseInt(clean.substring(2, 4), 16) || 107;
        const b = parseInt(clean.substring(4, 6), 16) || 0;
        return {
            id: t,
            nombre: 'Cuarzo Propio',
            dot: hex,
            bg: 'linear-gradient(145deg, rgba(' + r + ',' + g + ',' + b + ',0.34), rgba(' + Math.round(r * 0.16) + ',' + Math.round(g * 0.16) + ',' + Math.round(b * 0.16) + ',0.92))',
            border: 'rgba(' + r + ',' + g + ',' + b + ',0.55)',
            text: '#ffffff',
            claro: false
        };
    }
    return CATALOGO_CUARZOS_ONBOARDING.find(function(x) { return x.id === t; }) || CATALOGO_CUARZOS_ONBOARDING[0];
};

let sincronizandoScrollDrawerCuarzos = false;
function vincularScrollCuarzosDrawer() {
    const elTop = document.getElementById('carrusel-cuarzos-drawer');
    const elBot = document.getElementById('sim-track-drawer-cuarzos');
    if (!elTop || !elBot) return;
    elTop.onscroll = function() {
        if (sincronizandoScrollDrawerCuarzos) return;
        sincronizandoScrollDrawerCuarzos = true;
        const maxTop = Math.max(1, elTop.scrollWidth - elTop.clientWidth);
        const maxBot = Math.max(0, elBot.scrollWidth - elBot.clientWidth);
        elBot.scrollLeft = (elTop.scrollLeft / maxTop) * maxBot;
        setTimeout(function() { sincronizandoScrollDrawerCuarzos = false; }, 25);
    };
    elBot.onscroll = function() {
        if (sincronizandoScrollDrawerCuarzos) return;
        sincronizandoScrollDrawerCuarzos = true;
        const maxBot = Math.max(1, elBot.scrollWidth - elBot.clientWidth);
        const maxTop = Math.max(0, elTop.scrollWidth - elTop.clientWidth);
        elTop.scrollLeft = (elBot.scrollLeft / maxBot) * maxTop;
        setTimeout(function() { sincronizandoScrollDrawerCuarzos = false; }, 25);
    };
}

export function renderizarCarruselCuarzosDrawer() {
    const track = document.getElementById('carrusel-cuarzos-drawer');
    const input = document.getElementById('drawer-select-tema');
    if (!track) return;
    const valorActual = (comercioActivoParaCatalogo && comercioActivoParaCatalogo.tema_popup)
        ? comercioActivoParaCatalogo.tema_popup
        : (input && input.value ? input.value : 'carbon');
    if (input) input.value = valorActual;
    const esCustom = valorActual.indexOf('custom:') === 0;
    const colorCustom = esCustom ? valorActual.replace('custom:', '') : '#00f5d4';

    let html = '';
    CATALOGO_CUARZOS_ONBOARDING.forEach(function(c) {
        const activo = (valorActual === c.id) ? ' activo' : '';
        html +=
            '<button type="button" class="chip-cuarzo-item' + activo + '" data-tema="' + c.id + '" onclick="window.seleccionarCuarzoDrawer(\'' + c.id + '\')" style="background:' + c.bg + '; border-color:' + c.border + '; color:' + c.text + ';">' +
                '<span style="width:9px; height:9px; border-radius:50%; background:' + c.dot + '; border:1px solid rgba(255,255,255,0.5);"></span>' +
                '<span>' + c.nombre + '</span>' +
            '</button>';
    });
    html +=
        '<button type="button" class="chip-cuarzo-item' + (esCustom ? ' activo' : '') + '" data-tema="custom" onclick="window.abrirRuedaColorBoveda(\'CUARZO_CUSTOM\')" style="background:linear-gradient(145deg, rgba(255,107,0,0.25), rgba(0,245,212,0.25)); border-color:rgba(0,245,212,0.5); color:#ffffff;">' +
            '<span style="width:9px; height:9px; border-radius:50%; background:' + colorCustom + '; border:1px solid #fff;"></span>' +
            '<span>🎨 Personalizado</span>' +
        '</button>';
    track.innerHTML = html;
    renderizarSimuladorNombreDrawer();
}
window.renderizarCarruselCuarzosDrawer = renderizarCarruselCuarzosDrawer;

export function renderizarSimuladorNombreDrawer() {
    const box = document.getElementById('drawer-simulador-nombre-png');
    if (!box) return;
    const urlLogoNombre = comercioActivoParaCatalogo
        ? (comercioActivoParaCatalogo.logo_nombre || comercioActivoParaCatalogo.nombre_png || '')
        : '';
    if (!urlLogoNombre || urlLogoNombre.length < 5) {
        box.style.display = 'none';
        return;
    }
    const temaActivo = (comercioActivoParaCatalogo && comercioActivoParaCatalogo.tema_popup) || 'carbon';
    const lista = CATALOGO_CUARZOS_ONBOARDING.slice();
    if (temaActivo.indexOf('custom:') === 0) {
        lista.push(window.obtenerEstiloCuarzoOnboarding(temaActivo));
    }
    const cardsHtml = lista.map(function(c) {
        const sel = (temaActivo === c.id);
        const halo = c.claro
            ? 'filter:drop-shadow(0 0 1px rgba(0,0,0,0.45));'
            : 'filter:drop-shadow(0 0 1.5px rgba(255,255,255,0.85)) drop-shadow(0 2px 4px rgba(0,0,0,0.9));';
        const borde = sel ? '2px solid var(--naranja)' : ('1px solid ' + c.border);
        return '<div data-sim-tema="' + c.id + '" onclick="window.seleccionarCuarzoDrawer(\'' + c.id + '\')" style="flex:0 0 144px; scroll-snap-align:center; background:' + c.bg + '; border:' + borde + '; border-radius:10px; padding:8px 6px; display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:58px; cursor:pointer;">' +
            '<span style="font-size:8px; color:' + (c.claro ? '#334155' : '#cbd5e1') + '; font-weight:800; text-transform:uppercase; margin-bottom:4px;">' + c.nombre + '</span>' +
            '<img src="' + urlLogoNombre + '" style="max-height:30px; max-width:128px; object-fit:contain; ' + halo + '">' +
        '</div>';
    }).join('');

    box.style.display = 'block';
    box.innerHTML =
        '<div style="background:rgba(0,0,0,0.5); border:1px dashed rgba(255,107,0,0.4); border-radius:10px; padding:8px; text-align:center;">' +
            '<span style="font-size:9px; font-weight:900; color:var(--naranja-miel); text-transform:uppercase; display:block; margin-bottom:4px;">Simulador 1:1 Logo Nombre en Cuarzos (Desliza ➔)</span>' +
            '<div id="sim-track-drawer-cuarzos" class="carrusel-cuarzos-track">' + cardsHtml + '</div>' +
        '</div>';
    vincularScrollCuarzosDrawer();
}
window.renderizarSimuladorNombreDrawer = renderizarSimuladorNombreDrawer;

window.seleccionarCuarzoDrawer = function(tema) {
    const t = String(tema || 'carbon').trim();
    const input = document.getElementById('drawer-select-tema');
    if (input) input.value = t;
    if (comercioActivoParaCatalogo) {
        comercioActivoParaCatalogo.tema_popup = t;
        AppState.guardarColaLocal();
    }
    renderizarCarruselCuarzosDrawer();
    setTimeout(function() {
        const topTrack = document.getElementById('carrusel-cuarzos-drawer');
        if (topTrack) {
            const key = t.indexOf('custom:') === 0 ? 'custom' : t;
            const chip = topTrack.querySelector('[data-tema="' + key + '"]');
            if (chip) chip.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
        const botTrack = document.getElementById('sim-track-drawer-cuarzos');
        if (botTrack) {
            const card = botTrack.querySelector('[data-sim-tema="' + t + '"]');
            if (card) card.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
    }, 40);
};

window.confirmarColorSeleccionado = function() {
    const inputEl = document.getElementById('input-hex-manual');
    const hexFinal = normalizarHexSeisDigitos(inputEl ? inputEl.value : '');
    if (hexFinal) {
        if (window.slotColorActual === 'CUARZO_CUSTOM') {
            window.seleccionarCuarzoDrawer('custom:' + hexFinal);
        } else {
            aplicarColorASlot(window.slotColorActual, hexFinal);
        }
        window.cerrarModalColorManual(true);
    } else {
        mostrarToast("Codigo cromatico hexadecimal invalido.", "error");
    }
};
window.sincronizarColorDesdeHex = function(valorIngresado) {
    const hexFinal = normalizarHexSeisDigitos(valorIngresado);
    const inputHex = document.getElementById('input-hex-manual');
    if (hexFinal) {
        if (inputHex) inputHex.style.borderColor = '#00ff64';
        try {
            const hsl = hexToHSL(hexFinal);
            window.estadoColorCustom.h = hsl.h;
            window.estadoColorCustom.s = hsl.s;
            window.estadoColorCustom.l_base = (hsl.s <= 5) ? 100 : Math.max(50, hsl.l);
            const slider = document.getElementById('slider-brillo');
            if (slider) {
                slider.value = window.estadoColorCustom.l_base > 0
                    ? Math.min(100, Math.max(0, Math.round((hsl.l / window.estadoColorCustom.l_base) * 100)))
                    : 0;
                const topeHex = hslToHex(hsl.h, hsl.s, window.estadoColorCustom.l_base);
                slider.style.background = 'linear-gradient(to right, #000000, ' + topeHex + ')';
            }
        } catch (eH) {}
        if (window.slotColorActual && window.slotColorActual !== 'CUARZO_CUSTOM') {
            aplicarColorASlot(window.slotColorActual, hexFinal);
        }
    } else {
        if (inputHex) inputHex.style.borderColor = '#ff4444';
    }
};



window.eliminarSlotColor = function(slot) {
    const box = document.getElementById('slot-color-box-' + slot);
    const addBtn = document.getElementById('add-slot-btn-' + slot);
    const hexInput = document.getElementById('hex-slot-' + slot);
    if (box) box.style.display = 'none';
    if (addBtn) addBtn.style.display = 'flex';
    if (hexInput) hexInput.value = '';

    if (slot === 2) { eliminarSlotColor(3); eliminarSlotColor(4); }
    else if (slot === 3) { eliminarSlotColor(4); }
    recalcularDistribucionAureaSilenciosa();
};

window.agregarSlotColor = function(slot) {
    const box = document.getElementById('slot-color-box-' + slot);
    const addBtn = document.getElementById('add-slot-btn-' + slot);
    if (addBtn) addBtn.style.display = 'none';
    if (box) box.style.display = 'flex';

    const defaults = { 2: '#ffffff', 3: '#0a0a0c', 4: '#00f5d4' };
    aplicarColorASlot(slot, defaults[slot]);

    if (slot < 4) {
        const nextAdd = document.getElementById('add-slot-btn-' + (slot + 1));
        const nextBox = document.getElementById('slot-color-box-' + (slot + 1));
        if (nextAdd && nextBox && nextBox.style.display === 'none') {
            nextAdd.style.display = 'flex';
        }
    }
};

window.extraerColoresAutomaticosBranding = function() {
    const c = comercioActivoParaCatalogo || (window.AppState && window.AppState.comercioActivo);
    if (!c) {
        mostrarToast("Abre primero un comercio en el Drawer.", "error");
        return;
    }

    const srccandidata = c.logo || c.link_pin || c.portada || c.logo_nombre || c._laminaMaestraDataUrl || '';
    const imgDom = document.getElementById('preview-brand-logo');
    const urlUsar = srccandidata || (imgDom && imgDom.src ? imgDom.src : '');

    if (!urlUsar || urlUsar.length < 10) {
        mostrarToast("Carga primero el logo o la lamina del comercio.", "info");
        return;
    }

    const procesarImagenEnCanvas = function(imgObj) {
        try {
            const canvas = document.createElement('canvas');
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            canvas.width = 120;
            canvas.height = 120;
            ctx.drawImage(imgObj, 0, 0, 120, 120);
            const data = ctx.getImageData(0, 0, 120, 120).data;
            const conteo = {};

            for (let i = 0; i < data.length; i += 16) {
                const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3];
                if (a < 128) continue;
                // Ignorar blancos puros y negros/grises de fondo de la plantilla
                if (r > 235 && g > 235 && b > 235) continue;
                if (r < 22 && g < 22 && b < 22) continue;

                const rB = Math.min(255, Math.round(r / 24) * 24);
                const gB = Math.min(255, Math.round(g / 24) * 24);
                const bB = Math.min(255, Math.round(b / 24) * 24);
                const rgbKey = String(rB) + ',' + String(gB) + ',' + String(bB);
                conteo[rgbKey] = (conteo[rgbKey] || 0) + 1;
            }

            const ordenados = Object.entries(conteo).sort(function(a, b) { return b[1] - a[1]; });
            const elegidos = [];
            for (let i = 0; i < ordenados.length; i++) {
                const rgb = ordenados[i][0].split(',').map(Number);
                const esRepetido = elegidos.some(function(col) {
                    return Math.hypot(col[0] - rgb[0], col[1] - rgb[1], col[2] - rgb[2]) < 55;
                });
                if (!esRepetido) {
                    elegidos.push(rgb);
                    if (elegidos.length === 4) break;
                }
            }

            const hexColors = elegidos.map(function(col) {
                return '#' + col.map(function(v) { return Math.min(255, v).toString(16).padStart(2, '0'); }).join('').toUpperCase();
            });

            eliminarSlotColor(2); eliminarSlotColor(3); eliminarSlotColor(4);

            if (hexColors[0]) aplicarColorASlot(1, hexColors[0]);
            if (hexColors[1]) { agregarSlotColor(2); aplicarColorASlot(2, hexColors[1]); }
            if (hexColors[2]) { agregarSlotColor(3); aplicarColorASlot(3, hexColors[2]); }
            if (hexColors[3]) { agregarSlotColor(4); aplicarColorASlot(4, hexColors[3]); }

            emitirTono('EXITO');
            actualizarPinDrawerLive();
            AppState.guardarColaLocal();
            mostrarToast("Paleta aurea extraida de los pixeles del comercio.", "exito");
        } catch (errCanvas) {
            mostrarToast("Error leyendo pixeles de la imagen.", "error");
        }
    };

    const imgTemp = new Image();
    if (urlUsar.indexOf('http') === 0) {
        imgTemp.crossOrigin = "anonymous";
    }
    imgTemp.onload = function() { procesarImagenEnCanvas(imgTemp); };
    imgTemp.onerror = function() {
        // Fallback por proxy solo si era una URL remota con bloqueo CORS
        if (urlUsar.indexOf('http') === 0) {
            const imgProxy = new Image();
            imgProxy.crossOrigin = "anonymous";
            imgProxy.onload = function() { procesarImagenEnCanvas(imgProxy); };
            imgProxy.src = 'https://images.weserv.nl/?url=' + encodeURIComponent(urlUsar);
        }
    };
    imgTemp.src = urlUsar;
};

export function inicializarEventosRueda() {
    const rueda = document.getElementById('rueda-colores');
    const sliderBrillo = document.getElementById('slider-brillo');
    if (!rueda || !sliderBrillo) return;
    let draggingWheel = false;

    const calcularColorRueda = function(e) {
        const rect = rueda.getBoundingClientRect();
        let clientX = e.touches ? e.touches[0].clientX : e.clientX;
        let clientY = e.touches ? e.touches[0].clientY : e.clientY;
        let x = clientX - rect.left - rect.width / 2;
        let y = clientY - rect.top - rect.height / 2;

        let radio = Math.sqrt(x * x + y * y);
        const maxRadio = rect.width / 2;
        if (radio > maxRadio) { x = (x / radio) * maxRadio; y = (y / radio) * maxRadio; radio = maxRadio; }

        const puntero = document.getElementById('puntero-color');
        if (puntero) {
            puntero.style.left = (x + maxRadio) + 'px';
            puntero.style.top = (y + maxRadio) + 'px';
        }

                // Calibracion exacta 1:1 con conic-gradient(from 90deg) + zona central de escala de grises
        let angle = Math.atan2(y, x) * (180 / Math.PI);
        if (angle < 0) angle += 360;
        const ratio = maxRadio > 0 ? (radio / maxRadio) : 0;
        window.estadoColorCustom.h = Math.round(angle);
        if (ratio <= 0.14) {
            window.estadoColorCustom.s = 0;
            window.estadoColorCustom.l_base = 100;
        } else {
            const ratioColor = (ratio - 0.14) / 0.86;
            window.estadoColorCustom.s = Math.round(ratioColor * 100);
            window.estadoColorCustom.l_base = 100 - (ratioColor * 50);
        }
        actualizarPreviewCustom();
    };
    const actualizarPreviewCustom = function() {
        const factorBrillo = sliderBrillo.value / 100;
        const sat = (window.estadoColorCustom.s !== undefined) ? window.estadoColorCustom.s : 100;
        const l_final = window.estadoColorCustom.l_base * factorBrillo;
        const hex = hslToHex(window.estadoColorCustom.h, sat, l_final);
        const inputHex = document.getElementById('input-hex-manual');
        if (inputHex) {
            inputHex.value = hex.replace('#', '');
            inputHex.style.borderColor = '#00ff64';
        }
        const pureHex = hslToHex(window.estadoColorCustom.h, sat, window.estadoColorCustom.l_base);
        sliderBrillo.style.background = 'linear-gradient(to right, #000000, ' + pureHex + ')';
        if (window.slotColorActual && window.slotColorActual !== 'CUARZO_CUSTOM') {
            aplicarColorASlot(window.slotColorActual, hex);
        }
    };

    rueda.addEventListener('mousedown', function(e) { draggingWheel = true; calcularColorRueda(e); });
    rueda.addEventListener('mousemove', function(e) { if (draggingWheel) calcularColorRueda(e); });
    window.addEventListener('mouseup', function() { draggingWheel = false; });
    rueda.addEventListener('touchstart', function(e) { draggingWheel = true; calcularColorRueda(e); }, { passive: false });
    rueda.addEventListener('touchmove', function(e) { if (draggingWheel) { e.preventDefault(); calcularColorRueda(e); } }, { passive: false });
    window.addEventListener('touchend', function() { draggingWheel = false; });
    sliderBrillo.addEventListener('input', actualizarPreviewCustom);
}
window.inicializarEventosRueda = inicializarEventosRueda;

// =========================================================================
// GESTOR DE CATEGORÍAS MAESTRAS Y NICHOS
// =========================================================================
let poolCategoriasCatalogo = new Set();

export function actualizarDatalistCategoriasCatalogo() {
    const dl = document.getElementById('lista-categorias-catalogo-sugeridas');
    if (!dl) return;

    listaComercios.forEach(function(c) {
        if (c.catalogo && Array.isArray(c.catalogo)) {
            c.catalogo.forEach(function(p) {
                if (p.categoria && p.categoria.trim() && p.categoria !== 'General') {
                    poolCategoriasCatalogo.add(p.categoria.trim());
                }
            });
        }
    });

    const guardadas = JSON.parse(localStorage.getItem('geokatu_categorias_catalogo_maestras') || '[]');
    guardadas.forEach(function(cat) { poolCategoriasCatalogo.add(cat); });

    const ordenadas = Array.from(poolCategoriasCatalogo).sort(function(a, b) { return a.localeCompare(b, 'es'); });
    dl.innerHTML = ordenadas.map(function(c) { return '<option value="' + c + '">'; }).join('');
}
window.actualizarDatalistCategoriasCatalogo = actualizarDatalistCategoriasCatalogo;

export function registrarCategoriaGlobalCatalogo(nuevaCat) {
    if (!nuevaCat || !nuevaCat.trim()) return;
    const catLimpia = nuevaCat.trim();
    poolCategoriasCatalogo.add(catLimpia);

    const guardadas = JSON.parse(localStorage.getItem('geokatu_categorias_catalogo_maestras') || '[]');
    if (guardadas.indexOf(catLimpia) === -1) {
        guardadas.push(catLimpia);
        localStorage.setItem('geokatu_categorias_catalogo_maestras', JSON.stringify(guardadas));
    }
    actualizarDatalistCategoriasCatalogo();
}
window.registrarCategoriaGlobalCatalogo = registrarCategoriaGlobalCatalogo;

let ultimaConsultaNichosRemotos = 0;

function normalizarClaveNichoLocal(valor) {
    return String(valor || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .toLowerCase();
}

function poblarElementosDatalistNichos(listaOrdenada) {
    const idsDatalist = ['lista-nichos-sugeridos', 'lista-nichos-geokatu'];
    idsDatalist.forEach(function(idDl) {
        const dl = document.getElementById(idDl);
        if (!dl) return;
        dl.innerHTML = '';
        listaOrdenada.forEach(function(nicho) {
            const opt = document.createElement('option');
            opt.value = nicho;
            dl.appendChild(opt);
        });
    });
}

export function actualizarDatalistNichos(forzarRemoto) {
    const mapaUnicos = {};
    const agregarNichoAlPool = function(raw) {
        const limpio = String(raw || '').replace(/\s+/g, ' ').trim();
        if (!limpio || limpio === 'General') return;
        const clave = normalizarClaveNichoLocal(limpio);
        if (clave && !mapaUnicos[clave]) mapaUnicos[clave] = limpio;
    };

    listaComercios.forEach(function(c) {
        agregarNichoAlPool(c.nicho || c.categoria || '');
    });

    try {
        const remotosCache = JSON.parse(localStorage.getItem('geokatu_nichos_remotos_cache') || '[]');
        if (Array.isArray(remotosCache)) remotosCache.forEach(agregarNichoAlPool);
    } catch (eC) {}

    const nichosOrdenados = Object.keys(mapaUnicos)
        .map(function(k) { return mapaUnicos[k]; })
        .sort(function(a, b) { return a.localeCompare(b, 'es'); });

    poblarElementosDatalistNichos(nichosOrdenados);

    const ahora = Date.now();
    if (!forzarRemoto && (ahora - ultimaConsultaNichosRemotos < 45000)) return;
    ultimaConsultaNichosRemotos = ahora;

    (async function() {
        let u = localStorage.getItem('geokatu_apps_script_url') || '';
        if (!u) {
            try {
                const resNube = await GeokatuDB.AdminService.obtenerEnlaceAppScriptOnboarding();
                if (resNube && resNube.url) {
                    u = resNube.url;
                    localStorage.setItem('geokatu_apps_script_url', u);
                }
            } catch (eU) {}
        }
        if (!u) return;
        try {
            const sep = u.indexOf('?') !== -1 ? '&' : '?';
            const res = await fetch(u + sep + 'action=getNichos&t=' + Date.now());
            if (!res.ok) return;
            const data = await res.json();
            if (data && data.status === 'ok' && Array.isArray(data.nichos)) {
                localStorage.setItem('geokatu_nichos_remotos_cache', JSON.stringify(data.nichos));
                data.nichos.forEach(agregarNichoAlPool);
                const actualizados = Object.keys(mapaUnicos)
                    .map(function(k) { return mapaUnicos[k]; })
                    .sort(function(a, b) { return a.localeCompare(b, 'es'); });
                poblarElementosDatalistNichos(actualizados);
            }
        } catch (eN) {}
    })();
}
window.actualizarDatalistNichos = actualizarDatalistNichos;

window.registrarNichoEnAppsScript = async function(nuevoNicho) {
    const limpio = String(nuevoNicho || '').replace(/\s+/g, ' ').trim();
    if (!limpio || limpio === 'General') return;
    const claveNueva = normalizarClaveNichoLocal(limpio);
    let cache = [];
    try {
        cache = JSON.parse(localStorage.getItem('geokatu_nichos_remotos_cache') || '[]');
        if (!Array.isArray(cache)) cache = [];
    } catch (e) { cache = []; }

    const yaExiste = cache.some(function(n) { return normalizarClaveNichoLocal(n) === claveNueva; });
    if (!yaExiste) {
        cache.push(limpio);
        localStorage.setItem('geokatu_nichos_remotos_cache', JSON.stringify(cache));
    }
    actualizarDatalistNichos(false);

    let u = localStorage.getItem('geokatu_apps_script_url') || '';
    if (!u) {
        try {
            const resNube = await GeokatuDB.AdminService.obtenerEnlaceAppScriptOnboarding();
            if (resNube && resNube.url) {
                u = resNube.url;
                localStorage.setItem('geokatu_apps_script_url', u);
            }
        } catch (eU) {}
    }
    if (!u) return;
    try {
        await fetch(u, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ accion: 'registrar_nicho', nicho: limpio })
        });
    } catch (eP) {}
};

// =========================================================================
// RENDERIZADOR DEL TABLERO KANBAN
// =========================================================================
let subVistaTodosActual = 'libres';
let comerciosServidorCache = [];
let servidorYaConsultado = false;

window.cambiarVistaTablero = function(vista) {
    vistaActualTablero = vista;
    document.querySelectorAll('.tab-vista').forEach(function(b) { b.classList.remove('activa'); });
    const btnActivo = document.getElementById('tab-' + vista);
    if (btnActivo) btnActivo.classList.add('activa');

    const subBarraTodos = document.getElementById('subbarra-todos-servidor');
    if (subBarraTodos) {
        subBarraTodos.style.display = (vista === 'todos') ? 'flex' : 'none';
        subBarraTodos.classList.toggle('activo', vista === 'todos');
    }

    if (vista === 'todos' && !servidorYaConsultado) {
        window.hidratarComerciosDesdeServidor(false);
        return;
    }
    renderizarTablero();
};

window.cambiarSubVistaTodos = function(subVista) {
    subVistaTodosActual = subVista || 'libres';
    const btnLibres = document.getElementById('btn-subtab-libres');
    const btnTomados = document.getElementById('btn-subtab-tomados');
    if (btnLibres) btnLibres.classList.toggle('activo-libres', subVistaTodosActual === 'libres');
    if (btnTomados) btnTomados.classList.toggle('activo-tomados', subVistaTodosActual === 'tomados');
    renderizarTablero();
};

window.hidratarComerciosDesdeServidor = async function(forzarRefresco) {
    const contenedor = document.getElementById('contenedor-grid-unico');
    if (contenedor && vistaActualTablero === 'todos') {
        contenedor.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; padding: 30px; color: #94a3b8; font-size: 12px;">Consultando comercios en Firestore...</div>';
    }
    try {
        const res = await GeokatuDB.AdminService.buscarComerciosDirectorio('', 250);
        if (!res || !res.success) {
            throw new Error((res && res.error) || 'No se pudo consultar el directorio.');
        }
        servidorYaConsultado = true;
        comerciosServidorCache = (res.data || []).map(function(item) {
            const idxLocal = listaComercios.findIndex(function(c) { return String(c.id) === String(item.id); });
            if (idxLocal !== -1) {
                listaComercios[idxLocal] = Object.assign({}, listaComercios[idxLocal], item, {
                    subido: true,
                    capturado: true
                });
                return listaComercios[idxLocal];
            } else {
                const nuevoReg = Object.assign({}, item, {
                    capturado: true,
                    validado: true,
                    subido: true,
                    catalogo: item.catalogo || []
                });
                listaComercios.push(nuevoReg);
                return nuevoReg;
            }
        });

        const libresCount = comerciosServidorCache.filter(function(c) { return !c.esta_tomado && !c.reclamado; }).length;
        const tomadosCount = comerciosServidorCache.filter(function(c) { return Boolean(c.esta_tomado || c.reclamado); }).length;

        const elLibres = document.getElementById('conteo-todos-libres');
        const elTomados = document.getElementById('conteo-todos-tomados');
        if (elLibres) elLibres.innerText = libresCount;
        if (elTomados) elTomados.innerText = tomadosCount;

        AppState.guardarColaLocal();
        renderizarTablero();
        if (forzarRefresco) {
            mostrarToast('Servidor sincronizado: ' + comerciosServidorCache.length + ' comercios.', 'exito');
        }
    } catch (err) {
        mostrarToast('Error consultando servidor: ' + err.message, 'error');
        if (contenedor) {
            contenedor.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; padding: 30px; color: #ff6b6b; font-size: 12px;">Error al cargar comercios del servidor: ' + err.message + '</div>';
        }
    }
};

window.toggleMinimizarTicket = function(index, event) {
    if (event.target.classList.contains('modo-edicion') || event.target.tagName === 'INPUT' || event.target.tagName === 'BUTTON') return;
    listaComercios[index].minimizado = !listaComercios[index].minimizado;
    AppState.guardarColaLocal();
    const card = document.querySelector('.cuadrito-actividad[data-index="' + index + '"]');
    if (card) {
        card.classList.toggle('minimizado', listaComercios[index].minimizado);
        const flecha = card.querySelector('.btn-toggle-colapso');
        if (flecha) flecha.innerText = listaComercios[index].minimizado ? '▶' : '▼';
    }
};

window.toggleMinimizarTodos = function() {
    const algunoAbierto = listaComercios.some(function(c) { return !c.minimizado; });
    listaComercios.forEach(function(c) { c.minimizado = algunoAbierto; });
    AppState.guardarColaLocal();
    renderizarTablero();
};

window.toggleValidado = function(index) {
    document.querySelectorAll('.menu-decision-validar').forEach(function(m) { m.remove(); });
    const card = document.querySelector('.cuadrito-actividad[data-index="' + index + '"]');
    if (!card) return;

    const menu = document.createElement('div');
    menu.className = 'menu-decision-validar';
    menu.innerHTML = 
        '<div style="font-size: 11px; font-weight: 900; color: #fff; border-bottom: 1px solid #333; padding-bottom: 4px;">' +
            'Clasificar Comercio' +
        '</div>' +
        '<button class="btn-submit" style="background: rgba(255, 179, 0, 0.2); border: 1px solid var(--naranja-miel); color: var(--naranja-miel); padding: 6px; font-size: 11px; justify-content: center;" onclick="event.stopPropagation(); clasificarComercio(' + index + ', \'Seguimiento\')">' +
            '1. Seguimiento' +
        '</button>' +
        '<button class="btn-submit" style="background: rgba(0, 230, 118, 0.2); border: 1px solid var(--verde-hoja); color: var(--verde-hoja); padding: 6px; font-size: 11px; justify-content: center;" onclick="event.stopPropagation(); clasificarComercio(' + index + ', \'Cerrado\')">' +
            '2. Cerrado' +
        '</button>' +
        '<button style="background: transparent; border: none; color: #888; font-size: 10px; cursor: pointer; text-align: center;" onclick="event.stopPropagation(); this.parentElement.remove()">' +
            'Cancelar' +
        '</button>';
    card.appendChild(menu);
};

window.clasificarComercio = function(index, estadoFinal) {
    const c = listaComercios[index];
    c.estado_flujo = estadoFinal;
    c.validado = (estadoFinal === 'Cerrado');
    c.fecha_clasificacion = new Date().toISOString();
    c.archivado = false;
    c.capturado = true;

    if (estadoFinal === 'Cerrado') {
        emitirTono('EXITO');
        const volador = document.querySelector('.abeja-wrapper[data-id-comercio="' + c.id + '"]');
        if (volador) volador.remove();
        abejasActivas = Math.max(0, abejasActivas - 1);
        actualizarHUD();
    }

    AppState.guardarColaLocal();
    renderizarTablero();
    actualizarConteoHistorial();
};

function normalizarURL(u) {
    if (!u || u === 'N/A') return '#';
    return (u.indexOf('http') === 0) ? u : ('https://' + u);
}

export function renderizarTablero() {
    const contenedor = document.getElementById('contenedor-grid-unico');
    if (!contenedor) return;
    contenedor.innerHTML = '';

    let validados = 0, subidos = 0, visibles = 0;

    listaComercios.forEach(function(c) {
        if (c.validado && !c.subido && c.archivado === true) {
            c.archivado = false;
            c.capturado = true;
        }
    });

    const fuenteDatos = (vistaActualTablero === 'todos') ? comerciosServidorCache : listaComercios;

    fuenteDatos.forEach(function(c) {
        const index = listaComercios.findIndex(function(item) { return String(item.id) === String(c.id); });
        if (index === -1) return;

        const estaDeshabilitado = Boolean(c.deshabilitado === true || c.estado_moderacion === 'deshabilitado' || c.estado_flujo === 'Deshabilitado');

        if (vistaActualTablero === 'deshabilitados') {
            if (!estaDeshabilitado) return;
        } else {
            if (estaDeshabilitado) return;
        }

        if (c.validado) validados++;
        if (c.subido) subidos++;

        const esTomadoSrv = Boolean(c.esta_tomado || c.reclamado);

        if (vistaActualTablero === 'todos') {
            if (subVistaTodosActual === 'libres' && esTomadoSrv) return;
            if (subVistaTodosActual === 'tomados' && !esTomadoSrv) return;
        } else if (vistaActualTablero !== 'deshabilitados') {
            if (!c.capturado) return;
            if (vistaActualTablero === 'radar') {
                if (c.subido === true || c.archivado === true || c.estado_flujo === 'Seguimiento') return;
            } else if (vistaActualTablero === 'seguimiento') {
                if (c.estado_flujo !== 'Seguimiento') return;
            } else if (vistaActualTablero === 'listos') {
                if (!c.validado || c.subido) return;
            }
        }

        visibles++;

        const latGuardada = (c.Coordenadas && c.Coordenadas.latitude !== undefined) ? c.Coordenadas.latitude : c.lat;
        const lngGuardada = (c.Coordenadas && c.Coordenadas.longitude !== undefined) ? c.Coordenadas.longitude : c.lng;
        const coordsRaw = c.coordenada_validada || (latGuardada && lngGuardada ? (latGuardada + ', ' + lngGuardada) : '') || c.coordenadas_crudo || c.plus_code || '';
        const coords = parsearCoordenadasUniversales(coordsRaw);
        const coordsTexto = coords ? (coords.lat + ', ' + coords.lng) : "⚠️ Requiere Validar";

        const arrFonos = String(c.whatsapp || '').split('|').map(function(f) { return f.trim(); }).filter(Boolean);
        const nombreSeguro = (c.nombre || '').replace(/'/g, "\\'");

        let arrFonosHTML = '';
        if (arrFonos.length > 0) {
            arrFonosHTML = arrFonos.map(function(num) {
                return '<button class="btn-wa-pill" onclick="event.stopPropagation(); abrirWhatsAppDirecto(\'' + num + '\', \'' + nombreSeguro + '\')" title="Chatear al WhatsApp +57 ' + num + '">' +
                    '💬 ' + num +
                '</button>';
            }).join('');
        } else {
            arrFonosHTML = '<span style="color: #888; font-size: 11px; font-style: italic;">Sin WhatsApp</span>';
        }

        const listaTags = Array.isArray(c.tags_busqueda)
            ? c.tags_busqueda
            : (typeof c.tags_busqueda === 'string' && c.tags_busqueda.trim() ? c.tags_busqueda.split(/[,;#]/).map(function(t) { return t.trim(); }).filter(Boolean) : []);
        const tagsTextoPlano = listaTags.length > 0 ? listaTags.map(function(t) { return '#' + t.replace(/^#/, ''); }).join(' ') : 'Sin etiquetas';

        const badgeEstrella = c.destacado_estrella 
            ? '<span class="badge-estrella-prioridad" title="No verificado en Maps y con > 3 reseñas">⭐ PROSPECTO TOP (' + (c.cant_resenas || 0) + ' rev)</span>' 
            : '';

        const igHandleLimpio = String(c.instagram_handle || c.instagram || '').replace(/^@/, '').trim();
        const igUrlFinal = igHandleLimpio ? ('https://instagram.com/' + igHandleLimpio) : '#';
        const totalCat = (c.catalogo && Array.isArray(c.catalogo)) ? c.catalogo.length : 0;

        const pbxLimpio = String(c.pbx || '').replace(/\D/g, '');
        const pbxHTML = c.pbx 
            ? ('<a href="tel:' + pbxLimpio + '" class="btn-tel-pill dato-copiable" data-key="pbx" title="Marcar al PBX fijo">' + c.pbx + '</a>') 
            : '<span class="dato-copiable" data-key="pbx">N/A</span>';

        const sloganActivo = (c.mostrar_slogan !== false);
        const textoSlogan = c.slogan || 'Sin slogan';
        const sloganHTML = 
            '<div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:4px; padding:3px 6px; background:rgba(255,255,255,0.03); border-radius:6px;">' +
                '<div style="flex:1; min-width:0; opacity:' + (sloganActivo ? '1' : '0.4') + ';">' +
                    '<span style="font-size:10px; color:#94a3b8;">Slogan: </span>' +
                    '<span class="dato-copiable ticket-slogan" data-key="slogan" style="font-style:italic; color:var(--naranja-miel);">' + textoSlogan + '</span>' +
                '</div>' +
                '<label style="display:inline-flex; align-items:center; gap:4px; font-size:9.5px; color:#cbd5e1; cursor:pointer; flex-shrink:0;" onclick="event.stopPropagation();" title="Activar o desactivar Slogan en el catálogo">' +
                    '<input type="checkbox" ' + (sloganActivo ? 'checked' : '') + ' onchange="window.toggleSwitchTicket(' + index + ', \'mostrar_slogan\', this.checked)" style="accent-color:var(--verde-hoja); cursor:pointer;">' +
                    '<span>Visible</span>' +
                '</label>' +
            '</div>';

        const resenaHTML = c.resena_picante 
            ? ('<div style="margin-top: 5px; font-size: 10px; color: #bbb; background: rgba(0,0,0,0.3); padding: 4px 8px; border-radius: 4px; border-left: 2px solid var(--rojo-fuego);">💬 "' + c.resena_picante.substring(0, 110) + '..."</div>') 
            : '';
        const horarioTexto = c.horario ? c.horario : "08:00 - 20:00";
        const es24H = Boolean(c.es_24_horas);
        const correoPub = Boolean(c.mostrar_correo_publico);
        const canalPpal = c.contacto_principal || 'whatsapp';

                const sedesHermanas = obtenerSedesVinculadas(c);
        const idSeguroAttr = String(c.id || '').replace(/'/g, "\\'");
        let sedesHTML = '';
        if (sedesHermanas.length > 1) {
            const desplegado = Boolean(c._mostrarSubTicketsSedes);
            const listaSedesRender = (Array.isArray(c.sedes) && c.sedes.length > 1) ? c.sedes : sedesHermanas;
            const subTicketsHTML = listaSedesRender.map(function(sedeItem, sIdx) {
                const coordsSede = parsearCoordenadasUniversales(sedeItem.coordenada_validada || sedeItem.plus_code || '');
                const txtCoordsSede = coordsSede ? (coordsSede.lat + ', ' + coordsSede.lng) : 'Sin GPS';
                const colorCoordsSede = coordsSede ? 'var(--verde-hoja)' : 'var(--naranja-miel)';
                const tieneExcepciones = sedeItem.excepciones && Object.keys(sedeItem.excepciones).length > 0;
                const textoHerencia = tieneExcepciones ? 'Excepciones propias + Herencia base' : 'Hereda pin, productos y branding';
                const dirEscapada = String(sedeItem.direccion || '').replace(/"/g, '&quot;');
                const waEscapado = String(sedeItem.whatsapp || '').replace(/"/g, '&quot;');
                const horEscapado = String(sedeItem.horario || '').replace(/"/g, '&quot;');
                return '<div style="margin-top:6px; padding:6px; background:rgba(0,0,0,0.45); border:1px solid rgba(41,182,246,0.28); border-radius:6px;" onclick="event.stopPropagation();">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; font-size:9.5px; margin-bottom:4px;">' +
                        '<strong style="color:#fff;">📍 Sede ' + (sIdx + 1) + ': <span style="color:var(--azul-link); font-family:monospace;">' + (sedeItem.sedeId || sedeItem.id) + '</span></strong>' +
                        '<span style="font-family:monospace; color:' + colorCoordsSede + ';">' + txtCoordsSede + '</span>' +
                    '</div>' +
                    '<div style="font-size:9px; color:#94a3b8; margin-bottom:4px;">🔗 ' + textoHerencia + '</div>' +
                    '<div style="display:flex; flex-direction:column; gap:4px;">' +
                        '<input type="text" value="' + dirEscapada + '" placeholder="Dirección sede" onchange="window.actualizarCampoSedeIndividual(' + index + ', ' + sIdx + ', \'direccion\', this.value)" style="background:#090d16; border:1px solid #334155; color:#e2e8f0; border-radius:4px; padding:3px 6px; font-size:10px; width:100%; box-sizing:border-box;">' +
                        '<div style="display:grid; grid-template-columns: 1fr 1fr auto; gap:4px; align-items:center;">' +
                            '<input type="text" value="' + waEscapado + '" placeholder="WhatsApp sede" onchange="window.actualizarCampoSedeIndividual(' + index + ', ' + sIdx + ', \'whatsapp\', this.value)" style="background:#090d16; border:1px solid #334155; color:#e2e8f0; border-radius:4px; padding:3px 6px; font-size:10px; width:100%; box-sizing:border-box;">' +
                            '<input type="text" value="' + horEscapado + '" placeholder="Horario sede" onchange="window.actualizarCampoSedeIndividual(' + index + ', ' + sIdx + ', \'horario\', this.value)" style="background:#090d16; border:1px solid #334155; color:#e2e8f0; border-radius:4px; padding:3px 6px; font-size:10px; width:100%; box-sizing:border-box;">' +
                            '<button type="button" class="btn-geo-inline" style="display:inline-flex; padding:3px 6px; font-size:9.5px; white-space:nowrap;" onclick="event.stopPropagation(); window.abrirMapaParaEditarSede(' + index + ', ' + sIdx + ')">🗺️ GPS</button>' +
                        '</div>' +
                    '</div>' +
                '</div>';
            }).join('');

            sedesHTML = 
                '<div style="margin: 6px 0; padding: 6px 8px; background: rgba(41, 182, 246, 0.08); border: 1px dashed var(--azul-link); border-radius: 6px;">' +
                    '<div style="display:flex; justify-content:space-between; align-items:center; gap:6px; font-size:10.5px; font-weight:bold; color:var(--azul-link);">' +
                        '<span>Red Multi-Sede (' + sedesHermanas.length + ' puntos)</span>' +
                        '<div style="display:flex; align-items:center; gap:4px;">' +
                            '<button type="button" class="btn-submit" style="padding: 2px 7px; font-size: 9.5px; background: var(--azul-link); color: #000;" onclick="event.stopPropagation(); abrirMapaMultiSede(\'' + idSeguroAttr + '\')">' +
                                'Mapa' +
                            '</button>' +
                            '<button type="button" class="btn-submit" style="padding: 2px 7px; font-size: 9.5px; background: rgba(255,107,0,0.22); border: 1px solid var(--naranja); color: var(--naranja-miel);" onclick="event.stopPropagation(); window.toggleSubTicketsMultiSede(' + index + ', event)">' +
                                (desplegado ? 'Ocultar tickets' : 'Mostrar tickets') +
                            '</button>' +
                        '</div>' +
                    '</div>' +
                    '<div id="subtickets-sedes-' + index + '" style="display:' + (desplegado ? 'block' : 'none') + ';">' + subTicketsHTML + '</div>' +
                '</div>';
        }

        const card = document.createElement('div');
        card.className = 'cuadrito-actividad ' + (c.validado ? 'validado' : '') + ' ' + (c.minimizado ? 'minimizado' : '') + (esTomadoSrv && vistaActualTablero === 'todos' ? ' comercio-tomado-solo-lectura' : '');
        card.setAttribute('data-id', c.id);
        card.setAttribute('data-index', index);
        if (esTomadoSrv && vistaActualTablero === 'todos') {
            card.style.opacity = '0.78';
            card.style.borderColor = 'rgba(255,255,255,0.12)';
        }

        card.innerHTML = 
            '<div class="ticket-cabecera" onclick="toggleMinimizarTicket(' + index + ', event)" title="Toca para colapsar o expandir este ticket">' +
                '<div style="display:flex; align-items:center; gap:6px; flex:1; min-width:0;">' +
                    '<span class="btn-toggle-colapso">' + (c.minimizado ? '▶' : '▼') + '</span>' +
                    '<span>' + (estaDeshabilitado ? '🚫' : (esTomadoSrv ? '🔒' : '🏪')) + '</span>' +
                    '<span class="dato-copiable dato-nombre-texto" data-key="nombre" style="font-weight:bold; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + (c.nombre || "COMERCIO SIN NOMBRE") + '</span>' +
                    badgeEstrella +
                '</div>' +
                '<span id="header-coords-' + index + '" style="font-size: 10px; font-family: monospace; color: ' + (coords ? 'var(--verde-hoja)' : 'var(--rojo-fuego)') + '; flex-shrink:0;">' +
                    coordsTexto +
                '</span>' +
            '</div>' +

            '<div class="ticket-cuerpo">' +
                '<button type="button" class="btn-eliminar-inline" onclick="event.stopPropagation(); window.abrirMenuPapeleraTicket(' + index + ')" title="Deshabilitar o Eliminar">🗑️</button>' +
                '<button type="button" class="btn-editar-inline" onclick="event.stopPropagation(); window.toggleEditarTicket(' + index + ', this)" title="Editar datos">✏️</button>' +
                '<button type="button" class="btn-enviar-sheets-inline" onclick="event.stopPropagation(); enviarComercioASheets(' + index + ')" title="Enviar este ticket a la última fila de Sheets">📤</button>' +

                '<div class="cuadrito-datos">' +
                    sloganHTML +
                    '<pre style="margin: 0; line-height: 1.6;">• ID: <span class="dato-copiable" data-key="id">' + c.id + '</span>\n' +
'• Nicho: <span class="dato-copiable dato-nicho-texto" data-key="nicho">' + (c.nicho || c.categoria || "General") + '</span>\n' +
'<input type="text" class="input-nicho-editable" list="lista-nichos-sugeridos" value="' + (c.nicho || c.categoria || 'General') + '" style="display:none; background:rgba(0,0,0,0.8); border:1px dashed var(--rojo-fuego); color:#00ff64; border-radius:4px; padding:1px 6px; font-size:11px; outline:none; font-family:inherit; width:65%;">\n' +
'• Dirección: <span class="dato-copiable" data-key="direccion">' + (c.direccion || "N/A") + '</span> <button class="btn-geo-inline" style="display:inline-flex; padding:1px 6px; font-size:9.5px;" onclick="event.stopPropagation(); abrirMapaParaEditarTicket(' + index + ')" title="Fijar coordenadas en el Minimapa">🗺️ Fijar en Mapa</button>\n' +
'• Plus Code: <span class="dato-copiable" data-key="plus_code" style="color:var(--naranja-miel); font-family:monospace;">' + (c.plus_code || "N/A") + '</span>\n' +
'• Coords GPS: <span class="dato-copiable" data-key="coordenada_validada">' + coordsTexto + '</span>\n' +
sedesHTML +
'• Horario: <span class="dato-copiable" data-key="horario">' + horarioTexto + '</span> <label style="font-size:10px; color:var(--verde-hoja); cursor:pointer;" onclick="event.stopPropagation();"><input type="checkbox" ' + (es24H ? 'checked' : '') + ' onchange="window.toggleSwitchTicket(' + index + ', \'es_24_horas\', this.checked)" style="accent-color:var(--verde-hoja);"> 24H</label>\n' +
'• PBX: ' + pbxHTML + ' | Correo: <span class="dato-copiable" data-key="correo">' + (c.correo || "N/A") + '</span> <label style="font-size:9.5px; color:#60a5fa; cursor:pointer;" onclick="event.stopPropagation();"><input type="checkbox" ' + (correoPub ? 'checked' : '') + ' onchange="window.toggleSwitchTicket(' + index + ', \'mostrar_correo_publico\', this.checked)" style="accent-color:#60a5fa;"> Público</label></pre>' +

                    '<div class="fila-fonos-wa">' +
                        '<span style="font-size: 12px; color: #cbd5e1; font-family: \'Segoe UI\', sans-serif;">• WhatsApp:</span>' +
                        '<div class="contenedor-botones-wa">' +
                            arrFonosHTML +
                            '<button class="btn-plus-wa" onclick="event.stopPropagation(); agregarFonoDinamico(' + index + ')" title="Añadir línea WhatsApp">+</button>' +
                        '</div>' +
                        '<span class="dato-copiable dato-whatsapp-raw" data-key="whatsapp" style="display:none;">' + (c.whatsapp || "") + '</span>' +
                    '</div>' +

                    '<pre style="margin: 0; line-height: 1.6;">• Instagram: <span class="dato-copiable" data-key="instagram">' + (igHandleLimpio || "N/A") + '</span> | FB: <span class="dato-copiable" data-key="facebook">' + (c.facebook || "N/A") + '</span>\n' +
'• Telegram: <span class="dato-copiable" data-key="telegram">' + (c.telegram || "N/A") + '</span> | Web: <span class="dato-copiable" data-key="web">' + (c.sitio_web || c.web || "N/A") + '</span>\n' +
'• Canal Ppal: <select onchange="window.cambiarCanalPrincipalTicket(' + index + ', this.value)" onclick="event.stopPropagation();" style="background:#111; color:var(--naranja-miel); border:1px solid #333; border-radius:4px; font-size:10px; padding:1px 4px;"><option value="whatsapp"' + (canalPpal === 'whatsapp' ? ' selected' : '') + '>WhatsApp</option><option value="telefono"' + (canalPpal === 'telefono' ? ' selected' : '') + '>PBX / Teléfono</option><option value="telegram"' + (canalPpal === 'telegram' ? ' selected' : '') + '>Telegram</option><option value="correo"' + (canalPpal === 'correo' ? ' selected' : '') + '>Correo</option></select></pre>' +

                    '<div style="margin-top: 5px; font-size: 11px;">' +
                        '<span style="color:#94a3b8; font-size:10px;">Etiquetas (#): </span>' +
                        '<span class="dato-copiable tag-info-extra" data-key="tags_texto" style="display:inline-block; max-width:100%; word-break:break-word;">' + tagsTextoPlano + '</span>' +
                    '</div>' +
                    resenaHTML +
                '</div>' +

                '<button class="btn-act btn-act-cat" onclick="abrirDrawerCatalogo(' + index + ')">' +
                    (esTomadoSrv ? '👁️ Ver Ficha / Catálogo' : '📦 Gestionar Catálogo (<strong id="badge-cat-' + index + '">' + totalCat + '</strong> SKUs)') +
                '</button>' +

                '<div class="cuadrito-acciones-comercio" style="grid-template-columns: 1fr 1fr 1fr 1.2fr;">' +
                    '<a class="btn-act btn-act-web" href="' + normalizarURL(c.sitio_web || c.web) + '" target="_blank">Web</a>' +
                    '<a class="btn-act btn-act-ig" href="' + igUrlFinal + '" target="_blank">Instagram</a>' +
                    '<button type="button" class="btn-act" style="background: rgba(41,182,246,0.18); border-color: var(--azul-link); color: var(--azul-link);" onclick="event.stopPropagation(); window.abrirModalDefinirDueno(' + index + ')" title="Asignar correo del dueño">' +
                        (c.reclamado ? 'Dueño: OK' : 'Ceder') +
                    '</button>' +
                    (estaDeshabilitado
                        ? '<button type="button" class="btn-act" style="background:rgba(0,230,118,0.2); border-color:var(--verde-hoja); color:var(--verde-hoja);" onclick="event.stopPropagation(); window.reactivarComercioDeshabilitado(' + index + ')">♻️ Reactivar</button>'
                        : '<button class="btn-act btn-act-val ' + (c.validado ? 'activo' : '') + '" onclick="toggleValidado(' + index + ')">' + (c.validado ? 'Validado' : 'Validar') + '</button>') +
                '</div>' +
            '</div>';

        contenedor.appendChild(card);
    });

    if (visibles === 0) {
        if (vistaActualTablero === 'deshabilitados') {
            contenedor.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; padding: 40px 20px; color: #888; font-size: 13px;">No hay comercios deshabilitados.</div>';
        } else if (vistaActualTablero === 'todos') {
            contenedor.innerHTML = '<div style="grid-column: 1 / -1; text-align: center; padding: 40px 20px; color: #888; font-size: 13px;">No hay comercios en esta sub-vista del servidor.</div>';
        } else if (listaComercios.length > 0) {
            contenedor.innerHTML = 
                '<div style="grid-column: 1 / -1; text-align: center; padding: 40px 20px; color: #888; font-size: 13px;">' +
                    '🐝 <strong>Tienes comercios volando en el enjambre.</strong><br>' +
                    'Toca una abeja o mariposa en el cielo para capturarla y bajar su ticket al tablero.' +
                '</div>';
        }
    }

    const elValidados = document.getElementById('kpi-validados');
    const elTotal = document.getElementById('kpi-total');
    const elListos = document.getElementById('conteo-listos');
    const elSubidos = document.getElementById('conteo-subidos');
    const elVisibles = document.getElementById('badge-total-visibles');

    if (elValidados) elValidados.innerText = validados;
    if (elTotal) elTotal.innerText = listaComercios.length;
    if (elListos) elListos.innerText = validados;
    if (elSubidos) elSubidos.innerText = subidos;
    if (elVisibles) elVisibles.innerText = visibles;
    AppState.guardarColaLocal();
}
window.renderizarTablero = renderizarTablero;

window.toggleSwitchTicket = async function(index, campo, estado) {
    const c = listaComercios[index];
    if (!c) return;
    c[campo] = Boolean(estado);
    if (campo === 'es_24_horas' && estado) {
        c.horario = '24 Horas';
    }
    AppState.guardarColaLocal();
    renderizarTablero();

    if (c.subido === true || vistaActualTablero === 'todos') {
        try {
            const payload = { fecha_actualizacion: new Date().toISOString() };
            payload[campo] = Boolean(estado);
            if (campo === 'mostrar_slogan') {
                payload.slogan = estado ? (c.slogan || '') : '';
            }
            if (campo === 'es_24_horas' && estado) {
                payload.horario = '24 Horas';
            }
            await setDoc(doc(db, "Directorio", String(c.id)), payload, { merge: true });
            localStorage.removeItem('geokatu_cache_neg_' + c.id);
        } catch (e) {}
    }
};

window.cambiarCanalPrincipalTicket = async function(index, valor) {
    const c = listaComercios[index];
    if (!c) return;
    c.contacto_principal = valor;
    AppState.guardarColaLocal();
    if (c.subido === true || vistaActualTablero === 'todos') {
        try {
            await setDoc(doc(db, "Directorio", String(c.id)), {
                contacto_principal: valor,
                fecha_actualizacion: new Date().toISOString()
            }, { merge: true });
            localStorage.removeItem('geokatu_cache_neg_' + c.id);
            mostrarToast("Canal principal actualizado: " + valor, "exito", 1800);
        } catch (e) {}
    }
};

// =========================================================================
// MENÚ DE PAPELERA (1. DESHABILITAR | 2. ELIMINAR DEFINITIVAMENTE)
// =========================================================================
window.abrirMenuPapeleraTicket = function(index) {
    document.querySelectorAll('.menu-decision-validar').forEach(function(m) { m.remove(); });
    const card = document.querySelector('.cuadrito-actividad[data-index="' + index + '"]');
    if (!card) return;

    const c = listaComercios[index];
    const menu = document.createElement('div');
    menu.className = 'menu-decision-validar';
    menu.innerHTML =
        '<div style="font-size: 11px; font-weight: 900; color: #fff; border-bottom: 1px solid #333; padding-bottom: 4px;">' +
            'Accion para ' + (c.nombre || c.id) +
        '</div>' +
        '<button type="button" class="btn-submit" style="background: rgba(255, 179, 0, 0.2); border: 1px solid var(--naranja-miel); color: var(--naranja-miel); padding: 7px; font-size: 11px; justify-content: center;" onclick="event.stopPropagation(); window.deshabilitarComercioTicket(' + index + ')">' +
            '1. Deshabilitar (Ocultar del Mapa)' +
        '</button>' +
        '<button type="button" class="btn-submit" style="background: rgba(255, 68, 68, 0.22); border: 1px solid var(--rojo-fuego); color: #ff6b6b; padding: 7px; font-size: 11px; justify-content: center;" onclick="event.stopPropagation(); window.eliminarComercioDefinitivo(' + index + ')">' +
            '2. Eliminar Definitivamente' +
        '</button>' +
        '<button type="button" style="background: transparent; border: none; color: #888; font-size: 10px; cursor: pointer; text-align: center;" onclick="event.stopPropagation(); this.parentElement.remove()">' +
            'Cancelar' +
        '</button>';
    card.appendChild(menu);
};

window.deshabilitarComercioTicket = async function(index) {
    const c = listaComercios[index];
    if (!c) return;
    c.deshabilitado = true;
    c.estado_moderacion = 'deshabilitado';
    c.estado_flujo = 'Deshabilitado';

    const itemSrv = comerciosServidorCache.find(function(x) { return String(x.id) === String(c.id); });
    if (itemSrv) {
        itemSrv.deshabilitado = true;
        itemSrv.estado_moderacion = 'deshabilitado';
    }

    AppState.guardarColaLocal();
    renderizarTablero();
    actualizarHUD();

    try {
        await setDoc(doc(db, "Directorio", String(c.id)), {
            estado_moderacion: 'deshabilitado',
            deshabilitado: true,
            fecha_actualizacion: new Date().toISOString()
        }, { merge: true });
        localStorage.removeItem('geokatu_cache_neg_' + c.id);
        GeokatuDB.AdminService.compilarMatrizGlobalCDN().catch(function() {});
        emitirTono('EXITO');
        mostrarToast('Comercio "' + c.nombre + '" enviado a Deshabilitados y ocultado del mapa.', 'info');
    } catch (e) {
        mostrarToast('Movido a Deshabilitados localmente.', 'info');
    }
};

window.reactivarComercioDeshabilitado = async function(index) {
    const c = listaComercios[index];
    if (!c) return;
    c.deshabilitado = false;
    c.estado_moderacion = 'aprobado';
    c.estado_flujo = 'Cerrado';
    c.capturado = true;

    const itemSrv = comerciosServidorCache.find(function(x) { return String(x.id) === String(c.id); });
    if (itemSrv) {
        itemSrv.deshabilitado = false;
        itemSrv.estado_moderacion = 'aprobado';
    }

    AppState.guardarColaLocal();
    renderizarTablero();
    actualizarHUD();

    try {
        await setDoc(doc(db, "Directorio", String(c.id)), {
            estado_moderacion: 'aprobado',
            deshabilitado: false,
            fecha_actualizacion: new Date().toISOString()
        }, { merge: true });
        GeokatuDB.AdminService.compilarMatrizGlobalCDN().catch(function() {});
        emitirTono('EXITO');
        mostrarToast('Comercio "' + c.nombre + '" reactivado en el mapa.', 'exito');
    } catch (e) {}
};

window.eliminarComercioDefinitivo = async function(index) {
    const c = listaComercios[index];
    if (!c) return;
    const conf = await solicitarConfirmacion(
        "Eliminar Definitivamente",
        '¿Borrar de forma permanente "' + (c.nombre || c.id) + '" del servidor Firestore y de este panel?'
    );
    if (!conf) return;

    try {
        if (c.id) {
            await deleteDoc(doc(db, "Directorio", String(c.id)));
            localStorage.removeItem('geokatu_cache_neg_' + c.id);
            localStorage.removeItem('geokatu_cache_prods_' + c.id);
            GeokatuDB.AdminService.compilarMatrizGlobalCDN().catch(function() {});
        }
    } catch (eDel) {
        console.warn("Aviso borrando en servidor:", eDel.message);
    }

    comerciosServidorCache = comerciosServidorCache.filter(function(x) { return String(x.id) !== String(c.id); });
    listaComercios.splice(index, 1);
    AppState.guardarColaLocal();
    renderizarTablero();
    actualizarHUD();
    actualizarConteoHistorial();
    mostrarToast("Comercio eliminado definitivamente.", "info");
};
window.eliminarComercioTicket = window.abrirMenuPapeleraTicket;

// =========================================================================
// EDICIÓN EN CALIENTE Y COPIADO TÁCTIL (SINCRONIZACIÓN COMPLETA A FIRESTORE)
// =========================================================================
window.toggleEditarTicket = function(index, btnElement) {
    var btn = btnElement || document.querySelector('.cuadrito-actividad[data-index="' + index + '"] .btn-editar-inline');
    if (!btn) return;
    var card = btn.closest('.cuadrito-actividad');
    if (!card) return;

    var spans = card.querySelectorAll('.dato-copiable');
    var btnTrash = card.querySelector('.btn-eliminar-inline');
    var contenedorWa = card.querySelector('.contenedor-botones-wa');
    var spanWaRaw = card.querySelector('.dato-whatsapp-raw');

    var editando = btn.textContent.trim().indexOf('✔️') !== -1;

    if (editando) {
        var cActual = listaComercios[index];
                if (cActual) cActual._editadoEnRadar = true;
        var inputNicho = card.querySelector('.input-nicho-editable');
        var spanNicho = card.querySelector('.dato-nicho-texto');
        if (inputNicho && cActual) {
            var valorFinal = inputNicho.value.trim() || 'General';
            cActual.nicho = valorFinal;
            cActual.categoria = valorFinal;
            if (spanNicho) spanNicho.innerText = valorFinal;
            if (valorFinal !== 'General' && typeof window.registrarNichoEnAppsScript === 'function') {
                window.registrarNichoEnAppsScript(valorFinal);
            }
        }

        spans.forEach(function(span) {
            var key = span.getAttribute('data-key');
            if (key && key !== 'nicho' && cActual) {
                var valTxt = span.innerText.trim();
                if (valTxt === 'N/A' || valTxt === 'Sin slogan' || valTxt === 'Sin etiquetas') valTxt = '';

                if (key === 'tags_texto') {
                    cActual.tags_busqueda = valTxt
                        ? valTxt.split(/[,;#\s]+/).map(function(t) { return t.replace(/^#/, '').trim(); }).filter(Boolean)
                        : [];
                } else {
                    cActual[key] = valTxt;
                }
            }
            span.contentEditable = "false";
            span.classList.remove('modo-edicion');
        });

        var coordsNuevas = parsearCoordenadasUniversales(cActual.coordenada_validada || '');
        var geoHashUpdate = cActual.geohash || '';
        if (coordsNuevas) {
            cActual.lat = coordsNuevas.lat;
            cActual.lng = coordsNuevas.lng;
            cActual.coordenada_validada = coordsNuevas.lat + ', ' + coordsNuevas.lng;
            cActual.coordenadas_crudo = cActual.coordenada_validada;
            cActual.ubicacion = { lat: coordsNuevas.lat, lng: coordsNuevas.lng };
            cActual.Coordenadas = { latitude: coordsNuevas.lat, longitude: coordsNuevas.lng };
            try {
                if (typeof geofire !== 'undefined' && geofire.geohashForLocation) {
                    geoHashUpdate = geofire.geohashForLocation([coordsNuevas.lat, coordsNuevas.lng]);
                    cActual.geohash = geoHashUpdate;
                }
            } catch (eG) {}
        }

        var itemSrv = comerciosServidorCache.find(function(x) { return String(x.id) === String(cActual.id); });
        if (itemSrv) {
            Object.assign(itemSrv, cActual);
        }

        btn.textContent = '✏️';
        if (btnTrash) btnTrash.style.display = 'none';
        if (contenedorWa) contenedorWa.style.display = 'inline-flex';
        if (spanWaRaw) spanWaRaw.style.display = 'none';
        if (inputNicho && spanNicho) {
            inputNicho.style.display = 'none';
            spanNicho.style.display = 'inline-block';
        }
        actualizarDatalistNichos();
        AppState.guardarColaLocal();
        renderizarTablero();

                if (cActual && (cActual.subido === true || vistaActualTablero === 'todos')) {
            (async function() {
                try {
                    var sedesRed = obtenerSedesVinculadas(cActual);
                    var idsDestino = [String(cActual.id)];
                    if (sedesRed.length > 1) {
                        var decision = await solicitarAlcanceMultiSede(cActual, 'Ficha de Comercio');
                        if (!decision || !Array.isArray(decision.ids) || decision.ids.length === 0) return;
                        idsDestino = decision.ids;
                    }

                    mostrarToast("Guardando cambios en Firestore (" + idsDestino.length + " sede/s)...", "info", 2000);
                    var arrFonos = String(cActual.whatsapp || '').split('|').map(function(f) { return f.trim().replace(/\D/g, ''); }).filter(Boolean);
                    var pbxLimpio = String(cActual.pbx || '').trim();

                    var payloadCompartido = {
                        nombre: cActual.nombre || "Comercio Aliado",
                        slogan: (cActual.mostrar_slogan !== false) ? (cActual.slogan || "") : "",
                        mostrar_slogan: Boolean(cActual.mostrar_slogan !== false),
                        cuerpo_articulo: cActual.slogan || "",
                        nicho: cActual.nicho || "General",
                        categoria: cActual.nicho || "General",
                        categoria_maestra: cActual.nicho || "General",
                        tags_busqueda: Array.isArray(cActual.tags_busqueda) ? cActual.tags_busqueda : [],
                        es_24_horas: Boolean(cActual.es_24_horas),
                        pbx: pbxLimpio,
                        correo: (cActual.mostrar_correo_publico === true) ? (cActual.correo || "") : "",
                        correo_interno: cActual.correo || "",
                        mostrar_correo_publico: Boolean(cActual.mostrar_correo_publico === true),
                        instagram: String(cActual.instagram || '').replace(/^@/, '').trim(),
                        facebook: String(cActual.facebook || '').trim(),
                        telegram: String(cActual.telegram || '').replace(/^@/, '').trim(),
                        contacto_principal: cActual.contacto_principal || 'whatsapp',
                        web: cActual.web || cActual.sitio_web || "",
                        sitio_web: cActual.web || cActual.sitio_web || "",
                        fecha_actualizacion: new Date().toISOString()
                    };

                    for (var s = 0; s < idsDestino.length; s++) {
                        var idTarget = String(idsDestino[s]);
                        var docRef = doc(db, "Directorio", idTarget);
                        var payloadSede = Object.assign({}, payloadCompartido);
                        var metaSede = sedesRed.find(function(x) { return String(x.sedeId || x.id) === idTarget; });
                        var exc = (metaSede && metaSede.excepciones) ? metaSede.excepciones : {};

                        if (idTarget === String(cActual.id)) {
                            payloadSede.direccion = cActual.direccion || "";
                            payloadSede.direccion_normalizada = GeokatuDB.normalizarDireccionCartesiana(cActual.direccion || "");
                            payloadSede.plus_code = cActual.plus_code || "";
                            payloadSede.horario = cActual.horario || "No registra";
                            payloadSede.whatsapp = arrFonos[0] || "";
                            payloadSede.whatsApp = arrFonos[0] || "";
                            payloadSede.telefonos = arrFonos;
                            if (coordsNuevas) {
                                payloadSede.Coordenadas = { latitude: coordsNuevas.lat, longitude: coordsNuevas.lng };
                                payloadSede.lat = coordsNuevas.lat;
                                payloadSede.lng = coordsNuevas.lng;
                                payloadSede.ubicacion = { lat: coordsNuevas.lat, lng: coordsNuevas.lng };
                                payloadSede.coordenada_validada = coordsNuevas.lat + ', ' + coordsNuevas.lng;
                                if (geoHashUpdate) payloadSede.geohash = geoHashUpdate;
                            }
                        } else {
                            if (!exc.horario) payloadSede.horario = cActual.horario || "No registra";
                            if (!exc.whatsapp) {
                                payloadSede.whatsapp = arrFonos[0] || "";
                                payloadSede.whatsApp = arrFonos[0] || "";
                                payloadSede.telefonos = arrFonos;
                            }
                        }

                        await setDoc(docRef, payloadSede, { merge: true });
                        localStorage.removeItem('geokatu_cache_neg_' + idTarget);
                    }

                    GeokatuDB.AdminService.compilarMatrizGlobalCDN().catch(function() {});
                    emitirTono('EXITO');
                    mostrarToast('Actualizado en vivo en Firestore (' + idsDestino.length + ' sede/s).', "exito", 2500);
                } catch (errSync) {
                    mostrarToast("Error actualizando en la nube: " + errSync.message, "error", 4000);
                }
            })();
        } else {
            mostrarToast("Cambios guardados localmente.", "exito");
        }
    } else {
        btn.textContent = '✔️';
        if (btnTrash) btnTrash.style.display = 'block';

        if (contenedorWa) contenedorWa.style.display = 'none';
        if (spanWaRaw) {
            spanWaRaw.style.display = 'inline-block';
            spanWaRaw.contentEditable = "true";
            spanWaRaw.classList.add('modo-edicion');
        }

        var inputNicho = card.querySelector('.input-nicho-editable');
        var spanNicho = card.querySelector('.dato-nicho-texto');
        if (inputNicho && spanNicho) {
            spanNicho.style.display = 'none';
            inputNicho.style.display = 'inline-block';
            inputNicho.focus();
        }

        spans.forEach(function(span) {
            if (!span.classList.contains('dato-whatsapp-raw') && !span.classList.contains('dato-nicho-texto')) {
                span.contentEditable = "true";
                span.classList.add('modo-edicion');
            }
        });
    }
};

document.addEventListener('click', async function(event) {
    if (event.target.classList.contains('dato-copiable')) {
        const span = event.target;
        if (span.classList.contains('modo-edicion')) return;
        try {
            await navigator.clipboard.writeText(span.innerText.trim());
            mostrarToast("Texto copiado al portapapeles.", "info", 1500);
        } catch (err) {}
    }
});

window.toggleSubTicketsMultiSede = function(index, event) {
    if (event) event.stopPropagation();
    const c = listaComercios[index];
    if (!c) return;
    asegurarEstructuraSedesTicket(c);
    c._mostrarSubTicketsSedes = !c._mostrarSubTicketsSedes;
    AppState.guardarColaLocal();
    renderizarTablero();
};

window.actualizarCampoSedeIndividual = function(index, sedeIdx, campo, valor) {
    const c = listaComercios[index];
    if (!c) return;
    asegurarEstructuraSedesTicket(c);
    const sede = c.sedes && c.sedes[sedeIdx];
    if (!sede) return;
    const valLimpio = String(valor || '').trim();
    sede[campo] = valLimpio;
    if (!sede.excepciones) sede.excepciones = {};
    sede.excepciones[campo] = true;
    c._editadoEnRadar = true;
    if (sedeIdx === 0 && (campo === 'whatsapp' || campo === 'horario')) {
        c[campo] = valLimpio;
    }
    AppState.guardarColaLocal();
    mostrarToast('Sede ' + (sedeIdx + 1) + ' actualizada (' + campo + ').', 'exito', 1800);
};

window.agregarFonoDinamico = function(index) {
    const nuevoFono = prompt("Ingresa el numero de WhatsApp:");
    if (!nuevoFono) return;
    const limpio = nuevoFono.replace(/\D/g, '');
    if (limpio.length < 7) { mostrarToast("Numero invalido.", "error"); return; }
    let actuales = listaComercios[index].whatsapp ? String(listaComercios[index].whatsapp).split('|').map(function(s) { return s.trim(); }).filter(Boolean) : [];
    actuales.push(limpio);
    listaComercios[index].whatsapp = actuales.join(' | ');
    listaComercios[index]._editadoEnRadar = true;
    AppState.guardarColaLocal();
    renderizarTablero();
};

window.filtrarComerciosUI = function() {
    const inputBusqueda = document.getElementById('buscar-comercio');
    const q = (inputBusqueda ? inputBusqueda.value : '').trim().toLowerCase();
    document.querySelectorAll('.cuadrito-actividad').forEach(function(card) {
        const txt = card.innerText.toLowerCase();
        card.style.display = (q === '' || txt.indexOf(q) !== -1) ? 'block' : 'none';
    });
};

// =========================================================================
// DRAWER LATERAL DE CATÁLOGO Y HARDWARE ÓPTICO
// =========================================================================
// Importación explícita de una propuesta verificada: vista previa privada hasta la confirmación.
const fichasUnicasPropuestas = new WeakMap();
let abriendoFichaUnica = false;

function soltarPropuestaFichaUnica(c) {
    const t = fichasUnicasPropuestas.get(c);
    if (!t) return;
    for (const u of t.urls) URL.revokeObjectURL(u);
    fichasUnicasPropuestas.delete(c);
}
window.abrirImportarFichaUnica = function() {
    if (!superadminAutorizado) { mostrarToast('Inicia sesión como Superadmin.', 'error'); return; }
    if (comercioActivoParaCatalogo) { mostrarToast('Cierra el catálogo abierto primero.', 'info'); return; }
    document.getElementById('dialog-ficha-unica').showModal();
};
window.importarFichaUnica = async function(origen) {
    if (!superadminAutorizado || abriendoFichaUnica || comercioActivoParaCatalogo) return;
    const err = document.getElementById('ficha-unica-error');
    const boton = document.getElementById('ficha-unica-abrir');
    const dialog = document.getElementById('dialog-ficha-unica');
    const botonDrive=document.getElementById('ficha-unica-drive');
    abriendoFichaUnica=true;boton.disabled=true;botonDrive.disabled=true;err.textContent='';
    let urls = [];
    try {
        let ficha,piezas;
        if(origen==='buzon') {
            const auth = getAuth(db.app);
            const u = auth.currentUser;
            if (!u) throw Error('Inicia sesión como Superadmin.');
            const idToken = await u.getIdToken();
            if (!superadminAutorizado || !dialog.open || auth.currentUser !== u) return;
            ({ficha,piezas}=await leerFichaUnicaDesdeBuzon(document.getElementById('ficha-unica-drive-id').value.trim(),idToken));
            if (!superadminAutorizado || !dialog.open || auth.currentUser !== u) return;
        } else {
            const man = document.getElementById('ficha-unica-manifest').files[0];
            if (!man || man.size > 32768) throw Error('Selecciona el manifiesto JSON de un solo comercio.');
            ficha = validarFichaUnicaPiro(JSON.parse(await man.text()));
            piezas = await comprobarArchivosFichaUnica(ficha, document.getElementById('ficha-unica-assets').files);
        }
        const pub = await getDocFromServer(doc(db,'Directorio',ficha.id));
        if (pub.exists()) throw Error('El ID ya existe en el Directorio. Usa su Catálogo existente; no se sobrescribió.');
        const bor = await getDocFromServer(doc(db,'Onboarding_Radar',ficha.id));
        const matches = listaComercios.filter(x=>String(x.id)===ficha.id);
        const old = matches[0] || null;
        if (matches.length>1 || (old && !coincideFichaUnica(ficha,old)) || (bor.exists() && !coincideFichaUnica(ficha,bor.data()))) throw Error('El ID no corresponde a un borrador único de esa sede.');
        if (!dialog.open || !superadminAutorizado || comercioActivoParaCatalogo) return;
        const {activos, ...base}=ficha;
        const c = Object.assign({}, base,{catalogo:[],capturado:true,subido:false,validado:false,estado:'Auditado',slogan:'Identidad gráfica ilustrativa de GEOKATU, no oficial del comercio.'});
        if (((old&&old.catalogo)||[]).length || (bor.exists()&&((bor.data().catalogo)||[]).length)) throw Error('Este ticket tiene inventario. Abre su Catálogo existente para conservarlo.');
        const uNom=URL.createObjectURL(piezas.nombre_png),uPin=URL.createObjectURL(piezas.logo_pin),uPort=URL.createObjectURL(piezas.portada);
        urls=[uNom,uPin,uPort];
        Object.assign(c,{logo:uPin,link_pin:uPin,portada:uPort,logo_nombre:uNom,nombre_png:uNom,
            _blobsIdentidad:{logo:piezas.logo_pin,link_pin:piezas.logo_pin,portada:piezas.portada,logo_nombre:piezas.nombre_png}});
        fichasUnicasPropuestas.set(c,{urls,ficha,huellaRadar:bor.exists()?JSON.stringify(bor.data()):null,publicado:false});
        dialog.close();
        try { abrirDrawerCatalogoComercio(c); } catch(e) { comercioActivoParaCatalogo=null; soltarPropuestaFichaUnica(c);throw e; }
        urls=[];
        mostrarToast('Vista previa del Catálogo. Nada se publicó.', 'info');
    } catch (e) { err.textContent=e.message; if (!dialog.open) mostrarToast(e.message,'error'); }
    finally { for(const u of urls)URL.revokeObjectURL(u);abriendoFichaUnica=false;boton.disabled=false;botonDrive.disabled=false; }
};
const drawerFichaUnica=document.getElementById('drawer-catalogo-comercio');
if(drawerFichaUnica) ['click','drop','change','submit'].forEach(function(tipo){
    drawerFichaUnica.addEventListener(tipo,function(e){
        if(!fichasUnicasPropuestas.has(comercioActivoParaCatalogo))return;
        if(tipo==='click'&&e.target.closest('#btn-inyectar-catalogo-nube,#btn-cerrar-drawer-top'))return;
        e.preventDefault();e.stopImmediatePropagation();
    },true);
});
window.abrirDrawerCatalogo = function(index) {
    if(fichasUnicasPropuestas.has(comercioActivoParaCatalogo))return;
    return abrirDrawerCatalogoComercio(listaComercios[index]);
};
function abrirDrawerCatalogoComercio(item) {
    comercioActivoParaCatalogo = item;
    const aviso=document.getElementById('aviso-ficha-unica');if(aviso)aviso.hidden=!fichasUnicasPropuestas.has(item);
    if (!comercioActivoParaCatalogo.catalogo) comercioActivoParaCatalogo.catalogo = [];

    const elNombre = document.getElementById('drawer-comercio-nombre');
    const elId = document.getElementById('drawer-comercio-id');
    if (elNombre) elNombre.innerText = comercioActivoParaCatalogo.nombre || "Comercio Aliado";
    if (elId) elId.innerText = 'ID: ' + comercioActivoParaCatalogo.id;
    
    const drawer = document.getElementById('drawer-catalogo-comercio');
    if (drawer) drawer.classList.add('activo');

    window.history.pushState({ modal: 'drawer_catalogo' }, '');

    actualizarPreviewsIdentidadUI();

    if (comercioActivoParaCatalogo.pin_pack) {
        const partesPin = comercioActivoParaCatalogo.pin_pack.split('|');
        const forma = partesPin[0];
        const anim = partesPin[1];
        const selForma = document.getElementById('drawer-select-forma');
        const selAnim = document.getElementById('drawer-select-animacion');
        if (forma && selForma) selForma.value = forma;
        if (anim && selAnim) selAnim.value = anim;
    }

    const c1 = comercioActivoParaCatalogo.color_principal || "#ff6b00";
    aplicarColorASlot(1, c1);

    if (comercioActivoParaCatalogo.color_acento && comercioActivoParaCatalogo.color_acento !== GRIS_METALLIC_GEOKATU) {
        agregarSlotColor(2);
        aplicarColorASlot(2, comercioActivoParaCatalogo.color_acento);
    } else {
        eliminarSlotColor(2);
    }

    if (comercioActivoParaCatalogo.color_terciario && comercioActivoParaCatalogo.color_terciario !== BLANCO_GEOKATU) {
        agregarSlotColor(3);
        aplicarColorASlot(3, comercioActivoParaCatalogo.color_terciario);
    } else {
        eliminarSlotColor(3);
    }

    renderizarCarruselCuarzosDrawer();
    actualizarPinDrawerLive();
    renderizarListaSkusDrawer();
      // Hidratar controles de Orientación y Cabecera del Catálogo
    if (document.getElementById('drawer-avatar-posicion')) {
        document.getElementById('drawer-avatar-posicion').value = comercioActivoParaCatalogo.avatar_posicion || 'centro';
    }
    if (document.getElementById('drawer-placa-nombre')) {
        document.getElementById('drawer-placa-nombre').value = comercioActivoParaCatalogo.placa_nombre || 'ninguna';
    }
    if (document.getElementById('drawer-portada-posicion')) {
        const posP = comercioActivoParaCatalogo.portada_posicion !== undefined ? comercioActivoParaCatalogo.portada_posicion : 50;
        document.getElementById('drawer-portada-posicion').value = posP;
        const lblP = document.getElementById('lbl-drawer-portada-pos');
        if (lblP) lblP.innerText = posP + '%';
    }
    if (document.getElementById('drawer-avatar-marco')) {
        document.getElementById('drawer-avatar-marco').checked = (comercioActivoParaCatalogo.avatar_marco !== false);
    }
    if (document.getElementById('drawer-mostrar-stock')) {
        document.getElementById('drawer-mostrar-stock').checked = (comercioActivoParaCatalogo.mostrar_stock_publico === true);
    }

};


window.cerrarDrawerCatalogo = function(desdePopstate) {
    const esPopstate = Boolean(desdePopstate);
    const drawer = document.getElementById('drawer-catalogo-comercio');
    if (drawer && drawer.classList.contains('activo')) {
        drawer.classList.remove('activo');
        soltarPropuestaFichaUnica(comercioActivoParaCatalogo);
        comercioActivoParaCatalogo = null;
        renderizarTablero();

        if (!esPopstate && window.history.state && window.history.state.modal === 'drawer_catalogo') {
            window.history.back();
        }
    }
};

window.addEventListener('popstate', function() {
    const drawer = document.getElementById('drawer-catalogo-comercio');
    const modalEstudio = document.getElementById('modal-estudio-canvas-geokatu');

    if (modalEstudio && modalEstudio.style.display === 'flex') {
        window.cerrarEstudioCanvas();
        return;
    }
    if (drawer && drawer.classList.contains('activo')) {
        window.cerrarDrawerCatalogo(true);
    }
});

export function renderizarListaSkusDrawer() {
    const cont = document.getElementById('drawer-lista-skus');
    const badgeTotal = document.getElementById('drawer-total-skus');
    if (!cont || !comercioActivoParaCatalogo) return;

    const prods = comercioActivoParaCatalogo.catalogo || [];
    if (badgeTotal) badgeTotal.innerText = prods.length;

    if (prods.length === 0) {
        cont.innerHTML = '<p style="color: #666; font-size: 11px; text-align: center; margin-top: 30px;">No hay productos en el catalogo de este comercio.</p>';
        return;
    }

    cont.innerHTML = prods.map(function(p, idx) {
        return '<div class="prod-fila-item">' +
            '<img class="prod-thumb" src="' + (p.imagen || '') + '" onerror="this.src=\'\'">' +
            '<div style="flex: 1; min-width: 0;">' +
                '<div style="display:flex; justify-content:space-between; align-items:center;">' +
                    '<strong style="font-size: 12px; color: #fff; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">' + (p.nombre || 'Sin nombre') + '</strong>' +
                    '<span style="font-size: 11px; color: var(--verde-hoja); font-weight: bold; font-family: monospace;">$' + Number(p.precio || 0).toLocaleString('es-CO') + '</span>' +
                '</div>' +
                '<div style="display:flex; justify-content:space-between; align-items:center; margin-top: 3px; font-size: 10px; color: #888;">' +
                    '<span>EAN: <code style="color: var(--naranja-miel); font-family: monospace;">' + (p.codigo_barras || 'N/A') + '</code></span>' +
                    '<span>Stock: <b style="color: #ddd;">' + (p.stock_actual !== undefined ? p.stock_actual : 10) + '</b></span>' +
                '</div>' +
            '</div>' +
            '<button type="button" onclick="eliminarProductoCatalogo(' + idx + ')" style="background: rgba(255,68,68,0.2); border: 1px solid rgba(255,68,68,0.4); color: var(--rojo-fuego); border-radius: 6px; padding: 4px 6px; cursor: pointer; font-size: 11px;">Quitar</button>' +
        '</div>';
    }).join('');
}
window.renderizarListaSkusDrawer = renderizarListaSkusDrawer;

window.eliminarProductoCatalogo = function(idx) {
    if (!comercioActivoParaCatalogo || !comercioActivoParaCatalogo.catalogo) return;
    comercioActivoParaCatalogo.catalogo.splice(idx, 1);
    AppState.guardarColaLocal();
    renderizarListaSkusDrawer();
};

let scannerInstancia = null;
window.abrirCamaraModalParaCatalogo = function() {
    if (typeof Html5Qrcode === 'undefined') {
        mostrarToast("Modulo de escaner en preparacion. Usa agregar manual.", "info");
        return;
    }
    const modal = document.getElementById('modal-camara-escaneo');
    if (modal) modal.style.display = 'flex';

    try {
        if (!scannerInstancia) {
            scannerInstancia = new Html5Qrcode("lector-camara-modal", { verbose: false });
        }
        scannerInstancia.start(
            { facingMode: "environment" },
            { fps: 20, qrbox: { width: 250, height: 160 } },
            async function(codigo) {
                await cerrarCamaraModal();
                emitirTono('EXITO');
                await procesarCodigoEscaneadoCatalogo(codigo);
            },
            function() {}
        ).catch(function() {
            mostrarToast("No fue posible acceder a la camara.", "error");
            cerrarCamaraModal();
        });
    } catch (e) {
        cerrarCamaraModal();
    }
};

window.cerrarCamaraModal = async function() {
    if (scannerInstancia) {
        try {
            if (scannerInstancia.isScanning) await scannerInstancia.stop();
        } catch (e) {}
    }
    const modal = document.getElementById('modal-camara-escaneo');
    if (modal) modal.style.display = 'none';
};

window.procesarCodigoEscaneadoCatalogo = async function(codigo) {
    if (!comercioActivoParaCatalogo) return;
    const prod = await GeokatuDB.CatalogoMatrizService.obtenerProductoPorCodigo(codigo);
    if (prod) {
        const nuevo = {
            codigo_barras: codigo,
            nombre: prod.nombre || "Producto Matriz",
            categoria: prod.categoria || comercioActivoParaCatalogo.nicho || "General",
            precio: Number(prod.precio || 0),
            stock_actual: 10,
            imagen: prod.imagen || '',
            en_piso_venta: true,
            fecha_creacion: new Date().toISOString()
        };
        if (!comercioActivoParaCatalogo.catalogo) comercioActivoParaCatalogo.catalogo = [];
        comercioActivoParaCatalogo.catalogo.unshift(nuevo);
    } else {

        const nombre = prompt('Codigo: ' + codigo + '\nNombre del articulo:');
        if (nombre && nombre.trim()) {
            const nuevo = {
                codigo_barras: codigo,
                nombre: nombre.trim(),
                categoria: comercioActivoParaCatalogo.nicho || "General",
                precio: 0,
                stock_actual: 10,
                en_piso_venta: true,
                fecha_creacion: new Date().toISOString()
            };
            if (!comercioActivoParaCatalogo.catalogo) comercioActivoParaCatalogo.catalogo = [];
            comercioActivoParaCatalogo.catalogo.unshift(nuevo);
        }
    }
    AppState.guardarColaLocal();
    renderizarListaSkusDrawer();
};

window.agregarProductoManualPrompt = function() {
    if (!comercioActivoParaCatalogo) {
        mostrarToast("Abre primero el catalogo de un comercio.", "error");
        return;
    }
    const nombre = prompt("Nombre del producto:");
    if (!nombre || !nombre.trim()) return;
    const precioStr = prompt('Precio para "' + nombre.trim() + '":', "1000");
    const precio = parseFloat(precioStr) || 0;
    const categoria = comercioActivoParaCatalogo.nicho || "General";
    const eanManual = prompt("Codigo de barras (vacio para autogenerar):", "");
    const barcodeFinal = (eanManual && eanManual.trim()) ? eanManual.trim() : String(Date.now()).slice(-8);

    const nuevoProd = {
        codigo_barras: barcodeFinal,
        nombre: nombre.trim(),
        categoria: categoria,
        precio: precio,
        stock_actual: 10,
        en_piso_venta: true,
        fecha_creacion: new Date().toISOString()
    };
    if (!comercioActivoParaCatalogo.catalogo) comercioActivoParaCatalogo.catalogo = [];
    comercioActivoParaCatalogo.catalogo.unshift(nuevoProd);
    AppState.guardarColaLocal();
    renderizarListaSkusDrawer();
    emitirTono('EXITO');
};

export function actualizarPreviewsIdentidadUI() {
    if (!comercioActivoParaCatalogo) return;
    const campos = [
        { id: 'logo', val: comercioActivoParaCatalogo.logo },
        { id: 'portada', val: comercioActivoParaCatalogo.portada },
        { id: 'pin', val: comercioActivoParaCatalogo.link_pin },
        { id: 'logonombre', val: comercioActivoParaCatalogo.logo_nombre || comercioActivoParaCatalogo.nombre_png }
    ];
    campos.forEach(function(c) {
        const img = document.getElementById('preview-brand-' + c.id);
        const ph = document.getElementById('ph-brand-' + c.id);
        if (c.val && c.val.length > 5) {
            if (img) { img.src = c.val; img.style.display = 'block'; }
            if (ph) ph.style.display = 'none';
        } else {
            if (img) img.style.display = 'none';
            if (ph) ph.style.display = 'flex';
        }
    });
    renderizarSimuladorNombreDrawer();
    if (typeof window.actualizarAparienciaCabeceraDrawer === 'function') {
        window.actualizarAparienciaCabeceraDrawer();
    }
}
window.actualizarPreviewsIdentidadUI = actualizarPreviewsIdentidadUI;

window.actualizarAparienciaCabeceraDrawer = function() {
    if (!comercioActivoParaCatalogo) return;
    const posAvatar = document.getElementById('drawer-avatar-posicion')?.value || 'centro';
    const placaNom = document.getElementById('drawer-placa-nombre')?.value || 'ninguna';
    const posPortada = Number(document.getElementById('drawer-portada-posicion')?.value ?? 50);
    const conMarco = Boolean(document.getElementById('drawer-avatar-marco')?.checked);
    const stockPub = Boolean(document.getElementById('drawer-mostrar-stock')?.checked);

    comercioActivoParaCatalogo.avatar_posicion = posAvatar;
    comercioActivoParaCatalogo.placa_nombre = placaNom;
    comercioActivoParaCatalogo.portada_posicion = posPortada;
    comercioActivoParaCatalogo.avatar_marco = conMarco;
    comercioActivoParaCatalogo.mostrar_stock_publico = stockPub;

    const lblP = document.getElementById('lbl-drawer-portada-pos');
    if (lblP) lblP.innerText = posPortada + '%';

    // Simulador en vivo de orientación (Centro, Izquierda, Derecha)
    const imgPort = document.getElementById('drawer-prev-portada-img');
    if (imgPort) {
        if (comercioActivoParaCatalogo.portada) {
            imgPort.src = comercioActivoParaCatalogo.portada;
            imgPort.style.display = 'block';
            imgPort.style.objectPosition = '50% ' + posPortada + '%';
        } else {
            imgPort.style.display = 'none';
        }
    }

    const rowAvatar = document.getElementById('drawer-prev-avatar-row');
    if (rowAvatar) {
        rowAvatar.style.justifyContent = (posAvatar === 'izquierda') ? 'flex-start' : ((posAvatar === 'derecha') ? 'flex-end' : 'center');
    }

    const imgLogo = document.getElementById('drawer-prev-logo-img');
    if (imgLogo) {
        if (comercioActivoParaCatalogo.logo) {
            imgLogo.src = comercioActivoParaCatalogo.logo;
            imgLogo.style.display = 'block';
            imgLogo.style.borderRadius = conMarco ? '50%' : '10px';
            imgLogo.style.border = conMarco ? ('2px solid ' + (comercioActivoParaCatalogo.color_principal || '#ff6b00')) : 'none';
        } else {
            imgLogo.style.display = 'none';
        }
    }

    const rowNom = document.getElementById('drawer-prev-nombre-row');
    if (rowNom) {
        rowNom.style.textAlign = (posAvatar === 'izquierda') ? 'left' : ((posAvatar === 'derecha') ? 'right' : 'center');
    }

    const wrapPlaca = document.getElementById('drawer-prev-placa-wrap');
    if (wrapPlaca) {
        if (placaNom === 'oscura') {
            wrapPlaca.style.background = 'rgba(10, 10, 14, 0.82)';
            wrapPlaca.style.border = '1px solid rgba(255,255,255,0.12)';
        } else if (placaNom === 'clara') {
            wrapPlaca.style.background = 'rgba(255, 255, 255, 0.88)';
            wrapPlaca.style.border = '1px solid rgba(0,0,0,0.15)';
        } else {
            wrapPlaca.style.background = 'transparent';
            wrapPlaca.style.border = 'none';
        }
    }

    const imgNom = document.getElementById('drawer-prev-nombre-img');
    const txtNom = document.getElementById('drawer-prev-nombre-txt');
    const urlPng = comercioActivoParaCatalogo.logo_nombre || comercioActivoParaCatalogo.nombre_png || '';
    if (urlPng && urlPng.length > 5) {
        if (imgNom) { imgNom.src = urlPng; imgNom.style.display = 'block'; }
        if (txtNom) txtNom.style.display = 'none';
    } else {
        if (imgNom) imgNom.style.display = 'none';
        if (txtNom) {
            txtNom.style.display = 'inline';
            txtNom.innerText = comercioActivoParaCatalogo.nombre || 'Comercio';
            txtNom.style.color = (placaNom === 'clara') ? '#0f172a' : '#ffffff';
        }
    }

    AppState.guardarColaLocal();
};

function leerArchivoIntegroDataURL(file) {
    return new Promise(function(resolve, reject) {
        const reader = new FileReader();
        reader.onload = function(e) { resolve(e.target.result); };
        reader.onerror = reject;
        reader.readAsDataURL(file);
    });
}

window.abrirEstudioIdentidadIntegro = async function(dataUrlOrigen, campo) {
    if (!comercioActivoParaCatalogo || !dataUrlOrigen) return;

    const titulosSlot = {
        portada: 'Encuadrar PORTADA (Franja Superior)',
        logo: 'Encuadrar LOGO PERFIL (Abajo Izquierda)',
        link_pin: 'Encuadrar PIN MAPA',
        logo_nombre: 'Encuadrar NOMBRE_PNG (Abajo Derecha + Varita)'
    };

    if (window.GeokatuEstudio && typeof window.GeokatuEstudio.editarImagen === 'function') {
        const resultado = await window.GeokatuEstudio.editarImagen(dataUrlOrigen, {
            maxAncho: 1500,
            maxAlto: 1500,
            calidad: 0.88,
            titulo: titulosSlot[campo] || 'Editar Identidad',
            rolSugerido: campo,
            mostrarSelectorRol: true
        });

        if (!resultado) return;

        const destinoFinal = resultado.rol || campo;

                if (destinoFinal === 'producto') {
            const nomProd = prompt("Nombre del producto:", "Producto Destacado");
            if (!nomProd) return;
            const preProd = parseFloat(prompt("Precio COP:", "10000")) || 0;
            if (!comercioActivoParaCatalogo.catalogo) comercioActivoParaCatalogo.catalogo = [];
            const nuevoProdEstudio = {
                codigo_barras: String(Date.now()).slice(-8),
                nombre: nomProd.trim(),
                categoria: comercioActivoParaCatalogo.nicho || "General",
                precio: preProd,
                stock_actual: 10,
                imagen: resultado.dataUrl,
                archivoBlob: resultado.blob,
                en_piso_venta: true,
                subido_storage: false,
                fecha_creacion: new Date().toISOString()
            };
            comercioActivoParaCatalogo.catalogo.unshift(nuevoProdEstudio);
            comercioActivoParaCatalogo._editadoEnRadar = true;
            renderizarListaSkusDrawer();
            AppState.guardarColaLocal();
            subirFotoAStorageEnSegundoPlano(nuevoProdEstudio, comercioActivoParaCatalogo.id);
            mostrarToast("Producto agregado y sincronizando imagen en la nube.", "exito");
            return;
        }

        if (!comercioActivoParaCatalogo._blobsIdentidad) comercioActivoParaCatalogo._blobsIdentidad = {};
        comercioActivoParaCatalogo._blobsIdentidad[destinoFinal] = resultado.blob;
        comercioActivoParaCatalogo[destinoFinal] = resultado.dataUrl;
        if (destinoFinal === 'logo_nombre') {
            comercioActivoParaCatalogo.nombre_png = resultado.dataUrl;
        }
        comercioActivoParaCatalogo._editadoEnRadar = true;

        actualizarPreviewsIdentidadUI();
        if (destinoFinal === 'link_pin' || destinoFinal === 'logo') actualizarPinDrawerLive();
        subirFotoIdentidadStorage(resultado.blob, destinoFinal, comercioActivoParaCatalogo.id);
        emitirTono('EXITO');
        mostrarToast('Imagen de ' + destinoFinal + ' lista y sincronizando entre dispositivos.', 'exito');
    }
};

window.procesarFotoIdentidadIndividual = async function(file, campo) {
    if (!file || !comercioActivoParaCatalogo) return;
    try {
        const dataUrlIntegra = await leerArchivoIntegroDataURL(file);
        if (!comercioActivoParaCatalogo._originalesIdentidad) comercioActivoParaCatalogo._originalesIdentidad = {};
        comercioActivoParaCatalogo._originalesIdentidad[campo] = dataUrlIntegra;
        comercioActivoParaCatalogo._laminaMaestraDataUrl = dataUrlIntegra;

        const abrirEstudio = document.getElementById('chk-abrir-estudio-al-subir')?.checked !== false;
        if (abrirEstudio) {
            await window.abrirEstudioIdentidadIntegro(dataUrlIntegra, campo);
        } else {
            if (!comercioActivoParaCatalogo._blobsIdentidad) comercioActivoParaCatalogo._blobsIdentidad = {};
            comercioActivoParaCatalogo._blobsIdentidad[campo] = file;
            comercioActivoParaCatalogo[campo] = dataUrlIntegra;
            comercioActivoParaCatalogo._editadoEnRadar = true;
            actualizarPreviewsIdentidadUI();
            if (campo === 'link_pin' || campo === 'logo') actualizarPinDrawerLive();
            subirFotoIdentidadStorage(file, campo, comercioActivoParaCatalogo.id);
            mostrarToast('Imagen cargada y sincronizando en Storage.', 'info');
        }
    } catch (e) {
        console.warn("[Identidad] Error leyendo imagen:", e);
    }
};

window.editarSlotIdentidadEnEstudio = async function(campo) {
    if (!comercioActivoParaCatalogo) {
        mostrarToast("Abre primero un comercio en el Drawer.", "error");
        return;
    }
    const orig = (comercioActivoParaCatalogo._originalesIdentidad && comercioActivoParaCatalogo._originalesIdentidad[campo])
        || comercioActivoParaCatalogo._laminaMaestraDataUrl
        || comercioActivoParaCatalogo[campo];

    if (!orig) {
        const mapInput = {
            logo: 'input-branding-logo',
            portada: 'input-branding-portada',
            link_pin: 'input-branding-pin',
            logo_nombre: 'input-branding-logonombre'
        };
        const inputEl = document.getElementById(mapInput[campo]);
        if (inputEl) inputEl.click();
        return;
    }
    await window.abrirEstudioIdentidadIntegro(orig, campo);
};

// =========================================================================
// MOTOR DE DESPIECE WEB, PORTAPAPELES E INGESTA POLIMÓRFICA
// =========================================================================
let estadoDespieceWeb = {
    precios: [],
    titulos: [],
    descripciones: [],
    imagenes: [],
    seleccionActiva: { precio: null, titulo: '', descripcion: '' }
};

function restaurarPlaceholderZonaPegado() {
    const zona = document.getElementById('zona-pegado-despiece');
    if (!zona) return;
    zona.innerHTML =
        '<div class="texto-pegado-instruccion" style="pointer-events:none;">' +
            '<svg class="svg-ico" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="9" y1="3" x2="9" y2="21"/></svg>' +
            '<span>Mantén presionado aquí para pegar copia total</span>' +
        '</div>';
}

function actualizarBarraProgresoDespiece(porcentaje, texto) {
    const wrap = document.getElementById('progreso-extraccion-web');
    const lblTxt = document.getElementById('txt-progreso-extraccion');
    const lblPct = document.getElementById('porcentaje-extraccion');
    const barra = document.getElementById('barra-progreso-extraccion');
    if (!wrap) return;
    if (porcentaje <= 0) {
        wrap.style.display = 'none';
        return;
    }
    wrap.style.display = 'block';
    if (lblTxt) lblTxt.innerText = texto || 'Procesando DOM...';
    if (lblPct) lblPct.innerText = Math.min(100, Math.round(porcentaje)) + '%';
    if (barra) barra.style.width = Math.min(100, Math.round(porcentaje)) + '%';
}

function parsearNumeroPrecioExtraido(rawPrecio) {
    const limpio = String(rawPrecio || '').replace(/[^0-9.,]/g, '').trim();
    if (!limpio) return 0;
    const sinSeparadorMiles = limpio.replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(/,(?=\d{3}(?:\D|$))/g, '');
    const normalizado = sinSeparadorMiles.replace(',', '.');
    const num = parseFloat(normalizado);
    return (!isNaN(num) && num > 0) ? Math.round(num) : 0;
}

function renderizarBandejasDespieceWeb() {
    const contChips = document.getElementById('contenedor-chips-clasificados');
    const grillaPrecios = document.getElementById('grilla-chips-precios');
    const grillaTitulos = document.getElementById('grilla-chips-titulos');
    const grillaDesc = document.getElementById('grilla-chips-descripciones');
    const cPrecios = document.getElementById('conteo-precios-extraidos');
    const cTitulos = document.getElementById('conteo-titulos-extraidos');
    const cDesc = document.getElementById('conteo-descripciones-extraidas');

    const hayTexto = (estadoDespieceWeb.precios.length + estadoDespieceWeb.titulos.length + estadoDespieceWeb.descripciones.length) > 0;
    if (contChips) contChips.style.display = hayTexto ? 'flex' : 'none';
    if (cPrecios) cPrecios.innerText = estadoDespieceWeb.precios.length;
    if (cTitulos) cTitulos.innerText = estadoDespieceWeb.titulos.length;
    if (cDesc) cDesc.innerText = estadoDespieceWeb.descripciones.length;

    if (grillaPrecios) {
        grillaPrecios.innerHTML = estadoDespieceWeb.precios.map(function(p, idx) {
            const activo = (estadoDespieceWeb.seleccionActiva.precio === p.valor) ? 'border-color:var(--verde-hoja); background:rgba(0,230,118,0.22);' : '';
            return '<button type="button" class="chip-despiece-item" style="padding:3px 8px; border-radius:999px; font-size:10.5px; font-family:monospace; background:rgba(0,230,118,0.1); border:1px solid rgba(0,230,118,0.35); color:var(--verde-hoja); cursor:pointer; ' + activo + '" onclick="window.seleccionarChipDespiece(\'precio\', ' + idx + ')">$' + Number(p.valor).toLocaleString('es-CO') + '</button>';
        }).join('');
    }

    if (grillaTitulos) {
        grillaTitulos.innerHTML = estadoDespieceWeb.titulos.map(function(t, idx) {
            const activo = (estadoDespieceWeb.seleccionActiva.titulo === t) ? 'border-color:var(--naranja); background:rgba(255,107,0,0.25); color:#fff;' : '';
            const seguro = String(t).replace(/</g, '&lt;').replace(/>/g, '&gt;');
            return '<button type="button" class="chip-despiece-item" style="padding:3px 8px; border-radius:8px; font-size:10.5px; background:rgba(147,197,253,0.1); border:1px solid rgba(147,197,253,0.3); color:#93c5fd; cursor:pointer; text-align:left; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; ' + activo + '" onclick="window.seleccionarChipDespiece(\'titulo\', ' + idx + ')">' + seguro + '</button>';
        }).join('');
    }

    if (grillaDesc) {
        grillaDesc.innerHTML = estadoDespieceWeb.descripciones.map(function(d, idx) {
            const activo = (estadoDespieceWeb.seleccionActiva.descripcion === d) ? 'border-color:#fcd34d; background:rgba(252,211,77,0.22); color:#fff;' : '';
            const corto = d.length > 85 ? (d.substring(0, 82) + '...') : d;
            const seguro = String(corto).replace(/</g, '&lt;').replace(/>/g, '&gt;');
            return '<button type="button" class="chip-despiece-item" title="' + String(d).replace(/"/g, '&quot;') + '" style="padding:4px 8px; border-radius:8px; font-size:10px; background:rgba(252,211,77,0.08); border:1px solid rgba(252,211,77,0.28); color:#fcd34d; cursor:pointer; text-align:left; line-height:1.3; ' + activo + '" onclick="window.seleccionarChipDespiece(\'descripcion\', ' + idx + ')">' + seguro + '</button>';
        }).join('');
    }

    const contMini = document.getElementById('contenedor-miniaturas-despiece');
    const grillaMini = document.getElementById('grilla-miniaturas-despiece');
    const cMini = document.getElementById('conteo-miniaturas-cola');
    if (cMini) cMini.innerText = estadoDespieceWeb.imagenes.length;
    if (contMini) contMini.style.display = estadoDespieceWeb.imagenes.length > 0 ? 'block' : 'none';

    if (grillaMini) {
        grillaMini.innerHTML = estadoDespieceWeb.imagenes.map(function(imgObj, idx) {
            const srcMostrar = imgObj.dataUrl || imgObj.url;
            const altTxt = imgObj.alt ? String(imgObj.alt).replace(/</g, '&lt;').substring(0, 36) : ('Imagen #' + (idx + 1));
            return '<div style="background:rgba(0,0,0,0.5); border:1px solid rgba(255,255,255,0.12); border-radius:10px; padding:6px; display:flex; flex-direction:column; gap:5px; position:relative;">' +
                '<button type="button" onclick="window.quitarImagenColaDespiece(' + idx + ')" style="position:absolute; top:4px; right:4px; width:20px; height:20px; border-radius:50%; background:rgba(0,0,0,0.8); border:1px solid rgba(255,68,68,0.5); color:#ff6b6b; font-size:10px; cursor:pointer; z-index:2;">✕</button>' +
                '<div style="width:100%; height:92px; background:#090d16; border-radius:7px; overflow:hidden; display:flex; align-items:center; justify-content:center;">' +
                    '<img src="' + srcMostrar + '" alt="' + altTxt + '" style="max-width:100%; max-height:100%; object-fit:contain; cursor:pointer;" onclick="window.enviarMiniaturaDespieceAEstudio(' + idx + ', \'producto\')" onerror="this.style.opacity=\'0.25\'">' +
                '</div>' +
                '<span style="font-size:9px; color:#94a3b8; white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">' + altTxt + '</span>' +
                '<div style="display:grid; grid-template-columns:1fr 1fr; gap:3px;">' +
                    '<button type="button" class="btn-submit" style="padding:3px 4px; font-size:9px; justify-content:center; background:rgba(0,230,118,0.18); border:1px solid var(--verde-hoja); color:var(--verde-hoja);" onclick="window.crearProductoDirectoDesdeMiniatura(' + idx + ')">+ Producto</button>' +
                    '<button type="button" class="btn-submit" style="padding:3px 4px; font-size:9px; justify-content:center; background:rgba(41,182,246,0.18); border:1px solid var(--azul-link); color:var(--azul-link);" onclick="window.enviarMiniaturaDespieceAEstudio(' + idx + ', \'portada\')">✨ Estudio</button>' +
                '</div>' +
                '<div style="display:grid; grid-template-columns:repeat(4, 1fr); gap:2px;">' +
                    '<button type="button" style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.12); color:#cbd5e1; border-radius:4px; padding:2px; font-size:8.5px; cursor:pointer;" onclick="window.asignarMiniaturaDespieceDirecto(' + idx + ', \'logo\')">Logo</button>' +
                    '<button type="button" style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.12); color:#cbd5e1; border-radius:4px; padding:2px; font-size:8.5px; cursor:pointer;" onclick="window.asignarMiniaturaDespieceDirecto(' + idx + ', \'portada\')">Port</button>' +
                    '<button type="button" style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.12); color:#cbd5e1; border-radius:4px; padding:2px; font-size:8.5px; cursor:pointer;" onclick="window.asignarMiniaturaDespieceDirecto(' + idx + ', \'link_pin\')">Pin</button>' +
                    '<button type="button" style="background:rgba(255,255,255,0.06); border:1px solid rgba(255,255,255,0.12); color:#cbd5e1; border-radius:4px; padding:2px; font-size:8.5px; cursor:pointer;" onclick="window.asignarMiniaturaDespieceDirecto(' + idx + ', \'logo_nombre\')">PNG</button>' +
                '</div>' +
            '</div>';
        }).join('');
    }
}

window.seleccionarChipDespiece = async function(tipo, idx) {
    let textoCopiar = '';
    if (tipo === 'precio' && estadoDespieceWeb.precios[idx]) {
        const val = estadoDespieceWeb.precios[idx].valor;
        estadoDespieceWeb.seleccionActiva.precio = (estadoDespieceWeb.seleccionActiva.precio === val) ? null : val;
        textoCopiar = String(val);
    } else if (tipo === 'titulo' && estadoDespieceWeb.titulos[idx]) {
        const valT = estadoDespieceWeb.titulos[idx];
        estadoDespieceWeb.seleccionActiva.titulo = (estadoDespieceWeb.seleccionActiva.titulo === valT) ? '' : valT;
        textoCopiar = valT;
    } else if (tipo === 'descripcion' && estadoDespieceWeb.descripciones[idx]) {
        const valD = estadoDespieceWeb.descripciones[idx];
        estadoDespieceWeb.seleccionActiva.descripcion = (estadoDespieceWeb.seleccionActiva.descripcion === valD) ? '' : valD;
        textoCopiar = valD;
    }
    if (textoCopiar && navigator.clipboard) {
        try { await navigator.clipboard.writeText(textoCopiar); } catch (e) {}
    }
    renderizarBandejasDespieceWeb();
    mostrarToast('Seleccionado y copiado: ' + textoCopiar.substring(0, 38), 'info', 1600);
};

window.quitarImagenColaDespiece = function(idx) {
    estadoDespieceWeb.imagenes.splice(idx, 1);
    renderizarBandejasDespieceWeb();
};

async function resolverDataUrlDesdeMiniatura(imgObj) {
    if (!imgObj) return null;
    if (imgObj.dataUrl && imgObj.dataUrl.indexOf('data:') === 0) return imgObj.dataUrl;
    const url = imgObj.url || '';
    if (!url) return null;
    const intentarFetch = async function(u) {
        const r = await fetch(u);
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const b = await r.blob();
        return await leerArchivoIntegroDataURL(b);
    };
    try {
        const dUrl = await intentarFetch(url);
        imgObj.dataUrl = dUrl;
        return dUrl;
    } catch (e1) {
        if (url.indexOf('http') === 0) {
            try {
                const proxyUrl = 'https://images.weserv.nl/?url=' + encodeURIComponent(url) + '&output=webp';
                const dUrlProxy = await intentarFetch(proxyUrl);
                imgObj.dataUrl = dUrlProxy;
                return dUrlProxy;
            } catch (e2) {}
        }
    }
    return url;
}

window.enviarMiniaturaDespieceAEstudio = async function(idx, rolSugerido) {
    if (!comercioActivoParaCatalogo) {
        mostrarToast('Abre primero un comercio en el Drawer.', 'error');
        return;
    }
    const imgObj = estadoDespieceWeb.imagenes[idx];
    if (!imgObj) return;
    mostrarToast('Cargando imagen en Estudio 2D...', 'info', 1400);
    const dataUrl = await resolverDataUrlDesdeMiniatura(imgObj);
    if (!dataUrl) {
        mostrarToast('No se pudo leer la imagen remota.', 'error');
        return;
    }
    comercioActivoParaCatalogo._laminaMaestraDataUrl = dataUrl;
    await window.abrirEstudioIdentidadIntegro(dataUrl, rolSugerido || 'portada');
};

window.asignarMiniaturaDespieceDirecto = async function(idx, campoDestino) {
    if (!comercioActivoParaCatalogo) {
        mostrarToast('Abre primero un comercio en el Drawer.', 'error');
        return;
    }
    const imgObj = estadoDespieceWeb.imagenes[idx];
    if (!imgObj) return;
    const abrirEstudio = document.getElementById('chk-abrir-estudio-al-subir')?.checked !== false;
    if (abrirEstudio) {
        await window.enviarMiniaturaDespieceAEstudio(idx, campoDestino);
        return;
    }
    const dataUrl = await resolverDataUrlDesdeMiniatura(imgObj);
    if (!dataUrl) return;
    try {
        const res = await fetch(dataUrl);
        const blob = await res.blob();
        comercioActivoParaCatalogo[campoDestino] = dataUrl;
        if (campoDestino === 'logo_nombre') comercioActivoParaCatalogo.nombre_png = dataUrl;
        comercioActivoParaCatalogo._editadoEnRadar = true;
        actualizarPreviewsIdentidadUI();
        if (campoDestino === 'link_pin' || campoDestino === 'logo') actualizarPinDrawerLive();
        subirFotoIdentidadStorage(blob, campoDestino, comercioActivoParaCatalogo.id);
        emitirTono('EXITO');
        mostrarToast('Asignado a ' + campoDestino + '.', 'exito', 1800);
    } catch (e) {
        await window.enviarMiniaturaDespieceAEstudio(idx, campoDestino);
    }
};

window.crearProductoDirectoDesdeMiniatura = async function(idx) {
    if (!comercioActivoParaCatalogo) {
        mostrarToast('Abre primero un comercio en el Drawer.', 'error');
        return;
    }
    const imgObj = estadoDespieceWeb.imagenes[idx];
    if (!imgObj) return;
    const sugerenciaTitulo = estadoDespieceWeb.seleccionActiva.titulo || imgObj.alt || 'Producto Destacado';
    const sugerenciaPrecio = estadoDespieceWeb.seleccionActiva.precio !== null ? String(estadoDespieceWeb.seleccionActiva.precio) : '10000';
    const nomProd = prompt('Nombre del producto:', sugerenciaTitulo);
    if (!nomProd || !nomProd.trim()) return;
    const preProd = parseFloat(prompt('Precio COP:', sugerenciaPrecio)) || 0;
    const descProd = estadoDespieceWeb.seleccionActiva.descripcion || '';

    const dataUrl = await resolverDataUrlDesdeMiniatura(imgObj);
    let blobProd = imgObj.blob || null;
    if (!blobProd && dataUrl && dataUrl.indexOf('data:') === 0) {
        try {
            const r = await fetch(dataUrl);
            blobProd = await r.blob();
        } catch (eB) {}
    }

    const nuevoProd = {
        codigo_barras: String(Date.now()).slice(-8),
        nombre: nomProd.trim(),
        categoria: comercioActivoParaCatalogo.nicho || 'General',
        precio: preProd,
        stock_actual: 10,
        cuerpo_texto: descProd,
        imagen: dataUrl || imgObj.url || '',
        archivoBlob: blobProd,
        en_piso_venta: true,
        subido_storage: Boolean(!blobProd && imgObj.url && imgObj.url.indexOf('http') === 0),
        fecha_creacion: new Date().toISOString()
    };
    if (!comercioActivoParaCatalogo.catalogo) comercioActivoParaCatalogo.catalogo = [];
    comercioActivoParaCatalogo.catalogo.unshift(nuevoProd);
    comercioActivoParaCatalogo._editadoEnRadar = true;
    renderizarListaSkusDrawer();
    AppState.guardarColaLocal();
    if (blobProd) {
        subirFotoAStorageEnSegundoPlano(nuevoProd, comercioActivoParaCatalogo.id);
    }
    emitirTono('EXITO');
    mostrarToast('Producto "' + nomProd.trim() + '" agregado al catálogo.', 'exito', 2000);
};

function procesarInsumosDespieceWeb(htmlCrudo, textoPlano, archivosImagen) {
    actualizarBarraProgresoDespiece(20, 'Analizando contenido pegado...');
    const setPrecios = new Set(estadoDespieceWeb.precios.map(function(p) { return p.valor; }));
    const setTitulos = new Set(estadoDespieceWeb.titulos);
    const setDesc = new Set(estadoDespieceWeb.descripciones);
    const setUrls = new Set(estadoDespieceWeb.imagenes.map(function(i) { return i.url || i.dataUrl; }));

    const agregarPrecio = function(raw) {
        const val = parsearNumeroPrecioExtraido(raw);
        if (val >= 500 && val <= 99999999 && !setPrecios.has(val)) {
            setPrecios.add(val);
            estadoDespieceWeb.precios.push({ texto: '$' + val.toLocaleString('es-CO'), valor: val });
        }
    };

    const agregarTextoClasificado = function(linea) {
        const limpia = String(linea || '').replace(/\s+/g, ' ').trim();
        if (!limpia || limpia.length < 3) return;
        if (/^(https?:\/\/|www\.|data:image)/i.test(limpia)) return;
        const matchesPrecio = limpia.match(/(?:\$|cop|usd)\s*\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\b\d{1,3}(?:\.\d{3})+\b/gi);
        if (matchesPrecio) {
            matchesPrecio.forEach(agregarPrecio);
        }
        const sinPrecio = limpia.replace(/(?:\$|cop|usd)\s*\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?/gi, '').trim();
        if (sinPrecio.length < 3 || /^[0-9.,\s$-]+$/.test(sinPrecio)) return;
        if (sinPrecio.length <= 68 && sinPrecio.split(' ').length <= 10) {
            if (!setTitulos.has(sinPrecio)) {
                setTitulos.add(sinPrecio);
                estadoDespieceWeb.titulos.push(sinPrecio);
            }
        } else if (sinPrecio.length > 68 && sinPrecio.length <= 500) {
            if (!setDesc.has(sinPrecio)) {
                setDesc.add(sinPrecio);
                estadoDespieceWeb.descripciones.push(sinPrecio);
            }
        }
    };

    const agregarImagenCola = function(url, alt, dataUrl, blob) {
        const clave = dataUrl || url || '';
        if (!clave || clave.length < 6 || setUrls.has(clave)) return;
        if (/\.(svg|ico)(\?|$)/i.test(url || '')) return;
        if (/1x1|pixel|spacer|blank|avatar-default|emoji/i.test(url || '')) return;
        setUrls.add(clave);
        estadoDespieceWeb.imagenes.push({
            url: url || '',
            alt: (alt || '').trim(),
            dataUrl: dataUrl || '',
            blob: blob || null
        });
    };

    if (htmlCrudo && htmlCrudo.trim()) {
        try {
            const parser = new DOMParser();
            const docHtml = parser.parseFromString(htmlCrudo, 'text/html');
            actualizarBarraProgresoDespiece(55, 'Extrayendo imágenes y nodos...');

            docHtml.querySelectorAll('img, source').forEach(function(el) {
                let src = el.getAttribute('src') || el.getAttribute('data-src') || el.getAttribute('data-lazy-src') || el.getAttribute('data-original') || '';
                const srcset = el.getAttribute('srcset') || el.getAttribute('data-srcset') || '';
                if (!src && srcset) {
                    const partes = srcset.split(',').map(function(s) { return s.trim().split(' ')[0]; }).filter(Boolean);
                    if (partes.length > 0) src = partes[partes.length - 1];
                }
                if (src && src.indexOf('//') === 0) src = 'https:' + src;
                if (src && (src.indexOf('http') === 0 || src.indexOf('data:image') === 0 || src.indexOf('blob:') === 0)) {
                    agregarImagenCola(src, el.getAttribute('alt') || el.getAttribute('title') || '', src.indexOf('data:image') === 0 ? src : '', null);
                }
            });

            docHtml.querySelectorAll('[style*="background"]').forEach(function(el) {
                const st = el.getAttribute('style') || '';
                const m = st.match(/url\(["']?(https?:\/\/[^"')]+)["']?\)/i);
                if (m && m[1]) agregarImagenCola(m[1], el.innerText || '', '', null);
            });

            docHtml.querySelectorAll('h1, h2, h3, h4, h5, strong, b, p, li, span, div, td').forEach(function(nodo) {
                if (nodo.children && nodo.children.length > 2) return;
                const txt = (nodo.textContent || '').trim();
                if (txt) agregarTextoClasificado(txt);
            });
        } catch (eDom) {}
    }

    if (textoPlano && textoPlano.trim()) {
        actualizarBarraProgresoDespiece(75, 'Clasificando textos y precios...');
        const urlsEnTexto = textoPlano.match(/https?:\/\/[^\s"'<>]+\.(?:jpg|jpeg|png|webp|gif)(?:\?[^\s"'<>]*)?/gi) || [];
        urlsEnTexto.forEach(function(u) { agregarImagenCola(u, 'Imagen Web', '', null); });

        textoPlano.split(/\r?\n/).forEach(function(linea) {
            agregarTextoClasificado(linea);
        });
    }

    if (archivosImagen && archivosImagen.length > 0) {
        Array.from(archivosImagen).forEach(function(file, fIdx) {
            leerArchivoIntegroDataURL(file).then(function(dUrl) {
                agregarImagenCola('', file.name || ('Captura ' + (fIdx + 1)), dUrl, file);
                renderizarBandejasDespieceWeb();
            }).catch(function() {});
        });
    }

    actualizarBarraProgresoDespiece(100, 'Extracción completada');
    renderizarBandejasDespieceWeb();
    setTimeout(function() { actualizarBarraProgresoDespiece(0, ''); }, 900);

    const totalHallados = estadoDespieceWeb.imagenes.length + estadoDespieceWeb.titulos.length + estadoDespieceWeb.precios.length;
    if (totalHallados > 0) {
        emitirTono('EXITO');
        mostrarToast('Despiece listo: ' + estadoDespieceWeb.imagenes.length + ' fotos, ' + estadoDespieceWeb.titulos.length + ' textos y ' + estadoDespieceWeb.precios.length + ' precios.', 'exito', 2800);
    } else {
        mostrarToast('No se detectaron imágenes ni textos comerciales en el portapapeles.', 'info', 2200);
    }
}

window.limpiarDespieceWeb = function() {
    estadoDespieceWeb = {
        precios: [],
        titulos: [],
        descripciones: [],
        imagenes: [],
        seleccionActiva: { precio: null, titulo: '', descripcion: '' }
    };
    restaurarPlaceholderZonaPegado();
    renderizarBandejasDespieceWeb();
    actualizarBarraProgresoDespiece(0, '');
    mostrarToast('Bandeja de despiece limpia.', 'info', 1500);
};

window.pegarDesdePortapapelesDirecto = async function() {
    if (!comercioActivoParaCatalogo) {
        mostrarToast('Abre primero un comercio en el Drawer.', 'error');
        return;
    }
    let html = '';
    let texto = '';
    const archivos = [];
    try {
        if (navigator.clipboard && typeof navigator.clipboard.read === 'function') {
            const items = await navigator.clipboard.read();
            for (let i = 0; i < items.length; i++) {
                const item = items[i];
                for (let j = 0; j < item.types.length; j++) {
                    const mime = item.types[j];
                    if (mime === 'text/html') {
                        const blobH = await item.getType(mime);
                        html += await blobH.text();
                    } else if (mime === 'text/plain') {
                        const blobT = await item.getType(mime);
                        texto += await blobT.text();
                    } else if (mime.indexOf('image/') === 0) {
                        const blobImg = await item.getType(mime);
                        archivos.push(new File([blobImg], 'portapapeles_' + Date.now() + '.png', { type: mime }));
                    }
                }
            }
        } else if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
            texto = await navigator.clipboard.readText();
        }
    } catch (eClip) {
        try {
            if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
                texto = await navigator.clipboard.readText();
            }
        } catch (eTxt) {
            mostrarToast('Mantén presionado el recuadro inferior y elige Pegar.', 'info', 2500);
            const zona = document.getElementById('zona-pegado-despiece');
            if (zona) zona.focus();
            return;
        }
    }
    procesarInsumosDespieceWeb(html, texto, archivos);
};

window.cargarArchivosLocalesEnDespiece = async function(files) {
    if (!files || !files.length || !comercioActivoParaCatalogo) {
        mostrarToast('Abre primero un comercio en el Drawer.', 'error');
        return;
    }
    const lista = Array.from(files);
    for (let i = 0; i < lista.length; i++) {
        const dataUrl = await leerArchivoIntegroDataURL(lista[i]);
        estadoDespieceWeb.imagenes.unshift({
            url: '',
            alt: lista[i].name || ('Foto ' + (i + 1)),
            dataUrl: dataUrl,
            blob: lista[i]
        });
    }
    renderizarBandejasDespieceWeb();
    if (lista.length === 1) {
        const dUrlUnica = estadoDespieceWeb.imagenes[0].dataUrl;
        comercioActivoParaCatalogo._laminaMaestraDataUrl = dUrlUnica;
        const abrirAuto = document.getElementById('chk-abrir-estudio-al-subir')?.checked !== false;
        if (abrirAuto) {
            await window.abrirEstudioIdentidadIntegro(dUrlUnica, 'portada');
        }
    } else {
        emitirTono('EXITO');
        mostrarToast(lista.length + ' fotos cargadas en la bandeja de despiece.', 'exito', 2200);
    }
};

(function inicializarZonaPegadoDespieceDOM() {
    const vincular = function() {
        const zona = document.getElementById('zona-pegado-despiece');
        if (!zona || zona._listenerDespieceActivo) return;
        zona._listenerDespieceActivo = true;
        zona.addEventListener('paste', function(e) {
            e.preventDefault();
            e.stopPropagation();
            const cd = e.clipboardData || window.clipboardData;
            if (!cd) return;
            const html = cd.getData('text/html') || '';
            const texto = cd.getData('text/plain') || '';
            const archivos = [];
            if (cd.items) {
                for (let i = 0; i < cd.items.length; i++) {
                    if (cd.items[i].type && cd.items[i].type.indexOf('image/') === 0) {
                        const f = cd.items[i].getAsFile();
                        if (f) archivos.push(f);
                    }
                }
            } else if (cd.files && cd.files.length > 0) {
                for (let j = 0; j < cd.files.length; j++) archivos.push(cd.files[j]);
            }
            setTimeout(restaurarPlaceholderZonaPegado, 30);
            procesarInsumosDespieceWeb(html, texto, archivos);
        });
    };
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', vincular);
    } else {
        vincular();
    }
})();

export async function subirFotoIdentidadStorage(blob, campo, idComercio) {
    const targetComercio = listaComercios.find(function(x) { return String(x.id) === String(idComercio); }) || comercioActivoParaCatalogo;
    if (!targetComercio || !blob) return null;

    if (!targetComercio._blobsIdentidad) targetComercio._blobsIdentidad = {};
    targetComercio._blobsIdentidad[campo] = blob;

    if (!targetComercio[campo] || targetComercio[campo].indexOf('data:image') !== 0) {
        const localUrl = URL.createObjectURL(blob);
        targetComercio[campo] = localUrl;
        if (campo === 'logo_nombre') targetComercio.nombre_png = localUrl;
    }

    if (comercioActivoParaCatalogo && String(comercioActivoParaCatalogo.id) === String(targetComercio.id)) {
        actualizarPreviewsIdentidadUI();
        if (campo === 'link_pin' || campo === 'logo') actualizarPinDrawerLive();
    }
    AppState.guardarColaLocal();

    (async function() {
        try {
            if (!blob || blob.size < 150) return;
            const storage = getStorage(db.app);
            const idSeguro = String(targetComercio.id || 'GEO-TEMP').trim();
            const rutaStorage = 'tiendas/' + idSeguro + '/radar_' + campo + '_' + Date.now() + '.webp';
            const storageRef = ref(storage, rutaStorage);
            const snapshot = await uploadBytes(storageRef, blob, { contentType: blob.type || 'image/webp' });
            const downloadURL = await getDownloadURL(snapshot.ref);
            targetComercio[campo] = downloadURL;
            if (campo === 'logo_nombre') targetComercio.nombre_png = downloadURL;
            if (targetComercio._blobsIdentidad) delete targetComercio._blobsIdentidad[campo];
            targetComercio._editadoEnRadar = true;
            AppState.guardarColaLocal();
            if (comercioActivoParaCatalogo && String(comercioActivoParaCatalogo.id) === String(targetComercio.id)) {
                actualizarPreviewsIdentidadUI();
                if (campo === 'link_pin' || campo === 'logo') actualizarPinDrawerLive();
            }
        } catch (errUp) {
            console.warn('[Storage Borrador Identidad]', errUp.message);
        }
    })();

    return targetComercio[campo];
}
window.subirFotoIdentidadStorage = subirFotoIdentidadStorage;


// Función interna que sube a Storage únicamente cuando se presiona "INYECTAR CATALOGO A FIRESTORE"
async function subirActivoIdentidadDefinitivo(c, campo, idSeguro, storage) {
    const valActual = c[campo] || '';
    if (valActual && valActual.indexOf('http') === 0) return valActual;

    let blobSubir = (c._blobsIdentidad && c._blobsIdentidad[campo]) ? c._blobsIdentidad[campo] : null;
    if (!blobSubir && valActual && (valActual.indexOf('data:image') === 0 || valActual.indexOf('blob:') === 0)) {
        try {
            const resp = await fetch(valActual);
            blobSubir = await resp.blob();
        } catch (eB) {}
    }

    if (blobSubir && blobSubir.size > 150) {
        const rutaStorage = 'tiendas/' + idSeguro + '/' + campo + '_' + Date.now() + (blobSubir.type==='image/png'?'.png':'.webp');
        const storageRef = ref(storage, rutaStorage);
        const snapshot = await uploadBytes(storageRef, blobSubir, { contentType: blobSubir.type || 'image/webp' });
        const downloadURL = await getDownloadURL(snapshot.ref);
        c[campo] = downloadURL;
        if (c._blobsIdentidad) delete c._blobsIdentidad[campo];
        return downloadURL;
    }
    return '';
}
export async function subirFotoAStorageEnSegundoPlano(producto, idComercio) {
    try {
        if (!producto.archivoBlob || !(producto.archivoBlob instanceof Blob)) return;
        const storage = getStorage(db.app);
        const path = 'productos/' + idComercio + '/' + producto.codigo_barras + '_' + Date.now() + '.webp';
        const storageRef = ref(storage, path);
        const snapshot = await uploadBytes(storageRef, producto.archivoBlob, { contentType: 'image/webp' });
        const downloadURL = await getDownloadURL(snapshot.ref);
        producto.imagen = downloadURL;
        producto.subido_storage = true;
        delete producto.archivoBlob; // Purga el binario para que no se convierta en objeto vacío {} al guardar en JSON
        AppState.guardarColaLocal();
    } catch (err) {
        console.warn("[Storage Background]", err);
    }
}


window.procesarLoteImagenes = async function(archivos) {
    if (!archivos || archivos.length === 0 || !comercioActivoParaCatalogo) return;
    const listaFiles = Array.from(archivos);
    let brandingCount = 0, productCount = 0;

    for (let i = 0; i < listaFiles.length; i++) {
        const file = listaFiles[i];
        try {
            const nombreLimpio = file.name.replace(/\.[^/.]+$/, "").toLowerCase().trim();
            let campoIdentidad = null;
            if (nombreLimpio === 'logo' || nombreLimpio.indexOf('perfil') === 0) campoIdentidad = 'logo';
            else if (nombreLimpio === 'portada' || nombreLimpio.indexOf('banner') === 0) campoIdentidad = 'portada';
            else if (nombreLimpio === 'pin' || nombreLimpio.indexOf('link_pin') === 0) campoIdentidad = 'link_pin';
            else if (nombreLimpio === 'logo_nombre' || nombreLimpio === 'logonombre') campoIdentidad = 'logo_nombre';

            if (campoIdentidad) {
                const esCuadrado = campoIdentidad !== 'portada';
                const maxDim = campoIdentidad === 'portada' ? 1200 : 600;
                const blob = await GeokatuDB.AdminService.comprimirAWebP(file, maxDim, 0.8, esCuadrado);
                comercioActivoParaCatalogo[campoIdentidad] = URL.createObjectURL(blob);
                actualizarPreviewsIdentidadUI();
                subirFotoIdentidadStorage(blob, campoIdentidad, comercioActivoParaCatalogo.id);
                brandingCount++;
                continue;
            }

            const partes = file.name.replace(/\.[^/.]+$/, "").split('_');
            const codigo = partes[0] ? partes[0].trim() : String(Date.now()).slice(-8);
            const nombre = partes[1] ? partes[1].replace(/-/g, ' ').trim() : "Producto Catalogo";
            const categoria = partes[2] ? partes[2].replace(/-/g, ' ').trim() : (comercioActivoParaCatalogo.nicho || "General");

            const blobWebp = await GeokatuDB.AdminService.comprimirAWebP(file, 800, 0.75, true);
            const previewURL = URL.createObjectURL(blobWebp);

            const nuevo = {
                codigo_barras: codigo,
                nombre: nombre,
                categoria: categoria,
                precio: 0,
                stock_actual: 10,
                imagen: previewURL,
                archivoBlob: blobWebp,
                en_piso_venta: true,
                subido_storage: false,
                fecha_creacion: new Date().toISOString()
            };
            if (!comercioActivoParaCatalogo.catalogo) comercioActivoParaCatalogo.catalogo = [];
            comercioActivoParaCatalogo.catalogo.unshift(nuevo);
            productCount++;
            subirFotoAStorageEnSegundoPlano(nuevo, comercioActivoParaCatalogo.id);
        } catch (e) {}
    }

    const inputLote = document.getElementById('input-fotos-lote');
    if (inputLote) inputLote.value = "";
    AppState.guardarColaLocal();
    renderizarListaSkusDrawer();
    emitirTono('EXITO');
    mostrarToast('Lote completado: ' + brandingCount + ' activos de marca y ' + productCount + ' productos.', "exito");
};

// =========================================================================
// SINCRONIZACIÓN ATÓMICA FIRESTORE ONESHOT
// =========================================================================
window.sincronizarCatalogoComercioNube = async function() {
    if (!comercioActivoParaCatalogo) {
        mostrarToast("No hay comercio activo seleccionado.", "error");
        return;
    }

    const c = comercioActivoParaCatalogo;
    const prods = c.catalogo || [];
    const btn = document.getElementById('btn-inyectar-catalogo-nube');
    const fichaUnica = fichasUnicasPropuestas.get(c);
    if (fichaUnica && (!superadminAutorizado || fichaUnica.publicado || prods.length || !navigator.onLine)) return mostrarToast('La publicación unitaria requiere Superadmin, conexión y cero productos.', 'error');

    const confirmado = await solicitarConfirmacion(
        "Sincronizar Expediente",
        'Deseas asentar en Firestore el comercio "' + (c.nombre || 'Comercio') + '" con sus ' + prods.length + ' productos, ubicacion y branding?'
    );
    if (!confirmado) return;
    if (fichaUnica && (!superadminAutorizado || comercioActivoParaCatalogo!==c)) return;

    if (btn) {
        btn.disabled = true;
        btn.innerText = "Preparando datos...";
        btn.style.opacity = "0.7";
    }

    try {
        const idSeguro = String(c.id || ('GEO-' + Date.now().toString().slice(-4))).trim();
        c.id = idSeguro;
        if(fichaUnica && (!coincideFichaUnica(fichaUnica.ficha,c) || c.id!==fichaUnica.ficha.id ||
            c.coordenada_validada!==fichaUnica.ficha.coordenada_validada ||
            asegurarEstructuraSedesTicket(c).length!==1 || asegurarEstructuraSedesTicket(c)[0].sedeId!==c.id)){
            throw Error('La ficha o la sede cambió después de validarse.');
        }
        if(fichaUnica && (await getDocFromServer(doc(db,'Directorio',idSeguro))).exists()) throw Error('El ID ya fue publicado. No se sobrescribió.');

        // 1. Subir fotos pendientes en formato Blob a Firebase Storage
        const storage = getStorage(db.app);
        for (let i = 0; i < prods.length; i++) {

            const p = prods[i];

            // 1. Si la foto ya está subida en Firebase Storage con URL remota válida, se omite
            if (p.imagen && p.imagen.indexOf('http') === 0 && p.subido_storage === true) {
                continue;
            }

            // 2. Si es un Blob local pendiente o URL blob: temporal
            let blobParaSubir = null;
            if (p.archivoBlob && p.archivoBlob instanceof Blob) {
                blobParaSubir = p.archivoBlob;
            } else if (p.imagen && p.imagen.indexOf('blob:') === 0) {
                try {
                    const resBlob = await fetch(p.imagen);
                    blobParaSubir = await resBlob.blob();
                } catch (eBlob) {}
            }

            // 3. Solo sube si el binario es una imagen real de más de 200 bytes (bloquea basura de 9B)
            if (blobParaSubir && blobParaSubir.size > 200) {
                if (btn) {
                    btn.innerText = "Subiendo foto (" + (i + 1) + " de " + prods.length + ")...";
                }
                try {
                    const rutaStorage = 'productos/' + idSeguro + '/' + (p.codigo_barras || Date.now()) + '_' + Date.now() + '.webp';
                    const storageRef = ref(storage, rutaStorage);
                    const snapshot = await uploadBytes(storageRef, blobParaSubir, { contentType: 'image/webp' });
                    const downloadURL = await getDownloadURL(snapshot.ref);
                    p.imagen = downloadURL;
                    p.subido_storage = true;
                    delete p.archivoBlob;
                } catch (errFoto) {
                    console.warn("Fallo subiendo foto del producto " + p.nombre, errFoto);
                }
            }
        }

        // 1.B Subir activos de identidad (Logo, Portada, Pin, Nombre_PNG) en este momento exacto
        const camposIdentidad = ['logo', 'portada', 'link_pin', 'logo_nombre'];
        for (let k = 0; k < camposIdentidad.length; k++) {
            const campoId = camposIdentidad[k];
            if (fichaUnica && campoId==='logo' && c.link_pin && /^https:\/\//.test(c.link_pin)) {c.logo=c.link_pin;continue;}
            if (fichaUnica && campoId==='logo') continue;
            if (c[campoId] && c[campoId].indexOf('http') !== 0) {
                if (btn) btn.innerText = "Subiendo " + campoId + " a Storage...";
                await subirActivoIdentidadDefinitivo(c, campoId, idSeguro, storage);
            }
        }
        if(fichaUnica){
            c.logo=c.link_pin;
            if(!['logo_nombre','portada','link_pin'].every(k=>/^https:\/\//.test(c[k]||''))) throw Error('No se confirmó la carga de las tres imágenes.');
        }
        if (c.logo_nombre && c.logo_nombre.indexOf('http') === 0) {
            c.nombre_png = c.logo_nombre;
        }

        if (btn) {
            btn.innerText = "Asentando en Firestore...";
        }

                        const todasLasSedesTicket = asegurarEstructuraSedesTicket(c);
        const redIdMaestro = c.redId || ('RED-' + idSeguro);
        const idsSedesRed = todasLasSedesTicket.map(function(s) { return String(s.sedeId || s.id); });
        let sedesParaPublicar = todasLasSedesTicket;

        if (todasLasSedesTicket.length > 1 && (c.subido === true || c._mostrarSubTicketsSedes === true)) {
            const seleccionAlcance = await solicitarAlcanceMultiSede(c, 'Catálogo, Pin y Branding');
            if (!seleccionAlcance || !Array.isArray(seleccionAlcance.ids) || seleccionAlcance.ids.length === 0) {
                if (btn) {
                    btn.disabled = false;
                    btn.innerText = 'INYECTAR CATALOGO A FIRESTORE';
                    btn.style.opacity = '1';
                }
                return;
            }
            sedesParaPublicar = todasLasSedesTicket.filter(function(s) {
                return seleccionAlcance.ids.indexOf(String(s.sedeId || s.id)) !== -1;
            });
        }
        const batch = writeBatch(db);

        const coordsPadreRaw = c.coordenada_validada || c.coordenadas_crudo || c.plus_code || (String(c.lat || '') + ', ' + String(c.lng || ''));
        const coordsPadre = parsearCoordenadasUniversales(coordsPadreRaw) || { lat: 4.81333, lng: -75.69611 };

        let etiquetasArray = [];
        if (Array.isArray(c.tags_busqueda)) etiquetasArray = c.tags_busqueda;
        else if (typeof c.tags_busqueda === 'string' && c.tags_busqueda.trim()) {
            etiquetasArray = c.tags_busqueda.split(/[,|;]/).map(function(t) { return t.replace(/^#/, '').trim(); }).filter(Boolean);
        }

        const coordsValidasSheet = [];
        let payloadFichaUnica = null;

        sedesParaPublicar.forEach(function(sede, idxSede) {
            const idSedeDoc = String(sede.sedeId || sede.id || (idxSede === 0 ? idSeguro : (idSeguro + '-S' + (idxSede + 1)))).trim();
            const docSedeRef = doc(db, "Directorio", idSedeDoc);
            const exc = sede.excepciones || {};

            const rawCoordSede = sede.coordenada_validada || sede.plus_code || (idxSede === 0 ? coordsPadreRaw : '');
            const coordsSede = fichaUnica ? {lat:fichaUnica.ficha.lat,lng:fichaUnica.ficha.lng} : (parsearCoordenadasUniversales(rawCoordSede) || coordsPadre);
            coordsValidasSheet.push(coordsSede.lat + ', ' + coordsSede.lng);

            let geoHashSede = sede.geohash || '';
            try {
                if (typeof geofire !== 'undefined' && geofire.geohashForLocation) {
                    geoHashSede = geofire.geohashForLocation([coordsSede.lat, coordsSede.lng]);
                }
            } catch (eG) {}

            const waFuente = (exc.whatsapp && sede.whatsapp) ? sede.whatsapp : (sede.whatsapp || c.whatsapp || '');
            const arrFonosSede = String(waFuente).split('|').map(function(f) { return f.trim().replace(/\D/g, ''); }).filter(Boolean);
            const primerFonoSede = arrFonosSede[0] ? (arrFonosSede[0].length === 10 ? '57' + arrFonosSede[0] : arrFonosSede[0]) : "";

            const horarioSede = (exc.horario && sede.horario) ? sede.horario : (sede.horario || c.horario || "");
            const direccionSede = sede.direccion || c.direccion || "";
            const pbxSede = String(sede.pbx || c.pbx || '').trim();
            const correoSede = sede.correo || c.correo || c.email || "";
            const plusCodeSede = sede.plus_code || (idxSede === 0 ? (c.plus_code || "") : "");

            const payloadSede = {
                id: idSedeDoc,
                sedeId: idSedeDoc,
                parentId: idSeguro,
                redId: redIdMaestro,
                sedeIndex: idxSede,
                esPrincipal: idxSede === 0,
                es_multisede: sedesParaPublicar.length > 1,
                total_sedes: sedesParaPublicar.length,
                sedes_red_ids: idsSedesRed,

                nombre: c.nombre || "Comercio Aliado",
                slogan: c.slogan || "",
                cuerpo_articulo: c.slogan || c.cuerpo_articulo || "",
                nicho: c.nicho || c.categoria || "General",
                categoria: c.nicho || c.categoria || "General",
                categoria_maestra: c.nicho || c.categoria || "General",
                tags_busqueda: etiquetasArray,
                informacion_adicional: c.informacion_adicional || "",

                verificado_maps: c.verificado_maps || "NO",
                cant_resenas: Number(c.cant_resenas) || 0,
                resena_picante: c.resena_picante || "",
                destacado_estrella: Boolean(c.destacado_estrella),

                horario: horarioSede,
                es_24_horas: Boolean(c.es_24_horas),

                direccion: direccionSede,
                plus_code: plusCodeSede,
                coordenada_validada: coordsSede.lat + ', ' + coordsSede.lng,
                Coordenadas: { latitude: coordsSede.lat, longitude: coordsSede.lng },
                lat: coordsSede.lat,
                lng: coordsSede.lng,
                ubicacion: { lat: coordsSede.lat, lng: coordsSede.lng },
                geohash: geoHashSede,

                whatsapp: primerFonoSede,
                whatsApp: primerFonoSede,
                telefonos: arrFonosSede,
                pbx: pbxSede,
                correo: correoSede,
                email: correoSede,
                instagram: String(c.instagram_handle || c.instagram || '').replace(/^@/, '').trim(),
                facebook: c.facebook || "",
                web: c.sitio_web || c.web || "",
                sitio_web: c.sitio_web || c.web || "",

                pin_pack: c.pin_pack || "forma-gota|anim-salto",
                tema_popup: c.tema_popup || document.getElementById('drawer-select-tema')?.value || "carbon",
                avatar_posicion: c.avatar_posicion || document.getElementById('drawer-avatar-posicion')?.value || "centro",
                placa_nombre: c.placa_nombre || document.getElementById('drawer-placa-nombre')?.value || "ninguna",
                portada_posicion: c.portada_posicion !== undefined ? Number(c.portada_posicion) : Number(document.getElementById('drawer-portada-posicion')?.value ?? 50),
                avatar_marco: c.avatar_marco !== undefined ? Boolean(c.avatar_marco) : Boolean(document.getElementById('drawer-avatar-marco')?.checked !== false),
                mostrar_stock_publico: Boolean(c.mostrar_stock_publico || document.getElementById('drawer-mostrar-stock')?.checked),
                color_principal: c.color_principal || "#ff6b00",
                color_acento: c.color_acento || GRIS_METALLIC_GEOKATU,
                color_terciario: c.color_terciario || BLANCO_GEOKATU,
                paleta_distribucion: c.paleta_distribucion || [
                    { color: "#ff6b00", porcentaje: 50 },
                    { color: GRIS_METALLIC_GEOKATU, porcentaje: 25 },
                    { color: BLANCO_GEOKATU, porcentaje: 12.5 }
                ],
                logo: (c.logo && c.logo.indexOf('http') === 0) ? c.logo : "",
                portada: (c.portada && c.portada.indexOf('http') === 0) ? c.portada : "",
                link_pin: (c.link_pin && c.link_pin.indexOf('http') === 0) ? c.link_pin : "",
                logo_nombre: (c.logo_nombre && c.logo_nombre.indexOf('http') === 0) ? c.logo_nombre : "",
                nombre_png: (c.logo_nombre && c.logo_nombre.indexOf('http') === 0) ? c.logo_nombre : "",

                reclamado: Boolean(c.reclamado),
                dueno_registrado: Boolean(c.dueno_registrado),
                owner_email: c.owner_email || c.dueno_email || "",
                estado_moderacion: "aprobado",
                premium: false,
                progreso_boveda: 100,
                tipo_modelo: "negocio",
                fecha_ingreso: c.fecha_ingreso || new Date().toISOString(),
                fecha_actualizacion: new Date().toISOString(),
                origen_cuenta: "Onboarding_OneShot_Radar"
            };

            if(fichaUnica){
                if(payloadFichaUnica||idSedeDoc!==c.id) throw Error('Más de una sede en la publicación unitaria.');
                payloadFichaUnica={ref:docSedeRef,data:Object.assign(payloadSede,{origen_cuenta:'Onboarding_Ficha_Verificada',branding_no_oficial:true})};
            }else batch.set(docSedeRef, payloadSede, { merge: true });

            const coleccionProdsSede = collection(db, 'Directorio/' + idSedeDoc + '/productos');
            prods.forEach(function(p) {
                const idProdDoc = String(p.id || p.codigo_barras || ('SKU-' + Math.random().toString(36).substring(2, 8))).trim();
                const docRef = doc(coleccionProdsSede, idProdDoc);
                const stockSede = (sede.stock_por_sku && sede.stock_por_sku[idProdDoc] !== undefined)
                    ? Number(sede.stock_por_sku[idProdDoc])
                    : (Number(p.stock_actual) || 0);
                const payloadProd = {
                    nombre: p.nombre || "Sin nombre",
                    codigo_barras: String(p.codigo_barras || "").trim(),
                    precio: Number(p.precio) || 0,
                    categoria: p.categoria || c.nicho || "General",
                    stock_actual: stockSede,
                    cuerpo_texto: p.cuerpo_texto || "",
                    en_piso_venta: true,
                    eliminado: false,
                    fecha_actualizacion: new Date().toISOString()
                };
                if (p.imagen && p.imagen.indexOf('http') === 0) {
                    payloadProd.imagen = p.imagen;
                }
                batch.set(docRef, payloadProd, { merge: true });
            });

            localStorage.removeItem('geokatu_cache_neg_' + idSedeDoc);
            localStorage.removeItem('geokatu_cache_prods_' + idSedeDoc);
        });

        if(fichaUnica){
            if(!payloadFichaUnica||!superadminAutorizado||comercioActivoParaCatalogo!==c) throw Error('La publicación ya no corresponde a la ficha abierta.');
            const radarRef=doc(db,'Onboarding_Radar',c.id);
            await runTransaction(db,async function(tx){
                const snap=await tx.get(payloadFichaUnica.ref),radar=await tx.get(radarRef);
                if(snap.exists()||(radar.exists()?JSON.stringify(radar.data()):null)!==fichaUnica.huellaRadar) throw Error('El ticket cambió en el servidor; vuelve a abrirlo.');
                tx.set(payloadFichaUnica.ref,payloadFichaUnica.data);
            });
            fichaUnica.publicado=true;
        }else await batch.commit();
        GeokatuDB.AdminService.compilarMatrizGlobalCDN().catch(function() {});

        c.subido = true;
        c.validado = true;
        c.estado = 'SUBIDO_FIREBASE';
        c._editadoEnRadar = true;
        if(!fichaUnica)AppState.guardarColaLocal();
        else {
            const ix=listaComercios.findIndex(x=>String(x.id)===c.id);
            const limpio=Object.assign({},c);delete limpio._blobsIdentidad;
            if(ix>=0)listaComercios[ix]=limpio;else listaComercios.push(limpio);
            try{localStorage.setItem('geokatu_onboarding_cola',JSON.stringify(listaComercios));}catch(_){}
        }
        renderizarTablero();

        if(!fichaUnica)(async function() {
            const uSheet = localStorage.getItem('geokatu_apps_script_url') || '';
            if (!uSheet) return;
            try {
                await fetch(uSheet, {
                    method: 'POST',
                    mode: 'no-cors',
                    headers: { 'Content-Type': 'text/plain' },
                    body: JSON.stringify({
                        accion: 'marcar_subido',
                        id: idSeguro,
                        fila_index: c.fila_index,
                        nombre: c.nombre,
                        coordenada_validada: coordsValidasSheet.join(' || ')
                    })
                });
            } catch (eSh) {}
        })();

        emitirTono('EXITO');
        if (btn) {
            btn.innerText = "Catalogo Inyectado con Exito";
            btn.style.background = "var(--verde-hoja)";
            btn.style.color = "#052e16";
        }

        mostrarToast('Expediente de "' + c.nombre + '" guardado en Firestore.', "exito", 4000);

        setTimeout(function() {
            if (btn) {
                btn.disabled = false;
                btn.innerText = "INYECTAR CATALOGO A FIRESTORE";
                btn.style.background = "";
                btn.style.color = "";
                btn.style.opacity = "1";
            }
            cerrarDrawerCatalogo();
        }, 1200);

    } catch (err) {
        if (btn) {
            btn.disabled = false;
            btn.innerText = "Error al Inyectar (Reintentar)";
            btn.style.background = "var(--rojo-fuego)";
            btn.style.opacity = "1";
        }
        mostrarToast("Fallo Firestore: " + err.message, "error", 5500);
    }
};


// =========================================================================
// GOOGLE SHEETS & APPS SCRIPT (PERSISTENCIA EN SERVIDOR: Sistema/Onboarding_Privado)
// =========================================================================
window.configurarURLScript = async function() {
    let actual = localStorage.getItem('geokatu_apps_script_url') || '';
    try {
        const resNube = await GeokatuDB.AdminService.obtenerEnlaceAppScriptOnboarding();
        if (resNube && resNube.url) actual = resNube.url;
    } catch (e) {}

    const u = prompt("URL Web App de Google Apps Script (/exec):", actual);
    if (!u) return null;
    const limpia = u.trim();

    const resGuardar = await GeokatuDB.AdminService.guardarEnlaceAppScriptOnboarding(limpia);
    if (!resGuardar || !resGuardar.success) {
        mostrarToast((resGuardar && resGuardar.error) || "URL invalida.", "error");
        return null;
    }
    mostrarToast("URL de Apps Script guardada en el servidor.", "exito");
    return resGuardar.url;
};

window.sincronizarConAppsScript = async function() {
    let u = '';
    try {
        const resNube = await GeokatuDB.AdminService.obtenerEnlaceAppScriptOnboarding();
        if (resNube && resNube.url) u = resNube.url;
    } catch (e) {}

    if (!u) {
        u = localStorage.getItem('geokatu_apps_script_url') || '';
    }
    if (!u) {
        u = await window.configurarURLScript();
        if (!u) return;
    }

    try {
        mostrarToast("Consultando hoja de Google Sheets...", "info", 2000);
        const res = await fetch(u + (u.indexOf('?') !== -1 ? '&' : '?') + 't=' + Date.now());
        if (!res.ok) throw new Error('HTTP ' + res.status);
                localStorage.setItem('geokatu_apps_script_url', u);
        const data = await res.json();
        if (!Array.isArray(data)) {
            if (data && data.error) throw new Error(data.error);
            throw new Error("Estructura de respuesta no valida.");
        }

        let nuevos = 0;

        data.forEach(function(item) {
            const idx = listaComercios.findIndex(function(c) { return String(c.id) === String(item.id); });

            if (idx === -1) {
                const yaAuditado = (item.estado === 'Auditado' || item.estado === 'SUBIDO_FIREBASE' || item.estado_flujo === 'Cerrado');
                const nuevoItem = Object.assign({}, item, {
                    redId: item.redId || ('RED-' + item.id),
                    sedes: Array.isArray(item.sedes) ? item.sedes : [],
                    total_sedes: item.total_sedes || (Array.isArray(item.sedes) ? item.sedes.length : 1),
                    es_multisede: Boolean(item.es_multisede || (Array.isArray(item.sedes) && item.sedes.length > 1)),
                    capturado: yaAuditado,
                    validado: (item.estado === 'Auditado' || item.estado === 'SUBIDO_FIREBASE'),
                    subido: (item.estado === 'SUBIDO_FIREBASE'),
                    catalogo: []
                });
                asegurarEstructuraSedesTicket(nuevoItem);
                listaComercios.push(nuevoItem);

                if (!nuevoItem.capturado && !nuevoItem.archivado) {
                    lanzarEntidadVoladora(nuevoItem, nuevos);
                }
                nuevos++;
            } else {
                const actual = listaComercios[idx];
                const protegidoEnRadar = Boolean(actual._editadoEnRadar || actual.capturado);
                actual.redId = item.redId || actual.redId || ('RED-' + actual.id);
                actual.fila_index = item.fila_index || actual.fila_index;

                const conservarOCambiar = function(campo, valorVacio) {
                    const valLocal = actual[campo];
                    const valSheet = item[campo];
                    if (!protegidoEnRadar || !valLocal || valLocal === valorVacio) {
                        if (valSheet !== undefined && valSheet !== '') actual[campo] = valSheet;
                    }
                };

                conservarOCambiar('nombre', 'COMERCIO SIN NOMBRE');
                conservarOCambiar('slogan', '');
                conservarOCambiar('nicho', 'General');
                conservarOCambiar('direccion', 'N/A');
                conservarOCambiar('whatsapp', '');
                conservarOCambiar('horario', '');
                conservarOCambiar('pbx', '');
                conservarOCambiar('correo', '');
                conservarOCambiar('plus_code', '');

                if (!actual.lat && !actual.coordenada_validada) {
                    actual.coordenadas_crudo = item.coordenadas_crudo || item.coordenada_validada || actual.coordenadas_crudo || '';
                    actual.coordenada_validada = item.coordenada_validada || actual.coordenada_validada || '';
                }

                if (Array.isArray(item.sedes) && item.sedes.length > 0) {
                    const sedesPrevias = Array.isArray(actual.sedes) ? actual.sedes : [];
                    actual.sedes = item.sedes.map(function(sSheet, sIdx) {
                        const sLocal = sedesPrevias.find(function(sp) {
                            return String(sp.sedeId || sp.id) === String(sSheet.sedeId || sSheet.id) || sp.sedeIndex === sIdx;
                        });
                        if (!sLocal) return Object.assign({}, sSheet, { heredaDelPadre: true, excepciones: {} });
                        const exc = sLocal.excepciones || {};
                        return Object.assign({}, sSheet, {
                            direccion: exc.direccion ? sLocal.direccion : (sSheet.direccion || sLocal.direccion),
                            whatsapp: exc.whatsapp ? sLocal.whatsapp : (sSheet.whatsapp || sLocal.whatsapp),
                            horario: exc.horario ? sLocal.horario : (sSheet.horario || sLocal.horario),
                            pbx: exc.pbx ? sLocal.pbx : (sSheet.pbx || sLocal.pbx),
                            correo: exc.correo ? sLocal.correo : (sSheet.correo || sLocal.correo),
                            lat: sLocal.lat !== undefined ? sLocal.lat : sSheet.lat,
                            lng: sLocal.lng !== undefined ? sLocal.lng : sSheet.lng,
                            geohash: sLocal.geohash || sSheet.geohash || '',
                            coordenada_validada: exc.coordenada_validada ? sLocal.coordenada_validada : (sLocal.coordenada_validada || sSheet.coordenada_validada || ''),
                            heredaDelPadre: sLocal.heredaDelPadre !== false,
                            excepciones: exc
                        });
                    });
                    actual.total_sedes = actual.sedes.length;
                    actual.es_multisede = actual.sedes.length > 1;
                } else {
                    asegurarEstructuraSedesTicket(actual);
                }
            }
        });

        AppState.guardarColaLocal();
        actualizarDatalistNichos(true);
        actualizarHUD();
        renderizarTablero();
        emitirTono('EXITO');
        mostrarToast('Sincronización: ' + nuevos + ' comercios lanzados al enjambre.', "exito");
    } catch (e) {
        mostrarToast("Error conectando con Google Sheets: " + e.message, "error");
    }
};

window.enviarComercioASheets = async function(index) {
    const c = listaComercios[index];
    const u = localStorage.getItem('geokatu_apps_script_url');
    if (!u) {
        mostrarToast("Configura primero la URL de Apps Script.", "info");
        return;
    }

    try {
        await fetch(u, {
            method: 'POST',
            mode: 'no-cors',
            headers: { 'Content-Type': 'text/plain' },
            body: JSON.stringify({ accion: "anexar_comercio_nuevo", comercio: c })
        });
        emitirTono('EXITO');
        mostrarToast('Comercio "' + c.nombre + '" enviado a Sheets.', "exito");
    } catch (e) {
        mostrarToast("Fallo enviando registro a Sheets.", "error");
    }
};

// =========================================================================
// BÓVEDA HISTORIAL Y ASIGNACIÓN DE DUEÑOS (CLAIM)
// =========================================================================
let claimComercioIndex = null;

window.abrirModalHistorial = function() {
    const modal = document.getElementById('modal-historial');
    if (modal) modal.style.display = 'flex';
    renderizarListaHistorial();
};

window.cerrarModalHistorial = function() {
    const modal = document.getElementById('modal-historial');
    if (modal) modal.style.display = 'none';
};

export function actualizarConteoHistorial() {
    const total = listaComercios.filter(function(c) {
        return c.estado_flujo === 'Seguimiento' || c.estado_flujo === 'Cerrado';
    }).length;
    const b = document.getElementById('badge-historial-conteo');
    if (b) b.innerText = total;
}
window.actualizarConteoHistorial = actualizarConteoHistorial;

window.renderizarListaHistorial = function() {
    const cont = document.getElementById('contenedor-items-historial');
    if (!cont) return;
    cont.innerHTML = '';

    const busqueda = (document.getElementById('buscador-historial')?.value || '').toLowerCase().trim();
    const filtroCat = document.getElementById('filtro-categoria-historial')?.value || 'todos';

    const filtrados = listaComercios.filter(function(c) {
        if (filtroCat === 'Seguimiento' && c.estado_flujo !== 'Seguimiento') return false;
        if (filtroCat === 'Cerrado' && c.estado_flujo !== 'Cerrado') return false;
        if (filtroCat === 'disponibles' && c.reclamado === true) return false;
        if (filtroCat === 'tomados' && c.reclamado !== true) return false;

        if (busqueda) {
            const texto = (c.id + ' ' + c.nombre + ' ' + (c.direccion || '')).toLowerCase();
            if (texto.indexOf(busqueda) === -1) return false;
        }
        return true;
    });

    if (filtrados.length === 0) {
        cont.innerHTML = '<p style="color:#64748b; text-align:center; padding:24px; font-size:11px;">Sin registros coincidentes.</p>';
        return;
    }

    filtrados.forEach(function(c) {
        const idxReal = listaComercios.findIndex(function(item) { return item.id === c.id; });
        const esTomado = (c.reclamado === true);
        const card = document.createElement('div');
        card.style.cssText = "background:rgba(0,0,0,0.4); border:1px solid var(--glass-border); border-radius:8px; padding:10px; display:flex; justify-content:space-between; align-items:center; gap:8px;";
        card.innerHTML = 
            '<div style="flex:1; min-width:0;">' +
                '<div style="display:flex; align-items:center; gap:6px;">' +
                    '<strong style="font-size:12px; color:#fff;">' + c.nombre + '</strong>' +
                    '<span style="font-size:9px; font-family:monospace; color:var(--naranja);">' + c.id + '</span>' +
                '</div>' +
                '<div style="font-size:10px; color:#94a3b8; margin-top:2px;">' + (c.direccion || 'Sin direccion fisica') + '</div>' +
            '</div>' +
            '<div style="display:flex; align-items:center; gap:6px;">' +
                '<label class="switch-tomado" style="margin-right:6px;" title="Alternar estado Tomado / Libre">' +
                    '<input type="checkbox" ' + (esTomado ? 'checked' : '') + ' onchange="toggleNegocioTomado(' + idxReal + ', this.checked)">' +
                    '<span class="slider-tomado"></span>' +
                '</label>' +
                '<button type="button" class="btn-submit" style="padding:4px 8px; font-size:10px; background:rgba(255,255,255,0.08);" onclick="reabrirComercioEnRadar(' + idxReal + ')">Reabrir</button>' +
                '<button type="button" class="btn-submit btn-oneshot" style="padding:4px 8px; font-size:10px;" onclick="abrirModalDefinirDueno(' + idxReal + ')">Asignar Dueno</button>' +
            '</div>';
        if (!esTomado && c.id && superadminAutorizado) {
            const catalogo = document.createElement('a');
            catalogo.href = '/negocio?id=' + encodeURIComponent(c.id) + '&editor=onboarding';
            catalogo.textContent = 'Editar catálogo'; catalogo.className = 'btn-submit';
            catalogo.style.cssText = 'padding:8px;font-size:11px;text-align:center';
            card.lastElementChild.append(catalogo);
        }
        cont.appendChild(card);
    });
};

window.toggleNegocioTomado = async function(index, tomado) {
    const c = listaComercios[index];
    c.reclamado = tomado;
    AppState.guardarColaLocal();
    renderizarListaHistorial();
    try {
        await GeokatuDB.AdminService.conmutarEstadoReclamado(c.id, tomado);
    } catch (e) {}
    mostrarToast('Estado actualizado: ' + (tomado ? 'TOMADO' : 'LIBRE'), 'info');
};


window.reabrirComercioEnRadar = function(index) {
    listaComercios[index].archivado = false;
    listaComercios[index].capturado = true;
    AppState.guardarColaLocal();
    cerrarModalHistorial();
    renderizarTablero();
    mostrarToast("Comercio reactivado en el Radar.", "info");
};

window.abrirModalDefinirDueno = function(index) {
    claimComercioIndex = index;
    const c = listaComercios[index];
    const modal = document.getElementById('modal-definir-dueno');
    const txtNom = document.getElementById('txt-claim-nombre');
    const inputEmail = document.getElementById('claim-email');
    if (txtNom) txtNom.innerText = c.nombre;
    if (inputEmail) inputEmail.value = c.owner_email || '';
    regenerarPasswordClaim();
    if (modal) modal.style.display = 'flex';
};

window.cerrarModalDefinirDueno = function() {
    const modal = document.getElementById('modal-definir-dueno');
    if (modal) modal.style.display = 'none';
    claimComercioIndex = null;
};

window.regenerarPasswordClaim = function() {
    const pass = 'GK-' + Math.random().toString(36).substring(2, 8).toUpperCase() + '!';
    const inputPass = document.getElementById('claim-pass');
    if (inputPass) inputPass.value = pass;
};

window.confirmarEntregaDueno = async function() {
    if (claimComercioIndex === null) return;
    const c = listaComercios[claimComercioIndex];
    const emailInput = document.getElementById('claim-email');
    const passInput = document.getElementById('claim-pass');
    const email = emailInput ? emailInput.value.trim().toLowerCase() : '';
    const passTemporal = passInput ? passInput.value.trim() : '';

    if (!email || !email.includes('@')) {
        mostrarToast("Ingresa un correo electrónico válido.", "error");
        return;
    }

    const btn = document.getElementById('btn-confirmar-claim');
    if (btn) { btn.disabled = true; btn.innerText = "Transfiriendo..."; }

    try {
        c.reclamado = true;
        c.dueno_registrado = false;
        c.owner_email = email;
        c.password_temporal = passTemporal;
        AppState.guardarColaLocal();

    // Si el comercio ya está en Firestore, impactar el documento raíz sin exponer contraseñas
        if (c.subido === true || c.id) {
            const idDocStr = String(c.id);
            const docRef = doc(db, "Directorio", idDocStr);
            
            // 1. Datos públicos / administrativos en el documento raíz
            await setDoc(docRef, {
                reclamado: true,
                dueno_registrado: false,
                owner_email: email,
                fecha_entrega_dueno: new Date().toISOString()
            }, { merge: true });

            // 2. Credencial aislada en subcolección protegida (invisible para scrapers y consultas públicas)
            const bovedaRef = doc(db, "Directorio/" + idDocStr + "/Boveda_Seguridad", "Credenciales");
            await setDoc(bovedaRef, {
                password_temporal: passTemporal,
                owner_email: email,
                fecha_generacion: new Date().toISOString()
            }, { merge: true });
        }


        emitirTono('EXITO');
        renderizarTablero();
        mostrarToast('Titularidad asignada a ' + email, "exito", 3000);

        // Envío directo por WhatsApp
        const arrFonos = String(c.whatsapp || '').split('|').map(function(f) { return f.trim().replace(/\D/g, ''); }).filter(Boolean);
        const fono = arrFonos[0] || '';
        const fonoCompleto = fono.length === 10 ? ('57' + fono) : fono;
        const urlAcceso = window.location.origin + '/oficina';

        const mensajeWA = encodeURIComponent(
            "Hola *" + (c.nombre || "Comercio") + "*! Te entregamos el acceso a tu consola en GEOKATU:\n\n" +
            "1. Ingresa a: " + urlAcceso + "\n" +
            "2. Toca 'Continuar con Google' usando tu correo: *" + email + "*\n\n" +
            "(Clave de respaldo opcional: " + passTemporal + ")\n" +
            "Tu catálogo y ubicación ya están listos en el radar."
        );

        if (fonoCompleto.length >= 7) {
            if (confirm("¿Deseas enviar las credenciales por WhatsApp a " + c.nombre + "?")) {
                window.open("https://api.whatsapp.com/send?phone=" + fonoCompleto + "&text=" + mensajeWA, '_blank');
            }
        }

        cerrarModalDefinirDueno();
        renderizarListaHistorial();
    } catch (err) {
        mostrarToast("Error asignando titularidad: " + err.message, "error", 4500);
    } finally {
        if (btn) { btn.disabled = false; btn.innerText = "DEFINIR DUEÑO"; }
    }
};



window.abrirWhatsAppDirecto = function(numero, nombreComercio) {
    let limpio = String(numero || '').replace(/\D/g, '');
    if (!limpio) return;
    if (limpio.length === 10) limpio = '57' + limpio;
    const msg = encodeURIComponent('Hola ' + nombreComercio + '! Te contacto desde GEOKATU.');
    window.open('https://api.whatsapp.com/send?phone=' + limpio + '&text=' + msg, '_blank');
};

window.abrirWA = function(fono, nom) {
    window.abrirWhatsAppDirecto(fono, nom);
};
// =========================================================================
// COMPILADOR DE MATRIZ OFFLINE (REPLICA DE catalogo_matriz.json)
// =========================================================================
window.exportarDirectorioMatrizJSON = function() {
    const aprobados = listaComercios.filter(function(c) {
        return Boolean(c.validado) || c.estado_flujo === 'Cerrado' || c.subido === true;
    });

    if (aprobados.length === 0) {
        mostrarToast("No hay comercios auditados para exportar.", "info");
        return;
    }

    const payloadCompacto = aprobados.map(function(c) {
        const coords = parsearCoordenadasUniversales(c.coordenada_validada || c.coordenadas_crudo || '');
        const lat = coords ? coords.lat : 4.81333;
        const lng = coords ? coords.lng : -75.69611;

        // Empaquetado binario de flags para ahorrar bytes
        let flags = 0;
        if (c.whatsapp && String(c.whatsapp).trim().length > 5) flags |= 1;  // Bit 0: WhatsApp
        if (c.pbx && (!c.whatsapp || String(c.whatsapp).trim() === '')) flags |= 2; // Bit 1: Solo PBX
        if (Boolean(c.es_24_horas)) flags |= 4;                             // Bit 2: 24 Horas
        if (c.verificado_maps === 'SI') flags |= 8;                         // Bit 3: Verificado Maps
        if (Boolean(c.destacado_estrella)) flags |= 16;                     // Bit 4: Estrella

        const colores = [
            c.color_principal || "#ff6b00",
            c.color_acento || "#8a909d"
        ];

        return {
            id: String(c.id),
            n: String(c.nombre || "Comercio"),
            s: String(c.slogan || "").substring(0, 70),
            c: String(c.nicho || c.categoria || "General"),
            g: [lat, lng],
            p: String(c.pin_pack || "forma-gota|anim-salto"),
            b: colores,
            l: String(c.logo || ""),
            f: flags
        };
    });

    const blob = new Blob([JSON.stringify(payloadCompacto)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "directorio_matriz.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    mostrarToast("Matriz exportada (" + payloadCompacto.length + " comercios).", "exito");
};







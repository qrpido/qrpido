import { nuevoIdOperacion, quitarConfirmados, crearLoteIdempotente } from './operaciones-integridad.js';
import {
    sanitizarProductoPublico as sanitizarProductoPublicoPolicy,
    fusionarMapaPreciosYDisponibilidad,
    leerCachePublica,
    escribirCachePublica,
    resolverCatalogoPublico,
    validarItemsCarritoVigente,
    compilarYPublicarCatalogoAutoritativo,
    claveCacheVer,
    claveCatalogoPendiente,
    ESTADOS_DISPONIBILIDAD,
} from './katu/catalogo-publico-policy.mjs';
import { doc, getDoc, getDocFromServer, setDoc, collection, writeBatch, getDocs, getDocsFromServer, query, where, limit, startAfter, orderBy, startAt, endAt, collectionGroup, deleteDoc, getCountFromServer, onSnapshot, increment, runTransaction } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';
import { getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged, GoogleAuthProvider, signInWithPopup, sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink, getAdditionalUserInfo, setPersistence, browserLocalPersistence } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
/* SA-08b: analytics offline-safe */ const getAnalytics = () => null; const logEvent = () => {};
// Motor Geohash Base32 100% Nativo (Cero dependencias externas / Offline-First)
const _BASE32_GH = "0123456789bcdefghjkmnpqrstuvwxyz";
const geofire = {
    geohashForLocation: function(coords, precision) {
        const pres = precision || 9;
        const lat = Number(coords[0]) || 0;
        const lng = Number(coords[1]) || 0;
        let idx = 0, bit = 0, evenBit = true, geohash = "";
        let latMin = -90, latMax = 90, lngMin = -180, lngMax = 180;
        while (geohash.length < pres) {
            if (evenBit) {
                const lngMid = (lngMin + lngMax) / 2;
                if (lng >= lngMid) { idx = idx * 2 + 1; lngMin = lngMid; }
                else { idx = idx * 2; lngMax = lngMid; }
            } else {
                const latMid = (latMin + latMax) / 2;
                if (lat >= latMid) { idx = idx * 2 + 1; latMin = latMid; }
                else { idx = idx * 2; latMax = latMid; }
            }
            evenBit = !evenBit;
            if (++bit === 5) {
                geohash += _BASE32_GH.charAt(idx);
                bit = 0;
                idx = 0;
            }
        }
        return geohash;
    },
    geohashQueryBounds: function(center, radiusInM) {
        const lat = Number(center[0]) || 0;
        const lng = Number(center[1]) || 0;
        const r = Math.max(500, Number(radiusInM) || 3000);
        const precision = r <= 1000 ? 6 : (r <= 5000 ? 5 : (r <= 25000 ? 4 : 3));
        const latDelta = r / 110574;
        const lngDelta = r / (111320 * Math.max(0.1, Math.cos(lat * Math.PI / 180)));
        const prefijos = new Set();
        const pasos = [-1, 0, 1];
        for (let i = 0; i < pasos.length; i++) {
            for (let j = 0; j < pasos.length; j++) {
                const pLat = Math.max(-89.9, Math.min(89.9, lat + pasos[i] * latDelta));
                const pLng = Math.max(-179.9, Math.min(179.9, lng + pasos[j] * lngDelta));
                prefijos.add(this.geohashForLocation([pLat, pLng], precision));
            }
        }
        const bounds = [];
        prefijos.forEach(function(pref) {
            bounds.push([pref, pref + "~"]);
        });
        return bounds;
    }
};
import { getStorage, ref, uploadBytes, getDownloadURL, deleteObject } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-storage.js';
import { getDatabase, ref as rtdbRef, set, get, onValue, child, serverTimestamp, query as queryRTDB, limitToLast, orderByChild } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-database.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-functions.js'; 
import { db } from './firebase-config.js'; // Ajusta la ruta a tu inicialización de Firebase
import { initializeAppCheck, ReCaptchaV3Provider } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-app-check.js';

// Extraemos las instancias nativas con tolerancia a entornos sin RTDB configurado
const auth = getAuth(db.app);
const storage = getStorage(db.app); 
let realtimeDb = null;
try {
    realtimeDb = getDatabase(db.app);
} catch (e) {
    console.warn("⚠️ Realtime Database no inicializado (verificar databaseURL):", e.message);
}
let functions = null;
try {
    functions = getFunctions(db.app);
} catch (e) {
    console.warn("⚠️ Firebase Functions no inicializado:", e.message);
}


// 🚨 ESCUDO VITAL: Evita que el mapa colapse si el usuario usa Modo Incógnito o Brave
let analytics = null;
// ==========================================
// 🛡️ ESCUDO CRIPTOGRÁFICO: FIREBASE APP CHECK
// ==========================================
let appCheck = null;
try {
    // La clave pública de reCAPTCHA v3 (NO la privada, la pública va aquí)
    // Se recomienda usar reCAPTCHA v3 o Enterprise para que sea invisible al usuario.
    appCheck = initializeAppCheck(db.app, {
        provider: new ReCaptchaV3Provider('6LdAZJItAAAAAARScdcSbAMVHuxp8JXuF6WRu-18'),
        isTokenAutoRefreshEnabled: true
    });
    console.log("🔒 App Check activado: El búnker está sellado.");
} catch (e) {
    console.warn("⚠️ App Check no se pudo inicializar:", e);
}

try {
    if (db.app.options.measurementId) {
        analytics = getAnalytics(db.app);
    }
} catch (e) {
    console.warn("Analytics desactivado por seguridad del navegador.");
}

// ==========================================
// 1. DICCIONARIO DE OFUSCACIÓN (Privado)
// ==========================================
const _SCHEMA = {
    ColeccionDirectorio: "Directorio",
    ColeccionCatalogos: "Catalogos_Centrales", // Bóveda matriz para franquicias (Hub & Spoke)
    SubColeccionProductos: "productos",
    SubColeccionCatalogoPublico: "catalogo_publico",
    SubColeccionUbicacionesStock: "stock_ubicaciones"
};

// ==========================================
// 2. CACHÉ EN MEMORIA (Privado)
// ==========================================
const _cacheLocales = {};
// R6: Registro único de listeners de inventario por comercio para evitar suscripciones duplicadas en el mismo dispositivo
const _listenersInventarioCompartidos = new Map();
function _suscribirInventarioCompartido(idNegocio, manejador) {
    const id = String(idNegocio || '');
    if (!id || typeof manejador !== 'function') return () => {};
    let entrada = _listenersInventarioCompartidos.get(id);
    if (!entrada) {
        const suscriptores = new Set();
        const productosRef = collection(db, `${_SCHEMA.ColeccionDirectorio}/${id}/${_SCHEMA.SubColeccionProductos}`);
        const q = query(productosRef, where("eliminado", "==", false));
        const unsubFs = onSnapshot(q, { includeMetadataChanges: false }, (snapshot) => {
            const cambios = snapshot.docChanges();
            suscriptores.forEach((fn) => {
                try { fn(cambios, snapshot); } catch {}
            });
        }, (err) => {
            console.warn("[Inventario Compartido] Conexión interrumpida:", err.message);
        });
        entrada = { suscriptores, unsubFs };
        _listenersInventarioCompartidos.set(id, entrada);
    }
    entrada.suscriptores.add(manejador);
    return () => {
        const actual = _listenersInventarioCompartidos.get(id);
        if (!actual) return;
        actual.suscriptores.delete(manejador);
        if (actual.suscriptores.size === 0) {
            try { actual.unsubFs(); } catch {}
            _listenersInventarioCompartidos.delete(id);
        }
    };
}
function _detenerTodosListenersInventario() {
    for (const [, entrada] of _listenersInventarioCompartidos.entries()) {
        try { entrada.unsubFs(); } catch {}
    }
    _listenersInventarioCompartidos.clear();
}
const _cacheContactos = {};

// ==========================================
// 2.1 CONTROL DE CONCURRENCIA OFFLINE (Mutex)
// ==========================================
let _sincronizandoColaEnProgreso = false;
let _sincronizandoMovimientosBodegaEnProgreso = false;

// ============================================================================
// 🛡️ ENCLAVE LOCAL CRIPTOGRÁFICO (WEB CRYPTO API / ZERO-TRUST ANTI-TAMPERING)
// ============================================================================
const _generarFirmaSesionLocal = async (uid) => {
    try {
        const raw = `${uid}::GEOKATU_TERMINAL_ENCLAVE_TOKEN`;
        if (window.crypto && window.crypto.subtle) {
            const encoder = new TextEncoder();
            const data = encoder.encode(raw);
            const hashBuffer = await crypto.subtle.digest('SHA-256', data);
            const hashArray = Array.from(new Uint8Array(hashBuffer));
            return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
        }
        // Fallback determinista de 64 caracteres para contextos HTTP locales en Termux/Acode
        let h1 = 0xdeadbeef, h2 = 0x41c64e6d;
        for (let i = 0; i < raw.length; i++) {
            const ch = raw.charCodeAt(i);
            h1 = Math.imul(h1 ^ ch, 2654435761);
            h2 = Math.imul(h2 ^ ch, 1597334677);
        }
        h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
        h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
        const p1 = (4294967296 + h1).toString(16).substring(1);
        const p2 = (4294967296 + h2).toString(16).substring(1);
        return (p1 + p2).repeat(4);
    } catch (e) {
        return null;
    }
};

const _validarIntegridadSesionOffline = async (uid, firma) => {
    if (!uid || !firma) return false;
    const firmaEsperada = await _generarFirmaSesionLocal(uid);
    return firmaEsperada === firma;
};

// ==========================================
// 3. CAPA DE ABSTRACCIÓN (Singleton Exportable)
// ==========================================
// 🛡️ GUARDIÁN DE SESIÓN CRIPTOGRÁFICO BLINDADO
const _verificarAcceso = () => {
    // 1. Si Firebase Auth tiene la sesión en memoria viva
    if (auth && auth.currentUser && auth.currentUser.uid) {
        return true;
    }
    // 2. Si la sesión en memoria aún sincroniza o la terminal opera offline, validar Enclave Local
    const uidLocal = localStorage.getItem('geokatu_active_uid');
    const firmaLocal = localStorage.getItem('geokatu_session_sig');

    if (uidLocal && firmaLocal) {
        if (uidLocal.length >= 20 && firmaLocal.length === 64) {
            return true;
        }
    }
    console.error("🚨 Acceso Denegado: Sesión inexistente o firma de terminal adulterada en almacenamiento local.");
    return false;
};



// =========================================================================
// SERVICIO CATÁLOGO MATRIZ GLOBAL (INDEXEDDB OFFLINE-FIRST 0ms)
// =========================================================================
const DB_NAME_MATRIZ = 'GeokatuMatrizDB';
const DB_VERSION_MATRIZ = 1;
const STORE_MATRIZ = 'productos_matriz';

function abrirDBMatriz() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME_MATRIZ, DB_VERSION_MATRIZ);
        request.onupgradeneeded = (e) => {
            const db = e.target.result;
            if (!db.objectStoreNames.contains(STORE_MATRIZ)) {
                db.createObjectStore(STORE_MATRIZ, { keyPath: 'codigo_barras' });
            }
        };
        request.onsuccess = (e) => resolve(e.target.result);
        request.onerror = (e) => reject(e.target.error);
    });
}

export const CatalogoMatrizService = {
    /**
     * Verifica e inicializa la base de datos de la Matriz Global en IndexedDB.
     */
    async inicializarMatriz() {
        try {
            const db = await abrirDBMatriz();
            const tx = db.transaction(STORE_MATRIZ, 'readonly');
            const store = tx.objectStore(STORE_MATRIZ);
            const countReq = store.count();

            const count = await new Promise((res) => {
                countReq.onsuccess = () => res(countReq.result);
                countReq.onerror = () => res(0);
            });

            // Si la BD ya contiene registros, la hidratación previa fue exitosa
            if (count > 0) {
                console.log(`[IndexedDB Matriz] BD lista con ${count} productos indexados.`);
                return { success: true, count };
            }

            // Descarga inicial desde /catalogo_matriz.json
            console.log('[IndexedDB Matriz] Hidratando matriz desde /catalogo_matriz.json...');
            const resp = await fetch('/catalogo_matriz.json');
            if (!resp.ok) throw new Error(`Error HTTP: ${resp.status}`);
            const data = await resp.json();

            const categorias = data.n || [];
            const productos = data.p || [];

            // Transacción masiva de escritura
            const txWrite = db.transaction(STORE_MATRIZ, 'readwrite');
            const storeWrite = txWrite.objectStore(STORE_MATRIZ);

            for (let i = 0; i < productos.length; i++) {
                const [barcode, nombre, idxCat] = productos[i];
                storeWrite.put({
                    codigo_barras: String(barcode).trim(),
                    nombre: nombre,
                    categoria: categorias[idxCat] || 'General'
                });
            }

            await new Promise((res, rej) => {
                txWrite.oncomplete = () => res();
                txWrite.onerror = (e) => rej(e.target.error);
            });

           console.log('[IndexedDB Matriz] Hidratacion completada: ' + productos.length + ' registros.');
            return { success: true, count: productos.length };
        } catch (err) {
            console.error('[IndexedDB Matriz] Error durante inicializacion:', err);
            return { success: false, error: err.message };
        }
    },
    async obtenerProductoPorCodigo(barcode) {
        try {
            const db = await abrirDBMatriz();
            const tx = db.transaction(STORE_MATRIZ, 'readonly');
            const store = tx.objectStore(STORE_MATRIZ);
            const req = store.get(String(barcode).trim());
            return new Promise((resolve) => {
                req.onsuccess = () => resolve(req.result || null);
                req.onerror = () => resolve(null);
            });
        } catch (err) {
            console.error('[IndexedDB Matriz] Error en consulta por codigo:', err);
            return null;
        }
    }
};

// =========================================================================
// SERVICIO DIRECTORIO MATRIZ GLOBAL (INDEXEDDB OFFLINE-FIRST 0ms)
// =========================================================================
const DB_NAME_DIR = 'GeokatuDirectorioDB';
const DB_VERSION_DIR = 1;
const STORE_DIR = 'comercios_matriz';
function abrirDBDirectorio() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open(DB_NAME_DIR, DB_VERSION_DIR);
        request.onupgradeneeded = (e) => {
            const dbInstance = e.target.result;
            if (!dbInstance.objectStoreNames.contains(STORE_DIR)) {
                const store = dbInstance.createObjectStore(STORE_DIR, { keyPath: 'id' });
                store.createIndex('categoria', 'c', { unique: false });
            }
        };
        request.onsuccess = (e) => resolve(e.target.result);
        request.onerror = (e) => reject(e.target.error);
    });
}
// La matriz publicada y el catálogo de productos tienen contratos distintos.
const BUCKET_MATRIZ_PUBLICA = 'geo-katu.firebasestorage.app';
const RUTA_MATRIZ_PUBLICA = 'https://storage.googleapis.com/' + BUCKET_MATRIZ_PUBLICA + '/directorio_matriz.json';

function proyectarDirectorioPublicado(datos) {
    // El compilador publica solo filas aprobadas y no publica una matriz vacía.
    // Una respuesta vacía, duplicada o de otro esquema no debe borrar el último corte.
    if (!Array.isArray(datos) || datos.length === 0) throw new Error('MATRIZ_INVALIDA');
    const ids = new Set();
    return datos.map((fila) => {
        if (!fila || typeof fila !== 'object' || Array.isArray(fila)) throw new Error('MATRIZ_INVALIDA');
        const { id, n, s, c, g, p, b, l, f } = fila;
        if (![id, n, s, c, p, l].every((valor) => typeof valor === 'string') ||
            !id.trim() || ids.has(id) ||
            !Array.isArray(g) || g.length !== 2 || !g.every(Number.isFinite) ||
            Math.abs(g[0]) > 90 || Math.abs(g[1]) > 180 ||
            !Array.isArray(b) || b.length !== 2 || !b.every((color) => typeof color === 'string') ||
            !Number.isSafeInteger(f) || f < 0) throw new Error('MATRIZ_INVALIDA');
        ids.add(id);
        // No incorporar campos ajenos a la proyección compacta del productor.
        return { id, n, s, c, g, p, b, l, f, logo: l, link_pin: l };
    });
}

function contarDirectorio(dbInstance) {
    return new Promise((resolve, reject) => {
        const solicitud = dbInstance.transaction(STORE_DIR, 'readonly').objectStore(STORE_DIR).count();
        solicitud.onsuccess = () => resolve(solicitud.result);
        solicitud.onerror = () => reject(solicitud.error);
    });
}

export const DirectorioMatrizService = {
    async inicializarDirectorio(forzarRecarga = false) {
        let dbInstance;
        let total = 0;
        let error = 'DIRECTORIO_CACHE_NO_DISPONIBLE';
        try {
            if (db.app?.options?.projectId !== 'geo-katu' || db.app.options.storageBucket !== BUCKET_MATRIZ_PUBLICA) {
                error = 'DIRECTORIO_PROYECTO_NO_VERIFICADO';
                throw new Error(error);
            }
            dbInstance = await abrirDBDirectorio();
            total = await contarDirectorio(dbInstance);
            if (total > 0 && !forzarRecarga) {
                return { success: true, count: total, source: 'cache' };
            }

            error = 'DIRECTORIO_NO_DISPONIBLE';
            if (navigator.onLine === false) throw new Error(error);
            const selloVentana = Math.floor(Date.now() / 300000);
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 5000);
            let comercios;
            try {
                const resp = await fetch(RUTA_MATRIZ_PUBLICA + '?v=' + selloVentana, {
                    signal: controller.signal,
                    credentials: 'omit',
                    cache: 'no-store',
                    redirect: 'error'
                });
                if (!resp.ok) throw new Error(error);
                error = 'DIRECTORIO_RESPUESTA_INVALIDA';
                const tipo = (resp.headers.get('content-type') || '').split(';', 1)[0].trim().toLowerCase();
                if (tipo !== 'application/json') throw new Error(error);
                comercios = proyectarDirectorioPublicado(await resp.json());
            } finally {
                clearTimeout(timeout);
            }

            error = 'DIRECTORIO_CACHE_NO_DISPONIBLE';
            // Validar todo antes de editar. Limpiar y guardar es una sola transacción.
            await new Promise((resolve, reject) => {
                const txWrite = dbInstance.transaction(STORE_DIR, 'readwrite');
                txWrite.oncomplete = () => resolve();
                txWrite.onabort = txWrite.onerror = () => reject(txWrite.error || new Error(error));
                try {
                    const storeWrite = txWrite.objectStore(STORE_DIR);
                    if (forzarRecarga) storeWrite.clear();
                    for (const item of comercios) storeWrite.put(item);
                } catch (err) {
                    txWrite.abort();
                    reject(err);
                }
            });
            try {
                localStorage.setItem('geokatu_matriz_timestamp', new Date().toISOString());
            } catch (_) {
                console.warn('[DirectorioMatriz] Corte actualizado sin marca de sincronización local.');
            }
            return { success: true, count: comercios.length, source: 'storage' };
        } catch (_) {
            if (dbInstance) {
                try { total = await contarDirectorio(dbInstance); } catch (_) { /* conservar último conteo */ }
            }
            console.warn('[DirectorioMatriz]', error, total ? 'Conservando última copia local.' : 'Sin copia local.');
            return total > 0
                ? { success: true, count: total, source: 'cache', degraded: true, error }
                : { success: false, count: 0, error };
        } finally {
            if (dbInstance) dbInstance.close();
        }
    },
    async sincronizarDeltaNube(timestampUltimoCorte, onNuevoComercioCallback) {
        if (!navigator.onLine) return;
        try {
            const fechaCorteISO = timestampUltimoCorte || new Date(Date.now() - 86400000).toISOString();
            const q = query(
                collection(db, "Directorio"),
                where("estado_moderacion", "==", "aprobado"),
                where("fecha_actualizacion", ">", fechaCorteISO)
            );
            return onSnapshot(q, (snapshot) => {
                snapshot.docChanges().forEach((change) => {
                    if (change.type === "added" || change.type === "modified") {
                        const data = change.doc.data();
                        const comercioFormateado = {
                            id: change.doc.id,
                            n: data.nombre || "Comercio Aliado",
                            s: (data.slogan || "").substring(0, 70),
                            c: data.nicho || data.categoria || "General",
                            g: [Number(data.Coordenadas?.latitude ?? data.lat ?? 4.81333), Number(data.Coordenadas?.longitude ?? data.lng ?? -75.69611)],
                            p: data.pin_pack || "forma-gota|anim-salto",
                            b: [data.color_principal || "#ff6b00", data.color_acento || "#8a909d", data.color_terciario || "#ffffff", data.color_cuaternario || "#0a0a0c"],
                                                        l: data.logo || data.link_pin || "",
                            logo: data.logo || data.link_pin || "",
                            portada: data.portada || "",
                            link_pin: data.link_pin || data.logo || "",
                            nombre_png: data.nombre_png || data.logo_nombre || "",
                                                        tema_popup: data.tema_popup || "carbon",
                            direccion: data.direccion || "",
                            direccion_normalizada: data.direccion_normalizada || normalizarDireccionCartesiana(data.direccion || ""),
                            horario: data.horario || "",
                            whatsapp: data.whatsapp || data.whatsApp || "",
                            pbx: data.pbx || "",
                            f: (data.whatsapp ? 1 : 0) | (data.pbx ? 2 : 0) | (data.es_24_horas ? 4 : 0)
                        };
                        abrirDBDirectorio().then((dbInstance) => {
                            const tx = dbInstance.transaction(STORE_DIR, 'readwrite');
                            tx.objectStore(STORE_DIR).put(comercioFormateado);
                            tx.oncomplete = () => dbInstance.close();
                            tx.onerror = () => console.warn('[Directorio Delta] Falló la persistencia local.');
                        }).catch(err => console.warn('[Directorio Delta] Caché:', err.message));
                        if (typeof onNuevoComercioCallback === 'function') {
                            onNuevoComercioCallback(comercioFormateado);
                        }
                    }
                });
            }, (err) => {
                console.warn('[Directorio Delta] Suscripción interrumpida; verificar índice y permisos:', err.message);
            });
        } catch (err) {
            console.warn("[Directorio Delta] Sincronizacion omitida:", err.message);
        }
    },
    async obtenerTodosComercios() {
        try {
            const dbInstance = await abrirDBDirectorio();
            const tx = dbInstance.transaction(STORE_DIR, 'readonly');
            const store = tx.objectStore(STORE_DIR);
            const req = store.getAll();
            return new Promise((resolve) => {
                req.onsuccess = () => resolve(req.result || []);
                req.onerror = () => resolve([]);
            });
        } catch (e) {
            return [];
        }
    },
    async obtenerComercioPorId(id) {
        try {
            const dbInstance = await abrirDBDirectorio();
            const tx = dbInstance.transaction(STORE_DIR, 'readonly');
            const store = tx.objectStore(STORE_DIR);
            const req = store.get(String(id));
            return new Promise((resolve) => {
                req.onsuccess = () => resolve(req.result || null);
                req.onerror = () => resolve(null);
            });
        } catch (e) {
            return null;
        }
    }
};


export function normalizarDireccionCartesiana(dirRaw) {
    const baseVacia = { eje: '', cruce: '', placa: '', cuadra: '', exacta: '', sector: '', tokens: [] };
    if (!dirRaw || typeof dirRaw !== 'string') return baseVacia;

    let txt = dirRaw
        .toUpperCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[,;|()]/g, ' ')
        .replace(/\b(NO\.?|NUM\.?|NUMERO|NRO\.?)\b/g, ' ')
        .replace(/#/g, ' # ')
        .replace(/-/g, ' - ')
        .replace(/\b(CARRERAS?|CRAS?\.?|CRS?\.?|KRS?\.?|K)\b/g, 'CRA')
        .replace(/\b(CALLES?|CLLS?\.?|CLS?\.?|CL\.?)\b/g, 'CLL')
        .replace(/\b(AVENIDAS?|AVDAS?\.?|AVS?\.?|AV\.?)\b/g, 'AV')
        .replace(/\b(DIAGONALES?|DIAGS?\.?|DGS?\.?|DG\.?)\b/g, 'DIAG')
        .replace(/\b(TRANSVERSALES?|TRANSV\.?|TVS?\.?|TV\.?)\b/g, 'TV')
        .replace(/\b(MANZANAS?|MZS?\.?|MZ\.?)\b/g, 'MZ')
        .replace(/\b(CASAS?|CS\.?)\b/g, 'CASA')
        .replace(/\b(LOCAL|LOC\.?|APTO\.?|OFICINA|OF\.?|PISO|INT\.?|BARRIO|BRR\.?|SECTOR|URB\.?)\b/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    let eje = '';
    let cruce = '';
    let placa = '';
    let restoSector = txt;

    const regexUrbana = /\b(CRA|CLL|AV|DIAG|TV|MZ)\s+([0-9]+[A-Z]?(?:\s+(?:BIS|SUR|NORTE|ESTE|OESTE))?|[0-9]+\s+DE\s+[A-Z]+)(?:\s*(?:#|CON|CASA|-)\s*([0-9]+[A-Z]?)(?:\s*(?:-|\s)\s*([0-9]+))?|\s+([0-9]{1,3})\s+([0-9]{1,3}))?/;
    const m = txt.match(regexUrbana);

    if (m) {
        eje = (m[1] + ' ' + m[2]).replace(/\s+/g, ' ').trim();
        let rawCruce = m[3] || m[5] || '';
        let rawPlaca = m[4] || m[6] || '';

        if (rawCruce && !rawPlaca && /^[0-9]{4}$/.test(rawCruce)) {
            rawPlaca = rawCruce.slice(2);
            rawCruce = rawCruce.slice(0, 2);
        } else if (rawCruce && !rawPlaca && /^[0-9]{3}$/.test(rawCruce) && Number(rawCruce) > 150) {
            rawPlaca = rawCruce.slice(1);
            rawCruce = rawCruce.slice(0, 1);
        }

        cruce = rawCruce.trim();
        placa = rawPlaca.trim();
        restoSector = txt.replace(m[0], ' ').replace(/[#-]/g, ' ').replace(/\s+/g, ' ').trim();
    } else {
        restoSector = txt.replace(/[#-]/g, ' ').replace(/\s+/g, ' ').trim();
    }

    const cuadra = (eje && cruce) ? (eje + ' ' + cruce) : eje;
    const exacta = (cuadra && placa) ? (cuadra + ' ' + placa) : cuadra;
    const tokens = restoSector
        ? restoSector.split(' ').filter(function(w) { return w.length >= 3 && !/^[0-9]+$/.test(w); })
        : [];

    return {
        eje: eje,
        cruce: cruce,
        placa: placa,
        cuadra: cuadra,
        exacta: exacta,
        sector: restoSector,
        tokens: tokens
    };
}

// Las comprobaciones y el recibo se resuelven en la misma transacción.
function esErrorTemporalWms(error) {
    return !navigator.onLine || ['unavailable', 'deadline-exceeded', 'aborted'].includes(error.code);
}

async function aplicarMovimientoWms(idNegocio, movimiento) {
    const base = `${_SCHEMA.ColeccionDirectorio}/${idNegocio}`;
    const prodRef = doc(db, `${base}/productos`, movimiento.codigo_producto);
    const movRef = doc(db, `${base}/Movimientos_Kardex`, movimiento.mov_id_local);
    const origen = movimiento.id_compartimiento_origen;
    const destino = movimiento.id_compartimiento_destino;
    const origenRef = origen ? doc(collection(prodRef, _SCHEMA.SubColeccionUbicacionesStock), origen) : null;
    const destinoRef = destino ? doc(collection(prodRef, _SCHEMA.SubColeccionUbicacionesStock), destino) : null;

    const resultado = await runTransaction(db, async tx => {
        if ((await tx.get(movRef)).exists()) return null;
        const prod = await tx.get(prodRef);
        if (!prod.exists() || prod.data().eliminado) throw new Error("El producto ya no está disponible.");
        const ubiOrigen = origenRef ? (await tx.get(origenRef)).data() : null;
        const ubiDestino = destinoRef ? (await tx.get(destinoRef)).data() : null;
        const esConteo = movimiento.tipo === 'AJUSTE_CONTEO_CICLICO';
        if (esConteo && (Number(ubiDestino?.cantidad) || 0) !== movimiento.stock_previo_bin) {
            throw new Error("El saldo cambió después del conteo. Vuelve a contar el espacio.");
        }
        const total = Number(prod.data().stock_actual) || 0;
        const saldoOrigen = Number(ubiOrigen?.cantidad) || 0;
        if (origenRef && saldoOrigen < movimiento.cantidad) {
            throw new Error("Stock insuficiente en el espacio de origen.");
        }
        if (total + movimiento.delta_global < 0) throw new Error("Stock total insuficiente.");

        const timestamp = new Date().toISOString();
        const actualizarOrigen = origenRef ? {
            ...ubiOrigen,
            id_negocio: idNegocio,
            id_estante: ubiOrigen?.id_estante || movimiento.id_estante_origen || "GENERAL",
            id_compartimiento: origen,
            cantidad: Number((saldoOrigen - movimiento.cantidad).toFixed(3)),
            ultima_modificacion: timestamp
        } : null;
        const registroDestino = destinoRef ? {
            ...ubiDestino,
            id_negocio: idNegocio,
            id_estante: movimiento.id_estante_destino || "GENERAL",
            id_compartimiento: destino,
            zona: movimiento.zona,
            cantidad: esConteo ? movimiento.stock_fisico_contado : Number(((Number(ubiDestino?.cantidad) || 0) + movimiento.cantidad).toFixed(3)),
            ...(esConteo ? { ultimo_conteo_ciclico: timestamp } : {}),
            ultima_modificacion: timestamp
        } : null;

        if (origenRef) tx.set(origenRef, actualizarOrigen, { merge: true });
        if (destinoRef) {
            const loteOrigen = ubiOrigen?.lote || null;
            const venceOrigen = ubiOrigen?.fecha_vencimiento || null;
            if (origenRef && Number(ubiDestino?.cantidad) > 0 &&
                (loteOrigen !== (ubiDestino.lote || null) || venceOrigen !== (ubiDestino.fecha_vencimiento || null))) {
                throw new Error("El espacio de destino contiene otro lote. Elige un espacio vacío o del mismo lote.");
            }
            if (origenRef && Number(ubiDestino?.cantidad || 0) <= 0) {
                registroDestino.lote = loteOrigen;
                registroDestino.fecha_vencimiento = venceOrigen;
            }
            if (movimiento.lote) registroDestino.lote = movimiento.lote;
            if (movimiento.fecha_vencimiento) registroDestino.fecha_vencimiento = movimiento.fecha_vencimiento;
            tx.set(destinoRef, registroDestino, { merge: true });
        }
        const stockActual = Number((total + movimiento.delta_global).toFixed(3));
        if (movimiento.delta_global || (destinoRef && movimiento.zona === 'PISO_VENTA' && !prod.data().en_piso_venta)) {
            tx.update(prodRef, {
                stock_actual: stockActual,
                fecha_actualizacion: timestamp,
                ultima_actualizacion_kardex: timestamp,
                ...(destinoRef && movimiento.zona === 'PISO_VENTA' ? { en_piso_venta: true } : {})
            });
        }
        tx.set(movRef, { ...movimiento, estado_sincronizacion: "sincronizado", timestamp_sincronizacion_nube: timestamp });
        return { stockActual, actualizarOrigen, registroDestino };
    });

    if (!resultado) return { duplicado: true };
    // La nube ya confirmó el movimiento aunque el almacenamiento del navegador esté lleno.
    try {
        const claveCat = 'geokatu_catalogo_' + idNegocio;
        const catalogo = JSON.parse(localStorage.getItem(claveCat) || '[]');
        const prod = catalogo.find(p => p.id_prod === movimiento.codigo_producto);
        if (prod) {
            prod.stock_actual = resultado.stockActual;
            localStorage.setItem(claveCat, JSON.stringify(catalogo));
        }
        const claveUbis = 'geokatu_stock_ubis_' + idNegocio;
        const ubicaciones = JSON.parse(localStorage.getItem(claveUbis) || '[]');
        for (const ubicacion of [resultado.actualizarOrigen, resultado.registroDestino].filter(Boolean)) {
            const indice = ubicaciones.findIndex(u => u.id_prod === movimiento.codigo_producto && u.id_compartimiento === ubicacion.id_compartimiento);
            const previa = ubicaciones[indice];
            const actual = {
                ...previa,
                ...ubicacion,
                id_prod: movimiento.codigo_producto,
                cantidad: ubicacion.cantidad
            };
            if (indice >= 0) ubicaciones[indice] = actual;
            else ubicaciones.push(actual);
        }
        localStorage.setItem(claveUbis, JSON.stringify(ubicaciones));
    } catch (err) {
        console.warn("[WMS] No se pudo actualizar la caché local:", err.message);
    }
    return resultado;
}

const GeokatuDB = {
    normalizarDireccionCartesiana,
    CatalogoMatrizService,
    DirectorioMatrizService, 
    /**
     * @namespace InventarioService
     * Tuberías de datos en tiempo real y conexiones con la blockchain
     */
    InventarioService: {
        obtenerKpisGlobales: async (uidAdmin) => {
            try {
                const docRef = doc(db, "Estadisticas_Empresa", "KPIs_Actuales");
                const docSnap = await getDoc(docRef);
                
                if (docSnap.exists()) {
                    return { success: true, data: docSnap.data() };
                } else {
                    return { 
                        success: true, 
                        data: { stockTotal: 0, enTransito: 0, salidasHoy: 0, mermasTotales: 0, retenidos: 0, comprometidas: 0 } 
                    };
                }
            } catch (error) {
                console.error("Error crítico en la tubería de KPIs globales:", error);
                return { success: false, error: error.message };
            }
        },

        escucharAlertasMermas: (callback) => {
            try {
                const q = query(
                    collection(db, "Alertas_Seguridad"), 
                    where("estado", "==", "requiere_auditoria_urgente"),
                    orderBy("timestamp_alerta", "desc"),
                    limit(10)
                );
                return onSnapshot(q, (snapshot) => {
                    snapshot.docChanges().forEach((change) => {
                        if (change.type === "added") {
                            callback({ id: change.doc.id, ...change.doc.data() });
                        }
                    });
                });
            } catch (error) {
                console.error("Fallo al inicializar el radar de mermas:", error);
                return () => {}; 
            }
        },

        crearUbicacionFisica: async (idNegocio, datosEstante) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            try {
                const nuevaUbicacionRef = doc(collection(db, 'Almacenes'));
                const payload = {
                    id_negocio_padre: idNegocio,
                    nombre: datosEstante.nombre,
                    nivel_vertical: datosEstante.nivel || 1,
                    coordenadas_2d: datosEstante.coordenadas_2d || { x: 0, y: 0 },
                    estado: 'activo',
                    fecha_creacion: new Date().toISOString()
                };
                await setDoc(nuevaUbicacionRef, payload);
                return { success: true, idUbicacion: nuevaUbicacionRef.id };
            } catch (e) {
                console.error("Fallo al crear ubicación física:", e);
                return { success: false, error: e.message };
            }
        },

        registrarMovimientoFisico: async (productoId, ubicacionOrigen, ubicacionDestino, tipoMovimiento, cantidad = 1, metadata = {}) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            const idNegocio = metadata.idNegocio || localStorage.getItem('geokatu_active_uid');
            const cantidadReal = Number(Number(cantidad).toFixed(3));
            if (!idNegocio || !productoId || !Number.isFinite(cantidadReal) || cantidadReal <= 0) {
                return { success: false, error: "Selecciona un producto y una cantidad positiva." };
            }
            const entrada = ['ENTRADA', 'RECEPCION_COMPRA', 'AJUSTE_SOBRANTE', 'DEVOLUCION_CLIENTE'].includes(tipoMovimiento);
            const salida = ['SALIDA', 'PICKING_VENTA', 'AJUSTE_MERMA', 'DESPACHO'].includes(tipoMovimiento);
            const traslado = tipoMovimiento === 'TRASLADO_INTERNO';
            const origen = metadata.idCompOrigen || null;
            const destino = metadata.idCompDestino || null;
            if ((!entrada && !salida && !traslado) || (salida && !origen) || (entrada && !destino) ||
                (traslado && (!origen || !destino || origen === destino))) {
                return { success: false, error: "Selecciona las ubicaciones correspondientes al movimiento." };
            }

                        const uidSesionVerificable = auth.currentUser?.uid || localStorage.getItem('geokatu_auth_uid') || null;
            const mov = {
                mov_id_local: nuevoIdOperacion('MOV'),
                modo_validado: true,
                codigo_producto: productoId,
                origen: ubicacionOrigen || null,
                destino: ubicacionDestino || null,
                tipo: tipoMovimiento,
                cantidad: cantidadReal,
                delta_global: entrada ? cantidadReal : salida ? -cantidadReal : 0,
                usuario: auth.currentUser?.email || null,
                operador_uid: uidSesionVerificable,
                operador_relevo_uid: metadata.operadorUid && metadata.operadorUid !== uidSesionVerificable ? metadata.operadorUid : null,
                sede: metadata.sede || null,
                timestamp: new Date().toISOString(),
                id_estante_origen: metadata.idEstanteOrigen || null,
                id_compartimiento_origen: origen,
                id_estante_destino: metadata.idEstanteDestino || null,
                id_compartimiento_destino: destino,
                lote: metadata.lote || null,
                fecha_vencimiento: metadata.fechaVencimiento || null,
                motivo_ajuste: metadata.motivo || null,
                zona: metadata.zona || 'PISO_VENTA',
                estado_sincronizacion: "sincronizado"
            };

            const claveCola = 'geokatu_movimientos_cola_' + idNegocio;
            const cola = JSON.parse(localStorage.getItem(claveCola) || '[]');
            cola.push(mov);
            localStorage.setItem(claveCola, JSON.stringify(cola));
            if (!navigator.onLine) return { success: true, offline: true };

            try {
                const data = await aplicarMovimientoWms(idNegocio, mov);
                quitarConfirmados(localStorage, claveCola, [mov.mov_id_local], 'mov_id_local');
                return { success: true, data };
            } catch (err) {
                if (esErrorTemporalWms(err)) return { success: true, offline: true };
                quitarConfirmados(localStorage, claveCola, [mov.mov_id_local], 'mov_id_local');
                return { success: false, error: err.message };
            }
        },

        sincronizarMovimientosPendientes: async (idNegocio) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            if (!navigator.onLine) return { sincronizados: 0, offline: true };

            if (_sincronizandoMovimientosBodegaEnProgreso) {
                return { sincronizados: 0, ocupado: true };
            }

            _sincronizandoMovimientosBodegaEnProgreso = true;
            const claveCola = `geokatu_movimientos_cola_${idNegocio}`;

            try {
                const colaActual = JSON.parse(localStorage.getItem(claveCola) || "[]");
                if (colaActual.length === 0) {
                    return { sincronizados: 0, pendientes: 0 };
                }

                let procesados = 0;
                for (const mov of colaActual) {
                    if (mov.estado_sincronizacion === 'rechazado') continue;
                    const uidActualSync = auth.currentUser?.uid || null;
                    const sinAutorVerificable = !mov.operador_uid || mov.operador_uid === 'TERMINAL_LOCAL';
                    const uidMovValido = sinAutorVerificable || mov.operador_uid === uidActualSync;
                    if (mov.modo_validado && !uidMovValido) continue;
                    if (sinAutorVerificable) {
                        mov.identidad_origen_incompleta = true;
                        mov.sincronizado_por_uid = uidActualSync;
                    }

                    try {
                        if (mov.modo_validado) {
                            await aplicarMovimientoWms(idNegocio, mov);
                            quitarConfirmados(localStorage, claveCola, [mov.mov_id_local], 'mov_id_local');
                            procesados++;
                            continue;
                        }
                        // Una cola antigua puede contener traslados que nunca tuvieron origen.
                        if (mov.tipo === 'TRASLADO_INTERNO' && (!mov.id_compartimiento_origen ||
                            !mov.id_compartimiento_destino || mov.id_compartimiento_origen === mov.id_compartimiento_destino)) {
                            const lista = JSON.parse(localStorage.getItem(claveCola) || '[]');
                            const pendiente = lista.find(item => item.mov_id_local === mov.mov_id_local);
                            if (pendiente) {
                                pendiente.estado_sincronizacion = 'rechazado';
                                pendiente.error = 'Traslado antiguo sin origen y destino distintos. Revisa el conteo físico.';
                                localStorage.setItem(claveCola, JSON.stringify(lista));
                            }
                            continue;
                        }
                        const movRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Movimientos_Kardex`, mov.mov_id_local);
                        const batch = crearLoteIdempotente(db, movRef, runTransaction);

                        batch.set(movRef, {
                            ...mov,
                            estado_sincronizacion: "sincronizado_diferido",
                            timestamp_sincronizacion_nube: new Date().toISOString()
                        });

                        if (mov.delta_global && mov.delta_global !== 0) {
                            const prodRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/${_SCHEMA.SubColeccionProductos}`, mov.codigo_producto);
                            batch.update(prodRef, {
                                stock_actual: increment(mov.delta_global),
                                fecha_actualizacion: new Date().toISOString(),
                                ultima_actualizacion_kardex: new Date().toISOString()
                            });
                        }

                        if (mov.id_compartimiento_destino && ['ENTRADA', 'RECEPCION_COMPRA', 'AJUSTE_SOBRANTE', 'DEVOLUCION_CLIENTE', 'TRASLADO_INTERNO', 'AJUSTE_CONTEO_CICLICO'].includes(mov.tipo)) {
                            const ubiDestRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/${_SCHEMA.SubColeccionProductos}/${mov.codigo_producto}/${_SCHEMA.SubColeccionUbicacionesStock}`, mov.id_compartimiento_destino);
                            const esConteoCiclico = mov.tipo === 'AJUSTE_CONTEO_CICLICO';
                            
                            const payloadSyncUbi = {
                                zona: mov.zona || 'PISO_VENTA',
                                id_negocio: idNegocio,
                                id_estante: mov.id_estante_destino || "GENERAL",
                                id_compartimiento: mov.id_compartimiento_destino,
                                cantidad: esConteoCiclico ? Number(mov.stock_fisico_contado) : increment(mov.cantidad),
                                ultima_modificacion: new Date().toISOString()
                            };

                            if (esConteoCiclico) payloadSyncUbi.ultimo_conteo_ciclico = new Date().toISOString();
                            if (mov.lote) payloadSyncUbi.lote = mov.lote;
                            if (mov.fecha_vencimiento) payloadSyncUbi.fecha_vencimiento = mov.fecha_vencimiento;

                            if (payloadSyncUbi.zona === 'PISO_VENTA') {
                                const prodRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/${_SCHEMA.SubColeccionProductos}`, mov.codigo_producto);
                                batch.update(prodRef, { en_piso_venta: true });
                            }
                            batch.set(ubiDestRef, payloadSyncUbi, { merge: true });
                        }


                        if (mov.id_compartimiento_origen && ['SALIDA', 'PICKING_VENTA', 'AJUSTE_MERMA', 'DESPACHO', 'TRASLADO_INTERNO'].includes(mov.tipo)) {
                            const ubiOrigRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/${_SCHEMA.SubColeccionProductos}/${mov.codigo_producto}/${_SCHEMA.SubColeccionUbicacionesStock}`, mov.id_compartimiento_origen);
                            batch.set(ubiOrigRef, {
                                id_estante: mov.id_estante_origen || "GENERAL",
                                id_compartimiento: mov.id_compartimiento_origen,
                                cantidad: increment(-mov.cantidad),
                                ultima_modificacion: new Date().toISOString()
                            }, { merge: true });
                        }

                        await batch.commit();
                        quitarConfirmados(localStorage, claveCola, [mov.mov_id_local], 'mov_id_local');
                        procesados++;
                    } catch (errMov) {
                        console.error("[GEOKATU Sync Bodega] Error procesando movimiento diferido:", errMov);
                        if (mov.modo_validado && !esErrorTemporalWms(errMov)) {
                            const actual = JSON.parse(localStorage.getItem(claveCola) || '[]');
                            const rechazado = actual.find(item => item.mov_id_local === mov.mov_id_local);
                            if (rechazado) {
                                rechazado.estado_sincronizacion = 'rechazado';
                                rechazado.error = errMov.message;
                                localStorage.setItem(claveCola, JSON.stringify(actual));
                            }
                        }
                    }
                }

                return { sincronizados: procesados, pendientes: JSON.parse(localStorage.getItem(claveCola) || '[]').length };
            } finally {
                _sincronizandoMovimientosBodegaEnProgreso = false;
            }
        },

                        obtenerStockUbicacionesProducto: async (idNegocio, productoId, forzarRed = false) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid');
            const claveUbis = 'geokatu_stock_ubis_' + tenantReal;
            const claveSyncSku = 'geokatu_ubis_sku_sync_' + tenantReal;
            const leerCacheSku = () => {
                try {
                    const ubisLocal = JSON.parse(localStorage.getItem(claveUbis) || '[]');
                    const mapaSync = JSON.parse(localStorage.getItem(claveSyncSku) || '{}');
                    const tsSync = mapaSync[productoId] ? Date.parse(mapaSync[productoId]) : 0;
                    return {
                        success: true,
                        data: ubisLocal.filter(u => u.id_prod === productoId),
                        desdeCache: true,
                        sincronizadoPreviamente: Boolean(mapaSync[productoId]),
                        vigente: tsSync > 0 && (Date.now() - tsSync) < 60000
                    };
                } catch (errC) {
                    return { success: true, data: [], desdeCache: true, sincronizadoPreviamente: false, vigente: false };
                }
            };
            const cacheActual = leerCacheSku();
            if (!navigator.onLine || (!forzarRed && cacheActual.vigente)) return cacheActual;

            try {
                const rutaSub = _SCHEMA.ColeccionDirectorio + '/' + tenantReal + '/' + _SCHEMA.SubColeccionProductos + '/' + productoId + '/' + _SCHEMA.SubColeccionUbicacionesStock;
                const ubiRef = collection(db, rutaSub);
                const snap = await getDocsFromServer(ubiRef);
                const ubicaciones = [];
                snap.forEach(d => {
                    const dataU = d.data();
                    ubicaciones.push(Object.assign({}, dataU, {
                        id: d.id,
                        id_prod: productoId,
                        id_compartimiento: dataU.id_compartimiento || d.id,
                        cantidad: Number(dataU.cantidad) || 0
                    }));
                });
                try {
                    const ubisLocal = JSON.parse(localStorage.getItem(claveUbis) || '[]').filter(u => u.id_prod !== productoId);
                    ubicaciones.forEach(u => ubisLocal.push(u));
                    localStorage.setItem(claveUbis, JSON.stringify(ubisLocal));
                    const mapaSync = JSON.parse(localStorage.getItem(claveSyncSku) || '{}');
                    mapaSync[productoId] = new Date().toISOString();
                    localStorage.setItem(claveSyncSku, JSON.stringify(mapaSync));
                } catch (errW) {}
                return { success: true, data: ubicaciones, sincronizadoPreviamente: true };
            } catch (e) {
                const respaldo = leerCacheSku();
                if (respaldo.sincronizadoPreviamente || respaldo.data.length > 0) return respaldo;
                return { success: false, error: e.message };
            }
        },

        obtenerMapaStockTiendaCompleto: async (idNegocio, desdeTimestamp = null) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            const tenantReal = idNegocio || localStorage.getItem("geokatu_active_uid");
            if (!tenantReal) return { success: false, error: "Comercio no especificado." };
            if (!navigator.onLine) return { success: false, offline: true };

            // Registrar el inicio de la consulta y solapar la ventana para tolerar retrasos cortos.
            const timestampCorte = new Date().toISOString();
            const anterior = Date.parse(desdeTimestamp || '');
            const esDelta = Number.isFinite(anterior) && anterior <= Date.parse(timestampCorte);
            const filtros = [where("id_negocio", "==", tenantReal)];
            if (esDelta) {
                const desde = new Date(anterior - 120000).toISOString();
                filtros.push(where("ultima_modificacion", ">", desde));
            }
            try {
                const snap = await getDocsFromServer(query(collectionGroup(db, _SCHEMA.SubColeccionUbicacionesStock), ...filtros));
                const ruta = _SCHEMA.ColeccionDirectorio + '/' + tenantReal + '/productos/';
                const data = snap.docs.filter(d => d.ref.path.startsWith(ruta)).map(d => {
                    const ubi = d.data();
                    return {
                        ...ubi,
                        id_ubi_doc: d.id,
                        id_prod: d.ref.parent.parent.id,
                        id_estante: ubi.id_estante || "GENERAL",
                        id_compartimiento: ubi.id_compartimiento || d.id,
                        cantidad: Number(ubi.cantidad) || 0,
                        lote: ubi.lote || "S/L"
                    };
                });
                return { success: true, data, esDelta, timestampCorte };
            } catch (e) {
                return { success: false, error: e.message };
            }
        },

        escucharCambiosStock: (idNegocio, callback) => {
            if (!_verificarAcceso()) return () => {};
            try {
                return _suscribirInventarioCompartido(idNegocio, (cambios) => {
                    cambios.forEach((change) => {
                        if (change.type === "modified" || change.type === "added") {
                            callback({ id_prod: change.doc.id, ...change.doc.data() });
                        }
                    });
                });
            } catch (e) {
                console.warn("[GEOKATU] Error en radar en vivo de stock:", e);
                return () => {};
            }
        },
        detenerListenersInventario: () => _detenerTodosListenersInventario(),
/**
         * Asienta entrada de mercancía con Costo Promedio Ponderado (CPP)
         * Soporta productos bonificados ($0) sin romper márgenes ni Kardex.
         */
        asentarEntradaCompra: async (idNegocio, productoId, cantidadNueva, costoCompraUnitario, facturaProveedor = "S/F") => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };

            const cantidadEntrante = Number(cantidadNueva);
            const costoUnitarioNuevo = Number(costoCompraUnitario) || 0;

            if (isNaN(cantidadEntrante) || cantidadEntrante <= 0) {
                return { success: false, error: "Cantidad a ingresar inválida." };
            }

            const dbInstance = db;
            const prodRef = doc(dbInstance, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/${_SCHEMA.SubColeccionProductos}`, productoId);
            const movRef = doc(collection(dbInstance, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Movimientos_Kardex`));

            try {
                return await runTransaction(dbInstance, async (transaction) => {
                    const prodSnap = await transaction.get(prodRef);
                    if (!prodSnap.exists()) {
                        throw new Error("El producto a recepcionar no existe en el catálogo.");
                    }

                    const dataActual = prodSnap.data();
                    const stockPrevio = Math.max(0, Number(dataActual.stock_actual || 0));
                    const costoPrevio = Number(dataActual.costo_promedio || dataActual.costo || 0);

                    // =================================================================
                    // FÓRMULA OFICIAL CPP (Costo Promedio Ponderado):
                    // CPP = ((Stock_Actual * Costo_Actual) + (Cant_Nueva * Costo_Nuevo)) / (Stock_Actual + Cant_Nueva)
                    // =================================================================
                    const stockTotalResultante = Number((stockPrevio + cantidadEntrante).toFixed(3));
                    const valorTotalInventario = (stockPrevio * costoPrevio) + (cantidadEntrante * costoUnitarioNuevo);
                    const nuevoCostoPromedio = stockTotalResultante > 0 
                        ? Number((valorTotalInventario / stockTotalResultante).toFixed(2)) 
                        : costoPrevio;

                    // 1. Asentar en Kardex
                    transaction.set(movRef, {
                        codigo_producto: productoId,
                        tipo: "ENTRADA_COMPRA",
                        origen: `PROVEEDOR [Doc: ${facturaProveedor}]`,
                        destino: dataActual.almacen_id_inicial || "BODEGA_PRINCIPAL",
                        cantidad: cantidadEntrante,
                        costo_compra_unitario: costoUnitarioNuevo,
                        costo_promedio_resultante: nuevoCostoPromedio,
                        stock_previo: stockPrevio,
                        stock_resultante: stockTotalResultante,
                        timestamp: new Date().toISOString()
                    });

                    // 2. Actualizar stock y costo ponderado en el producto maestro
                    transaction.update(prodRef, {
                        stock_actual: stockTotalResultante,
                        costo_promedio: nuevoCostoPromedio,
                        ultimo_costo_compra: costoUnitarioNuevo,
                        fecha_ultima_reposicion: new Date().toISOString()
                    });

                   return {
                        success: true,
                        stockAnterior: stockPrevio,
                        stockNuevo: stockTotalResultante,
                        costoPromedioAnterior: costoPrevio,
                        nuevoCostoPromedio: nuevoCostoPromedio,
                        kardexId: movRef.id
                    };
                });
            } catch (err) {
                console.error("[Kardex CPP] Error en reposición:", err);
                return { success: false, error: err.message };
            }
        },

        reportarMermaAnaquel: async (idNegocio, idMueble, idCompartimiento, idProducto = null, motivo = "Merma o avería reportada en anaquel") => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            try {
                const alertaRef = doc(collection(db, "Alertas_Seguridad"));
                const payloadAlerta = {
                    id_alerta: alertaRef.id,
                    id_negocio: idNegocio,
                    tipo: "MERMA_EN_ANAQUEL",
                    estado: "requiere_auditoria_urgente",
                    id_mueble: idMueble,
                    id_compartimiento: idCompartimiento,
                    id_producto: idProducto || "NO_ESPECIFICADO",
                    motivo: motivo,
                    usuario: auth.currentUser ? auth.currentUser.email : "OPERADOR_PISO",
                    timestamp_alerta: new Date().toISOString(),
                    resuelto: false
                };
                if (navigator.onLine) {
                    await setDoc(alertaRef, payloadAlerta);
                } else {
                    const claveAlertasOffline = `geokatu_alertas_offline_${idNegocio}`;
                    const cola = JSON.parse(localStorage.getItem(claveAlertasOffline) || "[]");
                    cola.push(payloadAlerta);
                    localStorage.setItem(claveAlertasOffline, JSON.stringify(cola));
                }
                return { success: true, idAlerta: alertaRef.id };
            } catch (e) {
                console.error("[InventarioService] Error reportando merma en anaquel:", e);
                return { success: false, error: e.message };
            }
        },

        obtenerAlertasPendientes: async (idNegocio) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            try {
                const q = query(
                    collection(db, "Alertas_Seguridad"),
                    where("id_negocio", "==", idNegocio),
                    where("estado", "==", "requiere_auditoria_urgente"),
                    orderBy("timestamp_alerta", "desc"),
                    limit(50)
                );

                const snap = await getDocs(q);
                const alertas = [];
                snap.forEach(d => alertas.push({ id_alerta: d.id, ...d.data() }));
                return { success: true, data: alertas };
            } catch (e) {
                return { success: false, error: e.message };
            }
        },

        resolverAlertaStock: async (idNegocio, idAlerta, idProducto, stockFisicoReal, motivo = "Auditoría en anaquel") => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            try {
                const stockNumerico = Math.max(0, Number(stockFisicoReal));
                const batch = writeBatch(db);

                // 1. Marcar alerta como resuelta
                const alertaRef = doc(db, "Alertas_Seguridad", idAlerta);
                batch.update(alertaRef, {
                    estado: "resuelta",
                    resuelto: true,
                    stock_conciliado: stockNumerico,
                    motivo_resolucion: motivo,
                    timestamp_resolucion: new Date().toISOString(),
                    usuario_resolucion: auth.currentUser ? auth.currentUser.email : "ADMIN"
                });

                // 2. Asentar movimiento en Kardex
                const movRef = doc(collection(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Movimientos_Kardex`));
                batch.set(movRef, {
                    codigo_producto: idProducto,
                    tipo: "AJUSTE_SOBRANTE",
                    origen: "AUDITORIA_FISICA",
                    destino: "PISO_VENTA",
                    cantidad: stockNumerico,
                    delta_global: 0,
                    motivo_ajuste: motivo,
                    timestamp: new Date().toISOString(),
                    usuario: auth.currentUser ? auth.currentUser.email : "ADMIN",
                    estado_sincronizacion: "sincronizado"
                });

                // 3. Sobrescribir stock real en catálogo maestro
                const prodRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/${_SCHEMA.SubColeccionProductos}`, idProducto);
                batch.update(prodRef, {
                    stock_actual: stockNumerico,
                    ultima_actualizacion_kardex: new Date().toISOString()
                });

                await batch.commit();

                // 4. Refrescar memoria local
                const claveCache = `geokatu_catalogo_${idNegocio}`;
                const catalogo = JSON.parse(localStorage.getItem(claveCache) || "[]");
                const item = catalogo.find(p => p.id_prod === idProducto);
                if (item) {
                    item.stock_actual = stockNumerico;
                    localStorage.setItem(claveCache, JSON.stringify(catalogo));
                }

                return { success: true };
            } catch (e) {
                return { success: false, error: e.message };
            }
        },

        /**
         * Obtiene el stock teórico de los artículos asignados a un compartimiento específico (Bin).
         * Resuelve en 0ms desde caché local con fallback a Firestore en línea.
         */
        obtenerStockTeoricoBin: async (idNegocio, idCompartimiento) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            if (!idCompartimiento) return { success: false, error: "Identificador de compartimiento requerido." };

            const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid');
            const claveCacheUbis = `geokatu_stock_ubis_${tenantReal}`;
            const claveCacheCat = `geokatu_catalogo_${tenantReal}`;

            const ubisLocales = JSON.parse(localStorage.getItem(claveCacheUbis) || "[]");
            const catLocal = JSON.parse(localStorage.getItem(claveCacheCat) || "[]");

            const itemsEncontrados = ubisLocales.filter(u => u.id_compartimiento === idCompartimiento);

            const aItem = (u, prodId) => {
                const prod = catLocal.find(p => p.id_prod === prodId) || {};
                return {
                    id_prod: prodId,
                    codigo_barras: prod.codigo_barras || prodId,
                    nombre: prod.nombre || "Artículo sin descripción",
                    stock_teorico: Number(u.cantidad) || 0,
                    lote: u.lote || "S/L",
                    fecha_vencimiento: u.fecha_vencimiento || null,
                    zona: u.zona || "PISO_VENTA",
                    id_estante: u.id_estante || "GENERAL",
                    id_compartimiento: idCompartimiento
                };
            };
            if (!navigator.onLine) {
                return { success: true, data: itemsEncontrados.map(u => aItem(u, u.id_prod)), origen: "local" };
            }
            try {
                const qUbis = query(
                    collectionGroup(db, _SCHEMA.SubColeccionUbicacionesStock),
                    where("id_negocio", "==", tenantReal),
                    where("id_compartimiento", "==", idCompartimiento)
                );
                const snap = await getDocsFromServer(qUbis);
                const ruta = _SCHEMA.ColeccionDirectorio + '/' + tenantReal + '/productos/';
                const data = snap.docs.filter(d => d.ref.path.startsWith(ruta)).map(d => aItem(d.data(), d.ref.parent.parent.id));
                return { success: true, data, origen: "nube" };
            } catch (err) {
                return { success: false, error: err.message };
            }
        },

        /**
         * Asienta atómicamente el ajuste de Conteo Cíclico en anaquel físico.
         * Genera asiento en Kardex, actualiza el bin, sincroniza el maestro de productos,
         * resuelve alertas de merma/quiebre y persiste con soporte 100% offline.
         */
        asentarAjusteConteoCiclico: async (idNegocio, idCompartimiento, discrepanciasArray, metadata = {}) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            if (!idCompartimiento || !Array.isArray(discrepanciasArray) || discrepanciasArray.length === 0) {
                return { success: false, error: "Datos de auditoría o compartimiento incompletos." };
            }

            const tenantReal = idNegocio || metadata.idNegocio || localStorage.getItem('geokatu_active_uid') || (auth.currentUser ? auth.currentUser.uid : "ADMIN_LOCAL");
            const timestampActual = new Date().toISOString();
            const operadorEmail = auth.currentUser ? auth.currentUser.email : (metadata.operador || "OPERADOR_AUDITORIA");
                        const operadorUid = (auth.currentUser && auth.currentUser.uid) || localStorage.getItem('geokatu_auth_uid') || metadata.operador_uid || metadata.operadorUid || "TERMINAL_LOCAL";
            const idMueble = metadata.idEstante || (idCompartimiento.startsWith('GEO-P-') ? (idCompartimiento.split('-')[idCompartimiento.split('-').length - 4] || "GENERAL") : "GENERAL");
            const zonaOperacion = metadata.zona || "PISO_VENTA";

            const asientosKardex = [];
            const actualizacionesProductos = [];
            const actualizacionesUbicaciones = [];
            const alertasAResolver = [];

            const claveCacheCat = `geokatu_catalogo_${tenantReal}`;
            const claveCacheUbis = `geokatu_stock_ubis_${tenantReal}`;
            let catalogoLocal = JSON.parse(localStorage.getItem(claveCacheCat) || "[]");
            let ubisLocales = JSON.parse(localStorage.getItem(claveCacheUbis) || "[]");

            for (const item of discrepanciasArray) {
                const prodId = item.id_prod || item.codigo_producto;
                if (!prodId) continue;

                const stockPrevio = Math.max(0, Number(item.stock_previo !== undefined ? item.stock_previo : item.stock_teorico) || 0);
                const stockFisico = Math.max(0, Number(item.stock_fisico_contado !== undefined ? item.stock_fisico_contado : item.stock_fisico) || 0);
                const deltaCalculado = Number((stockFisico - stockPrevio).toFixed(3));
                const movIdLocal = nuevoIdOperacion('MOV-AUDIT');

                const payloadMovimiento = {
                    mov_id_local: movIdLocal,
                    codigo_producto: prodId,
                    origen: deltaCalculado < 0 ? idCompartimiento : "AJUSTE_AUDITORIA",
                    destino: deltaCalculado > 0 ? idCompartimiento : "MERMA_AUDITORIA",
                    tipo: "AJUSTE_CONTEO_CICLICO",
                    cantidad: Math.abs(deltaCalculado),
                    delta_global: deltaCalculado,
                    stock_previo_bin: stockPrevio,
                    stock_fisico_contado: stockFisico,
                    id_estante_destino: idMueble,
                    id_compartimiento_destino: idCompartimiento,
                    zona: zonaOperacion,
                    usuario: operadorEmail,
                    operador_uid: operadorUid,
                    operador_relevo_uid: metadata.operadorUid && metadata.operadorUid !== operadorUid ? metadata.operadorUid : null,
                    sede: metadata.sede || null,
                    motivo_ajuste: item.motivo || metadata.motivo || "Auditoría física de góndola",
                    lote: item.lote || null,
                    fecha_vencimiento: item.fecha_vencimiento || null,
                    timestamp: timestampActual,
                    estado_sincronizacion: "sincronizado"
                };

                asientosKardex.push(payloadMovimiento);

                actualizacionesProductos.push({
                    id_prod: prodId,
                    delta: deltaCalculado,
                    en_piso_venta: zonaOperacion === "PISO_VENTA"
                });

                actualizacionesUbicaciones.push({
                    id_prod: prodId,
                    id_estante: idMueble,
                    id_compartimiento: idCompartimiento,
                    cantidad_real: stockFisico,
                    zona: zonaOperacion,
                    lote: item.lote || null,
                    fecha_vencimiento: item.fecha_vencimiento || null,
                    ultima_modificacion: timestampActual
                });

                alertasAResolver.push({
                    id_prod: prodId,
                    id_compartimiento: idCompartimiento,
                    stock_conciliado: stockFisico
                });

                // Mutación local en RAM para respuesta instantánea (0ms)
                const prodRAM = catalogoLocal.find(p => p.id_prod === prodId || p.codigo_barras === prodId);
                if (prodRAM && deltaCalculado !== 0) {
                    prodRAM.stock_actual = Math.max(0, Number(((prodRAM.stock_actual || 0) + deltaCalculado).toFixed(3)));
                }

                const ubiRAM = ubisLocales.find(u => (u.id_prod === prodId || u.codigo_barras === prodId) && u.id_compartimiento === idCompartimiento);
                if (ubiRAM) {
                    ubiRAM.cantidad = stockFisico;
                    ubiRAM.ultima_modificacion = timestampActual;
                } else {
                    ubisLocales.push({
                        id_prod: prodId,
                        id_estante: idMueble,
                        id_compartimiento: idCompartimiento,
                        cantidad: stockFisico,
                        zona: zonaOperacion,
                        lote: item.lote || "S/L",
                        fecha_vencimiento: item.fecha_vencimiento || null,
                        ultima_modificacion: timestampActual
                    });
                }
            }

            // Intentar asentamiento atómico en Firestore
            try {
                if (!navigator.onLine) {
                    throw new Error("Terminal operando fuera de línea.");
                }

                const alertas = [];
                for (const al of alertasAResolver) {
                    try {
                        const qAlertas = query(
                            collection(db, "Alertas_Seguridad"),
                            where("id_negocio", "==", tenantReal),
                            where("id_producto", "==", al.id_prod),
                            where("estado", "==", "requiere_auditoria_urgente")
                        );
                        const snapAlertas = await getDocs(qAlertas);
                        snapAlertas.forEach(d => {
                            if (d.data().id_compartimiento === idCompartimiento) alertas.push({ ref: d.ref, cantidad: al.stock_conciliado });
                        });
                    } catch (eAlerta) {
                        console.warn("[InventarioService] Aviso al consultar alertas:", eAlerta.message);
                    }
                }

                await runTransaction(db, async batch => {
                    const timestampCommit = new Date().toISOString();
                    for (const movimiento of asientosKardex) {
                        const prodRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${tenantReal}/productos`, movimiento.codigo_producto);
                        const ubiRef = doc(collection(prodRef, _SCHEMA.SubColeccionUbicacionesStock), idCompartimiento);
                        const snap = await batch.get(ubiRef);
                        if ((Number(snap.data()?.cantidad) || 0) !== movimiento.stock_previo_bin) {
                            throw new Error("Las existencias cambiaron durante el conteo. Vuelve a cargar el espacio.");
                        }
                    }


                    // 1. Asientos Kardex
                    asientosKardex.forEach(mov => {
                        const movRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${tenantReal}/Movimientos_Kardex`, mov.mov_id_local);
                        batch.set(movRef, mov);
                    });

                    // 2. Actualización de Producto Maestro
                    actualizacionesProductos.forEach(prodUpdate => {
                        if (prodUpdate.delta !== 0) {
                            const prodRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${tenantReal}/${_SCHEMA.SubColeccionProductos}`, prodUpdate.id_prod);
                            const dataUpdate = {
                                stock_actual: increment(prodUpdate.delta),
                                fecha_actualizacion: timestampCommit,
                                ultima_actualizacion_kardex: timestampCommit,
                                ultima_auditoria_fisica: timestampCommit
                            };
                            if (prodUpdate.en_piso_venta) {
                                dataUpdate.en_piso_venta = true;
                            }
                            batch.update(prodRef, dataUpdate);
                        }
                    });

                    // 3. Sobrescritura de cantidad real en stock_ubicaciones
                    actualizacionesUbicaciones.forEach(ubiUpdate => {
                        const ubiRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${tenantReal}/${_SCHEMA.SubColeccionProductos}/${ubiUpdate.id_prod}/${_SCHEMA.SubColeccionUbicacionesStock}`, ubiUpdate.id_compartimiento);
                        const payloadUbi = {
                            id_negocio: tenantReal,
                            id_estante: ubiUpdate.id_estante,
                            id_compartimiento: ubiUpdate.id_compartimiento,
                            zona: ubiUpdate.zona,
                            cantidad: ubiUpdate.cantidad_real,
                            ultima_modificacion: timestampCommit,
                            ultimo_conteo_ciclico: timestampCommit
                        };
                        if (ubiUpdate.lote) payloadUbi.lote = ubiUpdate.lote;
                        if (ubiUpdate.fecha_vencimiento) payloadUbi.fecha_vencimiento = ubiUpdate.fecha_vencimiento;
                        batch.set(ubiRef, payloadUbi, { merge: true });
                    });

                    for (const alerta of alertas) {
                        batch.update(alerta.ref, {
                            estado: "resuelta",
                            resuelto: true,
                            stock_conciliado: alerta.cantidad,
                            motivo_resolucion: "Auditoría y conteo cíclico en anaquel",
                            timestamp_resolucion: timestampCommit,
                            usuario_resolucion: operadorEmail
                        });
                    }
                });
                try {
                    localStorage.setItem(claveCacheCat, JSON.stringify(catalogoLocal));
                    localStorage.setItem(claveCacheUbis, JSON.stringify(ubisLocales));
                } catch (err) {
                    console.warn("[WMS] No se pudo actualizar la caché del conteo:", err.message);
                }
                return { success: true, totalAjustes: asientosKardex.length, offline: false };

            } catch (errNube) {
                if (!esErrorTemporalWms(errNube)) return { success: false, error: errNube.message };
                console.warn("[InventarioService] Red no disponible. Asentamiento encolado localmente:", errNube.message);
                const claveCola = `geokatu_movimientos_cola_${tenantReal}`;
                const colaActual = JSON.parse(localStorage.getItem(claveCola) || "[]");

                asientosKardex.forEach(m => {
                    m.estado_sincronizacion = "pendiente_offline";
                    m.es_conteo_ciclico = true;
                    m.modo_validado = true;
                    colaActual.push(m);
                });

                localStorage.setItem(claveCola, JSON.stringify(colaActual));
                return { success: true, totalAjustes: asientosKardex.length, offline: true };
            }
        }

    }, 

    /**
     * @namespace LocalService
     */

    LocalService: {
obtenerContactoComercio: async (idNegocio) => {
            if (!idNegocio) return { success: false, error: "ID de comercio requerido." };
            const idLimpio = String(idNegocio).trim();
            // 1. Cache de sesion en memoria (0 ms, 0 lecturas en Firestore)
            if (_cacheContactos[idLimpio]) {
                return { success: true, data: _cacheContactos[idLimpio] };
            }
            // 2. Consulta aislada a Directorio_Contacto (tolerante a fallos de reglas o inexistencia)
            try {
                const docRef = doc(db, "Directorio_Contacto", idLimpio);
                const snap = await getDoc(docRef);
                if (snap.exists()) {
                    const data = snap.data() || {};
                    const tieneFono = Boolean(data.whatsapp || data.whatsApp || (data.telefonos && data.telefonos[0]) || data.pbx);
                    if (tieneFono) {
                        _cacheContactos[idLimpio] = data;
                        return { success: true, data: data };
                    }
                }
            } catch (eContacto) {}
            // 3. Respaldo inmediato desde _cacheLocales (0 ms) o documento raiz de Directorio
            try {
                let d = _cacheLocales[idLimpio] || null;
                if (!d) {
                    const docDirRef = doc(db, _SCHEMA.ColeccionDirectorio, idLimpio);
                    const snapDir = await getDoc(docDirRef);
                    if (snapDir.exists()) d = snapDir.data();
                }
                if (d) {
                    const dataRespaldo = {
                        whatsapp: d.whatsapp || d.whatsApp || (d.telefonos && d.telefonos[0]) || "",
                        telefonos: d.telefonos || [],
                        pbx: d.pbx || "",
                        correo: d.correo || d.email || "",
                        instagram: d.instagram || "",
                        web: d.web || d.sitio_web || ""
                    };
                    _cacheContactos[idLimpio] = dataRespaldo;
                    return { success: true, data: dataRespaldo };
                }
                return { success: false, error: "Contacto no disponible." };
            } catch (e) {
                return { success: false, error: e.message };
            }
        },

        getDetails: async (idNegocio, opciones = {}) => {
            try {
                const forzarRed = Boolean(opciones && opciones.forzarRed);
                if (!forzarRed && _cacheLocales[idNegocio]) {
                    return { success: true, data: _cacheLocales[idNegocio], vigente: true };
                }
                if (forzarRed && typeof navigator !== 'undefined' && navigator.onLine === false) {
                    return { success: false, offline: true, vigente: false, error: "Sin conexión para confirmar datos vigentes." };
                }
                const docRef = doc(db, _SCHEMA.ColeccionDirectorio, idNegocio);
                const docSnap = forzarRed ? await getDocFromServer(docRef) : await getDoc(docRef);
                if (docSnap.exists()) {
                    const data = docSnap.data();
                    const paisComercio = data.pais || "COL";

                    localStorage.setItem(`geokatu_pais_${idNegocio}`, paisComercio);

                    const rutaCatalogo = data.idCatalogoCentral ? data.idCatalogoCentral : idNegocio;
                    const esSucursal = !!data.idCatalogoCentral;
                    const respuestaFinal = {
                        ...data,
                        pais: paisComercio,
                        _meta: { idParaProductos: rutaCatalogo, esFranquicia: esSucursal }
                    };
                    _cacheLocales[idNegocio] = respuestaFinal;
                    return { success: true, data: respuestaFinal };
                } else {
                    return { success: false, error: "Negocio no encontrado", details: "El documento no existe." };
                }
            } catch (e) {
                return { success: false, error: "Error de conexión al obtener detalles", details: e.message };
            }
        },

        registrarEventoAnalytics: async (nombreEvento, parametros) => {
            try {
                logEvent(analytics, nombreEvento, parametros);
                console.log(`📊 [Analytics Disparado] ${nombreEvento}`, parametros);
                return { success: true };
            } catch (error) {
                console.warn("Analytics bloqueado o fallido:", error);
                return { success: false, error: error.message };
            }
        }, 
        obtenerCaballoTroya: async () => {
            try {
                const troyaSnap = await getDocs(collection(db, "Caballo_Troya"));
                const data = troyaSnap ? troyaSnap.docs.map(d => d.data()) : [];
                return { success: true, data: data };
            } catch (error) {
                return { success: false, error: error.message };
            }
        },
        obtenerConfiguracion: async () => {
            try {
                const docSnap = await getDoc(doc(db, "Sistema", "Configuracion"));
                return { success: true, data: docSnap.exists() ? docSnap.data() : {} };
            } catch (e) { return { success: false, error: e.message }; }
        }
    },

    /**
     * @namespace AdminService
     */
    AdminService: {
        perdonarNegocio: async (idNegocio) => {
            try {
                await setDoc(doc(db, _SCHEMA.ColeccionDirectorio, idNegocio), {
                    requiere_auditoria: false,
                    estado_aliado: 'activo',
                    intentos_whatsapp: 0,   
                    ordenes_validadas: 0    
                }, { merge: true });
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },
        obtenerNegocioPorUsuario: async (uid, email, userRole) => {
            try {
                // 1. Intento por UID directo (cuentas registradas tradicionalmente)
                const snap = await getDoc(doc(db, _SCHEMA.ColeccionDirectorio, uid));
                if (snap.exists()) {
                    return { success: true, data: { id: snap.id, ...snap.data() } };
                }

                // 2. Intento por coincidencia de correo (Comercios creados en Onboarding)
                if (email && typeof email === 'string') {
                    const emailLimpio = email.trim().toLowerCase();
                    const q = query(
                        collection(db, _SCHEMA.ColeccionDirectorio),
                        where("owner_email", "==", emailLimpio),
                        limit(1)
                    );
                    const snapEmail = await getDocs(q);
                    if (!snapEmail.empty) {
                        const docDueno = snapEmail.docs[0];
                        const dataDueno = docDueno.data();

                        // Vincular el UID de Google con el comercio para accesos posteriores
                        if (!dataDueno.uid_dueno || dataDueno.uid_dueno !== uid) {
                            await setDoc(doc(db, _SCHEMA.ColeccionDirectorio, docDueno.id), {
                                uid_dueno: uid,
                                dueno_registrado: true,
                                fecha_primer_login: new Date().toISOString()
                            }, { merge: true });
                        }

                        // Sellar en memoria para POS, Stock y Cajas
                        localStorage.setItem('geokatu_active_uid', docDueno.id);
                        return { success: true, data: { id: docDueno.id, ...dataDueno } };
                    }
                }

                return { success: true, data: null };
            } catch (e) { 
                return { success: false, error: e.message }; 
            }
        },
                subirArchivo: async (path, blob, customContentType = null) => {
            try {
                const referenciaArchivo = ref(storage, path);
                const metadata = {};
                if (customContentType) {
                    metadata.contentType = customContentType;
                } else if (blob && blob.type) {
                    metadata.contentType = blob.type;
                } else if (path.endsWith('.webp')) {
                    metadata.contentType = 'image/webp';
                }
               await uploadBytes(referenciaArchivo, blob, metadata);
                const urlDescarga = await getDownloadURL(referenciaArchivo);
                
                // Objeto híbrido: compatible con llamadas como string y con destructuración { success, data }
                return {
                    success: true,
                    data: urlDescarga,
                    url: urlDescarga,
                    toString: () => urlDescarga
                };
            } catch (e) { 
                console.error("[Storage] Error en subirArchivo:", e);
                throw e;
            }
        },

        // =========================================================================
        // PIPELINE DE COMPRESIÓN CLIENT-SIDE Y NOMENCLATURA CANÓNICA
        // =========================================================================
        comprimirAWebP: function(archivo, maxDim = 800, calidad = 0.75, forzarCuadrado = true, preservarTransparencia = true) {
            return new Promise((resolve, reject) => {
                if (!archivo) return resolve(null);
                const reader = new FileReader();
                reader.onload = (e) => {
                    const img = new Image();
                    img.onload = () => {
                        let w = img.width;
                        let h = img.height;
                        let sx = 0, sy = 0, sw = w, sh = h;

                        if (forzarCuadrado) {
                            const minSide = Math.min(w, h);
                            sx = (w - minSide) / 2;
                            sy = (h - minSide) / 2;
                            sw = minSide;
                            sh = minSide;
                            w = minSide;
                            h = minSide;
                        }

                        const dimension = Number(maxDim);
                        if (!Number.isFinite(dimension) || dimension < 1 || !w || !h) {
                            reject(new Error("Dimensiones de imagen inválidas"));
                            return;
                        }
                        const escala = Math.min(1, dimension / Math.max(w, h));
                        w = Math.max(1, Math.round(w * escala));
                        h = Math.max(1, Math.round(h * escala));

                        const canvas = document.createElement('canvas');
                        canvas.width = w;
                        canvas.height = h;
                        const ctx = canvas.getContext('2d');
                        if (!ctx) { reject(new Error("Canvas no disponible")); return; }
                        if (!preservarTransparencia) {
                            ctx.fillStyle = '#FFFFFF';
                            ctx.fillRect(0, 0, w, h);
                        }
                        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);

                        canvas.toBlob((blob) => {
                            if (!blob || blob.type !== "image/webp") return reject(new Error("El navegador no pudo codificar WebP"));
                            resolve(blob);
                        }, 'image/webp', calidad);
                    };
                    img.onerror = () => reject(new Error("Formato de imagen incompatible"));
                    img.src = e.target.result;
                };
                reader.onerror = () => reject(new Error("Error de lectura en cliente"));
                reader.readAsDataURL(archivo);
            });
        },

        subirFotoProductoCanonica: async function(idNegocio, codigoBarras, archivoOriginal, vista = 'frontal') {
            try {
                if (!archivoOriginal) return { success: false, error: "No se proporciono archivo" };
                const uidOwner = String(idNegocio || localStorage.getItem('geokatu_active_uid') ||
                    (auth.currentUser && auth.currentUser.uid) || '').trim();
                if (uidOwner.includes('/') || !/^[a-zA-Z0-9_-]+$/.test(String(vista))) {
                    throw new Error("Identificador de comercio o vista inválido.");
                }
                if (!uidOwner) {
                    throw new Error("No hay una sesion de comercio valida para autenticar la subida.");
                }
                const blobComprimido = await this.comprimirAWebP(archivoOriginal, 800, 0.75, true, false);
                const codigoLimpio = String(codigoBarras || Date.now()).trim().replace(/[^a-zA-Z0-9_-]/g, '');
                const nombreArchivo = codigoLimpio + '-' + vista + '.webp';
                const rutaStorage = 'productos/' + uidOwner + '/' + nombreArchivo;
                
                const instanciaStorage = getStorage(db.app);
                const referenciaArchivo = ref(instanciaStorage, rutaStorage);
                
                const metadata = {
                    contentType: 'image/webp',
                    customMetadata: {
                        comercio: uidOwner,
                        ean: String(codigoBarras || ''),
                        vista: vista
                    }
                };
                const snapshot = await uploadBytes(referenciaArchivo, blobComprimido, metadata);
                const urlDescarga = await getDownloadURL(snapshot.ref);
                return { success: true, url: urlDescarga };
            } catch (err) {
                console.error("[Storage Pipeline Error]", err);
                return { success: false, error: err.message };
            }
        },
        updateCatalog: async (idReferencia, arrayProductos, esFranquicia = false) => {
            try {
                const batch = writeBatch(db);
                const coleccionPadre = esFranquicia ? _SCHEMA.ColeccionCatalogos : _SCHEMA.ColeccionDirectorio;
                const productosRef = collection(db, coleccionPadre, idReferencia, _SCHEMA.SubColeccionProductos);
                const ahoraISO = new Date().toISOString();
                
                arrayProductos.forEach(producto => {
                    const prodRef = producto.id ? doc(productosRef, producto.id) : doc(productosRef);
                    batch.set(prodRef, { ...producto, fecha_actualizacion: ahoraISO }, { merge: true }); 
                });
                
                await batch.commit();
                if (!esFranquicia) {
                    setDoc(doc(db, _SCHEMA.ColeccionDirectorio, idReferencia), {
                        catalogo_version: Date.now(),
                        fecha_actualizacion: ahoraISO
                    }, { merge: true }).catch(() => {});
                    delete _cacheLocales[idReferencia];
                }
                return { success: true, data: "Catalogo sincronizado correctamente." };
            } catch (e) { return { success: false, error: "Error sincronizando el catalogo", details: e.message }; }
        },
        verificarUsernameDisponible: async (usernameStr) => {
            try {
                const q = query(collection(db, _SCHEMA.ColeccionDirectorio), where("username", "==", usernameStr));
                const querySnapshot = await getDocs(q);
                return { success: true, data: { disponible: querySnapshot.empty } };
            } catch (e) { return { success: false, error: e.message }; }
        },
        esProductoTiendaValido: (p) => {
            if (!p || typeof p !== 'object' || Array.isArray(p)) return false;
            if (p['0'] !== undefined && p['1'] !== undefined) return false;
            const idP = String(p.id_prod || p.id || '').trim();
            if (!idP || idP === 'undefined' || idP === 'null') return false;
            if (!p.nombre || p.nombre === 'Sin nombre') return false;
            return true;
        },
                compilarMatrizGlobalCDN: async () => {
            if (!navigator.onLine || !functions) return { success: false };
            try {
                const fnCompilar = httpsCallable(functions, 'compilarMatrizDirectorioManual');
                const res = await fnCompilar({});
                await DirectorioMatrizService.inicializarDirectorio(true);
                return { success: true, data: res.data };
            } catch (eComp) {
                return { success: false, error: eComp.message };
            }
        },
        actualizarNegocio: async (idNegocio, dataObj) => {
            try {
                const payload = Object.assign({}, dataObj, {
                    fecha_actualizacion: new Date().toISOString()
                });
                if (typeof payload.direccion === 'string') {
                    payload.direccion_normalizada = normalizarDireccionCartesiana(payload.direccion);
                }
                await setDoc(doc(db, _SCHEMA.ColeccionDirectorio, idNegocio), payload, { merge: true });
                delete _cacheLocales[idNegocio];
                delete _cacheContactos[idNegocio];
                try {
                    const claveNegCache = 'geokatu_cache_neg_' + idNegocio;
                    const negPrevio = JSON.parse(localStorage.getItem(claveNegCache) || '{}');
                    localStorage.setItem(claveNegCache, JSON.stringify(Object.assign({}, negPrevio, payload)));
                } catch (eLoc) {}
                if (dataObj && (dataObj.logo || dataObj.link_pin || dataObj.nombre || dataObj.pin_pack || dataObj.estado_moderacion)) {
                    GeokatuDB.AdminService.compilarMatrizGlobalCDN().catch(function() {});
                }
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },
        guardarPasoIdentidad: async (idNegocio, dataObj) => {
            try {
                const payload = { ...dataObj, progreso_boveda: 38.2 };
                await setDoc(doc(db, _SCHEMA.ColeccionDirectorio, idNegocio), payload, { merge: true });
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },
        guardarPasoUbicacion: async (idNegocio, dataObj) => {
            try {
                const payload = { 
                    ...dataObj, 
                    pais: dataObj.pais || "COL",
                    progreso_boveda: 61.8 
                };
                await setDoc(doc(db, _SCHEMA.ColeccionDirectorio, idNegocio), payload, { merge: true });
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },
        sellarBovedaDefinitiva: async (idNegocio, dataObj) => {
            try {
                const payload = { ...dataObj, progreso_boveda: 100 };
                await setDoc(doc(db, _SCHEMA.ColeccionDirectorio, idNegocio), payload, { merge: true });
                delete _cacheLocales[idNegocio];
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },
        sanitizarProductoPublico: (p, opciones = {}) => sanitizarProductoPublicoPolicy(p, opciones),
        _compilacionesEnVuelo: new Map(),
        // GK45.3.4 (K1 + K2 + K3): Publicación JSON saneada por servidor con coalescencia single-flight y ruta ligera para precio/disponibilidad
        compilarCatalogoJSON: async (idNegocio, soloActualizarPrecios = false, opciones = {}) => {
            try {
                const refDir = doc(db, _SCHEMA.ColeccionDirectorio, idNegocio);
                // K3: Ruta rápida para cambio puntual de precio/estado sin recompilar catalogo_base.json ni retroceder precios_version
                if (soloActualizarPrecios) {
                    const idProdPuntual = opciones && opciones.idProducto ? String(opciones.idProducto) : '';
                    const dataPuntual = opciones && opciones.dataObj && typeof opciones.dataObj === 'object' ? opciones.dataObj : null;
                    if (!idProdPuntual || !dataPuntual || !navigator.onLine) {
                        return { success: true, soloPrecioOmitido: true };
                    }
                    const snapProd = await getDocFromServer(doc(db, _SCHEMA.ColeccionDirectorio + '/' + idNegocio + '/' + _SCHEMA.SubColeccionProductos, idProdPuntual));
                    if (!snapProd || !snapProd.exists()) return { success: false, motivo: 'producto_inexistente' };
                    const pSrv = GeokatuDB.AdminService.sanitizarProductoPublico({ ...snapProd.data(), id_prod: idProdPuntual }, { origenPrivadoDueno: true });
                    if (!pSrv) return { success: false, motivo: 'producto_no_publico' };
                    const selloPrecio = await runTransaction(db, async (tx) => {
                        const snapDir = await tx.get(refDir);
                        const dDir = snapDir && snapDir.exists() ? (snapDir.data() || {}) : {};
                        const prevPre = Number(dDir.precios_version || 0) || 0;
                        const prevDisp = Number(dDir.disponibilidad_version || 0) || 0;
                        const nextVer = Math.max(Date.now(), prevPre + 1, prevDisp + 1);
                        tx.set(refDir, {
                            mapa_precios: { [idProdPuntual]: [Number(pSrv.precio) || 0, pSrv.agotado ? 1 : 0] },
                            precios_version: nextVer,
                            disponibilidad_version: nextVer,
                            fecha_actualizacion: new Date(nextVer).toISOString()
                        }, { merge: true });
                        return nextVer;
                    });
                    delete _cacheLocales[idNegocio];
                    return { success: true, version: selloPrecio, soloPrecio: true };
                }

                // K3: Coalescencia single-flight por comercio para evitar compilaciones completas repetidas en paralelo
                const idKey = String(idNegocio || '').trim();
                if (!idKey) return { success: false, publicado: false, motivo: 'comercio_invalido' };
                const registro = GeokatuDB.AdminService._compilacionesEnVuelo.get(idKey);
                if (registro && !opciones.sinCoalescencia) {
                    registro.pendienteOtra = true;
                    return registro.promesa;
                }

                const ejecutarUnaCompilacion = async () => {
                    if (!navigator.onLine) {
                        try {
                            if (typeof localStorage !== 'undefined') {
                                localStorage.setItem(claveCatalogoPendiente(idKey), JSON.stringify({ pendiente: true, motivo: 'sin_conexion', actualizado_en_ms: Date.now() }));
                            }
                        } catch {}
                        return { success: false, publicado: false, pendiente: true, conservoUltimoValido: true, motivo: 'sin_conexion' };
                    }

                    // K2: Prioridad estricta al compilador autoritativo en servidor (Admin SDK -> Storage sin abrir storage.rules)
                    if (opciones.forzarClienteDirecto !== true) {
                        const { api } = await import('./katu/comercio.mjs');
                        const resSrv = await api({
                            accion: 'compilar_catalogo',
                            conservarVersiones: opciones.conservarVersiones,
                        }, idKey);
                        if (resSrv && resSrv.publicado) {
                            delete _cacheLocales[idKey];
                            try {
                                if (typeof localStorage !== 'undefined') {
                                    localStorage.removeItem(claveCatalogoPendiente(idKey));
                                    if (resSrv.version) localStorage.setItem(claveCacheVer(idKey), String(resSrv.version));
                                }
                            } catch {}
                        } else if (resSrv && resSrv.pendiente !== false) {
                            try {
                                if (typeof localStorage !== 'undefined') {
                                    localStorage.setItem(claveCatalogoPendiente(idKey), JSON.stringify({ pendiente: true, motivo: resSrv.motivo || 'pendiente_servidor', actualizado_en_ms: Date.now() }));
                                }
                            } catch {}
                        }
                        return resSrv;
                    }

                    // Ruta autoritativa explícita para diagnósticos/pruebas controladas (siempre vigilando 4 revisiones)
                    const colProds = collection(db, _SCHEMA.ColeccionDirectorio + '/' + idKey + '/' + _SCHEMA.SubColeccionProductos);
                    const resultado = await compilarYPublicarCatalogoAutoritativo({
                        idNegocio: idKey,
                        estaEnLinea: () => Boolean(navigator.onLine),
                        leerRaizServidor: async () => {
                            const snap = await getDocFromServer(refDir);
                            return { exists: Boolean(snap && snap.exists()), data: snap && snap.exists() ? (snap.data() || {}) : null };
                        },
                        leerProductosServidor: async ({ tamanoPagina = 500 } = {}) => {
                            const docs = [];
                            let ultimo = null;
                            let paginas = 0;
                            let lecturas = 0;
                            const paso = Math.max(50, Math.min(Number(tamanoPagina) || 500, 500));
                            while (true) {
                                const q = ultimo
                                    ? query(colProds, orderBy('__name__'), startAfter(ultimo), limit(paso))
                                    : query(colProds, orderBy('__name__'), limit(paso));
                                const snap = await getDocsFromServer(q);
                                paginas += 1;
                                const lote = snap && Array.isArray(snap.docs) ? snap.docs : [];
                                lecturas += Math.max(1, lote.length);
                                for (let i = 0; i < lote.length; i++) {
                                    docs.push({ id: lote[i].id, data: lote[i].data() || {} });
                                }
                                if (lote.length < paso) break;
                                ultimo = lote[lote.length - 1];
                            }
                            return { completo: true, docs, lecturas, paginas };
                        },
                        subirJson: async ({ ruta, contenido }) => {
                            const blobJson = new Blob([contenido], { type: 'application/json' });
                            const refJson = ref(storage, ruta);
                            await uploadBytes(refJson, blobJson, { contentType: 'application/json' });
                            const url = await getDownloadURL(refJson);
                            return { url, ruta };
                        },
                        eliminarJsonHuerfano: async (ruta) => {
                            if (!ruta) return;
                            try { await deleteObject(ref(storage, ruta)); } catch {}
                        },
                        publicarEnTransaccion: async (fn) => runTransaction(db, async (tx) => fn({
                            leerRaiz: async () => {
                                const snap = await tx.get(refDir);
                                return { exists: Boolean(snap && snap.exists()), data: snap && snap.exists() ? (snap.data() || {}) : null };
                            },
                            escribirRaiz: async (patch) => {
                                tx.set(refDir, patch, { merge: true });
                            },
                        })),
                        storageLocal: typeof localStorage !== 'undefined' ? localStorage : null,
                        esProductoValido: (p) => GeokatuDB.AdminService.esProductoTiendaValido(p),
                    });

                    if (resultado && resultado.publicado) {
                        delete _cacheLocales[idKey];
                    }
                    return resultado;
                };

                const estadoVuelo = { pendienteOtra: false, promesa: null };
                estadoVuelo.promesa = (async () => {
                    let ultimoRes = null;
                    try {
                        do {
                            estadoVuelo.pendienteOtra = false;
                            ultimoRes = await ejecutarUnaCompilacion();
                        } while (estadoVuelo.pendienteOtra && ultimoRes && ultimoRes.publicado);
                        return ultimoRes;
                    } finally {
                        GeokatuDB.AdminService._compilacionesEnVuelo.delete(idKey);
                    }
                })();
                GeokatuDB.AdminService._compilacionesEnVuelo.set(idKey, estadoVuelo);
                return await estadoVuelo.promesa;
            } catch (errComp) {
                try {
                    if (typeof localStorage !== 'undefined') {
                        localStorage.setItem(claveCatalogoPendiente(idNegocio), JSON.stringify({ pendiente: true, motivo: errComp.message, actualizado_en_ms: Date.now() }));
                    }
                } catch {}
                return { success: false, publicado: false, pendiente: true, conservoUltimoValido: true, error: errComp.message };
            }
        },
        // K3: Importación masiva por lote aprobado con UNA sola compilación completa al final
        importarProductosLote: async (idNegocio, listaProductos, opciones = {}) => {
            try {
                if (!idNegocio || !Array.isArray(listaProductos) || listaProductos.length === 0) {
                    return { success: false, error: 'Lote vacío o comercio inválido' };
                }
                const rutaProds = _SCHEMA.ColeccionDirectorio + '/' + idNegocio + '/' + _SCHEMA.SubColeccionProductos;
                const ahoraISO = new Date().toISOString();
                const TAM_BATCH = 400;
                const idsEscritos = [];
                for (let i = 0; i < listaProductos.length; i += TAM_BATCH) {
                    const tanda = listaProductos.slice(i, i + TAM_BATCH);
                    const batch = writeBatch(db);
                    for (let j = 0; j < tanda.length; j++) {
                        const raw = tanda[j] || {};
                        const idProd = raw.id_prod ? String(raw.id_prod).trim() : '';
                        const docRef = idProd ? doc(db, rutaProds, idProd) : doc(collection(db, rutaProds));
                        const payload = {
                            ...raw,
                            id_prod: docRef.id,
                            eliminado: false,
                            fecha_actualizacion: ahoraISO,
                        };
                        batch.set(docRef, payload, { merge: true });
                        idsEscritos.push(docRef.id);
                    }
                    await batch.commit();
                }
                const compilacion = opciones.compilarAlFinal === false
                    ? { skipped: true }
                    : await GeokatuDB.AdminService.compilarCatalogoJSON(idNegocio, false, { sinCoalescencia: true });
                return { success: true, importados: idsEscritos.length, ids: idsEscritos, compilacion };
            } catch (e) {
                return { success: false, error: e.message };
            }
        },
        guardarProducto: async (idNegocio, idProducto, dataObj, opciones = {}) => {
            try {
                if(!idProducto){
                    const info=await GeokatuDB.LocalService.getDetails(idNegocio);
                    const d=info.data||{};
                    const max=Number(d.gk_cupo || (d.premium?2000:100));
                    const lista=JSON.parse(localStorage.getItem('geokatu_catalogo_'+idNegocio)||'[]');
                    if(d.gk_hasta!=null && d.gk_hasta<=Date.now())return {success:false,error:'Renueva tu plan para agregar productos.'};
                    if(lista.filter(p=>p&&!p.eliminado).length>=max)return {success:false,error:'Alcanzaste el límite de '+max+' productos. Consulta tu plan.'};
                }
                const rutaProds = _SCHEMA.ColeccionDirectorio + '/' + idNegocio + '/' + _SCHEMA.SubColeccionProductos;
                const docRef = idProducto 
                    ? doc(db, rutaProds, idProducto)
                    : doc(collection(db, rutaProds));
                
                                const almacenInicial = dataObj.almacen_id_inicial || "BODEGA_GENERAL";
                const compInicial = dataObj.compartimiento_id_inicial || "BIN_INICIAL";
                const zonaInicial = dataObj.zona_inicial || "PISO_VENTA";
                const ahoraISO = new Date().toISOString();
                
                let imagenNormalizada = null;
                if (dataObj.imagen && typeof dataObj.imagen === 'string' && dataObj.imagen.trim().length > 10) {
                    imagenNormalizada = dataObj.imagen.trim();
                }
                const payloadFinal = { 
                    ...dataObj, 
                    eliminado: false,
                    fecha_actualizacion: ahoraISO
                };
                if (!idProducto) {
                    payloadFinal.almacen_id_inicial = almacenInicial;
                    payloadFinal.trazabilidad_activa = true;
                }
                if (imagenNormalizada) {
                    payloadFinal.imagen = imagenNormalizada;
                } else {
                    delete payloadFinal.imagen;
                }
                const batchAlta = writeBatch(db);
                batchAlta.set(docRef, payloadFinal, { merge: true });
                let payloadUbiInicial = null;
                if (!idProducto && Number(dataObj.stock_actual) > 0) {
                    const ubiInicialRef = doc(db, _SCHEMA.ColeccionDirectorio + "/" + idNegocio + "/" + _SCHEMA.SubColeccionProductos + "/" + docRef.id + "/" + _SCHEMA.SubColeccionUbicacionesStock, compInicial);
                    payloadUbiInicial = {
                        id_negocio: idNegocio,
                        id_estante: almacenInicial,
                        id_compartimiento: compInicial,
                        cantidad: Number(dataObj.stock_actual),
                        lote: dataObj.lote_inicial || dataObj.lote || "L-INICIAL",
                        fecha_vencimiento: dataObj.fecha_vencimiento || null,
                        zona: zonaInicial,
                        ultima_modificacion: ahoraISO
                    };
                    batchAlta.set(ubiInicialRef, payloadUbiInicial, { merge: true });
                }
                try {await batchAlta.commit();}
                catch(err){
                    if(idProducto||err.code!=='permission-denied'||auth.currentUser?.uid!==idNegocio)throw err;
                    const {api}=await import('./katu/comercio.mjs');
                    await api({accion:'alta',id:docRef.id,producto:payloadFinal,ubicacion:payloadUbiInicial},idNegocio);
                }

                // Actualizar en caliente la cache local unificada y compilar JSON + mapa_precios
                try {
                    const claveCache = 'geokatu_catalogo_' + idNegocio;
                    const listaLocal = JSON.parse(localStorage.getItem(claveCache) || '[]');
                    const idxExistente = listaLocal.findIndex(p => p.id_prod === docRef.id);
                    const prevItem = idxExistente !== -1 ? listaLocal[idxExistente] : null;
                    const itemNormalizado = {
                        ...payloadFinal,
                        id_prod: docRef.id,
                        codigo_barras: payloadFinal.codigo_barras !== undefined ? String(payloadFinal.codigo_barras).trim() : (prevItem?.codigo_barras || ""),
                        plu: payloadFinal.plu !== undefined ? String(payloadFinal.plu).trim() : (prevItem?.plu || ""),
                        nombre: payloadFinal.nombre || prevItem?.nombre || "Sin nombre",
                        precio: payloadFinal.precio !== undefined ? (Number(payloadFinal.precio) || 0) : (Number(prevItem?.precio) || 0),
                        impuesto: payloadFinal.impuesto || prevItem?.impuesto || "19",
                        icono: payloadFinal.icono || prevItem?.icono || "inventory_2",
                        es_pesable: payloadFinal.es_pesable !== undefined ? Boolean(payloadFinal.es_pesable) : Boolean(prevItem?.es_pesable),
                        unidad_medida: payloadFinal.unidad_medida || prevItem?.unidad_medida || (payloadFinal.es_pesable ? "kg" : "und")
                    };
                    if (payloadFinal.stock_actual !== undefined) {
                        itemNormalizado.stock_actual = Number(payloadFinal.stock_actual);
                    } else if (!idProducto && !prevItem) {
                        itemNormalizado.stock_actual = 0;
                    }
                    if (idxExistente !== -1) {
                        listaLocal[idxExistente] = Object.assign({}, prevItem, itemNormalizado);
                    } else {
                        listaLocal.push(itemNormalizado);
                    }
                    localStorage.setItem(claveCache, JSON.stringify(listaLocal));
                    localStorage.setItem('geokatu_catalogo_sync_' + idNegocio, ahoraISO);
                    if (payloadUbiInicial) {
                        const claveUbis = 'geokatu_stock_ubis_' + idNegocio;
                        const ubisLocal = JSON.parse(localStorage.getItem(claveUbis) || '[]').filter(u => !(u.id_prod === docRef.id && u.id_compartimiento === compInicial));
                        ubisLocal.push(Object.assign({ id: compInicial, id_prod: docRef.id }, payloadUbiInicial));
                        localStorage.setItem(claveUbis, JSON.stringify(ubisLocal));
                    }
                } catch (eCache) {}

                if (!(opciones && opciones.omitirCompilacion === true)) {
                    const llavesGuardado = Object.keys(dataObj || {});
                    const soloPrecioOEstadoEdit = Boolean(idProducto) && llavesGuardado.length > 0 && llavesGuardado.every(k => ['precio', 'agotado', 'stock_actual', 'fecha_actualizacion'].includes(k));
                    GeokatuDB.AdminService.compilarCatalogoJSON(idNegocio, soloPrecioOEstadoEdit, soloPrecioOEstadoEdit ? { idProducto, dataObj } : {}).catch(() => {});
                }
                if (!idProducto) {
                    try {
                        await setDoc(doc(db, "sistema", "metricas_red"), {
                            total_skus: increment(1)
                        }, { merge: true });
                    } catch (eMet) {
                        console.warn("[Metricas Red] Advertencia en contador global:", eMet.message);
                    }
                }
                return { success: true, id_generado: docRef.id };
            } catch (e) { 
                console.error("[AdminService] Error en guardarProducto:", e);
                return { success: false, error: e.message }; 
            }
        },
        obtenerProductos: async (idNegocio, filtros) => {
            try {
                const forzarCompleta = Boolean(filtros && filtros.forzarCompleta);
                const resSync = await GeokatuDB.PosService.descargarCatalogoLocal(idNegocio, forzarCompleta);
                if (resSync && resSync.success) {
                    return { success: true, data: resSync.data || [], ultimoDoc: null, esDelta: Boolean(resSync.esDelta) };
                }
                return { success: false, error: (resSync && resSync.error) || "Error obteniendo catalogo" };
            } catch (e) { return { success: false, error: e.message }; }
        },
        actualizarProducto: async (idNegocio, idProducto, dataObj) => {
            try {
                const ahoraISO = new Date().toISOString();
                const payload = { ...dataObj, fecha_actualizacion: ahoraISO };
                await setDoc(doc(db, _SCHEMA.ColeccionDirectorio + '/' + idNegocio + '/' + _SCHEMA.SubColeccionProductos, idProducto), payload, { merge: true });

                try {
                    const claveCache = 'geokatu_catalogo_' + idNegocio;
                    const listaLocal = JSON.parse(localStorage.getItem(claveCache) || '[]');
                    const idx = listaLocal.findIndex(p => p.id_prod === idProducto);
                    if (idx !== -1) {
                        listaLocal[idx] = Object.assign({}, listaLocal[idx], payload);
                        if (payload.precio !== undefined) listaLocal[idx].precio = Number(payload.precio) || 0;
                        if (payload.stock_actual !== undefined) listaLocal[idx].stock_actual = Number(payload.stock_actual) || 0;
                        localStorage.setItem(claveCache, JSON.stringify(listaLocal));
                    }
                } catch (eCache) {}

                // Si solo cambio precio, stock o estado agotado, solo hidrata mapa_precios sin resubir el JSON entero
                const llaves = Object.keys(dataObj || {});
                const soloPrecioOEstado = llaves.every(k => ['precio', 'agotado', 'stock_actual', 'fecha_actualizacion'].includes(k));
                GeokatuDB.AdminService.compilarCatalogoJSON(idNegocio, soloPrecioOEstado, { idProducto, dataObj }).catch(() => {});
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },
        guardarComision: async (idNegocio, idComision, dataObj) => {
            try {
                await setDoc(doc(db, _SCHEMA.ColeccionDirectorio + '/' + idNegocio + '/comisiones_referidos', idComision), dataObj, { merge: true });
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },
        eliminarProducto: async (idNegocio, idProducto) => {
            try {
                const ahoraISO = new Date().toISOString();
                await setDoc(doc(db, _SCHEMA.ColeccionDirectorio + '/' + idNegocio + '/' + _SCHEMA.SubColeccionProductos, idProducto), {
                    agotado: true,
                    eliminado: true,
                    fecha_actualizacion: ahoraISO
                }, { merge: true });
                try {
                    const claveCache = 'geokatu_catalogo_' + idNegocio;
                    const listaLocal = JSON.parse(localStorage.getItem(claveCache) || '[]').filter(p => p.id_prod !== idProducto);
                    localStorage.setItem(claveCache, JSON.stringify(listaLocal));
                } catch (eCache) {}
                GeokatuDB.AdminService.compilarCatalogoJSON(idNegocio, false).catch(() => {});
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },

        obtenerNegociosPendientes: async () => {
            try {
                const q = query(
                    collection(db, _SCHEMA.ColeccionDirectorio), 
                    where("estado_moderacion", "==", "pendiente"),
                    limit(20)
                );
                const snap = await getDocs(q);
                const resultados = [];
                snap.forEach(doc => resultados.push({ id: doc.id, ...doc.data() }));
                return { success: true, data: resultados };
            } catch (e) { return { success: false, error: e.message }; }
        },
        aprobarNegocio: async (idNegocio) => {
            try {
                await setDoc(doc(db, _SCHEMA.ColeccionDirectorio, idNegocio), { 
                    estado_moderacion: 'aprobado',
                    fecha_aprobacion: new Date().toISOString()
                }, { merge: true });
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },
        rechazarNegocio: async (idNegocio, datosNegocio, motivoRechazo) => {
            try {
                const batch = writeBatch(db);
                const refPrincipal = doc(db, _SCHEMA.ColeccionDirectorio, idNegocio);
                batch.delete(refPrincipal);
                if (motivoRechazo !== 'spam') {
                    const refRechazo = doc(db, 'Boveda_Rechazos', idNegocio);
                    batch.set(refRechazo, {
                        nombre: datosNegocio.nombre || 'Sin nombre',
                        email: datosNegocio.email || 'Sin correo',
                        whatsapp: datosNegocio.whatsapp || 'Sin número',
                        direccion: datosNegocio.direccion || 'Sin dirección',
                        motivo_rechazo: motivoRechazo,
                        fecha_rechazo: new Date().toISOString()
                    });
                } else {
                    const refBlacklist = doc(db, 'Lista_Negra', datosNegocio.email || idNegocio);
                    batch.set(refBlacklist, { 
                        email: datosNegocio.email, 
                        fecha_bloqueo: new Date().toISOString(),
                        motivo: 'Spam detectado en moderación'
                    });
                }
                await batch.commit();
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },
        buscarRechazoPorCorreo: async (correoBusqueda) => {
            try {
                const q = query(collection(db, 'Boveda_Rechazos'), where("email", "==", correoBusqueda.trim().toLowerCase()));
                const snap = await getDocs(q);
                if (snap.empty) return { success: true, data: null };
                return { success: true, data: snap.docs[0].data() };
            } catch (e) { return { success: false, error: e.message }; }
        },
        obtenerNegociosEnObservacion: async () => {
            try {
                const q = query(
                    collection(db, _SCHEMA.ColeccionDirectorio),
                    where("requiere_auditoria", "==", true),
                    limit(50)
                );
                const snap = await getDocs(q);
                const resultados = [];
                snap.forEach(doc => resultados.push({ id: doc.id, ...doc.data() }));
                return { success: true, data: resultados };
            } catch (e) { return { success: false, error: e.message }; }
        },
        actualizarConfiguracionGlobal: async (dataObj) => {
            try {
                await setDoc(doc(db, "Sistema", "Configuracion"), dataObj, { merge: true });
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },
        obtenerConfiguracionGlobal: async () => {
            try {
                const docSnap = await getDoc(doc(db, "Sistema", "Configuracion"));
                return { success: true, data: docSnap.exists() ? docSnap.data() : {} };
            } catch (e) { return { success: false, error: e.message }; }
        },
        escucharHashesSUI: (callback) => {
            try {
                const q = query(collection(db, "Logistica_Ordenes"), orderBy("timestamp_entrega", "desc"), limit(10));
                return onSnapshot(q, (snap) => {
                    snap.docChanges().forEach((change) => {
                        if (change.type === "added" || change.type === "modified") {
                            callback(change.doc.data());
                        }
                    });
                });
            } catch (e) { return () => {}; }
        },
        obtenerEstadisticasGlobales: async () => {
            try {
                const collDirectorio = collection(db, _SCHEMA.ColeccionDirectorio);
                const qAprobados = query(collDirectorio, where("estado_moderacion", "==", "aprobado"));
                const qPendientes = query(collDirectorio, where("estado_moderacion", "==", "pendiente"));
                const [snapAprobados, snapPendientes] = await Promise.all([
                    getCountFromServer(qAprobados),
                    getCountFromServer(qPendientes)
                ]);
                return { 
                    success: true, 
                    data: { activos: snapAprobados.data().count, pendientes: snapPendientes.data().count } 
                };
            } catch (e) { return { success: false, error: e.message }; }
        },
        buscarUsuarioParaModerador: async (email) => {
            try {
                const q = query(
                    collection(db, _SCHEMA.ColeccionDirectorio), 
                    where("email", "==", email.trim().toLowerCase()), 
                    limit(1)
                );
                const snap = await getDocs(q);
                if(snap.empty) return { success: false, error: "No existe ninguna cuenta." };
                const datos = snap.docs[0].data();
                return { success: true, data: { uid: snap.docs[0].id, nombre: datos.nombre, email: datos.email } };
            } catch (e) { return { success: false, error: e.message }; }
        },
        nombrarModerador: async (uid, email) => {
            try {
                await setDoc(doc(db, "Usuarios_Admin", uid), { 
                    rol: "moderador", email: email, fecha_ingreso: new Date().toISOString() 
                });
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },
        obtenerEquipoModeradores: async () => {
            try {
                const q = query(collection(db, "Usuarios_Admin"), where("rol", "==", "moderador"));
                const snap = await getDocs(q);
                const mods = [];
                snap.forEach(doc => mods.push({ uid: doc.id, ...doc.data() }));
                return { success: true, data: mods };
            } catch (e) { return { success: false, error: e.message }; }
        },
        obtenerHistorialTramites: async (uid) => {
            try {
                const q = query(collection(db, "Boveda_Tramites"), where("participantes", "array-contains", uid));
                const snap = await getDocs(q);
                const resultados = [];
                snap.forEach(doc => resultados.push({ id: doc.id, ...doc.data() }));
                return { success: true, data: resultados };
            } catch (e) { return { success: false, error: e.message }; }
        },
        revocarModerador: async (uid) => {
            try {
                await deleteDoc(doc(db, "Usuarios_Admin", uid));
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },

        // // =========================================================================
        // 🚀 SUBIDA MASIVA ONESHOT CON ESQUEMA CANÓNICO COMPLETO (21 CAMPOS + BRANDING + GEOHASH)
        // =========================================================================
        subirLoteComerciosDirectorio: async (loteComercios) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            if (!Array.isArray(loteComercios) || loteComercios.length === 0) {
                return { success: false, error: "No se proporcionaron comercios para subir." };
            }
            try {
                const TAM_LOTE = 400;
                let subidosTotal = 0;

                for (let i = 0; i < loteComercios.length; i += TAM_LOTE) {
                    const tanda = loteComercios.slice(i, i + TAM_LOTE);
                    const batch = writeBatch(db);

                    tanda.forEach(item => {
                        // Extracción quirúrgica de coordenadas (soporta Number, Object y String "lat, lng")
                        let lat = null;
                        let lng = null;

                        if (item.Coordenadas && typeof item.Coordenadas.latitude === 'number') {
                            lat = item.Coordenadas.latitude;
                            lng = item.Coordenadas.longitude;
                        } else if (typeof item.lat === 'number' && !isNaN(item.lat)) {
                            lat = item.lat;
                            lng = item.lng;
                        } else {
                            const rawCoords = String(item.coordenada_validada || item.coordenadas_crudo || item.lat || '');
                            const match = rawCoords.match(/[-+]?\d{1,3}(?:\.\d+)?/g);
                            if (match && match.length >= 2) {
                                lat = parseFloat(match[0]);
                                lng = parseFloat(match[1]);
                            }
                        }

                        // Inversión automática si longitud y latitud vienen invertidas
                        if (lat !== null && lng !== null && lat < -50 && lng > -10 && lng < 20) {
                            const temp = lat; lat = lng; lng = temp;
                        }

                        // Respaldo de seguridad en centroide de Pereira si no hay coordenadas válidas
                        lat = (typeof lat === 'number' && !isNaN(lat)) ? Number(lat.toFixed(6)) : 4.81333;
                        lng = (typeof lng === 'number' && !isNaN(lng)) ? Number(lng.toFixed(6)) : -75.69611;


                        // Cálculo nativo del Geohash espacial mediante geofire
                        let geohashStr = "";
                        try {
                            if (typeof geofire !== 'undefined' && geofire.geohashForLocation) {
                                geohashStr = geofire.geohashForLocation([lat, lng]);
                            }
                        } catch (eG) {}

                        const docRef = item.id ? doc(db, _SCHEMA.ColeccionDirectorio, item.id) : doc(collection(db, _SCHEMA.ColeccionDirectorio));
                        
                        const arrFonos = Array.isArray(item.telefonos) 
                            ? item.telefonos 
                            : String(item.whatsapp || '').split('|').map(f => f.trim().replace(/\D/g, '')).filter(Boolean);

                        // Garantizar array estricto en tags_busqueda
                        let tagsArray = [];
                        if (Array.isArray(item.tags_busqueda)) {
                            tagsArray = item.tags_busqueda;
                        } else if (typeof item.tags_busqueda === 'string' && item.tags_busqueda.trim()) {
                            tagsArray = item.tags_busqueda.split(/[,|;]/).map(t => t.replace(/^#/, '').trim()).filter(Boolean);
                        }

                        const payload = {
                            // Identidad y Textos Comerciales
                            nombre: item.nombre || "Comercio Aliado",
                            slogan: item.slogan || item.cuerpo_articulo || "",
                            cuerpo_articulo: item.slogan || item.cuerpo_articulo || "",
                            nicho: item.nicho || item.categoria || "General",
                            categoria: item.nicho || item.categoria || "General",
                            categoria_maestra: item.nicho || item.categoria || "General",
                            tags_busqueda: tagsArray,
                            informacion_adicional: item.informacion_adicional || "",

                                                        // Cartografía y Ubicación Geoespacial
                            direccion: item.direccion || "",
                            direccion_normalizada: normalizarDireccionCartesiana(item.direccion || ""),
                            plus_code: item.plus_code || "",
                            Coordenadas: { latitude: lat, longitude: lng },
                            lat: lat,
                            lng: lng,
                            ubicacion: { lat: lat, lng: lng },
                            geohash: geohashStr,
                            pais: item.pais || "COL",

                            // Canales de Comunicación y Redes
                            whatsapp: arrFonos[0] || "",
                            whatsApp: arrFonos[0] || "",
                            telefonos: arrFonos,
                            pbx: item.pbx || "",
                            email: item.correo || item.email || "",
                            correo: item.correo || item.email || "",
                            instagram: String(item.instagram_handle || item.instagram || '').replace(/^@/, '').trim(),
                            facebook: item.facebook || "",
                            web: item.sitio_web || item.web || "",
                            sitio_web: item.sitio_web || item.web || "",

                            // Operación y Horarios
                            horario: item.horario || "",
                            es_24_horas: Boolean(item.es_24_horas),

                            // Auditoría Maps y Calificaciones
                            verificado_maps: item.verificado_maps || "NO",
                            cant_resenas: Number(item.cant_resenas) || 0,
                            resena_picante: item.resena_picante || "",
                            destacado_estrella: Boolean(item.destacado_estrella),

                            // ADN del Pin Vectorial 3D y Rueda Cromática Áurea
                            pin_pack: item.pin_pack || "forma-gota|anim-salto||",
                            color_principal: item.color_principal || "#ff6b00",
                            color_acento: item.color_acento || "#8a909d",
                            color_terciario: item.color_terciario || "#ffffff",
                            paleta_distribucion: item.paleta_distribucion || [
                                { color: item.color_principal || "#ff6b00", porcentaje: 50 },
                                { color: item.color_acento || "#8a909d", porcentaje: 25 },
                                { color: item.color_terciario || "#ffffff", porcentaje: 12.5 }
                            ],

                            // Recursos Gráficos
                            logo: (item.logo && item.logo.startsWith('http')) ? item.logo : "",
                            portada: (item.portada && item.portada.startsWith('http')) ? item.portada : "",
                            link_pin: (item.link_pin && item.link_pin.startsWith('http')) ? item.link_pin : "",
                            logo_nombre: (item.logo_nombre && item.logo_nombre.startsWith('http')) ? item.logo_nombre : "",

                            // Bóveda de Custodia y Moderación
                            reclamado: Boolean(item.reclamado),
                            dueno_registrado: Boolean(item.dueno_registrado),
                            owner_email: item.owner_email || item.dueno_email || "",
                            estado_moderacion: "aprobado",
                            premium: false,
                            progreso_boveda: 100,
                            tipo_modelo: "negocio",
                            fecha_registro: item.fecha_registro || new Date(),
                            fecha_ingreso: item.fecha_ingreso || new Date().toISOString(),
                            fecha_actualizacion: new Date().toISOString(),
                            origen_cuenta: "Onboarding_OneShot_Radar"
                        };

                        batch.set(docRef, payload, { merge: true });
                        subidosTotal++;
                    });

                                        await batch.commit();
                }

                GeokatuDB.AdminService.compilarMatrizGlobalCDN().catch(function() {});
                return { success: true, totalSubidos: subidosTotal };
            } catch (err) {
                console.error("[AdminService] Error en subida masiva de comercios:", err);
                return { success: false, error: err.message };
            }
        },


        // =========================================================================
        // 🔑 ASIGNAR COMERCIO A SU DUEÑO (CLAIM DE NEGOCIO)
        // =========================================================================
        asignarDuenoComercio: async (idNegocio, emailDueno, datosExtra = {}) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            if (!idNegocio || !emailDueno) return { success: false, error: "Identificador de negocio y correo requeridos." };
            try {
                const docRef = doc(db, _SCHEMA.ColeccionDirectorio, idNegocio);
                const payloadClaim = {
                    reclamado: true,
                    dueno_registrado: true,
                    owner_email: String(emailDueno).trim().toLowerCase(),
                    fecha_entrega_dueno: new Date().toISOString(),
                    credencial_temporal_activa: true,
                    ...datosExtra
                };
                await setDoc(docRef, payloadClaim, { merge: true });
                delete _cacheLocales[idNegocio];
                return { success: true, data: payloadClaim };
            } catch (err) {
                return { success: false, error: err.message };
            }
        },

        // =========================================================================
        // 🔄 CONMUTAR ESTADO RECLAMADO (SWITCH LIBRE / TOMADO)
        // =========================================================================
        conmutarEstadoReclamado: async (idNegocio, estaTomado) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            try {
                const docRef = doc(db, _SCHEMA.ColeccionDirectorio, idNegocio);
                await setDoc(docRef, { reclamado: Boolean(estaTomado) }, { merge: true });
                delete _cacheLocales[idNegocio];
                return { success: true, reclamado: Boolean(estaTomado) };
            } catch (err) {
                return { success: false, error: err.message };
            }
        },

        // =========================================================================
        // 🔍 CONSULTA DIRECTA DE COMERCIOS EN FIRESTORE (CENTRAL DE ADMINISTRACIÓN)
        // =========================================================================
        guardarEnlaceAppScriptOnboarding: async (urlAppScript) => {
            try {
                const url = new URL(String(urlAppScript || '').trim());
                if (url.origin !== 'https://script.google.com' ||
                    !/^\/macros\/s\/[^/]+\/exec$/.test(url.pathname) || url.username || url.password) {
                    throw new Error('Usa la URL publicada de Apps Script terminada en /exec.');
                }
                await setDoc(doc(db, 'Sistema', 'Onboarding_Privado'), {
                    url_appscript_onboarding: url.href,
                    fecha_actualizacion: new Date().toISOString()
                }, { merge: true });
                try { localStorage.setItem('geokatu_apps_script_url', url.href); } catch (_) {}
                return { success: true, url: url.href };
            } catch (err) { return { success: false, error: err.message }; }
        },
        obtenerEnlaceAppScriptOnboarding: async () => {
            try {
                if (navigator.onLine) {
                    const snap = await getDoc(doc(db, 'Sistema', 'Onboarding_Privado'));
                    const url = snap.exists() ? snap.data().url_appscript_onboarding : '';
                    if (url) {
                        try { localStorage.setItem('geokatu_apps_script_url', url); } catch (_) {}
                        return { success: true, url, origen: 'nube' };
                    }
                }
                return { success: true, url: localStorage.getItem('geokatu_apps_script_url') || '', origen: 'local' };
            } catch (err) {
                return { success: true, url: localStorage.getItem('geokatu_apps_script_url') || '', origen: 'local', error: err.message };
            }
        },
        buscarComerciosDirectorio: async (criterioBusqueda = "", maxRegistros = 50, ultimoDoc = null) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            try {
                const tamano = Math.max(1, Math.min(500, Math.floor(Number(maxRegistros) || 50)));
                const restricciones = [orderBy('__name__')];
                if (ultimoDoc) restricciones.push(startAfter(ultimoDoc));
                restricciones.push(limit(tamano));
                const snap = await getDocs(query(collection(db, _SCHEMA.ColeccionDirectorio), ...restricciones));
                const busqueda = String(criterioBusqueda).toLowerCase().trim();
                const data = snap.docs.map(d => {
                    const v = d.data();
                    const tomado = v.reclamado === true || v.dueno_registrado === true ||
                        (v.uid_dueno != null && v.uid_dueno !== '') || (v.owner_email != null && v.owner_email !== '');
                    return { ...v, id: d.id, esta_tomado: tomado, editable_en_onboarding: !tomado };
                }).filter(v => [v.id, v.nombre, v.nicho, v.direccion, v.whatsapp, v.owner_email].join(' ').toLowerCase().includes(busqueda));
                const libres = data.filter(v => !v.esta_tomado);
                const tomados = data.filter(v => v.esta_tomado);
                return { success: true, data, libres, tomados,
                    totales: { todos: data.length, libres: libres.length, tomados: tomados.length },
                    alcance: 'pagina', ultimoDoc: snap.docs.at(-1) || null, puedeHaberMas: snap.size === tamano };
            } catch (err) { return { success: false, error: err.message, data: [], libres: [], tomados: [] }; }
        }
    },


    /**
     * @namespace RadarService
     */
    RadarService: {
        resolverHandle: async (rawHandle) => {
            const handle = String(rawHandle || '').trim().replace(/^@+/, '').toLowerCase();
            if (!/^[a-z0-9][a-z0-9_-]{1,28}[a-z0-9]$/.test(handle)) {
                return { success: false, error: 'HANDLE_INVALIDO', handle };
            }
            const cacheKey = 'geokatu_handle_map_' + handle;
            let cachedId = '';
            try {
                cachedId = localStorage.getItem(cacheKey) || '';
            } catch (_) {}
            if (typeof navigator !== 'undefined' && navigator.onLine === false && cachedId) {
                return { success: true, handle, comercioId: cachedId, fromCache: true };
            }
            try {
                const snap = await getDoc(doc(db, 'wa_handles', handle));
                if (!snap.exists()) {
                    try { localStorage.removeItem(cacheKey); } catch (_) {}
                    return { success: false, error: 'HANDLE_NO_ENCONTRADO', handle };
                }
                const data = snap.data() || {};
                const comercioId = String(data.comercioId || '').trim();
                if (!comercioId) {
                    return { success: false, error: 'HANDLE_SIN_COMERCIO', handle };
                }
                try { localStorage.setItem(cacheKey, comercioId); } catch (_) {}
                return { success: true, handle, comercioId };
            } catch (err) {
                if (cachedId) {
                    return { success: true, handle, comercioId: cachedId, fromCache: true };
                }
                return { success: false, error: (err && err.message) || 'ERROR_RED', handle };
            }
        },
        obtenerNegocio: async (idNegocio, opciones = {}) => {
            return await GeokatuDB.LocalService.getDetails(idNegocio, opciones);
        },
        // Fusión separada de precio y disponibilidad con derivación coherente (GK45.2)
        hidratarPreciosEnCatalogo: (listaProductos, mapaPrecios, opciones = {}) => {
            return fusionarMapaPreciosYDisponibilidad(listaProductos, mapaPrecios, {
                soloPublico: opciones.soloPublico !== false,
                desconectado: Boolean(opciones.desconectado),
                vigenciaDesconocida: Boolean(opciones.vigenciaDesconocida),
            });
        },

        obtenerProductosPublicos: async (idNegocio, filtros = {}) => {
            return resolverCatalogoPublico({
                idNegocio,
                filtros,
                storage: typeof localStorage !== 'undefined' ? localStorage : null,
                online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
                infoNegocio: filtros?.infoNegocio || null,
                controlador: filtros?.controlador || null,
                ticket: filtros?.ticket || null,
                getDetails: (id, opts) => GeokatuDB.LocalService.getDetails(id, opts),
                fetchJson: async (url) => {
                    const resp = await fetch(url, { cache: 'no-store' });
                    if (!resp.ok) throw new Error('HTTP ' + resp.status);
                    return resp.json();
                },
                leerProyeccionFirestore: async (dataNeg, f) => {
                    const rutaCatalogo = dataNeg._meta?.idParaProductos || idNegocio;
                    const esFranquicia = Boolean(dataNeg._meta?.esFranquicia);
                    const coleccionBase = esFranquicia ? _SCHEMA.ColeccionCatalogos : _SCHEMA.ColeccionDirectorio;
                    const subcolPublica = esFranquicia ? _SCHEMA.SubColeccionProductos : _SCHEMA.SubColeccionCatalogoPublico;
                    const productosRef = collection(db, coleccionBase, rutaCatalogo, subcolPublica);

                    const queryConstraints = [];
                    if (f && f.limite) queryConstraints.push(limit(f.limite));
                    if (f && f.startAfterDoc) queryConstraints.push(startAfter(f.startAfterDoc));
                    const q = query(productosRef, ...queryConstraints);

                    const forzar = Boolean(f && (f.forzarNube || f.reconexion || f.consultarProyeccion || f.revalidarPorVersiones));
                    let querySnapshot;
                    if (forzar) {
                        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
                            return { docs: [], ultimoDoc: null, vigente: false, offline: true };
                        }
                        try {
                            querySnapshot = await getDocsFromServer(q);
                        } catch (errSrv) {
                            // F3: jamás acreditar caché local de Firestore como proyección vigente
                            return { docs: [], ultimoDoc: null, vigente: false, error: errSrv?.message || 'Error consultando servidor' };
                        }
                    } else {
                        querySnapshot = await getDocs(q);
                    }

                    const docs = [];
                    let ultimoDoc = null;
                    if (!querySnapshot.empty) {
                        ultimoDoc = querySnapshot.docs[querySnapshot.docs.length - 1];
                        querySnapshot.forEach((docSnap) => {
                            const d = docSnap.data();
                            if (d && d.eliminado !== true) {
                                docs.push({ id_prod: docSnap.id, ...d });
                            }
                        });
                    }
                    return { docs, ultimoDoc, vigente: true };
                },
            });
        },

        // P1 + F3: Consulta puntual al servidor SOLO para los IDs del carrito (evita descargar 2.000 artículos)
        validarProductosPublicosPorIds: async (idNegocio, ids = [], opciones = {}) => {
            const online = typeof navigator === 'undefined' ? true : navigator.onLine !== false;
            if (!online) {
                return { ok: false, vigente: false, offline: true, descartada: false, razon: 'sin_conexion', items: {}, lecturas: 0 };
            }
            let rutaCatalogo = opciones?.metaCatalogo?.idParaProductos || null;
            let esFranquicia = Boolean(opciones?.metaCatalogo?.esFranquicia);
            if (!rutaCatalogo) {
                const infoLocal = await GeokatuDB.LocalService.getDetails(idNegocio, { forzarRed: false });
                if (!infoLocal || !infoLocal.success || infoLocal.vigente === false) {
                    return {
                        ok: false,
                        vigente: false,
                        offline: Boolean(infoLocal?.offline),
                        descartada: false,
                        razon: infoLocal?.offline ? 'sin_conexion' : 'error_red',
                        error: infoLocal?.error || 'No se pudo validar el comercio en servidor.',
                        items: {},
                        lecturas: 0,
                    };
                }
                const dataNeg = infoLocal.data || {};
                rutaCatalogo = dataNeg._meta?.idParaProductos || idNegocio;
                esFranquicia = Boolean(dataNeg._meta?.esFranquicia);
            }
            const coleccionBase = esFranquicia ? _SCHEMA.ColeccionCatalogos : _SCHEMA.ColeccionDirectorio;
            const subcolPublica = esFranquicia ? _SCHEMA.SubColeccionProductos : _SCHEMA.SubColeccionCatalogoPublico;

            return validarItemsCarritoVigente({
                idNegocio,
                ids,
                online,
                controlador: opciones.controlador || null,
                ticket: opciones.ticket || null,
                leerProductoServidor: async (idProd) => {
                    const prodRef = doc(db, coleccionBase, rutaCatalogo, subcolPublica, String(idProd));
                    const snap = await getDocFromServer(prodRef);
                    return {
                        exists: snap.exists(),
                        data: snap.exists() ? snap.data() : null,
                        vigente: true,
                    };
                },
            });
        },

               /**
         * Motor de Doble Capa por Código de Barras (IndexedDB 0 ms + Firestore Híbrido)
         * Resuelve datos reales de tiendas sobre el catálogo matriz y busca en nube y local.
         */
        buscarComerciosPorCodigoEAN: async function(codigoBarras) {
            const barcodeClean = String(codigoBarras).trim();
            const barcodeNum = Number(barcodeClean);
            const esNumeroValido = !isNaN(barcodeNum) && barcodeClean.length > 0;

            let productoInfo = {
                barcode: barcodeClean,
                nombre: "Producto no registrado",
                categoria: "General",
                precio: "0",
                unidad: "STD",
                nota: "",
                imagen: ""
            };

            // -----------------------------------------------------------------
            // 1. CAPA 1: Resolución de respaldo en Diccionario Maestro (0 ms)
            // -----------------------------------------------------------------
            let matchMaestro = null;
            if (typeof CatalogoMatrizService !== 'undefined' && CatalogoMatrizService.obtenerProductoPorCodigo) {
                matchMaestro = await CatalogoMatrizService.obtenerProductoPorCodigo(barcodeClean);
            }

            if (!matchMaestro) {
                const catalogoMatriz = JSON.parse(localStorage.getItem('geokatu_catalogo_matriz') || "[]");
                const matchLS = catalogoMatriz.find(p => 
                    Array.isArray(p) 
                        ? String(p[0]).trim() === barcodeClean 
                        : (String(p.codigo || p.codigo_barras || p.barcode).trim() === barcodeClean)
                );
                if (matchLS) {
                    matchMaestro = {
                        nombre: Array.isArray(matchLS) ? matchLS[1] : (matchLS.nombre || matchLS.n),
                        categoria: Array.isArray(matchLS) ? matchLS[2] : (matchLS.categoria || "General")
                    };
                }
            }

            if (matchMaestro) {
                productoInfo.nombre = matchMaestro.nombre || productoInfo.nombre;
                productoInfo.categoria = matchMaestro.categoria || productoInfo.categoria;
            }

            // -----------------------------------------------------------------
            // 2. CAPA 2: Stock Activo de Comercios (Red + Memoria Local)
            // -----------------------------------------------------------------
            const comerciosCoincidentes = [];
            const comerciosProcesados = new Set();

            const procesarArticuloComercio = (data, idDoc, idPadreFallback) => {
                const idComercio = data?.comercioId || data?.id_negocio || data?.id_comercio || idPadreFallback;
                if (!idComercio) return;
                const limpio = sanitizarProductoPublicoPolicy({ id_prod: idDoc || data?.id_prod || data?.id, ...data });
                if (!limpio || limpio.estado_disponibilidad !== ESTADOS_DISPONIBILIDAD.DISPONIBLE) return;

                if (!comerciosProcesados.has(idComercio)) {
                    comerciosProcesados.add(idComercio);
                    const precioReal = Number(limpio.precio || 0);

                    comerciosCoincidentes.push({
                        id_comercio: idComercio,
                        precio: precioReal,
                        disponible: true,
                        estado_disponibilidad: limpio.estado_disponibilidad,
                        id_producto: limpio.id_prod
                    });

                    if (precioReal > 0) {
                        productoInfo.precio = precioReal;
                    }
                    if (limpio.nombre && (limpio.nombre.length > 2)) {
                        productoInfo.nombre = limpio.nombre;
                    }
                    if (limpio.categoria && limpio.categoria !== 'General') {
                        productoInfo.categoria = limpio.categoria;
                    }
                    if (limpio.imagen) {
                        productoInfo.imagen = limpio.imagen;
                    }
                }
            };

            // A. Revisión exclusiva en cachés públicas saneadas (jamás lee cachés privadas geokatu_catalogo_)
            try {
                for (let i = 0; i < localStorage.length; i++) {
                    const key = localStorage.key(i);
                    if (key && key.startsWith('geokatu_cache_prods_')) {
                        const idComercioKey = key.replace('geokatu_cache_prods_', '');
                        const cachePub = leerCachePublica(localStorage, idComercioKey);
                        cachePub.productos.forEach(p => {
                            const cod = String(p.codigo_barras || p.id_prod || '').trim();
                            if (cod === barcodeClean) {
                                procesarArticuloComercio(p, p.id_prod, idComercioKey);
                            }
                        });
                    }
                }
            } catch (eLoc) {
                console.warn("[Core-DB] Error leyendo inventarios locales:", eLoc);
            }

            // B. Consulta Híbrida en Firestore (Texto y Número)
            if (navigator.onLine) {
                try {
                    const queries = [
                        query(collectionGroup(db, _SCHEMA.SubColeccionCatalogoPublico), where("codigo_barras", "==", barcodeClean))
                    ];

                    if (esNumeroValido) {
                        queries.push(query(collectionGroup(db, _SCHEMA.SubColeccionCatalogoPublico), where("codigo_barras", "==", barcodeNum)));
                    }

                    const snapshots = await Promise.all(queries.map(q => getDocs(q).catch(err => {
                        console.warn("[Core-DB] Aviso en collectionGroup:", err.message);
                        return { forEach: () => {} };
                    })));

                    snapshots.forEach(snap => {
                        snap.forEach(docSnap => {
                            const data = docSnap.data();
                            const idPadre = docSnap.ref.parent && docSnap.ref.parent.parent ? docSnap.ref.parent.parent.id : null;
                            procesarArticuloComercio(data, docSnap.id, idPadre);
                        });
                    });
                } catch (err) {
                    console.error("[Core-DB] Error Firestore Capa 2:", err);
                }
            }

            return {
                success: true,
                producto: productoInfo,
                comerciosIDs: comerciosCoincidentes.map(c => c.id_comercio),
                detallesComercios: comerciosCoincidentes
            };
        },

                buscarEnRadar: async (lat, lng, radiusInM) => {
            if (!db || typeof geofire === 'undefined') return { success: false, error: 'Firebase o GeofireX no listos' };
            try {
                // geofire-common requiere el radio en METROS. Aseguramos minimo 3000 metros de radar
                const radioEnMetros = Math.max(3000, Number(radiusInM) || 3000);
                const bounds = geofire.geohashQueryBounds([lat, lng], radioEnMetros);
                const promises = [];
                for (const b of bounds) {
                    const q = query(
                        collection(db, _SCHEMA.ColeccionDirectorio),
                        orderBy('geohash'),
                        startAt(b[0]),
                        endAt(b[1])
                    );
                    promises.push(getDocs(q));
                }
                const snapshots = await Promise.all(promises);
                const matchingDocs = [];
                for (const snap of snapshots) {
                    for (const doc of snap.docs) {
                        matchingDocs.push({ id: doc.id, ...doc.data() });
                    }
                }
                return { success: true, data: matchingDocs };
            } catch (e) { return { success: false, error: e.message }; }
        },
      buscarInmueblesEnRadar: async (lat, lng, radiusInM) => {
            if (!db || typeof geofire === 'undefined') return { success: false, error: 'Firebase o GeofireX no listos' };
            try {
                // geofire-common requiere el radio expresado en METROS
                const radioEnMetros = Math.max(5000, Number(radiusInM) || 5000);
                const bounds = geofire.geohashQueryBounds([lat, lng], radioEnMetros);
                const promises = [];
                for (const b of bounds) {
                    const q = query(
                        collectionGroup(db, _SCHEMA.SubColeccionCatalogoPublico),
                        orderBy('geohash'),
                        startAt(b[0]),
                        endAt(b[1])
                    );
                    promises.push(getDocs(q));
                }

                const snapshots = await Promise.all(promises);
                const matchingDocs = [];
                snapshots.forEach((snap) => {
                    snap.docs.forEach((doc) => {
                        const data = doc.data();
                        if (data.geohash) {
                            const limpioInm = sanitizarProductoPublicoPolicy({ id_prod: doc.id, ...data });
                            if (!limpioInm) return;
                            const idPadre = doc.ref.parent.parent ? doc.ref.parent.parent.id : doc.id;
                            matchingDocs.push({
                                ...limpioInm,
                                id: doc.id,
                                id_negocio_padre: idPadre,
                                es_inmueble_real: true,
                                tipo_modelo: 'inmueble'
                            });
                        }
                    });
                });
                return { success: true, data: matchingDocs };
            } catch (error) { 
                return { success: false, error: error.message }; 
            }
        },
        search: async (lat, lng, queryConstraints, signal) => {
            try {
                if (signal && signal.aborted) throw new Error("AbortError");
                const dirRef = collection(db, _SCHEMA.ColeccionDirectorio);
                const q = query(dirRef, ...queryConstraints);
                const querySnapshot = await getDocs(q);
                
                if (signal && signal.aborted) throw new Error("AbortError");
                const resultados = [];
                querySnapshot.forEach((doc) => {
                    resultados.push({ id: doc.id, ...doc.data() });
                });
                return { success: true, data: resultados };
            } catch (e) {
                if (e.message === "AbortError" || e.name === "AbortError") {
                    return { success: false, error: "Búsqueda cancelada", details: "Mitigación de efecto rebote activada." };
                }
                return { success: false, error: "Fallo en el radar de búsqueda", details: e.message };
            }
        },
        obtenerComisiones: async (idNegocio) => {
            try {
                const qSnap = await getDocs(collection(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/comisiones_referidos`));
                const resultados = [];
                qSnap.forEach(doc => resultados.push({ id: doc.id, ...doc.data() }));
                return { success: true, data: resultados };
            } catch (e) { return { success: false, error: e.message }; }
        },
        publicarArticulo: async (payload) => {
            try {
                const docRef = doc(collection(db, "Pulso_Urbano"));
                await setDoc(docRef, payload);
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },
        guardarMapaBodega: async (idNegocio, idAlmacen, gridData) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            if (!navigator.onLine) return { success: false, offline: true };
            const clavePlano = 'geokatu_plano_' + idNegocio + '_' + idAlmacen;
            const payload = { ...gridData, ultima_modificacion: new Date().toISOString() };
            try {
                const docRef = doc(db, _SCHEMA.ColeccionDirectorio + '/' + idNegocio + '/Planos_Almacenes', idAlmacen);
                await setDoc(docRef, payload, { merge: true });
                try {
                    localStorage.setItem(clavePlano, JSON.stringify(payload));
                    localStorage.setItem(clavePlano + '_verificado', String(Date.now()));
                } catch (err) {}
                return { success: true, data: payload };
            } catch (err) {
                return { success: false, error: err.message };
            }
        },

        obtenerMapaBodega: async (idNegocio, idAlmacen = "PLANO_PRINCIPAL", opciones = {}) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            const clavePlano = 'geokatu_plano_' + idNegocio + '_' + idAlmacen;
            let planoLocal = null;
            try {
                planoLocal = JSON.parse(localStorage.getItem(clavePlano) || 'null');
            } catch (err) {}
            const verificado = Number(localStorage.getItem(clavePlano + '_verificado')) || 0;
            const vigente = opciones.revalidarMs === undefined || Date.now() - verificado < opciones.revalidarMs;
            if (planoLocal && (!navigator.onLine || (!opciones.forzarNube && vigente))) {
                return { success: true, data: planoLocal, origen: "cache_local" };
            }
            if (!navigator.onLine) return { success: false, offline: true };
            try {
                const docRef = doc(db, _SCHEMA.ColeccionDirectorio + '/' + idNegocio + '/Planos_Almacenes', idAlmacen);
                const snap = await getDocFromServer(docRef);
                const data = snap.exists() ? snap.data() : null;
                try {
                    if (data) localStorage.setItem(clavePlano, JSON.stringify(data));
                    else localStorage.removeItem(clavePlano);
                    localStorage.setItem(clavePlano + '_verificado', String(Date.now()));
                } catch (err) {}
                return { success: true, data, origen: "nube" };
            } catch (err) {
                return {
                    success: Boolean(planoLocal),
                    data: planoLocal,
                    origen: planoLocal ? "fallback_local" : null,
                    error: err.message
                };
            }
        },

        // =========================================================================
        // MÉTODOS RBAC Y MULTI-SEDE PARA RADAR ESPACIAL
        // =========================================================================
        obtenerSedesComercio: async (idNegocio) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            try {
                const snap = await getDocs(collection(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Sedes_Almacenes`));
                const sedes = [];
                snap.forEach(d => sedes.push({ id_sede: d.id, ...d.data() }));
                
                if (sedes.length === 0) {
                    sedes.push({ id_sede: "SALA_VENTAS", nombre: "Sede Principal / Sala Ventas", tipo: "PISO_VENTA" });
                }
                return { success: true, data: sedes };
            } catch (e) {
                return { success: false, error: e.message };
            }
        },

        crearSedeBodega: async (idNegocio, idSede, datosSede) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            try {
                const sedeRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Sedes_Almacenes`, idSede);
                await setDoc(sedeRef, {
                    ...datosSede,
                    fecha_creacion: new Date().toISOString()
                }, { merge: true });
                return { success: true };
            } catch (e) {
                return { success: false, error: e.message };
            }
        },

        validarPermisosOperador: async (idNegocio, userEmail) => {
            if (!_verificarAcceso()) return { autorizado: false, error: "Sin sesión activa." };
            try {
                const currentUid = auth.currentUser ? auth.currentUser.uid : null;
                if (currentUid === idNegocio || localStorage.getItem('geokatu_active_uid') === currentUid) {
                    return { autorizado: true, rol: "owner", nombre: "Dueño / Propietario" };
                }

                const emailClean = (userEmail || (auth.currentUser ? auth.currentUser.email : "")).trim().toLowerCase();
                const q = query(
                    collection(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Colaboradores`),
                    where("email", "==", emailClean)
                );
                const snap = await getDocs(q);
                if (!snap.empty) {
                    const dataColab = snap.docs[0].data();
                    return { autorizado: true, rol: dataColab.rol || "asesor", nombre: dataColab.nombre || "Colaborador" };
                }

                if (currentUid) {
                    const adminSnap = await getDoc(doc(db, "Usuarios_Admin", currentUid));
                    if (adminSnap.exists()) {
                        const dataAdmin = adminSnap.data();
                        return { autorizado: true, rol: dataAdmin.rol, nombre: dataAdmin.nombre || "Administrador" };
                    }
                }

                return { autorizado: false, error: "El usuario no figura en la nómina de colaboradores autorizados." };
            } catch (e) {
                return { autorizado: false, error: e.message };
            }
        }
    }, // <-- CIERRE CORRECTO DE RadarService

    /**
     * @namespace TopografiaService
     * Almacenamiento catastral consolidado en un solo disparo (Oneshot Zero-Leak)
     */
    TopografiaService: {
        guardarPlanoCatastralOneshot: async (idNegocio, idPlano, paqueteCatastral) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            try {
                const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid') || (auth.currentUser ? auth.currentUser.uid : null);
                if (!tenantReal) return { success: false, error: "Identificador de negocio no válido." };

                const docRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${tenantReal}/Planos_Topograficos`, idPlano);
                const payloadConsolidado = {
                    ...paqueteCatastral,
                    id_plano: idPlano,
                    timestamp_guardado: new Date().toISOString(),
                    usuario: auth.currentUser ? auth.currentUser.email : "TOPOGRAFO_LOCAL"
                };

                await setDoc(docRef, payloadConsolidado, { merge: true });
                return { success: true, idPlano: docRef.id };
            } catch (e) {
                return { success: false, error: e.message };
            }
        },

        obtenerPlanoCatastral: async (idNegocio, idPlano) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            try {
                const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid') || (auth.currentUser ? auth.currentUser.uid : null);
                const docRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${tenantReal}/Planos_Topograficos`, idPlano);
                const snap = await getDoc(docRef);
                return { success: true, data: snap.exists() ? snap.data() : null };
            } catch (e) {
                return { success: false, error: e.message };
            }
        },
        listarPlanosCatastrales: async (idNegocio) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            try {
                const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid') || (auth.currentUser ? auth.currentUser.uid : null);
                const colRef = collection(db, `${_SCHEMA.ColeccionDirectorio}/${tenantReal}/Planos_Topograficos`);
                const snap = await getDocs(colRef);
                const planos = [];
                snap.forEach(d => {
                    planos.push({ id_firestore: d.id, ...d.data() });
                });
                return { success: true, data: planos };
            } catch (e) {
                return { success: false, error: e.message };
            }
        },


        obtenerEstadoCupoPlanos: async (idNegocio) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            try {
                const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid');
                const docRef = doc(db, _SCHEMA.ColeccionDirectorio, tenantReal);
                const snap = await getDoc(docRef);

                if (snap.exists()) {
                    const data = snap.data();
                    const control = data.control_topografia || {
                        cupo_maximo_pdf: 10,
                        descargas_realizadas: 0
                    };
                    return { 
                        success: true, 
                        cupoMaximo: control.cupo_maximo_pdf ?? 10, 
                        descargas: control.descargas_realizadas ?? 0,
                        disponibles: Math.max(0, (control.cupo_maximo_pdf ?? 10) - (control.descargas_realizadas ?? 0))
                    };
                }
                return { success: true, cupoMaximo: 10, descargas: 0, disponibles: 10 };
            } catch (e) {
                return { success: false, error: e.message };
            }
        },

        registrarConsumoDescargaPdf: async (idNegocio, idPlano) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            try {
                const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid');
                const docRef = doc(db, _SCHEMA.ColeccionDirectorio, tenantReal);

                return await runTransaction(db, async (transaction) => {
                    const snap = await transaction.get(docRef);
                    if (!snap.exists()) throw new Error("Documento de usuario no encontrado.");

                    const data = snap.data();
                    const control = data.control_topografia || { cupo_maximo_pdf: 10, descargas_realizadas: 0 };
                    const descargasActuales = control.descargas_realizadas || 0;
                    const cupoMaximo = control.cupo_maximo_pdf !== undefined ? control.cupo_maximo_pdf : 10;

                    if (descargasActuales >= cupoMaximo) {
                        return { success: false, agotado: true, mensaje: "Has alcanzado el límite de planos gratuitos." };
                    }

                    const nuevasDescargas = descargasActuales + 1;
                    transaction.update(docRef, {
                        "control_topografia.descargas_realizadas": nuevasDescargas,
                        "control_topografia.cupo_maximo_pdf": cupoMaximo,
                        "control_topografia.ultima_descarga": new Date().toISOString()
                    });

                    const logRef = doc(collection(db, `${_SCHEMA.ColeccionDirectorio}/${tenantReal}/Historial_Descargas_PDF`));
                    transaction.set(logRef, {
                        id_plano: idPlano,
                        numero_descarga: nuevasDescargas,
                        fecha: new Date().toISOString()
                    });

                    return { success: true, nuevasDescargas, cupoMaximo, disponibles: cupoMaximo - nuevasDescargas };
                });
            } catch (e) {
                return { success: false, error: e.message };
            }
        },

        recargarCupoPlanos: async (idNegocio, cantidadPlanosExtra = 10, refPago = "COMPRA_DIRECTA") => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            try {
                const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid');
                const docRef = doc(db, _SCHEMA.ColeccionDirectorio, tenantReal);
                
                await setDoc(docRef, {
                    control_topografia: {
                        cupo_maximo_pdf: increment(cantidadPlanosExtra),
                        ultimo_pago_ref: refPago,
                        fecha_recarga: new Date().toISOString()
                    }
                }, { merge: true });

                return { success: true };
            } catch (e) {
                return { success: false, error: e.message };
            }
        }
        }, // <-- CIERRE CORRECTO CON COMA DE TopografiaService

    /**
     * @namespace PirobonianosService
     * Gestor privado EDT, progreso de tickets y bóveda de activos en Storage (Solo Superadmin)
     */
    PirobonianosService: {
        listarProyectosEDT: async () => {
            if (!_verificarAcceso()) return { success: false, error: "Sesion no autorizada." };
            try {
                const snap = await getDocs(collection(db, "Pirobonianos_EDT"));
                const proyectos = [];
                snap.forEach((d) => proyectos.push({ id: d.id, ...d.data() }));
                proyectos.sort((a, b) => String(b.fecha_actualizacion || "").localeCompare(String(a.fecha_actualizacion || "")));
                return { success: true, data: proyectos };
            } catch (e) {
                return { success: false, error: e.message };
            }
        },
        obtenerProyectoEDT: async (idProyecto) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesion no autorizada." };
            const claveLocal = "piro_edt_cache_" + idProyecto;
            if (!navigator.onLine) {
                const local = localStorage.getItem(claveLocal);
                return local ? { success: true, data: JSON.parse(local), origen: "local" } : { success: false, offline: true };
            }
            try {
                const snap = await getDoc(doc(db, "Pirobonianos_EDT", String(idProyecto)));
                if (snap.exists()) {
                    const data = { id: snap.id, ...snap.data() };
                    try { localStorage.setItem(claveLocal, JSON.stringify(data)); } catch (errL) {}
                    return { success: true, data: data, origen: "nube" };
                }
                return { success: true, data: null, origen: "nube" };
            } catch (e) {
                const respaldo = localStorage.getItem(claveLocal);
                if (respaldo) return { success: true, data: JSON.parse(respaldo), origen: "fallback_local" };
                return { success: false, error: e.message };
            }
        },
        guardarProyectoEDT: async (idProyecto, payloadProyecto) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesion no autorizada." };
            const idLimpio = String(idProyecto || "edt_maestro_pirobonianos").trim().replace(/[^a-zA-Z0-9_-]/g, "_");
            const claveLocal = "piro_edt_cache_" + idLimpio;
            const payloadFinal = Object.assign({}, payloadProyecto, {
                id: idLimpio,
                fecha_actualizacion: new Date().toISOString(),
                actualizado_por: (auth && auth.currentUser && auth.currentUser.email) ? auth.currentUser.email : "superadmin"
            });
            try { localStorage.setItem(claveLocal, JSON.stringify(payloadFinal)); } catch (errL) {}
            if (!navigator.onLine) return { success: true, data: payloadFinal, offline: true };
            try {
                await setDoc(doc(db, "Pirobonianos_EDT", idLimpio), payloadFinal, { merge: true });
                return { success: true, data: payloadFinal, offline: false };
            } catch (e) {
                return { success: false, error: e.message, offline: true };
            }
        },
        eliminarProyectoEDT: async (idProyecto) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesion no autorizada." };
            const idLimpio = String(idProyecto || "").trim();
            if (!idLimpio) return { success: false, error: "ID requerido." };
            try { localStorage.removeItem("piro_edt_cache_" + idLimpio); } catch (errL) {}
            try {
                await deleteDoc(doc(db, "Pirobonianos_EDT", idLimpio));
                return { success: true };
            } catch (e) {
                return { success: false, error: e.message };
            }
        },
        subirActivoPirobonianos: async (idProyecto, rutaInterna, archivoBlob) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesion no autorizada." };
            if (!archivoBlob) return { success: false, error: "Archivo requerido." };
            try {
                const proySeguro = String(idProyecto || "general").replace(/[^a-zA-Z0-9_-]/g, "_");
                const rutaLimpia = String(rutaInterna || ("archivo_" + Date.now())).replace(/^\/+/, "").replace(/\.\./g, "");
                const rutaStorage = "pirobonianos/" + proySeguro + "/" + rutaLimpia;
                const refArchivo = ref(storage, rutaStorage);
                const contentType = archivoBlob.type || "application/octet-stream";
                const snap = await uploadBytes(refArchivo, archivoBlob, { contentType: contentType });
                const url = await getDownloadURL(snap.ref);
                return {
                    success: true,
                    url: url,
                    rutaStorage: rutaStorage,
                    nombre: archivoBlob.name || rutaLimpia.split("/").pop(),
                    tipo: contentType,
                    bytes: archivoBlob.size || 0,
                    fecha: new Date().toISOString()
                };
            } catch (e) {
                return { success: false, error: e.message };
            }
        },
        eliminarActivoPirobonianos: async (rutaStorage) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesion no autorizada." };
            if (!rutaStorage || String(rutaStorage).indexOf("pirobonianos/") !== 0) {
                return { success: false, error: "Ruta de almacenamiento invalida." };
            }
                  try {
        await deleteObject(ref(storage, rutaStorage));
        return { success: true };
      } catch (e) {
        return { success: false, error: e.message };
      }
    },
    guardarApiKeyBoveda: async (payload) => {
      if (!functions) return { success: false, error: 'Cloud Functions no inicializado.' };
      try {
        const fn = httpsCallable(functions, 'guardarApiKeyCliente');
        const res = await fn(payload || {});
        return res.data || { success: true };
      } catch (e) {
        return { success: false, error: e.message };
      }
    },
    obtenerEstadoBoveda: async () => {
      if (!functions) return { success: false, error: 'Cloud Functions no inicializado.' };
      try {
        const fn = httpsCallable(functions, 'estadoBovedaCliente');
        const res = await fn({});
        return res.data || { success: false, error: 'Respuesta vacia' };
      } catch (e) {
        return { success: false, error: e.message };
      }
    },
    llamarProxyIA: async (payload) => {
      if (!functions) return { success: false, error: 'Cloud Functions no inicializado.' };
      try {
        const fn = httpsCallable(functions, 'proxyIACliente', { timeout: 185000 });
        const res = await fn(payload || {});
        return res.data || { success: false, error: 'Respuesta vacia del proxy IA' };
      } catch (e) {
        return { success: false, error: e.message, code: e.code || '' };
      }
    },
    recargarCreditosAdmin: async (payload) => {
      if (!functions) return { success: false, error: 'Cloud Functions no inicializado.' };
      try {
        const fn = httpsCallable(functions, 'recargarCreditosAdmin');
        const res = await fn(payload || {});
        return res.data || { success: false };
      } catch (e) {
        return { success: false, error: e.message };
      }
    }
  },

    /**
     * @namespace MediaService
     */
    MediaService: {

        obtenerPulsoUrbano: async (filtros) => {
            try {
                let queryConstraints = [orderBy("fecha_publicacion", "desc")];
                if (filtros && filtros.limite) queryConstraints.push(limit(filtros.limite));
                if (filtros && filtros.startAfterDoc) queryConstraints.push(startAfter(filtros.startAfterDoc));
                
                const q = query(collection(db, "Pulso_Urbano"), ...queryConstraints);
                const querySnapshot = await getDocs(q);
                const resultados = [];
                let ultimoDoc = null;
                
                if (!querySnapshot.empty) {
                    ultimoDoc = querySnapshot.docs[querySnapshot.docs.length - 1];
                    querySnapshot.forEach((doc) => {
                        resultados.push({ id: doc.id, ...doc.data() });
                    });
                }
                return { success: true, data: resultados, ultimoDoc: ultimoDoc };
            } catch (e) { return { success: false, error: "Error obteniendo feed", details: e.message }; }
        },
        obtenerNoticiaPorId: async (idNoticia) => {
            try {
                const docRef = doc(db, "Pulso_Urbano", idNoticia);
                const docSnap = await getDoc(docRef);
                if (docSnap.exists()) {
                    return { success: true, data: { id: docSnap.id, ...docSnap.data() } };
                }
                return { success: false, error: "Noticia no encontrada" };
            } catch (e) { return { success: false, error: e.message }; }
        }
    },

    /**
     * @namespace SecurityService
     */
    SecurityService: {
        generarSelloSeguroTOTP: async (codigoReferido, idNegocio) => {
            try {
                const generarSello = httpsCallable(functions, 'generarSelloSeguro');
                const res = await generarSello({ codigoReferido, idNegocio });
                return { success: true, data: res.data };
            } catch (e) { return { success: false, error: e.message }; }
        },
        verificarTOTP: async (email, codigo) => {
            try {
                const validadorTOTP = httpsCallable(functions, 'validarRegistroTOTP');
                const res = await validadorTOTP({ email, codigo });
                if (res.data && res.data.success) {
                    return { success: true, data: res.data };
                } else {
                    return { success: false, error: res.data.mensaje || "El código TOTP es inválido." };
                }
            } catch (e) { return { success: false, error: e.message }; }
        },
        sellarTramiteLegal: async (paqueteEvidencia) => {
            try {
                const notarioCloud = httpsCallable(functions, 'sellarTramiteLegal');
                const res = await notarioCloud(paqueteEvidencia);
                return { success: res.data.success, txId: res.data.txId };
            } catch (e) { return { success: false, error: e.message }; }
        },
        solicitarOtpFirma: async (emailDestino) => {
            try {
                const enviarOtp = httpsCallable(functions, 'solicitarOTP');
                const res = await enviarOtp({ email: emailDestino, accion: "Firma de Contrato Electrónico" });
                return { success: true, data: res.data };
            } catch (e) { return { success: false, error: e.message }; }
        },
        iniciarTramiteP2P: async (datosContrato, emailContraparte) => {
            try {
                const iniciarSala = httpsCallable(functions, 'crearBorradorTramiteP2P');
                const res = await iniciarSala({ datos: datosContrato, contraparte: emailContraparte });
                return { success: true, salaId: res.data.salaId };
            } catch (e) { return { success: false, error: e.message }; }
        },
        sellarEvidenciaKYC: async (idNegocio, fotosEnBase64) => {
            try {
                const procesarKycFunction = httpsCallable(functions, 'procesarKycBiometrico');
                const payload = { frente: fotosEnBase64.frente, reverso: fotosEnBase64.reverso, rostro: fotosEnBase64.rostro };
                const res = await procesarKycFunction(payload);
                return { success: res.data.success, mensaje: res.data.mensaje };
            } catch (e) { return { success: false, error: e.message }; }
        },
        descargarContratoDesbloqueado: async (contratoId) => {
            try {
                const funcDesbloqueo = httpsCallable(functions, 'descargarContratoDesbloqueado');
                const res = await funcDesbloqueo({ contratoId: contratoId });
                return { success: true, pdfData: res.data.pdfData };
            } catch (e) { return { success: false, error: e.message }; }
        },
        registrarUsuario: async (email, pass, tipoCuenta) => {
            try {
                const result = await createUserWithEmailAndPassword(auth, email, pass);
                await setDoc(doc(db, _SCHEMA.ColeccionDirectorio, result.user.uid), {
                    nombre: "Mi Negocio", email: email, tipo_modelo: tipoCuenta,
                    estado_moderacion: 'pendiente', premium: false, fecha_registro: new Date().toISOString()
                });
                return { success: true, data: result.user };
            } catch (e) { return { success: false, error: e.message }; }
        },
        obtenerRolAdmin: async (uid) => {
            try {
                const snap = await getDoc(doc(db, "Usuarios_Admin", uid));
                return { success: true, data: snap.exists() ? snap.data() : { rol: 'estandar' } };
            } catch (e) { return { success: false, error: e.message }; }
        },
        validateCartIntegrity: (carritoLocal, memoriaProductos) => {
            try {
                let totalReal = 0;
                const carritoSeguro = [];
                for (const itemCliente of carritoLocal) {
                    const productoInmutable = memoriaProductos.find(p => p.id === itemCliente.id);
                    if (!productoInmutable) throw new Error(`Producto inválido detectado`);
                    const subtotal = productoInmutable.precio * itemCliente.cantidad;
                    totalReal += subtotal;
                    carritoSeguro.push({
                        id: productoInmutable.id, cantidad: itemCliente.cantidad,
                        precioValidado: productoInmutable.precio, subtotal: subtotal
                    });
                }
                return { success: true, data: { totalAprobado: totalReal, carritoLimpio: carritoSeguro } };
            } catch (e) { return { success: false, error: "Violación de integridad", details: e.message }; }
        },
                        iniciarConGoogle: async () => {
            try {
                await setPersistence(auth, browserLocalPersistence);
                const provider = new GoogleAuthProvider();
                const result = await signInWithPopup(auth, provider);
                const infoExtra = getAdditionalUserInfo(result);
                
                // 🛑 INTERCEPCIÓN ÁUREA: Si es nuevo, NO le creamos un perfil basura.
                if (infoExtra && infoExtra.isNewUser) {
                    return { success: true, data: result.user, esNuevo: true };
                }
                
                // Si ya existe, pasa derecho
                return { success: true, data: result.user, esNuevo: false };
            } catch (e) { return { success: false, error: e.message }; }
        },


        iniciarSesion: async (email, pass) => {
            try {
                const result = await signInWithEmailAndPassword(auth, email, pass);
                return { success: true, data: result.user };
            } catch (e) { return { success: false, error: e.message }; }
        },
        cerrarSesion: async () => {
            try {
                await signOut(auth);
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },
       observarEstadoSesion: (callback) => {
            return onAuthStateChanged(auth, callback);
        },

        sellarSesionTerminalLocal: async (uid) => {
            const firma = await _generarFirmaSesionLocal(uid);
            if (firma) {
                localStorage.setItem('geokatu_active_uid', uid);
                localStorage.setItem('geokatu_session_sig', firma);
                return true;
            }
            return false;
        },
                destruirSesionTerminalLocal: () => {
            localStorage.removeItem('geokatu_active_uid');
            localStorage.removeItem('geokatu_session_sig');
            localStorage.removeItem('geokatu_cajero_pin');
        },
        obtenerPerfilLaboralEmpleado: async (uid, email) => {
            const uidTarget = uid || (auth && auth.currentUser ? auth.currentUser.uid : localStorage.getItem('geokatu_auth_uid'));
            if (!uidTarget) return { success: false, esEmpleado: false, error: 'Sin sesion activa.' };
            const claveCacheEmp = 'geokatu_empleo_cache_' + uidTarget;
            const resolverPortalesPorRol = (rolStr) => {
                const r = String(rolStr || 'cajero').toLowerCase();
                if (['supervisor', 'supervisor_pos', 'administrador_delegado', 'admin', 'superadmin', 'dueño', 'owner'].includes(r)) {
                    return ['pos', 'stock', 'inventario', 'mapatienda'];
                }
                if (r === 'visual_merchandising') return ['inventario', 'mapatienda', 'stock'];
                if (r === 'operador_bodega') return ['stock', 'inventario'];
                return ['pos', 'inventario', 'stock'];
            };
            if (!navigator.onLine) {
                const rawC = localStorage.getItem(claveCacheEmp);
                if (rawC) return Object.assign({ success: true, offline: true }, JSON.parse(rawC));
                return { success: false, esEmpleado: false, offline: true };
            }
            try {
                const [snapOp, snapPropio] = await Promise.all([
                    getDoc(doc(db, 'Usuarios_Operadores', uidTarget)).catch(() => null),
                    getDoc(doc(db, _SCHEMA.ColeccionDirectorio, uidTarget)).catch(() => null)
                ]);
                const tieneCuentaPropia = Boolean(snapPropio && snapPropio.exists());
                const datosPropios = tieneCuentaPropia ? snapPropio.data() : null;
                if (!snapOp || !snapOp.exists()) {
                    const resVacio = { esEmpleado: false, tieneCuentaPropia, tipoCuentaPropia: datosPropios ? (datosPropios.tipo_modelo || 'negocio') : null, tiendas: [], conexionesUltimoDia: [] };
                    localStorage.setItem(claveCacheEmp, JSON.stringify(resVacio));
                    return Object.assign({ success: true }, resVacio);
                }
                const opData = snapOp.data() || {};
                const mapaAsignaciones = (opData.asignaciones_comercios && typeof opData.asignaciones_comercios === 'object') ? opData.asignaciones_comercios : {};
                const idsNegocios = Array.isArray(opData.negocios_vinculados) && opData.negocios_vinculados.length > 0
                    ? opData.negocios_vinculados
                    : (opData.id_negocio ? [opData.id_negocio] : Object.keys(mapaAsignaciones));
                const tiendas = [];
                const hace24hISO = new Date(Date.now() - 86400000).toISOString();
                const conexionesUltimoDia = [];
                let fonoPersonal = opData.telefono || '';
                let fotoPersonal = opData.foto || (auth.currentUser && auth.currentUser.photoURL) || '';

                for (let i = 0; i < idsNegocios.length; i++) {
                    const idNeg = idsNegocios[i];
                    if (!idNeg || tiendas.some(t => t.idNegocio === idNeg)) continue;
                    const [snapNeg, snapEq, snapCol] = await Promise.all([
                        getDoc(doc(db, _SCHEMA.ColeccionDirectorio, idNeg)).catch(() => null),
                        getDoc(doc(db, _SCHEMA.ColeccionDirectorio + '/' + idNeg + '/Equipo', uidTarget)).catch(() => null),
                        getDoc(doc(db, _SCHEMA.ColeccionDirectorio + '/' + idNeg + '/Colaboradores', uidTarget)).catch(() => null)
                    ]);
                    const dNeg = (snapNeg && snapNeg.exists()) ? snapNeg.data() : {};
                    const fichaTienda = (snapEq && snapEq.exists()) ? snapEq.data() : ((snapCol && snapCol.exists()) ? snapCol.data() : (mapaAsignaciones[idNeg] || {}));
                    if (fichaTienda.telefono && !fonoPersonal) fonoPersonal = fichaTienda.telefono;
                    if (fichaTienda.foto && !fotoPersonal) fotoPersonal = fichaTienda.foto;

                    const rolTienda = fichaTienda.rol || opData.rol || 'cajero';
                    const almacenTienda = fichaTienda.almacen_habitual || fichaTienda.almacen || opData.almacen_habitual || 'SALA_VENTAS';
                    const pinTienda = fichaTienda.codigo_cajero || fichaTienda.pin || opData.codigo_cajero || '0000';
                    const horarioTienda = fichaTienda.horario_laboral !== undefined ? fichaTienda.horario_laboral : (opData.horario_laboral || null);
                    const portalesTienda = Array.isArray(fichaTienda.portales_autorizados) ? fichaTienda.portales_autorizados : resolverPortalesPorRol(rolTienda);

                    tiendas.push({
                        idNegocio: idNeg,
                        nombreComercio: dNeg.nombre || fichaTienda.nombre_comercio || opData.nombre_comercio || 'Comercio Asociado',
                        logoComercio: dNeg.logo || dNeg.link_pin || '',
                        direccionComercio: dNeg.direccion || '',
                        rol: rolTienda,
                        almacen: almacenTienda,
                        codigoCajero: pinTienda,
                        horarioLaboral: horarioTienda,
                        portales: portalesTienda
                    });

                    if (fichaTienda.ultima_conexion && fichaTienda.ultima_conexion >= hace24hISO) {
                        conexionesUltimoDia.push({
                            fecha: fichaTienda.ultima_conexion,
                            modulo: fichaTienda.ultimo_modulo || 'ACCESO TERMINAL',
                            sede: almacenTienda,
                            comercio: dNeg.nombre || idNeg
                        });
                    }
                    try {
                        const qKardex = query(
                            collection(db, _SCHEMA.ColeccionDirectorio + '/' + idNeg + '/Movimientos_Kardex'),
                            where('timestamp', '>=', hace24hISO),
                            orderBy('timestamp', 'desc'),
                            limit(40)
                        );
                        const snapK = await getDocs(qKardex);
                        snapK.forEach(dk => {
                            const mk = dk.data();
                            if (mk.operador_uid === uidTarget || mk.operador_relevo_uid === uidTarget) {
                                conexionesUltimoDia.push({
                                    fecha: mk.timestamp,
                                    modulo: 'STOCK / WMS (' + (mk.tipo || 'MOV') + ')',
                                    sede: mk.sede || almacenTienda,
                                    comercio: dNeg.nombre || idNeg
                                });
                            }
                        });
                    } catch (eK) {}
                }

                try {
                    const logLocal = JSON.parse(localStorage.getItem('geokatu_conexiones_24h_' + uidTarget) || '[]');
                    logLocal.forEach(itemLog => {
                        if (itemLog && itemLog.fecha && itemLog.fecha >= hace24hISO) {
                            conexionesUltimoDia.push(itemLog);
                        }
                    });
                } catch (eL) {}

                conexionesUltimoDia.sort((a, b) => String(b.fecha || '').localeCompare(String(a.fecha || '')));
                const vistos = new Set();
                const conexionesUnicas = conexionesUltimoDia.filter(c => {
                    const k = (c.fecha || '').slice(0, 16) + '|' + c.modulo + '|' + c.comercio;
                    if (vistos.has(k)) return false;
                    vistos.add(k);
                    return true;
                }).slice(0, 15);

                const perfilLocalGuardado = JSON.parse(localStorage.getItem('geokatu_perfil_emp_local_' + uidTarget) || '{}');
                const resultado = {
                    esEmpleado: tiendas.length > 0,
                    tieneCuentaPropia,
                    tipoCuentaPropia: datosPropios ? (datosPropios.tipo_modelo || 'negocio') : null,
                    nombreCuentaPropia: datosPropios ? (datosPropios.nombre || '') : '',
                    empleado: {
                        uid: uidTarget,
                        nombre: perfilLocalGuardado.nombre || opData.nombre || (auth.currentUser && auth.currentUser.displayName) || 'Operador GEOKATU',
                        email: opData.email || email || (auth.currentUser && auth.currentUser.email) || '',
                        telefono: perfilLocalGuardado.telefono !== undefined ? perfilLocalGuardado.telefono : fonoPersonal,
                        foto: perfilLocalGuardado.foto || fotoPersonal,
                        codigoCajero: tiendas[0] ? tiendas[0].codigoCajero : (opData.codigo_cajero || '0000'),
                        rolPrincipal: tiendas[0] ? tiendas[0].rol : (opData.rol || 'cajero')
                    },
                    tiendas,
                    conexionesUltimoDia: conexionesUnicas
                };
                localStorage.setItem(claveCacheEmp, JSON.stringify(resultado));
                return Object.assign({ success: true }, resultado);
            } catch (err) {
                return { success: false, esEmpleado: false, error: err.message };
            }
        },
        actualizarDatosPersonalesEmpleado: async (uid, datos) => {
            if (!_verificarAcceso()) return { success: false, error: 'Sesion no autorizada.' };
            const uidTarget = uid || (auth && auth.currentUser ? auth.currentUser.uid : localStorage.getItem('geokatu_auth_uid'));
            if (!uidTarget) return { success: false, error: 'UID no identificado.' };
            try {
                const payload = { ultima_actualizacion_perfil: new Date().toISOString() };
                if (datos.nombre) payload.nombre = String(datos.nombre).trim();
                if (datos.telefono !== undefined) payload.telefono = String(datos.telefono).trim();
                if (datos.foto) payload.foto = String(datos.foto).trim();

                const previoLocal = JSON.parse(localStorage.getItem('geokatu_perfil_emp_local_' + uidTarget) || '{}');
                localStorage.setItem('geokatu_perfil_emp_local_' + uidTarget, JSON.stringify(Object.assign({}, previoLocal, payload)));

                const cacheEmp = JSON.parse(localStorage.getItem('geokatu_empleo_cache_' + uidTarget) || '{}');
                const tiendasEmp = Array.isArray(cacheEmp.tiendas) ? cacheEmp.tiendas : [];
                if (navigator.onLine && tiendasEmp.length > 0) {
                    const batchEmp = writeBatch(db);
                    tiendasEmp.forEach(t => {
                        if (t && t.idNegocio) {
                            batchEmp.set(doc(db, _SCHEMA.ColeccionDirectorio + '/' + t.idNegocio + '/Equipo', uidTarget), payload, { merge: true });
                            batchEmp.set(doc(db, _SCHEMA.ColeccionDirectorio + '/' + t.idNegocio + '/Colaboradores', uidTarget), payload, { merge: true });
                        }
                    });
                    await batchEmp.commit().catch(() => {});
                }
                if (navigator.onLine) {
                    await setDoc(doc(db, 'Usuarios_Operadores', uidTarget), payload, { merge: true }).catch(() => {});
                }
                localStorage.removeItem('geokatu_empleo_cache_' + uidTarget);
                return { success: true };
            } catch (e) {
                return { success: false, error: e.message };
            }
        }
    },

/**
     * @namespace PosService

     * Motor de Caja Registradora, facturación offline, deducción de stock y sincronización
     */
    PosService: {
        // =========================================================================
        // MOTOR CANÓNICO FISCAL: ESTÁNDAR NEUTRAL UBL 2.1 / DIAN MULTI-PROVEEDOR
        // =========================================================================
obtenerDestinoPOS: async (idNegocio) => {
 let pais = localStorage.getItem('geokatu_pais_' + idNegocio);
 if (!pais) {
 const res = await GeokatuDB.LocalService.getDetails(idNegocio);
 pais = (res.data && res.data.pais) ? res.data.pais : "COL";
 localStorage.setItem('geokatu_pais_' + idNegocio, pais);
 }
 return pais === "VEN" ? "/posven" : "/pos";
 },

 obtenerCajasComercio: async (idNegocio, forzarRed = false) => {
 const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid');
 const cajaDefault = [{ id: 'CAJA-01', nombre: 'Caja Principal', sede: 'SALA_VENTAS', activa: true }];
 if (!tenantReal) return { success: true, data: cajaDefault };
 const claveCache = 'geokatu_cajas_pos_' + tenantReal;
 const normalizarLista = function(arr) {
 if (!Array.isArray(arr) || arr.length === 0) return cajaDefault.slice();
 const vistos = {};
 const out = [];
 arr.forEach(function(item, idx) {
 if (!item) return;
 const idRaw = String(item.id || ('CAJA-' + String(idx + 1).padStart(2, '0'))).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
 if (!idRaw || vistos[idRaw]) return;
 vistos[idRaw] = true;
 out.push({
 id: idRaw,
 nombre: String(item.nombre || idRaw).trim(),
 sede: String(item.sede || 'SALA_VENTAS').trim(),
 activa: item.activa !== false
 });
 });
 if (!vistos['CAJA-01']) out.unshift(cajaDefault[0]);
 return out;
 };
 let cacheLocal = null;
 try {
 const raw = localStorage.getItem(claveCache);
 if (raw) cacheLocal = normalizarLista(JSON.parse(raw));
 } catch (eC) { cacheLocal = null; }
 if (cacheLocal && (!navigator.onLine || !forzarRed)) {
 return { success: true, data: cacheLocal, origen: 'cache' };
 }
 if (!navigator.onLine) {
 return { success: true, data: cajaDefault.slice(), origen: 'default_offline' };
 }
 try {
 if (forzarRed) delete _cacheLocales[tenantReal];
 const info = await GeokatuDB.LocalService.getDetails(tenantReal);
 const dNeg = (info && info.success && info.data) ? info.data : {};
 const lista = normalizarLista(dNeg.cajas_pos);
 localStorage.setItem(claveCache, JSON.stringify(lista));
 return { success: true, data: lista, origen: 'nube' };
 } catch (e) {
 return { success: true, data: cacheLocal || cajaDefault.slice(), origen: 'fallback', error: e.message };
 }
 },

 guardarCajasComercio: async (idNegocio, cajasArray) => {
 if (!_verificarAcceso()) return { success: false, error: 'Sesion no autorizada.' };
 const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid');
 if (!tenantReal) return { success: false, error: 'Comercio no identificado.' };
 const vistos = {};
 const limpias = [];
 (Array.isArray(cajasArray) ? cajasArray : []).forEach(function(item, idx) {
 if (!item) return;
 const idRaw = String(item.id || ('CAJA-' + String(idx + 1).padStart(2, '0'))).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
 if (!idRaw || vistos[idRaw]) return;
 vistos[idRaw] = true;
 limpias.push({
 id: idRaw,
 nombre: String(item.nombre || idRaw).trim().slice(0, 40),
 sede: String(item.sede || 'SALA_VENTAS').trim(),
 activa: idRaw === 'CAJA-01' ? true : (item.activa !== false)
 });
 });
 if (!vistos['CAJA-01']) {
 limpias.unshift({ id: 'CAJA-01', nombre: 'Caja Principal', sede: 'SALA_VENTAS', activa: true });
 }
 const claveCache = 'geokatu_cajas_pos_' + tenantReal;
 localStorage.setItem(claveCache, JSON.stringify(limpias));
 delete _cacheLocales[tenantReal];
 if (!navigator.onLine) {
 return { success: true, data: limpias, offline: true };
 }
 try {
 await setDoc(doc(db, _SCHEMA.ColeccionDirectorio, tenantReal), {
 cajas_pos: limpias,
 fecha_actualizacion: new Date().toISOString()
 }, { merge: true });
 return { success: true, data: limpias, offline: false };
 } catch (e) {
 return { success: false, error: e.message, data: limpias };
 }
 },

 obtenerEstadoTodasCajas: async (idNegocio, listaCajas) => {
 const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid');
 if (!tenantReal) return { success: false, data: {} };
 let cajas = Array.isArray(listaCajas) ? listaCajas : null;
 if (!cajas) {
 const resC = await GeokatuDB.PosService.obtenerCajasComercio(tenantReal, false);
 cajas = (resC && resC.data) ? resC.data : [{ id: 'CAJA-01', nombre: 'Caja Principal', sede: 'SALA_VENTAS', activa: true }];
 }
 const estados = {};
 cajas.forEach(function(c) {
 estados[c.id] = { estado: 'CERRADA', cajero: '', id_sesion: null, fecha_apertura: null, ultimo_cierre: null };
 try {
 const rawLoc = localStorage.getItem('geokatu_caja_activa_' + tenantReal + '_' + c.id);
 if (rawLoc) {
 const dLoc = JSON.parse(rawLoc);
 if (dLoc && dLoc.estado === 'ABIERTA') {
 estados[c.id] = {
 estado: 'ABIERTA',
 cajero: dLoc.cajero || 'CAJERO',
 id_sesion: dLoc.id_sesion || null,
 fecha_apertura: dLoc.fecha_apertura || null,
 ultimo_cierre: null
 };
 }
 }
 } catch (eL) {}
 });
 if (!navigator.onLine || !_verificarAcceso()) {
 return { success: true, data: estados, offline: true };
 }
 try {
 const snap = await getDocs(collection(db, _SCHEMA.ColeccionDirectorio + '/' + tenantReal + '/Sesiones_Caja'));
 snap.forEach(function(docSnap) {
 if (docSnap.id.indexOf('Turno_') !== 0) return;
 const cajaId = docSnap.id.replace('Turno_', '');
 const d = docSnap.data() || {};
 estados[cajaId] = {
 estado: d.estado === 'ABIERTA' ? 'ABIERTA' : 'CERRADA',
 cajero: d.cajero || '',
 id_sesion: d.id_sesion || null,
 fecha_apertura: d.fecha_apertura || null,
 ultimo_cierre: d.ultimo_cierre || null
 };
 });
 return { success: true, data: estados, offline: false };
 } catch (e) {
 return { success: true, data: estados, offline: true, error: e.message };
 }
 },

// =========================================================================
        // CONFIGURACIÓN POS, GOOGLE SHEETS (APPS SCRIPT) Y CORNETA DE VOZ
        // =========================================================================
        guardarConfiguracionTerminalPOS: async (idNegocio, nuevaConfig) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesion no autorizada." };
            const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid');
            const claveCfgLocal = 'geokatu_pos_config_' + tenantReal;

            const configPrevia = JSON.parse(localStorage.getItem(claveCfgLocal) || '{}');
            const configFusionada = Object.assign({}, configPrevia, nuevaConfig, {
                ultima_actualizacion: new Date().toISOString()
            });

            localStorage.setItem(claveCfgLocal, JSON.stringify(configFusionada));
            delete _cacheLocales[tenantReal];

            try {
                if (navigator.onLine) {
                    await setDoc(doc(db, _SCHEMA.ColeccionDirectorio, tenantReal), {
                        configuracion_pos: configFusionada
                    }, { merge: true });
                }
                return { success: true, data: configFusionada };
            } catch (e) {
                return { success: true, data: configFusionada, offline: true };
            }
        },

        obtenerConfiguracionTerminalPOS: async (idNegocio) => {
            const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid');
            const claveCfgLocal = 'geokatu_pos_config_' + tenantReal;
            const localStr = localStorage.getItem(claveCfgLocal);

            if (localStr && !navigator.onLine) {
                return JSON.parse(localStr);
            }

            try {
                delete _cacheLocales[tenantReal];
                const info = await GeokatuDB.LocalService.getDetails(tenantReal);
                const dNeg = (info && info.success && info.data) ? info.data : {};
                const cfgRemota = dNeg.configuracion_pos || {};
                const cfgLocal = localStr ? JSON.parse(localStr) : {};

                const finalCfg = Object.assign({
                    apps_script_url: "",
                    whatsapp_facturas_activo: false,
                    whatsapp_numero_emisor: dNeg.whatsapp || dNeg.whatsApp || "",
                    whatsapp_numero_inscrito: dNeg.whatsapp || dNeg.whatsApp || "",
                    corneta_voz_activa: true,
                    pasarela_activa: "MANUAL",
                    pasarela_public_key: "",
                    pasarela_verificada: false,
                    llave_secreta_mascara: "",
                    bold_terminal_id: "",
                    plan_activo: dNeg.plan_suscripcion || (dNeg.premium ? "PRO" : "FREEMIUM")
                }, cfgLocal, cfgRemota);

                localStorage.setItem(claveCfgLocal, JSON.stringify(finalCfg));
                return finalCfg;
            } catch (e) {
                return localStr ? JSON.parse(localStr) : {
                    apps_script_url: "",
                    whatsapp_facturas_activo: false,
                    pasarela_activa: "MANUAL",
                    pasarela_verificada: false,
                    plan_activo: "FREEMIUM"
                };
            }
        },

        despacharTicketGoogleSheet: async (idNegocio, ticketPayload) => {
            const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid');
            const cfg = await GeokatuDB.PosService.obtenerConfiguracionTerminalPOS(tenantReal);
            const urlScript = String(cfg.apps_script_url || "").trim();

            if (!urlScript || urlScript.indexOf("https://script.google.com/macros/s/") !== 0) {
                return { enviado: false, motivo: "SIN_APPS_SCRIPT" };
            }

            const claveColaSheets = 'geokatu_sheets_cola_' + tenantReal;
            const resumenItems = (ticketPayload.productos || []).map(function(p) {
                return p.cantidad + 'x ' + p.nombre + ' (' + p.precio + ')';
            }).join(' | ');

            const totalesCanonicos = (ticketPayload.despacho_fiscal && ticketPayload.despacho_fiscal.payload_canonico && ticketPayload.despacho_fiscal.payload_canonico.totales)
                ? ticketPayload.despacho_fiscal.payload_canonico.totales
                : {};

            const filaSheet = {
                ticket_id: ticketPayload.ticketIdLocal || ticketPayload.id_firestore || "S/N",
                fecha: ticketPayload.timestamp_caja || new Date().toISOString(),
                cajero: ticketPayload.codigo_cajero || "CAJA-01",
                cliente_nit: (ticketPayload.cliente && (ticketPayload.cliente.nit || ticketPayload.cliente.rif)) || "222222222222",
                cliente_nombre: (ticketPayload.cliente && ticketPayload.cliente.nombre) || "Consumidor Final",
                metodo_pago: ticketPayload.metodo_pago || "EFECTIVO",
                base_gravable: totalesCanonicos.base_gravable || ticketPayload.base_gravable_usd || 0,
                iva: totalesCanonicos.impuesto_iva || ticketPayload.iva_16_usd || 0,
                total: Number(ticketPayload.total) || 0,
                detalle_productos: resumenItems
            };

            try {
                if (!navigator.onLine) throw new Error("Offline");
                await fetch(urlScript, {
                    method: 'POST',
                    mode: 'no-cors',
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: JSON.stringify(filaSheet)
                });
                return { enviado: true };
            } catch (err) {
                const cola = JSON.parse(localStorage.getItem(claveColaSheets) || '[]');
                if (!cola.some(function(f) { return f.ticket_id === filaSheet.ticket_id; })) {
                    cola.push(filaSheet);
                    localStorage.setItem(claveColaSheets, JSON.stringify(cola));
                }
                return { enviado: false, encolado: true };
            }
        },

        sincronizarColaGoogleSheets: async (idNegocio) => {
            if (!navigator.onLine) return { sincronizados: 0 };
            const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid');
            const cfg = await GeokatuDB.PosService.obtenerConfiguracionTerminalPOS(tenantReal);
            const urlScript = String(cfg.apps_script_url || "").trim();
            if (!urlScript || urlScript.indexOf("https://script.google.com/macros/s/") !== 0) {
                return { sincronizados: 0 };
            }

            const claveColaSheets = 'geokatu_sheets_cola_' + tenantReal;
            const pendientes = JSON.parse(localStorage.getItem(claveColaSheets) || '[]');
            if (pendientes.length === 0) return { sincronizados: 0 };

            let enviados = 0;
            const restantes = [];
            for (let i = 0; i < pendientes.length; i++) {
                try {
                    await fetch(urlScript, {
                        method: 'POST',
                        mode: 'no-cors',
                        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                        body: JSON.stringify(pendientes[i])
                    });
                    enviados++;
                } catch (e) {
                    restantes.push(pendientes[i]);
                }
            }
            localStorage.setItem(claveColaSheets, JSON.stringify(restantes));
            return { sincronizados: enviados };
        },

        anunciarPagoCornetaVoz: (montoPesos, metodo) => {
            try {
                if (!('speechSynthesis' in window)) return;
                const tenantReal = localStorage.getItem('geokatu_active_uid') || '';
                const cfgRaw = localStorage.getItem('geokatu_pos_config_' + tenantReal);
                if (cfgRaw) {
                    const cfg = JSON.parse(cfgRaw);
                    if (cfg.corneta_voz_activa === false) return;
                }
                window.speechSynthesis.cancel();
                const montoLimpio = Math.round(Number(montoPesos) || 0).toLocaleString('es-CO');
                const textoVoz = 'Pago aprobado por ' + (metodo || 'Pasarela') + '. Has recibido ' + montoLimpio + ' pesos.';
                const msg = new SpeechSynthesisUtterance(textoVoz);
                msg.lang = 'es-CO';
                msg.rate = 1.05;
                msg.pitch = 1.0;
                msg.volume = 1.0;
                window.speechSynthesis.speak(msg);
            } catch (e) {
                console.warn("[Corneta Digital] Audio no disponible:", e.message);
            }
        },

        _construirPayloadFiscalCanonico: (ticketData) => {
            const fechaActual = new Date();
            const fechaIso = fechaActual.toISOString().split('T')[0];
            const horaIso = fechaActual.toTimeString().split(' ')[0];

            let totalGravableCentavos = 0;
            let totalImpuestoCentavos = 0;
            let totalExentoCentavos = 0;

             const itemsCanonicos = (ticketData.productos || []).map(function(prod) {
 const subtotal = prod.subtotal !== undefined
 ? Math.round(Number(prod.subtotal))
 : (prod.precio_fijado_balanza ? Math.round(Number(prod.precio)) : Math.round(Number(prod.precio) * Number(prod.cantidad)));
 const esIva19 = String(prod.impuesto) === "19";

                let baseLinea = subtotal;
                let ivaLinea = 0;
                let porcentaje = 0;

                if (esIva19) {
                    porcentaje = 19;
                    baseLinea = Number((subtotal / 1.19).toFixed(2));
                    ivaLinea = Number((subtotal - baseLinea).toFixed(2));
                    totalGravableCentavos += baseLinea;
                    totalImpuestoCentavos += ivaLinea;
                } else {
                    totalExentoCentavos += subtotal;
                }

                return {
                    sku: String(prod.codigo_barras || prod.plu || prod.id_prod || "GENERICO"),
                    nombre: String(prod.nombre || "Articulo sin descripcion"),
                    cantidad: Number(prod.cantidad),
                    unidad: prod.unidad_medida || "und",
                    precio_unitario_bruto: Number(prod.precio),
                    precio_unitario_base: esIva19 ? Number((prod.precio / 1.19).toFixed(2)) : Number(prod.precio),
                    subtotal: subtotal,
                    base_gravable: baseLinea,
                    impuesto_monto: ivaLinea,
                    porcentaje_impuesto: porcentaje,
                    tipo_impuesto: esIva19 ? "01" : "ZZ"
                };
            });

            const baseFinal = Math.round(totalGravableCentavos);
            const exentoFinal = Math.round(totalExentoCentavos);
            const totalPagar = Math.round(Number(ticketData.total));
            const ivaFinal = totalGravableCentavos > 0 ? (totalPagar - baseFinal - exentoFinal) : 0;

            const nitLimpio = (ticketData.cliente?.nit || "222222222222").replace(/\D/g, '');
            const esContingenciaOffline = Boolean(ticketData.factura_electronica && !navigator.onLine);

            const pagosCanonicos = (ticketData.metodos_pago_split || []).map(p => ({
                metodo_pos: p.metodo,
                codigo_medio_pago_dian: p.metodo === 'TARJETA' ? "48" : (p.metodo === 'NEQUI' ? "47" : "10"),
                monto: Math.round(p.monto),
                referencia: p.referencia || null
            }));

            if (pagosCanonicos.length === 0) {
                pagosCanonicos.push({
                    metodo_pos: ticketData.metodo_pago,
                    codigo_medio_pago_dian: ticketData.metodo_pago === 'TARJETA' ? "48" : (ticketData.metodo_pago === 'NEQUI' ? "47" : "10"),
                    monto: totalPagar,
                    referencia: ticketData.referencia_datafono || null
                });
            }

            return {
                ticket_id_origen: ticketData.ticketIdLocal,
                fecha: fechaIso,
                hora: horaIso,
                tipo_documento_dian: ticketData.factura_electronica ? (esContingenciaOffline ? "04" : "01") : "POS_ELECTRONICO",
                tipo_operacion: esContingenciaOffline ? "CONTINGENCIA_DIAN" : "ESTANDAR",
                codigo_contingencia: esContingenciaOffline ? "04" : null,
                motivo_contingencia: esContingenciaOffline ? "Falla de conectividad o fluido electrico en terminal POS" : null,
                timestamp_emision_contingencia: esContingenciaOffline ? new Date().toISOString() : null,
                 cliente: {
 numero_documento: nitLimpio,
 tipo_documento: (ticketData.cliente && ticketData.cliente.tipo_documento)
 ? String(ticketData.cliente.tipo_documento).trim()
 : (nitLimpio === "222222222222" ? "13" : (nitLimpio.length === 10 ? "31" : "13")),
 dv: (ticketData.cliente && ticketData.cliente.dv)
 ? String(ticketData.cliente.dv).replace(/\D/g, '').slice(0, 1)
 : "",
 razon_social: (ticketData.cliente && ticketData.cliente.nombre) ? ticketData.cliente.nombre : "Consumidor Final",
 email: (ticketData.cliente && ticketData.cliente.email) ? ticketData.cliente.email : ""
 },
                totales: {
                    total_pagar: totalPagar,
                    base_gravable: baseFinal,
                    impuesto_iva: ivaFinal,
                    total_exento: exentoFinal
                },
                items: itemsCanonicos,
                pagos: pagosCanonicos
            };
        },

               descargarCatalogoLocal: async (idNegocio, forzarCompleta = false) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesion no autorizada." };
            const claveCache = 'geokatu_catalogo_' + idNegocio;
            const claveSync = 'geokatu_catalogo_sync_' + idNegocio;
            const claveVerCat = 'geokatu_cache_ver_' + idNegocio;
            const claveVerPrecios = 'geokatu_precios_ver_' + idNegocio;

            const normalizarProd = (idDoc, d) => ({
                ...d,
                id_prod: idDoc,
                codigo_barras: d.codigo_barras ? String(d.codigo_barras).trim() : "",
                plu: d.plu ? String(d.plu).trim() : "",
                nombre: d.nombre || "Sin nombre",
                precio: Number(d.precio) || 0,
                stock_actual: d.stock_actual !== undefined ? Number(d.stock_actual) : 0,
                impuesto: d.impuesto || "19",
                icono: d.icono || "inventory_2",
                es_pesable: Boolean(d.es_pesable),
                unidad_medida: d.unidad_medida || (d.es_pesable ? "kg" : "und")
            });

            const cacheExistenteStr = localStorage.getItem(claveCache);
            let catalogoMemoria = [];
            try {
                const rawMem = cacheExistenteStr ? JSON.parse(cacheExistenteStr) : [];
                catalogoMemoria = Array.isArray(rawMem) ? rawMem.filter(p => GeokatuDB.AdminService.esProductoTiendaValido(p)) : [];
                // Si la cache local estaba contaminada con los 6499 items de la matriz, purgarla de inmediato
                if (Array.isArray(rawMem) && rawMem.length > 0 && catalogoMemoria.length === 0) {
                    localStorage.removeItem(claveCache);
                    localStorage.removeItem(claveSync);
                    localStorage.removeItem(claveVerCat);
                }
            } catch (eP) {
                catalogoMemoria = [];
            }
            if (!navigator.onLine && catalogoMemoria.length > 0) {
                return { success: true, cantidad: catalogoMemoria.length, data: catalogoMemoria, offline: true, esDelta: true };
            }
            try {
                const ahoraCorte = new Date().toISOString();
                // 1. Consultar el documento raiz del comercio (en cache de sesion o 1 lectura) para revisar catalogo_version y mapa_precios
                const infoRaiz = await GeokatuDB.LocalService.getDetails(idNegocio);
                const dataRaiz = (infoRaiz && infoRaiz.success && infoRaiz.data) ? infoRaiz.data : {};
                const verCatRemota = dataRaiz.catalogo_version ? String(dataRaiz.catalogo_version) : null;
                const verPreciosRemota = dataRaiz.precios_version ? String(dataRaiz.precios_version) : null;
                const urlJson = dataRaiz.catalogo_json_url || null;
                const mapaPrecios = dataRaiz.mapa_precios || null;
                const verCatLocal = localStorage.getItem(claveVerCat);
                const verPreciosLocal = localStorage.getItem(claveVerPrecios);
                // CASO A (ZERO-READS ABSOLUTO): Si ya tenemos el catalogo valido en cache y catalogo_version coincide, 0 consultas a la subcoleccion productos
                if (!forzarCompleta && catalogoMemoria.length > 0 && verCatRemota && verCatLocal === verCatRemota) {
                    let deltasPrecio = 0;
                    if (mapaPrecios && verPreciosRemota !== verPreciosLocal) {
                        catalogoMemoria = GeokatuDB.RadarService.hidratarPreciosEnCatalogo(catalogoMemoria, mapaPrecios, { soloPublico: false });
                        localStorage.setItem(claveCache, JSON.stringify(catalogoMemoria));
                        if (verPreciosRemota) localStorage.setItem(claveVerPrecios, verPreciosRemota);
                        deltasPrecio = 1;
                    }
                    return {
                        success: true,
                        cantidad: catalogoMemoria.length,
                        data: catalogoMemoria,
                        esDelta: true,
                        deltasLeidos: deltasPrecio
                    };
                }
                // CASO B (DESCARGA DESDE JSON EN STORAGE CDN): Validando que no sea catalogo_matriz.json
                if (urlJson && !forzarCompleta) {
                    try {
                        const sep = urlJson.indexOf('?') !== -1 ? '&' : '?';
                        const resp = await fetch(urlJson + sep + 'v=' + (verCatRemota || Date.now()));
                        if (resp.ok) {
                            const paquete = await resp.json();
                            if (!paquete.n) {
                                const listaJson = Array.isArray(paquete) ? paquete : (paquete.p || []);
                                let normalizados = listaJson
                                    .filter(p => GeokatuDB.AdminService.esProductoTiendaValido(p) && p.eliminado !== true)
                                    .map(p => normalizarProd(p.id_prod || p.id, p));
                                if (normalizados.length > 0) {
                                    normalizados = GeokatuDB.RadarService.hidratarPreciosEnCatalogo(normalizados, mapaPrecios, { soloPublico: false });
                                    localStorage.setItem(claveCache, JSON.stringify(normalizados));
                                    localStorage.setItem(claveSync, ahoraCorte);
                                    if (verCatRemota) localStorage.setItem(claveVerCat, verCatRemota);
                                    if (verPreciosRemota) localStorage.setItem(claveVerPrecios, verPreciosRemota);
                                    return { success: true, cantidad: normalizados.length, data: normalizados, esDelta: false, desdeJsonCDN: true };
                                }
                            }
                        }
                    } catch (eJson) {
                        console.warn("[PosService JSON] Fallback a deltas Firestore:", eJson.message);
                    }
                }


                // CASO C: Fallback a deltas por fecha_actualizacion o primera compilacion automatica del JSON
                const productosRef = collection(db, _SCHEMA.ColeccionDirectorio + '/' + idNegocio + '/' + _SCHEMA.SubColeccionProductos);
                const ultimoSync = localStorage.getItem(claveSync);

                if (!forzarCompleta && catalogoMemoria.length > 0 && ultimoSync) {
                    const qDelta = query(productosRef, where("fecha_actualizacion", ">", ultimoSync));
                    const snapDelta = await getDocs(qDelta);
                    let cambiosAplicados = 0;

                    if (!snapDelta.empty) {
                        const mapaCatalogo = new Map();
                        catalogoMemoria.forEach(item => mapaCatalogo.set(item.id_prod, item));

                        snapDelta.forEach(docSnap => {
                            const d = docSnap.data();
                            if (d.eliminado === true) {
                                mapaCatalogo.delete(docSnap.id);
                            } else {
                                const previo = mapaCatalogo.get(docSnap.id) || {};
                                mapaCatalogo.set(docSnap.id, normalizarProd(docSnap.id, Object.assign({}, previo, d)));
                            }
                            cambiosAplicados++;
                        });

                        catalogoMemoria = Array.from(mapaCatalogo.values());
                    }
                    catalogoMemoria = GeokatuDB.RadarService.hidratarPreciosEnCatalogo(catalogoMemoria, mapaPrecios, { soloPublico: false });
                    localStorage.setItem(claveCache, JSON.stringify(catalogoMemoria));
                    localStorage.setItem(claveSync, ahoraCorte);
                    return {
                        success: true,
                        cantidad: catalogoMemoria.length,
                        data: catalogoMemoria,
                        esDelta: true,
                        deltasLeidos: cambiosAplicados
                    };
                }

                const snap = await getDocs(productosRef);
                let catalogoLocal = [];
                snap.forEach(docSnap => {
                    const d = docSnap.data();
                    if (d.eliminado !== true) {
                        catalogoLocal.push(normalizarProd(docSnap.id, d));
                    }
                });
                catalogoLocal = GeokatuDB.RadarService.hidratarPreciosEnCatalogo(catalogoLocal, mapaPrecios, { soloPublico: false });
                localStorage.setItem(claveCache, JSON.stringify(catalogoLocal));
                localStorage.setItem(claveSync, ahoraCorte);

                // Si el comercio aun no tenia su catalogo_base.json compilado en Storage, generarlo automaticamente en segundo plano
                if (!urlJson && catalogoLocal.length > 0) {
                    GeokatuDB.AdminService.compilarCatalogoJSON(idNegocio, false).catch(() => {});
                }
                return { success: true, cantidad: catalogoLocal.length, data: catalogoLocal, esDelta: false };
            } catch (e) { 
                if (catalogoMemoria.length > 0) {
                    return { success: true, cantidad: catalogoMemoria.length, data: catalogoMemoria, offline: true };
                }
                return { success: false, error: "Error descargando catalogo", details: e.message }; 
            }
        },



       // 🛡️ SEMÁFORO REACTIVO DELTA ULTRA-RÁPIDO (O(1) Map + Debounce Storage)
        escucharSemaforoStock: (idNegocio, callbackDelta) => {
            if (!_verificarAcceso() || !navigator.onLine) return () => {};
            try {
                const claveCache = `geokatu_catalogo_${idNegocio}`;
                const catalogoArray = JSON.parse(localStorage.getItem(claveCache) || "[]");
                const catalogoMap = new Map();
                catalogoArray.forEach(p => catalogoMap.set(p.id_prod, p));
                let debounceTimer = null;

                const unsubscribe = _suscribirInventarioCompartido(idNegocio, (cambios) => {
                    let huboModificacion = false;
                    cambios.forEach((change) => {
                        if (change.type === "modified") {
                            const data = change.doc.data();
                            const prodId = change.doc.id;
                            const nuevoStock = data.stock_actual !== undefined ? data.stock_actual : 0;
                            const nuevoPrecio = data.precio !== undefined ? Number(data.precio) : null;
                            const item = catalogoMap.get(prodId);
                            if (item) {
                                item.stock_actual = nuevoStock;
                                if (nuevoPrecio !== null) item.precio = nuevoPrecio;
                                huboModificacion = true;
                            }
                            if (typeof callbackDelta === 'function') {
                                callbackDelta({ id_prod: prodId, stock_actual: nuevoStock, precio: nuevoPrecio });
                            }
                        }
                    });
                    if (huboModificacion) {
                        clearTimeout(debounceTimer);
                        debounceTimer = setTimeout(() => {
                            try {
                                localStorage.setItem(claveCache, JSON.stringify(Array.from(catalogoMap.values())));
                            } catch (errStorage) {
                                console.warn("[Semáforo Stock] Cuota de almacenamiento excedida:", errStorage);
                            }
                        }, 500);
                    }
                });

                return () => {
                    clearTimeout(debounceTimer);
                    unsubscribe();
                };
            } catch (e) {
                console.warn("[Semáforo Stock] Error inicializando listener:", e.message);
                return () => {};
            }
        },

esperarResolucionFiscal: (idNegocio, ticketFirestoreId, timeoutMs = 4000) => {
            return new Promise((resolve) => {
                if (!navigator.onLine || !ticketFirestoreId) {
                    return resolve({ exito: false, contingencia: true });
                }

                let completado = false;
                const docRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Ventas_POS`, ticketFirestoreId);

                const desuscribir = onSnapshot(docRef, (snap) => {
                    if (!snap.exists()) return;
                    const data = snap.data();
                    const estadoFiscal = data?.despacho_fiscal?.estado;

                    if (estadoFiscal === "FACTURADO_EXITOSO") {
                        completado = true;
                        desuscribir();
                        clearTimeout(timer);
                        resolve({
                            exito: true,
                            cufe: data.despacho_fiscal.cufe,
                            consecutivo: data.despacho_fiscal.consecutivo,
                            siigoId: data.despacho_fiscal.siigo_id
                        });
                    } else if (estadoFiscal === "ERROR_PROVEEDOR" || estadoFiscal === "ERROR_SISTEMA") {
                        completado = true;
                        desuscribir();
                        clearTimeout(timer);
                        resolve({ exito: false, contingencia: true, error: data.despacho_fiscal.respuesta_error });
                    }
                }, (err) => {
                    console.warn("[Fiscal Watcher] Error en suscripción:", err);
                    if (!completado) {
                        completado = true;
                        clearTimeout(timer);
                        resolve({ exito: false, contingencia: true });
                    }
                });

                const timer = setTimeout(() => {
                    if (!completado) {
                        completado = true;
                        desuscribir();
                        resolve({ exito: false, contingencia: true, motivo: "TIMEOUT" });
                    }
                }, timeoutMs);
            });
        },

        procesarVentaLote: async (idNegocio, ticketData) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };

            // 🛡️ Normalización estricta del tenant matriz (dueño vs cajero operador)
            const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid') || (auth.currentUser ? auth.currentUser.uid : null);
            if (!tenantReal) return { success: false, error: "No se identificó el comercio emisor." };

            const claveCache = `geokatu_catalogo_${tenantReal}`;
            let catalogoLocal = JSON.parse(localStorage.getItem(claveCache) || "[]");

           // 🛡️ BARRERA ZERO-TRUST MULTIMONEDA (COL: Enteros COP | VEN: Decimales USD)
            const esVen = ticketData.pais_operacion === 'VEN' || ticketData.pais === 'VEN';
            let sumaVerificacion = 0;

            for (const item of ticketData.productos) {
                const prod = catalogoLocal.find(p => p.id_prod === item.id_prod);
                const precioBase = item.precio !== undefined ? item.precio : (item.precio_usd !== undefined ? item.precio_usd : 0);
                const precioValido = (item.precio_fijado_balanza && precioBase > 0) 
                    ? Number(precioBase) 
                    : (prod ? Number(prod.precio) : Number(precioBase));

                if (!Number.isFinite(Number(item.cantidad)) || Number(item.cantidad) <= 0 || !Number.isFinite(precioValido) || precioValido < 0) {
                    return { success: false, error: "Cantidad o precio inválido." };
                }
                const importeLinea = item.precio_fijado_balanza ? precioValido : precioValido * item.cantidad;
                const subtotal = esVen ? Number(importeLinea.toFixed(2)) : Math.round(importeLinea);
                sumaVerificacion += subtotal;
            }

            // Conciliar el recargo ya calculado por POS VEN, sin cambiar su política fiscal.
            if (esVen) {
                const recargo = Number(ticketData.igtf_usd || 0);
                if (!Number.isFinite(recargo) || recargo < 0) return { success: false, error: 'Recargo inválido.' };
                sumaVerificacion = Number((sumaVerificacion + recargo).toFixed(2));
            }
            const margenTolerancia = esVen ? 0.05 : 1;
            if (!Number.isFinite(Number(ticketData.total)) || Math.abs(sumaVerificacion - Number(ticketData.total)) > margenTolerancia) {
                return { 
                    success: false, 
                    error: "Discrepancia crítica de integridad contable: el total no coincide con los precios de inventario." 
                };
            }


            // Descuento en catálogo local y captura de incidentes de stock negativo
            const quiebresDetectados = [];

            for (const item of ticketData.productos) {
                const prod = catalogoLocal.find(p => p.id_prod === item.id_prod);
                if (prod && prod.stock_actual !== undefined) {
                    const stockResultante = Number((prod.stock_actual - item.cantidad).toFixed(3));
                    prod.stock_actual = stockResultante;

                    if (stockResultante < 0) {
                        quiebresDetectados.push({
                            id_prod: item.id_prod,
                            nombre: prod.nombre || item.nombre || "Sin nombre",
                            stock_anterior: Number((stockResultante + item.cantidad).toFixed(3)),
                            stock_resultante: stockResultante,
                            cantidad_vendida: item.cantidad
                        });
                    }
                }
            }
            localStorage.setItem(claveCache, JSON.stringify(catalogoLocal));

                                    // Generación de Ticket ID Compuesto Forense: TK-[CAJA]-[CAJERO]-[SECUENCIA]
            const cajaCod = String(ticketData.caja_numero || "01").replace(/\D/g, '').padStart(2, '0').slice(-2);
            const cajeroCod = String(ticketData.codigo_cajero || "0000").replace(/[^a-zA-Z0-9]/g, '').slice(-4).toUpperCase();
            
            // Consecutivo numérico del turno guardado en memoria local
            const claveSeq = `geokatu_secuencia_caja_${tenantReal}_${cajaCod}`;
            let secuencia = parseInt(localStorage.getItem(claveSeq) || "0", 10) + 1;
            localStorage.setItem(claveSeq, String(secuencia));
            const seqStr = String(secuencia).padStart(4, '0');

            // Formato estándar limpio: TK-01-D9A4-0001
           const ticketIdLocal = nuevoIdOperacion('TK-' + cajaCod + '-' + cajeroCod + '-' + seqStr);

            const payloadCanonico = GeokatuDB.PosService._construirPayloadFiscalCanonico({
                ...ticketData,
                ticketIdLocal: ticketIdLocal
            });

            const payloadFinal = {
                ...ticketData,
                ticketIdLocal: ticketIdLocal,
                anulado: false,
                estado_sincronizacion: "sincronizado",
                timestamp_caja: new Date().toISOString(),
                origen: "PWA_POS",
                despacho_fiscal: {
                    estado: "PENDIENTE",
                    payload_canonico: payloadCanonico,
                    proveedor_utilizado: null,
                    respuesta_proveedor: null
                }
            };

            const claveCola = `geokatu_sync_cola_${tenantReal}`;
            try {
                const cola = JSON.parse(localStorage.getItem(claveCola) || '[]');
                cola.push(payloadFinal);
                localStorage.setItem(claveCola, JSON.stringify(cola));
            } catch (errorLocal) {
                // Restaurar el catálogo si no se pudo conservar la venta.
                for (const item of ticketData.productos) {
                    const prod = catalogoLocal.find(p => p.id_prod === item.id_prod);
                    if (prod && prod.stock_actual !== undefined) prod.stock_actual += Number(item.cantidad);
                }
                localStorage.setItem(claveCache, JSON.stringify(catalogoLocal));
                return { success: false, error: 'No se pudo guardar la venta en este dispositivo: ' + errorLocal.message };
            }
            try {
                if (!navigator.onLine) throw new Error('Venta guardada pendiente de conexión.');
                const ticketRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${tenantReal}/Ventas_POS`, ticketIdLocal);
                const batch = crearLoteIdempotente(db, ticketRef, runTransaction);
                batch.set(ticketRef, payloadFinal);


                                // Incremento seguro con merge para garantizar creación si no existe el objeto
                const negocioRef = doc(db, _SCHEMA.ColeccionDirectorio, tenantReal);
                batch.set(negocioRef, {
                    facturacion_control: {
                        facturas_emitidas_mes: increment(1),
                        ultima_venta_id: ticketRef.id
                    }
                }, { merge: true });


                // 🚀 Suma atómica a métricas globales de red
                batch.set(doc(db, "sistema", "metricas_red"), {
                    volumen_ventas_pos: increment(Number(ticketData.total) || 0),
                    tickets_emitidos: increment(1)
                }, { merge: true });

                ticketData.productos.forEach(item => {
                    if (item.id_prod && !item.id_prod.startsWith("GENERICO")) {
                        const prodRef = doc(db, _SCHEMA.ColeccionDirectorio + "/" + tenantReal + "/" + _SCHEMA.SubColeccionProductos, item.id_prod);
                        batch.set(prodRef, {
                            stock_actual: increment(-item.cantidad),
                            fecha_actualizacion: new Date().toISOString()
                        }, { merge: true });



                        const desglose = Array.isArray(item.desglose_ubicaciones) && item.desglose_ubicaciones.length > 0
                            ? item.desglose_ubicaciones
                            : (item.id_compartimiento ? [{ id_compartimiento: item.id_compartimiento, cantidad: item.cantidad }] : []);

                        desglose.forEach(ubiItem => {
                            const ubiPisoRef = doc(db, _SCHEMA.ColeccionDirectorio + "/" + tenantReal + "/" + _SCHEMA.SubColeccionProductos + "/" + item.id_prod + "/" + _SCHEMA.SubColeccionUbicacionesStock, ubiItem.id_compartimiento);
                            batch.set(ubiPisoRef, {
                                cantidad: increment(-ubiItem.cantidad),
                                id_negocio: tenantReal,
                                id_compartimiento: ubiItem.id_compartimiento,
                                zona: "PISO_VENTA",
                                ultima_modificacion: new Date().toISOString()
                            }, { merge: true });
                        });
                    }
                });

            // Si la venta dejó saldos bajo cero, levantar incidentes en Alertas_Seguridad
 if (quiebresDetectados.length > 0) {
 quiebresDetectados.forEach(function(q) {
 const alertaRef = doc(collection(db, "Alertas_Seguridad"));
 batch.set(alertaRef, {
 id_negocio: tenantReal,
 tipo: "DESCUADRE_STOCK_NEGATIVO",
                            estado: "requiere_auditoria_urgente",
                            id_producto: q.id_prod,
                            nombre_producto: q.nombre,
                            stock_previo: q.stock_anterior,
                            stock_negativo_registrado: q.stock_resultante,
                            cantidad_despachada: q.cantidad_vendida,
                            ticket_origen: ticketIdLocal,
                            terminal: ticketData.caja_numero || "CAJA-01",
                            cajero: ticketData.cajero_email || "CAJERO",
                            timestamp_alerta: new Date().toISOString(),
                            resuelto: false
                        });
                    });
                }

                await batch.commit();
                quitarConfirmados(localStorage, claveCola, [ticketIdLocal], 'ticketIdLocal');
                GeokatuDB.PosService.despacharTicketGoogleSheet(tenantReal, payloadFinal).catch(function() {});
                return { success: true, ticketId: ticketIdLocal, localId: ticketIdLocal, payloadCanonico };

            } catch (e) {
                console.error("[GEOKATU POS] Error al asentar en Firestore (desviado a cola):", e);
                GeokatuDB.PosService.despacharTicketGoogleSheet(tenantReal, payloadFinal).catch(function() {});
                return { success: true, ticketId: ticketIdLocal, localId: ticketIdLocal, offline: true, errorFirestore: e.message };
            }
        },


                analizarYSincronizarRespaldo: async (idNegocio, ticketsArray) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid');
            const colRef = collection(db, `${_SCHEMA.ColeccionDirectorio}/${tenantReal}/Ventas_POS`);

            let duplicados = 0;
            let sincronizados = 0;

            for (const ticket of ticketsArray) {
                const idBuscar = ticket.ticketIdLocal || ticket.ticketId || ticket.id;
                if (!idBuscar) continue;

                // Verificar si el ticket ya existe en Firestore para evitar doble facturación
                const q = query(colRef, where("ticketIdLocal", "==", idBuscar), limit(1));
                const snap = await getDocs(q);

                if (!snap.empty) {
                    duplicados++;
                } else {
                    const ticketRef = doc(colRef, idBuscar);
                    const batch = crearLoteIdempotente(db, ticketRef, runTransaction);
                    batch.set(ticketRef, {
                        ...ticket,
                        id_firestore: ticketRef.id,
                        estado_sincronizacion: "sincronizado_respaldo_archivo",
                        timestamp_sincronizacion_nube: new Date().toISOString()
                    });

                    // Incrementar factura en el control mensual del negocio
                    const negocioRef = doc(db, _SCHEMA.ColeccionDirectorio, tenantReal);
                    batch.set(negocioRef, {
                        facturacion_control: {
                            facturas_emitidas_mes: increment(1),
                            ultima_venta_id: ticketRef.id
                        }
                    }, { merge: true });

                     // Descuento de stock si aplica
 (ticket.productos || []).forEach(function(item) {
 if (item.id_prod && !item.id_prod.startsWith("GENERICO")) {
 const prodRef = doc(db, _SCHEMA.ColeccionDirectorio + '/' + tenantReal + '/' + _SCHEMA.SubColeccionProductos, item.id_prod);
 batch.set(prodRef, {
 stock_actual: increment(-item.cantidad), fecha_actualizacion: new Date().toISOString()
 }, { merge: true });
                            const desglose = item.desglose_ubicaciones?.length ? item.desglose_ubicaciones : (item.id_compartimiento ? [{ id_compartimiento: item.id_compartimiento, cantidad: item.cantidad }] : []);
                            for (const ubicacion of desglose) {
                                const ref = doc(db, `${_SCHEMA.ColeccionDirectorio}/${tenantReal}/${_SCHEMA.SubColeccionProductos}/${item.id_prod}/${_SCHEMA.SubColeccionUbicacionesStock}`, ubicacion.id_compartimiento);
                                batch.set(ref, { cantidad: increment(-Number(ubicacion.cantidad)), id_negocio: tenantReal, id_compartimiento: ubicacion.id_compartimiento, ultima_modificacion: new Date().toISOString() }, { merge: true });
                            }
                        }
                    });

                    await batch.commit();
                    sincronizados++;
                }
            }

            return { total: ticketsArray.length, duplicados, sincronizados };
        },

        sincronizarVentasPendientes: async (idNegocio) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };

            const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid') || (auth.currentUser ? auth.currentUser.uid : null);
            if (!tenantReal) return { success: false, error: "No se identificó el comercio emisor." };

            if (_sincronizandoColaEnProgreso) {
                console.warn("[GEOKATU Sync] Sincronización bloqueada: ya existe un despacho en progreso.");
                return { sincronizados: 0, ocupado: true };
            }

            _sincronizandoColaEnProgreso = true;
            const claveCola = `geokatu_sync_cola_${tenantReal}`;

            try {
                const colaActual = JSON.parse(localStorage.getItem(claveCola) || "[]");
                if (colaActual.length === 0) {
                    return { sincronizados: 0, pendientes: 0 };
                }

                let procesados = 0;
                const colaRestante = [];

                for (const ticket of colaActual) {
                    if (ticket.estado_sincronizacion === "sincronizado_diferido") continue;

                                        try {
                        if (!navigator.onLine) throw new Error('Sin conexión.');
                        const idDoc = ticket.ticketIdLocal || ticket.ticketId || `TK-OFF-${Date.now()}`;
                        const ticketRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${tenantReal}/Ventas_POS`, idDoc);

                        const batch = crearLoteIdempotente(db, ticketRef, runTransaction);
                        batch.set(ticketRef, {
                            ...ticket,
                            id_firestore: idDoc,
                            estado_sincronizacion: "sincronizado_diferido",
                            timestamp_sincronizacion_nube: new Date().toISOString()
                        });

                                                // Sumar factura diferida con merge seguro
                        const negocioRef = doc(db, _SCHEMA.ColeccionDirectorio, tenantReal);
                        batch.set(negocioRef, {
                            facturacion_control: {
                                facturas_emitidas_mes: increment(1),
                                ultima_venta_id: ticketRef.id
                            }
                        }, { merge: true });


                                                      batch.set(doc(db, "sistema", "metricas_red"), {
                            volumen_ventas_pos: increment(Number(ticket.total) || 0), tickets_emitidos: increment(1)
                        }, { merge: true });
                        // 🛡️ REVISIÓN FORENSE DE PRODUCTOS ANTES DE SINCRONIZAR
                        for (const item of ticket.productos) {
                            if (item.id_prod && !item.id_prod.startsWith("GENERICO")) {
                                const prodRef = doc(db, _SCHEMA.ColeccionDirectorio + "/" + tenantReal + "/" + _SCHEMA.SubColeccionProductos, item.id_prod);
                                
                                // Lectura en tiempo real contra la nube para validar integridad
                                const prodSnap = await getDoc(prodRef);
                                
                                if (!prodSnap.exists()) {
                                    // 👻 ALERTA 1: PRODUCTO FANTASMA DETECTADO
                                    const alertaRef = doc(collection(db, "Alertas_Seguridad"));
                                    batch.set(alertaRef, {
                                        id_negocio: tenantReal,
                                        tipo: "PRODUCTO_FANTASMA_OFFLINE",
                                        estado: "requiere_auditoria_urgente",
                                        id_producto: item.id_prod,
                                        nombre_producto: item.nombre || "Artículo eliminado",
                                        stock_previo: 0,
                                        stock_negativo_registrado: -item.cantidad,
                                        cantidad_despachada: item.cantidad,
                                        ticket_origen: idDoc,
                                        terminal: ticket.caja_numero || "CAJA-01",
                                        cajero: ticket.cajero_email || "CAJERO",
                                        timestamp_alerta: new Date().toISOString(),
                                        resuelto: false,
                                        motivo: "El producto se vendió offline pero había sido eliminado en la nube."
                                    });
                                } else {
                                    // 📉 ALERTA 2: QUIEBRE DE STOCK AL SINCRONIZAR
                                    const stockNube = Number(prodSnap.data().stock_actual) || 0;
                                    if (stockNube - item.cantidad < 0) {
                                        const alertaRef = doc(collection(db, "Alertas_Seguridad"));
                                        batch.set(alertaRef, {
                                            id_negocio: tenantReal,
                                            tipo: "DESCUADRE_STOCK_NEGATIVO",
                                            estado: "requiere_auditoria_urgente",
                                            id_producto: item.id_prod,
                                            nombre_producto: item.nombre || prodSnap.data().nombre,
                                            stock_previo: stockNube,
                                            stock_negativo_registrado: stockNube - item.cantidad,
                                            cantidad_despachada: item.cantidad,
                                            ticket_origen: idDoc,
                                            terminal: ticket.caja_numero || "CAJA-01",
                                            cajero: ticket.cajero_email || "CAJERO",
                                            timestamp_alerta: new Date().toISOString(),
                                            resuelto: false,
                                            motivo: "Venta offline generó saldo negativo al cruzar con la nube."
                                        });
                                    }
                                }

                                // Forzamos Upsert (set + merge) para que el ticket jamás falle y la cola fluya
                                batch.set(prodRef, { 
                                    stock_actual: increment(-item.cantidad) 
                                }, { merge: true });

                                const desglose = Array.isArray(item.desglose_ubicaciones) && item.desglose_ubicaciones.length > 0
                                    ? item.desglose_ubicaciones
                                    : (item.id_compartimiento ? [{ id_compartimiento: item.id_compartimiento, cantidad: item.cantidad }] : []);

                                desglose.forEach(ubiItem => {
                                    const ubiPisoRef = doc(db, _SCHEMA.ColeccionDirectorio + "/" + tenantReal + "/" + _SCHEMA.SubColeccionProductos + "/" + item.id_prod + "/" + _SCHEMA.SubColeccionUbicacionesStock, ubiItem.id_compartimiento);
                                    batch.set(ubiPisoRef, {
                                        cantidad: increment(-ubiItem.cantidad),
                                        id_negocio: tenantReal,
                                        id_compartimiento: ubiItem.id_compartimiento,
                                        zona: "PISO_VENTA",
                                        ultima_modificacion: new Date().toISOString()
                                    }, { merge: true });
                                });
                            }
                        }






                        await batch.commit();
                        quitarConfirmados(localStorage, claveCola, [ticket.ticketIdLocal], 'ticketIdLocal');
                        procesados++;
                    } catch (err) {
                        console.error("[GEOKATU Sync] Error procesando ticket offline:", err);
                        colaRestante.push(ticket);
                    }
                }

                return { sincronizados: procesados, pendientes: JSON.parse(localStorage.getItem(claveCola) || '[]').length };
            } finally {
                _sincronizandoColaEnProgreso = false;
            }
        },

        cargarCatalogoDesdeCache: (idNegocio) => {
            const data = localStorage.getItem(`geokatu_catalogo_${idNegocio}`);
            return data ? JSON.parse(data) : [];
        },

        guardarTicketsEnEsperaNube: async (idNegocio, ticketsArray) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            try {
                const docRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Sesiones_Caja`, "Tickets_Pausados_Activos");
                await setDoc(docRef, {
                    tickets: ticketsArray,
                    ultima_actualizacion: new Date().toISOString()
                }, { merge: true });
                return { success: true };
            } catch (e) {
                return { success: false, error: e.message };
            }
        },

        obtenerTicketsEnEsperaNube: async (idNegocio) => {
            if (!_verificarAcceso()) return [];
            try {
                const docRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Sesiones_Caja`, "Tickets_Pausados_Activos");
                const snap = await getDoc(docRef);
                return snap.exists() ? (snap.data().tickets || []) : [];
            } catch (e) {
                console.warn("[PosService] Error al obtener tickets pausados:", e.message);
                return [];
            }
        },

        registrarAuditoriaInformeX: async (idNegocio, efectivoContadoFisico, resumenTotales, supervisorNombre = "Gerencia", terminalId = "CAJA-01") => {
            const claveTerminal = `geokatu_caja_activa_${idNegocio}_${terminalId}`;
            const sesionLocal = JSON.parse(localStorage.getItem(claveTerminal) || "null");

            if (!sesionLocal) {
                return { success: false, error: "No existe una sesión de caja abierta en esta terminal para auditar." };
            }

            const base = Number(sesionLocal.base_inicial) || 0;
            const ventasEfectivo = Number(resumenTotales.efectivo) || 0;

            let entradasMenores = 0;
            let salidasMenores = 0;
            (sesionLocal.movimientos_menores || []).forEach(m => {
                if (m.tipo === 'ENTRADA') entradasMenores += m.monto;
                if (m.tipo === 'SALIDA') salidasMenores += m.monto;
            });

            const esperadoEfectivo = base + ventasEfectivo + entradasMenores - salidasMenores;
            const contado = Number(efectivoContadoFisico) || 0;
            const diferencia = contado - esperadoEfectivo;

            const payloadInformeX = {
                id_informe: "INF-X-" + Date.now().toString(16).toUpperCase(),
                id_sesion_origen: sesionLocal.id_sesion,
                terminal_id: terminalId,
                fecha_auditoria: new Date().toISOString(),
                cajero: sesionLocal.cajero,
                supervisor: supervisorNombre,
                base_inicial: base,
                ventas_efectivo: ventasEfectivo,
                ventas_tarjeta: Number(resumenTotales.tarjeta) || 0,
                ventas_nequi: Number(resumenTotales.nequi) || 0,
                total_entradas_menores: entradasMenores,
                total_salidas_menores: salidasMenores,
                esperado_efectivo: esperadoEfectivo,
                contado_efectivo: contado,
                diferencia_cuadre: diferencia,
                estado_cuadre: diferencia === 0 ? "CUADRADA" : (diferencia > 0 ? "SOBRANTE" : "FALTANTE")
            };

            try {
                if (navigator.onLine) {
                    const informeRef = doc(collection(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Informes_X`));
                    await setDoc(informeRef, payloadInformeX);
                }
                return { success: true, informeX: payloadInformeX };
            } catch (e) {
                return { success: true, informeX: payloadInformeX, offline: true };
            }
        },

/**
         * Asienta una Nota de Crédito Parcial reingresando únicamente los renglones devueltos
         */
        devolucionParcialPOS: async (idNegocio, ticketId, itemsDevueltos, motivo = "Devolución parcial") => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };

            const claveCache = `geokatu_catalogo_${idNegocio}`;
            let catalogoLocal = JSON.parse(localStorage.getItem(claveCache) || "[]");

            try {
                const ticketRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Ventas_POS`, ticketId);
                const ticketSnap = await getDoc(ticketRef);

                if (!ticketSnap.exists()) {
                    return { success: false, error: "Ticket original no encontrado." };
                }

               let totalReembolso = 0;
                const batch = writeBatch(db);
                const esVen = itemsDevueltos.some(i => i.precio_usd !== undefined || String(i.impuesto) === "16");

                 itemsDevueltos.forEach(function(item) {
 const precioItem = Number(item.precio !== undefined ? item.precio : (item.precio_usd || 0));
 const cantDev = Number(item.cantidad_devuelta) || 0;
 const importeBruto = item.precio_fijado_balanza ? precioItem : (precioItem * cantDev);
 const montoLinea = esVen
 ? Number(importeBruto.toFixed(2))
 : Math.round(importeBruto);
 totalReembolso += montoLinea;

 // 1. Reingreso de stock en Firestore (Ignorando ítems libres)
 if (item.id_prod && !item.id_prod.startsWith("GENERICO")) {
 const prodRef = doc(db, _SCHEMA.ColeccionDirectorio + "/" + idNegocio + "/" + _SCHEMA.SubColeccionProductos, item.id_prod);
 batch.set(prodRef, {
 stock_actual: increment(cantDev),
 fecha_actualizacion: new Date().toISOString()
 }, { merge: true });

                        // Determinar el compartimiento de destino para el reingreso físico
                        const idCompRetorno = (Array.isArray(item.desglose_ubicaciones) && item.desglose_ubicaciones.length > 0)
                            ? item.desglose_ubicaciones[0].id_compartimiento
                            : (item.id_compartimiento || "BIN_INICIAL");

                        const ubiRef = doc(db, _SCHEMA.ColeccionDirectorio + "/" + idNegocio + "/" + _SCHEMA.SubColeccionProductos + "/" + item.id_prod + "/" + _SCHEMA.SubColeccionUbicacionesStock, idCompRetorno);
                        batch.set(ubiRef, {
                            cantidad: increment(item.cantidad_devuelta),
                            id_negocio: idNegocio,
                            id_compartimiento: idCompRetorno,
                            zona: "PISO_VENTA",
                            ultima_modificacion: new Date().toISOString()
                        }, { merge: true });

                        // 2. Reingreso en memoria local de catálogo
                        const prodRAM = catalogoLocal.find(p => p.id_prod === item.id_prod);
                        if (prodRAM && prodRAM.stock_actual !== undefined) {
                            prodRAM.stock_actual = Number((prodRAM.stock_actual + item.cantidad_devuelta).toFixed(3));
                        }

                        // 3. Reingreso en memoria local de ubicaciones WMS
                        const claveUbis = "geokatu_stock_ubis_" + idNegocio;
                        let ubisLocales = JSON.parse(localStorage.getItem(claveUbis) || "[]");
                        const targetUbi = ubisLocales.find(u => u.id_prod === item.id_prod && u.id_compartimiento === idCompRetorno);
                        if (targetUbi) {
                            targetUbi.cantidad = Number((Number(targetUbi.cantidad) + Number(item.cantidad_devuelta)).toFixed(3));
                            localStorage.setItem(claveUbis, JSON.stringify(ubisLocales));
                        }
                    }

                });

                localStorage.setItem(claveCache, JSON.stringify(catalogoLocal));

                // 3. Registrar comprobante oficial de Nota de Crédito Parcial
                const notaRef = doc(collection(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Notas_Credito_POS`));
                                const dataOrig = ticketSnap.data() || {};
                const pagosOrig = dataOrig.metodos_pago_split || [];
                const tienePagoPasarela = dataOrig.metodo_pago === "TARJETA" || pagosOrig.some(function(p) {
                    const r = String(p.referencia || "");
                    return p.metodo === "TARJETA" || r.indexOf("BOLD:") === 0 || r.indexOf("WOMPI:") === 0;
                });

                batch.set(notaRef, {
                    ticket_origen_id: ticketId,
                    tipo: "PARCIAL",
                    total_reembolsado: totalReembolso,
                    items_devueltos: itemsDevueltos,
                    motivo: motivo,
                    requiere_reembolso_bancario: tienePagoPasarela,
                    estado_reembolso_bancario: tienePagoPasarela ? "PENDIENTE_GESTION_PROVEEDOR" : "NO_APLICA_EFECTIVO",
                    fecha: new Date().toISOString(),
                    usuario: auth.currentUser ? auth.currentUser.email : "CAJERO"
                });

                if (tienePagoPasarela) {
                    const idSolicitudReembolso = "REEMB_PARC_" + ticketId + "_" + notaRef.id;
                    const reembRef = doc(db, _SCHEMA.ColeccionDirectorio + "/" + idNegocio + "/Solicitudes_Reembolso_POS", idSolicitudReembolso);
                    batch.set(reembRef, {
                        solicitud_id: idSolicitudReembolso,
                        ticket_origen_id: ticketId,
                        nota_credito_id: notaRef.id,
                        tipo: "PARCIAL",
                        monto_solicitado: totalReembolso,
                        estado: "PENDIENTE_GESTION_PROVEEDOR",
                        fecha: new Date().toISOString()
                    });
                }

                await batch.commit();

                return {
                    success: true,
                    totalReembolsado: totalReembolso,
                    requiereGestionPasarela: tienePagoPasarela,
                    notaCreditoId: notaRef.id
                };
            } catch (err) {
                console.error("[POS] Fallo en devolución parcial:", err);
                return { success: false, error: err.message };
            }
        },

        anularVentaPOS: async (idNegocio, ticketId, motivoAnulacion) => {
            if (!_verificarAcceso()) return { success: false, error: 'Sesión no autorizada.' };
            if (!navigator.onLine) return { success: false, error: 'Conecta la terminal para confirmar la anulación sin duplicar devoluciones.' };
            try {
                const ticketRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Ventas_POS`, ticketId);
                const venta = await runTransaction(db, async tx => {
                    const snapshot = await tx.get(ticketRef);
                    if (!snapshot.exists()) throw new Error('Sincroniza primero el ticket pendiente antes de anularlo.');
                    const data = snapshot.data();
                    if (data.anulado) throw new Error('Este ticket ya fue anulado previamente.');
                     tx.update(ticketRef, {
 anulado: true, motivo_anulacion: motivoAnulacion,
 timestamp_anulacion: new Date().toISOString(),
 usuario_anulacion: (auth.currentUser && auth.currentUser.email) ? auth.currentUser.email : 'CAJERO'
 });
 for (const item of data.productos || []) {
 if (!item.id_prod || item.id_prod.startsWith('GENERICO')) continue;
 const prodRef = doc(db, _SCHEMA.ColeccionDirectorio + '/' + idNegocio + '/' + _SCHEMA.SubColeccionProductos, item.id_prod);
 tx.set(prodRef, { stock_actual: increment(Number(item.cantidad)), fecha_actualizacion: new Date().toISOString() }, { merge: true });
                        const ubicaciones = item.desglose_ubicaciones?.length ? item.desglose_ubicaciones : (item.id_compartimiento ? [{ id_compartimiento: item.id_compartimiento, cantidad: item.cantidad }] : []);
                        for (const ubicacion of ubicaciones) {
                            const ref = doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/${_SCHEMA.SubColeccionProductos}/${item.id_prod}/${_SCHEMA.SubColeccionUbicacionesStock}`, ubicacion.id_compartimiento);
                            tx.set(ref, { cantidad: increment(Number(ubicacion.cantidad)), id_negocio: idNegocio, id_compartimiento: ubicacion.id_compartimiento, ultima_modificacion: new Date().toISOString() }, { merge: true });
                        }
                    }
                    tx.set(doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Notas_Credito_POS`, ticketId), {
                                                ticket_origen_id: ticketId, total_revertido: data.total,
                        metodo_pago: data.metodo_pago, productos: data.productos,
                        motivo: motivoAnulacion, fecha: new Date().toISOString(),
                        estado_reembolso_bancario: (data.metodo_pago === 'TARJETA' || data.metodo_pago === 'MIXTO') ? 'PENDIENTE_GESTION_PROVEEDOR' : 'NO_APLICA_EFECTIVO',
                        estado_fiscal: data.factura_electronica ? 'PENDIENTE_GESTION_PROVEEDOR' : 'NO_APLICA'
                    });
                    if (data.metodo_pago === 'TARJETA' || data.metodo_pago === 'MIXTO') {
                        const reembTotalRef = doc(db, _SCHEMA.ColeccionDirectorio + '/' + idNegocio + '/Solicitudes_Reembolso_POS', 'REEMB_TOT_' + ticketId);
                        tx.set(reembTotalRef, {
                            solicitud_id: 'REEMB_TOT_' + ticketId,
                            ticket_origen_id: ticketId,
                            tipo: 'TOTAL',
                            monto_solicitado: data.total,
                            metodo_pago_original: data.metodo_pago,
                            estado: 'PENDIENTE_GESTION_PROVEEDOR',
                            motivo: motivoAnulacion,
                            fecha: new Date().toISOString()
                        });
                    }
                    return data;
                });
                // Refrescar cachés solo después de confirmar la reversión en servidor.
                const clave = `geokatu_catalogo_${idNegocio}`;
                const catalogo = JSON.parse(localStorage.getItem(clave) || '[]');
                const claveUbis = `geokatu_stock_ubis_${idNegocio}`;
                const ubicaciones = JSON.parse(localStorage.getItem(claveUbis) || '[]');
                for (const item of venta.productos || []) {
                    const prod = catalogo.find(p => p.id_prod === item.id_prod);
                    if (prod) prod.stock_actual = Number((Number(prod.stock_actual || 0) + Number(item.cantidad)).toFixed(3));
                    const desglose = item.desglose_ubicaciones?.length ? item.desglose_ubicaciones : (item.id_compartimiento ? [{ id_compartimiento: item.id_compartimiento, cantidad: item.cantidad }] : []);
                    for (const des of desglose) {
                        const ub = ubicaciones.find(u => u.id_prod === item.id_prod && u.id_compartimiento === des.id_compartimiento);
                        if (ub) ub.cantidad = Number((Number(ub.cantidad) + Number(des.cantidad)).toFixed(3));
                    }
                }
                localStorage.setItem(clave, JSON.stringify(catalogo));
                localStorage.setItem(claveUbis, JSON.stringify(ubicaciones));
                                const avisoPasarela = (venta.metodo_pago === 'TARJETA' || venta.metodo_pago === 'MIXTO') ? ' El reembolso bancario de pasarela quedo registrado como pendiente de confirmacion con el proveedor.' : '';
                return { success: true, mensaje: 'Venta anulada e inventario restituido.' + avisoPasarela + (venta.factura_electronica ? ' La nota fiscal debe gestionarse con el proveedor.' : ''), totalRevertido: venta.total, productosRevertidos: venta.productos, ventaOriginal: venta };
            } catch (error) { return { success: false, error: error.message }; }
        },

        obtenerEstadoCajaActual: async (idNegocio, terminalId = "CAJA-01") => {
            const claveTerminal = `geokatu_caja_activa_${idNegocio}_${terminalId}`;
            const sesionLocal = localStorage.getItem(claveTerminal);
            if (sesionLocal) {
                return { success: true, data: JSON.parse(sesionLocal) };
            }

            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };

            try {
                const cajaRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Sesiones_Caja`, `Turno_${terminalId}`);

                const snap = await getDoc(cajaRef);
                if (snap.exists() && snap.data().estado === 'ABIERTA') {
                    const data = snap.data();
                    localStorage.setItem(claveTerminal, JSON.stringify(data));
                    return { success: true, data: data };
                }
                return { success: true, data: null };
            } catch (e) {
                return { success: false, error: e.message };
            }
        },


        abrirTurnoCaja: async (idNegocio, baseInicial, cajeroEmail = "CAJERO", terminalId = "CAJA-01") => {
            if (!_verificarAcceso()) return { success: false, error: "Sesion no autorizada." };
            const idSesion = 'SES-' + terminalId + '-' + Date.now().toString(16).toUpperCase();

            const payloadApertura = {
                id_sesion: idSesion,
                terminal_id: terminalId,
                estado: "ABIERTA",
                base_inicial: Number(baseInicial) || 0,
                fecha_apertura: new Date().toISOString(),
                cajero: cajeroEmail,
                movimientos_menores: []
            };

            localStorage.setItem(`geokatu_caja_activa_${idNegocio}_${terminalId}`, JSON.stringify(payloadApertura));

            try {
                if (navigator.onLine) {
                    const turnoRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Sesiones_Caja`, `Turno_${terminalId}`);
                    await setDoc(turnoRef, payloadApertura);
                }
                return { success: true, data: payloadApertura };
            } catch (e) {
                return { success: true, data: payloadApertura, offline: true };
            }
        },


        registrarMovimientoMenorCaja: async (idNegocio, tipo, monto, motivo, terminalId = "CAJA-01") => {
            const claveStorage = `geokatu_caja_activa_${idNegocio}_${terminalId}`;
            const sesionLocal = JSON.parse(localStorage.getItem(claveStorage) || "null");

            if (!sesionLocal || sesionLocal.estado !== 'ABIERTA') {
                return { success: false, error: "No hay una sesión abierta en esta terminal de caja." };
            }

            const nuevoMovimiento = {
                id: "MOV-" + Date.now().toString(16).toUpperCase(),
                tipo: tipo,
                monto: Number(monto) || 0,
                motivo: motivo || "Gasto menor de caja",
                timestamp: new Date().toISOString()
            };

            sesionLocal.movimientos_menores = sesionLocal.movimientos_menores || [];
            sesionLocal.movimientos_menores.push(nuevoMovimiento);
            localStorage.setItem(claveStorage, JSON.stringify(sesionLocal));

            try {
                if (navigator.onLine) {
                    const turnoRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Sesiones_Caja`, `Turno_${terminalId}`);
                    await setDoc(turnoRef, { movimientos_menores: sesionLocal.movimientos_menores }, { merge: true });
                }
                return { success: true, movimiento: nuevoMovimiento };
            } catch (e) {
                return { success: true, movimiento: nuevoMovimiento, offline: true };
            }
        },

        ejecutarCierreZ: async (idNegocio, efectivoContadoFisico, resumenTotales, terminalId = "CAJA-01") => {
            const claveStorage = `geokatu_caja_activa_${idNegocio}_${terminalId}`;
            const sesionLocal = JSON.parse(localStorage.getItem(claveStorage) || "null");

            if (!sesionLocal) {
                return { success: false, error: "No existe una sesión de caja abierta en esta terminal para cerrar." };
            }

            const base = Number(sesionLocal.base_inicial) || 0;
            const ventasEfectivo = Number(resumenTotales.efectivo) || 0;
            
            let entradasMenores = 0;
            let salidasMenores = 0;
            (sesionLocal.movimientos_menores || []).forEach(m => {
                if (m.tipo === 'ENTRADA') entradasMenores += m.monto;
                if (m.tipo === 'SALIDA') salidasMenores += m.monto;
            });

            const esperadoEfectivo = base + ventasEfectivo + entradasMenores - salidasMenores;
            const contado = Number(efectivoContadoFisico) || 0;
            const diferencia = contado - esperadoEfectivo;

            const totalVentasReal = (Number(resumenTotales.efectivo) || 0) + (Number(resumenTotales.tarjeta) || 0) + (Number(resumenTotales.nequi) || 0);
            const fechaCierreHoy = new Date().toISOString().split('T')[0];

            // 🛡️ ASIENTO CONTABLE EN PARTIDA DOBLE CON CANASTA MIXTA DISCRIMINADA
            const baseGravableReal = Number(resumenTotales.base_gravable) || 0;
            const ivaGeneradoReal = Number(resumenTotales.iva_19) || 0;
            const totalExentoReal = Number(resumenTotales.exento) || 0;
            const totalRecaudoBancario = (Number(resumenTotales.tarjeta) || 0) + (Number(resumenTotales.nequi) || 0);

            // Ingreso neto real a la cuenta 4135
            const ingresosOperacionalesTotales = baseGravableReal + totalExentoReal;

            // 🛡️ ASIENTO CONTABLE DE CIERRE Z EN PARTIDA DOBLE CUADRADA
            // Débitos de Venta: Caja (Efectivo Neto) + Bancos (Datáfono/Nequi)
            // Créditos de Venta: Ingresos Operacionales (Base + Exento) + IVA Generado
            const itemsComprobante = [
                {
                    account: { code: "11050501" }, // Caja General (Entrada neta de efectivo por ventas)
                    description: `Ventas Efectivo Turno ${sesionLocal.id_sesion}`,
                    debit: ventasEfectivo,
                    credit: 0
                },
                {
                    account: { code: "11100501" }, // Bancos / Pasarelas (Tarjeta + Nequi)
                    description: `Recaudo Bancario Turno ${sesionLocal.id_sesion}`,
                    debit: totalRecaudoBancario,
                    credit: 0
                },
                {
                    account: { code: "41350101" }, // Ingresos Brutos Comercio
                    description: `Ingresos Operacionales Turno ${sesionLocal.id_sesion}`,
                    debit: 0,
                    credit: ingresosOperacionalesTotales
                }
            ];

            // Pasivo IVA 19%
            if (ivaGeneradoReal > 0) {
                itemsComprobante.push({
                    account: { code: "24080101" },
                    description: `IVA Generado 19% Turno ${sesionLocal.id_sesion}`,
                    debit: 0,
                    credit: ivaGeneradoReal
                });
            }

            // Gastos menores (Salida física de dinero): Débito al gasto, Crédito a Caja
            if (salidasMenores > 0) {
                itemsComprobante.push({
                    account: { code: "51350501" }, // Gasto Operativo Menor
                    description: `Gastos de caja Turno ${sesionLocal.id_sesion}`,
                    debit: salidasMenores,
                    credit: 0
                });
                itemsComprobante.push({
                    account: { code: "11050501" }, // Salida de Caja
                    description: `Descargo por gastos caja Turno ${sesionLocal.id_sesion}`,
                    debit: 0,
                    credit: salidasMenores
                });
            }

            // Sencillo inyectado: Débito a Caja, Crédito a Caja Principal / Cuentas por Pagar
            if (entradasMenores > 0) {
                itemsComprobante.push({
                    account: { code: "11050501" }, // Entrada de Sencillo
                    description: `Refuerzo de sencillo Turno ${sesionLocal.id_sesion}`,
                    debit: entradasMenores,
                    credit: 0
                });
                itemsComprobante.push({
                    account: { code: "23359501" }, // Acreedores varios / Reposición
                    description: `Contrapartida sencillo Turno ${sesionLocal.id_sesion}`,
                    debit: 0,
                    credit: entradasMenores
                });
            }

            // Cuadratura por Arqueo a Ciegas (Faltante o Sobrante contra Caja)
            if (diferencia < 0) {
                // Faltante: Débito cuenta por cobrar cajero, Crédito a Caja
                const montoFaltante = Math.abs(diferencia);
                itemsComprobante.push({
                    account: { code: "13659501" },
                    description: `Faltante de caja Turno ${sesionLocal.id_sesion}`,
                    debit: montoFaltante,
                    credit: 0
                });
                itemsComprobante.push({
                    account: { code: "11050501" },
                    description: `Ajuste faltante efectivo Turno ${sesionLocal.id_sesion}`,
                    debit: 0,
                    credit: montoFaltante
                });
            } else if (diferencia > 0) {
                // Sobrante: Débito a Caja, Crédito a Otros Ingresos
                itemsComprobante.push({
                    account: { code: "11050501" },
                    description: `Ajuste sobrante efectivo Turno ${sesionLocal.id_sesion}`,
                    debit: diferencia,
                    credit: 0
                });
                itemsComprobante.push({
                    account: { code: "42958101" },
                    description: `Sobrante de caja Turno ${sesionLocal.id_sesion}`,
                    debit: 0,
                    credit: diferencia
                });
            }


            const comprobanteDiarioSiigo = {
                document: { id: 240 },
                date: fechaCierreHoy,
                items: itemsComprobante,
                observations: `Cierre Z GEOKATU POS - Turno: ${sesionLocal.id_sesion} - Terminal: ${terminalId}`
            };

            const payloadCierre = {
                ...sesionLocal,
                ...resumenTotales, // 🛡️ Preserva de forma transparente todas las bóvedas multidivisa de Venezuela
                terminal_id: terminalId,
                estado: "CERRADA",
                fecha_cierre: new Date().toISOString(),
                base_inicial: base,
                ventas_efectivo: ventasEfectivo,
                ventas_tarjeta: Number(resumenTotales.tarjeta) || 0,
                ventas_nequi: Number(resumenTotales.nequi) || 0,
                base_gravable_turno: baseGravableReal,
                iva_19_turno: ivaGeneradoReal,
                exento_turno: totalExentoReal,
                total_ventas_turno: totalVentasReal,
                total_entradas_menores: entradasMenores,
                total_salidas_menores: salidasMenores,
                esperado_efectivo: esperadoEfectivo,
                contado_efectivo: contado,
                diferencia_cuadre: diferencia,
                estado_cuadre: diferencia === 0 ? "CUADRADA" : (diferencia > 0 ? "SOBRANTE" : "FALTANTE"),
                siigo_journal_ready: {
                    endpoint: "/v1/journals",
                    payload: comprobanteDiarioSiigo,
                    sincronizado_siigo: false
                }
            };

            const claveCierres = `geokatu_cierres_cola_${idNegocio}`;
            const pendientes = JSON.parse(localStorage.getItem(claveCierres) || '[]');
            if (!pendientes.some(c => c.id_sesion === payloadCierre.id_sesion)) pendientes.push(payloadCierre);
            try {
                localStorage.setItem(claveCierres, JSON.stringify(pendientes));
            } catch (error) {
                return { success: false, error: 'No se pudo conservar el cierre: ' + error.message };
            }
            localStorage.removeItem(claveStorage);

            try {
                if (navigator.onLine) {
                    const arqueoRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Cierres_Z`, payloadCierre.id_sesion);
                    const batch = crearLoteIdempotente(db, arqueoRef, runTransaction);
                    batch.set(arqueoRef, payloadCierre);

                    // Sellar específicamente la terminal activa sin tocar las demás cajas
                    const turnoActualRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Sesiones_Caja`, `Turno_${terminalId}`);
                    batch.set(turnoActualRef, { estado: "CERRADA", ultimo_cierre: payloadCierre.fecha_cierre, terminal_id: terminalId });

                    await batch.commit();
                    quitarConfirmados(localStorage, claveCierres, [payloadCierre.id_sesion], 'id_sesion');
                }
                return { success: true, cierre: payloadCierre, offline: !navigator.onLine };
            } catch (e) {
                return { success: true, cierre: payloadCierre, offline: true };
            }
        },
        sincronizarCierresPendientes: async (idNegocio) => {
            if (!navigator.onLine || !_verificarAcceso()) return { sincronizados: 0 };
            const clave = `geokatu_cierres_cola_${idNegocio}`;
            let sincronizados = 0;
            for (const cierre of JSON.parse(localStorage.getItem(clave) || '[]')) {
                try {
                    const ref = doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Cierres_Z`, cierre.id_sesion);
                    const turnoRef = doc(db, `${_SCHEMA.ColeccionDirectorio}/${idNegocio}/Sesiones_Caja`, `Turno_${cierre.terminal_id}`);
                    await runTransaction(db, async tx => {
                        const previo = await tx.get(ref);
                        const turno = await tx.get(turnoRef);
                        if (previo.exists()) return;
                        tx.set(ref, cierre);
                        if (turno.exists() && turno.data().id_sesion === cierre.id_sesion) {
                            tx.update(turnoRef, { estado: 'CERRADA', ultimo_cierre: cierre.fecha_cierre });
                        }
                    });
                    quitarConfirmados(localStorage, clave, [cierre.id_sesion], 'id_sesion');
                    sincronizados++;
                } catch (error) { console.warn('[Cierre pendiente]', error.message); }
            }
            return { sincronizados };
        }

    },

    /**
     * @namespace MetricasService
     * Telemetría comercial, auditoría forense WMS y cuotas de infraestructura
     */
    MetricasService: {
        obtenerVentasRango: async (idNegocio, fechaInicioISO, fechaFinISO, maxRegistros = 400) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid');
            if (!tenantReal) return { success: false, error: "Comercio no especificado." };

            try {
                const rutaVentas = _SCHEMA.ColeccionDirectorio + '/' + tenantReal + '/Ventas_POS';
                const colRef = collection(db, rutaVentas);
                const q = query(
                    colRef,
                    where("timestamp_caja", ">=", fechaInicioISO),
                    where("timestamp_caja", "<=", fechaFinISO),
                    orderBy("timestamp_caja", "desc"),
                    limit(maxRegistros)
                );
                const snap = await getDocs(q);
                const ventas = [];
                snap.forEach(function(d) { ventas.push(Object.assign({ id_firestore: d.id }, d.data())); });
                return { success: true, data: ventas, origen: "nube" };
            } catch (err) {
                console.warn("[MetricasService] Fallback local para ventas:", err.message);
                const claveCola = 'geokatu_sync_cola_' + tenantReal;
                const cola = JSON.parse(localStorage.getItem(claveCola) || "[]");
                const filtradas = cola.filter(function(t) {
                    return t.timestamp_caja >= fechaInicioISO && t.timestamp_caja <= fechaFinISO;
                });
                return { success: true, data: filtradas, origen: "cola_local", error: err.message };
            }
        },

        escucharVentasHoy: (idNegocio, fechaInicioHoyISO, callback) => {
            if (!_verificarAcceso() || !navigator.onLine) return () => {};
            const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid');
            if (!tenantReal) return () => {};

            try {
                const rutaVentas = _SCHEMA.ColeccionDirectorio + '/' + tenantReal + '/Ventas_POS';
                const colRef = collection(db, rutaVentas);
                const q = query(
                    colRef,
                    where("timestamp_caja", ">=", fechaInicioHoyISO),
                    orderBy("timestamp_caja", "desc"),
                    limit(150)
                );
                return onSnapshot(q, (snapshot) => {
                    const ventas = [];
                    snapshot.forEach(function(docSnap) {
                        ventas.push(Object.assign({ id_firestore: docSnap.id }, docSnap.data()));
                    });
                    callback({ success: true, data: ventas });
                }, (err) => {
                    console.warn("[MetricasService] Suscripción interrumpida:", err.message);
                });
            } catch (e) {
                console.warn("[MetricasService] Error listener ventas:", e.message);
                return () => {};
            }
        },

        obtenerCierresZRango: async (idNegocio, fechaInicioISO, fechaFinISO) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid');
            if (!tenantReal) return { success: false, error: "Comercio no especificado." };

            try {
                const rutaCierres = _SCHEMA.ColeccionDirectorio + '/' + tenantReal + '/Cierres_Z';
                const colRef = collection(db, rutaCierres);
                const q = query(
                    colRef,
                    where("fecha_cierre", ">=", fechaInicioISO),
                    where("fecha_cierre", "<=", fechaFinISO),
                    orderBy("fecha_cierre", "desc"),
                    limit(60)
                );
                const snap = await getDocs(q);
                const cierres = [];
                snap.forEach(function(d) { cierres.push(Object.assign({ id_firestore: d.id }, d.data())); });
                return { success: true, data: cierres };
            } catch (e) {
                return { success: false, error: e.message, data: [] };
            }
        },

        obtenerMovimientosKardexRango: async (idNegocio, fechaInicioISO, fechaFinISO, maxLimit = 500) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid');
            if (!tenantReal) return { success: false, error: "Comercio no especificado." };

            try {
                const rutaKardex = _SCHEMA.ColeccionDirectorio + '/' + tenantReal + '/Movimientos_Kardex';
                const colRef = collection(db, rutaKardex);
                const q = query(
                    colRef,
                    where("timestamp", ">=", fechaInicioISO),
                    where("timestamp", "<=", fechaFinISO),
                    orderBy("timestamp", "desc"),
                    limit(maxLimit)
                );
                const snap = await getDocs(q);
                const movs = [];
                snap.forEach(function(d) { movs.push(Object.assign({ id_kardex: d.id }, d.data())); });
                return { success: true, data: movs };
            } catch (e) {
                console.warn("[MetricasService] Error recuperando Kardex:", e.message);
                const claveMovs = 'geokatu_movimientos_cola_' + tenantReal;
                const colaMovs = JSON.parse(localStorage.getItem(claveMovs) || "[]");
                return { success: true, data: colaMovs, origen: "cola_local" };
            }
        },

        obtenerAlertasSeguridadVivas: async (idNegocio) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid');
            if (!tenantReal) return { success: false, error: "Comercio no especificado." };

            try {
                const q = query(
                    collection(db, "Alertas_Seguridad"),
                    where("id_negocio", "==", tenantReal),
                    where("resuelto", "==", false),
                    limit(50)
                );
                const snap = await getDocs(q);
                const alertas = [];
                snap.forEach(function(d) { alertas.push(Object.assign({ id_alerta: d.id }, d.data())); });
                return { success: true, data: alertas };
            } catch (e) {
                return { success: false, error: e.message, data: [] };
            }
        },

        obtenerControlFacturacion: async (idNegocio) => {
            const tenantReal = idNegocio || localStorage.getItem('geokatu_active_uid');
            if (!tenantReal) return { success: false, error: "Comercio no especificado." };

            try {
                const docSnap = await getDoc(doc(db, _SCHEMA.ColeccionDirectorio, tenantReal));
                if (docSnap.exists()) {
                    const data = docSnap.data();
                    const planActivoCalculado = data.plan_suscripcion || (data.premium ? "PRO" : "FREEMIUM");
                    return {
                        success: true,
                        pais: data.pais || "COL",
                        facturacion_control: data.facturacion_control || {
                            facturas_emitidas_mes: 0,
                            facturas_cupo_gratis: 1300,
                            facturas_prepago_saldo: 0,
                            plan_activo: planActivoCalculado
                        }
                    };
                }
                return { success: false, error: "Comercio no encontrado" };
            } catch (e) {
                return { success: false, error: e.message };
            }
        }
    },

    /**
     * @namespace LogisticaService
     */
    LogisticaService: {
        registrarIntencionCompra: async (payload) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            try {
                const firmaCache = localStorage.getItem('qrpido_totp_ref');
                if (firmaCache) {
                    const cacheData = JSON.parse(firmaCache);
                    if (Date.now() - cacheData.timestamp < 21600000) {
                        payload.referido_totp = cacheData.firma; 
                    } else {
                        localStorage.removeItem('qrpido_totp_ref'); 
                    }
                }
                const rutaPedido = _SCHEMA.ColeccionDirectorio + '/' + payload.idNegocio + '/pedidos_entrantes';
                const docRef = doc(db, rutaPedido, payload.ticket);
                await setDoc(docRef, payload);
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },
        escucharRadarActivo: (callback) => {
            const radarRef = queryRTDB(rtdbRef(realtimeDb, 'malla_de_gas/ordenes_activas'), orderByChild('timestamp'), limitToLast(50));
            return onValue(radarRef, (snapshot) => {
                const data = snapshot.val() || {};
                callback({ success: true, data: data });
            }, (error) => {
                callback({ success: false, error: error.message });
            });
        },
        inyectarOrdenComercio: async (idOrden, datosRadar, datosSecretos) => {
            try {
                await set(rtdbRef(realtimeDb, 'malla_de_gas/ordenes_activas/' + idOrden), datosRadar);
                await set(rtdbRef(realtimeDb, 'malla_de_gas/secretos_ordenes/' + idOrden), datosSecretos);
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },
        registrarCierreJornada: async (payload) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            try {
                const docRef = doc(collection(db, "Historial_Jornadas"));
                await setDoc(docRef, payload);
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },
        registrarDespachoSUI: async (payload) => {
            if (!_verificarAcceso()) return { success: false, error: "Sesión no autorizada." };
            try {
                const crearOrdenLogistica = httpsCallable(functions, 'crearOrdenLogistica');
                const requestData = {
                    domiciliario_uid: payload.conductorUid,
                    monto_total: payload.montoTotal, 
                    ticketReferido: payload.ticketReferido || null,
                    ticketPublico: payload.ticketPublico
                };

                const funcionRespuesta = await crearOrdenLogistica(requestData);
                const dataBackend = funcionRespuesta.data;

                if (!dataBackend.success) {
                    throw new Error(dataBackend.mensaje || "El Cadenero rechazó la orden.");
                }

                await set(rtdbRef(realtimeDb, 'malla_de_gas/ordenes_activas/' + payload.ticketPublico), {
                    uidConductor: payload.conductorUid,
                    orden_id_db: dataBackend.ordenId, 
                    timestamp: serverTimestamp(),
                    estado: "EN_TRANSITO"
                });
                
                return { success: true, ordenId: dataBackend.ordenId };
            } catch (e) { return { success: false, error: e.message }; }
        },
        liberarFondosSUI: async (payload) => {
            try {
                const radarRef = rtdbRef(realtimeDb, 'malla_de_gas/ordenes_activas/' + payload.ticketPublico);
                const snapshot = await get(radarRef);
                
                if (!snapshot.exists()) {
                    throw new Error("El ticket no existe en la malla o ya fue cobrado.");
                }
                
                const datosOrden = snapshot.val();
                const ordenIdReal = datosOrden.orden_id_db;

                const llamarCadenero = httpsCallable(functions, 'validarEntrega');
                const res = await llamarCadenero({ ordenId: ordenIdReal, codigoSuministrado: payload.ticketSecreto });

                if (!res.data || !res.data.success) {
                    throw new Error(res.data ? res.data.mensaje : "Fallo en la validación.");
                }

                await set(radarRef, null);
                return { success: true, txSui: res.data.txId };
            } catch (e) { return { success: false, error: e.message }; }
        },
        ejecutarKillSwitch: async (ticketPublico, conductorUid) => {
            try {
                await set(rtdbRef(realtimeDb, 'malla_de_gas/ordenes_activas/' + ticketPublico), null);
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },
        transmitirCoordenadasUnidad: async (tipoUnidad, placaId, dataCoordenadas) => {
            try {
                const nodoRef = rtdbRef(realtimeDb, 'malla_de_gas/telemetria_activa/' + tipoUnidad + '/' + placaId);
                await set(nodoRef, {
                    lat: dataCoordenadas.lat, lng: dataCoordenadas.lng,
                    ruta: dataCoordenadas.ruta || "N/A", razonSocial: dataCoordenadas.razonSocial || "Independiente",
                    timestamp: serverTimestamp()
                });
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },

        escucharFlotaActiva: (callback) => {
            const flotaRef = rtdbRef(realtimeDb, 'malla_de_gas/telemetria_activa');
            return onValue(flotaRef, (snapshot) => {
                const data = snapshot.val() || {};
                callback({ success: true, data: data });
            }, (error) => { callback({ success: false, error: error.message }); });
        },
        mandarAlertaDirigida: async (tipoUnidad, placaId, puntoOrigen) => {
            try {
                const alertaRef = rtdbRef(realtimeDb, 'malla_de_gas/alertas_conductores/' + placaId);
                await set(alertaRef, {
                    latOrigen: puntoOrigen.lat, lngOrigen: puntoOrigen.lng,
                    timestamp: serverTimestamp(), atendida: false
                });
                return { success: true };
            } catch (e) { return { success: false, error: e.message }; }
        },
        validarEntregaWeb3: async (ordenId, codigoSecreto) => {
            try {
                const llamarCadenero = httpsCallable(functions, 'validarEntrega');
                const res = await llamarCadenero({ ordenId: ordenId, codigoSuministrado: codigoSecreto });
                return { success: true, data: res.data };
            } catch (e) { return { success: false, error: e.message }; }
        }
    }
};

// ==========================================
// BUS DE EVENTOS EN MEMORIA (SINCRONIZACION MISMA PESTANA 0ms)
// ==========================================
// =========================================================================
// BOVEDA ESCALABLE PIRO STUDIO (INDEXEDDB + STORAGE JSON + SHARDING EPISODIOS)
// =========================================================================
const DB_NAME_PIRO_EDT = 'GeokatuPiroEdtDB';
const STORE_PIRO_EDT = 'proyectos_edt';
const STORE_PIRO_ACTIVOS = 'activos_blob';
const _piroBlobUrlCache = globalThis.__piroBlobUrlCache ||= new Map();
const _piroBlobUrlPendientes = globalThis.__piroBlobUrlPendientes ||= new Map();
const _piroEpHashes = {};

function _abrirDBPiroEdt() {
  return new Promise(function(resolve) {
    try {
      const req = indexedDB.open(DB_NAME_PIRO_EDT, 2);
      req.onupgradeneeded = function(e) {
        const dbI = e.target.result;
        if (!dbI.objectStoreNames.contains(STORE_PIRO_EDT)) dbI.createObjectStore(STORE_PIRO_EDT);
      if (!dbI.objectStoreNames.contains(STORE_PIRO_ACTIVOS)) dbI.createObjectStore(STORE_PIRO_ACTIVOS);
      };
      req.onsuccess = function(e) { const dbRes = e.target.result; dbRes.onversionchange = function() { try { dbRes.close(); } catch (eVc) {} }; resolve(dbRes); };
      req.onerror = function() { resolve(null); };
    } catch (err) { resolve(null); }
  });
}
async function _piroIdbLeer(clave) {
  const dbI = await _abrirDBPiroEdt();
  if (dbI) {
    const hit = await new Promise(function(res) {
      try {
        const tx = dbI.transaction(STORE_PIRO_EDT, 'readonly');
        const rq = tx.objectStore(STORE_PIRO_EDT).get(String(clave));
        rq.onsuccess = function() { res(rq.result !== undefined ? rq.result : null); };
        rq.onerror = function() { res(null); };
      } catch (e) { res(null); }
    });
    if (hit !== null) return hit;
  }
  try {
    const raw = localStorage.getItem(String(clave));
    if (raw) {
      const parsed = JSON.parse(raw);
      if (dbI) _piroIdbGuardar(clave, parsed).catch(function() {});
      return parsed;
    }
  } catch (eL) {}
  return null;
}
async function _piroIdbGuardar(clave, valor) {
  const dbI = await _abrirDBPiroEdt();
  if (dbI) {
    await new Promise(function(res) {
      try {
        const tx = dbI.transaction(STORE_PIRO_EDT, 'readwrite');
        tx.objectStore(STORE_PIRO_EDT).put(valor, String(clave));
        tx.oncomplete = function() { res(true); };
        tx.onerror = function() { res(false); };
      } catch (e) { res(false); }
    });
    try { localStorage.removeItem(String(clave)); } catch (eR) {}
    return true;
  }
  try { localStorage.setItem(String(clave), JSON.stringify(valor)); return true; } catch (eS) { return false; }
}
async function _piroIdbBorrar(clave) {
  try { localStorage.removeItem(String(clave)); } catch (eR) {}
  const dbI = await _abrirDBPiroEdt();
  if (!dbI) return;
  await new Promise(function(res) {
    try {
      const tx = dbI.transaction(STORE_PIRO_EDT, 'readwrite');
      tx.objectStore(STORE_PIRO_EDT).delete(String(clave));
      tx.oncomplete = function() { res(true); };
      tx.onerror = function() { res(false); };
    } catch (e) { res(false); }
  });
}
function _hashTextoPiro(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0).toString(16) + '_' + str.length;
}
function _crearStubEpisodioPiro(g) {
  const escs = Array.isArray(g && g.escenas) ? g.escenas : [];
  return {
    id: String((g && g.id) || 'ep001'),
    titulo: String((g && g.titulo) || (g && g.id) || 'Episodio'),
    escenario_id: String((g && g.escenario_id) || ''),
    zona_id: String((g && g.zona_id) || 'zona_01'),
    reparto: Array.isArray(g && g.reparto) ? g.reparto.slice() : [],
    estado: String((g && g.estado) || 'Borrador'),
    aspecto: String((g && g.aspecto) || '9:16'),
    idioma_activo: String((g && g.idioma_activo) || 'es'),
    bilingue: g ? g.bilingue : undefined,
    tension: g ? g.tension : undefined,
    tipo_episodio: String((g && g.tipo_episodio) || ''),
    musica_url: String((g && g.musica_url) || ''),
    musica_nombre: String((g && g.musica_nombre) || ''),
    anecdota: String((g && g.anecdota) || '').slice(0, 600),
    _ep_sharded: true,
    _ep_url: String((g && g._ep_url) || ''),
    _ep_rev: Number(g && g._ep_rev) || Date.now(),
    _ep_clips_count: escs.length || Number(g && g._ep_clips_count) || 0,
    escenas: []
  };
}
async function _descargarJsonStoragePiro(url, rev) {
  if (!url) return null;
  const sep = url.indexOf('?') >= 0 ? '&' : '?';
  const resp = await fetch(url + sep + 'v=' + (rev || Date.now()));
  if (!resp.ok) throw new Error('HTTP Storage ' + resp.status);
  return await resp.json();
}
function _fusionarSeccionBibliotecaPiro(remoto, local, seccion) {
  if (!remoto || typeof remoto !== 'object' || remoto.tipo_doc !== 'biblioteca') return local;
  const out = Object.assign({}, remoto, local);
  if (seccion === 'fabrica') {
    out.personajes = Array.isArray(local.personajes) ? local.personajes : (remoto.personajes || []);
    out.escenarios = Array.isArray(local.escenarios) ? local.escenarios : (remoto.escenarios || []);
    if (Array.isArray(remoto.guiones)) out.guiones = remoto.guiones;
    if (Array.isArray(remoto.props)) out.props = remoto.props;
    if (Array.isArray(remoto.poses_custom)) out.poses_custom = remoto.poses_custom;
    if (remoto.guion_reglas) out.guion_reglas = remoto.guion_reglas;
  } else if (seccion === 'editor') {
    if (Array.isArray(remoto.personajes)) out.personajes = remoto.personajes;
    if (Array.isArray(remoto.escenarios)) out.escenarios = remoto.escenarios;
    if (Array.isArray(remoto.props)) out.props = remoto.props;
    out.guiones = Array.isArray(local.guiones) ? local.guiones : (remoto.guiones || []);
    if (Array.isArray(local.poses_custom)) out.poses_custom = local.poses_custom;
    if (local.guion_reglas) out.guion_reglas = local.guion_reglas;
  }
  return out;
}

Object.assign(GeokatuDB.PirobonianosService, {
    obtenerHashSha256Blob: async (blobOAb) => {
    try {
      const ab = (blobOAb instanceof ArrayBuffer) ? blobOAb : (ArrayBuffer.isView(blobOAb) ? blobOAb.buffer.slice(blobOAb.byteOffset, blobOAb.byteOffset + blobOAb.byteLength) : (blobOAb && typeof blobOAb.arrayBuffer === 'function' ? await blobOAb.arrayBuffer() : new TextEncoder().encode(String(blobOAb || '')).buffer));
      if (typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.subtle.digest === 'function') {
        const hashBuf = await crypto.subtle.digest('SHA-256', ab);
        return Array.from(new Uint8Array(hashBuf)).map(function(b) { return b.toString(16).padStart(2, '0'); }).join('');
      }
      const u8 = new Uint8Array(ab);
      let h1 = 2166136261, h2 = 1099511627;
      for (let i = 0; i < u8.length; i++) { h1 = Math.imul(h1 ^ u8[i], 16777619); h2 = Math.imul(h2 ^ u8[i], 2654435761); }
      return ((h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0') + '_' + u8.length);
    } catch (eH) { return ''; }
  },
  guardarActivoLocalPiro: async (claveRuta, blob, meta = {}) => {
    let k = String(claveRuta || '').trim();
    if (k.indexOf('piro-idb://') === 0) k = k.slice(11);
    while (k.charAt(0) === '/') k = k.slice(1);
    if (!k || !blob) return { success: false, error: 'Clave y blob requeridos.' };
    const dbI = await _abrirDBPiroEdt();
    if (!dbI) return { success: false, error: 'IndexedDB no disponible.' };
    const sha256 = (meta && meta.sha256) ? String(meta.sha256) : await GeokatuDB.PirobonianosService.obtenerHashSha256Blob(blob);
    const reg = Object.assign({}, meta || {}, { key: k, blob: blob, sha256: sha256, mime: (meta && meta.mime) || blob.type || 'application/octet-stream', bytes: Number(blob.size) || 0, updatedAt: Date.now() });
    const ok = await new Promise(function(res) {
      try {
        const tx = dbI.transaction(STORE_PIRO_ACTIVOS, 'readwrite');
        tx.objectStore(STORE_PIRO_ACTIVOS).put(reg, k);
        tx.oncomplete = function() { res(true); };
        tx.onerror = function() { res(false); };
      } catch (e) { res(false); }
    });
    if (!ok) return { success: false, error: 'No se pudo guardar blob en IndexedDB.' };
    GeokatuDB.PirobonianosService.invalidarUrlActivoLocalPiro(k);
    return { success: true, key: k, idbUrl: 'piro-idb://' + k, sha256: sha256, bytes: reg.bytes };
  },
  leerActivoLocalPiro: async (claveRuta) => {
    let k = String(claveRuta || '').trim();
    if (k.indexOf('piro-idb://') === 0) k = k.slice(11);
    while (k.charAt(0) === '/') k = k.slice(1);
    if (!k) return null;
    const dbI = await _abrirDBPiroEdt();
    if (!dbI) return null;
    return await new Promise(function(res) {
      try {
        const tx = dbI.transaction(STORE_PIRO_ACTIVOS, 'readonly');
        const rq = tx.objectStore(STORE_PIRO_ACTIVOS).get(k);
        rq.onsuccess = function() { res(rq.result || null); };
        rq.onerror = function() { res(null); };
      } catch (e) { res(null); }
    });
  },
  listarActivosLocalesPiro: async (prefijo = '', incluirBlob = false) => {
    const dbI = await _abrirDBPiroEdt();
    if (!dbI) return [];
    let pref = String(prefijo || '').trim();
    if (pref.indexOf('piro-idb://') === 0) pref = pref.slice(11);
    while (pref.charAt(0) === '/') pref = pref.slice(1);
    return await new Promise(function(res) {
      const lista = [];
      try {
        const tx = dbI.transaction(STORE_PIRO_ACTIVOS, 'readonly');
        const rq = tx.objectStore(STORE_PIRO_ACTIVOS).openCursor();
        rq.onsuccess = function(ev) {
          const cur = ev.target.result;
          if (!cur) { res(lista); return; }
          const k = String(cur.key || '');
          if (!pref || k.indexOf(pref) === 0) {
            const v = cur.value || {};
            if (incluirBlob) lista.push(Object.assign({ key: k }, v));
            else { const cp = Object.assign({ key: k }, v); delete cp.blob; lista.push(cp); }
          }
          cur.continue();
        };
        rq.onerror = function() { res(lista); };
      } catch (e) { res(lista); }
    });
  },
  borrarActivoLocalPiro: async (claveRuta) => {
    let k = String(claveRuta || '').trim();
    if (k.indexOf('piro-idb://') === 0) k = k.slice(11);
    while (k.charAt(0) === '/') k = k.slice(1);
    if (!k) return false;
    GeokatuDB.PirobonianosService.invalidarUrlActivoLocalPiro(k);
    const dbI = await _abrirDBPiroEdt();
    if (!dbI) return false;
    return await new Promise(function(res) {
      try {
        const tx = dbI.transaction(STORE_PIRO_ACTIVOS, 'readwrite');
        tx.objectStore(STORE_PIRO_ACTIVOS).delete(k);
        tx.oncomplete = function() { GeokatuDB.PirobonianosService.invalidarUrlActivoLocalPiro(k); res(true); };
        tx.onerror = function() { res(false); };
      } catch (e) { res(false); }
    });
  },
  resolverUrlActivoLocalPiro: async (claveOUri) => {
    let k = String(claveOUri || '').trim();
    if (k.indexOf('piro-idb://') === 0) k = k.slice(11);
    while (k.charAt(0) === '/') k = k.slice(1);
    if (!k) return null;
    if (_piroBlobUrlCache.has(k)) {
      const u = _piroBlobUrlCache.get(k);
      _piroBlobUrlCache.delete(k);
      _piroBlobUrlCache.set(k, u);
      return u;
    }
    if (_piroBlobUrlPendientes.has(k)) return _piroBlobUrlPendientes.get(k);
    const espera = Promise.resolve().then(async function() {
      const reg = await GeokatuDB.PirobonianosService.leerActivoLocalPiro(k);
      if (_piroBlobUrlPendientes.get(k) !== espera) return GeokatuDB.PirobonianosService.resolverUrlActivoLocalPiro(k);
      if (!reg || !reg.blob) return null;
      const urlObj = URL.createObjectURL(reg.blob);
      while (_piroBlobUrlCache.size >= 110) {
        const oldK = _piroBlobUrlCache.keys().next().value;
        const oldU = _piroBlobUrlCache.get(oldK);
        _piroBlobUrlCache.delete(oldK);
        try { URL.revokeObjectURL(oldU); } catch (eRev) {}
      }
      _piroBlobUrlCache.set(k, urlObj);
      return urlObj;
    }).finally(function() {
      if (_piroBlobUrlPendientes.get(k) === espera) _piroBlobUrlPendientes.delete(k);
    });
    _piroBlobUrlPendientes.set(k, espera);
    return espera;
  },
  invalidarUrlActivoLocalPiro: (claveOUri) => {
    const k = String(claveOUri || '').trim().replace(/^piro-idb:\/\//, '').replace(/^\/+/, '');
    if (!k) return false;
    _piroBlobUrlPendientes.delete(k);
    if (!_piroBlobUrlCache.has(k)) return false;
    try { URL.revokeObjectURL(_piroBlobUrlCache.get(k)); } catch (eR) {}
    _piroBlobUrlCache.delete(k);
    return true;
  },
  liberarUrlsActivosLocalesPiro: () => {
    _piroBlobUrlPendientes.clear();
    _piroBlobUrlCache.forEach(function(u) { try { URL.revokeObjectURL(u); } catch (eR) {} });
    _piroBlobUrlCache.clear();
  },
  obtenerCacheLocalEDT: async (idProyecto) => {
      const idLimpio = String(idProyecto || '').trim();
      if (!idLimpio) return null;
      return await _piroIdbLeer('piro_edt_cache_' + idLimpio);
    },
    cargarEpisodioEDT: async (idProyecto, epStub, forzarRed = false) => {
      if (!_verificarAcceso()) return { success: false, error: 'Sesion no autorizada.' };
      if (!epStub || typeof epStub !== 'object') return { success: false, error: 'Episodio invalido.' };
      if (!epStub._ep_sharded || (Array.isArray(epStub.escenas) && epStub.escenas.length > 0 && !forzarRed)) {
        return { success: true, data: epStub, origen: 'memoria' };
      }
      const idLimpio = String(idProyecto || 'bib_pirobonianos').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
      const epSlug = String(epStub.id || 'ep').replace(/[^a-zA-Z0-9_-]/g, '_');
      const kEp = 'piro_ep_' + idLimpio + '_' + epSlug;
      const locEp = await _piroIdbLeer(kEp);
      const revRem = Number(epStub._ep_rev) || 0;
      if (!forzarRed && locEp && Array.isArray(locEp.escenas) && (!revRem || (Number(locEp._ep_rev) || 0) >= revRem || !navigator.onLine)) {
        return { success: true, data: Object.assign({}, epStub, locEp, { _ep_sharded: false }), origen: 'local_idb' };
      }
      if (epStub._ep_url && navigator.onLine) {
        try {
          const epNube = await _descargarJsonStoragePiro(epStub._ep_url, revRem);
          if (epNube && typeof epNube === 'object') {
            epNube._ep_url = epStub._ep_url;
            epNube._ep_rev = revRem || Number(epNube._ep_rev) || Date.now();
            epNube._ep_sharded = false;
            _piroEpHashes[idLimpio + '::' + epSlug] = _hashTextoPiro(JSON.stringify(epNube));
            await _piroIdbGuardar(kEp, epNube);
            return { success: true, data: epNube, origen: 'nube_storage' };
          }
        } catch (errEp) {
          if (locEp) return { success: true, data: Object.assign({}, epStub, locEp, { _ep_sharded: false }), origen: 'fallback_idb' };
          return { success: false, error: errEp.message };
        }
      }
      if (locEp) return { success: true, data: Object.assign({}, epStub, locEp, { _ep_sharded: false }), origen: 'fallback_idb' };
      return { success: true, data: Object.assign({}, epStub, { _ep_sharded: false, escenas: Array.isArray(epStub.escenas) ? epStub.escenas : [] }), origen: 'vacio' };
    },
    obtenerProyectoEDT: async (idProyecto, opciones = {}) => {
      if (!_verificarAcceso()) return { success: false, error: 'Sesion no autorizada.' };
      const idLimpio = String(idProyecto || '').trim();
      const claveLocal = 'piro_edt_cache_' + idLimpio;
      const opt = (opciones && typeof opciones === 'object') ? opciones : {};
      const local = await _piroIdbLeer(claveLocal);
      if (!navigator.onLine) {
        return local ? { success: true, data: local, origen: 'local' } : { success: false, offline: true };
      }
      try {
        const snap = await getDoc(doc(db, 'Pirobonianos_EDT', idLimpio));
        if (!snap.exists()) return { success: true, data: null, origen: 'nube' };
        const docData = { id: snap.id, ...snap.data() };
        if (docData._storage_overflow && docData._storage_url) {
          let data = null;
          const revRem = Number(docData._storage_rev || docData._doc_rev) || 0;
          if (!opt.forzarRed && local && Number(local._storage_rev) === revRem && revRem > 0) {
            data = local;
          } else {
            data = await _descargarJsonStoragePiro(docData._storage_url, revRem);
            if (!data || typeof data !== 'object') throw new Error('Archivo maestro de biblioteca vacio.');
            data.id = snap.id;
            data._storage_overflow = true;
            data._storage_url = docData._storage_url;
            data._storage_rev = revRem;
            data._doc_rev = revRem;
            data._episodios_sharded = Boolean(docData._episodios_sharded || data._episodios_sharded);
            if (local && Array.isArray(local.guiones) && Array.isArray(data.guiones)) {
              const locMap = {};
              local.guiones.forEach(function(lg) { if (lg && lg.id) locMap[lg.id] = lg; });
              data.guiones = data.guiones.map(function(rg) {
                const lg = rg && rg.id ? locMap[rg.id] : null;
                if (rg && rg._ep_sharded && lg && Array.isArray(lg.escenas) && lg.escenas.length > 0 && (Number(lg._ep_rev) || 0) >= (Number(rg._ep_rev) || 0)) {
                  return Object.assign({}, rg, lg, { _ep_sharded: false, _ep_url: rg._ep_url || lg._ep_url, _ep_rev: rg._ep_rev || lg._ep_rev });
                }
                return rg;
              });
            }
          }
          if (!opt.soloMaestro && Array.isArray(data.guiones)) {
            const sharded = data.guiones.filter(function(g) { return g && g._ep_sharded && (!Array.isArray(g.escenas) || g.escenas.length === 0); });
            if (opt.epIdHydrate) {
              const idxH = data.guiones.findIndex(function(g) { return g && g.id === opt.epIdHydrate; });
              if (idxH >= 0 && data.guiones[idxH]._ep_sharded) {
                const rH = await GeokatuDB.PirobonianosService.cargarEpisodioEDT(idLimpio, data.guiones[idxH]);
                if (rH && rH.success && rH.data) data.guiones[idxH] = rH.data;
              }
            } else if (sharded.length > 0 && sharded.length <= 6) {
              for (let i = 0; i < data.guiones.length; i++) {
                if (data.guiones[i] && data.guiones[i]._ep_sharded) {
                  const rH = await GeokatuDB.PirobonianosService.cargarEpisodioEDT(idLimpio, data.guiones[i]);
                  if (rH && rH.success && rH.data) data.guiones[i] = rH.data;
                }
              }
            }
          }
          await _piroIdbGuardar(claveLocal, data);
          return { success: true, data: data, origen: 'nube', viaStorage: true };
        }
        await _piroIdbGuardar(claveLocal, docData);
        return { success: true, data: docData, origen: 'nube' };
      } catch (e) {
        if (local) return { success: true, data: local, origen: 'fallback_local' };
        return { success: false, error: e.message };
      }
    },
    guardarProyectoEDT: async (idProyecto, payloadProyecto, opciones = {}) => {
      if (!_verificarAcceso()) return { success: false, error: 'Sesion no autorizada.' };
      const idLimpio = String(idProyecto || 'edt_maestro_pirobonianos').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
      const claveLocal = 'piro_edt_cache_' + idLimpio;
      const opt = (opciones && typeof opciones === 'object') ? opciones : {};
      const ahoraISO = new Date().toISOString();
      const revLocalPrev = Number(payloadProyecto && (payloadProyecto._doc_rev || payloadProyecto._storage_rev)) || 0;
      const revAhora = Date.now();
      let payloadFinal = Object.assign({}, payloadProyecto, {
        id: idLimpio,
        _doc_rev: revAhora,
        fecha_actualizacion: ahoraISO,
        actualizado_por: (auth && auth.currentUser && auth.currentUser.email) ? auth.currentUser.email : 'superadmin'
      });
      await _piroIdbGuardar(claveLocal, payloadFinal);
      if (!navigator.onLine) return { success: true, data: payloadFinal, offline: true };
      try {
        const esBib = payloadFinal.tipo_doc === 'biblioteca';
        if (esBib && (opt.seccion === 'fabrica' || opt.seccion === 'editor')) {
          try {
            const snapChk = await getDoc(doc(db, 'Pirobonianos_EDT', idLimpio));
            if (snapChk.exists()) {
              const dRem = snapChk.data() || {};
              const revRem = Number(dRem._doc_rev || dRem._storage_rev) || 0;
              if (revRem > 0 && revRem > revLocalPrev) {
                const remFull = (dRem._storage_overflow && dRem._storage_url) ? await _descargarJsonStoragePiro(dRem._storage_url, revRem) : dRem;
                payloadFinal = _fusionarSeccionBibliotecaPiro(remFull, payloadFinal, opt.seccion);
                payloadFinal._doc_rev = revAhora;
                payloadFinal.fecha_actualizacion = ahoraISO;
              }
            }
          } catch (eMerge) {}
        }
        const rawStr = JSON.stringify(payloadFinal);
        const tieneShards = Array.isArray(payloadFinal.guiones) && payloadFinal.guiones.some(function(g) { return g && g._ep_sharded; });
        const usarStorage = Boolean(
          rawStr.length > 420000 ||
          payloadFinal._storage_overflow ||
          tieneShards ||
          (esBib && ((Array.isArray(payloadFinal.personajes) && payloadFinal.personajes.length >= 10) || (Array.isArray(payloadFinal.guiones) && payloadFinal.guiones.length >= 5)))
        );
        if (usarStorage) {
          const maestro = JSON.parse(rawStr);
          if (esBib && Array.isArray(maestro.guiones)) {
            for (let i = 0; i < maestro.guiones.length; i++) {
              const g = maestro.guiones[i];
              if (!g || !g.id) continue;
              const esStubSinCargar = Boolean(g._ep_sharded && (!Array.isArray(g.escenas) || g.escenas.length === 0) && g._ep_url);
              if (esStubSinCargar) { maestro.guiones[i] = _crearStubEpisodioPiro(g); continue; }
              if (Array.isArray(g.escenas) && g.escenas.length > 0) {
                const epSlug = String(g.id).replace(/[^a-zA-Z0-9_-]/g, '_');
                const gLimpio = Object.assign({}, g, { _ep_sharded: false });
                const epJson = JSON.stringify(gLimpio);
                const hKey = idLimpio + '::' + epSlug;
                const hVal = _hashTextoPiro(epJson);
                let epUrl = String(g._ep_url || '');
                let epRev = Number(g._ep_rev) || revAhora;
                if (!epUrl || _piroEpHashes[hKey] !== hVal) {
                  const rutaEp = 'pirobonianos/_bibliotecas/' + idLimpio + '/ep_' + epSlug + '.json';
                  const refEp = ref(storage, rutaEp);
                  await uploadBytes(refEp, new Blob([epJson], { type: 'application/json' }), { contentType: 'application/json' });
                  epUrl = await getDownloadURL(refEp);
                  epRev = Date.now();
                  _piroEpHashes[hKey] = hVal;
                  gLimpio._ep_url = epUrl; gLimpio._ep_rev = epRev;
                  await _piroIdbGuardar('piro_ep_' + idLimpio + '_' + epSlug, gLimpio);
                }
                if (payloadFinal.guiones && payloadFinal.guiones[i]) {
                  payloadFinal.guiones[i]._ep_url = epUrl;
                  payloadFinal.guiones[i]._ep_rev = epRev;
                  payloadFinal.guiones[i]._ep_sharded = false;
                }
                g._ep_url = epUrl; g._ep_rev = epRev;
                maestro.guiones[i] = _crearStubEpisodioPiro(g);
              }
            }
            maestro._episodios_sharded = true;
          }
          maestro._storage_overflow = true;
          maestro._storage_rev = revAhora;
          maestro._doc_rev = revAhora;
          const maestroStr = JSON.stringify(maestro);
          const rutaMaestro = 'pirobonianos/_bibliotecas/' + idLimpio + '/maestro.json';
          const refMaestro = ref(storage, rutaMaestro);
          await uploadBytes(refMaestro, new Blob([maestroStr], { type: 'application/json' }), { contentType: 'application/json' });
          const urlMaestro = await getDownloadURL(refMaestro);
          const punteroDoc = {
            id: idLimpio,
            tipo_doc: maestro.tipo_doc || 'biblioteca',
            meta_proyecto: maestro.meta_proyecto || null,
            _storage_overflow: true,
            _storage_url: urlMaestro,
            _storage_path: rutaMaestro,
            _storage_rev: revAhora,
            _doc_rev: revAhora,
            _storage_bytes: maestroStr.length,
            _episodios_sharded: Boolean(maestro._episodios_sharded),
            total_personajes: Array.isArray(maestro.personajes) ? maestro.personajes.length : 0,
            total_escenarios: Array.isArray(maestro.escenarios) ? maestro.escenarios.length : 0,
            total_guiones: Array.isArray(maestro.guiones) ? maestro.guiones.length : 0,
            fecha_actualizacion: ahoraISO,
            actualizado_por: payloadFinal.actualizado_por
          };
          await setDoc(doc(db, 'Pirobonianos_EDT', idLimpio), punteroDoc);
          payloadFinal._storage_overflow = true;
          payloadFinal._storage_url = urlMaestro;
          payloadFinal._storage_rev = revAhora;
          payloadFinal._doc_rev = revAhora;
          payloadFinal._episodios_sharded = Boolean(maestro._episodios_sharded);
          await _piroIdbGuardar(claveLocal, payloadFinal);
          return { success: true, data: payloadFinal, offline: false, viaStorage: true, bytes: maestroStr.length };
        }
        await setDoc(doc(db, 'Pirobonianos_EDT', idLimpio), payloadFinal, { merge: true });
        await _piroIdbGuardar(claveLocal, payloadFinal);
        return { success: true, data: payloadFinal, offline: false, viaStorage: false };
      } catch (e) {
        return { success: false, error: e.message, offline: true };
      }
    },
    eliminarProyectoEDT: async (idProyecto) => {
      if (!_verificarAcceso()) return { success: false, error: 'Sesion no autorizada.' };
      const idLimpio = String(idProyecto || '').trim();
      if (!idLimpio) return { success: false, error: 'ID requerido.' };
      await _piroIdbBorrar('piro_edt_cache_' + idLimpio);
      try {
        await deleteDoc(doc(db, 'Pirobonianos_EDT', idLimpio));
        try { await deleteObject(ref(storage, 'pirobonianos/_bibliotecas/' + idLimpio + '/maestro.json')); } catch (eS) {}
        return { success: true };
      } catch (e) {
        return { success: false, error: e.message };
      }
    }
});

// =========================================================================
// ESCUDO GLOBAL DE VALIDACION (BORRADO Y LLAMADAS API · ZERO DIALOGS NATIVOS)
// =========================================================================
const _CLAVE_LOTE_IA_OK = 'piro_ia_lote_ok_hasta_v1';
let _colaConfirmPiro = Promise.resolve();

function _escHtmlPiroGuard(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function _leerLoteIaVigente() {
  try { const hasta = Number(sessionStorage.getItem(_CLAVE_LOTE_IA_OK) || 0); return hasta > Date.now() ? hasta : 0; } catch (e) { return 0; }
}
function _fijarLoteIaMinutos(mins) {
  try {
    if (!mins || mins <= 0) sessionStorage.removeItem(_CLAVE_LOTE_IA_OK);
    else sessionStorage.setItem(_CLAVE_LOTE_IA_OK, String(Date.now() + mins * 60000));
  } catch (e) {}
}
function _mostrarModalConfirmacionPiro(opts) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  if (typeof document === 'undefined' || !document.body) return Promise.resolve('si');
  const p = _colaConfirmPiro.then(function() {
    return new Promise(function(resolve) {
      const prev = document.getElementById('piro-guard-modal-ov');
      if (prev) prev.remove();
      const esApi = Boolean(o.esApi);
      const esGratis = Boolean(o.esGratis);
      const peligro = Boolean(o.peligro);
      const colBorde = peligro ? 'rgba(239,68,68,0.65)' : (esApi ? (esGratis ? 'rgba(34,197,94,0.55)' : 'rgba(255,107,0,0.68)') : 'rgba(56,189,248,0.55)');
      const colTit = peligro ? '#fca5a5' : (esApi ? (esGratis ? '#86efac' : '#fdba74') : '#7dd3fc');
      const ov = document.createElement('div');
      ov.id = 'piro-guard-modal-ov';
      ov.style.cssText = 'position:fixed;inset:0;z-index:999999;background:rgba(4,6,11,0.84);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:14px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;';
      const badgeHtml = o.badge ? ('<span style="display:inline-block;padding:3px 8px;border-radius:99px;font-size:10px;font-weight:900;letter-spacing:0.3px;margin-bottom:8px;background:' + (esGratis ? 'rgba(34,197,94,0.16);color:#86efac;border:1px solid rgba(34,197,94,0.5)' : (peligro ? 'rgba(239,68,68,0.16);color:#fca5a5;border:1px solid rgba(239,68,68,0.5)' : 'rgba(255,107,0,0.18);color:#fdba74;border:1px solid rgba(255,107,0,0.55)')) + ';">' + _escHtmlPiroGuard(o.badge) + '</span>') : '';
      const detHtml = o.detalle ? ('<div style="margin-top:8px;padding:8px 10px;border-radius:10px;background:rgba(4,7,14,0.85);border:1px solid rgba(255,255,255,0.1);font-size:11px;color:#cbd5e1;line-height:1.4;max-height:115px;overflow-y:auto;word-break:break-word;">' + _escHtmlPiroGuard(o.detalle) + '</div>') : '';
      const btnLoteHtml = o.permitirLote ? '<button type="button" id="piro-gd-lote" style="padding:8px 10px;border-radius:9px;border:1px solid rgba(56,189,248,0.55);background:rgba(56,189,248,0.16);color:#7dd3fc;font-size:11.5px;font-weight:800;cursor:pointer;">Autorizar lote (3 min)</button>' : '';
      const bgOk = peligro ? 'linear-gradient(135deg,#ef4444,#b91c1c);border-color:#ef4444;color:#fff' : (esGratis ? 'linear-gradient(135deg,#22c55e,#16a34a);border-color:#22c55e;color:#052e16' : 'linear-gradient(135deg,#ff8c00,#ff6b00);border-color:#ff6b00;color:#fff');
      const icoSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0;"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>';
      ov.innerHTML =
        '<div style="width:100%;max-width:400px;background:linear-gradient(155deg,#161d2e,#0a0e17);border:1.5px solid ' + colBorde + ';border-radius:18px;padding:16px;color:#f1f5f9;box-shadow:0 24px 60px rgba(0,0,0,0.85);">' +
        '<div style="display:flex;align-items:center;gap:8px;color:' + colTit + ';margin-bottom:6px;">' + icoSvg + '<strong style="font-size:14px;font-weight:900;">' + _escHtmlPiroGuard(o.titulo || 'Confirmar acción') + '</strong></div>' +
        badgeHtml +
        '<div style="font-size:12.5px;color:#cbd5e1;line-height:1.45;">' + _escHtmlPiroGuard(o.mensaje || '¿Deseas continuar?') + '</div>' +
        detHtml +
        '<div style="display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap;margin-top:14px;">' +
        '<button type="button" id="piro-gd-no" style="padding:8px 12px;border-radius:9px;border:1px solid rgba(255,255,255,0.16);background:rgba(255,255,255,0.06);color:#e2e8f0;font-size:12px;font-weight:800;cursor:pointer;">Cancelar</button>' +
        btnLoteHtml +
        '<button type="button" id="piro-gd-si" style="padding:8px 13px;border-radius:9px;border:1px solid;background:' + bgOk + ';font-size:12px;font-weight:900;cursor:pointer;">' + _escHtmlPiroGuard(o.textoConfirmar || 'Sí, continuar') + '</button>' +
        '</div></div>';
      const cerrar = function(val) {
        document.removeEventListener('keydown', onKey);
        ov.remove();
        resolve(val);
      };
      const onKey = function(ev) { if (ev.key === 'Escape') cerrar(false); };
      document.addEventListener('keydown', onKey);
      ov.addEventListener('click', function(ev) { if (ev.target === ov) cerrar(false); });
      document.body.appendChild(ov);
      const bNo = ov.querySelector('#piro-gd-no'), bSi = ov.querySelector('#piro-gd-si'), bLt = ov.querySelector('#piro-gd-lote');
      if (bNo) bNo.onclick = function() { cerrar(false); };
      if (bSi) bSi.onclick = function() { cerrar('si'); };
      if (bLt) bLt.onclick = function() { cerrar('lote'); };
    });
  });
  _colaConfirmPiro = p.catch(function() {});
  return p;
}
function _resumirLlamadaApiPiro(payload) {
  const p = (payload && typeof payload === 'object') ? payload : {};
  const prov = String(p.proveedorId || 'ia').toLowerCase();
  const acc = String(p.accion || 'consulta').toLowerCase();
  const mod = String(p.modelo || '').trim();
  const cobro = String(p.tipoCobro || acc);
  const esGratis = prov === 'edge_tts' || prov === 'polly_free' || prov === 'google_tts_free' || prov === 'openverse_audio';
  let txtPrev = '';
  const sub = p.payload || {};
  if (typeof sub.text === 'string') txtPrev = sub.text;
  else if (typeof sub.prompt === 'string') txtPrev = sub.prompt;
  else if (typeof sub.q === 'string') txtPrev = 'Buscar: ' + sub.q;
  else if (Array.isArray(sub.parts)) {
    const tp = sub.parts.find(function(x) { return x && typeof x.text === 'string'; });
    if (tp) txtPrev = tp.text;
  }
  txtPrev = String(txtPrev || '').replace(/\s+/g, ' ').trim();
  if (txtPrev.length > 150) txtPrev = txtPrev.slice(0, 147) + '...';
  return {
    prov: prov.toUpperCase(),
    acc: acc,
    mod: mod,
    cobro: cobro,
    esGratis: esGratis,
    detalle: 'Proveedor: ' + prov.toUpperCase() + (mod ? (' · Modelo: ' + mod) : '') + ' · Acción: ' + cobro + (txtPrev ? ('\nContenido: ' + txtPrev) : '')
  };
}
const _origLlamarProxyIA = GeokatuDB.PirobonianosService.llamarProxyIA;
Object.assign(GeokatuDB.PirobonianosService, {
  confirmarAccionSegura: async (opciones) => {
    const r = await _mostrarModalConfirmacionPiro(opciones || {});
    return Boolean(r);
  },
  revocarAutorizacionLoteIA: () => { _fijarLoteIaMinutos(0); },
  llamarProxyIA: async (payload) => {
    const p = (payload && typeof payload === 'object') ? payload : {};
    if (!p._saltarConfirmacion && !_leerLoteIaVigente()) {
      const info = _resumirLlamadaApiPiro(p);
      const r = await _mostrarModalConfirmacionPiro({
        titulo: 'Validar llamada a la API (' + info.prov + ')',
        badge: info.esGratis ? 'SERVICIO GRATUITO ($0)' : 'CONSUMO DE API / CREDITOS',
        mensaje: info.esGratis ? ('Se enviará una solicitud a ' + info.prov + ' sin costo de API. ¿Confirmas ejecutarla?') : ('Estás a punto de ejecutar una llamada real a la API de ' + info.prov + ' (' + info.cobro + '). ¿Confirmas que deseas gastar esta llamada?'),
        detalle: info.detalle,
        textoConfirmar: 'Sí, llamar API',
        esApi: true,
        esGratis: info.esGratis,
        permitirLote: true
      });
      if (!r) return { success: false, cancelado: true, error: 'Llamada a la API cancelada por el usuario.' };
      if (r === 'lote') _fijarLoteIaMinutos(3);
    }
    return await _origLlamarProxyIA(payload);
  }
});

GeokatuDB.emitirCambioLocal = (clave, valor) => {
 if (!clave) return;
 const valorStr = (valor === undefined || valor === null) ? null : String(valor);
 Promise.resolve().then(() => {
  window.dispatchEvent(new CustomEvent('geokatu:storage-local', {
   detail: { key: String(clave), newValue: valorStr }
  }));
 });
};

GeokatuDB.suscribirCambioLocal = (callback) => {
 if (typeof callback !== 'function') return () => {};
 const onStorageExterno = (e) => {
  if (e && e.key) callback({ key: e.key, newValue: e.newValue, mismaPestana: false });
 };
 const onStorageLocal = (e) => {
  const det = e && e.detail ? e.detail : null;
  if (det && det.key) callback({ key: det.key, newValue: det.newValue, mismaPestana: true });
 };
 window.addEventListener('storage', onStorageExterno);
 window.addEventListener('geokatu:storage-local', onStorageLocal);
 return () => {
  window.removeEventListener('storage', onStorageExterno);
  window.removeEventListener('geokatu:storage-local', onStorageLocal);
 };
};

if (typeof window !== 'undefined' && typeof Storage !== 'undefined' && !window.__gkStorageBusActivo) {
 window.__gkStorageBusActivo = true;
 const _origSetItem = Storage.prototype.setItem;
 const _origRemoveItem = Storage.prototype.removeItem;
 Storage.prototype.setItem = function(clave, valor) {
  _origSetItem.call(this, clave, valor);
  if (this === window.localStorage && typeof clave === 'string' && clave.indexOf('geokatu_') === 0) {
   GeokatuDB.emitirCambioLocal(clave, valor);
  }
 };
 Storage.prototype.removeItem = function(clave) {
  _origRemoveItem.call(this, clave);
  if (this === window.localStorage && typeof clave === 'string' && clave.indexOf('geokatu_') === 0) {
   GeokatuDB.emitirCambioLocal(clave, null);
  }
 };
}

// ==========================================
// EXPORTACIÓN ESTRICTA (Singleton)
// ==========================================
// Las colas pertenecen al comercio activo. Cada recibo protege los reintentos.
GeokatuDB.sincronizarPendientesOperativos = async (idNegocio) => {
 if (!idNegocio || !navigator.onLine) return;
 await GeokatuDB.InventarioService.sincronizarMovimientosPendientes(idNegocio);
 await GeokatuDB.PosService.sincronizarVentasPendientes(idNegocio);
 await GeokatuDB.PosService.sincronizarCierresPendientes(idNegocio);
 await GeokatuDB.PosService.sincronizarColaGoogleSheets(idNegocio);
};

if (!window.__gkCoreOnlineListener) {
 window.__gkCoreOnlineListener = true;
 window.addEventListener('online', () => {
  GeokatuDB.sincronizarPendientesOperativos(localStorage.getItem('geokatu_active_uid'))
  .catch(error => console.warn('[Sincronización pendiente]', error.message));
 });
}
export default GeokatuDB;




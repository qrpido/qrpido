// PYRORIG · Calibrador Universal de Movimientos táctil (poses vectoriales 3D, piel de cebolla, espejado 1-toque, mezcla por zonas y guardado por nombre)
import { $ } from './dom.mjs';
import { crearMalla3D } from '../factory/malla3d.mjs';
import { renderizarMalla3D } from '../render/malla3d.mjs';
import {
  CLAVES_ZONA,
  ZONAS_CALIBRE,
  crearCalibre,
  espejarPose3D,
  listarBibliotecaCalibres,
  guardarCalibrePersonalizado,
  aplicarDeltasMalla3D,
  mezclarCalibres3D
} from '../factory/calibres.mjs';

const NOMBRES_ZONA = {
  piernas: 'Piernas',
  torso: 'Torso',
  brazoDel: 'Brazo izq.',
  brazoTras: 'Brazo der.',
  dedos: 'Dedos',
  cabeza: 'Cabeza'
};

export async function abrirCalibrador(ficha, fotos, onAplicar) {
  const d = $('#calibrador');
  if (!d || !ficha) return;
  d.replaceChildren();
  const mk = (p, t, txt = '', cls = '') => { const n = document.createElement(t); if (txt) n.textContent = txt; if (cls) n.className = cls; p.append(n); return n; };

  const mallaBase = ficha.malla3d ? structuredClone(ficha.malla3d) : crearMalla3D({ activo: true, modoRender: 'ps1_3d' });
  let biblioteca = listarBibliotecaCalibres();
  const inicialId = ficha.actuacion3d?.calibreId || 'caminar_seguro';
  let actual = structuredClone(biblioteca.find(x => x.id === inicialId) || biblioteca[0]);
  let capaBaseId = ficha.actuacion3d?.capaBaseId || '';
  let poseIdx = 0;
  let yaw = 35;
  let zoom = 1;
  let modoRender = mallaBase.modoRender || 'ps1_3d';
  let pielCebolla = true;
  let jugando = false;
  let raf = 0, t0 = 0;
  let nodoActivo = 'munecaDel';
  let drag = null;
  let ultProj = new Map();

  // Cargar texturas disponibles de las vistas del personaje
  const idxFotos = new Map((fotos || []).map(p => [p.clave || p.sha, p]));
  const vistasImg = new Map();
  const urls = [];
  for (const v of (ficha.vistas || [])) {
    const p = idxFotos.get(v.pieza);
    if (!p?.original) continue;
    const u = URL.createObjectURL(p.original);
    urls.push(u);
    const im = new Image();
    try { im.src = u; await im.decode(); vistasImg.set(v.k, im); } catch {}
  }

  const cab = mk(d, 'div', '', 'row');
  mk(cab, 'h2', 'Calibrador Universal');
  const cerrar = mk(cab, 'button', 'Cerrar'); cerrar.type = 'button'; cerrar.onclick = () => d.close();

  const lblBib = mk(d, 'small', 'BIBLIOTECA DE CALIBRES', 'bv-lbl');
  const tiraBib = mk(d, 'div', '', 'bv-chips');

  const filaNom = mk(d, 'div', '', 'row');
  const inpNom = mk(filaNom, 'input');
  inpNom.maxLength = 64;
  inpNom.placeholder = 'Nombre del movimiento (ej. caminar_chulo)';
  inpNom.setAttribute('aria-label', 'Nombre del calibre');
  inpNom.style.flex = '1';
  const btnGuardarCal = mk(filaNom, 'button', 'Guardar calibre', 'primary'); btnGuardarCal.type = 'button';

  const filaPoses = mk(d, 'div', '', 'banda');
  const btnsPose = [0, 1, 2, 3].map(i => {
    const b = mk(filaPoses, 'button', (i * 25) + '%'); b.type = 'button';
    b.onclick = () => { detener(); poseIdx = i; pintar(); };
    return b;
  });
  const btnEspejar = mk(filaPoses, 'button', 'Espejar Izq↔Der'); btnEspejar.type = 'button';
  btnEspejar.onclick = () => {
    detener();
    const dest = (poseIdx + 2) % 4;
    if (!actual.poses[dest]) actual.poses[dest] = { p: dest * 0.25, deltas: {} };
    actual.poses[dest].deltas = espejarPose3D(actual.poses[poseIdx]?.deltas || {});
    poseIdx = dest;
    aviso.textContent = 'Pose espejada automáticamente en ' + (dest * 25) + '%.';
    pintar();
  };

  const cv = mk(d, 'canvas');
  cv.width = 480; cv.height = 460;
  cv.style.cssText = 'width:100%;max-height:42dvh;border-radius:14px;background:#091224;touch-action:none';
  const ctx = cv.getContext('2d');

  const filaPlay = mk(d, 'div', '', 'row');
  const btnPlay = mk(filaPlay, 'button', '▶ Probar', 'primary'); btnPlay.type = 'button';
  const btnCebolla = mk(filaPlay, 'button', 'Piel cebolla'); btnCebolla.type = 'button';
  const btnModo = mk(filaPlay, 'button', 'Modo B · PS1'); btnModo.type = 'button';
  const btnCurva = mk(filaPlay, 'button', 'Curva: suave'); btnCurva.type = 'button';

  const filaCam = mk(d, 'div', '', 'row');
  const lblYaw = mk(filaCam, 'small', '35°');
  const rngYaw = mk(filaCam, 'input'); rngYaw.type = 'range'; rngYaw.min = '0'; rngYaw.max = '360'; rngYaw.value = String(yaw);
  rngYaw.style.flex = '1';
  rngYaw.oninput = () => { yaw = Number(rngYaw.value); pintar(); };
  const bZm = mk(filaCam, 'button', '−'); bZm.type = 'button';
  const bZp = mk(filaCam, 'button', '+'); bZp.type = 'button';
  bZm.onclick = () => { zoom = Math.max(0.6, Math.round((zoom - 0.2) * 10) / 10); pintar(); };
  bZp.onclick = () => { zoom = Math.min(2.4, Math.round((zoom + 0.2) * 10) / 10); pintar(); };

  mk(d, 'small', 'ZONAS QUE CONTROLA ESTE CALIBRE (PARA MEZCLAR ACTUACIONES)', 'bv-lbl');
  const tiraZonas = mk(d, 'div', '', 'bv-chips');
  const btnsZona = {};
  for (const z of CLAVES_ZONA) {
    const b = mk(tiraZonas, 'button', NOMBRES_ZONA[z], 'bv-chip'); b.type = 'button';
    b.onclick = () => {
      const set = new Set(actual.zonas || CLAVES_ZONA);
      if (set.has(z) && set.size > 1) set.delete(z); else set.add(z);
      actual.zonas = [...set];
      pintarControles();
    };
    btnsZona[z] = b;
  }

  mk(d, 'small', 'MEZCLAR SOBRE CAPA BASE (OPCIONAL)', 'bv-lbl');
  const tiraMezcla = mk(d, 'div', '', 'bv-chips');

  const aviso = mk(d, 'output', 'Arrastra cualquier nodo en cada pose clave (0%, 25%, 50%, 75%) y guarda tu calibre por nombre.');
  const pie = mk(d, 'div', '', 'row');
  const btnResetPose = mk(pie, 'button', 'Limpiar pose'); btnResetPose.type = 'button';
  btnResetPose.onclick = () => { detener(); if (actual.poses[poseIdx]) actual.poses[poseIdx].deltas = {}; pintar(); };
  const btnAplicar = mk(pie, 'button', 'Aplicar actuación a la ficha', 'primary wide'); btnAplicar.type = 'button';

  function detener() {
    jugando = false;
    cancelAnimationFrame(raf);
    raf = 0;
    btnPlay.textContent = '▶ Probar';
  }

  function pintarBiblioteca() {
    tiraBib.replaceChildren();
    for (const c of biblioteca) {
      const b = mk(tiraBib, 'button', c.nombre, 'bv-chip'); b.type = 'button';
      b.setAttribute('aria-pressed', String(c.id === actual.id));
      b.onclick = () => {
        detener();
        actual = structuredClone(c);
        while (actual.poses.length < 4) actual.poses.push({ p: actual.poses.length * 0.25, deltas: {} });
        poseIdx = 0;
        inpNom.value = actual.nombre;
        pintarBiblioteca();
        pintarControles();
        pintar();
      };
    }
    tiraMezcla.replaceChildren();
    const bNone = mk(tiraMezcla, 'button', 'Sin capa base', 'bv-chip'); bNone.type = 'button';
    bNone.setAttribute('aria-pressed', String(!capaBaseId));
    bNone.onclick = () => { capaBaseId = ''; pintarBiblioteca(); pintar(); };
    for (const c of biblioteca.filter(x => x.id !== actual.id).slice(0, 5)) {
      const b = mk(tiraMezcla, 'button', '+ ' + c.nombre, 'bv-chip'); b.type = 'button';
      b.setAttribute('aria-pressed', String(capaBaseId === c.id));
      b.onclick = () => { capaBaseId = capaBaseId === c.id ? '' : c.id; pintarBiblioteca(); pintar(); };
    }
  }

  function pintarControles() {
    inpNom.value = actual.nombre;
    btnCebolla.setAttribute('aria-pressed', String(pielCebolla));
    btnModo.textContent = modoRender === 'ps1_3d' ? 'Modo B · PS1 3D' : 'Modo A · 2D';
    btnCurva.textContent = 'Curva: ' + (actual.curva || 'suave');
    lblYaw.textContent = Math.round(yaw) + '°';
    for (let i = 0; i < btnsPose.length; i++) btnsPose[i].setAttribute('aria-pressed', String(!jugando && poseIdx === i));
    const zSet = new Set(actual.zonas || CLAVES_ZONA);
    for (const z of CLAVES_ZONA) btnsZona[z].setAttribute('aria-pressed', String(zSet.has(z)));
  }

  function pintar(segPlay = null) {
    pintarControles();
    ctx.clearRect(0, 0, cv.width, cv.height);
    const capaBase = capaBaseId ? biblioteca.find(x => x.id === capaBaseId) : null;
    let mallaVis;
    let mallaAnterior = null;
    if (segPlay !== null) {
      const capas = capaBase ? [{ calibre: capaBase, peso: 1 }, { calibre: actual, peso: 1 }] : [{ calibre: actual, peso: 1 }];
      mallaVis = mezclarCalibres3D(mallaBase, capas, segPlay);
    } else {
      const prevIdx = (poseIdx + 3) % 4;
      if (pielCebolla && actual.poses[prevIdx]) {
        mallaAnterior = aplicarDeltasMalla3D(mallaBase, actual.poses[prevIdx].deltas || {}, { reconstruir: false });
      }
      const deltasAct = actual.poses[poseIdx]?.deltas || {};
      mallaVis = capaBase
        ? mezclarCalibres3D(mallaBase, [{ calibre: capaBase, peso: 1 }, { calibre: { ...actual, poses: [{ p: 0, deltas: deltasAct }, { p: 1, deltas: deltasAct }] }, peso: 1 }], 0)
        : aplicarDeltasMalla3D(mallaBase, deltasAct);
    }
    const res = renderizarMalla3D(ctx, mallaVis, cv.width, cv.height, {
      yawDeg: yaw, zoom, vistasImg, modo: modoRender,
      mostrarMalla: modoRender === 'ps1_3d', mostrarNodos: !jugando, nodoActivo,
      pielCebollaMalla: mallaAnterior, salida: false
    });
    ultProj = res.nodosProj || new Map();
  }

  btnPlay.onclick = () => {
    if (jugando) { detener(); pintar(); return; }
    jugando = true;
    t0 = performance.now();
    btnPlay.textContent = '⏸ Pausa';
    const paso = now => {
      if (!jugando) return;
      pintar((now - t0) / 1000);
      raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
  };
  btnCebolla.onclick = () => { pielCebolla = !pielCebolla; pintar(); };
  btnModo.onclick = () => { modoRender = modoRender === 'ps1_3d' ? '2d_vistas' : 'ps1_3d'; pintar(); };
  btnCurva.onclick = () => {
    const ord = ['suave', 'resorte', 'seco'];
    actual.curva = ord[(ord.indexOf(actual.curva || 'suave') + 1) % ord.length];
    pintar();
  };
  btnGuardarCal.onclick = () => {
    const nom = inpNom.value.trim();
    if (!nom) { aviso.textContent = 'Escribe un nombre para guardar el calibre.'; return; }
    actual.nombre = nom;
    const guardado = guardarCalibrePersonalizado({ ...actual, id: undefined, nombre: nom });
    biblioteca = listarBibliotecaCalibres();
    actual = structuredClone(guardado);
    pintarBiblioteca();
    pintar();
    aviso.textContent = 'Calibre "' + guardado.nombre + '" guardado en tu biblioteca universal.';
  };
  btnAplicar.onclick = () => {
    detener();
    if (inpNom.value.trim() && inpNom.value.trim() !== actual.nombre) {
      actual.nombre = inpNom.value.trim();
      const g = guardarCalibrePersonalizado({ ...actual, id: undefined, nombre: actual.nombre });
      actual = structuredClone(g);
    }
    if (!ficha.malla3d) ficha.malla3d = mallaBase;
    ficha.malla3d.activo = true;
    ficha.malla3d.modoRender = modoRender;
    ficha.actuacion3d = {
      calibreId: actual.id,
      calibreInline: structuredClone(actual),
      capaBaseId: capaBaseId || ''
    };
    onAplicar?.(ficha.actuacion3d, actual);
    d.close();
  };

  cv.onpointerdown = ev => {
    if (jugando) return;
    const r = cv.getBoundingClientRect();
    const px = ((ev.clientX - r.left) / r.width) * cv.width;
    const py = ((ev.clientY - r.top) / r.height) * cv.height;
    let cerca = null, best = 28;
    for (const n of mallaBase.nodos) {
      const p = ultProj.get(n.id);
      if (!p) continue;
      const dd = Math.hypot(p.x - px, p.y - py);
      if (dd < best) { best = dd; cerca = n; }
    }
    if (!cerca) return;
    nodoActivo = cerca.id;
    const curD = actual.poses[poseIdx]?.deltas?.[cerca.id] || { dx: 0, dy: 0, dz: 0 };
    cv.setPointerCapture(ev.pointerId);
    drag = { id: cerca.id, x0: ev.clientX, y0: ev.clientY, dx0: curD.dx || 0, dy0: curD.dy || 0, dz0: curD.dz || 0, w: r.width, h: r.height };
    aviso.textContent = 'Calibrando ' + cerca.nombre + ' en pose ' + (poseIdx * 25) + '%';
    pintar();
  };
  cv.onpointermove = ev => {
    if (!drag) return;
    const esc = Math.min(drag.w, drag.h) * 0.84 * zoom;
    const mx = (ev.clientX - drag.x0) / esc;
    const my = (ev.clientY - drag.y0) / esc;
    const rad = (yaw * Math.PI) / 180;
    if (!actual.poses[poseIdx]) actual.poses[poseIdx] = { p: poseIdx * 0.25, deltas: {} };
    actual.poses[poseIdx].deltas[drag.id] = {
      dx: Math.max(-0.5, Math.min(0.5, drag.dx0 + mx * Math.cos(rad))),
      dy: Math.max(-0.5, Math.min(0.5, drag.dy0 + my)),
      dz: Math.max(-0.5, Math.min(0.5, drag.dz0 + mx * Math.sin(rad)))
    };
    pintar();
  };
  cv.onpointerup = cv.onpointercancel = () => { drag = null; };

  d.onclose = () => {
    detener();
    for (const u of urls) URL.revokeObjectURL(u);
    d.replaceChildren();
    d.onclose = null;
  };

  pintarBiblioteca();
  d.showModal();
  pintar();
}

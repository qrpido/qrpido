// PYRORIG · Escultor táctil 2.5D/3D (zoom, nodos ampliados con dedos/cintura/rostro, giro 360° y Modo A / Modo B)
import { $ } from './dom.mjs';
import { crearMalla3D, construirTriangulos3D } from '../factory/malla3d.mjs';
import { renderizarMalla3D } from '../render/malla3d.mjs';

export async function abrirEscultor3D(ficha, fotos, onAplicar) {
  const d = $('#escultor3d');
  if (!d || !ficha) return;
  d.replaceChildren();
  const mk = (p, t, txt = '', cls = '') => { const n = document.createElement(t); if (txt) n.textContent = txt; if (cls) n.className = cls; p.append(n); return n; };

  let malla = ficha.malla3d ? structuredClone(ficha.malla3d) : crearMalla3D({ activo: true, modoRender: 'ps1_3d' });
  malla = construirTriangulos3D(malla);
  let yaw = Number(malla.anguloY) || 0;
  let pitch = 0;
  let zoom = 1;
  let vistaTrabajo = 'frontal'; // frontal | lateral | espalda | libre
  let nodoActivo = 'dedosDel';
  let mostrarMalla = true;
  let mostrarNodos = true;
  let drag = null;
  let ultProj = new Map();

  // Cargar imágenes disponibles de las vistas del personaje
  const idx = new Map((fotos || []).map(p => [p.clave || p.sha, p]));
  const vistasImg = new Map();
  const urls = [];
  let silFrente = null, silLateral = null;
  for (const v of (ficha.vistas || [])) {
    const p = idx.get(v.pieza);
    if (!p?.original) continue;
    if (v.k === 'frente' && p.rig?.silueta) silFrente = p.rig.silueta;
    if (v.k === 'perfil' && p.rig?.silueta) silLateral = p.rig.silueta;
    const u = URL.createObjectURL(p.original);
    urls.push(u);
    const im = new Image();
    try { im.src = u; await im.decode(); vistasImg.set(v.k, im); } catch {}
  }

  const cab = mk(d, 'div', '', 'row');
  mk(cab, 'h2', 'Escultor 2.5D / 3D');
  const cerrar = mk(cab, 'button', 'Cancelar'); cerrar.type = 'button'; cerrar.onclick = () => d.close();

  const barraModo = mk(d, 'div', '', 'banda');
  const bModoA = mk(barraModo, 'button', 'Modo A · 2D limpio'); bModoA.type = 'button';
  const bModoB = mk(barraModo, 'button', 'Modo B · 3D PS1'); bModoB.type = 'button';

  const barraVistas = mk(d, 'div', '', 'banda');
  const btnsVista = {};
  for (const [k, lbl, ang] of [['frontal', 'Frontal 0°', 0], ['lateral', 'Lateral 90°', 90], ['espalda', 'Espalda 180°', 180], ['libre', '360° Libre', null]]) {
    const b = mk(barraVistas, 'button', lbl); b.type = 'button';
    b.onclick = () => {
      vistaTrabajo = k;
      if (ang !== null) { yaw = ang; rngYaw.value = String(ang); }
      pintar();
    };
    btnsVista[k] = b;
  }

  const cv = mk(d, 'canvas');
  cv.width = 480; cv.height = 480;
  cv.style.cssText = 'width:100%;max-height:46dvh;border-radius:14px;background:#091224;touch-action:none';
  const ctx = cv.getContext('2d');

  const ctrlGiro = mk(d, 'div', '', 'row');
  const lblYaw = mk(ctrlGiro, 'small', 'Giro 0°');
  const rngYaw = mk(ctrlGiro, 'input'); rngYaw.type = 'range'; rngYaw.min = '0'; rngYaw.max = '360'; rngYaw.value = String(yaw);
  rngYaw.style.flex = '1';
  rngYaw.oninput = () => { yaw = Number(rngYaw.value); vistaTrabajo = 'libre'; pintar(); };

  const ctrlZoom = mk(d, 'div', '', 'row');
  const bZm = mk(ctrlZoom, 'button', 'Zoom −'); bZm.type = 'button';
  const lblZoom = mk(ctrlZoom, 'small', '100%');
  const bZp = mk(ctrlZoom, 'button', 'Zoom +'); bZp.type = 'button';
  const bWire = mk(ctrlZoom, 'button', 'Triángulos'); bWire.type = 'button';
  const bAuto = mk(ctrlZoom, 'button', 'Inflar silueta'); bAuto.type = 'button';

  bZm.onclick = () => { zoom = Math.max(0.6, Math.round((zoom - 0.2) * 10) / 10); pintar(); };
  bZp.onclick = () => { zoom = Math.min(2.6, Math.round((zoom + 0.2) * 10) / 10); pintar(); };
  bWire.onclick = () => { mostrarMalla = !mostrarMalla; pintar(); };
  bAuto.onclick = () => {
    malla = construirTriangulos3D(malla, { siluetaFrente: silFrente, siluetaLateral: silLateral });
    aviso.textContent = 'Volumen 2.5D inflado (' + malla.triangulos.length + ' triángulos).';
    pintar();
  };

  bModoA.onclick = () => { malla.modoRender = '2d_vistas'; pintar(); };
  bModoB.onclick = () => { malla.modoRender = 'ps1_3d'; pintar(); };

  const aviso = mk(d, 'output', 'Arrastra un nodo para esculpir (Frontal edita X/Y, Lateral edita Z/Y, 360° gira la cámara).');
  const pie = mk(d, 'div', '', 'row');
  const bGuardar = mk(pie, 'button', 'Aplicar 3D a la ficha', 'primary wide'); bGuardar.type = 'button';
  bGuardar.onclick = () => {
    malla.activo = true;
    malla.anguloY = yaw;
    ficha.malla3d = construirTriangulos3D(malla, { siluetaFrente: silFrente, siluetaLateral: silLateral });
    onAplicar?.(ficha.malla3d);
    d.close();
  };

  function pintar() {
    bModoA.setAttribute('aria-pressed', String(malla.modoRender === '2d_vistas'));
    bModoB.setAttribute('aria-pressed', String(malla.modoRender === 'ps1_3d'));
    bWire.setAttribute('aria-pressed', String(mostrarMalla));
    for (const [k, b] of Object.entries(btnsVista)) b.setAttribute('aria-pressed', String(vistaTrabajo === k));
    lblYaw.textContent = 'Giro ' + Math.round(yaw) + '°';
    lblZoom.textContent = Math.round(zoom * 100) + '%';
    ctx.clearRect(0, 0, cv.width, cv.height);
    const res = renderizarMalla3D(ctx, malla, cv.width, cv.height, {
      yawDeg: yaw, pitchDeg: pitch, zoom, vistasImg,
      modo: malla.modoRender, mostrarMalla, mostrarNodos, nodoActivo, salida: false
    });
    ultProj = res.nodosProj || new Map();
  }

  cv.onpointerdown = ev => {
    const r = cv.getBoundingClientRect();
    const px = ((ev.clientX - r.left) / r.width) * cv.width;
    const py = ((ev.clientY - r.top) / r.height) * cv.height;
    let cerca = null, best = 28;
    for (const n of malla.nodos) {
      const p = ultProj.get(n.id);
      if (!p) continue;
      const dd = Math.hypot(p.x - px, p.y - py);
      if (dd < best) { best = dd; cerca = n; }
    }
    cv.setPointerCapture(ev.pointerId);
    if (cerca) {
      nodoActivo = cerca.id;
      drag = { tipo: 'nodo', nodo: cerca, x0: ev.clientX, y0: ev.clientY, nx: cerca.x, ny: cerca.y, nz: cerca.z, w: r.width, h: r.height };
      aviso.textContent = 'Editando nodo: ' + cerca.nombre + ' (' + (vistaTrabajo === 'lateral' ? 'Z/Y' : 'X/Y') + ')';
      pintar();
    } else {
      drag = { tipo: 'orbita', x0: ev.clientX, y0: ev.clientY, yaw0: yaw, pitch0: pitch };
    }
  };
  cv.onpointermove = ev => {
    if (!drag) return;
    if (drag.tipo === 'orbita') {
      yaw = ((drag.yaw0 + (ev.clientX - drag.x0) * 0.65) % 360 + 360) % 360;
      pitch = Math.max(-35, Math.min(35, drag.pitch0 + (ev.clientY - drag.y0) * 0.35));
      vistaTrabajo = 'libre';
      rngYaw.value = String(Math.round(yaw));
      pintar();
    } else if (drag.tipo === 'nodo') {
      const escala = Math.min(drag.w, drag.h) * 0.84 * zoom;
      const dx = (ev.clientX - drag.x0) / escala;
      const dy = (ev.clientY - drag.y0) / escala;
      drag.nodo.y = Math.max(-0.6, Math.min(0.6, drag.ny + dy));
      if (vistaTrabajo === 'lateral') {
        drag.nodo.z = Math.max(-0.45, Math.min(0.45, drag.nz + dx));
      } else {
        const signo = vistaTrabajo === 'espalda' ? -1 : 1;
        drag.nodo.x = Math.max(-0.55, Math.min(0.55, drag.nx + dx * signo));
      }
      malla = construirTriangulos3D(malla, { siluetaFrente: silFrente, siluetaLateral: silLateral });
      pintar();
    }
  };
  cv.onpointerup = cv.onpointercancel = () => { drag = null; };

  d.onclose = () => {
    for (const u of urls) URL.revokeObjectURL(u);
    d.replaceChildren();
    d.onclose = null;
  };
  d.showModal();
  pintar();
}

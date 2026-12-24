import {
  obtenerProyectoEdtGuardado,
  guardarProyectoEdt,
  consultarEstadoDriveEdt,
  activarDriveEnProyectoEdt,
  listarActivosDriveEdt,
  descargarActivoDriveEdt,
  subirActivoDriveEdt,
  limpiarBlobChromaVerde
} from '../connectors/buzon-drive.mjs';
import { entrarConGoogle, usuarioActualNube } from '../connectors/nube.mjs';

export function abrirBuzonDrive(d, { obraActual, importarBlob, irAPersonajes, aviso } = {}) {
  if (!d) return;
  let proyectos = [];
  let proyectoSel = obtenerProyectoEdtGuardado(obraActual?.id || '');
  let driveConectado = false;
  let writerActual = '';
  let activos = [];
  let ocupado = false;
  let cerrado = false;
  let autoChroma = true;
  let reemplazarNombre = true;

  d.replaceChildren();
  const el = (p, tag, txt, cls) => { const n = document.createElement(tag); if (txt) n.textContent = txt; if (cls) n.className = cls; p.append(n); return n; };
  const btn = (p, txt, fn, cls) => { const b = el(p, 'button', txt, cls); b.type = 'button'; b.onclick = fn; return b; };

  const cab = el(d, 'div', '', 'row');
  const tw = el(cab, 'div', '');
  el(tw, 'h2', 'Buzón Drive · Cloud Functions (EDT)');
  el(tw, 'small', 'Hidratación directa vía OAuth de EDT (sin Apps Script) y carga en lote con Chroma #00FF00', 'bv-sub');
  btn(cab, 'Cerrar', () => d.close());

  const body = el(d, 'div', '', 'bv-body');
  const estadoBox = el(body, 'div', '', 'acct-box');
  const proyWrap = el(body, 'div', '', 'bv-body');
  const optsRow = el(body, 'div', '', 'row bv-act');
  const chromaBtn = btn(optsRow, 'Auto-Chroma #00FF00 · Sí', () => {
    autoChroma = !autoChroma;
    chromaBtn.setAttribute('aria-pressed', String(autoChroma));
    chromaBtn.textContent = autoChroma ? 'Auto-Chroma #00FF00 · Sí' : 'Auto-Chroma #00FF00 · No';
  });
  chromaBtn.setAttribute('aria-pressed', 'true');
  const repBtn = btn(optsRow, 'Reemplazar por nombre · Sí', () => {
    reemplazarNombre = !reemplazarNombre;
    repBtn.setAttribute('aria-pressed', String(reemplazarNombre));
    repBtn.textContent = reemplazarNombre ? 'Reemplazar por nombre · Sí' : 'Reemplazar por nombre · No';
  });
  repBtn.setAttribute('aria-pressed', 'true');

  const actRow = el(body, 'div', '', 'row bv-act');
  const listBtn = btn(actRow, 'Consultar Drive', () => consultar(), 'primary');
  const allBtn = btn(actRow, 'Hidratar todo', () => hidratarLote());
  allBtn.disabled = true;

  const upInput = el(body, 'input');
  upInput.type = 'file'; upInput.multiple = true; upInput.accept = 'image/png,image/jpeg,image/webp,application/json,audio/*'; upInput.hidden = true;
  const upDriveBtn = btn(actRow, 'Subir PNGs a Drive', () => upInput.click());
  upDriveBtn.disabled = true;

  const locInput = el(body, 'input');
  locInput.type = 'file'; locInput.multiple = true; locInput.accept = 'image/png,image/jpeg,image/webp'; locInput.hidden = true;
  const locBtn = btn(actRow, '+ Lote local (Chroma)', () => locInput.click());

  const stat = el(d, 'output', '', 'bv-stat');
  const listaEl = el(d, 'div', '', 'bv-body');
  const setStat = (m, tipo = '') => { stat.textContent = m; stat.dataset.tipo = tipo; };

  const actualizarBotones = () => {
    const puedeDrive = Boolean(proyectoSel && driveConectado && !ocupado);
    listBtn.disabled = !proyectoSel || ocupado;
    allBtn.disabled = !activos.length || ocupado;
    upDriveBtn.disabled = !puedeDrive;
    locBtn.disabled = ocupado;
  };

  async function procesarEImportar(blob, nombre) {
    let finalBlob = blob;
    let chromaOk = false;
    if (autoChroma && (/^image\//i.test(blob.type || '') || /\.png$/i.test(nombre))) {
      const rCh = await limpiarBlobChromaVerde(blob);
      finalBlob = rCh.blob;
      chromaOk = rCh.limpiado;
    }
    const res = await importarBlob(finalBlob, nombre, { reemplazarPorNombre: reemplazarNombre });
    return { ...(res || { estado: 'nueva' }), chromaOk };
  }

  function pintarProyectos() {
    proyWrap.replaceChildren();
    if (!proyectos.length) return;
    el(proyWrap, 'small', 'PROYECTO EDT CONECTADO (' + proyectos.length + ')', 'bv-lbl');
    const chips = el(proyWrap, 'div', '', 'bv-chips');
    for (const pr of proyectos) {
      const b = btn(chips, pr.nombre || pr.id, () => {
        proyectoSel = pr.id;
        guardarProyectoEdt(obraActual?.id || '', proyectoSel);
        activos = [];
        pintarProyectos();
        pintarLista();
        actualizarBotones();
        if (driveConectado) consultar();
      }, 'bv-chip');
      b.setAttribute('aria-pressed', String(pr.id === proyectoSel));
    }
  }

  function pintarLista() {
    listaEl.replaceChildren();
    actualizarBotones();
    if (!activos.length) return;
    el(listaEl, 'small', 'ACTIVOS EN DRIVE (' + activos.length + ')', 'bv-lbl');
    for (const it of activos) {
      const row = el(listaEl, 'div', '', 'acct-box');
      const titulo = it.carpeta ? (it.carpeta + '/' + it.name) : it.name;
      el(row, 'strong', titulo);
      const kb = it.size ? (Math.max(1, Math.round(it.size / 1024)) + ' KB') : '';
      el(row, 'small', [it.mimeType, kb].filter(Boolean).join(' · ') || 'Listo para hidratar');
      const b = btn(row, 'Traer a Piezas', async () => {
        if (ocupado) return;
        ocupado = true; b.disabled = true; actualizarBotones();
        try {
          setStat('Descargando ' + it.name + '…');
          const { blob, nombre } = await descargarActivoDriveEdt(proyectoSel, it.fileId, it.name);
          const r = await procesarEImportar(blob, nombre);
          setStat((r.estado === 'reemplazada' ? 'Pieza reemplazada: ' : 'Importado en Piezas: ') + nombre + (r.chromaOk ? ' (Chroma #00FF00 limpio)' : ''), 'ok');
          aviso?.('Pieza hidratada: ' + nombre);
        } catch (e) {
          setStat('Error: ' + (e?.message || e), 'err');
        } finally {
          ocupado = false; b.disabled = false; actualizarBotones();
        }
      });
    }
  }

  async function inicializar() {
    estadoBox.replaceChildren();
    if (!navigator?.onLine) {
      el(estadoBox, 'strong', 'Modo sin conexión (100 % Local)');
      el(estadoBox, 'small', 'Usa "+ Lote local (Chroma)" para cargar PNGs desde el dispositivo y limpiar #00FF00 offline.');
      setStat('Sin red · carga local disponible.', 'warn');
      actualizarBotones();
      return;
    }
    const u = await usuarioActualNube().catch(() => null);
    if (!u) {
      el(estadoBox, 'strong', 'Sesión Google requerida para Drive OAuth');
      el(estadoBox, 'small', 'Conecta tu cuenta Google para leer los proyectos de EDT o usa "+ Lote local (Chroma)" sin iniciar sesión.');
      btn(estadoBox, 'Conectar con Google', async () => {
        try { const nu = await entrarConGoogle(); if (nu) await inicializar(); }
        catch (e) { setStat('Error Google: ' + (e?.message || e), 'err'); }
      }, 'primary');
      setStat('Inicia sesión o carga un lote local.', 'warn');
      actualizarBotones();
      return;
    }
    setStat('Consultando proyectos y Drive OAuth en Cloud Functions de EDT…');
    try {
      const est = await consultarEstadoDriveEdt();
      if (cerrado) return;
      proyectos = est.proyectos;
      driveConectado = est.driveConectado;
      if (!proyectoSel || !proyectos.some(p => p.id === proyectoSel)) {
        proyectoSel = proyectos[0]?.id || '';
        if (proyectoSel) guardarProyectoEdt(obraActual?.id || '', proyectoSel);
      }
      el(estadoBox, 'strong', driveConectado ? 'Drive OAuth (EDT) · Conectado' : 'Drive OAuth (EDT) · Pendiente de vincular');
      el(estadoBox, 'small', driveConectado
        ? 'Conectado directamente a Cloud Functions (/edt-api/cuenta/sync · drive62). Cero Apps Script.'
        : 'Vincula tu cuenta en EDT (Equipo → Drive) o carga tus PNGs con "+ Lote local (Chroma)".');
      if (!driveConectado) {
        btn(estadoBox, 'Abrir Drive en EDT (/edt)', () => {
          if (typeof window !== 'undefined') window.open('/edt', '_blank', 'noopener');
        });
      }
      pintarProyectos();
      actualizarBotones();
      if (driveConectado && proyectoSel) {
        await consultar();
      } else {
        setStat(proyectos.length ? 'Listo. Puedes vincular Drive en EDT o cargar PNGs en lote local.' : 'Crea un proyecto en EDT o usa "+ Lote local (Chroma)".', 'warn');
      }
    } catch (e) {
      if (cerrado) return;
      el(estadoBox, 'strong', 'No se pudo consultar EDT Cloud Functions');
      el(estadoBox, 'small', String(e?.message || e));
      setStat('Error EDT: ' + (e?.message || e), 'err');
      actualizarBotones();
    }
  }

  async function consultar() {
    if (!proyectoSel || ocupado) return;
    ocupado = true; actualizarBotones();
    setStat('Consultando carpeta Drive del proyecto EDT…');
    try {
      const r = await listarActivosDriveEdt(proyectoSel);
      if (cerrado) return;
      writerActual = r.writer;
      activos = r.items.filter(x => /^image\//i.test(x.mimeType || ''));
      pintarLista();
      if (r.aviso === 'SIN_CARPETA_DRIVE') {
        setStat('Este tablero aún no tiene carpeta Drive activa. Pulsa Activar Drive OAuth o usa "+ Lote local (Chroma)".', 'warn');
        const box = el(listaEl, 'div', '', 'acct-box');
        el(box, 'strong', 'Carpeta Drive aún no activada en este proyecto');
        btn(box, 'Activar Drive OAuth en este proyecto', async () => {
          try {
            setStat('Activando Drive OAuth en Cloud Functions…');
            await activarDriveEnProyectoEdt(proyectoSel);
            await consultar();
          } catch (e) { setStat('Error activando Drive: ' + (e?.message || e), 'err'); }
        }, 'primary');
      } else if (!activos.length) {
        setStat('Carpeta Drive conectada (0 imágenes todavía). Usa "Subir PNGs a Drive" o "+ Lote local (Chroma)".', 'warn');
      } else {
        setStat('Detectados ' + activos.length + ' activo(s) en Drive (EDT). Pulsa "Hidratar todo".', 'ok');
      }
    } catch (e) {
      setStat('Error Drive: ' + (e?.message || e), 'err');
    } finally {
      ocupado = false; actualizarBotones();
    }
  }

  async function hidratarLote() {
    if (!activos.length || ocupado) return;
    ocupado = true; actualizarBotones();
    let nuevas = 0, reemplazadas = 0, repetidas = 0, chromaN = 0, errN = 0;
    try {
      for (let i = 0; i < activos.length; i++) {
        if (cerrado) break;
        const it = activos[i];
        setStat('Hidratando ' + (i + 1) + '/' + activos.length + ' · ' + it.name + '…');
        try {
          const { blob, nombre } = await descargarActivoDriveEdt(proyectoSel, it.fileId, it.name);
          const r = await procesarEImportar(blob, nombre);
          if (r.estado === 'reemplazada') reemplazadas++;
          else if (r.estado === 'repetida') repetidas++;
          else nuevas++;
          if (r.chromaOk) chromaN++;
        } catch {
          errN++;
        }
      }
      const resTxt = 'Hidratación lista: ' + nuevas + ' nuevas · ' + reemplazadas + ' reemplazadas' + (repetidas ? ' · ' + repetidas + ' iguales' : '') + (chromaN ? ' · ' + chromaN + ' Chroma limpio' : '') + (errN ? ' · ' + errN + ' errores' : '') + '.';
      setStat(resTxt, errN ? 'warn' : 'ok');
      aviso?.(resTxt);
      if (irAPersonajes && (nuevas + reemplazadas > 0)) {
        btn(listaEl, 'Ir a Personajes → Auto-vincular', () => { d.close(); irAPersonajes(); }, 'primary wide');
      }
    } finally {
      ocupado = false; actualizarBotones();
    }
  }

  upInput.onchange = async () => {
    const files = Array.from(upInput.files || []);
    upInput.value = '';
    if (!files.length || !proyectoSel || ocupado) return;
    ocupado = true; actualizarBotones();
    let okN = 0, repN = 0, errN = 0;
    try {
      if (writerActual !== 'drive61') {
        setStat('Activando escritor Drive OAuth en el proyecto…');
        await activarDriveEnProyectoEdt(proyectoSel);
        writerActual = 'drive61';
      }
      for (let i = 0; i < files.length; i++) {
        if (cerrado) break;
        setStat('Subiendo a Drive ' + (i + 1) + '/' + files.length + ' · ' + files[i].name + '…');
        try {
          const r = await subirActivoDriveEdt(proyectoSel, files[i]);
          if (r.replaced) repN++; else okN++;
        } catch { errN++; }
      }
      setStat('Drive actualizado: ' + okN + ' subidos · ' + repN + ' reemplazados' + (errN ? ' · ' + errN + ' errores' : '') + '.', errN ? 'warn' : 'ok');
    } catch (e) {
      setStat('Error subiendo a Drive: ' + (e?.message || e), 'err');
    } finally {
      ocupado = false; actualizarBotones();
      if (!cerrado && driveConectado && proyectoSel) await consultar();
    }
  };

  locInput.onchange = async () => {
    const files = Array.from(locInput.files || []);
    locInput.value = '';
    if (!files.length || ocupado) return;
    ocupado = true; actualizarBotones();
    let nuevas = 0, reemplazadas = 0, repetidas = 0, chromaN = 0, errN = 0;
    try {
      for (let i = 0; i < files.length; i++) {
        if (cerrado) break;
        const f = files[i];
        setStat('Procesando lote ' + (i + 1) + '/' + files.length + ' · ' + f.name + '…');
        try {
          const r = await procesarEImportar(f, f.name);
          if (r.estado === 'reemplazada') reemplazadas++;
          else if (r.estado === 'repetida') repetidas++;
          else nuevas++;
          if (r.chromaOk) chromaN++;
        } catch { errN++; }
      }
      const resTxt = 'Lote local listo: ' + nuevas + ' nuevas · ' + reemplazadas + ' reemplazadas' + (repetidas ? ' · ' + repetidas + ' iguales' : '') + (chromaN ? ' · ' + chromaN + ' Chroma #00FF00 limpio' : '') + (errN ? ' · ' + errN + ' errores' : '') + '.';
      setStat(resTxt, errN ? 'warn' : 'ok');
      aviso?.(resTxt);
      if (irAPersonajes && (nuevas + reemplazadas > 0)) {
        btn(listaEl, 'Ir a Personajes → Auto-vincular', () => { d.close(); irAPersonajes(); }, 'primary wide');
      }
    } finally {
      ocupado = false; actualizarBotones();
    }
  };

  d.onclose = () => { cerrado = true; d.replaceChildren(); d.onclose = null; };
  d.showModal();
  void inicializar();
}

import { proponerDireccionPiro, escenasDireccionPiro } from './piro-direccion-v1.js';

const CAMARAS = [[
  'centro','Centro'],['plano_general','General'],['zoom_actor','Medio / actor'],
  ['tension_ojos','Primer plano de ojos'],['ots_izq','Sobre hombro izquierdo'],
  ['ots_der','Sobre hombro derecho'],['rack_focus','Detalle aproximado (rack focus)'],
  ['dolly_lento','Dolly lento'],['zoom_in','Zoom de entrada'],['zoom_out','Zoom de salida']
];
const permitidas = new Set(CAMARAS.map(([id]) => id));
const enContexto = (destino, actual) => actual?.proyecto === destino?.proyecto && actual?.episodio === destino?.episodio;
const estaVacio = c => c?.editable === true && c?.episodio && c?.vacio === true;
const seg = n => Number(n.toFixed(3)).toLocaleString('es-CO');

function faltantes(propuesta, biblioteca) {
  const actores = new Set((biblioteca?.personajes || []).filter(Boolean).map(p => p.id));
  const fondos = new Set((biblioteca?.escenarios || []).filter(Boolean).map(e => e.id));
  const ids = new Set();
  for (const { escena } of propuesta.tomas) {
    if (!fondos.has(escena.escenario)) ids.add('Escenario: ' + escena.escenario);
    for (const actor of escena.actores) if (!actores.has(actor.id)) ids.add('Personaje: ' + actor.id);
  }
  return [...ids];
}

export function montarDireccionPiroEditor({ dialogo, leerContexto, leerBiblioteca, aplicar }) {
  const el = id => dialogo.querySelector('#dir-piro-' + id);
  const entrada=el('entrada'), resultado=el('resultado'), estado=el('estado'), btnAplicar=el('usar'), btnProponer=el('proponer'), btnCerrar=el('cerrar');
  let destino = null, propuesta = null, vigente = null, guardando = false, falta = [], focoAnterior = null;

  function avisar(m) { estado.textContent = m; }
  function elegible() {
    const actual = leerContexto();
    return !guardando && propuesta && entrada.value === vigente && !falta.length &&
      enContexto(destino, actual) && estaVacio(actual);
  }
  function botones() {
    btnAplicar.disabled = !elegible();
    btnProponer.disabled = guardando;
    btnCerrar.disabled = guardando;
    entrada.disabled = guardando;
    resultado.querySelectorAll('input, textarea, select').forEach(c => { c.disabled = guardando; });
  }
  function crear(tag, texto) {
    const x = document.createElement(tag);
    if (texto !== undefined) x.textContent = texto;
    return x;
  }
  function campo(fila, nombre, control) {
    const etiqueta = crear('label', nombre);
    etiqueta.append(control); fila.append(etiqueta);
  }
  function repintar() {
    resultado.replaceChildren();
    if (!propuesta) return;
    for (const [i, toma] of propuesta.tomas.entries()) {
      const item = crear('li');
      const tiempo = propuesta.lineaTiempo[i];
      item.append(crear('strong', (i+1) + '. ' + toma.tipo + ' · ' + seg(tiempo.inicio) + '–' + seg(tiempo.fin) + ' s'));
      const camara = crear('select');
      camara.className = 'sel';
      for (const [id,titulo] of CAMARAS) {
        const option = crear('option', titulo); option.value = id; camara.append(option);
      }
      camara.value = toma.escena.camara;
      campo(item, 'Cámara', camara);
      const prioridad = crear('input'); prioridad.type = 'checkbox'; prioridad.checked = Boolean(toma.bloqueada);
      campo(item, 'Conservar esta toma al volver a proponer', prioridad);
      const marcar = () => { prioridad.checked = true; toma.bloqueada = true; };
      prioridad.addEventListener('change', () => { toma.bloqueada = prioridad.checked; });
      camara.addEventListener('change', () => {
        if (permitidas.has(camara.value)) { toma.escena.camara = camara.value; marcar(); }
      });
      if (toma.escena.hablante !== 'ninguno') {
        const texto = crear('textarea'); texto.className='inp'; texto.rows=2;
        texto.value = toma.escena.texto; texto.maxLength = 1200;
        texto.addEventListener('input', () => { toma.escena.texto=texto.value.trim(); marcar(); });
        campo(item, 'Diálogo de ' + toma.escena.hablante, texto);
      }
      for (const nota of toma.notas || []) item.append(crear('p', nota.replace(/^[A-Z_]+: /, '')));
      resultado.append(item);
    }
  }
  function proponer() {
    if (guardando) return;
    try {
      if (!enContexto(destino, leerContexto())) throw Error('Cambiaste de episodio. Cierra esta ventana y vuelve a abrir Dirección.');
      if (entrada.value.length > 64000) throw Error('El JSON supera el límite de 64.000 caracteres.');
      const idea = JSON.parse(entrada.value);
      propuesta = proponerDireccionPiro(idea, propuesta);
      vigente = entrada.value;
      falta = faltantes(propuesta, leerBiblioteca());
      const info = propuesta.tomas.length + ' tomas · ' + seg(propuesta.duracion) + ' s. ';
      const huérfanas = propuesta.incidencias.length ? propuesta.incidencias.length + ' toma(s) bloqueada(s) sin beat nuevo: se conservaron al final. ' : '';
      avisar(info + huérfanas + (falta.length ? 'Faltan referencias del proyecto: ' + falta.join(', ') + '.' :
        'Revisa cámara, vestuario, objetos y sonido. La vista previa no genera voz ni guarda escenas.'));
      repintar();
    } catch (error) {
      vigente = null;
      // Una entrada inválida no descarta correcciones manuales en memoria.
      avisar('No se generó una propuesta. ' + (error instanceof SyntaxError ? 'El JSON no es válido.' : error.message));
    }
    botones();
  }
  async function usar() {
    if (!elegible()) { avisar('Solo puedes añadir al mismo episodio si sigue vacío y editable. No se cambió ninguna escena.'); botones(); return; }
    const escenas = escenasDireccionPiro(propuesta);
    if (escenas.some(s => s.hablante !== 'ninguno' && !s.texto.trim())) { avisar('Completa los diálogos que vas a usar.'); return; }
    guardando = true;
    botones();
    try {
      // La capa Editor vuelve a leer el episodio justo antes de mutar y usa su guardado nativo.
      const r = await aplicar(destino, escenas);
      if (r?.aplicada) {
        propuesta = null; vigente = null; falta = []; resultado.replaceChildren();
        if (r.guardada) {
          avisar('Tomas guardadas en el episodio. Cierra para revisarlas en Escenas.');
        } else {
          avisar('Tomas añadidas en este Editor. La nube no confirmó el guardado; no se informó como guardado.');
        }
      } else {
        avisar('No se añadieron tomas. El episodio cambió, ya tiene escenas o no está disponible para editar.');
      }
    } catch (e) {
      avisar('No se pudo confirmar la operación. Revisa el episodio y el estado de guardado antes de reintentar.');
    } finally {
      guardando = false; botones();
    }
  }

  const cerrar = () => { if (!guardando) dialogo.close(); };
  btnCerrar.addEventListener('click', cerrar);
  btnAplicar.addEventListener('click', usar);
  btnProponer.addEventListener('click', proponer);
  entrada.addEventListener('input', () => {
    if (entrada.value !== vigente) avisar('El JSON cambió. Vuelve a proponer; se mantienen las tomas bloqueadas.');
    botones();
  });
  dialogo.addEventListener('cancel', e => { if (guardando) e.preventDefault(); });
  dialogo.addEventListener('close', () => { if (focoAnterior?.isConnected) focoAnterior.focus(); });
  return {
    abrir() {
      const actual = leerContexto();
      if (!estaVacio(actual)) return false;
      if (!enContexto(destino, actual)) {
        destino = { proyecto: actual.proyecto, episodio: actual.episodio };
        solicitudNueva();
      }
      focoAnterior = document.activeElement;
      if (!dialogo.open) dialogo.showModal();
      botones(); entrada.focus(); return true;
    }
  };

  function solicitudNueva() {
    propuesta = null; vigente = null; falta = []; entrada.value = ''; resultado.replaceChildren();
    avisar('Pega la idea estructurada en formato PIRO-DIR/1. No se llama a ningún servicio de IA.');
  }
}

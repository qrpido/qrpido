// Propuesta privada desde beats estructurados. Sin red, sin IA, sin escrituras de Editor.
const TIPOS = new Set(['entrada', 'busqueda', 'descubrimiento', 'mirada', 'dialogo', 'reaccion', 'detalle', 'pausa']);
const TIEMPOS = { entrada: 2.5, busqueda: 1.6, descubrimiento: 1.1, mirada: 0.9, dialogo: 2.6, reaccion: 0.9, detalle: 1.2, pausa: 0.8 };
const POS = new Set(['izq', 'centro', 'der']);
const ANCLAJES = new Set(['bolsillo', 'mano_del', 'mano_tras']);
const CIERRE = 'boca_cerrada';
const copiar = v => JSON.parse(JSON.stringify(v));
const slug = s => typeof s === 'string' && /^[a-z0-9][a-z0-9_-]{0,79}$/i.test(s);
const redondear = v => Math.round(v * 1000) / 1000;

function exigir(ok, detalle) {
  if (!ok) throw new TypeError('PIRO-DIR/1: ' + detalle);
}
function actorEditor(persona, dos) {
  const a = { id: persona.id, posicion: persona.posicion, boca: CIERRE, mirada: dos ? 'interlocutor' : 'camara',
    brazo: 'articulado', brazoTras: 'articulado', modoManos: 'rig_dedos' };
  for (const k of ['cuerpo', 'cabeza', 'lotePrueba', 'loteModo', 'ojos', 'cejas']) if (slug(persona[k])) a[k] = persona[k];
  if (Number.isFinite(persona.escala) && persona.escala >= 0.25 && persona.escala <= 3) a.escala = persona.escala;
  return a;
}
function estadoPersonajes(idea) {
  exigir(Array.isArray(idea.personajes) && idea.personajes.length >= 1 && idea.personajes.length <= 2, 'se requiere uno o dos personajes');
  const ids = new Set(), dos = idea.personajes.length === 2;
  const actores = idea.personajes.map((p, i) => {
    exigir(p && slug(p.id) && !ids.has(p.id), 'ID de personaje inválido o duplicado');
    ids.add(p.id);
    const posicion = p.posicion ?? (dos ? (i === 0 ? 'izq' : 'der') : 'centro');
    exigir(POS.has(posicion), 'posición no compatible para ' + p.id);
    return actorEditor({ ...p, posicion }, dos);
  });
  if (dos) exigir(actores.every(a => a.posicion !== 'centro') && actores[0].posicion !== actores[1].posicion,
    'para plano/contraplano, ubica un personaje a cada lado');
  actores.sort((a, b) => (a.posicion === 'izq' ? -1 : 1) - (b.posicion === 'izq' ? -1 : 1));
  return { actores, ids };
}
function propiedadEvento(propId, prop, estado, instante = 0) {
  const evt = { id: propId, actorId: estado.actor, t: instante, anclaje: estado.anclaje, size: prop.size ?? 110, sobre_torso: true, conservar_pose: estado.anclaje !== 'bolsillo' };
  if (prop.slot) evt.slot = prop.slot;
  else evt.prop = propId;
  return evt;
}
function escogerCamara(tipo, actor, actores) {
  if (tipo === 'entrada') return { intencion: 'general', preset: 'plano_general' };
  if (tipo === 'busqueda') return { intencion: 'medio', preset: 'zoom_actor' };
  if (tipo === 'descubrimiento') return { intencion: 'primer_plano', preset: 'tension_ojos' };
  if (tipo === 'detalle') return { intencion: 'detalle_objeto', preset: 'rack_focus', requiereEncuadreManual: true };
  if (tipo === 'pausa') return { intencion: 'silencio', preset: 'centro' };
  if (actores.length === 1) return { intencion: tipo === 'reaccion' ? 'primer_plano' : 'medio', preset: 'zoom_actor' };
  return actor.posicion === 'izq' ? { intencion: 'contraplano_izquierda', preset: 'ots_der' } :
    { intencion: 'contraplano_derecha', preset: 'ots_izq' };
}
function validarReferencia(beat, ids, props) {
  exigir(beat && slug(beat.id) && TIPOS.has(beat.tipo), 'tipo o ID de beat no reconocido');
  if (beat.tipo !== 'pausa') exigir(ids.has(beat.actor), 'falta actor válido en ' + beat.id);
  if (beat.actor !== undefined) exigir(ids.has(beat.actor), 'actor no declarado en ' + beat.id);
  if (beat.objetivo !== undefined) exigir(ids.has(beat.objetivo) && beat.actor !== beat.objetivo, 'objetivo inexistente o idéntico al actor en ' + beat.id);
  if (beat.prop !== undefined) exigir(Object.hasOwn(props, beat.prop), 'prop no declarado en ' + beat.id);
  if (beat.tipo === 'detalle') exigir(beat.prop, 'el detalle necesita un objeto ya declarado');
  if (beat.anclaje !== undefined) exigir(ANCLAJES.has(beat.anclaje), 'anclaje no compatible en ' + beat.id);
  if (beat.actorProp !== undefined) exigir(ids.has(beat.actorProp), 'portador de objeto inválido en ' + beat.id);
  if (beat.actorProp !== undefined || beat.anclaje !== undefined) exigir(beat.prop, 'el portador/anclaje necesita objeto declarado en ' + beat.id);
  if (beat.duracion !== undefined) exigir(Number.isFinite(beat.duracion) && beat.duracion >= 0.5 && beat.duracion <= 30, 'duración fuera de 0,5–30 s en ' + beat.id);
  if (beat.tipo === 'dialogo') exigir(typeof beat.texto === 'string' && beat.texto.trim().length > 0, 'diálogo sin texto en ' + beat.id);
}
function estadosProp(props, ids) {
  const estados = new Map();
  for (const [id, p] of Object.entries(props)) {
    exigir(slug(id) && p && (!p.slot || slug(p.slot)), 'objeto inválido');
    if (p.size !== undefined) exigir(Number.isFinite(p.size) && p.size >= 16 && p.size <= 600, 'tamaño de objeto fuera de rango');
    if (p.actor !== undefined || p.anclaje !== undefined) {
      exigir(ids.has(p.actor) && ANCLAJES.has(p.anclaje), 'anclaje inicial de objeto inválido: ' + id);
      estados.set(id, { actor: p.actor, anclaje: p.anclaje });
    }
  }
  return estados;
}

function proyectarBeat(beat, idea, reparto, props, estados) {
  const actores = copiar(reparto.actores), actor = actores.find(a => a.id === beat.actor);
  const objetivo = actor ? actores.find(a => a.id === (beat.objetivo ?? actores.find(a => a.id !== beat.actor)?.id)) : null;
  const duracion = redondear(beat.duracion ?? TIEMPOS[beat.tipo]);
  const { intencion, preset, requiereEncuadreManual } = escogerCamara(beat.tipo, actor, actores);
  const hablante = beat.tipo === 'dialogo' ? actor.id : 'ninguno';
  const actos = [], notas = [];
  const eventosObjetos = [...estados].map(([id, estado]) => propiedadEvento(id, props[id], estado));
  const poner = (id, t, campos) => actos.push({ actorId: id, t: redondear(t), ...campos });
  if (beat.prop && beat.anclaje) {
    const estadoNuevo = { actor: beat.actorProp ?? actor.id, anclaje: beat.anclaje };
    const t = redondear(Math.min(duracion * 0.32, 0.5));
    const previo = estados.get(beat.prop);
    if (previo && previo.actor !== estadoNuevo.actor) {
      eventosObjetos.push({ ...propiedadEvento(beat.prop, props[beat.prop], previo, t), visible: false });
    }
    eventosObjetos.push({ ...propiedadEvento(beat.prop, props[beat.prop], estadoNuevo, t), visible: true });
    estados.set(beat.prop, estadoNuevo);
  }
  if (beat.prop && !estados.has(beat.prop) && beat.tipo === 'detalle') notas.push('OBJETO_SIN_PORTADOR: asignar objeto a la mano o colocar una toma manual.');
  if (requiereEncuadreManual) notas.push('ENCUADRE_MANUAL: rack_focus no centra de forma exacta el objeto.');
  if (beat.tipo === 'entrada') {
    const inicio = redondear(Math.min(duracion * 0.12, 0.2)), freno = redondear(duracion * 0.8);
    poner(actor.id, inicio, { actuacion: 'caminar', dur: redondear(freno - inicio) });
    poner(actor.id, freno, { actuacion: 'ninguna' });
  } else if (beat.tipo === 'busqueda') {
    poner(actor.id, 0.12, { mirada: 'abajo_culpa', mano: 'mano_pecho' });
    notas.push('GESTO_MANUAL: revisar que la mano llegue a la ubicación real del bolsillo del vestuario.');
  } else if (beat.tipo === 'descubrimiento') {
    poner(actor.id, 0, { mirada: 'shock', ojos: 'indignado' });
  } else if (beat.tipo === 'mirada') {
    poner(actor.id, 0, { mirada: 'interlocutor', cejas: 'duda' });
  } else if (beat.tipo === 'reaccion') {
    poner(actor.id, 0, { mirada: 'interlocutor', actuacion: 'asentir', dur: redondear(Math.min(duracion, 0.7)) });
  }
  // Reacción de escucha en el mismo beat, sin voz ni sincronía labial para ese actor.
  if (beat.reaccionSimultanea === true && objetivo && actor) {
    const t = redondear(Math.min(duracion * 0.55, 1.2));
    poner(objetivo.id, t, { mirada: 'interlocutor', actuacion: 'asentir', dur: redondear(Math.min(0.65, duracion - t)) });
  }
  const escena = {
    id: beat.id, modo: 'rig', duracion, actores, hablante, actor: actor?.id ?? actores[0].id,
    texto: hablante === 'ninguno' ? '' : beat.texto.trim(), escenario: idea.escenario,
    camara: preset, actuacion: 'ninguna', eventos_actuacion: actos,
    eventos_objetos: eventosObjetos, vida_auto: hablante !== 'ninguno',
  };
  if (idea.zona) escena.zona = idea.zona;
  return { beatId: beat.id, tipo: beat.tipo, objetivo: objetivo?.id ?? '', intencionCamara: intencion, bloqueada: false, escena, notas };
}

/** Devuelve propuestas y tiempos. Conserva tomas manuales bloqueadas por beatId estable. */
export function proponerDireccionPiro(idea, propuestaAnterior = null) {
  exigir(idea?.version === 'PIRO-DIR/1' && slug(idea.escenario) && (!idea.zona || slug(idea.zona)), 'versión/escenario/zona inválidos');
  exigir(Array.isArray(idea.beats) && idea.beats.length > 0 && idea.beats.length <= 60, 'se requieren 1–60 beats');
  const reparto = estadoPersonajes(idea), props = idea.props ?? {};
  exigir(props && typeof props === 'object' && !Array.isArray(props), 'props debe ser objeto');
  const estados = estadosProp(props, reparto.ids);
  const bloqueadas = new Map();
  for (const toma of propuestaAnterior?.tomas || []) {
    if (!toma?.bloqueada) continue;
    exigir(slug(toma.beatId) && toma.escena && Number.isFinite(toma.escena.duracion) && toma.escena.duracion > 0, 'toma bloqueada no válida');
    exigir(!bloqueadas.has(toma.beatId), 'toma bloqueada duplicada');
    bloqueadas.set(toma.beatId, toma);
  }
  const idsBeat = new Set(), incidencias = [], tomas = [];
  for (const beat of idea.beats) {
    exigir(slug(beat?.id) && !idsBeat.has(beat.id), 'beat ID inválido o duplicado');
    idsBeat.add(beat.id);
    if (bloqueadas.has(beat.id)) {
      // Tampoco ejecutar la intención nueva de un beat bloqueado, pues afectaría los clips posteriores.
      const toma = copiar(bloqueadas.get(beat.id));
      for (const evento of (toma.escena.eventos_objetos || []).slice().sort((a,b) => (a.t || 0)-(b.t || 0))) {
        if (!Object.hasOwn(props, evento.id) || !reparto.ids.has(evento.actorId) || !ANCLAJES.has(evento.anclaje)) continue;
        if (evento.visible === false) {
          if (estados.get(evento.id)?.actor === evento.actorId) estados.delete(evento.id);
        } else estados.set(evento.id, { actor: evento.actorId, anclaje: evento.anclaje });
      }
      tomas.push(toma);
    } else {
      validarReferencia(beat, reparto.ids, props);
      tomas.push(proyectarBeat(beat, idea, reparto, props, estados));
    }
  }
  // No se borran las decisiones humanas aunque el beat desaparezca de la idea nueva.
  for (const [id, toma] of bloqueadas) if (!idsBeat.has(id)) {
    tomas.push(copiar(toma));
    incidencias.push({ beatId: id, codigo: 'BLOQUEADA_SIN_BEAT', detalle: 'Conservada al final. Reubicar o desbloquear manualmente.' });
  }
  let inicio = 0;
  const lineaTiempo = tomas.map(({ beatId, escena }) => {
    const t = { beatId, inicio, fin: redondear(inicio + escena.duracion) };
    inicio = t.fin;
    return t;
  });
  return { version: 'PIRO-DIR/1', tomas, lineaTiempo, duracion: inicio, incidencias };
}

/** Solo JSON válido para escenas del Editor; no modifica un proyecto ni le da audio. */
export function escenasDireccionPiro(propuesta) {
  exigir(propuesta?.version === 'PIRO-DIR/1' && Array.isArray(propuesta.tomas), 'propuesta inválida');
  return propuesta.tomas.map(toma => copiar(toma.escena));
}

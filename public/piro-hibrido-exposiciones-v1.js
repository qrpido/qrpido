/* PIRO Studio — HY01, contrato local. No lo importa ningún módulo productivo. */
export const VERSION_HIBRIDA_PIRO_V1 = 1;
const MAX_CUADROS = 10_000_000;
const MAX_PISTAS = 256;
const MAX_EXPOSICIONES = 10_000;
const ID = /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/;
const contratados = new WeakSet();
const listaBlanca = (o, claves) => o !== null && typeof o === 'object' &&
  (Object.getPrototypeOf(o) === Object.prototype || Object.getPrototypeOf(o) === null) &&
  Reflect.ownKeys(o).every(k => claves.includes(k) && Object.hasOwn(Object.getOwnPropertyDescriptor(o, k), 'value'));
const entero = (x, a, b) => Number.isSafeInteger(x) && x >= a && x <= b;
const identificador = v => typeof v === 'string' && ID.test(v);
const todos = (v, max, fn) => Array.isArray(v) && v.length <= max && Array.from(v).every((x,i) => Object.hasOwn(v,i) && fn(x));
const uno = (v, valores) => valores.includes(v);
const lista = v => Object.freeze(v);
const objeto = v => Object.freeze(v);
function exigir(cond, codigo, ruta) {
  if (!cond) {
    const e = new TypeError(codigo + ' en ' + ruta);
    e.codigo = codigo;
    e.ruta = ruta;
    throw e;
  }
}
function fpsSeguro(fps, ruta = 'fps') {
  exigir(listaBlanca(fps, ['num','den']) && entero(fps.num, 1, 100000) &&
    entero(fps.den, 1, 100000) && fps.num >= fps.den && fps.num <= fps.den * 240, 'fps_invalido', ruta);
  return objeto({num:fps.num, den:fps.den});
}
function normalizarPistas(p, dur) {
  exigir(todos(p, MAX_PISTAS, () => true), 'pistas_invalidas', 'pistas');
  const nombres = new Set();
  let total = 0;
  return p.map((v, i) => {
    const r = 'pistas[' + i + ']';
    exigir(listaBlanca(v, ['id','instancia','operacion','regiones','tecnica','inicio','finExclusivo',
      'espacio','ancla','pasada','luz','bucle','exposiciones','politicaHueco']), 'pista_invalida', r);
    exigir(identificador(v.id) && !nombres.has(v.id), 'id_duplicado_o_invalido', r + '.id');
    nombres.add(v.id);
    exigir(identificador(v.instancia), 'instancia_invalida', r + '.instancia');
    exigir(todos(v.regiones, 64, x => x === '*' || identificador(x)) && v.regiones.length > 0 &&
      new Set(v.regiones).size === v.regiones.length && (!v.regiones.includes('*') || v.regiones.length === 1),
      'regiones_invalidas', r + '.regiones');
    exigir(uno(v.operacion, ['reemplazar','superponer','ocultar']), 'operacion_invalida', r + '.operacion');
    exigir(entero(v.inicio, 0, dur-1) && entero(v.finExclusivo, v.inicio+1, dur), 'limites_invalidos', r);
    const espacio = v.espacio ?? 'actor';
    exigir(uno(espacio, ['ancla','actor','mundo','pantalla']), 'espacio_invalido', r + '.espacio');
    exigir(espacio === 'ancla' ? identificador(v.ancla) : v.ancla === undefined,
      'ancla_invalida', r + '.ancla');
    const pasada = v.pasada ?? 'base', luz = v.luz ?? 'heredar';
    exigir(uno(pasada, ['base','brazo_frente']), 'pasada_invalida', r + '.pasada');
    exigir(uno(luz, ['heredar','incorporada','ninguna']), 'luz_invalida', r + '.luz');
    const politicaHueco = v.politicaHueco ?? 'rig';
    exigir(uno(politicaHueco, ['rig','transparente']), 'politica_hueco_invalida', r);
    const bucle = v.bucle ?? false;
    exigir(typeof bucle === 'boolean', 'bucle_invalido', r + '.bucle');
    const max = v.finExclusivo-v.inicio;
    let anterior = 0;
    let ex = [], tecnica = v.tecnica;
    if (v.operacion === 'ocultar') {
      exigir((tecnica === undefined || tecnica === 'ninguna') && !bucle &&
        (v.exposiciones === undefined || Array.isArray(v.exposiciones) && !v.exposiciones.length),
        'ocultacion_invalida', r);
      tecnica = 'ninguna';
    } else {
      exigir(uno(tecnica, ['dibujo_sostenido','secuencia']), 'tecnica_invalida', r + '.tecnica');
      exigir(todos(v.exposiciones, MAX_EXPOSICIONES, () => true) && v.exposiciones.length > 0,
        'exposiciones_invalidas', r + '.exposiciones');
      total += v.exposiciones.length;
      exigir(total <= MAX_EXPOSICIONES, 'demasiadas_exposiciones', r);
      exigir(tecnica !== 'dibujo_sostenido' || (v.exposiciones.length === 1 && !bucle),
        'dibujo_sostenido_una_exposicion', r);
      ex = v.exposiciones.map((e,j) => {
        const er = r + '.exposiciones[' + j + ']';
        exigir(listaBlanca(e, ['recurso','duracion','pivotePx']) &&
          (e.recurso === null || identificador(e.recurso)) &&
          entero(e.duracion,1,max-anterior), 'exposicion_invalida', er);
        exigir(e.recurso === null ? e.pivotePx === undefined :
          (e.pivotePx === undefined || todos(e.pivotePx, 2, x => Number.isFinite(x) && Math.abs(x) <= 1_000_000) &&
            e.pivotePx.length === 2), 'pivote_invalido', er);
        const desde = anterior;
        anterior += e.duracion;
        return objeto({recurso:e.recurso, duracion:e.duracion, desde, hasta:anterior,
          ...(e.pivotePx ? {pivotePx:lista(e.pivotePx.slice())} : {})});
      });
      exigir(bucle ? anterior > 0 : anterior === max, 'cobertura_inexacta', r);
      exigir(tecnica !== 'dibujo_sostenido' || ex[0].recurso !== null, 'dibujo_sostenido_sin_recurso',r);
    }
    return objeto({id:v.id, instancia:v.instancia, operacion:v.operacion, regiones:lista(v.regiones.slice()),
      tecnica, inicio:v.inicio, finExclusivo:v.finExclusivo, espacio,
      ...(v.ancla !== undefined ? {ancla:v.ancla} : {}), pasada,luz,bucle,politicaHueco,
      exposiciones:lista(ex), periodo:anterior});
  });
}
function validarChoques(pistas) {
  // Una propiedad por región/instancia, aun cuando dos pistas declaren pasadas distintas.
  // La composición con prioridades de obra/plano pertenece a la capa posterior, no a este reloj.
  for (let i=0;i<pistas.length;i++) {
    const a=pistas[i];
    for (let j=i+1;j<pistas.length;j++) {
      const b=pistas[j];
      if (a.instancia !== b.instancia || a.finExclusivo <= b.inicio || b.finExclusivo <= a.inicio) continue;
      exigir(!(a.regiones.includes('*') || b.regiones.includes('*') || a.regiones.some(x=>b.regiones.includes(x))),
        'conflicto_de_region', a.id + '/' + b.id);
    }
  }
}
export function compilarExposicionesHibridasPiro(datos) {
  exigir(listaBlanca(datos,['version','fps','duracion','base','pistas']) &&
    datos.version === VERSION_HIBRIDA_PIRO_V1, 'contrato_invalido', 'hibrido');
  exigir(entero(datos.duracion,1,MAX_CUADROS), 'duracion_invalida','duracion');
  exigir(datos.base === 'rig', 'base_no_admitida','base');
  const fps=fpsSeguro(datos.fps), pistas=normalizarPistas(datos.pistas, datos.duracion);
  validarChoques(pistas);
  const c=objeto({version:VERSION_HIBRIDA_PIRO_V1, fps,duracion:datos.duracion,base:'rig',pistas:lista(pistas)});
  contratados.add(c);
  return c;
}
function contratoValido(c) { exigir(contratados.has(c), 'contrato_no_compilado', 'hibrido'); }
function buscarExposicion(ex, f) {
  let a=0,b=ex.length;
  while(a<b) {
    const m=(a+b)>>>1;
    if (ex[m].hasta <= f) a=m+1;
    else b=m;
  }
  return a;
}
export function evaluarExposicionesHibridasPiro(c, cuadro, {estadoRig, recursosDisponibles}={}) {
  contratoValido(c);
  exigir(entero(cuadro,0,c.duracion-1),'cuadro_fuera_de_clip','cuadro');
  exigir(recursosDisponibles === undefined || recursosDisponibles instanceof Set,
    'inventario_invalido','recursosDisponibles');
  const capas=[], errores=[];
  let hayPista = false;
  for (const p of c.pistas) {
    if (cuadro < p.inicio || cuadro >= p.finExclusivo) continue;
    hayPista = true;
    const f = cuadro-p.inicio;
    const ex = p.operacion === 'ocultar' ? null :
      p.exposiciones[buscarExposicion(p.exposiciones, p.bucle ? f%p.periodo : f)];
    const base={id:p.id, instancia:p.instancia, regiones:p.regiones, espacio:p.espacio,
      ...(p.ancla ? {ancla:p.ancla} : {}), pasada:p.pasada, luz:p.luz};
    if (!ex || ex.recurso === null) {
      if (!ex || p.politicaHueco === 'transparente') capas.push(objeto({...base,operacion:'ocultar'}));
      continue;
    }
    if (recursosDisponibles !== undefined && !recursosDisponibles.has(ex.recurso)) {
      errores.push(objeto({codigo:'recurso_no_disponible', id:p.id,recurso:ex.recurso,cuadro}));
      continue;
    }
    capas.push(objeto({...base,operacion:p.operacion,recurso:ex.recurso,
      ...(ex.pivotePx ? {pivotePx:ex.pivotePx} : {})}));
  }
  const modo = errores.length ? 'bloqueado' : capas.length ? 'hibrido' : 'rig';
  return objeto({cuadro, modo, estadoRig, causa:modo==='rig' ? (hayPista?'hueco':'base') : null,
    // Nunca entregar un plan parcial si falta un recurso de este cuadro.
    capas:lista(errores.length ? [] : capas), errores:lista(errores)});
}
const B = BigInt;
const ceil = (n,d) => (n+d-1n)/d;
export function duracionSalidaHibridaPiro(c, fpsSalida) {
  contratoValido(c);
  const s=fpsSeguro(fpsSalida,'fpsSalida');
  return Number(ceil(B(c.duracion)*B(c.fps.den)*B(s.num), B(c.fps.num)*B(s.den)));
}
export function cuadroAutorParaSalidaHibridaPiro(c, cuadro, fpsSalida) {
  contratoValido(c);
  const s=fpsSeguro(fpsSalida,'fpsSalida');
  exigir(entero(cuadro,0,duracionSalidaHibridaPiro(c,s)-1),'cuadro_salida_fuera_de_clip','cuadro');
  return Number(B(cuadro)*B(s.den)*B(c.fps.num)/(B(s.num)*B(c.fps.den)));
}
export function marcaSalidaUsHibridaPiro(c, indice, fpsSalida) {
  contratoValido(c);
  const s=fpsSeguro(fpsSalida,'fpsSalida'), n=duracionSalidaHibridaPiro(c,s);
  exigir(entero(indice,0,n),'marca_salida_fuera_de_clip','indice');
  // La última marca es el límite exacto del clip, no un cuadro de más al bajar FPS.
  return indice === n
    ? Number(B(c.duracion)*B(c.fps.den)*1_000_000n/B(c.fps.num))
    : Number(B(indice)*B(s.den)*1_000_000n/B(s.num));
}
export function ventanaExposicionEnSalidaHibridaPiro(c, inicio, finExclusivo, fpsSalida) {
  contratoValido(c);
  const s=fpsSeguro(fpsSalida,'fpsSalida');
  exigir(entero(inicio,0,c.duracion-1) && entero(finExclusivo,inicio+1,c.duracion),
    'limites_invalidos','ventana');
  const factor=B(c.fps.den)*B(s.num), div=B(c.fps.num)*B(s.den);
  const desde=Number(ceil(B(inicio)*factor,div)), hasta=Number(ceil(B(finExclusivo)*factor,div));
  return objeto({desde,hasta,sinMuestra:desde===hasta});
}

export function evaluarVentanaHibridaPiro(c, ventana, cuadroLocal, opts) {
  contratoValido(c);
  exigir(listaBlanca(ventana,['inicioFuente','duracion']) &&
    entero(ventana.inicioFuente,0,c.duracion-1) &&
    entero(ventana.duracion,1,c.duracion-ventana.inicioFuente),
    'ventana_invalida','ventana');
  exigir(entero(cuadroLocal,0,ventana.duracion-1),'cuadro_fuera_de_ventana','cuadroLocal');
  return evaluarExposicionesHibridasPiro(c,ventana.inicioFuente+cuadroLocal,opts);
}

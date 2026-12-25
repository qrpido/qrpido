// GEOKATU · Empaquetador ZIP Offline-First (JS puro, 0 CDN, UTF-8)

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function fechaDos(date = new Date()) {
  const yr = Math.max(1980, date.getFullYear()) - 1980;
  const dosDate = ((yr & 0x7f) << 9) | (((date.getMonth() + 1) & 0x0f) << 5) | (date.getDate() & 0x1f);
  const dosTime = ((date.getHours() & 0x1f) << 11) | ((date.getMinutes() & 0x3f) << 5) | ((date.getSeconds() >> 1) & 0x1f);
  return { dosDate, dosTime };
}

function sanitizarNombreRuta(nombre = 'archivo.bin') {
  return String(nombre || 'archivo.bin')
    .replace(/\\/g, '/')
    .replace(/\.\.+/g, '.')
    .replace(/[^a-zA-Z0-9._\-\/ ]+/g, '_')
    .replace(/^\/+/, '')
    .slice(0, 120) || 'archivo.bin';
}

/**
 * Construye un archivo ZIP valido (metodo STORE) a partir de [{ path, data: string | Uint8Array }]
 */
export function construirZipBytes(entradas = []) {
  const enc = new TextEncoder();
  const { dosDate, dosTime } = fechaDos();
  const locales = [];
  const centrales = [];
  let offset = 0;

  for (const item of entradas) {
    const cleanPath = sanitizarNombreRuta(item.path);
    const nameBytes = enc.encode(cleanPath);
    const dataBytes = item.data instanceof Uint8Array
      ? item.data
      : enc.encode(String(item.data ?? ''));
    const crc = crc32(dataBytes);
    const size = dataBytes.length;

    // Local File Header (30 bytes + name)
    const lh = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);        // version needed 2.0
    lv.setUint16(6, 0x0800, true);    // UTF-8 filename flag
    lv.setUint16(8, 0, true);         // method 0 = STORE
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, size, true);
    lv.setUint32(22, size, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    lh.set(nameBytes, 30);

    locales.push(lh, dataBytes);

    // Central Directory Header (46 bytes + name)
    const ch = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, size, true);
    cv.setUint32(24, size, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    ch.set(nameBytes, 46);

    centrales.push(ch);
    offset += lh.length + dataBytes.length;
  }

  const cdOffset = offset;
  let cdSize = 0;
  for (const c of centrales) cdSize += c.length;

  // End of Central Directory (22 bytes)
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, centrales.length, true);
  ev.setUint16(10, centrales.length, true);
  ev.setUint32(12, cdSize, true);
  ev.setUint32(16, cdOffset, true);
  ev.setUint16(20, 0, true);

  const total = cdOffset + cdSize + eocd.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const part of locales) { out.set(part, pos); pos += part.length; }
  for (const part of centrales) { out.set(part, pos); pos += part.length; }
  out.set(eocd, pos);
  return out;
}

export function generarInstruccionesIaMarkdown({ nombreNegocio, sessionNonce }) {
  return [
    '# INSTRUCCIONES PARA GENERAR geokatu_agente.json',
    '',
    `Negocio: ${nombreNegocio || 'Negocio GEOKATU'}`,
    `Session Nonce obligatorio: ${sessionNonce}`,
    '',
    '## PASO 0 · VALIDACION OBLIGATORIA DE VACIOS (ANTES DE GENERAR EL JSON)',
    'Antes de entregar el archivo geokatu_agente.json, revisa si falta informacion critica:',
    '- Direccion fisica: si solo ves coordenadas GPS (ej. "Ubicacion GPS: 4.81, -75.69") o una direccion ambigua, certifica la direccion exacta con el usuario.',
    '- Catalogo y precios: si la informacion es parcial, faltan precios clave o no queda claro que vende el negocio, indicalo.',
    '- Reglas operativas: si falta horario real, medios de pago o zona de domicilio, indicalo.',
    'REGLA ESTRICTA: si detectas vacios o dudas en cualquiera de esos puntos, DETENTE y hazle al usuario preguntas concretas y breves primero. NO generes geokatu_agente.json hasta que el usuario responda o confirme.',
    '',
    '## TAREA',
    '1. Revisa TODO el contenido de este paquete ZIP: lee `negocio_base.json`, lee `catalogo_notas_y_enlaces.txt` y analiza todos los archivos dentro de `adjuntos/` (audios, imagenes, PDFs o texto).',
    '2. Si hay audios en `adjuntos/`, escuchalos completos y extrae cada producto, servicio, precio, horario o politica mencionada.',
    '3. Si hay texto copiado de una pagina web, DESCARTA basura de interfaz (ej. "Carrito 0", "Iniciar sesion", menus repetidos, cookies, avisos legales).',
    '4. Si hay enlaces web, elimina parametros de rastreo (`gad_source`, `gad_campaignid`, `utm_*`, `gclid`, `fbclid`).',
    '5. NO inventes precios ni promociones. Si un precio no aparece en las fuentes, omite ese precio o indica "Consultar".',
    '6. NO incluyas HTML, scripts, etiquetas de codigo ni campos `system_prompt`.',
    '',
    '## SALIDA OBLIGATORIA',
    'Entrega un archivo descargable llamado `geokatu_agente.json` (o un unico bloque JSON valido) con EXACTAMENTE esta estructura:',
    '',
    '```json',
    '{',
    '  "schema_version": "geokatu-agent-import-v1",',
    `  "session_nonce": "${sessionNonce}",`,
    '  "negocio": {',
    '    "nombre": "Nombre limpio del negocio",',
    '    "actividad": "Rubro principal",',
    '    "direccion": "Direccion clara y legible sin coordenadas duplicadas",',
    '    "horario": "Horario resumido claro",',
    '    "catalogo_url": "https://enlace-limpio-si-existe-o-vacio"',
    '  },',
    '  "catalogo": [',
    '    {',
    '      "nombre": "Nombre del producto o servicio",',
    '      "precio": 25000,',
    '      "categoria": "Categoria",',
    '      "descripcion": "Descripcion breve real",',
    '      "disponible": true',
    '    }',
    '  ],',
    '  "playbooks": [',
    '    {',
    '      "id": "pb_1",',
    '      "contexto": "Bienvenida",',
    '      "preguntaCliente": "Hola, que ofrecen?",',
    '      "respuestaAgente": "Respuesta natural, breve y fiel al negocio."',
    '    },',
    '    {',
    '      "id": "pb_2",',
    '      "contexto": "Catalogo y Precios",',
    '      "preguntaCliente": "Me pasas precios y opciones?",',
    '      "respuestaAgente": "Lista clara con precios oficiales reales."',
    '    },',
    '    {',
    '      "id": "pb_3",',
    '      "contexto": "Ubicacion y Horario",',
    '      "preguntaCliente": "Donde estan y que horario manejan?",',
    '      "respuestaAgente": "Direccion clara y horario real."',
    '    },',
    '    {',
    '      "id": "pb_4",',
    '      "contexto": "Medios de Pago",',
    '      "preguntaCliente": "Como puedo pagar?",',
    '      "respuestaAgente": "Medios de pago oficiales del negocio."',
    '    },',
    '    {',
    '      "id": "pb_5",',
    '      "contexto": "Entregas / Modalidad",',
    '      "preguntaCliente": "Hacen domicilios o atienden en sede?",',
    '      "respuestaAgente": "Modalidad real de atencion."',
    '    },',
    '    {',
    '      "id": "pb_6",',
    '      "contexto": "Cierre @Pedido",',
    '      "preguntaCliente": "Listo, quiero pedir o agendar",',
    '      "respuestaAgente": "Confirmacion clara solicitando los datos necesarios. @Pedido"',
    '    }',
    '  ]',
    '}',
    '```',
    '',
    'Copia exactamente el `session_nonce` indicado arriba para que la Aduana de Seguridad de GEOKATU valide el archivo.'
  ].join('\n');
}

export async function construirPaqueteEntrenamientoZip({
  payloadCmv,
  urlLimpia = '',
  listaTexto = '',
  archivosMeta = [],
  archivosBinarios = new Map(),
  sessionNonce = ''
}) {
  const nombreNegocio = payloadCmv?.identidad?.nombre_negocio || 'mi_negocio';
  const slug = String(nombreNegocio)
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '')
    .slice(0, 32) || 'negocio';

  const entradas = [];

  entradas.push({
    path: 'INSTRUCCIONES_IA.md',
    data: generarInstruccionesIaMarkdown({ nombreNegocio, sessionNonce })
  });

  entradas.push({
    path: 'negocio_base.json',
    data: JSON.stringify({
      schema: 'geokatu-source-bundle-v1',
      session_nonce: sessionNonce,
      generado_iso: new Date().toISOString(),
      ...payloadCmv
    }, null, 2)
  });

  const notas = [
    `NEGOCIO: ${nombreNegocio}`,
    `ENLACE_CATALOGO_LIMPIO: ${urlLimpia || '(ninguno)'}`,
    '',
    '=== TEXTO / LISTA PEGADA POR EL COMERCIO ===',
    listaTexto || '(sin texto pegado)',
    ''
  ];

  const transcripciones = [];
  let adjuntosIncluidos = 0;

  for (const meta of archivosMeta) {
    const rec = archivosBinarios.get(meta.id);
    if (rec?.transcripcion) {
      transcripciones.push(`[AUDIO ${meta.nombre}]: ${rec.transcripcion}`);
    }
    if (rec?.file) {
      const ab = await rec.file.arrayBuffer();
      entradas.push({
        path: `adjuntos/${sanitizarNombreRuta(meta.nombre)}`,
        data: new Uint8Array(ab)
      });
      adjuntosIncluidos++;
    }
  }

  if (transcripciones.length) {
    notas.push('=== TRANSCRIPCIONES DE VOZ CAPTURADAS ===', ...transcripciones, '');
  }

  entradas.push({
    path: 'catalogo_notas_y_enlaces.txt',
    data: notas.join('\n')
  });

  const zipBytes = construirZipBytes(entradas);
  const blob = new Blob([zipBytes], { type: 'application/zip' });
  const filename = `geokatu_paquete_${slug}.zip`;

  return {
    blob,
    filename,
    totalEntradas: entradas.length,
    adjuntosIncluidos,
    tamanoKb: Math.max(1, Math.round(zipBytes.length / 1024))
  };
}

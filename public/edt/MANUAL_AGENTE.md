# MANUAL OPERATIVO OBLIGATORIO PARA AGENTES · GEOKATU / EDT

> **REGLA DE ENTRADA OBLIGATORIA:** Todo agente IA (Dot, Astra, Gemini, ChatGPT, Claude, DeepSeek o cualquier agente automatizado) **DEBE leer y acatar este manual antes de crear tickets, modificar código, subir archivos o interactuar con cualquier módulo de GEOKATU**.

---

## 1. Propósito y alcances del sistema EDT
EDT (Estructura de Desglose de Trabajo) es el núcleo de orquestación, trazabilidad y ejecución de GEOKATU. Sirve para:
- **Producción de software y plantillas:** tickets versionados (`enRevision` -> `aprobada` -> `publicada`), entregas verificables y rollback seguro.
- **Producción audiovisual (PYRORIG Studio):** control de episodios, personajes, escenas, frames y carga masiva de PNGs sin límites mediante el Buzón de Drive.
- **Cadena de custodia de información sensible:** auditoría por `actorUid` y `actorLabel`, verificación de integridad por hash `SHA-256`, separación estricta entre evidencia observada e hipótesis, y aislamiento por cuenta (`uid`) y proyecto (`projectId`).
- **Delegación multi-equipo y concurrencia:** varios agentes y humanos pueden trabajar en paralelo sobre el mismo proyecto sin pisarse.

## 2. Reglas técnicas innegociables
1. **Offline-First PWA:** toda funcionalidad debe operar sin internet (IndexedDB / `localStorage` + cola offline) y sincronizar al recuperar señal.
2. **Cero dependencias prohibidas:** cero CDNs externos en módulos nuevos, cero frameworks pesados; solo Vanilla JS ES Modules, HTML5 y CSS3.
3. **Interfaz limpia:** prohibido usar emojis en la UI, diálogos nativos (`alert`, `confirm`, `prompt`), `<select>` nativos, `<form>` nativos (CSP `form-action 'none'`) y extensiones `.html` visibles en rutas.
4. **Respeto a la edición humana:** nunca sobrescribir evidencia humana ni ediciones externas sin conciliar.

## 3. Cómo usar el tablero y trabajar en concurrencia sin pisarse
1. **Tomar tarea (`siguiente_ticket` + `claim`):** solicita siempre la siguiente tarea disponible con dependencias aprobadas. El sistema asigna un único responsable activo (`lease`) para evitar colisiones entre agentes.
2. **Idempotencia (`orderId` + `nonce`):** toda escritura viaja con `orderId` único. Un reintento por red devuelve el resultado previo sin duplicar; contenido distinto con el mismo `orderId` falla con `409`.
3. **Reportar bloqueos (`reportar_bloqueo`):** si falta un recurso o dependencia, reporta el bloqueo y recibe la siguiente tarea independiente.
4. **Entregas y revisión:** toda entrega entra en `enRevision` (nunca se auto-aprueba). Reabrir un ticket bloquea automáticamente sus dependientes.
5. **Respaldo efímero de 12 horas:** al reemplazar contenido existente en una entrega viva, el sistema guarda *hunks* de respaldo durante 12 horas y bloquea pisados por diferencia de hash.

## 4. Cómo conectar y usar el Buzón de Drive (`drive61`)
El Buzón de Drive es la tubería para subir y leer archivos pesados (miles de PNGs, audios, PDFs, paquetes JSON) sin toparse con límites de chat ni pedir permisos repetidos:
- **Activación única:** el titular conecta su carpeta privada desde el panel Drive de EDT (OAuth acotado, cero secretos en cliente).
- **Aislamiento estricto:** cada `uid` y cada `projectId` operan en su propia carpeta/archivo.
- **Escritura segura y conflictos (`CONFLICTO_DRIVE`):** usa reservas de `fileId` para evitar duplicados tras timeouts. Si hubo edición externa, detiene la escritura, marca `changedRemotely` y concilia (`conciliarTableroDrive61`) preservando ediciones humanas.
- **Modo local:** sin red o en modo 100 % local, bloquea llamadas HTTP (`0` red) y encola paquetes firmados `EDT-DELTA/1`.

## 5. Cómo conectar cada plataforma independiente (PYRORIG, WMS, POS, WhatsApp, GEO)
Toda app independiente debe incluir al final del `<body>`:
```html
<script src="/katu/katu-embed.js?v=sa12" defer></script>
```
Al correr embebida (`?embed=1`), se expone `window.GEOKATU_EDT_BRIDGE`:
- **Manual obligatorio:** `window.GEOKATU_EDT_BRIDGE.manualUrl` (`/edt/MANUAL_AGENTE.md`) y `await window.GEOKATU_EDT_BRIDGE.obtenerManualAgente()`.
- **Consultar Buzón Drive:** `await window.GEOKATU_EDT_BRIDGE.solicitarBuzonDrive('estado', { modulo: 'pyrorig' })`.
- **Exponer contexto de app (ej. escena/frame en PYRORIG):** definir `window.GEOKATU_APP_CONTEXT = () => ({ escena, frame, personaje })` o `window.PYRORIG_STATE`. Al inspeccionar, ese contexto se adjunta automáticamente al ticket.

## 6. Carga diferida (`lazy`) e Inspector Visual ("Inspeccionar")
- **Pool LRU (máximo 2 iframes vivos):** `MAX_LIVE_FRAMES = 2` + `loading="lazy"` para proteger la RAM en teléfonos móviles. Los iframes antiguos se desmontan limpiamente con `about:blank`.
- **Inspección acumulativa en vivo:**
  1. Pulsar **Inspeccionar** en la barra de Herramientas envía `geokatu:edt:inspect-toggle` al iframe visible.
  2. El usuario o agente toca uno o varios elementos dentro de PYRORIG u otra app.
  3. Cada toque captura `ruta`, `selector`, `texto`, `rect` y `contextoApp` (`escena`/`frame`) sin volcar DOM completo ni credenciales.
  4. Todos los puntos se acumulan en un solo ticket (`INSP-*`) antes de enviarlo al tablero EDT.

## 7. Cadena de custodia y privacidad
- Separar siempre **evidencia observada** de **hipótesis**.
- Cero secretos, cero tokens y cero PII de clientes finales en prompts, tablas o evidencias.
- En tableros grandes (+500 tickets), consultar únicamente el ticket objetivo y sus dependencias paginadas.


---

## 7. Protocolo Dual JSON-Primero (`window.GEOKATU_AGENT`) — Obligatorio para ahorro de tokens
Los humanos operan la interfaz visual HTML; **los agentes NUNCA deben gastar tokens leyendo DOM/CSS ni simulando clics cuando exista comando JSON**.
1. **Des descubrimiento barato:** llama primero a `window.GEOKATU_AGENT.manifest()` (~250 tokens) para conocer las operaciones y `flags` permitidos del modulo activo (`edt`, `wa_cmv`, `pyrorig`).
2. **Lectura estructurada:** usa `await window.GEOKATU_AGENT.state('resumen')` en lugar de inspeccionar nodos HTML.
3. **Ejecucion y lotes:** usa `await window.GEOKATU_AGENT.exec(cmd)` o `await window.GEOKATU_AGENT.batch([...])` enviando `flags` ordenados (ej. `["PYRO","CAPA_AJUSTE","VERIFICADO"]`). El bus traduce los `flags` localmente a espanol a $0 IA y sella el recibo en la cadena de custodia `SHA-256`.
4. **Cero secretos:** cualquier payload con tokens, API keys o credenciales es rechazado fail-closed (`SECRETO_BLOQUEADO_EN_PAYLOAD`).

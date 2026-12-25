import {panelDrive61} from './drive61.mjs?v=gk62c3';
import {renderCentroVisual} from './centro-visual.mjs?v=gk59c2';
import { bootFirebase, loginGoogle, loginEmail, registerEmail, resetPassword, resendVerification, logout, syncApi, agentLink, agentRun, bridgeKeys } from './api.mjs';
import { normState, parseModulePath, computeDependencyStatus, buildModuleTree, detectCycle, listModules } from './hierarchy.mjs?v=gk45';
import { createKatuController } from './katu.mjs?v=katu09';
import { captureFrameTargets, createVisualAnnotator, describeFrameTarget, findLinkedTickets, normalizeVisualLink } from './annotator.mjs?v=gk39';
import { auditEvidenceResources, createEvidenceForm } from './evidencia.mjs?v=gk37';
import { sanitizeInternalRoute, resolveTargetWithIdentity } from './reabrir-punto.mjs?v=gk38';
import { renderProjectMap, renderPlatformMap } from './maps.mjs?v=rd3';
import { computeLineDiff, formatStateTransition } from './cambios-diff.mjs?v=rd5';
import { createLienzoStore, renderTicketReferences, LIENZO_ENABLED } from './lienzo-ui.mjs?v=lz2';
import { cacheKeyForProjects, cacheKeyForProject, saveScopedCache, readScopedCache, clearAccountCache, clearLegacyUnscopedCache } from './cache-local.mjs?v=gk46';
import { collectProjectTypes, createTicketTypeForm, renderMetaCards } from './ficha-tipo-ui.mjs?v=tt2';
import { readOfflineQueue, enqueueOfflineOp, applyOpsToProject } from './offline-deltas.mjs?v=gk60b';
import { isNetworkOfflineError, flushOfflineQueue, openOfflineDeltaModal } from './offline-ui.mjs?v=gk60b';
import { createLocalStore } from './boveda-local.mjs?v=gk80r2';
import { createPatternPad, createPinPad } from './lock-ui.mjs?v=gk80r2';
import { openP2pSyncModal, bindNativeNearbyListener, mergeP2pPacket } from './p2p-sync.mjs?v=gk80r4';

let dictionary = {
  "es": {
    "state.pending": "Pendiente",
    "state.active": "En curso",
    "state.review": "Por revisar",
    "state.blocked": "Bloqueada",
    "state.approved": "Aprobada",
    "category.business": "Negocio",
    "category.website": "Sitio web",
    "category.content": "Contenido",
    "category.organization": "Organización",
    "category.other": "Otro",
    "common.close": "Cerrar",
    "project.goal": "¿Qué quieres lograr? Por ejemplo, lanzar mi tienda en línea.",
    "project.success": "Meta verificable (opcional)",
    "project.required": "Escribe el objetivo del proyecto.",
    "project.created": "Proyecto creado",
    "error.generic": "No pudimos completar la acción. Inténtalo de nuevo.",
    "project.create": "Crear proyecto",
    "project.new": "Nuevo proyecto",
    "project.type": "Tipo de proyecto",
    "import.paste": "Pega el plan en formato JSON EDT/1 (type: \"plan\").",
    "import.done": "Plan importado · {count} tareas",
    "error.import": "No pudimos importar el plan. Revisa el formato EDT/1.",
    "import.confirm": "Importar plan",
    "import.title": "Importar un plan en JSON",
    "import.help": "Elige un archivo .json o pega el contenido del plan.",
    "task.code": "Código (opcional, ej. GK-01)",
    "task.title": "Título de la tarea",
    "task.goal": "¿Qué hay que hacer? Incluye los detalles necesarios.",
    "task.criteria": "¿Cómo se comprobará el resultado? Un requisito por línea.",
    "task.required": "Dale un título a la tarea.",
    "task.created": "Tarea creada · {id}",
    "task.save": "Guardar tarea",
    "task.new": "Nueva tarea",
    "git.file": "ID del archivo .json en Google Drive",
    "git.hash": "SHA-256 esperado (64 caracteres hexadecimales)",
    "git.base": "Rama de origen",
    "git.target": "Rama de destino (feat/...)",
    "git.delivery": "Entrega",
    "git.message": "Mensaje del commit",
    "git.paths": "Rutas permitidas, una por línea",
    "git.required": "Indica el ID de Drive, el SHA-256, la rama y las rutas.",
    "git.done": "Rama publicada · {branch} ({sha})",
    "error.git": "No pudimos publicar la rama. Revisa la conexión con GitHub.",
    "git.publish": "Publicar rama en GitHub",
    "git.title": "Publicar rama · {id}",
    "git.rules": "Solo el propietario puede publicar. Las ramas rescate-mapas y main y las rutas protegidas están bloqueadas.",
    "deploy.ref": "Rama para GitHub Actions",
    "deploy.check": "Solo comprobar",
    "deploy.live": "Publicar en /edt",
    "deploy.checkStarted": "Comprobación iniciada en {ref}",
    "deploy.started": "Publicación iniciada en {ref}",
    "error.deploy": "No pudimos iniciar el proceso en GitHub Actions.",
    "deploy.confirm": "Confirmar",
    "deploy.title": "Verificar o publicar · {id}",
    "deploy.scope": "Este proceso solo afecta a /edt. POS, PIRO y WhatsApp quedan sin cambios.",
    "common.updated": "Cambios guardados",
    "error.save": "No se guardaron los cambios. Inténtalo de nuevo.",
    "common.open": "Abrir",
    "home.empty": "Crea tu primer proyecto o importa un plan EDT/1.",
    "home.welcome": "Te damos la bienvenida a GEOKATU",
    "home.ask": "¿Qué quieres crear hoy?",
    "home.new": "+ Nuevo proyecto",
    "home.import": "Importar plan",
    "home.projects": "Mis proyectos ({count})",
    "task.noProject": "Elige un proyecto",
    "task.openFirst": "Abre un proyecto en Inicio para ver sus tareas.",
    "task.home": "Ir a Inicio",
    "task.assigned": "Asignada",
    "task.empty": "Todavía no hay tareas. Pulsa «+ Tarea» para crear la primera.",
    "task.overview": "Detalles",
    "task.assets": "Recursos",
    "task.log": "Bitácora",
    "task.statusChanged": "Estado actualizado · {state}",
    "task.checked": "Requisito actualizado",
    "review.ready": "Entrega lista para revisar{suffix}",
    "review.approved": "Entrega aprobada",
    "review.approve": "Aprobar entrega",
    "review.what": "¿Qué hay que cambiar?",
    "review.required": "Describe los cambios que necesitas.",
    "review.requested": "Cambios solicitados",
    "review.submit": "Enviar solicitud",
    "review.title": "Pedir cambios · {id}",
    "review.edit": "Pedir cambios",
    "task.state": "Estado",
    "task.target": "Objetivo",
    "task.noGoal": "Aún no hay un objetivo definido.",
    "task.requirements": "Requisitos para completar la tarea",
    "task.none": "Aún no hay requisitos.",
    "asset.placeholder": "Pega un enlace, una ruta o un commit.",
    "asset.empty": "Aún no hay recursos.",
    "asset.added": "Recurso añadido",
    "asset.add": "Añadir",
    "log.placeholder": "Escribe un comentario, un avance o un enlace al resultado.",
    "log.proof": "Última evidencia",
    "log.notes": "Notas",
    "log.saved": "Comentario guardado",
    "log.comment": "Comentar",
    "log.proofSaved": "Evidencia guardada",
    "log.saveProof": "Guardar evidencia",
    "common.system": "Sistema",
    "task.progress": "{done} de {count} tareas aprobadas ({pct} %)",
    "drive.name": "Nombre de la conexión",
    "drive.default": "Mi conexión a Drive",
    "drive.created": "Clave de conexión creada",
    "clipboard.error": "No pudimos copiar el texto. Inténtalo de nuevo.",
    "drive.title": "Conectar Google Drive",
    "drive.help": "Usa carpetas de Google Drive para trabajar con agentes externos. Cada cuenta tiene su propio espacio.",
    "drive.generate": "Crear clave",
    "common.refresh": "Actualizar",
    "drive.warning": "Guarda la clave secreta ahora. Solo podrás verla esta vez.",
    "drive.credentials": "ID de conexión · {id}\nClave secreta · {secret}",
    "drive.copied": "ID de conexión copiado",
    "drive.copy": "Copiar ID",
    "drive.secretCopied": "Clave secreta copiada",
    "drive.secret": "Copiar clave secreta",
    "drive.scriptCopied": "Código de Apps Script copiado",
    "drive.script": "Copiar código de Apps Script",
    "drive.connection": "Conexión",
    "drive.active": "Activa",
    "drive.revoked": "Revocada",
    "drive.revokedToast": "Clave revocada",
    "drive.revoke": "Revocar clave",
    "team.owner": "Invitar y asignar",
    "team.member": "Mis tareas",
    "team.open": "Abre un proyecto para invitar a personas o agentes.",
    "invite.email": "Correo de invitación (opcional)",
    "invite.bound": "Código para {email} sin fecha de vencimiento.",
    "invite.temp": "Código creado. Vence en 7 días.",
    "invite.title": "Invitaciones · {name}",
    "invite.create": "Crear código",
    "invite.requests": "Ver solicitudes",
    "invite.copied": "Código copiado",
    "invite.copy": "Copiar código",
    "team.person": "Colaborador",
    "invite.granted": "Acceso aprobado",
    "invite.approve": "Aprobar acceso",
    "invite.revoked": "Acceso revocado",
    "invite.revoke": "Revocar acceso",
    "assign.title": "Asignar tarea",
    "assign.who": "1. Elige a quién asignar la tarea",
    "assign.empty": "No hay colaboradores en la lista. Pulsa «Ver solicitudes» para revisar los accesos.",
    "assign.what": "2. Elige una tarea pendiente",
    "assign.none": "No quedan tareas pendientes sin asignar.",
    "assign.done": "Tarea asignada",
    "access.code": "Pega el código de invitación",
    "access.join": "Unirme a un proyecto",
    "access.sent": "Enviamos tu solicitud al propietario del proyecto.",
    "access.request": "Solicitar acceso",
    "access.mine": "Ver mis accesos",
    "access.open": "Abrir proyecto {number}",
    "submit.notes": "¿Qué hiciste y qué resultado obtuviste?",
    "submit.proof": "Pega un enlace o explica cómo comprobar el resultado.",
    "submit.version": "Número de versión, por ejemplo 1",
    "submit.html": "HTML de la aplicación (opcional). Permite ver una vista previa.",
    "submit.project": "Proyecto asignado",
    "submit.started": "Ya puedes trabajar en esta tarea.",
    "submit.start": "Empezar tarea",
    "submit.received": "Entrega recibida",
    "submit.waiting": "Aún no se ha confirmado la entrega.",
    "submit.check": "Comprobar entrega",
    "submit.first": "Pulsa «Empezar tarea» antes de enviar el resultado.",
    "submit.preview": "Entrega con vista previa guardada · {id}",
    "submit.done": "Entrega enviada",
    "submit.send": "Enviar a revisión",
    "account.title": "Mi cuenta",
    "account.active": "Sesión iniciada",
    "account.default": "Cuenta de GEOKATU",
    "account.theme": "Apariencia",
    "account.dark": "Oscuro",
    "account.light": "Claro",
    "account.resent": "Correo de verificación reenviado",
    "account.resend": "Reenviar correo de verificación",
    "account.logout": "Cerrar sesión",
    "history.open": "Abre un proyecto para ver su historial.",
    "history.activity": "Actividad ({count})",
    "history.done": "Aprobadas ({count})",
    "common.project": "Proyecto",
    "history.empty": "Todavía no hay actividad.",
    "history.title": "Historial · {name}",
    "inspect.links": "Tareas vinculadas · {ids}",
    "inspect.empty": "Aún no hay tareas vinculadas.",
    "inspect.component": "Componente {id} · {path}",
    "inspect.element": "Elemento en {path}",
    "inspect.open": "Primero abre un proyecto.",
    "inspect.refs": "Tareas vinculadas",
    "inspect.draft": "Ajustar {target} ({label})",
    "inspect.id": "Componente (data-edt-id)",
    "inspect.path": "Ruta",
    "inspect.selector": "Selector",
    "inspect.text": "Texto",
    "inspect.change": "Cambio solicitado",
    "inspect.new": "Crear tarea para este elemento",
    "inspect.history": "Historial de {id}",
    "inspect.agent": "Agente",
    "inspect.recorded": "Cambio registrado",
    "inspect.related": "Vincular tareas relacionadas",
    "inspect.all": "Vincular tareas del proyecto",
    "inspect.remove": "Quitar vínculo",
    "inspect.link": "Vincular",
    "inspect.title": "Inspeccionar elemento",
    "error.version": "No pudimos abrir esta versión.",
    "preview.review": "En revisión",
    "preview.approved": "Aprobada",
    "preview.published": "Publicada",
    "preview.sandbox": "Vista previa aislada",
    "preview.title": "Vista previa",
    "preview.picking": "Toca un elemento para ver sus detalles.",
    "preview.browsing": "Ya puedes navegar por la página.",
    "preview.local": "Páginas locales",
    "preview.exit": "Dejar de inspeccionar",
    "preview.inspect": "Inspeccionar",
    "preview.publishedToast": "Versión publicada · {id}",
    "preview.publish": "Publicar esta versión",
    "preview.restored": "Versión restaurada · {id}",
    "preview.restore": "Restaurar versión anterior",
    "preview.path": "Ruta local, por ejemplo /pos",
    "preview.go": "Abrir",
    "nav.count": "{count} tareas",
    "nav.add": "+ Tarea",
    "nav.sync": "Actualizar",
    "nav.team": "Equipo",
    "nav.workspace": "GEOKATU · Proyectos",
    "nav.history": "Historial y notificaciones",
    "project.opening": "Abriendo proyecto…",
    "error.project": "No pudimos abrir el proyecto. Inténtalo de nuevo.",
    "auth.loading": "Cargando tus proyectos…",
    "error.workspace": "No pudimos cargar tus proyectos. Vuelve a intentarlo.",
    "auth.googleWait": "Abriendo Google…",
    "error.google": "No pudimos iniciar sesión con Google. Inténtalo de nuevo.",
    "auth.create": "Crear cuenta",
    "auth.signin": "Iniciar sesión",
    "auth.existing": "Ya tengo una cuenta",
    "auth.register": "Crear cuenta con correo",
    "auth.wait": "Un momento…",
    "auth.created": "Cuenta creada. Confirma tu correo y pulsa «Reintentar».",
    "auth.verify": "Confirma tu correo para continuar.",
    "error.boot": "No pudimos iniciar EDT Studio. Vuelve a cargar la página.",
    "auth.enterEmail": "Escribe primero tu correo electrónico.",
    "auth.sent": "Revisa tu correo para restablecer la contraseña.",
    "brand.by": "por ",
    "brand.workspace": "Mis proyectos",
    "auth.eyebrow": "Organiza tus proyectos",
    "auth.headline": "De la idea al resultado.",
    "auth.intro": "Organiza tareas, trabaja con tu equipo y revisa las entregas desde el teléfono.",
    "auth.google": "Continuar con Google",
    "auth.emailLogin": "Usar correo y contraseña",
    "auth.email": "Correo electrónico",
    "auth.password": "Contraseña",
    "auth.forgot": "Olvidé mi contraseña",
    "auth.retry": "Reintentar",
    "auth.session": "Comprobando tu sesión…",
    "nav.back": "Volver",
    "nav.label": "Navegación principal",
    "nav.home": "Inicio",
    "nav.tasks": "Tareas",
    "nav.preview": "Vista previa",
    "language.switch": "Cambiar a inglés",
    "nav.one": "{count} tarea",
    "task.one": "Tareas aprobadas · {done}/{count} ({pct} %)",
    "import.one": "Plan importado · {count} tarea",
    "invite.help": "Si indicas un correo, el código queda vinculado a esa cuenta y no vence. Si lo dejas en blanco, vence en 7 días.",
    "invite.pendiente": "Invitación pendiente",
    "invite.solicitada": "Acceso solicitado",
    "invite.aprobada": "Acceso aprobado",
    "invite.revocada": "Acceso revocado",
    "invite.vencida": "Invitación vencida",
    "invite.rechazada": "Solicitud rechazada",
    "invite.unknown": "Estado sin confirmar",
    "invite.cancel": "Cancelar invitación",
    "invite.cancelled": "Invitación cancelada",
    "review.warning": "Al aprobar, se marcarán todos los requisitos como cumplidos.",
    "error.offline": "No hay conexión. Revisa tu red e inténtalo de nuevo.",
    "error.session": "Vuelve a iniciar sesión para continuar.",
    "error.denied": "Tu cuenta no tiene permiso para realizar esta acción.",
    "error.missing": "Este recurso no está disponible. Actualiza el proyecto.",
    "error.conflict": "Hay cambios recientes. Copia tu borrador antes de actualizar el proyecto.",
    "error.busy": "Demasiados intentos. Espera un momento y vuelve a intentarlo.",
    "error.email": "Revisa el formato del correo electrónico.",
    "error.password": "Elige una contraseña más segura.",
    "error.credentials": "Revisa tu correo y contraseña e inténtalo de nuevo.",
    "error.used": "Este correo ya tiene una cuenta. Prueba a iniciar sesión.",
    "error.cancel": "Se cerró la ventana de acceso. Inténtalo de nuevo cuando quieras.",
    "error.json": "El JSON no es válido. Revisa las comillas, comas y llaves.",
    "error.auth": "No pudimos completar el acceso. Revisa tus datos e inténtalo de nuevo.",
    "action.created": "Creado",
    "action.modified": "Modificado",
    "action.deleted": "Eliminado",
    "file.choose": "Elegir archivo JSON",
    "file.empty": "Ningún archivo seleccionado",
    "auto.activity": "Tipo de proyecto",
    "auto.goal": "Objetivo",
    "auto.result": "Resultado esperado",
    "auto.pending": "Por definir con el propietario del proyecto.",
    "auto.title": "Definir el alcance y el primer paso",
    "auto.criteria": "Acordar con el propietario cómo comprobar el resultado.",
    "auth.required": "Completa este campo.",
    "error.copyCode": "No pudimos copiar el código. Selecciónalo y cópialo manualmente.",
    "batch.open": "Importar lote",
    "batch.export": "Exportar JSON",
    "batch.title": "Importar tareas por lote",
    "batch.help": "Elige un archivo .json o pega una lista de tareas para añadirlas o actualizarlas en este proyecto.",
    "batch.paste": "Pega un JSON con {\"tickets\": [...]} o una lista [...].",
    "batch.skip": "Omitir duplicadas",
    "batch.update": "Actualizar duplicadas",
    "batch.previewEmpty": "Pega o elige un JSON válido para ver la vista previa.",
    "batch.summary": "Vista previa · {total} tareas ({fresh} nuevas, {dups} existentes)",
    "batch.dupInFile": "Códigos repetidos dentro del JSON: {ids}",
    "batch.missingDeps": "Aviso: {count} dependencias no encontradas en el proyecto ni en el lote.",
    "batch.tagNew": "Nueva",
    "batch.tagExisting": "Existente",
    "batch.more": "+ {count} tareas más",
    "batch.confirm": "Aplicar lote ({count})",
    "batch.done": "Lote aplicado · {created} nuevas, {updated} actualizadas, {skipped} omitidas",
    "batch.exported": "Proyecto exportado ({count} tareas)",
    "batch.invalid": "Formato inválido. Incluye una lista de tareas con id y título.",
    "mod.viewTree": "Módulos",
    "mod.viewRail": "Riel",
    "mod.filterAll": "Todas ({count})",
    "mod.filterAvail": "Disponibles ({count})",
    "mod.filterBlocked": "Bloqueadas ({count})",
    "mod.filterDone": "Aprobadas ({count})",
    "mod.emptyFilter": "No hay tareas en este filtro.",
    "mod.label": "Módulo o ruta (ej. Ingeniería / Locomoción)",
    "mod.current": "Módulo",
    "mod.section": "Módulo y dependencias",
    "mod.edit": "Editar módulo y dependencias",
    "mod.editTitle": "Organización · {id}",
    "mod.save": "Guardar organización",
    "mod.saved": "Módulo y dependencias guardados",
    "mod.existing": "Módulos existentes",
    "dep.available": "Disponible",
    "dep.blocked": "Bloqueada",
    "dep.blockedCount": "Bloqueada ({count})",
    "dep.readyMsg": "Disponible para ejecutar. No tiene requisitos pendientes.",
    "dep.blockedMsg": "Bloqueada hasta aprobar: {ids}",
    "dep.label": "Depende de (códigos separados por coma, opcional)",
    "dep.none": "Sin dependencias.",
    "dep.pick": "Seleccionar requisitos previos",
    "dep.unblocks": "Desbloquea",
    "dep.cycleError": "Dependencia circular detectada. Quita el ciclo antes de guardar.",
    "dep.missingTag": "no encontrada",
    "mod.collapseAll": "Plegar todo",
    "mod.expandAll": "Expandir todo",
    "team.tabInvite": "Invitar",
    "team.tabAssign": "Asignar",
    "team.tabTasks": "Tareas",
    "team.tabDrive": "Drive",
    "team.historyInv": "Historial ({count})",
    "drive.revokedList": "Claves revocadas ({count})",
    "preview.mobile": "Móvil",
    "preview.desktop": "PC",
    "preview.fullscreen": "Pantalla completa",
    "preview.exitFull": "Salir",
    "account.katu": "Asistente KATU",
    "account.on": "Activado",
    "account.off": "Desactivado",
    "account.katuOn": "Asistente KATU activado",
    "account.katuOff": "Asistente KATU desactivado",
    "account.faq": "Preguntas frecuentes",
    "faq.title": "Preguntas frecuentes",
    "faq.q1": "¿Cómo organizo proyectos grandes por módulos?",
    "faq.a1": "Usa rutas con \"/\" en el campo Módulo (ej. Ingeniería / Locomoción). EDT Studio crea el árbol plegable y calcula el porcentaje de avance de cada bloque.",
    "faq.q2": "¿Cómo funcionan las tareas Disponibles y Bloqueadas?",
    "faq.a2": "Si una tarea depende de otra, queda bloqueada automáticamente hasta que el requisito se marque como Aprobada.",
    "faq.q3": "¿Cómo conecto agentes externos por Google Drive?",
    "faq.a3": "Entra a Equipo → Drive, crea una clave personal y copia el código de Apps Script prearmado para sincronizar carpetas con firma segura.",
    "faq.q4": "¿Qué hace el asistente KATU?",
    "faq.a4": "KATU analiza el estado de tu proyecto en local para avisarte cuando hay entregas por revisar, tareas bloqueadas o pasos pendientes.",
    "voice.start": "Dictar por voz",
    "voice.stop": "Detener dictado",
    "voice.listening": "Escuchando… habla ahora",
    "voice.unsupported": "Tu navegador no soporta dictado por voz en vivo.",
    "map.viewMap": "Mapa",
    "map.modeGame": "Gamificado",
    "map.modeSimple": "Simple",
    "map.modeTech": "Técnico",
    "map.platformBtn": "Mapa general",
    "map.platformTitle": "Mapa de plataforma",
    "map.platformSub": "Arquitectura y estado de tu estudio",
    "map.platformCardSub": "Explora herramientas y conexiones",
    "map.stAccountShort": "Cuenta e idioma",
    "map.stProjectsShort": "Proyectos",
    "map.stTeamShort": "Equipo",
    "map.stBridgeShort": "Google Drive",
    "map.stPreviewShort": "Vista previa",
    "map.stKatuShort": "KATU y voz",
    "map.stOfflineShort": "Modo sin conexión",
    "map.openConnections": "Abrir conexiones",
    "map.stationsAria": "Estaciones de la plataforma",
    "map.level": "Nivel {lvl}",
    "map.almostThere": "¡Faltan solo {left} tareas para el hito del {target}%!",
    "map.almostOne": "¡Falta solo 1 tarea para el hito del {target}%!",
    "map.completedAll": "¡Misión cumplida! 100% del proyecto aprobado.",
    "map.alertBlocked": "Atención: {count} tarea(s) detenida(s)",
    "map.alertReview": "Tu agente espera revisión en {count} entrega(s)",
    "map.alertReady": "{count} tarea(s) lista(s) para avanzar ahora",
    "map.empty": "Crea o importa tareas para generar el mapa interactivo.",
    "map.tapHint": "Toca cualquier nodo para abrir la tarea",
    "map.techLayers": "Capas",
    "map.techEdges": "Vínculos",
    "map.techReady": "Listas",
    "map.techBlocked": "Bloqueadas",
    "map.noDeps": "Sin dependencias registradas; tareas en paralelo.",
    "map.stationReady": "Activa",
    "map.stationPending": "Pendiente",
    "map.readiness": "{done} de {total} estaciones activas ({pct}%)",
    "map.stAccount": "Cuenta e idioma",
    "map.stProjects": "Espacio de proyectos",
    "map.stTeam": "Equipo y colaboradores",
    "map.stBridge": "Puente Google Drive",
    "map.stPreview": "Vista previa en vivo",
    "map.stKatu": "Asistente KATU y voz",
    "map.stOffline": "Motor offline-first",
    "map.openStation": "Abrir",
    "map.archTitle": "Topología del sistema GEOKATU · EDT Studio",
    "map.archOffline": "Red: {net} · Almacenamiento local activo",
    "map.netOnline": "En línea",
    "map.netOffline": "Sin conexión",
    "katu.name": "KATU",
    "katu.askPh": "Pregúntale a KATU (ej. ¿qué sigue?, bloqueadas, mapa)…",
    "katu.send": "Ir",
    "katu.hide": "Minimizar",
    "katu.open": "Abrir asistente KATU",
    "katu.quickNext": "¿Qué sigue?",
    "katu.quickBlocked": "Bloqueadas",
    "katu.quickMap": "Ver mapa",
    "katu.quickHelp": "Ayuda",
    "katu.signStop": "DETENIDO",
    "katu.signReview": "REVISAR",
    "katu.signGo": "¡FALTA POCO!",
    "katu.signWin": "100%",
    "katu.msgReview": "Tu agente dejó {count} entrega(s) esperando tu aprobación.",
    "katu.ctaReview": "Revisar ahora",
    "katu.msgBlocked": "¡Ojo! Hay {count} tarea(s) detenida(s). Revisemos qué las frena.",
    "katu.ctaBlocked": "Ver bloqueadas",
    "katu.msgAlmost": "¡Estás a solo {left} tarea(s) de llegar al {target}%! Empieza por {id}.",
    "katu.ctaNext": "Ir a {id}",
    "katu.msgReady": "Tienes {count} tarea(s) lista(s) para avanzar. Sugerencia: {id}.",
    "katu.msgWin": "¡Increíble! Completaste el 100% de este proyecto.",
    "katu.ctaMap": "Ver mapa",
    "katu.msgNoProj": "¡Hola! Crea tu primer proyecto o importa un plan JSON para empezar.",
    "katu.ctaNewProj": "Crear proyecto",
    "katu.msgPickProj": "Tienes {count} proyecto(s). Elige uno o abre el mapa general.",
    "katu.ctaPlatMap": "Mapa general",
    "katu.msgNoTasks": "Este proyecto aún no tiene tareas. Crea una o importa un lote.",
    "katu.ctaNewTask": "Crear tarea",
    "katu.msgTeam": "Aquí gestionas invitaciones, asignaciones y tu puente de Google Drive.",
    "katu.ctaDrive": "Conectar Drive",
    "katu.msgPreview": "Prueba tu app en marcos de Móvil o PC, o activa Inspeccionar para crear tareas al toque.",
    "katu.ctaInspect": "Cambiar marco",
    "katu.msgOffline": "Estás sin conexión. Tus mapas y vistas locales siguen funcionando.",
    "katu.ansNext": "La siguiente tarea libre es {id}. Te llevo directo a ella.",
    "katu.ansNoneAvail": "No hay tareas pendientes libres ahora mismo. Revisa las bloqueadas o en revisión.",
    "katu.ansBlocked": "Encontré {count} tarea(s) bloqueada(s). Aplicando filtro.",
    "katu.ansNoBlocked": "¡Todo despejado! No tienes tareas bloqueadas.",
    "katu.ansFallback": "Puedo llevarte a: \"¿qué sigue?\", \"bloqueadas\", \"mapa\", \"nueva tarea\", \"drive\", \"vista previa\" o \"ayuda\".",
    "katu.signStalled": "PAUSADO",
    "katu.msgStalled": "Tu agente lleva horas detenido en {id} ({count} sin avance). ¿Revisamos?",
    "map.offlineCache": "Sin conexión · mostrando copia local guardada",
    "ann.helpBtn": "Señalar y comentar pantalla (?)",
    "ann.title": "Notas en pantalla ({count})",
    "ann.pickHint": "Toca cualquier parte de la pantalla para resaltarla y comentar.",
    "ann.tapNext": "Ahora toca otro elemento de la pantalla.",
    "ann.notePh": "Escribe qué quieres cambiar o preguntar sobre este elemento…",
    "ann.addMore": "Otro punto",
    "ann.savePoint": "Guardar punto",
    "ann.needNote": "Escribe una nota antes de añadir el punto.",
    "ann.empty": "Añade al menos una nota en pantalla.",
    "ann.shareAi": "Compartir a la IA",
    "ann.copiedAi": "Prompt copiado listo para pegar en tu IA",
    "ann.createTicket": "Crear tarea",
    "ann.ticketTitle": "Ajustes visuales ({count} puntos)",
    "task.lblCode": "Código (opcional)",
    "task.lblTitle": "Título de la tarea",
    "task.lblMod": "Módulo o ruta (usa \"/\" para subniveles)",
    "task.lblDeps": "Depende de (códigos separados por coma, opcional)",
    "task.lblGoal": "Objetivo y detalles",
    "task.lblCriteria": "Requisitos de verificación (uno por línea)",
    "task.phCode": "Ej. GK-01",
    "task.phMod": "Ej. Ingeniería / Locomoción",
    "task.phDeps": "Ej. R15, F01",
    "voice.errPerm": "Permiso de micrófono denegado. Actívalo en el navegador.",
    "voice.errNet": "El dictado requiere conexión a internet en Chrome.",
    "voice.errNoSpeech": "No se escuchó voz. Intenta hablar más cerca del micrófono.",
    "voice.errGeneric": "No se pudo iniciar el dictado por voz.",
    "mb.title": "Buzón compartido del proyecto",
    "mb.folder": "Carpeta / almacén: {folder} · Última sync: {sync}",
    "mb.never": "Aún no sincronizado",
    "mb.syncNow": "Actualizar buzón",
    "mb.checking61": "Comprobando la entrega…",
    "mb.recovered61": "Drive confirmó el envío anterior. Para enviar los cambios actuales, pulsa de nuevo el botón de sincronización.",
    "mb.timeout61": "Se perdió la respuesta. Espera dos minutos y vuelve a pulsar para consultar el recibo.",
    "mb.changed61": "El tablero cambió durante el envío. Vuelve a sincronizar para enviar la versión actual.",
    "mb.busy61": "Hay un envío en curso. Espera dos minutos antes de volver a comprobarlo.",
    "mb.unverified61": "No se pudo verificar el recibo. El envío sigue pendiente. Revisa la conexión y la versión de Apps Script.",
    "mb.writer61": "Este tablero tiene desactivado el envío por Apps Script.",
    "mb.synced": "Drive confirmó {count} tareas",
    "mb.pending": "Sincronización pendiente. Revisa tu conexión de Drive.",
    "mb.conflict": "Hay cambios en Drive. Revisa el conflicto.",
    "mb.setup": "Configura tu conexión individual de Drive.",
    "mb.guideKatu": "Guía con KATU (?)",
    "mb.copyAgent": "Instrucciones para agente",
    "mb.copiedAgent": "Instrucciones para agente copiadas",
    "mb.cadenceTitle": "Cadencia adaptativa por actividad",
    "mb.activeSec": "Actividad (seg)",
    "mb.idleMin": "Reposo (min)",
    "mb.sleepHours": "Pausa larga (h)",
    "mb.saveCadence": "Guardar cadencia",
    "mb.savedCadence": "Cadencia del buzón guardada",
    "mb.guideMsg": "1) Crea tu clave en Equipo → Drive. 2) Pega el Apps Script en tu proyecto de Google y activa un disparador cada 1–5 min. 3) Pulsa Actualizar buzón o copia las instrucciones para que tu agente lo configure.",
    "vault.open": "Cabina segura",
    "vault.title": "Cabina segura · GitHub / Firebase / Macros",
    "vault.help": "Tus credenciales se cifran en servidor con AES-256-GCM y nunca vuelven al navegador.",
    "vault.statusOn": "Configurado (···{hint})",
    "vault.statusOff": "Sin configurar",
    "vault.scriptUrl": "URL WebApp de Apps Script (https://...)",
    "vault.scriptSecret": "Secreto compartido de Apps Script (mín. 16)",
    "vault.githubPat": "Token GitHub PAT (workflow dispatch)",
    "vault.githubRepo": "Repositorio GitHub (ej. qrpido/qrpido)",
    "vault.githubWf": "Workflow de deploy (ej. deploy-hosting.yml)",
    "vault.save": "Guardar en bóveda cifrada",
    "vault.saved": "Bóveda cifrada actualizada",
    "vault.revoke": "Revocar secretos",
    "vault.revoked": "Secretos revocados de la bóveda",
    "vault.actions": "Despliegue protegido (solo propietario)",
    "vault.branchBtn": "Publicar rama GitHub",
    "vault.preflightBtn": "1. Solo validar (Preflight)",
    "vault.deployBtn": "2. Desplegar /edt en vivo",
    "vault.preflightOk": "Preflight disparado en {ref}. Ya puedes confirmar el deploy.",
    "vault.needPreflight": "Ejecuta primero \"1. Solo validar (Preflight)\" antes de publicar en vivo.",
    "ch12.banner": "Editado por {author} ({fields}) · copia anterior expira en {left}",
    "ch12.viewBtn": "Ver cambios (anterior / nueva)",
    "ch12.title": "Cambios recientes · {id}",
    "ch12.meta": "Modificado por {author} el {date} · se borra automáticamente en {left}.",
    "ch12.restore": "Restaurar esta versión",
    "ch12.restored": "Versión anterior restaurada",
    "ch12.expired": "La copia anterior ya expiró (pasaron más de 12 horas) y fue eliminada.",
    "ch12.before": "Versión anterior",
    "ch12.after": "Versión nueva (actual)",
    "drive.newConn": "Nueva conexión",
    "drive.loading": "Cargando conexiones…",
    "drive.empty": "Aún no tienes conexiones activas a Google Drive.",
    "drive.errorLoad": "No se pudieron cargar las conexiones.",
    "drive.menuAria": "Opciones de {name}",
    "drive.confirmRevoke": "¿Revocar la conexión «{name}»? Dejará de aceptar órdenes de inmediato.",
    "drive.confirmRevokeBtn": "Sí, revocar clave",
    "drive.cancel": "Cancelar",
    "ch12.stateChange": "Cambio de estado",
    "ch12.confirmRestore": "¿Restaurar la versión anterior de {id}? Se revertirán los campos modificados.",
    "ch12.confirmRestoreBtn": "Confirmar restauración",
    "ch12.fieldGoal": "Objetivo",
    "ch12.fieldState": "Estado",
    "ch12.fieldProof": "Evidencia",
    "ch12.fieldNotes": "Notas",
    "ch12.fieldTitle": "Título",
    "lienzo.tabList": "Lista",
    "lienzo.tabVisual": "Visual",
    "lienzo.tabCanvas": "Lienzo",
    "lienzo.refsAria": "Vistas de referencias del ticket",
    "lienzo.loading": "Cargando lienzo…",
    "lienzo.errorLoad": "No se pudo cargar el lienzo.",
    "lienzo.notEligible": "Este ticket no tiene origen acreditado desde el visor.",
    "lienzo.pendingCapture": "Captura pendiente",
    "lienzo.missingCapture": "Captura no disponible o retirada",
    "lienzo.invalidHash": "No se pudo verificar la huella SHA-256 de esta captura",
    "lienzo.noLiveFallback": "EDT conserva la referencia histórica sin sustituirla por una página en vivo.",
    "lienzo.shotAlt": "Captura guardada de {page}",
    "lienzo.exploreElem": "Explorar {name}",
    "lienzo.ticketsCount": "{count} tickets",
    "lienzo.freeTopPage": "Página con más tickets",
    "lienzo.freeEyebrow": "PLAN GRATUITO",
    "lienzo.freeTitle": "Una página de tu proyecto",
    "lienzo.freeDesc": "Con el plan mensual puedes explorar cada elemento, comparar capturas por fecha y seguir sus conexiones documentadas.",
    "lienzo.selectPage": "Página vinculada",
    "lienzo.selectDate": "Capturas por fecha",
    "lienzo.savedShot": "Captura guardada",
    "lienzo.before": "Antes",
    "lienzo.after": "Después",
    "lienzo.hashHint": "Huella verificada de los bytes de esta captura.",
    "lienzo.layerUi": "Interfaz",
    "lienzo.layerLogic": "Lógica",
    "lienzo.layerData": "Datos",
    "lienzo.layerInteg": "Integración",
    "lienzo.kindObserved": "Observado",
    "lienzo.kindChange": "Cambio",
    "lienzo.kindHypothesis": "Hipótesis",
    "lienzo.kindRisk": "Riesgo",
    "lienzo.kindDefect": "Defecto",
    "lienzo.statusActive": "Vigente",
    "lienzo.statusReplaced": "Reemplazado",
    "lienzo.statusPending": "Pendiente",
    "lienzo.verified": "Verificado",
    "lienzo.hypothesis": "Hipótesis",
    "lienzo.noDescription": "Sin descripción verificada",
    "lienzo.refsLabel": "Evidencia",
    "lienzo.dataNode": "Nodo sin vista",
    "lienzo.noSelection": "Selecciona un elemento para ver su ficha.",
    "lienzo.archTitle": "Mapa de arquitectura",
    "lienzo.noRelations": "Sin relaciones documentadas para esta captura.",
    "lienzo.jumpPage": "Ver página {page} →",
    "lienzo.lblLayer": "Capa",
    "lienzo.lblKind": "Tipo de hallazgo"
  },
  "en": {
    "state.pending": "To do",
    "state.active": "In progress",
    "state.review": "Ready for review",
    "state.blocked": "Blocked",
    "state.approved": "Approved",
    "category.business": "Business",
    "category.website": "Website",
    "category.content": "Content",
    "category.organization": "Planning",
    "category.other": "Other",
    "common.close": "Close",
    "project.goal": "What’s your goal? For example, launch my online store.",
    "project.success": "Success measure (optional)",
    "project.required": "Enter a project goal.",
    "project.created": "Project created",
    "error.generic": "Something went wrong. Please try again.",
    "project.create": "Create project",
    "project.new": "New project",
    "project.type": "Project type",
    "import.paste": "Paste your EDT/1 JSON plan (type: \"plan\").",
    "import.done": "Plan imported · {count} tasks",
    "error.import": "We couldn’t import the plan. Check that it uses the EDT/1 format.",
    "import.confirm": "Import plan",
    "import.title": "Import a JSON plan",
    "import.help": "Choose a .json file or paste your plan below.",
    "task.code": "Task ID (optional, e.g. GK-01)",
    "task.title": "Task title",
    "task.goal": "What needs to be done? Include any relevant details.",
    "task.criteria": "How will you check the work? Enter one requirement per line.",
    "task.required": "Enter a task title.",
    "task.created": "Task created · {id}",
    "task.save": "Save task",
    "task.new": "New task",
    "git.file": "Google Drive file ID for the .json file",
    "git.hash": "Expected SHA-256 hash (64 hexadecimal characters)",
    "git.base": "Base branch",
    "git.target": "Target branch (feat/...)",
    "git.delivery": "Submission",
    "git.message": "Commit message",
    "git.paths": "Allowed paths, one per line",
    "git.required": "Enter the Drive file ID, SHA-256 hash, branch, and paths.",
    "git.done": "Branch published · {branch} ({sha})",
    "error.git": "We couldn’t publish the branch. Check your GitHub connection.",
    "git.publish": "Publish branch to GitHub",
    "git.title": "Publish branch · {id}",
    "git.rules": "Only the owner can publish. The rescate-mapas and main branches and protected paths are blocked.",
    "deploy.ref": "GitHub Actions branch",
    "deploy.check": "Run checks only",
    "deploy.live": "Deploy to /edt",
    "deploy.checkStarted": "Checks started on {ref}",
    "deploy.started": "Deployment started on {ref}",
    "error.deploy": "We couldn’t start the GitHub Actions workflow.",
    "deploy.confirm": "Confirm",
    "deploy.title": "Check or deploy · {id}",
    "deploy.scope": "This workflow only affects /edt. POS, PIRO, and WhatsApp stay unchanged.",
    "common.updated": "Changes saved",
    "error.save": "Changes weren’t saved. Please try again.",
    "common.open": "Open",
    "home.empty": "Create your first project or import an EDT/1 plan.",
    "home.welcome": "Welcome to GEOKATU",
    "home.ask": "What would you like to create today?",
    "home.new": "+ New project",
    "home.import": "Import plan",
    "home.projects": "My projects ({count})",
    "task.noProject": "Choose a project",
    "task.openFirst": "Open a project from Home to see its tasks.",
    "task.home": "Go to Home",
    "task.assigned": "Assigned",
    "task.empty": "No tasks yet. Select “+ Task” to create one.",
    "task.overview": "Details",
    "task.assets": "Resources",
    "task.log": "Activity log",
    "task.statusChanged": "Status updated · {state}",
    "task.checked": "Requirement updated",
    "review.ready": "Submission ready for review{suffix}",
    "review.approved": "Submission approved",
    "review.approve": "Approve submission",
    "review.what": "What needs to change?",
    "review.required": "Describe the changes you need.",
    "review.requested": "Changes requested",
    "review.submit": "Send request",
    "review.title": "Request changes · {id}",
    "review.edit": "Request changes",
    "task.state": "Status",
    "task.target": "Goal",
    "task.noGoal": "No goal yet.",
    "task.requirements": "Completion checklist",
    "task.none": "No requirements yet.",
    "asset.placeholder": "Paste a link, file path, or commit.",
    "asset.empty": "No resources yet.",
    "asset.added": "Resource added",
    "asset.add": "Add",
    "log.placeholder": "Add a comment, progress update, or link to the result.",
    "log.proof": "Latest proof of work",
    "log.notes": "Notes",
    "log.saved": "Comment saved",
    "log.comment": "Post comment",
    "log.proofSaved": "Proof saved",
    "log.saveProof": "Save proof",
    "common.system": "System",
    "task.progress": "{done} of {count} tasks approved ({pct}%)",
    "drive.name": "Connection name",
    "drive.default": "My Drive connection",
    "drive.created": "Connection key created",
    "clipboard.error": "Couldn’t copy the text. Please try again.",
    "drive.title": "Connect Google Drive",
    "drive.help": "Use Google Drive folders to work with external agents. Each account has its own workspace.",
    "drive.generate": "Create key",
    "common.refresh": "Refresh",
    "drive.warning": "Save your secret key now. You won’t be able to see it again.",
    "drive.credentials": "Connection ID · {id}\nSecret key · {secret}",
    "drive.copied": "Connection ID copied",
    "drive.copy": "Copy ID",
    "drive.secretCopied": "Secret key copied",
    "drive.secret": "Copy secret key",
    "drive.scriptCopied": "Apps Script code copied",
    "drive.script": "Copy Apps Script code",
    "drive.connection": "Connection",
    "drive.active": "Active",
    "drive.revoked": "Revoked",
    "drive.revokedToast": "Key revoked",
    "drive.revoke": "Revoke key",
    "team.owner": "Invite & assign",
    "team.member": "My tasks",
    "team.open": "Open a project to invite people or agents.",
    "invite.email": "Invitee’s email (optional)",
    "invite.bound": "This code is tied to {email} and won’t expire.",
    "invite.temp": "Code created. It expires in 7 days.",
    "invite.title": "Invitations · {name}",
    "invite.create": "Create invite code",
    "invite.requests": "View requests",
    "invite.copied": "Code copied",
    "invite.copy": "Copy code",
    "team.person": "Contributor",
    "invite.granted": "Access granted",
    "invite.approve": "Grant access",
    "invite.revoked": "Access revoked",
    "invite.revoke": "Revoke access",
    "assign.title": "Assign task",
    "assign.who": "1. Choose a contributor",
    "assign.empty": "No contributors are listed. Select “View requests” to review access.",
    "assign.what": "2. Choose a task",
    "assign.none": "There are no unassigned tasks left to do.",
    "assign.done": "Task assigned",
    "access.code": "Paste your invite code",
    "access.join": "Join a project",
    "access.sent": "Your request was sent to the project owner.",
    "access.request": "Request access",
    "access.mine": "View my access",
    "access.open": "Open project {number}",
    "submit.notes": "What did you do, and what was the result?",
    "submit.proof": "Add a link or explain how to verify the work.",
    "submit.version": "Version number, e.g. 1",
    "submit.html": "App HTML (optional). Include it to enable a preview.",
    "submit.project": "Assigned project",
    "submit.started": "You can now work on this task.",
    "submit.start": "Start task",
    "submit.received": "Submission received",
    "submit.waiting": "Your submission hasn’t been confirmed yet.",
    "submit.check": "Check submission status",
    "submit.first": "Select “Start task” before submitting your work.",
    "submit.preview": "Submission saved with preview · {id}",
    "submit.done": "Work submitted",
    "submit.send": "Submit for review",
    "account.title": "My account",
    "account.active": "Signed in",
    "account.default": "GEOKATU account",
    "account.theme": "Appearance",
    "account.dark": "Dark",
    "account.light": "Light",
    "account.resent": "Verification email sent again",
    "account.resend": "Resend verification email",
    "account.logout": "Sign out",
    "history.open": "Open a project to see its history.",
    "history.activity": "Activity ({count})",
    "history.done": "Approved ({count})",
    "common.project": "Project",
    "history.empty": "No activity yet.",
    "history.title": "History · {name}",
    "inspect.links": "Linked tasks · {ids}",
    "inspect.empty": "No linked tasks yet.",
    "inspect.component": "Component {id} · {path}",
    "inspect.element": "Element on {path}",
    "inspect.open": "Open a project first.",
    "inspect.refs": "Linked tasks",
    "inspect.draft": "Update {target} ({label})",
    "inspect.id": "Component (data-edt-id)",
    "inspect.path": "Path",
    "inspect.selector": "Selector",
    "inspect.text": "Text",
    "inspect.change": "Requested change",
    "inspect.new": "Create task for this element",
    "inspect.history": "History for {id}",
    "inspect.agent": "Agent",
    "inspect.recorded": "Change recorded",
    "inspect.related": "Link related tasks",
    "inspect.all": "Link project tasks",
    "inspect.remove": "Unlink",
    "inspect.link": "Link",
    "inspect.title": "Inspect element",
    "error.version": "We couldn’t open this version.",
    "preview.review": "In review",
    "preview.approved": "Approved",
    "preview.published": "Published",
    "preview.sandbox": "Sandboxed preview",
    "preview.title": "Preview",
    "preview.picking": "Select an element to see its details.",
    "preview.browsing": "You can now browse the page.",
    "preview.local": "Local pages",
    "preview.exit": "Stop inspecting",
    "preview.inspect": "Inspect",
    "preview.publishedToast": "Version published · {id}",
    "preview.publish": "Publish this version",
    "preview.restored": "Version restored · {id}",
    "preview.restore": "Restore previous version",
    "preview.path": "Local path, e.g. /pos",
    "preview.go": "Open",
    "nav.count": "{count} tasks",
    "nav.add": "+ Task",
    "nav.sync": "Refresh",
    "nav.team": "Team",
    "nav.workspace": "GEOKATU · Projects",
    "nav.history": "History and notifications",
    "project.opening": "Opening project…",
    "error.project": "We couldn’t open this project. Please try again.",
    "auth.loading": "Loading your projects…",
    "error.workspace": "We couldn’t load your projects. Please try again.",
    "auth.googleWait": "Opening Google…",
    "error.google": "We couldn’t sign you in with Google. Please try again.",
    "auth.create": "Create account",
    "auth.signin": "Sign in",
    "auth.existing": "I already have an account",
    "auth.register": "Sign up with email",
    "auth.wait": "Just a moment…",
    "auth.created": "Account created. Verify your email, then select “Try again.”",
    "auth.verify": "Verify your email to continue.",
    "error.boot": "EDT Studio couldn’t start. Reload the page.",
    "auth.enterEmail": "Enter your email address first.",
    "auth.sent": "Check your email to reset your password.",
    "brand.by": "by ",
    "brand.workspace": "My projects",
    "auth.eyebrow": "Project workspace",
    "auth.headline": "Bring your ideas to life.",
    "auth.intro": "Plan tasks, work with your team, and review submissions from your phone.",
    "auth.google": "Continue with Google",
    "auth.emailLogin": "Use email and password",
    "auth.email": "Email address",
    "auth.password": "Password",
    "auth.forgot": "Forgot password?",
    "auth.retry": "Try again",
    "auth.session": "Checking your session…",
    "nav.back": "Back",
    "nav.label": "Main navigation",
    "nav.home": "Home",
    "nav.tasks": "Tasks",
    "nav.preview": "Preview",
    "language.switch": "Switch to Spanish",
    "nav.one": "{count} task",
    "task.one": "Tasks approved · {done}/{count} ({pct}%)",
    "import.one": "Plan imported · {count} task",
    "invite.help": "Enter an email to limit the code to that account with no expiration. Otherwise, the code expires in 7 days.",
    "invite.pendiente": "Invite pending",
    "invite.solicitada": "Access requested",
    "invite.aprobada": "Access granted",
    "invite.revocada": "Access revoked",
    "invite.vencida": "Invite expired",
    "invite.rechazada": "Request declined",
    "invite.unknown": "Status unavailable",
    "invite.cancel": "Cancel invite",
    "invite.cancelled": "Invite canceled",
    "review.warning": "Approving this submission marks every requirement as met.",
    "error.offline": "You’re offline. Check your connection and try again.",
    "error.session": "Sign in again to continue.",
    "error.denied": "Your account doesn’t have permission to do that.",
    "error.missing": "This item isn’t available. Refresh the project.",
    "error.conflict": "This project has changed. Copy your draft before refreshing.",
    "error.busy": "Too many attempts. Wait a moment and try again.",
    "error.email": "Enter a valid email address.",
    "error.password": "Choose a stronger password.",
    "error.credentials": "Check your email and password and try again.",
    "error.used": "This email is already registered. Try signing in.",
    "error.cancel": "The sign-in window closed. Try again when you’re ready.",
    "error.json": "Invalid JSON. Check the quotes, commas, and braces.",
    "error.auth": "We couldn’t sign you in. Check your details and try again.",
    "action.created": "Created",
    "action.modified": "Modified",
    "action.deleted": "Deleted",
    "file.choose": "Choose JSON file",
    "file.empty": "No file selected",
    "auto.activity": "Project type",
    "auto.goal": "Goal",
    "auto.result": "Expected outcome",
    "auto.pending": "To be agreed with the project owner.",
    "auto.title": "Define the scope and first step",
    "auto.criteria": "Agree with the project owner on how to verify the outcome.",
    "auth.required": "Fill in this field.",
    "error.copyCode": "Couldn’t copy the code. Select it and copy it manually.",
    "batch.open": "Batch import",
    "batch.export": "Export JSON",
    "batch.title": "Batch import tasks",
    "batch.help": "Choose a .json file or paste a list of tasks to add or update them in this project.",
    "batch.paste": "Paste JSON with {\"tickets\": [...]} or a task array [...].",
    "batch.skip": "Skip duplicates",
    "batch.update": "Update duplicates",
    "batch.previewEmpty": "Paste or choose valid JSON to see a preview.",
    "batch.summary": "Preview · {total} tasks ({fresh} new, {dups} existing)",
    "batch.dupInFile": "Duplicate IDs inside JSON: {ids}",
    "batch.missingDeps": "Warning: {count} dependencies not found in project or batch.",
    "batch.tagNew": "New",
    "batch.tagExisting": "Existing",
    "batch.more": "+ {count} more tasks",
    "batch.confirm": "Apply batch ({count})",
    "batch.done": "Batch applied · {created} created, {updated} updated, {skipped} skipped",
    "batch.exported": "Project exported ({count} tasks)",
    "batch.invalid": "Invalid format. Include a list of tasks with id and title.",
    "mod.viewTree": "Modules",
    "mod.viewRail": "Rail",
    "mod.filterAll": "All ({count})",
    "mod.filterAvail": "Available ({count})",
    "mod.filterBlocked": "Blocked ({count})",
    "mod.filterDone": "Approved ({count})",
    "mod.emptyFilter": "No tasks match this filter.",
    "mod.label": "Module or path (e.g. Engineering / Locomotion)",
    "mod.current": "Module",
    "mod.section": "Module & dependencies",
    "mod.edit": "Edit module & dependencies",
    "mod.editTitle": "Organization · {id}",
    "mod.save": "Save organization",
    "mod.saved": "Module and dependencies saved",
    "mod.existing": "Existing modules",
    "dep.available": "Available",
    "dep.blocked": "Blocked",
    "dep.blockedCount": "Blocked ({count})",
    "dep.readyMsg": "Available to start. No pending prerequisites.",
    "dep.blockedMsg": "Blocked until approved: {ids}",
    "dep.label": "Depends on (comma-separated IDs, optional)",
    "dep.none": "No dependencies.",
    "dep.pick": "Select prerequisites",
    "dep.unblocks": "Unblocks",
    "dep.cycleError": "Circular dependency detected. Remove the cycle before saving.",
    "dep.missingTag": "missing",
    "mod.collapseAll": "Collapse all",
    "mod.expandAll": "Expand all",
    "team.tabInvite": "Invite",
    "team.tabAssign": "Assign",
    "team.tabTasks": "Tasks",
    "team.tabDrive": "Drive",
    "team.historyInv": "History ({count})",
    "drive.revokedList": "Revoked keys ({count})",
    "preview.mobile": "Mobile",
    "preview.desktop": "PC",
    "preview.fullscreen": "Fullscreen",
    "preview.exitFull": "Exit",
    "account.katu": "KATU assistant",
    "account.on": "On",
    "account.off": "Off",
    "account.katuOn": "KATU assistant enabled",
    "account.katuOff": "KATU assistant disabled",
    "account.faq": "FAQ",
    "faq.title": "Frequently asked questions",
    "faq.q1": "How do I organize large projects by modules?",
    "faq.a1": "Use \"/\" paths in the Module field (e.g. Engineering / Locomotion). EDT Studio builds a collapsible tree and calculates progress per block.",
    "faq.q2": "How do Available and Blocked tasks work?",
    "faq.a2": "If a task depends on another, it stays blocked automatically until its prerequisite is marked Approved.",
    "faq.q3": "How do I connect external agents via Google Drive?",
    "faq.a3": "Go to Team → Drive, create a personal key, and copy the ready-to-use Apps Script code to sync folders with signed requests.",
    "faq.q4": "What does the KATU assistant do?",
    "faq.a4": "KATU checks your project state locally to nudge you about pending reviews, blocked tasks, or next steps.",
    "voice.start": "Voice dictation",
    "voice.stop": "Stop dictation",
    "voice.listening": "Listening… speak now",
    "voice.unsupported": "Your browser does not support live voice dictation.",
    "map.viewMap": "Map",
    "map.modeGame": "Gamified",
    "map.modeSimple": "Simple",
    "map.modeTech": "Technical",
    "map.platformBtn": "Platform map",
    "map.platformTitle": "Platform map",
    "map.platformSub": "Workspace architecture & status",
    "map.platformCardSub": "Explore tools and connections",
    "map.stAccountShort": "Account & language",
    "map.stProjectsShort": "Projects",
    "map.stTeamShort": "Team",
    "map.stBridgeShort": "Google Drive",
    "map.stPreviewShort": "Live preview",
    "map.stKatuShort": "KATU & voice",
    "map.stOfflineShort": "Offline mode",
    "map.openConnections": "Open connections",
    "map.stationsAria": "Platform stations",
    "map.level": "Level {lvl}",
    "map.almostThere": "Only {left} tasks left to reach the {target}% milestone!",
    "map.almostOne": "Only 1 task left to reach the {target}% milestone!",
    "map.completedAll": "Mission complete! 100% of the project approved.",
    "map.alertBlocked": "Heads up: {count} blocked task(s)",
    "map.alertReview": "Your agent is waiting on {count} review(s)",
    "map.alertReady": "{count} task(s) ready to start right now",
    "map.empty": "Create or import tasks to generate the interactive map.",
    "map.tapHint": "Tap any node to open the task",
    "map.techLayers": "Layers",
    "map.techEdges": "Links",
    "map.techReady": "Ready",
    "map.techBlocked": "Blocked",
    "map.noDeps": "No dependencies set; tasks run in parallel.",
    "map.stationReady": "Active",
    "map.stationPending": "Setup",
    "map.readiness": "{done} of {total} stations active ({pct}%)",
    "map.stAccount": "Account & language",
    "map.stProjects": "Project workspace",
    "map.stTeam": "Team & contributors",
    "map.stBridge": "Google Drive bridge",
    "map.stPreview": "Live preview",
    "map.stKatu": "KATU assistant & voice",
    "map.stOffline": "Offline-first engine",
    "map.openStation": "Open",
    "map.archTitle": "GEOKATU · EDT Studio system topology",
    "map.archOffline": "Network: {net} · Local storage active",
    "map.netOnline": "Online",
    "map.netOffline": "Offline",
    "katu.name": "KATU",
    "katu.askPh": "Ask KATU (e.g. what’s next?, blocked, map)…",
    "katu.send": "Go",
    "katu.hide": "Minimize",
    "katu.open": "Open KATU assistant",
    "katu.quickNext": "What’s next?",
    "katu.quickBlocked": "Blocked",
    "katu.quickMap": "Open map",
    "katu.quickHelp": "Help",
    "katu.signStop": "STOPPED",
    "katu.signReview": "REVIEW",
    "katu.signGo": "ALMOST!",
    "katu.signWin": "100%",
    "katu.msgReview": "Your agent left {count} submission(s) waiting for your approval.",
    "katu.ctaReview": "Review now",
    "katu.msgBlocked": "Heads up! {count} task(s) are blocked. Let’s check what’s holding them up.",
    "katu.ctaBlocked": "View blocked",
    "katu.msgAlmost": "Only {left} task(s) away from {target}%! Start with {id}.",
    "katu.ctaNext": "Go to {id}",
    "katu.msgReady": "You have {count} task(s) ready to go. Suggested: {id}.",
    "katu.msgWin": "Awesome! You completed 100% of this project.",
    "katu.ctaMap": "View map",
    "katu.msgNoProj": "Hi! Create your first project or import a JSON plan to get started.",
    "katu.ctaNewProj": "Create project",
    "katu.msgPickProj": "You have {count} project(s). Pick one or open the platform map.",
    "katu.ctaPlatMap": "Platform map",
    "katu.msgNoTasks": "This project has no tasks yet. Create one or import a batch.",
    "katu.ctaNewTask": "Create task",
    "katu.msgTeam": "Manage invites, task assignments, and your Google Drive bridge here.",
    "katu.ctaDrive": "Connect Drive",
    "katu.msgPreview": "Test your app in Mobile or PC frames, or enable Inspect to create tasks on tap.",
    "katu.ctaInspect": "Switch view",
    "katu.msgOffline": "You’re offline. Your local maps and views still work.",
    "katu.ansNext": "The next available task is {id}. Taking you right there.",
    "katu.ansNoneAvail": "No available tasks right now. Check blocked or in-review items.",
    "katu.ansBlocked": "Found {count} blocked task(s). Applying filter.",
    "katu.ansNoBlocked": "All clear! You have no blocked tasks.",
    "katu.ansFallback": "I can jump to: \"what’s next\", \"blocked\", \"map\", \"new task\", \"drive\", \"preview\", or \"help\".",
    "katu.signStalled": "STALLED",
    "katu.msgStalled": "Your agent has been stalled on {id} ({count} inactive). Check in?",
    "map.offlineCache": "Offline · showing saved local copy",
    "ann.helpBtn": "Annotate screen (?)",
    "ann.title": "Screen notes ({count})",
    "ann.pickHint": "Tap any part of the screen to spotlight and annotate it.",
    "ann.tapNext": "Now tap another element on the screen.",
    "ann.notePh": "Describe what to change or ask about this element…",
    "ann.addMore": "Add point",
    "ann.savePoint": "Save point",
    "ann.needNote": "Write a note before adding the point.",
    "ann.empty": "Add at least one screen note first.",
    "ann.shareAi": "Share to AI",
    "ann.copiedAi": "Prompt copied and ready for your AI",
    "ann.createTicket": "Create task",
    "ann.ticketTitle": "Visual adjustments ({count} points)",
    "task.lblCode": "Task ID (optional)",
    "task.lblTitle": "Task title",
    "task.lblMod": "Module or path (use \"/\" for sub-levels)",
    "task.lblDeps": "Depends on (comma-separated IDs, optional)",
    "task.lblGoal": "Goal & details",
    "task.lblCriteria": "Verification checklist (one per line)",
    "task.phCode": "e.g. GK-01",
    "task.phMod": "e.g. Engineering / Locomotion",
    "task.phDeps": "e.g. R15, F01",
    "voice.errPerm": "Microphone permission denied. Enable it in your browser.",
    "voice.errNet": "Live dictation requires an internet connection in Chrome.",
    "voice.errNoSpeech": "No speech detected. Try speaking closer to the mic.",
    "voice.errGeneric": "Could not start voice dictation.",
    "mb.title": "Project shared mailbox",
    "mb.folder": "Storage / folder: {folder} · Last sync: {sync}",
    "mb.never": "Not synced yet",
    "mb.syncNow": "Update mailbox",
    "mb.checking61": "Checking delivery…",
    "mb.recovered61": "Drive confirmed the previous delivery. Tap sync again to send current changes.",
    "mb.timeout61": "The response was lost. Wait two minutes, then tap again to check the receipt.",
    "mb.changed61": "The board changed during delivery. Sync again to send the current version.",
    "mb.busy61": "A delivery is in progress. Wait two minutes before checking again.",
    "mb.unverified61": "The receipt could not be verified. Delivery is pending. Check your connection and Apps Script version.",
    "mb.writer61": "Apps Script delivery is disabled for this board.",
    "mb.synced": "Drive confirmed {count} tasks",
    "mb.pending": "Sync pending. Check your Drive connection.",
    "mb.conflict": "Drive contains changes. Review the conflict.",
    "mb.setup": "Set up your personal Drive connection.",
    "mb.guideKatu": "KATU guide (?)",
    "mb.copyAgent": "Agent instructions",
    "mb.copiedAgent": "Agent instructions copied",
    "mb.cadenceTitle": "Activity-based adaptive cadence",
    "mb.activeSec": "Active (sec)",
    "mb.idleMin": "Idle (min)",
    "mb.sleepHours": "Deep sleep (hr)",
    "mb.saveCadence": "Save cadence",
    "mb.savedCadence": "Mailbox cadence saved",
    "mb.guideMsg": "1) Create a key in Team → Drive. 2) Paste the Apps Script into your Google project and set a 1–5 min trigger. 3) Tap Update mailbox or copy the agent setup prompt.",
    "vault.open": "Secure console",
    "vault.title": "Secure console · GitHub / Firebase / Macros",
    "vault.help": "Your credentials are encrypted server-side with AES-256-GCM and never sent back to the browser.",
    "vault.statusOn": "Configured (···{hint})",
    "vault.statusOff": "Not configured",
    "vault.scriptUrl": "Apps Script WebApp URL (https://...)",
    "vault.scriptSecret": "Apps Script shared secret (min 16)",
    "vault.githubPat": "GitHub PAT token (workflow dispatch)",
    "vault.githubRepo": "GitHub repository (e.g. qrpido/qrpido)",
    "vault.githubWf": "Deploy workflow (e.g. deploy-hosting.yml)",
    "vault.save": "Save to encrypted vault",
    "vault.saved": "Encrypted vault updated",
    "vault.revoke": "Revoke secrets",
    "vault.revoked": "Vault secrets revoked",
    "vault.actions": "Protected deployment (owner only)",
    "vault.branchBtn": "Publish GitHub branch",
    "vault.preflightBtn": "1. Dry-run check (Preflight)",
    "vault.deployBtn": "2. Deploy /edt live",
    "vault.preflightOk": "Preflight dispatched on {ref}. You can now confirm live deploy.",
    "vault.needPreflight": "Run \"1. Dry-run check (Preflight)\" first before deploying live.",
    "ch12.banner": "Edited by {author} ({fields}) · previous copy expires in {left}",
    "ch12.viewBtn": "View changes (before / after)",
    "ch12.title": "Recent changes · {id}",
    "ch12.meta": "Modified by {author} on {date} · auto-deletes in {left}.",
    "ch12.restore": "Restore this version",
    "ch12.restored": "Previous version restored",
    "ch12.expired": "The previous copy has expired (over 12 hours) and was deleted.",
    "ch12.before": "Previous version",
    "ch12.after": "New version (current)",
    "drive.newConn": "New connection",
    "drive.loading": "Loading connections…",
    "drive.empty": "You have no active Google Drive connections yet.",
    "drive.errorLoad": "Could not load connections.",
    "drive.menuAria": "Options for {name}",
    "drive.confirmRevoke": "Revoke connection “{name}”? It will stop accepting orders immediately.",
    "drive.confirmRevokeBtn": "Yes, revoke key",
    "drive.cancel": "Cancel",
    "ch12.stateChange": "Status change",
    "ch12.confirmRestore": "Restore the previous version of {id}? Modified fields will be reverted.",
    "ch12.confirmRestoreBtn": "Confirm restore",
    "ch12.fieldGoal": "Goal",
    "ch12.fieldState": "Status",
    "ch12.fieldProof": "Evidence",
    "ch12.fieldNotes": "Notes",
    "ch12.fieldTitle": "Title",
    "lienzo.tabList": "List",
    "lienzo.tabVisual": "Visual",
    "lienzo.tabCanvas": "Canvas",
    "lienzo.refsAria": "Ticket reference views",
    "lienzo.loading": "Loading canvas…",
    "lienzo.errorLoad": "Could not load canvas.",
    "lienzo.notEligible": "This ticket does not have an accredited viewer origin.",
    "lienzo.pendingCapture": "Capture pending",
    "lienzo.missingCapture": "Capture unavailable or removed",
    "lienzo.invalidHash": "Could not verify the SHA-256 fingerprint for this capture",
    "lienzo.noLiveFallback": "EDT keeps the historical reference without substituting a live page.",
    "lienzo.shotAlt": "Saved capture of {page}",
    "lienzo.exploreElem": "Explore {name}",
    "lienzo.ticketsCount": "{count} tickets",
    "lienzo.freeTopPage": "Page with most tickets",
    "lienzo.freeEyebrow": "FREE PLAN",
    "lienzo.freeTitle": "One page from your project",
    "lienzo.freeDesc": "With the monthly plan you can explore each element, compare captures by date, and follow documented connections.",
    "lienzo.selectPage": "Linked page",
    "lienzo.selectDate": "Captures by date",
    "lienzo.savedShot": "Saved capture",
    "lienzo.before": "Before",
    "lienzo.after": "After",
    "lienzo.hashHint": "Verified fingerprint of the bytes in this capture.",
    "lienzo.layerUi": "Interface",
    "lienzo.layerLogic": "Logic",
    "lienzo.layerData": "Data",
    "lienzo.layerInteg": "Integration",
    "lienzo.kindObserved": "Observed",
    "lienzo.kindChange": "Change",
    "lienzo.kindHypothesis": "Hypothesis",
    "lienzo.kindRisk": "Risk",
    "lienzo.kindDefect": "Defect",
    "lienzo.statusActive": "Active",
    "lienzo.statusReplaced": "Replaced",
    "lienzo.statusPending": "Pending",
    "lienzo.verified": "Verified",
    "lienzo.hypothesis": "Hypothesis",
    "lienzo.noDescription": "No verified description",
    "lienzo.refsLabel": "Evidence",
    "lienzo.dataNode": "Non-visual node",
    "lienzo.noSelection": "Select an element to inspect its details.",
    "lienzo.archTitle": "Architecture map",
    "lienzo.noRelations": "No documented relations for this capture.",
    "lienzo.jumpPage": "View page {page} →",
    "lienzo.lblLayer": "Layer",
    "lienzo.lblKind": "Finding type"
  }
};
try {
 const resp=await fetch(new URL('./EDT-Studio.es-en.json?v=gk618m',import.meta.url),{cache:'no-cache',signal:AbortSignal.timeout(2500)});
 if(resp.ok){
  const catalog=await resp.json();
  const vars=str=>JSON.stringify(str.match(/\{\w+\}/g)?.sort()||[]);
  if(['es','en'].every(l=>Object.keys(dictionary[l]).every(k=>typeof catalog[l]?.[k]==='string'&&catalog[l][k].trim()&&vars(catalog[l][k])===vars(dictionary[l][k])))) dictionary=catalog;
 }
} catch { /* Usar el catálogo incluido en esta versión. */ }
// Textos explícitos. Los datos del proyecto no se buscan ni se sustituyen.
let lang='es';
try {if(localStorage.getItem('edt.language')==='en')lang='en'}catch{}
const readLabel=v=>typeof v==='function'?v():String(v);
const L=(key,args={})=>()=>dictionary[lang][key].replace(/\{(\w+)\}/g,(_,k)=>readLabel(args[k]));
function issue(e,fallback='error.generic'){
 const code=e?.code||e?.message;
 const known={'auth/invalid-email':'email','auth/weak-password':'password','auth/invalid-credential':'credentials','auth/invalid-login-credentials':'credentials','auth/wrong-password':'credentials','auth/user-not-found':'credentials','auth/email-already-in-use':'used','auth/too-many-requests':'busy','auth/network-request-failed':'offline','auth/popup-closed-by-user':'cancel','NO_AUTENTICADO':'session',401:'session',403:'denied',404:'missing',409:'conflict',429:'busy'};
 const key=(Object.hasOwn(known,code)&&known[code])||known[e?.status];
 return L(!navigator.onLine?'error.offline':key?'error.'+key:e instanceof SyntaxError&&fallback==='error.import'?'error.json':fallback);
}
const redraw=new WeakMap();
function bind(node,slot,label){
 let map=redraw.get(node);
 if(!map)redraw.set(node,map=new Map());
 const apply=()=>{const text=readLabel(label);if(slot==='text')node.textContent=text;else node.setAttribute(slot,text)};
 if(typeof label==='function')map.set(slot,apply);else map.delete(slot);
 apply();
}
function localizedText(label){
 const n=document.createTextNode('');
 bind(n,'text',label);
 return n;
}
function switchLang(){
 lang=lang==='es'?'en':'es';
 try{localStorage.setItem('edt.language',lang)}catch{}
 for(const input of document.querySelectorAll('#form-email input'))input.setCustomValidity('');
 document.documentElement.lang=lang;
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);
 let n;while((n=walker.nextNode()))redraw.get(n)?.forEach(fn=>fn());
 if(typeof syncKatu==='function')syncKatu();
}
function languageButton(){
 const b=document.createElement('button');b.className='lang-toggle';b.type='button';
 bind(b,'aria-label',L('language.switch'));bind(b,'title',L('language.switch'));
 bind(b,'text',()=>lang==='es'?'EN':'ES');b.addEventListener('click',switchLang);return b;
}
document.documentElement.lang=lang;
document.querySelectorAll('[data-msg]').forEach(n=>bind(n,'text',L(n.dataset.msg)));
document.querySelectorAll('[data-ph]').forEach(n=>{for(const attr of ['placeholder','aria-label'])bind(n,attr,L(n.dataset.ph))});
document.querySelectorAll('[data-label]').forEach(n=>bind(n,'aria-label',L(n.dataset.label)));
for(const sel of ['.brand','.topbar'])document.querySelector(sel).append(languageButton());
// Solo plantillas de alta reconocidas. No modificar los datos ni los campos libres.
function goalView(text){
 const match=/^Actividad: (Negocio|Crear web|Contenido|Organización|Otro)\nObjetivo: ([\s\S]*?)\nResultado verificable: ([\s\S]*)$/.exec(text||'');
 if(!match)return text;
 const category=['business','website','content','organization','other'][CATS.indexOf(match[1])];
 const result=match[3]==='por acordar con el propietario.'?L('auto.pending'):match[3];
 return ()=>[L('auto.activity')()+': '+L('category.'+category)(),L('auto.goal')()+': '+match[2],L('auto.result')()+': '+readLabel(result)].join('\n');
}
function diagnostic(t){
 return t?.id==='diagnostico'&&t.title==='Aclarar alcance y primer paso'&&typeof goalView(t.goal)==='function';
}
function taskTitle(t){return diagnostic(t)?L('auto.title'):t.title||t.id}
for(const input of document.querySelectorAll('#form-email input')){
 input.addEventListener('invalid',()=>{input.setCustomValidity('');input.setCustomValidity(L(input.validity.typeMismatch?'error.email':'auth.required')())});
 input.addEventListener('input',()=>input.setCustomValidity(''));
}

const $ = id => document.getElementById(id);
const EST = { pendiente: L('state.pending'), activo: L('state.active'), revision: L('state.review'), bloqueado: L('state.blocked'), aprobado: L('state.approved') };
const normSt = normState;
const CATS = ['Negocio', 'Crear web', 'Contenido', 'Organización', 'Otro'];
const localStore = createLocalStore({ fallbackStorage: localStorage });
const S = {
  user: null, localMode: false, view: 'inicio', projects: [], proj: null, tid: null, face: 'obj', projView: 'tree', projFilter: 'all', collapsedMods: {}, mapPage: 1, mapSearch: '', mapMode: (()=>{try{return localStorage.getItem('edt_map_mode')||'gamified'}catch{return 'gamified'}})(), platStation: '', bridgeLoading: false, bridgeError: '', bridgeFormOpen: false, refTab: 'list',
  agentMode: 'invite', liveDevice: 'mobile', livePreset: 'android', liveFull: false, katuOn: (()=>{try{return localStorage.getItem('edt_katu')!=='off'}catch{return true}})(), invites: [], lastCode: '', selExec: '', selTask: '',
  grants: [], execCtx: null, execTask: '', lease: null, regMode: false, invitesLoaded: false, liveUrl: '/pos', editMode: false, refs: [], liveSlot: '', liveHtml: '', liveMeta: null, liveSession: '', liveFrame: null, pendingLocate: null,
  theme: (()=>{try{return localStorage.getItem('edt_theme')}catch{}})() || 'dark'
};

document.documentElement.dataset.theme = S.theme;
const lienzoStore = createLienzoStore();
let toastTimer;
function toast(msg) {
  const t = $('toast'); bind(t,'text',msg); t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2800);
}
function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (typeof v === 'function' && ['title','placeholder','aria-label'].includes(k)) { bind(n,k,v); if(k==='placeholder')bind(n,'aria-label',v); }
    else if (k === 'cls') n.className = v;
    else if (k === 'on') for (const [ev, fn] of Object.entries(v)) n.addEventListener(ev, fn);
    else if (k.startsWith('data-') || k.startsWith('aria-')) n.setAttribute(k, String(v));
    else n[k] = v;
  }
  for (const c of kids.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : localizedText(c));
  return n;
}

let activeRecStop = null;
function micButton(targetEl) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const labelNode = el('span', {}, L('voice.start'));
  const btn = el('button', { cls: 'btn ghost sm mic-btn', type: 'button' },
    svgIcon(['M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z', 'M19 10v2a7 7 0 0 1-14 0v-2', 'M12 19v3', 'M8 22h8']),
    labelNode
  );
  let rec = null;
  let wantRec = false;
  let baseText = '';

  const stopRec = () => {
    wantRec = false;
    if (rec) { try { rec.onend = null; rec.stop(); } catch {} rec = null; }
    if (activeRecStop === stopRec) activeRecStop = null;
    btn.classList.remove('is-rec');
    labelNode.replaceChildren(localizedText(L('voice.start')));
  };

  const startCycle = () => {
    if (!wantRec) return;
    rec = new SR();
    rec.lang = lang === 'en' ? 'en-US' : 'es-CO';
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let finalText = '';
    rec.onresult = ev => {
      let interim = '';
      for (let i = 0; i < ev.results.length; i++) {
        const chunk = (ev.results[i][0]?.transcript || '').trim();
        if (!chunk) continue;
        if (ev.results[i].isFinal) finalText += (finalText ? ' ' : '') + chunk;
        else interim += (interim ? ' ' : '') + chunk;
      }
      const combined = [baseText, finalText, interim].filter(Boolean).join(' ').trim();
      targetEl.value = combined;
      targetEl.dispatchEvent(new Event('input'));
    };
    rec.onerror = ev => {
      const err = ev?.error || '';
      if (err === 'aborted') return;
      if (err === 'not-allowed' || err === 'service-not-allowed') toast(L('voice.errPerm'));
      else if (err === 'network') toast(L('voice.errNet'));
      else if (err === 'no-speech') toast(L('voice.errNoSpeech'));
      else toast(L('voice.errGeneric'));
      stopRec();
    };
    rec.onend = () => {
      baseText = targetEl.value.trim();
      if (wantRec) setTimeout(startCycle, 160);
      else stopRec();
    };
    try { rec.start(); } catch { toast(L('voice.errGeneric')); stopRec(); }
  };

  btn.addEventListener('click', () => {
    if (!SR) return toast(L('voice.unsupported'));
    if (wantRec) return stopRec();
    if (activeRecStop) activeRecStop();
    activeRecStop = stopRec;
    wantRec = true;
    baseText = targetEl.value.trim();
    btn.classList.add('is-rec');
    labelNode.replaceChildren(localizedText(L('voice.stop')));
    toast(L('voice.listening'));
    startCycle();
  });
  return btn;
}

function openModal(title, bodyNode, opts = {}) {
  const root = $('modal-root');
  const opener = opts.opener || document.activeElement;
  const canDismiss = opts.dismissible !== false;
  let closed = false;
  const onKey = e => { if (canDismiss && e.key === 'Escape') close(); };
  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey);
    root.hidden = true;
    root.replaceChildren();
    if (opener && typeof opener.focus === 'function' && opener.isConnected !== false) {
      try { opener.focus(); } catch {}
    }
  };
  const closeBtn = canDismiss ? el('button', { cls: 'btn sm ghost', type: 'button', on: { click: close } }, L('common.close')) : false;
  const sheet = el('div', { cls: 'modal-sheet stack', role: 'dialog', 'aria-modal': 'true' },
    el('div', { cls: 'row-between' }, el('h2', { style: 'margin:0' }, title), closeBtn),
    bodyNode
  );
  root.onclick = e => { if (canDismiss && e.target === root) close(); };
  document.addEventListener('keydown', onKey);
  root.replaceChildren(sheet);
  root.hidden = false;
  try { if (closeBtn) closeBtn.focus(); } catch {}
  return close;
}
async function buildDeliveryV2(html, verNum) {
  const clean = html.trim();
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clean));
  const sha256 = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  const ids = [...new Set([...clean.matchAll(/data-edt-id=["']([A-Za-z0-9][A-Za-z0-9._-]{0,79})["']/g)].map(m => m[1]))].slice(0, 40);
  const v = Math.max(1, parseInt(verNum, 10) || 1);
  return {
    schemaVersion: 2,
    artifact: { type: 'webapp', version: v, baseVersion: v - 1, sha256, previewId: 'PREVIEW-' + String(v).padStart(3, '0'), bundleHtml: clean },
    changes: ids.map(cid => ({ componentId: cid, route: '/', selector: '[data-edt-id="' + cid + '"]', action: v === 1 ? 'created' : 'modified', summary: 'Entrega V' + v })),
    evidence: { testsPassed: 1, testsFailed: 0 }
  };
}
const spaceId = () => S.proj?.project?.spaceId || S.proj?.project?.id || '';


function buildAgentMailboxPrompt(proj) {
  const pid = proj?.project?.spaceId || proj?.project?.id || '';
  const pname = proj?.project?.name || pid;
  const mb = proj?.project?.mailbox || {};
  const cad = mb.cadence || { activeSec: 90, idleMin: 15, sleepHours: 2 };
  return [
    'EDT-BRIDGE/1 · Configuración y operación de buzón compartido',
    'Proyecto: ' + pname + ' (ID: ' + pid + ')',
    'Almacén / carpeta: ' + (mb.folderName || 'GEOKATU_Buzon_Gemini'),
    'Cadencia adaptativa: activo ' + cad.activeSec + 's · reposo ' + cad.idleMin + 'm · pausa ' + cad.sleepHours + 'h',
    'Reglas: usar firma HMAC-SHA256 + timestamp + nonce en cabecera, nunca incrustar secretos en el frontend, y registrar avances/bloqueos en la bitácora del proyecto.'
  ].join('\n');
}



function fmtLeft12h(expiresAtMs) {
  const ms = Math.max(0, Number(expiresAtMs || 0) - Date.now());
  const mins = Math.ceil(ms / 60000);
  const h = Math.floor(mins / 60), m = mins % 60;
  return h > 0 ? h + 'h ' + m + 'm' : m + 'm';
}

async function modalCambio12h(meta, opener = null) {
  try {
    const r = await syncApi({ action: 'leerCambio12hEdt', projectId: spaceId(), changeId: meta.id });
    if (r.expired || !r.change) {
      toast(L('ch12.expired'));
      await abrirProyecto(S.proj.project.id, true);
      return;
    }
    const c = r.change;
    const curT = (S.proj?.tickets || []).find(t => t.id === c.ticketId) || {};
    const fieldName = k => {
      const map = { goal: 'ch12.fieldGoal', state: 'ch12.fieldState', proof: 'ch12.fieldProof', notes: 'ch12.fieldNotes', title: 'ch12.fieldTitle' };
      return map[k] ? L(map[k]) : k;
    };
    const stateLabel = k => (EST[k] ? EST[k]() : k);
    const prevStateRaw = c.prev?.state ?? c.prev?.estado;
    const nextStateRaw = curT.state ?? curT.estado;
    const tr = formatStateTransition(prevStateRaw, nextStateRaw, normSt, stateLabel);

    const renderLinesBox = (lines, side) => el('div', { cls: 'ch12-code ' + side },
      ...lines.map(ln => el('div', { cls: 'ch12-line is-' + ln.kind }, ln.text || ' '))
    );

    const items = Object.entries(c.prev || {})
      .filter(([k]) => !(tr && (k === 'state' || k === 'estado')))
      .map(([k, v]) => {
        const beforeVal = (k === 'state' || k === 'estado') ? stateLabel(normSt(v)) : v;
        const afterVal = (k === 'state' || k === 'estado') ? stateLabel(normSt(curT[k])) : curT[k];
        const diff = computeLineDiff(beforeVal, afterVal);
        return el('div', { cls: 'ev-item stack ch12-field' },
          el('strong', {}, fieldName(k)),
          el('div', { cls: 'ch12-cols' },
            el('div', { cls: 'ch12-pane' },
              el('small', { cls: 'ch12-pane-lbl' }, L('ch12.before')),
              renderLinesBox(diff.beforeLines, 'is-before')
            ),
            el('div', { cls: 'ch12-pane' },
              el('small', { cls: 'ch12-pane-lbl' }, L('ch12.after')),
              renderLinesBox(diff.afterLines, 'is-after')
            )
          )
        );
      });

    const confirmBox = el('div', { cls: 'ev-item stack', hidden: true });
    let close = () => {};
    const execRestore = async btn => {
      btn.disabled = true;
      try {
        const rr = await syncApi({ action: 'restaurarCambio12hEdt', projectId: spaceId(), changeId: c.id });
        if (rr?.expired) {
          close();
          toast(L('ch12.expired'));
          await abrirProyecto(S.proj.project.id, true);
          return;
        }
        close();
        toast(L('ch12.restored'));
        await abrirProyecto(S.proj.project.id, true);
      } catch (e) {
        toast(issue(e));
        btn.disabled = false;
      }
    };
    const confirmGo = el('button', { cls: 'btn primary full', type: 'button', on: { click: () => execRestore(confirmGo) } }, L('ch12.confirmRestoreBtn'));
    const confirmCancel = el('button', { cls: 'btn ghost full', type: 'button', on: { click: () => { confirmBox.hidden = true; restoreBtn.hidden = false; restoreBtn.focus(); } } }, L('drive.cancel'));
    confirmBox.append(
      el('p', { style: 'margin:0' }, L('ch12.confirmRestore', { id: c.ticketId })),
      el('div', { cls: 'row-gap' }, confirmGo, confirmCancel)
    );

    const restoreBtn = el('button', { cls: 'btn ghost full', type: 'button', on: { click: () => {
      restoreBtn.hidden = true;
      confirmBox.hidden = false;
      confirmGo.focus();
    } } }, L('ch12.restore'));

    const headerCard = el('div', { cls: 'ch12-meta-card stack' },
      el('div', { cls: 'row-between' },
        el('strong', {}, c.ticketId),
        el('span', { cls: 'pill', 'data-s': 'revision' }, fmtLeft12h(c.expiresAtMs))
      ),
      el('small', { cls: 'muted' }, L('ch12.meta', { author: c.author, date: (c.editedAt || '').slice(0, 16).replace('T', ' '), left: fmtLeft12h(c.expiresAtMs) }))
    );

    const stateCard = tr ? el('div', { cls: 'ev-item ch12-state-row' },
      el('small', { cls: 'muted' }, L('ch12.stateChange')),
      el('div', { cls: 'row-gap' },
        el('span', { cls: 'pill', 'data-s': tr.fromKey }, tr.fromLabel),
        el('span', { cls: 'ch12-arrow', 'aria-hidden': 'true' }, '→'),
        el('span', { cls: 'pill', 'data-s': tr.toKey }, tr.toLabel)
      )
    ) : false;

    close = openModal(L('ch12.title', { id: c.ticketId }), el('div', { cls: 'stack' },
      headerCard,
      stateCard,
      ...items,
      restoreBtn,
      confirmBox
    ), { opener });
  } catch (e) { toast(issue(e)); }
}

function renderCambio12hBanner(cur) {
  const meta = S.proj?.changes12h?.[cur.id];
  if (!meta || Number(meta.expiresAtMs || 0) <= Date.now()) return false;
  const viewBtn = el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => modalCambio12h(meta, viewBtn) } }, L('ch12.viewBtn'));
  return el('div', { cls: 'ev-item stack' },
    el('small', {}, L('ch12.banner', { author: meta.author, fields: (meta.fields || []).join(', '), left: fmtLeft12h(meta.expiresAtMs) })),
    el('div', { cls: 'row-gap' }, viewBtn)
  );
}

function modalCabinaSegura() {
  const statusBox = el('div', { cls: 'stack' }, el('small', { cls: 'muted' }, L('auth.loading')));
  const urlIn = el('input', { type: 'password', autocomplete: 'off', placeholder: L('vault.scriptUrl') });
  const secIn = el('input', { type: 'password', autocomplete: 'off', placeholder: L('vault.scriptSecret') });
  const patIn = el('input', { type: 'password', autocomplete: 'off', placeholder: L('vault.githubPat') });
  const repoIn = el('input', { type: 'text', placeholder: L('vault.githubRepo') });
  const wfIn = el('input', { type: 'text', placeholder: L('vault.githubWf') });
  const refIn = el('input', { type: 'text', value: 'edt-vivo', placeholder: L('deploy.ref') });
  let preflightDoneRef = '';

  const paintStatus = v => {
    repoIn.value = v.githubRepo || 'qrpido/qrpido';
    wfIn.value = v.githubWorkflow || 'deploy-hosting.yml';
    const row = (lblKey, info) => el('div', { cls: 'ev-item row-between' },
      el('strong', {}, L(lblKey)),
      el('span', { cls: 'pill', 'data-s': info?.configured ? 'aprobado' : 'pendiente' },
        info?.configured ? L('vault.statusOn', { hint: info.hint || '****' }) : L('vault.statusOff'))
    );
    statusBox.replaceChildren(
      row('vault.scriptUrl', v.appsScriptUrl),
      row('vault.scriptSecret', v.appsScriptSecret),
      row('vault.githubPat', v.githubPat)
    );
  };

  const loadVault = async () => {
    try {
      const r = await syncApi({ action: 'estadoBovedaEdt' });
      paintStatus(r.vault || {});
    } catch (e) { statusBox.replaceChildren(el('p', { cls: 'status-msg' }, issue(e))); }
  };
  void loadVault();

  const saveBtn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    saveBtn.disabled = true;
    try {
      const r = await syncApi({
        action: 'configurarBovedaEdt',
        appsScriptUrl: urlIn.value.trim() || undefined,
        appsScriptSecret: secIn.value.trim() || undefined,
        githubPat: patIn.value.trim() || undefined,
        githubRepo: repoIn.value.trim() || undefined,
        githubWorkflow: wfIn.value.trim() || undefined
      });
      urlIn.value = secIn.value = patIn.value = '';
      paintStatus(r.vault || {});
      toast(L('vault.saved'));
    } catch (e) { toast(issue(e)); }
    saveBtn.disabled = false;
  } } }, L('vault.save'));

  const revokeBtn = el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => {
    try {
      const r = await syncApi({ action: 'configurarBovedaEdt', clear: ['appsScriptUrl', 'appsScriptSecret', 'githubPat'] });
      paintStatus(r.vault || {});
      toast(L('vault.revoked'));
    } catch (e) { toast(issue(e)); }
  } } }, L('vault.revoke'));

  const curTicket = S.proj?.tickets?.find(t => t.id === S.tid) || S.proj?.tickets?.[0] || null;
  const deployBtn = el('button', { cls: 'btn primary sm', type: 'button', disabled: true, on: { click: async () => {
    if (!curTicket) return toast(L('task.noProject'));
    const ref = refIn.value.trim() || 'edt-vivo';
    if (preflightDoneRef !== ref) return toast(L('vault.needPreflight'));
    deployBtn.disabled = true;
    try {
      await syncApi({ action: 'desplegarVivoEdt', projectId: spaceId(), ticketId: curTicket.id, ref, soloValidar: false, confirmarProduccion: true });
      toast(L('deploy.started', { ref }));
      await abrirProyecto(S.proj.project.id, true);
    } catch (e) { toast(issue(e, 'error.deploy')); deployBtn.disabled = false; }
  } } }, L('vault.deployBtn'));

  const preflightBtn = el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => {
    if (!curTicket) return toast(L('task.noProject'));
    const ref = refIn.value.trim() || 'edt-vivo';
    preflightBtn.disabled = true;
    try {
      await syncApi({ action: 'desplegarVivoEdt', projectId: spaceId(), ticketId: curTicket.id, ref, soloValidar: true });
      preflightDoneRef = ref;
      deployBtn.disabled = false;
      toast(L('vault.preflightOk', { ref }));
    } catch (e) { toast(issue(e, 'error.deploy')); }
    preflightBtn.disabled = false;
  } } }, L('vault.preflightBtn'));

  const deployCard = curTicket ? el('div', { cls: 'ev-item stack' },
    el('strong', {}, L('vault.actions')),
    el('p', { cls: 'edt-hint' }, L('deploy.scope')),
    refIn,
    el('div', { cls: 'row-gap' },
      preflightBtn,
      deployBtn,
      el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => { close(); modalPublicarRama(curTicket); } } }, L('vault.branchBtn'))
    )
  ) : false;

  const close = openModal(L('vault.title'), el('div', { cls: 'stack' },
    el('p', { cls: 'muted', style: 'margin:0' }, L('vault.help')),
    statusBox,
    el('details', { cls: 'compact-details' },
      el('summary', {}, L('vault.save')),
      el('div', { cls: 'stack', style: 'margin-top:8px' }, urlIn, secIn, patIn, repoIn, wfIn, saveBtn, revokeBtn)
    ),
    deployCard
  ));
}

function renderMailboxCard(proj) {
  const mb = proj?.project?.mailbox || { provider: 'drive', folderName: 'GEOKATU_Buzon_Gemini', cadence: { activeSec: 90, idleMin: 15, sleepHours: 2 } };
  const cad = mb.cadence || { activeSec: 90, idleMin: 15, sleepHours: 2 };
  const actIn = el('input', { type: 'number', min: '15', max: '3600', value: String(cad.activeSec), placeholder: L('mb.activeSec') });
  const idleIn = el('input', { type: 'number', min: '1', max: '240', value: String(cad.idleMin), placeholder: L('mb.idleMin') });
  const sleepIn = el('input', { type: 'number', min: '1', max: '72', value: String(cad.sleepHours), placeholder: L('mb.sleepHours') });

  const syncText = mb.lastSyncAt
    ? (typeof mb.lastSyncAt === 'string' ? mb.lastSyncAt.slice(0, 16).replace('T', ' ') : new Date(mb.lastSyncAt).toISOString().slice(0, 16).replace('T', ' '))
    : L('mb.never')();

  // GK61-7E
  const msg61 = el('small', { cls: 'muted', role: 'status', 'aria-live': 'polite' });
  msg61.hidden = true;
  const syncBtn = el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => {
    if (syncBtn.disabled) return;
    const uid61 = S.user?.uid;
    const id61 = S.proj?.project?.id;
    const target61 = spaceId();
    if (!uid61 || !id61 || !target61) return;
    const active61 = () => syncBtn.isConnected && S.user?.uid === uid61 &&
      S.proj?.project?.id === id61 && spaceId() === target61;
    const info61 = key => {
      const label = L(key);
      msg61.textContent = typeof label === 'function' ? label() : label;
      msg61.hidden = false;
    };
    syncBtn.disabled = true;
    try {
      info61('mb.checking61');
      const r = await syncApi({ action: 'sincronizarBuzonEdt', projectId: target61 });
      if (!active61()) return;
      if (!r || r.ok !== true || r.projectId !== target61) {
        info61('mb.pending');
        return;
      }
      if (r.recovered === true || r.remoteError === 'RECIBO_RECUPERADO') {
        const valid61 = r.recovered === true && r.remoteDispatched === false &&
          r.remoteError === 'RECIBO_RECUPERADO';
        info61(valid61 ? 'mb.recovered61' : 'mb.pending');
        return;
      }
      if (r.remoteDispatched === true && !r.remoteError) {
        msg61.hidden = true;
        toast(L('mb.synced', {
          count: (r.plan?.tickets || []).length
        }));
      } else {
        const key = r.remoteError === 'BOVEDA_SIN_WEBHOOK'
          ? 'mb.setup'
          : r.remoteError === 'CONFLICTO_EDICION_DRIVE'
          ? 'mb.conflict' : 'mb.pending';
        if (r.remoteError === 'DRIVE_TIMEOUT' || r.remoteError === 'DRIVE_NO_DISPONIBLE') {
          info61('mb.timeout61');
          return;
        }
        if (r.remoteError === 'CAMBIOS_PENDIENTES') {
          info61('mb.changed61');
          return;
        }
        info61(key);
        toast(L(key));
        return;
      }
      if (active61()) await abrirProyecto(id61, true);
    } catch (e) {
      if (!active61()) return;
      const code61 = [e?.code, e?.message, e?.error, e].find(x =>
        ['EN_CURSO','RECIBO_NO_CONFIRMADO','ESCRITOR_INVALIDO'].includes(x));
      if (code61 === 'EN_CURSO') info61('mb.busy61');
      else if (code61 === 'RECIBO_NO_CONFIRMADO') info61('mb.unverified61');
      else if (code61 === 'ESCRITOR_INVALIDO') info61('mb.writer61');
      else {
        info61('mb.pending');
        toast(issue(e));
      }
    } finally {
      syncBtn.disabled = false;
    }
  } } }, L('mb.syncNow'));

  const saveCadBtn = el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => {
    saveCadBtn.disabled = true;
    const nextCad = {
      activeSec: Math.min(3600, Math.max(15, parseInt(actIn.value, 10) || 90)),
      idleMin: Math.min(240, Math.max(1, parseInt(idleIn.value, 10) || 15)),
      sleepHours: Math.min(72, Math.max(1, parseInt(sleepIn.value, 10) || 2))
    };
    try {
      await syncApi({ action: 'configurarBuzonEdt', projectId: spaceId(), folderName: mb.folderName || 'GEOKATU_Buzon_Gemini', cadence: nextCad });
      toast(L('mb.savedCadence'));
      await abrirProyecto(S.proj.project.id, true);
    } catch (e) { toast(issue(e)); saveCadBtn.disabled = false; }
  } } }, L('mb.saveCadence'));

  const copyAgentBtn = el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => {
    const txt = buildAgentMailboxPrompt(proj);
    navigator.clipboard.writeText(txt).then(() => toast(L('mb.copiedAgent'))).catch(() => toast(L('clipboard.error')));
  } } }, L('mb.copyAgent'));

  const guideBtn = el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => {
    toast(L('mb.guideMsg'));
    if (typeof katuCtl?.highlight === 'function') katuCtl.highlight('#katu-root');
  } } }, L('mb.guideKatu'));

  return el('div', { cls: 'card stack', style: 'margin-top:10px;margin-bottom:0' },
    el('strong', {}, L('mb.title')),
    el('small', { cls: 'muted' }, () => L('mb.folder', { folder: mb.folderName || 'GEOKATU_Buzon_Gemini', sync: mb.lastSyncAt ? syncText : L('mb.never')() })()),
    panelDrive61({
      lang,uid:S.user?.uid,currentUid:()=>S.user?.uid,api:syncApi,
      projectId:spaceId(),
      onRefresh:()=>S.proj?.project?.id && abrirProyecto(S.proj.project.id, true),
      permitido:()=>{
        const curMb=S.proj?.project?.mailbox||mb;
        return navigator.onLine!==false && Boolean(proj?.project?.id) && S.proj?.project?.id===proj.project.id &&
          (curMb.mode==null||curMb.mode==='conectado') && curMb.writer!=='local' &&
          !curMb.localOnly && !curMb.offlineOnly && (curMb.provider==='drive'||curMb.provider==='drive61');
      }
    }),
    msg61,
    el('div', { cls: 'row-gap' }, syncBtn, guideBtn, copyAgentBtn, el('button', { cls: 'btn ghost sm', type: 'button', on: { click: modalCabinaSegura } }, L('vault.open'))),
    el('small', { cls: 'muted' }, L('mb.cadenceTitle')),
    el('div', { cls: 'mb-cadence-grid' },
      el('div', { cls: 'field-wrap' }, el('span', { cls: 'field-lbl' }, L('mb.activeSec')), actIn),
      el('div', { cls: 'field-wrap' }, el('span', { cls: 'field-lbl' }, L('mb.idleMin')), idleIn),
      el('div', { cls: 'field-wrap' }, el('span', { cls: 'field-lbl' }, L('mb.sleepHours')), sleepIn)
    ),
    el('div', { cls: 'row-gap' }, saveCadBtn)
  );
}

function modalNuevoProyecto() {
  let cat = 'Negocio';
  const chips = el('div', { cls: 'chips' });
  const paintCats = () => chips.replaceChildren(...CATS.map(c =>
    el('button', { cls: 'chip', type: 'button', 'aria-pressed': c === cat, on: { click: () => { cat = c; paintCats(); } } }, L(['category.business','category.website','category.content','category.organization','category.other'][CATS.indexOf(c)]))
  ));
  paintCats();
  const goal = el('textarea', { placeholder: L('project.goal') });
  const succ = el('input', { type: 'text', placeholder: L('project.success') });
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    if (!goal.value.trim()) return toast(L('project.required'));
    btn.disabled = true;
    try {
      const r = S.localMode ? await localStore.createProject({ activity: cat, goal: goal.value.trim(), success: succ.value.trim() }) : await syncApi({ action: 'crearProyectoEdt', draft: { draftId: crypto.randomUUID(), activity: cat, goal: goal.value.trim(), success: succ.value.trim() } });
      close(); toast(L('project.created')); await cargarEntrada(r.projectId);
    } catch (e) { toast(issue(e,'error.generic')); btn.disabled = false; }
  } } }, L('project.create'));
  const close = openModal(L('project.new'), el('div', { cls: 'stack' }, el('h3', {}, L('project.type')), chips, goal, succ, btn));
}


async function exportarProyectoActual() {
  if (!S.proj) return;
  try {
    const plan = S.localMode ? await localStore.exportPlan(S.proj.project.id) : (await syncApi({ action: 'exportarProyectoEdt', projectId: spaceId() })).plan;
    const slug = String(plan.name || plan.projectId || 'proyecto').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'proyecto';
    const blob = new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = slug + '-edt1.json';
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(L('batch.exported', { count: (plan.tickets || []).length }));
  } catch (e) { toast(issue(e)); }
}

function modalImportarLote() {
  if (!S.proj) return;
  let onDuplicate = 'skip';
  let parsed = null;
  const existingIds = new Set((S.proj.tickets || []).map(t => t.id));
  const area = el('textarea', { placeholder: L('batch.paste'), style: 'min-height:130px;font-family:monospace;font-size:12px' });
  const fileInfo = el('small', {}, L('file.empty'));
  const fileIn = el('input', { hidden: true, type: 'file', accept: '.json,application/json', on: { change: async () => {
    if (fileIn.files[0]) {
      fileInfo.replaceChildren(fileIn.files[0].name);
      try { area.value = await fileIn.files[0].text(); paintPreview(); } catch (e) { toast(issue(e, 'error.import')); }
    }
  } } });
  const modeBox = el('div', { cls: 'seg two' });
  const previewBox = el('div', { cls: 'stack' });
  const confirmBtn = el('button', { cls: 'btn primary full', type: 'button', disabled: true, on: { click: async () => {
    if (!parsed || !parsed.valid) return;
    confirmBtn.disabled = true;
    try {
      let r;
      if (S.localMode) {
        let created = 0, updated = 0, skipped = 0;
        const map = new Map((S.proj.tickets || []).map(t => [t.id, t]));
        for (const x of parsed.tickets) {
          const tid = String(x.id).trim();
          if (map.has(tid)) {
            if (onDuplicate === 'update') { map.set(tid, { ...map.get(tid), ...x, id: tid }); updated++; }
            else skipped++;
          } else {
            map.set(tid, { state: 'pendiente', revision: 1, criteria: [], checks: [], deps: [], ...x, id: tid });
            created++;
          }
        }
        S.proj = { ...S.proj, tickets: [...map.values()] };
        await localStore.saveProject(S.proj);
        r = { created, updated, skipped };
      } else {
        r = await syncApi({ action: 'importarLoteEdt', projectId: spaceId(), tickets: parsed.tickets, onDuplicate });
      }
      close();
      toast(L('batch.done', { created: r.created, updated: r.updated, skipped: r.skipped }));
      await abrirProyecto(S.proj.project.id, true);
    } catch (e) { toast(issue(e, 'error.import')); confirmBtn.disabled = false; }
  } } }, L('batch.confirm', { count: 0 }));

  const paintMode = () => modeBox.replaceChildren(
    el('button', { type: 'button', 'aria-pressed': onDuplicate === 'skip', on: { click: () => { onDuplicate = 'skip'; paintMode(); } } }, L('batch.skip')),
    el('button', { type: 'button', 'aria-pressed': onDuplicate === 'update', on: { click: () => { onDuplicate = 'update'; paintMode(); } } }, L('batch.update'))
  );

  const paintPreview = () => {
    const raw = area.value.trim();
    if (!raw) {
      parsed = null; confirmBtn.disabled = true;
      bind(confirmBtn, 'text', L('batch.confirm', { count: 0 }));
      previewBox.replaceChildren(el('p', { cls: 'muted', style: 'margin:0' }, L('batch.previewEmpty')));
      return;
    }
    try {
      const data = JSON.parse(raw);
      const list = Array.isArray(data) ? data : (Array.isArray(data?.tickets) ? data.tickets : null);
      if (!list || !list.length || list.length > 100) throw new Error('BAD');
      const seen = new Set(), dupInFile = [], normalized = [];
      for (const x of list) {
        const id = String(x?.id || '').trim();
        const title = String(x?.title || '').trim();
        if (!id || !title) throw new Error('BAD');
        if (seen.has(id)) dupInFile.push(id);
        seen.add(id);
        normalized.push(x);
      }
      const fresh = normalized.filter(x => !existingIds.has(String(x.id).trim())).length;
      const dups = normalized.length - fresh;
      const allKnown = new Set([...existingIds, ...seen]);
      let missingDeps = 0;
      for (const x of normalized) {
        if (Array.isArray(x.deps)) for (const d of x.deps) if (d && !allKnown.has(String(d).trim())) missingDeps++;
      }
      parsed = { valid: dupInFile.length === 0, tickets: normalized };
      confirmBtn.disabled = !parsed.valid;
      bind(confirmBtn, 'text', L('batch.confirm', { count: normalized.length }));
      const nodes = [
        el('div', { cls: 'ev-item' }, el('strong', {}, L('batch.summary', { total: normalized.length, fresh, dups })))
      ];
      if (dupInFile.length) nodes.push(el('p', { cls: 'status-msg', style: 'margin:0' }, L('batch.dupInFile', { ids: dupInFile.join(', ') })));
      if (missingDeps) nodes.push(el('p', { cls: 'edt-hint' }, L('batch.missingDeps', { count: missingDeps })));
      for (const x of normalized.slice(0, 12)) {
        const isEx = existingIds.has(String(x.id).trim());
        nodes.push(el('div', { cls: 'ev-item row-between' },
          el('span', {}, String(x.id).trim() + ' · ' + String(x.title).trim().slice(0, 40)),
          el('span', { cls: 'pill', 'data-s': isEx ? 'revision' : 'aprobado' }, isEx ? L('batch.tagExisting') : L('batch.tagNew'))
        ));
      }
      if (normalized.length > 12) nodes.push(el('small', { cls: 'muted' }, L('batch.more', { count: normalized.length - 12 })));
      previewBox.replaceChildren(...nodes);
    } catch {
      parsed = null; confirmBtn.disabled = true;
      bind(confirmBtn, 'text', L('batch.confirm', { count: 0 }));
      previewBox.replaceChildren(el('p', { cls: 'status-msg', style: 'margin:0' }, L('batch.invalid')));
    }
  };

  area.addEventListener('input', paintPreview);
  paintMode(); paintPreview();
  const close = openModal(L('batch.title'), el('div', { cls: 'stack' },
    el('p', { cls: 'muted', style: 'margin:0' }, L('batch.help')),
    fileIn,
    el('div', { cls: 'row-gap' }, el('button', { type: 'button', cls: 'btn ghost sm', on: { click: () => fileIn.click() } }, L('file.choose')), fileInfo),
    area,
    modeBox,
    previewBox,
    confirmBtn
  ));
}

function modalImportarPlan() {
  const area = el('textarea', { placeholder: L('import.paste'), style: 'min-height:130px;font-family:monospace;font-size:13px' });
  const fileInfo=el('small',{},L('file.empty'));
  const fileIn = el('input', { hidden:true, type: 'file', accept: '.json,application/json', on: { change: async () => { if (fileIn.files[0]) {fileInfo.replaceChildren(fileIn.files[0].name);try{area.value=await fileIn.files[0].text()}catch(e){toast(issue(e,'error.import'))}} } } });
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    btn.disabled = true;
    try {
      const plan = JSON.parse(area.value);
      const r = S.localMode ? await localStore.importPlan(plan) : await syncApi({ action: 'importarPlanEdt', plan });
      close(); toast(L(r.count===1?'import.one':'import.done',{count:r.count})); await cargarEntrada(r.projectId);
    } catch (e) { toast(issue(e,'error.import')); btn.disabled = false; }
  } } }, L('import.confirm'));
  const localVaultBox = el('div', { cls: 'stack' });
  if (!S.localMode) {
    void localStore.listProjects().then(list => {
      if (!Array.isArray(list) || !list.length) return;
      localVaultBox.replaceChildren(
        el('small', { cls: 'muted' }, lang === 'en' ? 'Upload from Local Sovereign Vault:' : 'Subir proyecto desde Bóveda Local (offline):'),
        el('div', { cls: 'chips' }, ...list.slice(0, 8).map(p => el('button', {
          cls: 'chip', type: 'button',
          on: { click: async () => { try { const pl = await localStore.exportPlan(p.id); area.value = JSON.stringify(pl, null, 2); toast(lang === 'en' ? 'Local board loaded. Tap Import plan.' : 'Tablero local cargado. Pulsa Importar plan.'); } catch { toast(L('error.import')); } } }
        }, p.nombre || p.id)))
      );
    }).catch(() => {});
  }
  const close = openModal(L('import.title'), el('div', { cls: 'stack' }, el('p', { cls: 'muted' }, L('import.help')), localVaultBox, fileIn, el('button',{type:'button',cls:'btn ghost',on:{click:()=>fileIn.click()}},L('file.choose')),fileInfo, area, btn));
}
function modalNuevoTicket(preset = null) {
  if (!S.proj) return;
  const pre = preset && typeof preset === 'object' && !('target' in preset && 'type' in preset) ? preset : {};
  const mods = listModules(S.proj.tickets || []);
  const field = (lblKey, ctrl, extra = false) => el('div', { cls: 'field-wrap' }, el('label', { cls: 'field-lbl' }, L(lblKey)), ctrl, extra);
  const rawLinks = Array.isArray(pre.visualLinks) ? pre.visualLinks : (Array.isArray(pre.notes) ? pre.notes : []);
  const visualLinks = rawLinks.map(x => normalizeVisualLink(x, { path: S.liveUrl || location.pathname, view: S.view || '' })).filter(Boolean);
  const linkedRefs = [...new Set((Array.isArray(pre.refs) ? pre.refs : []).map(x => String(x || '').trim()).filter(Boolean))];
  const requestId = typeof crypto?.randomUUID === 'function' ? 'req_' + crypto.randomUUID().replace(/-/g, '') : 'req_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 10);
  const typeForm = createTicketTypeForm({ el, lang, initialType: pre.ticketType || 'general', initialMeta: pre.meta || {}, recentTypes: collectProjectTypes(S.proj?.tickets || []) });
  const idIn = el('input', { type: 'text', value: pre.id || '', placeholder: L('task.phCode') });
  const tit = el('input', { type: 'text', value: pre.title || '', placeholder: L('task.title') });
  const modIn = el('input', { type: 'text', value: pre.mission || '', placeholder: L('task.phMod') });
  const depsIn = el('input', { type: 'text', value: Array.isArray(pre.deps) ? pre.deps.join(', ') : '', placeholder: L('task.phDeps') });
  const goal = el('textarea', { value: pre.goal || '', placeholder: L('task.goal') });
  const crit = el('textarea', { value: Array.isArray(pre.criteria) ? pre.criteria.join('\n') : '', placeholder: L('task.criteria') });
  const modChips = mods.length
    ? el('div', { cls: 'chips', style: 'margin:2px 0 0' }, ...mods.slice(0, 10).map(m => el('button', { cls: 'chip', type: 'button', on: { click: () => { modIn.value = m; } } }, m)))
    : false;
  const firstLink = visualLinks[0] || null;
  const evForm = createEvidenceForm({
    el,
    preset: {
      route: firstLink?.path || S.liveUrl || location.pathname,
      view: firstLink?.view || S.view || '',
      version: S.proj?.versions?.publicada || 'v-edt-vivo-1',
      pieceRef: firstLink?.componentId || firstLink?.selector || '',
      scale: firstLink?.regionRect ? { x: firstLink.regionRect.scaleX || 1, y: firstLink.regionRect.scaleY || 1 } : { x: 1, y: 1 },
      regionRect: firstLink?.regionRect || null
    }
  });
  const mkChipSel = (opts, defVal, ariaLbl) => {
    let cur = defVal;
    const box = el('div', { cls: 'chips', role: 'group', 'aria-label': ariaLbl });
    const paint = () => {
      box.value = cur;
      box.replaceChildren(...opts.map(([val, lbl]) => el('button', {
        cls: 'chip', type: 'button', 'aria-pressed': String(cur === val),
        on: { click: () => { cur = val; paint(); } }
      }, lbl)));
    };
    paint();
    return box;
  };
  const layerSel = mkChipSel([
    ['interfaz', L('lienzo.layerUi')],
    ['logica', L('lienzo.layerLogic')],
    ['datos', L('lienzo.layerData')],
    ['integracion', L('lienzo.layerInteg')]
  ], 'interfaz', L('lienzo.lblLayer'));
  const kindSel = mkChipSel([
    ['observado', L('lienzo.kindObserved')],
    ['cambio', L('lienzo.kindChange')],
    ['hipotesis', L('lienzo.kindHypothesis')],
    ['riesgo', L('lienzo.kindRisk')],
    ['defecto', L('lienzo.kindDefect')]
  ], 'observado', L('lienzo.lblKind'));
  let cachedSelectionRefId = typeof pre.selectionRefId === 'string' ? pre.selectionRefId : '';
  const linkInfo = visualLinks.length || linkedRefs.length
    ? el('div', { cls: 'ev-item stack' },
        el('small', {}, `Vínculos atómicos: ${visualLinks.length} punto(s)${linkedRefs.length ? ` · ${linkedRefs.length} tarea(s): ${linkedRefs.join(', ')}` : ''}`),
        ...visualLinks.slice(0, 4).map(v => el('div', { cls: 'muted' }, `${v.selector}${v.path ? ' · ' + v.path : ''}`)),
        visualLinks.length ? el('div', { cls: 'lz-cls-row' },
          el('div', { cls: 'field-wrap' }, el('label', { cls: 'field-lbl' }, L('lienzo.lblLayer')), layerSel),
          el('div', { cls: 'field-wrap' }, el('label', { cls: 'field-lbl' }, L('lienzo.lblKind')), kindSel)
        ) : false
      )
    : false;
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    if (!tit.value.trim()) return toast(L('task.required'));
    btn.disabled = true;
    try {
      const criteria = crit.value.split('\n').map(x => x.trim()).filter(Boolean);
      const deps = depsIn.value.split(/[,\s]+/).map(x => x.trim()).filter(Boolean);
      const classifiedLinks = visualLinks.map(vl => ({
        ...vl,
        layer: layerSel.value || 'interfaz',
        kind: kindSel.value || 'observado'
      }));
      if (S.localMode) {
        const tv = typeForm.getValue();
        const tkId = idIn.value.trim() || ('LOC-' + Date.now().toString(36).toUpperCase().slice(-5));
        const ev = evForm.build();
        const newTk = {
          id: tkId, title: tit.value.trim(), goal: goal.value.trim(),
          mission: modIn.value.trim() || 'General', state: 'pendiente', revision: 1,
          criteria, checks: criteria.map(() => false), deps,
          ...(linkedRefs.length ? { refs: linkedRefs } : {}),
          ...(classifiedLinks.length ? { visualLinks: classifiedLinks } : {}),
          ...(ev ? { evidences: [ev] } : {}),
          ...(tv.ticketType !== 'general' ? { ticketType: tv.ticketType } : {}),
          ...(Object.keys(tv.meta).length ? { meta: tv.meta } : {})
        };
        S.proj = {
          ...S.proj,
          tickets: [...(S.proj.tickets || []), newTk],
          events: [{ at: new Date().toISOString(), actorLabel: S.user?.displayName || 'Local', ticketId: tkId, event: 'Tarea creada en local: ' + newTk.title }, ...(S.proj.events || [])]
        };
        await localStore.saveProject(S.proj);
        if (pre.clearManualRefs) S.refs = [];
        close(); S.tid = tkId; toast(L('task.created', { id: tkId })); render();
        return;
      }
      if (pre.fromVisor === true && firstLink && !cachedSelectionRefId) {
        const selRes = await syncApi({
          action: 'crearReferenciaSeleccionEdt',
          projectId: spaceId(),
          pageId: firstLink.path || S.liveUrl || '/',
          baseVersion: S.proj?.versions?.publicada || 'v-edt-vivo-1',
          selector: firstLink.selector,
          componentId: firstLink.componentId || '',
          frameChain: Array.isArray(firstLink.frameChain) ? firstLink.frameChain : [],
          layer: layerSel.value || 'interfaz',
          kind: kindSel.value || 'observado'
        });
        cachedSelectionRefId = selRes?.selectionRefId || '';
      }
      const r = await syncApi({
        action: 'crearTicketEdt',
        projectId: spaceId(),
        requestId,
        ...(cachedSelectionRefId ? { selectionRefId: cachedSelectionRefId } : {}),
        ticket: {
          id: idIn.value.trim() || undefined,
          title: tit.value.trim(),
          goal: goal.value.trim(),
          mission: modIn.value.trim() || 'General',
          criteria,
          deps,
          ...(linkedRefs.length ? { refs: linkedRefs } : {}),
          ...(classifiedLinks.length ? { visualLinks: classifiedLinks } : {}),
          ...(() => { const ev = evForm.build(); return ev ? { evidences: [ev] } : {}; })(),
          ...(() => { const tv = typeForm.getValue(); return { ...(tv.ticketType !== 'general' ? { ticketType: tv.ticketType } : {}), ...(Object.keys(tv.meta).length ? { meta: tv.meta } : {}) }; })()
        }
      });
      if (pre.clearManualRefs) S.refs = [];
      close(); S.tid = r.ticketId; toast(L('task.created', { id: r.ticketId })); await abrirProyecto(S.proj.project.id);
    } catch (e) {
      if (isNetworkOfflineError(e) && S.proj) {
        const tv = typeForm.getValue();
        const locTk = { id: idIn.value.trim() || ('LOC-' + Date.now().toString(36).toUpperCase().slice(-5)), title: tit.value.trim(), goal: goal.value.trim(), mission: modIn.value.trim() || 'General', criteria: crit.value.split('\n').map(x => x.trim()).filter(Boolean), deps: depsIn.value.split(/[,\s]+/).map(x => x.trim()).filter(Boolean), ...(tv.ticketType !== 'general' ? { ticketType: tv.ticketType } : {}), ...(Object.keys(tv.meta).length ? { meta: tv.meta } : {}) };
        const q = enqueueOfflineOp(localStorage, offlineUid(), S.proj.project.id, { kind: 'create_ticket', author: S.user?.displayName || S.user?.email || 'Local', ticket: locTk });
        applyLocalProjectUpdate(applyOpsToProject(S.proj, [q[q.length - 1]]));
        S.tid = locTk.id; close(); toast(lang === 'en' ? 'Created locally (offline)' : 'Creada en local (offline)'); return;
      }
      toast(issue(e, 'error.generic')); btn.disabled = false;
    }
  } } }, L('task.save'));
  const close = openModal(L('task.new'), el('div', { cls: 'stack' },
    linkInfo,
    typeForm.node,
    field('task.lblCode', idIn),
    field('task.lblTitle', tit),
    field('task.lblMod', modIn, modChips),
    field('task.lblDeps', depsIn),
    field('task.lblGoal', goal, el('div', { cls: 'row-gap' }, micButton(goal))),
    field('task.lblCriteria', crit),
    evForm.node,
    btn
  ));
}

function modalEditarFicha(cur) {
  if (!S.proj || !cur) return;
  const tf = createTicketTypeForm({ el, lang, initialType: cur.ticketType || 'general', initialMeta: cur.meta || {}, recentTypes: collectProjectTypes(S.proj.tickets || []) });
  const sv = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    sv.disabled = true;
    try { const { ticketType, meta } = tf.getValue(); const ok = await guardarTicket(cur.id, { ticketType, meta }, lang === 'en' ? 'Card saved' : 'Ficha guardada'); if (ok) close(); else sv.disabled = false; }
    catch (e) { toast(issue(e, 'error.generic')); sv.disabled = false; }
  } } }, L('task.save'));
  const close = openModal((lang === 'en' ? 'Domain card · ' : 'Ficha · ') + cur.id, el('div', { cls: 'stack' }, tf.node, sv));
}

function modalEditarEstructura(cur) {
  if (!S.proj || !cur) return;
  const tickets = S.proj.tickets || [];
  const mods = listModules(tickets);
  const modIn = el('input', { type: 'text', value: parseModulePath(cur.mission).join(' / '), placeholder: L('mod.label') });
  let selectedDeps = new Set((cur.deps || []).map(d => String(d || '').trim()).filter(d => d && d !== cur.id));
  const depBox = el('div', { cls: 'chips' });
  const paintDeps = () => {
    const others = tickets.filter(t => t.id !== cur.id);
    depBox.replaceChildren(...(others.length ? others.map(t => {
      const on = selectedDeps.has(t.id);
      return el('button', { cls: 'chip', type: 'button', 'aria-pressed': on, on: { click: () => {
        if (on) selectedDeps.delete(t.id); else selectedDeps.add(t.id);
        paintDeps();
      } } }, t.id + ' · ' + readLabel(taskTitle(t)).slice(0, 18));
    }) : [el('p', { cls: 'muted', style: 'margin:0' }, L('dep.none'))]));
  };
  paintDeps();
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    const deps = [...selectedDeps];
    if (detectCycle(tickets, cur.id, deps)) return toast(L('dep.cycleError'));
    btn.disabled = true;
    await guardarTicket(cur.id, { mission: modIn.value.trim() || 'General', deps }, L('mod.saved'));
    close();
  } } }, L('mod.save'));
  const close = openModal(L('mod.editTitle', { id: cur.id }), el('div', { cls: 'stack' },
    el('h3', {}, L('mod.current')),
    modIn,
    mods.length ? el('div', { cls: 'chips' }, ...mods.slice(0, 10).map(m => el('button', { cls: 'chip', type: 'button', on: { click: () => { modIn.value = m; } } }, m))) : false,
    el('h3', {}, L('dep.pick')),
    depBox,
    btn
  ));
}

function modalPublicarRama(cur) {
  if (!S.proj || !cur) return;
  const slug = String(cur.id || 'ticket').toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const fileIn = el('input', { type: 'text', placeholder: L('git.file') });
  const shaIn = el('input', { type: 'text', placeholder: L('git.hash') });
  const baseIn = el('input', { type: 'text', value: 'edt-vivo', placeholder: L('git.base') });
  const branchIn = el('input', { type: 'text', value: 'feat/' + slug, placeholder: L('git.target') });
  const msgIn = el('input', { type: 'text', value: cur.id + ': ' + (cur.title || L('git.delivery')()), placeholder: L('git.message') });
  const pathsIn = el('textarea', { value: (cur.files || []).join('\n'), placeholder: L('git.paths') });
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    const allowedPaths = pathsIn.value.split('\n').map(x => x.trim()).filter(Boolean);
    if (!fileIn.value.trim() || !shaIn.value.trim() || !branchIn.value.trim() || !allowedPaths.length) return toast(L('git.required'));
    btn.disabled = true;
    try {
      const r = await syncApi({ action: 'publicarRamaEdt', projectId: spaceId(), ticketId: cur.id, fileId: fileIn.value.trim(), expectedSha256: shaIn.value.trim(), baseBranch: baseIn.value.trim() || 'edt-vivo', targetBranch: branchIn.value.trim(), commitMessage: msgIn.value.trim() || (cur.id + ': entrega'), allowedPaths });
      close(); toast(L('git.done',{branch:r.branch,sha:r.sha.slice(0,7)})); await abrirProyecto(S.proj.project.id, true);
    } catch (e) { toast(issue(e,'error.git')); btn.disabled = false; }
  } } }, L('git.publish'));
  const close = openModal(L('git.title',{id:cur.id}), el('div', { cls: 'stack' }, el('p', { cls: 'muted', style: 'margin:0' }, L('git.rules')), fileIn, shaIn, baseIn, branchIn, msgIn, pathsIn, btn));
}
function modalDesplegarVivo(cur) {
  if (!S.proj || !cur) return;
  let soloValidar = true;
  const refIn = el('input', { type: 'text', value: 'edt-vivo', placeholder: L('deploy.ref') });
  const chips = el('div', { cls: 'chips' });
  const paint = () => chips.replaceChildren(
    el('button', { cls: 'chip', type: 'button', 'aria-pressed': soloValidar, on: { click: () => { soloValidar = true; paint(); } } }, L('deploy.check')),
    el('button', { cls: 'chip', type: 'button', 'aria-pressed': !soloValidar, on: { click: () => { soloValidar = false; paint(); } } }, L('deploy.live'))
  );
  paint();
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    btn.disabled = true;
    try {
      const r = await syncApi({ action: 'desplegarVivoEdt', projectId: spaceId(), ticketId: cur.id, ref: refIn.value.trim() || 'edt-vivo', soloValidar });
      close(); toast(L(r.soloValidar?'deploy.checkStarted':'deploy.started',{ref:r.ref})); await abrirProyecto(S.proj.project.id, true);
    } catch (e) { toast(issue(e,'error.deploy')); btn.disabled = false; }
  } } }, L('deploy.confirm'));
  const close = openModal(L('deploy.title',{id:cur.id}), el('div', { cls: 'stack' }, el('p', { cls: 'muted', style: 'margin:0' }, L('deploy.scope')), chips, refIn, btn));
}
const offlineUid = () => S.user?.uid || 'local';
function applyLocalProjectUpdate(nextProj) {
  if (!nextProj?.project?.id) return;
  S.proj = nextProj;
  if (S.localMode) void localStore.saveProject(nextProj);
  else saveLocalCache('project', nextProj, nextProj.project.id);
  render({ resetScroll: false });
}
async function sincronizarPendientesOffline(silent = false) {
  if (S.localMode) { if (!silent) toast(lang === 'en' ? '100% local mode: share via Export JSON or EDT-DELTA/1' : 'Modo 100 % local: comparte vía Exportar JSON o paquetes EDT-DELTA/1'); return; }
  if (!S.proj || navigator.onLine === false) return;
  const res = await flushOfflineQueue({ storage: localStorage, uid: offlineUid(), projectId: S.proj.project.id, spaceId: spaceId(), syncApi });
  if (res.synced > 0) { if (!silent) toast((lang === 'en' ? 'Synced offline changes: ' : 'Sincronizados offline: ') + res.synced); await abrirProyecto(S.proj.project.id, true); }
  else if (!silent && res.errors.length) toast(res.errors[0].error);
  else if (!silent) toast(lang === 'en' ? 'No pending offline changes' : 'Sin cambios offline pendientes');
}
function abrirModalDeltaOffline() {
  if (!S.proj) return;
  openOfflineDeltaModal({ el, openModal, toast, lang, project: S.proj, uid: offlineUid(), author: S.user?.displayName || S.user?.email || 'Propietario', storage: localStorage, onLocalProject: applyLocalProjectUpdate, onSyncNow: () => sincronizarPendientesOffline(false) });
}
function abrirModalP2p() {
  if (!S.proj) return;
  openP2pSyncModal({
    el, openModal, toast, lang, project: S.proj,
    sender: S.user?.displayName || S.user?.email || 'Local',
    onMerged: async res => {
      if (!S.localMode && Array.isArray(res.appliedOps) && res.appliedOps.length) {
        for (const op of res.appliedOps) enqueueOfflineOp(localStorage, offlineUid(), S.proj.project.id, op);
      }
      applyLocalProjectUpdate(res.project);
    }
  });
}
if (!window.__KATU_NEARBY_BOUND__) {
  window.__KATU_NEARBY_BOUND__ = true;
  bindNativeNearbyListener({
    onPacket: async (raw, peer) => {
      if (!S.proj) return toast((lang === 'en' ? 'Open a project to receive P2P packet from ' : 'Abre un proyecto para recibir paquete P2P de ') + peer);
      const res = await mergeP2pPacket(S.proj, raw);
      if (!res.ok) return toast((lang === 'en' ? 'P2P rejected: ' : 'P2P rechazado: ') + res.error);
      if (!S.localMode && Array.isArray(res.appliedOps) && res.appliedOps.length) {
        for (const op of res.appliedOps) enqueueOfflineOp(localStorage, offlineUid(), S.proj.project.id, op);
      }
      applyLocalProjectUpdate(res.project);
      toast((lang === 'en' ? 'Nearby P2P merged: +' : 'P2P Nearby conciliado: +') + res.created + ' / ~' + res.updated);
    }
  });
}
async function guardarTicket(tid, patch, msg = L('common.updated')) {
  if (S.localMode && S.proj) {
    const { comment, ...rest } = patch || {};
    const nextTks = (S.proj.tickets || []).map(t => t.id === tid ? { ...t, ...rest, revision: Number(t.revision || 1) + 1 } : t);
    const evText = comment || (patch?.state ? 'Estado · ' + patch.state : 'Tarea actualizada en local');
    const nextProj = {
      ...S.proj,
      tickets: nextTks,
      events: [{ at: new Date().toISOString(), actorLabel: S.user?.displayName || 'Local', ticketId: tid, event: evText }, ...(S.proj.events || [])]
    };
    S.proj = nextProj;
    await localStore.saveProject(nextProj);
    toast(msg);
    render({ resetScroll: false });
    return true;
  }
  const saveOff = () => {
    const cur = (S.proj?.tickets || []).find(t => t.id === tid);
    const q = enqueueOfflineOp(localStorage, offlineUid(), S.proj.project.id, { kind: 'update_ticket', ticketId: tid, baseRev: cur?.revision || 1, author: S.user?.displayName || S.user?.email || 'Local', patch });
    applyLocalProjectUpdate(applyOpsToProject(S.proj, [q[q.length - 1]]));
    toast(lang === 'en' ? 'Saved locally (offline)' : 'Guardado en local (offline)');
    return true;
  };
  if (navigator.onLine === false && S.proj) return saveOff();
  try {
    await syncApi({ action: 'actualizarTicketEdt', projectId: spaceId(), ticketId: tid, patch });
    toast(msg); await abrirProyecto(S.proj.project.id, true);
    return true;
  } catch (e) { if (isNetworkOfflineError(e) && S.proj) return saveOff(); toast(issue(e,'error.save')); return false; }
}

function renderInicio(vp) {
  const arrowIco = () => el('span', { cls: 'proj-card-arrow', 'aria-hidden': 'true' }, svgIcon(['M9 6l6 6-6 6']));
  const list = S.projects.length
    ? el('div', { cls: 'stack' }, ...S.projects.map(p =>
        el('button', { cls: 'btn proj-card', type: 'button', on: { click: () => abrirProyecto(p.id) } },
          el('span', { cls: 'proj-card-name' }, p.nombre || p.id),
          arrowIco()
        )
      ))
    : el('div', { cls: 'card' }, el('p', { cls: 'muted', style: 'margin:0' }, L('home.empty')));
  const platformCard = el('button', { cls: 'plat-map-card', type: 'button', on: { click: () => go('mapa') } },
    el('span', { cls: 'plat-map-ico', 'aria-hidden': 'true' }, svgIcon([
      'M6 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
      'M6 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
      'M18 10a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
      'M6 9v6',
      'M8 7l8 4',
      'M8 17l8-4'
    ])),
    el('span', { cls: 'plat-map-txt' },
      el('strong', {}, L('map.platformTitle')),
      el('small', {}, L('map.platformCardSub'))
    ),
    el('span', { cls: 'plat-map-arrow', 'aria-hidden': 'true' }, svgIcon(['M9 6l6 6-6 6']))
  );
  vp.replaceChildren(
    el('div', { cls: 'card stack' },
      el('p', { cls: 'eyebrow' }, L('home.welcome')),
      el('h1', {}, L('home.ask')),
      el('div', { cls: 'home-actions' },
        el('button', { cls: 'btn primary', type: 'button', on: { click: modalNuevoProyecto } }, L('home.new')),
        el('button', { cls: 'btn ghost', type: 'button', on: { click: modalImportarPlan } }, L('home.import'))
      )
    ),
    el('h3', { style: 'margin:12px 4px 8px' }, L('home.projects', { count: S.projects.length })),
    list,
    platformCard
  );
}

function renderProyecto(vp) {
  if (!S.proj) {
    vp.classList.remove('is-proj-zero');
    vp.replaceChildren(el('div', { cls: 'card stack' }, el('h2', {}, L('task.noProject')), el('p', { cls: 'muted' }, L('task.openFirst')), el('button', { cls: 'btn primary', type: 'button', on: { click: () => go('inicio') } }, L('task.home'))));
    return;
  }
  vp.classList.add('is-proj-zero');
  const { project, tickets, events } = S.proj;
  const depMap = computeDependencyStatus(tickets);
  const done = tickets.filter(t => normSt(t.state) === 'aprobado').length;
  const availCount = tickets.filter(t => depMap.get(t.id)?.isAvailable).length;
  const blockedCount = tickets.filter(t => {
    const info = depMap.get(t.id);
    return info?.isDepBlocked || normSt(t.state) === 'bloqueado';
  }).length;
  const pct = tickets.length ? Math.round((done / tickets.length) * 100) : 0;

  const filtered = tickets.filter(t => {
    const info = depMap.get(t.id);
    if (S.projFilter === 'available') return !!info?.isAvailable;
    if (S.projFilter === 'blocked') return !!(info?.isDepBlocked || normSt(t.state) === 'bloqueado');
    if (S.projFilter === 'approved') return normSt(t.state) === 'aprobado';
    return true;
  });

  if (!tickets.some(t => t.id === S.tid)) S.tid = filtered[0]?.id || tickets[0]?.id || null;
  const cur = tickets.find(t => t.id === S.tid);
  const curDep = cur ? depMap.get(cur.id) : null;

  const jumpToTicket = id => {
    if (!tickets.some(t => t.id === id)) return;
    S.tid = id;
    if (!filtered.some(t => t.id === id)) S.projFilter = 'all';
    render();
  };

  const readinessPill = info => {
    if (!info) return false;
    if (info.isAvailable) return el('span', { cls: 'pill pill-ready' }, L('dep.available'));
    if (info.isDepBlocked) return el('span', { cls: 'pill pill-depblock' }, L('dep.blockedCount', { count: info.unmetDeps.length }));
    return false;
  };

  const openBuzonModal = () => {
    openModal(L('mb.title'), el('div', { cls: 'stack' },
      renderCentroVisual({el,lang,proj:S.proj,online:navigator.onLine!==false,bridgeKeys:S.bridgeKeys||[],katuOn:S.katuOn!==false}),
      renderMailboxCard(S.proj)
    ));
  };

  const openGoalModal = () => {
    if (!project.goal) return;
    openModal(L('task.target'), el('div', { cls: 'stack' }, el('p', { cls: 'prose' }, () => readLabel(goalView(project.goal)))));
  };

  const projStrip = el('div', { cls: 'card proj-strip' },
    el('div', { cls: 'proj-strip-top' },
      el('strong', { cls: 'proj-strip-pct' }, done + '/' + tickets.length + ' (' + pct + '%)'),
      el('div', { cls: 'prog-bar proj-strip-bar' }, el('i', { style: 'width:' + pct + '%' })),
      el('span', { cls: 'muted proj-strip-id' }, project.id.slice(0, 12))
    ),
    el('div', { cls: 'h-scroll proj-strip-actions' },
      el('button', { cls: 'btn primary sm', type: 'button', 'data-proj-action': 'mailbox', on: { click: openBuzonModal } }, lang === 'en' ? 'Drive / Mailbox' : 'Drive / Buzón'),
      el('button', { cls: 'btn ghost sm', type: 'button', 'data-proj-action': 'export', on: { click: exportarProyectoActual } }, L('batch.export')),
      el('button', { cls: 'btn ghost sm', type: 'button', 'data-proj-action': 'import', on: { click: modalImportarLote } }, L('batch.open')),
      el('button', { cls: 'btn ghost sm', type: 'button', 'data-proj-action': 'offline-delta', on: { click: abrirModalDeltaOffline } }, 'Offline / Delta' + (readOfflineQueue(localStorage, offlineUid(), project.id).length ? ' (' + readOfflineQueue(localStorage, offlineUid(), project.id).length + ')' : '')),
      el('button', { cls: 'btn ghost sm', type: 'button', 'data-proj-action': 'p2p-sync', on: { click: abrirModalP2p } }, 'P2P / BT'),
      project.goal ? el('button', { cls: 'btn ghost sm', type: 'button', 'data-proj-action': 'goal', on: { click: openGoalModal } }, L('task.target')) : false
    )
  );

  const controlsBar = el('div', { cls: 'h-scroll proj-ctrl' },
    el('div', { cls: 'seg zt-seg-inline' },
      el('button', { type: 'button', 'aria-pressed': S.projView === 'rail', on: { click: () => { S.projView = 'rail'; render(); } } }, L('mod.viewRail')),
      el('button', { type: 'button', 'aria-pressed': S.projView === 'tree', on: { click: () => { S.projView = 'tree'; render(); } } }, L('mod.viewTree')),
      el('button', { type: 'button', 'aria-pressed': S.projView === 'map', on: { click: () => { S.projView = 'map'; render(); } } }, L('map.viewMap'))
    ),
    el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.projFilter === 'all', on: { click: () => { S.projFilter = 'all'; render(); } } }, L('mod.filterAll', { count: tickets.length })),
    el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.projFilter === 'available', on: { click: () => { S.projFilter = 'available'; render(); } } }, L('mod.filterAvail', { count: availCount })),
    el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.projFilter === 'blocked', on: { click: () => { S.projFilter = 'blocked'; render(); } } }, L('mod.filterBlocked', { count: blockedCount })),
    el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.projFilter === 'approved', on: { click: () => { S.projFilter = 'approved'; render(); } } }, L('mod.filterDone', { count: done }))
  );

  const buildRail = list => el('div', { cls: 'rail zt-rail' }, ...(list.length ? list.map(t => {
    const info = depMap.get(t.id);
    return el('button', { cls: 't-card', type: 'button', 'aria-pressed': t.id === S.tid, on: { click: () => { S.tid = t.id; render(); } } },
      el('div', { cls: 'row-between' }, el('span', { cls: 't-id' }, t.id), el('span', { cls: 'pill', 'data-s': normSt(t.state) }, EST[normSt(t.state)] || t.state)),
      el('span', { cls: 't-title' }, taskTitle(t)),
      el('div', { cls: 'row-gap zt-card-meta' }, readinessPill(info), el('small', { cls: 'muted' }, parseModulePath(t.mission).at(-1)))
    );
  }) : [el('p', { cls: 'muted', style: 'margin:4px 0' }, tickets.length ? L('mod.emptyFilter') : L('task.empty'))]));

  let navWidget;
  if (S.projView === 'tree') {
    const tree = buildModuleTree(filtered, depMap);
    const modList = [];
    const walk = nodes => {
      for (const n of nodes) {
        modList.push(n);
        if (n.children?.length) walk(n.children);
      }
    };
    walk(tree);
    if (S.projMod && !modList.some(m => m.path === S.projMod)) S.projMod = '';
    const modTickets = S.projMod
      ? filtered.filter(t => {
          const p = parseModulePath(t.mission).join(' / ');
          return p === S.projMod || p.startsWith(S.projMod + ' / ');
        })
      : filtered;
    const modStrip = el('div', { cls: 'h-scroll mod-strip' },
      el('button', { cls: 'chip', type: 'button', 'aria-pressed': !S.projMod, on: { click: () => { S.projMod = ''; render(); } } }, (lang === 'en' ? 'All modules' : 'Todos') + ' (' + filtered.length + ')'),
      ...modList.map(m => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.projMod === m.path, on: { click: () => { S.projMod = m.path; render(); } } }, m.name + ' · ' + m.stats.approved + '/' + m.stats.total))
    );
    navWidget = el('div', { cls: 'zt-nav-group' }, modStrip, buildRail(modTickets));
  } else if (S.projView === 'map') {
    navWidget = el('div', { cls: 'zt-map-wrap' }, renderProjectMap({
      el, L, project, tickets: filtered, allTickets: tickets, depMap,
      mode: S.mapMode, selectedId: S.tid, page: S.mapPage, search: S.mapSearch,
      onMode: m => { S.mapMode = m; try { localStorage.setItem('edt_map_mode', m); } catch {} render(); },
      onPage: p => { S.mapPage = p; render(); },
      onSearch: q => { S.mapSearch = q; S.mapPage = 1; render(); },
      onSelect: id => { S.tid = id; render(); }
    }));
  } else {
    navWidget = buildRail(filtered);
  }

  let stageNode = el('div', { cls: 'card zt-empty' }, el('p', { cls: 'muted', style: 'margin:0' }, tickets.length ? L('mod.emptyFilter') : L('task.empty')));
  if (cur) {
    const openFullTicket = () => {
      const evsAll = (events || []).filter(e => e.ticketId === cur.id || e.ticket === cur.id);
      openModal(cur.id + ' · ' + taskTitle(cur), el('div', { cls: 'stack' },
        el('h3', {}, L('task.target')),
        el('p', { cls: 'prose' }, goalView(cur.goal) || L('task.noGoal')),
        cur.criteria?.length ? el('div', { cls: 'stack' }, el('h3', {}, L('task.requirements')), ...cur.criteria.map((c, i) => el('div', { cls: 'ev-item' }, ((cur.checks || [])[i] ? '✓ ' : '• ') + c))) : false,
        cur.proof ? el('div', { cls: 'ev-item' }, el('small', {}, L('log.proof')), el('div', { cls: 'prose' }, cur.proof)) : false,
        cur.notes ? el('div', { cls: 'ev-item' }, el('small', {}, L('log.notes')), el('div', { cls: 'prose' }, cur.notes)) : false,
        evsAll.length ? el('div', { cls: 'stack' }, el('h3', {}, L('task.log')), ...evsAll.slice(0, 15).map(e => el('div', { cls: 'ev-item' }, el('small', {}, (e.actorLabel || L('common.system')()) + ' · ' + (e.at || '').slice(0, 16).replace('T', ' ')), e.event))) : false
      ));
    };

    const seg = el('div', { cls: 'seg zt-face-seg' }, ...[['obj', L('task.overview')], ['elem', L('task.assets')], ['bit', L('task.log')]].map(([k, l]) =>
      el('button', { type: 'button', 'aria-pressed': S.face === k, on: { click: () => { S.face = k; render(); } } }, l)
    ));

    const panes = [];
    if (S.face === 'obj') {
      const stChips = el('div', { cls: 'h-scroll zt-chips-row' }, ...Object.entries(EST).map(([k, l]) =>
        el('button', { cls: 'chip', type: 'button', 'aria-pressed': normSt(cur.state) === k, on: { click: () => k !== normSt(cur.state) && guardarTicket(cur.id, { state: k }, L('task.statusChanged', { state: l })) } }, l)
      ));
      const cks = (cur.criteria || []).map((txt, i) => {
        const cb = el('input', { type: 'checkbox', checked: !!(cur.checks || [])[i], on: { change: () => {
          const next = (cur.criteria || []).map((_, idx) => idx === i ? cb.checked : !!(cur.checks || [])[idx]);
          guardarTicket(cur.id, { checks: next }, L('task.checked'));
        } } });
        return el('label', { cls: 'check-row zt-check-card' }, cb, el('span', {}, diagnostic(cur) && txt === 'Acordar con el propietario cómo verificar el resultado.' ? L('auto.criteria') : txt));
      });
      const reviewBar = cur.deliveryState === 'recibida' && Number.isSafeInteger(cur.execRev)
        ? el('div', { cls: 'ev-item stack' },
            el('strong', {}, L('review.ready', { suffix: cur.lastDelivery?.artifact?.previewId ? ' · ' + cur.lastDelivery.artifact.previewId : '' })), el('p', { cls: 'edt-hint' }, L('review.warning')),
            el('div', { cls: 'row-gap' },
              el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => {
                try {
                  const checks = (cur.criteria?.length ? cur.criteria : ['OK']).map(() => true);
                  await agentRun({ op: 'aprobar', spaceId: spaceId(), ticketId: cur.id, execRev: cur.execRev, checks, requestId: crypto.randomUUID() });
                  toast(L('review.approved')); await abrirProyecto(S.proj.project.id, true);
                } catch (e) { toast(issue(e)); }
              } } }, L('review.approve')),
              el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => {
                const inp = el('textarea', { placeholder: L('review.what') });
                const okBtn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
                  if (!inp.value.trim()) return toast(L('review.required'));
                  okBtn.disabled = true;
                  try {
                    await agentRun({ op: 'pedirAjustes', spaceId: spaceId(), ticketId: cur.id, execRev: cur.execRev, notes: inp.value.trim(), requestId: crypto.randomUUID() });
                    close(); toast(L('review.requested')); await abrirProyecto(S.proj.project.id, true);
                  } catch (e) { toast(issue(e)); okBtn.disabled = false; }
                } } }, L('review.submit'));
                const close = openModal(L('review.title', { id: cur.id }), el('div', { cls: 'stack' }, inp, el('div', { cls: 'row-gap' }, micButton(inp)), okBtn));
              } } }, L('review.edit'))
            )
          )
        : false;

      const depBanner = curDep?.isDepBlocked
        ? el('div', { cls: 'dep-banner is-blocked' },
            el('strong', {}, L('dep.blockedMsg', { ids: curDep.unmetDeps.join(', ') })),
            el('div', { cls: 'h-scroll zt-chips-row' }, ...curDep.unmetDeps.map(d =>
              el('button', { cls: 'chip', type: 'button', on: { click: () => jumpToTicket(d) } },
                curDep.missingDeps.includes(d) ? () => d + ' (' + L('dep.missingTag')() + ')' : d
              )
            ))
          )
        : curDep?.isAvailable
          ? el('div', { cls: 'dep-banner is-ready' }, el('strong', {}, L('dep.readyMsg')))
          : false;

      const orgBox = el('div', { cls: 'ev-item zt-org-box' },
        el('div', { cls: 'org-hdr' },
          el('strong', {}, L('mod.current'), ': ' + parseModulePath(cur.mission).join(' / ')),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => modalEditarEstructura(cur) } }, L('mod.edit'))
        ),
        curDep?.deps?.length
          ? el('div', { cls: 'h-scroll zt-chips-row' }, ...curDep.deps.map(d => {
              const met = curDep.metDeps.includes(d);
              const miss = curDep.missingDeps.includes(d);
              return el('button', { cls: 'chip', type: 'button', on: { click: () => jumpToTicket(d) } }, (met ? '✓ ' : miss ? '! ' : '• ') + d);
            }))
          : el('small', { cls: 'muted' }, L('dep.none'))
      );

      panes.push(
        el('section', { cls: 'zt-pane' },
          el('div', { cls: 'zt-pane-head' }, el('h3', {}, L('task.state'), ' · 1/4'), el('small', { cls: 'muted' }, '↔')),
          ...(reviewBar ? [reviewBar] : []),
          ...(depBanner ? [depBanner] : []),
          stChips,
          orgBox
        ),
        el('section', { cls: 'zt-pane' },
          el('div', { cls: 'zt-pane-head' }, el('h3', {}, L('task.target'), ' · 2/4'), el('button', { cls: 'btn ghost sm', type: 'button', on: { click: openFullTicket } }, lang === 'en' ? 'Read all' : 'Ver todo')),
          el('p', { cls: 'prose zt-clamp' }, goalView(cur.goal) || L('task.noGoal'))
        ),
        el('section', { cls: 'zt-pane' },
          el('div', { cls: 'zt-pane-head' }, el('h3', {}, L('task.requirements'), ' · 3/4'), el('small', { cls: 'muted' }, String(cks.length))),
          el('div', { cls: 'h-scroll zt-h-cards' }, ...(cks.length ? cks : [el('p', { cls: 'muted' }, L('task.none'))]))
        ),
        renderMetaCards({ el, lang, ticket: cur, onEdit: modalEditarFicha })
      );
    } else if (S.face === 'elem') {
      const items = [...(cur.files || []), ...(cur.pieces || []), ...(cur.changes || []), ...(cur.receipts || []).map(r => r.title || r)];
      const openPointOnScreen = (link, evidence = null) => {
        const targetRoute = sanitizeInternalRoute(link?.path || evidence?.route || '/');
        if (!targetRoute) return toast('Ruta no permitida para reabrir en pantalla.');
        S.pendingLocate = { ticketId: cur.id, link, evidence, version: S.proj?.versions?.publicada || 'v-edt-vivo-1' };
        S.liveSlot = 'local';
        S.liveUrl = targetRoute;
        S.view = 'vivo';
        render();
      };
      const linkCards = (cur.visualLinks || []).map((vl, idx) => {
        const matchEv = (cur.evidences || []).find(ev => (ev.pieceRef && vl.componentId && ev.pieceRef.includes(vl.componentId)) || (ev.route && vl.path && ev.route === vl.path)) || (cur.evidences || [])[0] || null;
        return el('div', { cls: 'ev-item zt-h-card' },
          el('div', { cls: 'row-between' },
            el('small', {}, 'Punto ' + (idx + 1) + ' · ' + vl.selector),
            el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => openPointOnScreen(vl, matchEv) } }, 'Ver en pantalla')
          ),
          vl.note ? el('div', { cls: 'prose zt-clamp-sm' }, vl.note) : false
        );
      });
      const evCards = (cur.evidences || []).map(ev => {
        const audit = auditEvidenceResources(ev, cur.files || []);
        return el('div', { cls: 'ev-item zt-h-card' },
          el('small', {}, 'Evidencia ' + ev.id + ' · ' + (ev.route || '/')),
          el('div', { cls: 'prose zt-clamp-sm' }, el('strong', {}, 'Observado: '), ev.observed),
          !audit.ok ? el('small', { style: 'color:var(--warn,#f59e0b)' }, audit.message) : false
        );
      });
      const addIn = el('input', { type: 'text', placeholder: L('asset.placeholder') });
      const renderList = () => el('div', { cls: 'zt-elem-box' },
        el('div', { cls: 'row-gap' }, addIn, el('button', { cls: 'btn primary sm', type: 'button', on: { click: () => { if (addIn.value.trim()) guardarTicket(cur.id, { files: [...(cur.files || []), addIn.value.trim()] }, L('asset.added')); } } }, L('asset.add'))),
        el('div', { cls: 'h-scroll zt-h-cards' }, ...(items.length ? items.map(x => el('div', { cls: 'ev-item zt-h-card' }, typeof x === 'string' ? x : (x.title || x.name || ''))) : [el('p', { cls: 'muted' }, L('asset.empty'))]))
      );
      const renderVisual = () => el('div', { cls: 'h-scroll zt-h-cards' },
        ...(linkCards.length || evCards.length ? [...linkCards, ...evCards] : [el('p', { cls: 'muted' }, L('asset.empty'))])
      );
      panes.push(el('section', { cls: 'zt-pane' }, renderTicketReferences({
        el, L,
        ticket: cur,
        projectId: spaceId(),
        uid: S.user?.uid || '',
        refTab: S.refTab,
        onRefTab: t => { S.refTab = t; render(); },
        renderList,
        renderVisual,
        syncApi,
        lienzoStore,
        lienzoEnabled: LIENZO_ENABLED,
        toast
      })));
    } else {
      const txt = el('textarea', { cls: 'zt-txt', rows: '2', placeholder: L('log.placeholder') });
      const evs = (events || []).filter(e => e.ticketId === cur.id || e.ticket === cur.id);
      panes.push(
        el('section', { cls: 'zt-pane' },
          el('div', { cls: 'zt-pane-head' }, el('h3', {}, L('log.comment'), ' · 1/3'), el('small', { cls: 'muted' }, '↔')),
          txt,
          el('div', { cls: 'h-scroll proj-strip-actions' },
            el('button', { cls: 'btn primary sm', type: 'button', on: { click: () => txt.value.trim() && guardarTicket(cur.id, { comment: txt.value.trim() }, L('log.saved')) } }, L('log.comment')),
            el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => txt.value.trim() && guardarTicket(cur.id, { proof: txt.value.trim(), comment: 'Evidencia registrada' }, L('log.proofSaved')) } }, L('log.saveProof')),
            micButton(txt)
          ),
          renderCambio12hBanner(cur)
        ),
        el('section', { cls: 'zt-pane' },
          el('div', { cls: 'zt-pane-head' }, el('h3', {}, L('log.proof'), ' · 2/3'), el('button', { cls: 'btn ghost sm', type: 'button', on: { click: openFullTicket } }, lang === 'en' ? 'Read all' : 'Ver todo')),
          cur.proof ? el('div', { cls: 'ev-item' }, el('small', {}, L('log.proof')), el('div', { cls: 'prose zt-clamp-sm' }, cur.proof)) : el('p', { cls: 'muted' }, L('task.none')),
          cur.notes ? el('div', { cls: 'ev-item' }, el('small', {}, L('log.notes')), el('div', { cls: 'prose zt-clamp-sm' }, cur.notes)) : false
        ),
        el('section', { cls: 'zt-pane' },
          el('div', { cls: 'zt-pane-head' }, el('h3', {}, L('task.log'), ' · 3/3'), el('small', { cls: 'muted' }, String(evs.length))),
          el('div', { cls: 'h-scroll zt-h-cards' }, ...(evs.length ? evs.map(e => el('div', { cls: 'ev-item zt-h-card' }, el('small', {}, () => (e.actorLabel || L('common.system')()) + ' · ' + (e.at || '').slice(0, 16).replace('T', ' ')), e.event)) : [el('p', { cls: 'muted' }, L('task.none'))]))
        )
      );
    }

    stageNode = el('article', { cls: 'card zt-stage', id: 'edt-active-ticket' },
      el('div', { cls: 'zt-ticket-hdr' },
        el('h2', { cls: 'zt-ticket-title' }, cur.id + ' · ', taskTitle(cur)),
        el('div', { cls: 'row-gap zt-ticket-pills' },
          el('span', { cls: 'pill', 'data-s': normSt(cur.state) }, EST[normSt(cur.state)] || cur.state),
          el('button', { cls: 'btn ghost sm zt-expand-btn', type: 'button', on: { click: openFullTicket } }, lang === 'en' ? 'Expand' : 'Ampliar')
        )
      ),
      seg,
      el('div', { cls: 'zt-deck' }, ...panes)
    );
  }

  vp.replaceChildren(projStrip, controlsBar, navWidget, stageNode);
}
function appsScriptTemplate(bridgeId) {
  return [
    "const PUENTE_URL = 'https://www.geokatu.com/edt-api/puente/orden';",
    "const BRIDGE_ID = '" + (bridgeId || 'PEGA_TU_BRIDGE_ID') + "';",
    "const CARPETA_RAIZ = 'GEOKATU_Buzon_Gemini';",
      "const CARPETA_RAIZ_ID = ''; // Opcional: ID de carpeta compartida (o propiedad EDT_CARPETA_RAIZ_ID)",
    "",
    "// GK61-7D",
    "function key61_(uid,projectId){",
    "  return 'EDT61_' + sha256Hex_(JSON.stringify([uid,projectId]));",
    "}",
    "function keep61_(data,raw){",
    "  if (!data.deliveryId || !data.uid) return;",
    "  PropertiesService.getScriptProperties().setProperty(key61_(data.uid,data.projectId),sha256Hex_(raw));",
    "}",
    "function mac61_(s,k){",
    "  return Utilities.computeHmacSha256Signature(s,k,Utilities.Charset.UTF_8).map(b=>('0'+(b&255).toString(16)).slice(-2)).join('');",
    "}",
    "function query61_(e){",
    "  const fail=()=>jsonOut_({ok:false,error:'RECIBO_NO_CONFIRMADO'});",
    "  try{",
    "    const p=PropertiesService.getScriptProperties();",
    "    const secret=p.getProperty('EDT_PUENTE_SECRET');",
    "    const raw=e.postData.contents;",
    "    if(!secret || secret.length<16 || !raw || raw.length>2048) return fail();",
    "    const q=JSON.parse(raw);",
    "    if(q.action!=='receipt61'||typeof q.uid!=='string'||!q.uid||typeof q.projectId!=='string'||!q.projectId) return fail();",
    "    if(!Number.isSafeInteger(q.at)||Math.abs(Date.now()-q.at)>90000||!/^[a-f0-9]{32}$/.test(q.nonce)) return fail();",
    "    const expected=mac61_('EDT61-Q:'+raw,secret);",
    "    const sig=String(e.parameter.sig||'');",
    "    if(sig.length!==64) return fail();",
    "    let diff=0;",
    "    for(let i=0;i<64;i++) diff|=sig.charCodeAt(i)^expected.charCodeAt(i);",
    "    if(diff) return fail();",
    "    const h=p.getProperty(key61_(q.uid,q.projectId));",
    "    if(!h||!/^[a-f0-9]{64}$/.test(h)) return fail();",
    "    return jsonOut_({ok:true,written:true,projectId:q.projectId,requestHash:h,proof:mac61_('EDT61-R:'+raw+':'+h,secret)});",
    "  }catch(err){return fail();}",
    "}",
    "// FIN GK61-7D",
    "function doPost(e) {",
    "  if(e && e.parameter && e.parameter.receipt61==='1') return query61_(e);",
    "  const raw = e?.postData?.contents || '';",
    "  const sig = String(e?.parameter?.sig || '');",
    "  const secret = (PropertiesService.getScriptProperties().getProperty('EDT_PUENTE_SECRET') || '').trim();",
    "  if (!secret || !sig || hmacHex_(raw, secret) !== sig) return jsonOut_({ ok: false, error: 'FIRMA_INVALIDA' });",
    "  try {",
    "    const data = JSON.parse(raw);",
    "    if (data?.plan?.projectId) {",
    "      const props = PropertiesService.getScriptProperties();",
    "      const salida = getOrCreateFolder_(getRootMailboxFolder_(), 'salida');",
    "      const recibos = getOrCreateFolder_(salida, 'recibos');",
    "      const txt = JSON.stringify(data.plan, null, 2);",
    "      const fname = 'tablero_' + data.plan.projectId + '.json';",
    "      const prevHash = props.getProperty('HASH_' + fname) || '';",
    "      const curIt = salida.getFilesByName(fname);",
    "      const curHash = curIt.hasNext() ? sha256Hex_(curIt.next().getBlob().getDataAsString('UTF-8')) : '';",
    "      if (curHash && prevHash && curHash !== prevHash) {",
    "        upsertJson_(recibos, 'conflicto_dopost_' + fname, JSON.stringify({ conflict: true, source: 'doPost', file: fname, at: new Date().toISOString() }, null, 2));",
    "        return jsonOut_({ ok: false, error: 'CONFLICTO_EDICION_DRIVE', conflict: true, file: fname });",
    "      }",
    "      if (data.action !== 'sync_mailbox' || data.projectId !== data.plan.projectId || data.plan.protocol !== 'EDT/1' || !Array.isArray(data.plan.tickets)) return jsonOut_({ok:false,error:'PLAN_INVALIDO'});",
    "      upsertJson_(salida, fname, txt);",
    "      const check = salida.getFilesByName(fname);",
    "      if (!check.hasNext()) return jsonOut_({ok:false,error:'ARCHIVO_NO_ENCONTRADO'});",
    "      const saved = check.next().getBlob().getDataAsString('UTF-8');",
    "      if (check.hasNext() || sha256Hex_(saved) !== sha256Hex_(txt)) return jsonOut_({ok:false,error:'ESCRITURA_NO_CONFIRMADA'});",
    "      props.setProperty('HASH_' + fname, sha256Hex_(saved));",
    "      keep61_(data,raw);",
    "      return jsonOut_({ok:true,written:true,projectId:data.projectId,requestHash:sha256Hex_(raw)});",
    "    }",
    "    return jsonOut_({ok:false,error:'PLAN_INVALIDO'});",
    "  } catch (err) { return jsonOut_({ ok: false, error: String(err) }); }",
    "}",
    "",
    "function procesarBuzonEdt() {",
    "  const props = PropertiesService.getScriptProperties();",
    "  const secret = (props.getProperty('EDT_PUENTE_SECRET') || '').trim();",
    "  if (!secret) throw new Error('Falta EDT_PUENTE_SECRET en Propiedades del Script');",
    "  const raiz = getRootMailboxFolder_();",
    "  const entrada = getOrCreateFolder_(raiz, 'entrada');",
    "  const salida = getOrCreateFolder_(raiz, 'salida');",
    "  const recibos = getOrCreateFolder_(salida, 'recibos');",
    "  const procesados = getOrCreateFolder_(raiz, 'procesados');",
    "  const conflicted = {};",
      "  // A) Órdenes explícitas en entrada/",
    "  const inFiles = entrada.getFiles();",
    "  while (inFiles.hasNext()) {",
    "    const f = inFiles.next();",
    "    if (!f.getName().endsWith('.json')) continue;",
    "    // GK-57-C3 · Entrega confirmada",
    "    try {",
    "      const raw = f.getBlob().getDataAsString('UTF-8');",
    "      let request;",
    "      try {",
    "        request = JSON.parse(raw);",
    "      } catch (invalidJson) {",
    "        upsertJson_(recibos, 'rechazo_' + f.getName(), JSON.stringify({ok:false,error:'JSON_INVALIDO',at:new Date().toISOString()}));",
    "        f.moveTo(getOrCreateFolder_(raiz, 'rechazados'));",
    "        continue;",
    "      }",
    "      const meta = {};",
    "      const text = sendSigned_(raw, secret, meta);",
    "      upsertJson_(recibos, f.getName(), text);",
    "      const parsed = JSON.parse(text);",
    "      if (meta.status < 200 || meta.status >= 300 || parsed.ok !== true) {",
    "        const permanent = [400,404,409,422].includes(meta.status) && parsed.ok === false;",
    "        if (permanent) {",
    "          upsertJson_(recibos, 'rechazo_' + f.getName(), JSON.stringify({ok:false,status:meta.status,error:parsed.error || 'ORDEN_RECHAZADA',at:new Date().toISOString()}));",
    "          f.moveTo(getOrCreateFolder_(raiz, 'rechazados'));",
    "        }",
    "        continue;",
    "      }",
    "      if (!request || !request.orderId || parsed.orderId !== request.orderId) {",
    "        throw new Error('RECIBO_NO_CORRESPONDE');",
    "      }",
    "      if (request.op === 'importar_lote' && request.payload?.compact !== true && (!parsed.plan || !Array.isArray(parsed.plan.tickets))) {",
    "        throw new Error('PLAN_NO_CONFIRMADO');",
    "      }",
    "      if (request.projectId && ((parsed.plan?.projectId && parsed.plan.projectId !== request.projectId) || (parsed.board?.project?.id && parsed.board.project.id !== request.projectId))) {",
    "        throw new Error('PROYECTO_NO_CORRESPONDE');",
    "      }",
    "      const full = parsed.plan || (parsed.board?.project?.id ? parsed.board : null);",
    "      const pid = full?.projectId || full?.project?.id || '';",
    "      if (parsed.ok && pid) {",
    "        const fname = 'tablero_' + pid + '.json';",
    "        const outTxt = JSON.stringify(full, null, 2);",
    "        const prevHash = props.getProperty('HASH_' + fname) || '';",
    "        const curIt = salida.getFilesByName(fname);",
    "        const curHash = curIt.hasNext() ? sha256Hex_(curIt.next().getBlob().getDataAsString('UTF-8')) : '';",
    "        if (!curHash || !prevHash || curHash === prevHash) {",
    "          upsertJson_(salida, fname, outTxt);",
    "          props.setProperty('HASH_' + fname, sha256Hex_(outTxt));",
    "        } else {",
    "          conflicted[fname] = true;",
      "          upsertJson_(recibos, 'conflicto_' + fname, JSON.stringify({ conflict: true, file: fname, sourceOrder: f.getName(), at: new Date().toISOString() }, null, 2));",
    "        }",
    "      }",
    "    } catch (err) {",
    "      upsertJson_(recibos, 'error_entrada_' + f.getName(), JSON.stringify({ ok: false, stage: 'entrada', file: f.getName(), error: String(err), at: new Date().toISOString() }, null, 2));",
    "      continue;",
    "    }",
    "    try { f.moveTo(procesados); } catch (mvErr) {",
    "      upsertJson_(recibos, 'error_mover_' + f.getName(), JSON.stringify({ ok: false, stage: 'moveTo', file: f.getName(), error: String(mvErr), at: new Date().toISOString() }, null, 2));",
    "    }",
    "  }",
    "  // B) Ediciones directas de un modelo sobre salida/tablero_<id>.json -> importar_lote",
    "  const outFiles = salida.getFiles();",
    "  while (outFiles.hasNext()) {",
    "    const f = outFiles.next();",
    "    const name = f.getName();",
    "    if (!/^tablero_[A-Za-z0-9_-]+\.json$/.test(name)) continue;",
      "    if (conflicted[name]) continue;",
    "    const txt = f.getBlob().getDataAsString('UTF-8');",
    "    const hash = sha256Hex_(txt);",
    "    if (props.getProperty('HASH_' + name) === hash) continue;",
    "    try {",
    "      const doc = JSON.parse(txt);",
    "      const pid = doc.projectId || doc.project?.id || name.slice(8, -5);",
    "      const tickets = Array.isArray(doc.tickets) ? doc.tickets : (Array.isArray(doc.plan?.tickets) ? doc.plan.tickets : null);",
    "      if (!pid || !tickets || !tickets.length) continue;",
    "      const who = String(doc.editedBy || doc.author || '').trim() || 'DriveSync'; const editedAt = f.getLastUpdated().toISOString(); const order = JSON.stringify({ protocol: 'EDT-BRIDGE/1', orderId: Utilities.getUuid(), projectId: pid, op: 'importar_lote', payload: { tickets, onDuplicate: 'update', author: who, editedAt } });",
    "      const resTxt = sendSigned_(order, secret);",
    "      upsertJson_(recibos, 'sync_' + name, resTxt);",
    "      const parsed = JSON.parse(resTxt);",
    "      if (parsed.ok) {",
    "        const afterHash = sha256Hex_(f.getBlob().getDataAsString('UTF-8'));",
    "        if (afterHash === hash) {",
    "          if (parsed.plan?.projectId) {",
    "            const outTxt = JSON.stringify(parsed.plan, null, 2);",
    "            f.setContent(outTxt);",
    "            props.setProperty('HASH_' + name, sha256Hex_(outTxt));",
    "          } else {",
    "            props.setProperty('HASH_' + name, hash);",
    "          }",
    "        } else {",
    "          upsertJson_(recibos, 'conflicto_sync_' + name, JSON.stringify({ conflict: true, file: name, at: new Date().toISOString() }, null, 2));",
    "        }",
    "      }",
    "    } catch (err) {",
    "      upsertJson_(recibos, 'error_sync_' + name, JSON.stringify({ ok: false, stage: 'salida', file: name, error: String(err), at: new Date().toISOString() }, null, 2));",
    "    }",
    "  }",
    "}",
    "",
    "function sendSigned_(rawBody, secret, meta) {",
    "  const ts = String(Date.now());",
    "  const nonce = Utilities.getUuid();",
    "  const sig = hmacHex_(ts + '.' + nonce + '.' + rawBody, secret);",
    "  const response = UrlFetchApp.fetch(PUENTE_URL, { method: 'post', contentType: 'application/json', muteHttpExceptions: true, headers: { 'X-Edt-Ts': ts, 'X-Edt-Nonce': nonce, 'X-Edt-Sig': sig, 'X-Edt-Bridge-Id': BRIDGE_ID }, payload: rawBody });",
    "  if (meta) meta.status = response.getResponseCode();",
    "  return response.getContentText();",
    "}",
    "function jsonOut_(obj) { return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON); }",
    "function hmacHex_(msg, secret) { return Utilities.computeHmacSha256Signature(msg, secret, Utilities.Charset.UTF_8).map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join(''); }",
    "function sha256Hex_(msg) { return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, msg, Utilities.Charset.UTF_8).map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join(''); }",
    "function getRootMailboxFolder_() { const id = (PropertiesService.getScriptProperties().getProperty('EDT_CARPETA_RAIZ_ID') || CARPETA_RAIZ_ID || '').trim(); return id ? DriveApp.getFolderById(id) : getOrCreateFolder_(DriveApp.getRootFolder(), CARPETA_RAIZ); }",
      "function getOrCreateFolder_(p, n) { const it = p.getFoldersByName(n); return it.hasNext() ? it.next() : p.createFolder(n); }",
    "function upsertJson_(f, n, c) { const it = f.getFilesByName(n); if (it.hasNext()) it.next().setContent(c); else f.createFile(n, c, MimeType.PLAIN_TEXT); }"
  ].join('\n');
}

function renderPuenteDriveCard() {
  const refreshKeys = async () => {
    S.bridgeLoading = true;
    S.bridgeError = '';
    render();
    try {
      S.bridgeLoaded = true;
      S.bridgeKeys = (await bridgeKeys({ op: 'listar' })).llaves || [];
      S.bridgeLoading = false;
      render();
    } catch (e) {
      S.bridgeLoading = false;
      S.bridgeError = issue(e);
      toast(S.bridgeError);
      render();
    }
  };
  if (!S.localMode && !S.bridgeLoaded) { S.bridgeLoaded = true; void refreshKeys(); }

  const copyTxt = (txt, msg) => navigator.clipboard.writeText(txt).then(() => toast(msg)).catch(() => toast(L('clipboard.error')));
  const lblIn = el('input', { type: 'text', placeholder: L('drive.name') });
  const crearLlave = async () => {
    try {
      const r = await bridgeKeys({ op: 'crear', label: lblIn.value.trim() || L('drive.default')() });
      S.lastBridge = { bridgeId: r.bridgeId, secret: r.secret, label: r.label };
      S.bridgeFormOpen = false;
      lblIn.value = '';
      toast(L('drive.created'));
      await refreshKeys();
    } catch (e) { toast(issue(e)); }
  };

  const openConnMenu = (k, openerBtn) => {
    const connName = k.label || L('drive.connection')();
    let close = () => {};
    const confirmBox = el('div', { cls: 'ev-item stack', hidden: true });
    const doRevoke = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
      doRevoke.disabled = true;
      try {
        await bridgeKeys({ op: 'revocar', bridgeId: k.bridgeId });
        close();
        toast(L('drive.revokedToast'));
        await refreshKeys();
      } catch (e) { toast(issue(e)); doRevoke.disabled = false; }
    } } }, L('drive.confirmRevokeBtn'));
    const cancelRevoke = el('button', { cls: 'btn ghost full', type: 'button', on: { click: () => { confirmBox.hidden = true; revokeBtn.hidden = false; revokeBtn.focus(); } } }, L('drive.cancel'));
    confirmBox.append(
      el('p', { style: 'margin:0' }, L('drive.confirmRevoke', { name: connName })),
      el('div', { cls: 'row-gap' }, doRevoke, cancelRevoke)
    );
    const revokeBtn = el('button', { cls: 'btn ghost full', type: 'button', on: { click: () => {
      revokeBtn.hidden = true;
      confirmBox.hidden = false;
      doRevoke.focus();
    } } }, L('drive.revoke'));
    const body = el('div', { cls: 'stack' },
      el('div', { cls: 'row-between' },
        el('strong', {}, connName),
        el('span', { cls: 'pill', 'data-s': 'aprobado' }, L('drive.active'))
      ),
      el('button', { cls: 'btn ghost full', type: 'button', on: { click: () => { copyTxt(appsScriptTemplate(k.bridgeId), L('drive.scriptCopied')); close(); } } }, L('drive.script')),
      revokeBtn,
      confirmBox
    );
    close = openModal(connName, body, { opener: openerBtn });
  };

  const nb = S.lastBridge;
  const activeKeys = (S.bridgeKeys || []).filter(k => k.active);
  const revokedKeys = (S.bridgeKeys || []).filter(k => !k.active);

  const listState = S.bridgeLoading
    ? el('div', { cls: 'ev-item' }, el('small', { cls: 'muted' }, L('drive.loading')))
    : S.bridgeError
      ? el('div', { cls: 'ev-item stack' },
          el('small', { cls: 'status-msg' }, L('drive.errorLoad')),
          el('small', { cls: 'muted' }, S.bridgeError)
        )
      : activeKeys.length
        ? el('div', { cls: 'stack' }, ...activeKeys.map(k => {
            const connName = k.label || L('drive.connection')();
            const menuBtn = el('button', {
              cls: 'icon-btn drive-menu-btn',
              type: 'button',
              'aria-haspopup': 'dialog',
              'aria-label': L('drive.menuAria', { name: connName }),
              on: { click: () => openConnMenu(k, menuBtn) }
            }, svgIcon(['M12 6a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z', 'M12 13.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z', 'M12 21a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z']));
            return el('div', { cls: 'ev-item drive-conn-row' },
              el('div', { cls: 'drive-conn-info' },
                el('strong', { cls: 'drive-conn-name' }, connName),
                el('span', { cls: 'pill', 'data-s': 'aprobado' }, L('drive.active'))
              ),
              menuBtn
            );
          }))
        : el('div', { cls: 'ev-item' }, el('small', { cls: 'muted' }, L('drive.empty')));

  const newForm = S.bridgeFormOpen
    ? el('div', { cls: 'ev-item stack drive-new-form' },
        lblIn,
        el('div', { cls: 'row-gap' },
          el('button', { cls: 'btn primary', type: 'button', on: { click: crearLlave } }, L('drive.generate')),
          el('button', { cls: 'btn ghost', type: 'button', on: { click: () => { S.bridgeFormOpen = false; render(); } } }, L('drive.cancel'))
        )
      )
    : false;

  return el('div', { cls: 'card stack' },
    el('h2', {}, L('drive.title')),
    el('p', { cls: 'muted', style: 'margin:0' }, L('drive.help')),
    listState,
    nb ? el('div', { cls: 'ev-item stack' },
      el('small', { cls: 'muted' }, L('drive.warning')),
      el('div', { cls: 'code-box', style: 'font-size:12px;word-break:break-all' }, L('drive.credentials', { id: nb.bridgeId, secret: nb.secret })),
      el('div', { cls: 'row-gap' },
        el('button', { cls: 'btn sm ghost', type: 'button', on: { click: () => copyTxt(nb.bridgeId, L('drive.copied')) } }, L('drive.copy')),
        el('button', { cls: 'btn sm ghost', type: 'button', on: { click: () => copyTxt(nb.secret, L('drive.secretCopied')) } }, L('drive.secret')),
        el('button', { cls: 'btn sm primary', type: 'button', on: { click: () => copyTxt(appsScriptTemplate(nb.bridgeId), L('drive.scriptCopied')) } }, L('drive.script'))
      )
    ) : false,
    newForm,
    el('div', { cls: 'stack' },
      !S.bridgeFormOpen ? el('button', { cls: 'btn primary full', type: 'button', on: { click: () => { S.bridgeFormOpen = true; render(); } } }, L('drive.newConn')) : false,
      el('div', { cls: 'row-gap' },
        el('button', { cls: 'btn ghost', type: 'button', on: { click: refreshKeys } }, L('common.refresh')),
        el('button', { cls: 'btn ghost', type: 'button', on: { click: modalCabinaSegura } }, L('vault.open'))
      )
    ),
    revokedKeys.length ? el('details', { cls: 'compact-details' },
      el('summary', {}, L('drive.revokedList', { count: revokedKeys.length })),
      el('div', { cls: 'stack', style: 'margin-top:8px' }, ...revokedKeys.map(k => el('div', { cls: 'ev-item row-between' },
        el('strong', { cls: 'drive-conn-name' }, k.label || L('drive.connection')),
        el('span', { cls: 'pill', 'data-s': 'pendiente' }, L('drive.revoked'))
      )))
    ) : false
  );
}

function renderAgentes(vp) {
  if (S.agentMode === 'owner') S.agentMode = 'invite';
  const sw = el('div', { cls: 'seg four' },
    el('button', { type: 'button', 'aria-pressed': S.agentMode === 'invite', on: { click: () => { S.agentMode = 'invite'; render(); } } }, L('team.tabInvite')),
    el('button', { type: 'button', 'aria-pressed': S.agentMode === 'assign', on: { click: () => { S.agentMode = 'assign'; render(); } } }, L('team.tabAssign')),
    el('button', { type: 'button', 'aria-pressed': S.agentMode === 'exec', on: { click: () => { S.agentMode = 'exec'; render(); } } }, L('team.tabTasks')),
    el('button', { type: 'button', 'aria-pressed': S.agentMode === 'drive', on: { click: () => { S.agentMode = 'drive'; render(); } } }, L('team.tabDrive'))
  );
  const box = el('div', { cls: 'stack' });
  if (S.proj) box.append(el('div', { cls: 'card row-between' }, el('span', { cls: 'muted' }, () => (lang === 'en' ? 'Offline Delta & multi-assignee' : 'Paquetes Delta offline y asignación múltiple')), el('button', { cls: 'btn ghost sm', type: 'button', on: { click: abrirModalDeltaOffline } }, 'Offline / Delta')));
  const needProjCard = () => el('div', { cls: 'card stack' },
    el('p', { cls: 'muted', style: 'margin:0' }, L('team.open')),
    el('div', { cls: 'chips' }, ...S.projects.map(p => el('button', { cls: 'chip', type: 'button', on: { click: () => abrirProyecto(p.id).then(() => go('agentes')) } }, p.nombre)))
  );

  if (S.agentMode === 'invite') {
    if (!S.proj) {
      box.append(needProjCard());
    } else {
      const sid = spaceId();
      const refreshInv = async () => { try { S.invitesLoaded = true; S.invites = (await agentLink({ op: 'listar', projectId: sid })).invitations || []; render(); } catch (e) { toast(issue(e)); } };
      if (!S.localMode && !S.invitesLoaded) { S.invitesLoaded = true; void refreshInv(); }
      const mailIn = el('input', { type: 'email', placeholder: L('invite.email') });
      const genInv = async () => { try { const em = mailIn.value.trim(); const body = { op: 'crear', projectId: sid, scope: 'ejecutor', provider: 'chatgpt', draftId: crypto.randomUUID(), ...(em ? { targetEmail: em } : {}) }; const r = await agentLink(body); S.lastCode = r.code || ''; mailIn.value = ''; toast(em ? L('invite.bound', { email: em }) : L('invite.temp')); await refreshInv(); } catch (e) { toast(issue(e)); } };
      const allInv = S.invites.filter(i => i.scope === 'ejecutor');
      const liveInv = allInv.filter(i => ['pendiente', 'solicitada', 'aprobada'].includes(i.state));
      const pastInv = allInv.filter(i => !['pendiente', 'solicitada', 'aprobada'].includes(i.state));
      const invItem = i => el('div', { cls: 'ev-item row-between' },
        el('div', {}, el('strong', {}, i.requesterAlias || L('team.person')), el('small', {}, L(Object.hasOwn(dictionary.es, 'invite.' + i.state) ? 'invite.' + i.state : i.state === 'expirada' ? 'invite.vencida' : 'invite.unknown'))),
        el('div', { cls: 'row-gap' },
          i.state === 'solicitada' ? el('button', { cls: 'btn primary sm', type: 'button', on: { click: () => agentLink({ op: 'aprobar', scope: 'ejecutor', projectId: sid, id: i.id }).then(() => { toast(L('invite.granted')); refreshInv(); }).catch(e => toast(issue(e))) } }, L('invite.approve')) : false,
          ['pendiente', 'solicitada', 'aprobada'].includes(i.state) ? el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => agentLink({ op: 'revocar', projectId: sid, id: i.id }).then(() => { toast(L(i.state === 'aprobada' ? 'invite.revoked' : 'invite.cancelled')); refreshInv(); }).catch(e => toast(issue(e))) } }, L(i.state === 'aprobada' ? 'invite.revoke' : 'invite.cancel')) : false
        )
      );
      box.append(el('div', { cls: 'card stack' },
        el('h2', {}, L('invite.title', { name: S.proj.project.name })),
        mailIn,
        el('p', { cls: 'edt-hint' }, L('invite.help')),
        el('div', { cls: 'row-gap' },
          el('button', { cls: 'btn primary sm', type: 'button', on: { click: genInv } }, L('invite.create')),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: refreshInv } }, L('invite.requests'))
        ),
        S.lastCode ? el('div', { cls: 'stack' }, el('div', { cls: 'code-box' }, S.lastCode), el('button', { cls: 'btn sm ghost', type: 'button', on: { click: () => Promise.resolve().then(() => navigator.clipboard.writeText(S.lastCode)).then(() => toast(L('invite.copied'))).catch(() => toast(L('error.copyCode'))) } }, L('invite.copy'))) : false,
        ...liveInv.map(invItem),
        pastInv.length ? el('details', { cls: 'compact-details' },
          el('summary', {}, L('team.historyInv', { count: pastInv.length })),
          el('div', { cls: 'stack', style: 'margin-top:8px' }, ...pastInv.map(invItem))
        ) : false
      ));
    }
  } else if (S.agentMode === 'assign') {
    if (!S.proj) {
      box.append(needProjCard());
    } else {
      const sid = spaceId();
      const refreshInv = async () => { try { S.invitesLoaded = true; S.invites = (await agentLink({ op: 'listar', projectId: sid })).invitations || []; render(); } catch (e) { toast(issue(e)); } };
      if (!S.localMode && !S.invitesLoaded) { S.invitesLoaded = true; void refreshInv(); }
      const execs = S.invites.filter(i => i.scope === 'ejecutor' && i.state === 'aprobada');
      const freeT = S.proj.tickets.filter(t => normSt(t.state) === 'pendiente' && !t.asignado);
      box.append(el('div', { cls: 'card stack' },
        el('div', { cls: 'row-between' },
          el('h2', { style: 'margin:0' }, L('assign.title')),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: refreshInv } }, L('common.refresh'))
        ),
        el('h3', {}, L('assign.who')),
        execs.length ? el('div', { cls: 'chips' }, ...execs.map(x => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.selExec === x.id, on: { click: () => { S.selExec = x.id; render(); } } }, x.requesterAlias || L('team.person')))) : el('p', { cls: 'muted', style: 'margin:0' }, L('assign.empty')),
        el('h3', {}, L('assign.what')),
        freeT.length ? el('div', { cls: 'chips' }, ...freeT.map(t => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.selTask === t.id, on: { click: () => { S.selTask = t.id; render(); } } }, () => t.id + ' · ' + readLabel(taskTitle(t)).slice(0, 22)))) : el('p', { cls: 'muted', style: 'margin:0' }, L('assign.none')),
        el('button', { cls: 'btn primary full', type: 'button', disabled: !(S.selExec && S.selTask), on: { click: async () => {
          const tk = freeT.find(t => t.id === S.selTask); if (!tk) return;
          try { await agentRun({ op: 'asignar', spaceId: sid, ticketId: tk.id, generation: S.selExec, baseRev: tk.revision, requestId: crypto.randomUUID() }); toast(L('assign.done')); await abrirProyecto(S.proj.project.id, true); } catch (e) { toast(issue(e)); }
        } } }, L('assign.title'))
      ));
    }
  } else if (S.agentMode === 'exec') {
    const codeIn = el('input', { type: 'text', placeholder: L('access.code') });
    const reqCard = el('div', { cls: 'card stack' },
      el('h2', {}, L('access.join')),
      codeIn,
      el('div', { cls: 'row-gap' },
        el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => { if (!codeIn.value.trim()) return; try { await agentLink({ op: 'solicitar', code: codeIn.value.trim(), scope: 'ejecutor' }); codeIn.value = ''; toast(L('access.sent')); } catch (e) { toast(issue(e)); } } } }, L('access.request')),
        el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => { try { S.grants = (await agentLink({ op: 'recibir' })).grants || []; render(); } catch (e) { toast(issue(e)); } } } }, L('access.mine'))
      ),
      ...S.grants.filter(g => g.scope === 'ejecutor').map((g, i) => el('button', { cls: 'chip', type: 'button', on: { click: async () => { try { S.execCtx = await agentLink({ op: 'acceso', id: g.id }); S.execTask = S.execCtx.assigned?.[0]?.id || ''; S.lease = null; render(); } catch (e) { toast(issue(e)); } } } }, L('access.open', { number: i + 1 })))
    );
    if (S.execCtx) {
      const ctx = S.execCtx, notes = el('textarea', { placeholder: L('submit.notes') }), proof = el('textarea', { placeholder: L('submit.proof') });
      const verIn = el('input', { type: 'number', value: '1', min: '1', placeholder: L('submit.version') }), htmlIn = el('textarea', { placeholder: L('submit.html'), style: 'min-height:80px;font-family:monospace;font-size:12px' });
      box.append(el('div', { cls: 'card stack' },
        el('div', { cls: 'row-between' },
          el('h2', { style: 'margin:0' }, ctx.project?.name || L('submit.project')),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => { S.execCtx = null; render(); } } }, L('nav.back'))
        ),
        el('div', { cls: 'chips' }, ...(ctx.assigned || []).map(t => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.execTask === t.id, on: { click: () => { S.execTask = t.id; render(); } } }, t.id + ' · ', EST[normSt(t.state)] || t.state))),
        el('div', { cls: 'row-gap' },
          el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => { try { const r = await agentRun({ op: 'reclamar', spaceId: ctx.spaceId, ticketId: S.execTask, generation: ctx.generation, requestId: crypto.randomUUID() }); S.lease = { ticketId: S.execTask, execRev: r.execRev }; toast(L('submit.started')); } catch (e) { toast(issue(e)); } } } }, L('submit.start')),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => { try { const r = await agentRun({ op: 'consultarEntrega', spaceId: ctx.spaceId, ticketId: S.execTask, generation: ctx.generation, requestId: crypto.randomUUID() }); toast(r.status === 'confirmada' ? L('submit.received') : L('submit.waiting')); } catch (e) { toast(issue(e)); } } } }, L('submit.check'))
        ),
        notes, proof, verIn, htmlIn,
        el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => { if (!S.lease) return toast(L('submit.first')); try { const body = { op: 'entregar', spaceId: ctx.spaceId, ticketId: S.lease.ticketId, generation: ctx.generation, execRev: S.lease.execRev, notes: notes.value, proof: proof.value, requestId: crypto.randomUUID() }; if (htmlIn.value.trim()) body.delivery = await buildDeliveryV2(htmlIn.value, verIn.value); const r = await agentRun(body); S.lease = null; notes.value = proof.value = htmlIn.value = ''; toast(r.previewId ? L('submit.preview', { id: r.previewId }) : L('submit.done')); } catch (e) { toast(issue(e)); } } } }, L('submit.send'))
      ));
    } else {
      box.append(reqCard);
    }
  } else {
    box.append(renderPuenteDriveCard());
  }
  vp.replaceChildren(sw, box);
}

function svgIcon(paths) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  for (const d of paths) {
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    p.setAttribute('d', d); s.append(p);
  }
  return s;
}

function modalFaq() {
  const qs = [
    ['faq.q1', 'faq.a1'],
    ['faq.q2', 'faq.a2'],
    ['faq.q3', 'faq.a3'],
    ['faq.q4', 'faq.a4']
  ];
  openModal(L('faq.title'), el('div', { cls: 'stack' }, ...qs.map(([q, a], idx) =>
    el('details', { cls: 'faq-item', ...(idx === 0 ? { open: true } : {}) },
      el('summary', {}, L(q)),
      el('p', {}, L(a))
    )
  )));
}

async function pedirDesbloqueoLocal() {
  const prof = await localStore.getProfile();
  if (!prof?.lock) return true;
  return new Promise(resolve => {
    const statusMsg = el('p', { cls: 'status-msg', style: 'text-align:center;margin:0' },
      prof.lock.kind === 'pattern'
        ? (lang === 'en' ? 'Draw your 3×3 unlock pattern' : 'Dibuja tu patrón 3×3 para desbloquear')
        : (lang === 'en' ? 'Enter your local PIN' : 'Ingresa tu PIN local')
    );
    const onAttempt = async secret => {
      const r = await localStore.verifyLock(secret);
      if (r.ok) { close(); resolve(true); return; }
      pad.reset();
      statusMsg.textContent = r.error === 'BLOQUEADO_TEMPORAL'
        ? (lang === 'en' ? 'Locked for ' + Math.ceil((r.retryAfterMs || 30000) / 1000) + 's' : 'Bloqueado por ' + Math.ceil((r.retryAfterMs || 30000) / 1000) + 's')
        : (lang === 'en' ? 'Wrong code (' + (r.remainingAttempts ?? 0) + ' left)' : 'Clave incorrecta (' + (r.remainingAttempts ?? 0) + ' intentos)');
    };
    const pad = prof.lock.kind === 'pattern'
      ? createPatternPad({ onComplete: seq => { if (seq.length >= 4) void onAttempt(seq); else { pad.reset(); statusMsg.textContent = lang === 'en' ? 'Connect at least 4 dots' : 'Conecta al menos 4 puntos'; } } })
      : createPinPad({ el, lang, minLen: 4, maxLen: 6, onSubmit: pin => void onAttempt(pin) });
    const backBtn = el('button', { cls: 'btn link full', type: 'button', on: { click: () => { close(); resolve(false); } } },
      lang === 'en' ? 'Back to sign in' : 'Volver al inicio'
    );
    const close = openModal(
      lang === 'en' ? 'Local Vault · Unlock' : 'Bóveda local · Desbloquear',
      el('div', { cls: 'stack' }, statusMsg, pad.node, backBtn),
      { dismissible: false }
    );
  });
}

async function modalConfigurarCandado() {
  const prof = await localStore.getProfile();
  let kind = prof?.lock?.kind || 'pin';
  let firstSecret = null;
  let confirmRemove = false;
  const aliasIn = el('input', { type: 'text', value: prof?.alias || 'Usuario Local', placeholder: lang === 'en' ? 'Local profile name' : 'Nombre de perfil local' });
  const hint = el('p', { cls: 'status-msg', style: 'text-align:center;margin:0' }, '');
  const padHost = el('div', { cls: 'stack' });
  const kindBar = el('div', { cls: 'seg two' });

  const paintKind = () => {
    firstSecret = null;
    kindBar.replaceChildren(
      el('button', { type: 'button', 'aria-pressed': kind === 'pin', on: { click: () => { kind = 'pin'; paintKind(); } } }, 'PIN (4–6)'),
      el('button', { type: 'button', 'aria-pressed': kind === 'pattern', on: { click: () => { kind = 'pattern'; paintKind(); } } }, lang === 'en' ? '3×3 Pattern' : 'Patrón 3×3')
    );
    hint.textContent = kind === 'pattern'
      ? (lang === 'en' ? 'Step 1/2: Draw a 3×3 pattern (min 4 dots)' : 'Paso 1/2: Dibuja tu patrón 3×3 (mín. 4 puntos)')
      : (lang === 'en' ? 'Step 1/2: Enter a 4–6 digit PIN and press OK' : 'Paso 1/2: Escribe tu PIN (4–6 dígitos) y pulsa OK');
    const handleStep = async val => {
      if (!firstSecret) {
        firstSecret = val;
        pad.reset();
        hint.textContent = lang === 'en' ? 'Step 2/2: Confirm to save locally' : 'Paso 2/2: Repítelo para confirmar';
        return;
      }
      const same = Array.isArray(firstSecret) ? firstSecret.join('-') === val.join('-') : firstSecret === val;
      if (!same) {
        firstSecret = null;
        pad.reset();
        hint.textContent = lang === 'en' ? 'Does not match. Try step 1 again.' : 'No coincide. Intenta el paso 1 de nuevo.';
        return;
      }
      await localStore.setLock({ kind, secret: val, alias: aliasIn.value.trim() || 'Usuario Local' });
      close();
      toast(lang === 'en' ? 'Local lock enabled (PBKDF2)' : 'Bloqueo local activado (PBKDF2)');
    };
    const pad = kind === 'pattern'
      ? createPatternPad({ onComplete: seq => { if (seq.length >= 4) void handleStep(seq); else { pad.reset(); hint.textContent = lang === 'en' ? 'Connect at least 4 dots' : 'Conecta al menos 4 puntos'; } } })
      : createPinPad({ el, lang, minLen: 4, maxLen: 6, onSubmit: pin => void handleStep(pin) });
    padHost.replaceChildren(pad.node);
  };

  const removeBtn = prof?.lock ? el('button', { cls: 'btn ghost full', type: 'button', on: { click: async () => {
    if (!confirmRemove) { confirmRemove = true; removeBtn.textContent = lang === 'en' ? 'Tap again to remove lock' : 'Pulsa de nuevo para quitar bloqueo'; return; }
    await localStore.clearLock();
    close();
    toast(lang === 'en' ? 'Local lock removed' : 'Bloqueo local eliminado');
  } } }, lang === 'en' ? 'Remove local lock' : 'Quitar bloqueo local') : false;

  const close = openModal(
    lang === 'en' ? 'Local security (PIN / Pattern)' : 'Seguridad local (PIN / Patrón)',
    el('div', { cls: 'stack' },
      el('p', { cls: 'muted', style: 'margin:0' }, lang === 'en' ? 'Stored only on this device with PBKDF2-SHA256. Works 100% offline.' : 'Se guarda solo en este dispositivo con PBKDF2-SHA256. Funciona 100 % sin internet.'),
      aliasIn,
      kindBar,
      hint,
      padHost,
      removeBtn
    )
  );
  paintKind();
}

function modalCuenta() {
  const setTheme = th => { S.theme = th; try { localStorage.setItem('edt_theme', th); } catch {} document.documentElement.dataset.theme = th; close(); modalCuenta(); };
  const setKatu = on => { S.katuOn = on; try { localStorage.setItem('edt_katu', on ? 'on' : 'off'); } catch {} toast(on ? L('account.katuOn') : L('account.katuOff')); syncKatu(); close(); modalCuenta(); };
  const lockNowBtn = el('button', { cls: 'btn ghost full', type: 'button', hidden: true, on: { click: async () => { close(); const ok = await pedirDesbloqueoLocal(); if (!ok) salirModoLocal(); } } }, lang === 'en' ? 'Lock now' : 'Bloquear ahora');
  void localStore.getProfile().then(p => { if (p?.lock) lockNowBtn.hidden = false; }).catch(() => {});
  const close = openModal(L('account.title'), el('div', { cls: 'stack' },
    el('p', { cls: 'eyebrow', style: 'margin:0' }, S.localMode ? (lang === 'en' ? '100% Offline Sovereign Mode' : 'Modo 100 % Local (Sin internet)') : L('account.active')),
    el('strong', {}, S.user?.email || L('account.default')),
    el('h3', {}, L('account.theme')),
    el('div', { cls: 'seg two' },
      el('button', { type: 'button', 'aria-pressed': S.theme === 'dark', on: { click: () => setTheme('dark') } }, L('account.dark')),
      el('button', { type: 'button', 'aria-pressed': S.theme === 'light', on: { click: () => setTheme('light') } }, L('account.light'))
    ),
    el('h3', {}, L('account.katu')),
    el('div', { cls: 'seg two' },
      el('button', { type: 'button', 'aria-pressed': S.katuOn, on: { click: () => setKatu(true) } }, L('account.on')),
      el('button', { type: 'button', 'aria-pressed': !S.katuOn, on: { click: () => setKatu(false) } }, L('account.off'))
    ),
    el('button', { cls: 'btn ghost full', type: 'button', on: { click: () => { close(); void modalConfigurarCandado(); } } }, lang === 'en' ? 'Local lock (PIN / 3×3 Pattern)' : 'Seguridad local (PIN / Patrón 3×3)'),
    lockNowBtn,
    el('button', { cls: 'btn ghost full', type: 'button', on: { click: () => { close(); modalFaq(); } } }, L('account.faq')),
    (!S.localMode && !S.user?.emailVerified ? el('button', { cls: 'btn ghost full', type: 'button', on: { click: async () => { try { await resendVerification(); toast(L('account.resent')); } catch (e) { toast(issue(e)); } } } }, L('account.resend')) : false),
    el('button', { cls: 'btn primary full', type: 'button', on: { click: () => { close(); if (S.localMode) salirModoLocal(); else logout(); } } }, S.localMode ? (lang === 'en' ? 'Exit local mode / Sign in' : 'Salir de modo local / Ir a nube') : L('account.logout'))
  ));
}

function modalHistorial() {
  if (!S.proj) return toast(L('history.open'));
  let tab = 'evs';
  const box = el('div', { cls: 'stack' });
  const paint = () => {
    const sw = el('div', { cls: 'seg two' },
      el('button', { type: 'button', 'aria-pressed': tab === 'evs', on: { click: () => { tab = 'evs'; paint(); } } }, L('history.activity',{count:(S.proj.events||[]).length})),
      el('button', { type: 'button', 'aria-pressed': tab === 'done', on: { click: () => { tab = 'done'; paint(); } } }, L('history.done',{count:S.proj.tickets.filter(t=>t.state==='aprobado').length}))
    );
    const list = tab === 'evs'
      ? (S.proj.events || []).slice(0, 60).map(e => el('div', { cls: 'ev-item' },
          el('small', {}, ()=>(e.ticketId || e.ticket || L('common.project')()) + ' · ' + (e.actorLabel || L('common.system')()) + ' · ' + (e.at || '').slice(0, 16).replace('T', ' ')),
          e.event))
      : S.proj.tickets.filter(t => normSt(t.state) === 'aprobado').map(t => el('button', { cls: 'btn proj-card', type: 'button', on: { click: () => { S.tid = t.id; S.view = 'proyecto'; close(); render(); } } },
          el('strong', {}, ()=>t.id+' · '+readLabel(taskTitle(t))), el('span', { cls: 'pill', 'data-s': 'aprobado' }, L('state.approved'))));
    box.replaceChildren(sw, ...(list.length ? list : [el('p', { cls: 'muted' }, L('history.empty'))]));
  };
  paint();
  const close = openModal(L('history.title',{name:S.proj.project.name}), box);
}

function modalInspectorElemento(info) {
  const tickets = S.proj?.tickets || [];
  const compId = (info.componentId || '').trim();
  const compHist = compId ? (S.proj?.componentHistory?.[compId] || []) : [];
  const matched = findLinkedTickets(tickets, info);
  const exactIds = new Set(matched.exact.map(t => t.id));
  const related = matched.all;
  const list = related.length ? related : tickets.slice(0, 6);
  const box = el('div', { cls: 'stack' });
  const paint = () => {
    const refText = S.refs.length ? L('inspect.links',{ids:S.refs.join(', ')}) : L('inspect.empty');
    box.replaceChildren(
      el('div', { cls: 'ev-item' },
        el('small', {}, compId ? L('inspect.component',{id:compId,path:info.path}) : L('inspect.element',{path:info.path})),
        el('strong', {}, info.selector),
        info.label ? el('div', { cls: 'muted' }, info.label) : false,
        info.contextoApp ? el('small', { cls: 'muted' }, 'Contexto: ' + Object.entries(info.contextoApp).filter(([, v]) => v !== '' && v != null).map(([k, v]) => k + '=' + v).join(' · ')) : false
      ),
      el('p', { cls: 'muted', style: 'margin:0' }, refText),
      el('button', { cls: 'btn primary full', type: 'button', on: { click: () => {
        close();
        if (!S.proj) return toast(L('inspect.open'));
        const refsLine = S.refs.length ? "\n" + L('inspect.refs')() + ": " + S.refs.join(', ') : '';
        const ctxApp = info.contextoApp && typeof info.contextoApp === 'object' ? info.contextoApp : null;
        const ctxSummary = ctxApp ? Object.entries(ctxApp).filter(([, v]) => v !== '' && v != null).map(([k, v]) => k + '=' + v).join(' · ') : '';
        const autoMission = [info.path || S.liveUrl, ctxApp?.modulo, ctxApp?.escena || ctxApp?.personaje].filter(Boolean).join(' / ').slice(0, 140) || 'General';
        const pointLink = normalizeVisualLink({
          selector: info.selector || '',
          path: info.path || S.liveUrl || location.pathname,
          view: ctxApp?.modulo || S.view || '',
          componentId: compId,
          label: info.label || '',
          frameChain: Array.isArray(info.frameChain) ? info.frameChain : [],
          region: Boolean(info.region),
          ...(ctxApp ? { contextoApp: ctxApp } : {}),
          ...(info.regionRect ? { regionRect: info.regionRect } : {})
        });
        modalNuevoTicket({
          title: L('inspect.draft',{target:compId||info.path,label:(info.label||info.selector).slice(0,28)})(),
          mission: autoMission,
          goal: (compId ? "" + L('inspect.id')() + ": " + compId + '\n' : '') + "" + L('inspect.path')() + ": " + info.path + "\n" + L('inspect.selector')() + ": " + info.selector + (info.label ? "\n" + L('inspect.text')() + ": " + info.label : '') + (ctxSummary ? "\nContexto app: " + ctxSummary : '') + refsLine + "\n\n" + L('inspect.change')() + ":",
          refs: [...S.refs],
          visualLinks: pointLink ? [pointLink] : [],
          fromVisor: true,
          clearManualRefs: true
        });
      } } }, L('inspect.new')),
      ...(compHist.length ? [
        el('h3', {}, L('inspect.history',{id:compId})),
        ...compHist.map(h => el('div', { cls: 'ev-item' },
          el('small', {}, ()=>'V' + (h.version || '?') + ' · ' + h.ticketId + ' · ' + (h.actorLabel || L('inspect.agent')()) + ' · ' + (Object.hasOwn(dictionary.es,'action.'+h.action)?L('action.'+h.action)():h.action||'')),
          h.summary || h.selector || h.route || L('inspect.recorded')
        ))
      ] : []),
      el('h3', {}, related.length ? L('inspect.related') : L('inspect.all')),
      ...list.map(t => {
        const isRef = S.refs.includes(t.id);
        const isDirect = exactIds.has(t.id);
        return el('div', { cls: 'ev-item row-between' },
          el('div', {}, el('strong', {}, ()=>t.id+' · '+readLabel(taskTitle(t)).slice(0,36)), el('small', {}, () => (isDirect ? 'Vinculada al punto · ' : '') + (EST[normSt(t.state)] ? EST[normSt(t.state)]() : t.state))),
          el('button', { cls: isRef ? 'btn primary sm' : 'btn ghost sm', type: 'button', on: { click: () => {
            S.refs = isRef ? S.refs.filter(x => x !== t.id) : [...S.refs, t.id];
            paint();
          } } }, isRef ? L('inspect.remove') : L('inspect.link'))
        );
      })
    );
  };
  paint();
  const close = openModal(L('inspect.title'), box);
}

let liveInspectorCapture = null;
let inspectedFrame = null;
let outlinedElement = null;

function detachLiveInspector() {
  liveInspectorCapture?.stop();
  liveInspectorCapture = null;
  inspectedFrame = null;
  if (outlinedElement) {
    outlinedElement.node.style.outline = outlinedElement.outline;
    outlinedElement = null;
  }
}

function attachLiveInspector(frame) {
  if (!S.editMode || !frame?.isConnected || visualAnnotator.isActive()) {
    detachLiveInspector();
    return;
  }
  if (inspectedFrame === frame) return;
  detachLiveInspector();
  inspectedFrame = frame;
  liveInspectorCapture = captureFrameTargets({
    rootFrame: frame,
    enabled: () => S.editMode,
    onPick(target, frames, region) {
      const node = region ? target : target.closest?.('[data-edt-id]') || target;
      if (outlinedElement) outlinedElement.node.style.outline = outlinedElement.outline;
      outlinedElement = node.style ? { node, outline: node.style.outline } : null;
      if (outlinedElement) node.style.outline = '2px solid #ff6b00';
      const info = describeFrameTarget(target, frames, region);
      let currentPath = S.liveUrl;
      let contextoApp = null;
      try {
        currentPath = node.ownerDocument.location?.pathname || currentPath;
        const win = node.ownerDocument.defaultView || frames[frames.length - 1]?.contentWindow;
        if (typeof win?.GEOKATU_APP_CONTEXT === 'function') contextoApp = win.GEOKATU_APP_CONTEXT();
        else if (win?.PYRORIG_STATE) contextoApp = { ...win.PYRORIG_STATE };
      } catch {}
      modalInspectorElemento({
        ...info, path: currentPath,
        ...(contextoApp ? { contextoApp } : {}),
        selector: [...info.frameChain, info.selector].join(' → '),
        id: node.id || '', cls: typeof node.className === 'string' ? node.className.trim().split(/\s+/)[0] : ''
      });
    }
  });
}

if (!window.__EDT_MSG_BOUND__) {
  window.__EDT_MSG_BOUND__ = true;
  window.addEventListener('message', e => {
    if (!S.liveFrame || e.source !== S.liveFrame.contentWindow) return;
    const d = e.data;
    if (!d || d.type !== 'edt:select' || d.sessionId !== S.liveSession || d.projectId !== spaceId()) return;
    modalInspectorElemento(d.payload || {});
  });
}

function buildSandboxedDoc(rawHtml, sessionId, projectId, editMode) {
  const tag = '<script src="' + location.origin + '/edt/v-edt-vivo-1/edt-inspector.js" data-edt-session="' + sessionId + '" data-edt-project="' + projectId + '" data-edt-mode="' + (editMode ? '1' : '0') + '"><\/script>';
  return /<\/body>/i.test(rawHtml) ? rawHtml.replace(/<\/body>/i, tag + '</body>') : rawHtml + tag;
}

async function cargarVersionEnVivo(slot, previewId) {
  if (!S.proj || !previewId) return;
  try {
    const r = await syncApi({ action: 'leerVersionEdt', projectId: spaceId(), previewId });
    S.liveSlot = slot;
    S.liveMeta = r.version?.artifact || { previewId };
    S.liveHtml = r.version?.artifact?.bundleHtml || '';
    S.liveSession = crypto.randomUUID();
    render();
  } catch (e) { toast(issue(e,'error.version')); }
}

const PREVIEW_PRESETS = {
  mobile: [
    { id: 'android', label: '360×740', w: 360, h: 740 },
    { id: 'iphone', label: '390×844', w: 390, h: 844 },
    { id: 'max', label: '430×932', w: 430, h: 932 }
  ],
  desktop: [
    { id: 'hd', label: '1280×720', w: 1280, h: 720 },
    { id: 'laptop', label: '1440×900', w: 1440, h: 900 },
    { id: 'fhd', label: '1920×1080', w: 1920, h: 1080 }
  ]
};

function renderVivo(vp) {
  const vers = S.proj?.versions || {};
  const slots = [['enRevision', L('preview.review')], ['aprobada', L('preview.approved')], ['publicada', L('preview.published')]].filter(([k]) => !!vers[k]);
  if (!S.liveSlot && slots.length) {
    S.liveSlot = slots[0][0];
    void cargarVersionEnVivo(slots[0][0], vers[slots[0][0]]);
  }
  const presets = PREVIEW_PRESETS[S.liveDevice] || PREVIEW_PRESETS.mobile;
  const preset = presets.find(p => p.id === S.livePreset) || presets[0];
  S.livePreset = preset.id;

  const useSandbox = !!S.liveHtml && S.liveSlot !== 'local';
  const frame = useSandbox
    ? el('iframe', { sandbox: 'allow-scripts', srcdoc: buildSandboxedDoc(S.liveHtml, S.liveSession, spaceId(), S.editMode), title: L('preview.sandbox') })
    : el('iframe', { src: S.liveUrl, title: L('preview.title') });
  S.liveFrame = frame;
  const runPendingLocate = () => {
    const req = S.pendingLocate;
    if (!req || useSandbox || !frame.isConnected) return;
    let doc = null;
    try { doc = frame.contentDocument; } catch { doc = null; }
    const res = resolveTargetWithIdentity({
      rootDoc: doc,
      rootFrames: [frame],
      link: req.link || {},
      evidence: req.evidence || null,
      currentVersion: S.proj?.versions?.publicada || 'v-edt-vivo-1'
    });
    S.pendingLocate = null;
    if (res.ok) {
      res.target?.scrollIntoView?.({ block: 'center', inline: 'center' });
      const prevOutline = res.target?.style?.outline || '';
      if (res.target?.style) res.target.style.outline = '3px solid #22c55e';
      setTimeout(() => { if (res.target?.style) res.target.style.outline = prevOutline; }, 5000);
      toast('Punto verificado en pantalla: ' + (req.link?.selector || 'zona'));
      return;
    }
    const reasonMap = {
      ambiguous_selector: 'Selector ambiguo (' + (res.matchCount || 2) + ' coincidencias).',
      element_moved: 'El elemento se movió de lugar respecto al selector original.',
      element_not_found: 'No se encontró el elemento original en la pantalla.',
      version_mismatch: 'La versión cambió (' + (res.expectedVersion || '?') + ' → ' + (res.actualVersion || '?') + ').',
      identity_mismatch: 'El elemento encontrado ya no corresponde a la identidad original.',
      frame_missing: 'Falta el marco anidado original (' + (res.failedAt || '') + ').',
      frame_inaccessible: 'No se pudo acceder al marco anidado.'
    };
    const evOrig = res.originalEvidence;
    const modalBody = el('div', { cls: 'stack' },
      el('p', { cls: 'muted', style: 'margin:0' }, reasonMap[res.reason] || 'La interfaz cambió desde que se registró este punto.'),
      el('div', { cls: 'ev-item stack' },
        el('small', {}, 'Evidencia original conservada (no se modifica el historial)'),
        el('div', { cls: 'prose' }, evOrig?.observed || req.link?.note || req.link?.selector || 'Sin descripción'),
        evOrig?.capture ? el('img', { src: evOrig.capture, alt: 'Evidencia original', style: 'max-width:100%;border-radius:8px;border:1px solid var(--line)' }) : false
      ),
      el('button', { cls: 'btn primary full', type: 'button', on: { click: () => {
        closeLoc();
        if (!S.editMode) toggleEdit();
        toast('Señala el nuevo punto para guardar una referencia corregida sin borrar la original.');
      } } }, 'Volver a señalar')
    );
    const closeLoc = openModal('Verificación de punto en pantalla', modalBody);
  };
  if (!useSandbox) frame.addEventListener('load', () => { attachLiveInspector(frame); runPendingLocate(); });

  const inspectButtons = [];
  const keepFrameFocus = event => {
    if (document.activeElement === frame) event.preventDefault();
  };
  const refreshInspector = () => {
    screen.classList.toggle('edit-on', S.editMode);
    for (const button of inspectButtons) {
      button.classList.toggle('primary', S.editMode);
      button.classList.toggle('ghost', !S.editMode);
      button.textContent = readLabel(S.editMode ? L('preview.exit') : L('preview.inspect'));
      button.setAttribute('aria-pressed', String(S.editMode));
    }
  };
  const toggleEdit = () => {
    S.editMode = !S.editMode;
    if (useSandbox) frame.contentWindow?.postMessage({ type: 'edt:mode', sessionId: S.liveSession, editMode: S.editMode }, '*');
    else attachLiveInspector(frame);
    refreshInspector();
    toast(S.editMode ? L('preview.picking') : L('preview.browsing'));
  };

  const inspectButton = style => {
    const button = el('button', {
      cls: 'btn ghost sm', type: 'button', ...(style ? { style } : {}),
      on: { pointerdown: keepFrameFocus, click: toggleEdit }
    });
    inspectButtons.push(button);
    return button;
  };
  const setDevice = dev => {
    S.liveDevice = dev;
    S.livePreset = PREVIEW_PRESETS[dev][0].id;
    render();
  };

  const controls = [];
  if (slots.length) {
    const curPreviewId = vers[S.liveSlot] || '';
    controls.push(el('div', { cls: 'chips' },
      ...slots.map(([k, lbl]) => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.liveSlot === k, on: { click: () => cargarVersionEnVivo(k, vers[k]) } }, lbl, ' · ' + vers[k])),
      el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.liveSlot === 'local', on: { click: () => { S.liveSlot = 'local'; render(); } } }, L('preview.local'))
    ));
    controls.push(el('div', { cls: 'row-gap' },
      inspectButton(),
      curPreviewId && S.liveSlot !== 'publicada' ? el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => {
        try { await syncApi({ action: 'publicarVersionEdt', projectId: spaceId(), previewId: curPreviewId }); toast(L('preview.publishedToast', { id: curPreviewId })); await abrirProyecto(S.proj.project.id, true); } catch (e) { toast(issue(e)); }
      } } }, L('preview.publish')) : false,
      vers.anteriorPublicada ? el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => {
        try { const r = await syncApi({ action: 'recuperarVersionEdt', projectId: spaceId() }); toast(L('preview.restored', { id: r.publicada })); await abrirProyecto(S.proj.project.id, true); } catch (e) { toast(issue(e)); }
      } } }, L('preview.restore')) : false
    ));
  } else {
    const urlIn = el('input', { type: 'text', value: S.liveUrl, placeholder: L('preview.path') });
    const loadPath = p => { const c = p.startsWith('/') ? p : '/' + p; S.liveUrl = c; urlIn.value = c; frame.src = c; };
    controls.push(
      el('div', { cls: 'live-bar' },
        urlIn,
        el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => loadPath(urlIn.value.trim() || '/') } }, L('preview.go')),
        inspectButton()
      ),
      el('div', { cls: 'chips', style: 'margin:0' }, ...['/pos', '/mapatienda', '/inventario', '/pyrorig', '/edt'].map(r => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.liveUrl === r, on: { click: () => loadPath(r) } }, r)))
    );
  }

  const enterFull = el('button', {
    cls: 'btn ghost sm', type: 'button',
    on: { pointerdown: keepFrameFocus, click: () => setFull(true, enterFull, exitFull) }
  }, L('preview.fullscreen'));

  // Selector Móvil / PC + tamaños + Pantalla completa
  controls.push(el('div', { cls: 'row-between', style: 'flex-wrap:wrap;gap:6px' },
    el('div', { cls: 'row-gap' },
      el('button', { cls: S.liveDevice === 'mobile' ? 'btn primary sm' : 'btn ghost sm', type: 'button', on: { click: () => setDevice('mobile') } }, L('preview.mobile')),
      el('button', { cls: S.liveDevice === 'desktop' ? 'btn primary sm' : 'btn ghost sm', type: 'button', on: { click: () => setDevice('desktop') } }, L('preview.desktop')),
      ...presets.map(p => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.livePreset === p.id, on: { click: () => { S.livePreset = p.id; render(); } } }, p.label))
    ),
    enterFull
  ));

  const stage = el('div', { cls: 'device-stage' });
  frame.style.width = preset.w + 'px';
  frame.style.height = preset.h + 'px';
  const screen = el('div', { cls: 'device-screen' }, frame);
  const shell = S.liveDevice === 'mobile'
    ? el('div', { cls: 'device-shell is-mobile' }, el('div', { cls: 'device-notch' }), screen, el('div', { cls: 'device-homebar' }))
    : el('div', { cls: 'stack', style: 'justify-items:center;gap:0' },
        el('div', { cls: 'device-shell is-desktop' },
          el('div', { cls: 'device-chrome' },
            el('span', { cls: 'device-dots' }, el('i'), el('i'), el('i')),
            el('span', { cls: 'device-url' }, useSandbox ? (S.liveMeta?.previewId || 'sandbox') : S.liveUrl)
          ),
          screen
        ),
        el('div', { cls: 'device-stand' })
      );
  stage.append(shell);
  const fitDevice = () => {
    const padX = S.liveFull ? 16 : S.liveDevice === 'mobile' ? 38 : 30;
    const padY = S.liveFull ? 16 : S.liveDevice === 'mobile' ? 60 : 62;
    const aw = Math.max(160, stage.clientWidth - padX);
    const ah = Math.max(180, stage.clientHeight - padY);
    const sc = Math.min(aw / preset.w, ah / preset.h, 1);
    screen.style.width = Math.round(preset.w * sc) + 'px';
    screen.style.height = Math.round(preset.h * sc) + 'px';
    frame.style.transform = 'scale(' + sc + ')';
  };
  const normalBar = el('div', { cls: 'stack', style: 'gap:6px' }, ...controls);
  const exitFull = el('button', {
    cls: 'btn ghost sm', type: 'button',
    on: { pointerdown: keepFrameFocus, click: () => setFull(false, exitFull, enterFull) }
  }, L('preview.exitFull'));
  const fullBar = el('div', { cls: 'live-full-bar' }, exitFull,
    ...['mobile', 'desktop'].map(device => el('button', {
      cls: S.liveDevice === device ? 'btn primary sm' : 'btn ghost sm',
      type: 'button', on: { click: () => setDevice(device) }
    }, L('preview.' + device))),
    inspectButton('margin-left:auto')
  );
  const wrap = el('div', { cls: 'live-wrap' }, normalBar, fullBar, stage);
  function setFull(full, trigger, focusTarget) {
    const moveFocus = trigger && document.activeElement === trigger;
    S.liveFull = full;
    normalBar.style.display = full ? 'none' : '';
    fullBar.style.display = full ? '' : 'none';
    wrap.classList.toggle('live-full', full);
    stage.classList.toggle('live-full-body', full);
    fitDevice();
    if (moveFocus) focusTarget.focus({ preventScroll: true });
  }

  vp.replaceChildren(wrap);
  refreshInspector();
  setFull(S.liveFull);
  if (typeof ResizeObserver === 'function') {
    const observer = new ResizeObserver(() => {
      if (wrap.isConnected) fitDevice();
      else observer.disconnect();
    });
    observer.observe(stage);
  }
}



const visualAnnotator = createVisualAnnotator({
  onStart: detachLiveInspector,
  onStop: () => attachLiveInspector(S.liveFrame),
  el, L, toast, micButton,
  getContext: () => {
    const activeTk = (S.proj?.tickets || []).find(t => t.id === S.tid) || null;
    return {
      accountId: S.user?.uid || S.user?.email || 'anon',
      projectId: S.proj?.project?.id || '',
      projectName: S.proj?.project?.name || '',
      ticketId: activeTk?.id || '',
      ticketTitle: activeTk?.title || '',
      observed: activeTk?.evidences?.[0]?.observed || '',
      expected: activeTk?.goal || '',
      criteria: Array.isArray(activeTk?.criteria) ? activeTk.criteria : [],
      ticketType: activeTk?.ticketType || 'general',
      meta: activeTk?.meta || null,
      view: S.view,
      path: S.liveUrl || location.pathname,
      lang
    };
  },
  onCreateTicket: preset => {
    if (!S.proj) return toast(L('inspect.open'));
    modalNuevoTicket({ ...(preset || {}), ...(S.view === 'vivo' ? { fromVisor: true } : {}) });
  }
});
const katuCtl = createKatuController({
  el, L,
  micButton: typeof micButton === 'function' ? micButton : null,
  onAction: (action, targetId) => {
    if (action === 'openTicket' && targetId && S.proj) {
      S.view = 'proyecto'; S.tid = targetId; S.face = 'obj'; S.projFilter = 'all';
      render({ focusTicket: true });
    } else if (action === 'filterBlocked' && S.proj) {
      S.view = 'proyecto'; S.projFilter = 'blocked';
      if (targetId) S.tid = targetId;
      render({ focusTicket: true });
    } else if (action === 'projectMap' && S.proj) {
      S.view = 'proyecto'; S.projView = 'map';
      render({ resetScroll: true });
    } else if (action === 'platformMap') {
      go('mapa');
    } else if (action === 'newTask' && S.proj) {
      modalNuevoTicket();
    } else if (action === 'newProject') {
      modalNuevoProyecto();
    } else if (action === 'openDrive') {
      S.agentMode = 'drive'; go('agentes');
    } else if (action === 'openPreview') {
      go('vivo');
    } else if (action === 'toggleDevice') {
      S.liveDevice = S.liveDevice === 'desktop' ? 'mobile' : 'desktop';
      go('vivo');
    } else if (action === 'faq' && typeof modalFaq === 'function') {
      modalFaq();
    }
  }
});
function syncKatu() {
  katuCtl.update({
    enabled: S.katuOn !== false,
    loggedIn: !!(S.user && S.user.emailVerified),
    view: S.view,
    proj: S.proj,
    projects: S.projects,
    online: navigator.onLine !== false,
    liveFull: !!S.liveFull
  });
}

let lastUserTouchAt = Date.now();
let hydrateTimer = null;
const touchActivity = () => { lastUserTouchAt = Date.now(); };
window.addEventListener('pointerdown', touchActivity, { passive: true });
window.addEventListener('keydown', touchActivity, { passive: true });

function computeHydrateDelayMs(proj) {
  const cad = proj?.project?.mailbox?.cadence || { activeSec: 90, idleMin: 15, sleepHours: 2 };
  const idleAge = Date.now() - lastUserTouchAt;
  const activeMs = Math.max(15, Number(cad.activeSec) || 90) * 1000;
  const idleMs = Math.max(1, Number(cad.idleMin) || 15) * 60000;
  const sleepMs = Math.max(1, Number(cad.sleepHours) || 2) * 3600000;
  if (idleAge <= idleMs) return activeMs;
  if (idleAge <= sleepMs) return idleMs;
  return sleepMs;
}

let hydrateFailCount = 0;
function hasRemoteAutoSync(proj) {
  const mb = proj?.project?.mailbox;
  return Boolean(mb?.enabled || mb?.folderId || mb?.lastSyncAt || (Array.isArray(S.bridgeKeys) && S.bridgeKeys.length));
}
function scheduleAutoHydrate() {
  clearTimeout(hydrateTimer);
  if (!S.proj || !S.user?.emailVerified || !hasRemoteAutoSync(S.proj) || hydrateFailCount >= 3) return;
  const delay = computeHydrateDelayMs(S.proj) * Math.min(4, 1 + hydrateFailCount);
  hydrateTimer = setTimeout(async () => {
    const busy = document.hidden || !navigator.onLine || S.view !== 'proyecto' || !S.proj
      || document.getElementById('modal-root')?.children.length > 0
      || visualAnnotator?.isActive?.()
      || ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName);
    if (!busy) {
      try {
        const pid = S.proj.project.id;
        const fresh = await syncApi({ action: 'abrirProyectoEdt', projectId: pid });
        hydrateFailCount = 0;
        const prevSig = JSON.stringify([S.proj.tickets, S.proj.events?.length, S.proj.project?.mailbox?.lastSyncAt]);
        const nextSig = JSON.stringify([fresh.tickets, fresh.events?.length, fresh.project?.mailbox?.lastSyncAt]);
        if (prevSig !== nextSig) {
          saveLocalCache('project', fresh, pid);
          applyOpenedProject(fresh, true);
        }
      } catch { hydrateFailCount += 1; }
    }
    scheduleAutoHydrate();
  }, delay);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && S.proj) { hydrateFailCount = 0; scheduleAutoHydrate(); } });
window.addEventListener('online', () => { syncKatu(); if (S.proj) void sincronizarPendientesOffline(true); });
window.addEventListener('offline', syncKatu);

function go(v) { S.liveFull = false; document.getElementById('edt-live-full')?.remove(); S.view = v; render({ resetScroll: true }); }
function render(opts = {}) {
  const vp = $('viewport'), act = $('hdr-actions'); act.replaceChildren();
  $('btn-back').hidden = S.view === 'inicio';
  if (S.view === 'proyecto' && S.proj) {
    bind($('hdr-title'),'text',S.proj.project.name);
    bind($('hdr-sub'),'text',L(S.proj.tickets.length===1?'nav.one':'nav.count',{count:S.proj.tickets.length}));
    act.append(
      el('button', { cls: 'btn primary sm', type: 'button', on: { click: modalNuevoTicket } }, L('nav.add')),
      el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => abrirProyecto(S.proj.project.id, true) } }, L('nav.sync'))
    );
  } else {
    bind($('hdr-title'),'text',S.view === 'agentes' ? L('nav.team') : S.view === 'vivo' ? L('preview.title') : S.view === 'mapa' ? L('map.platformTitle') : 'EDT Studio');
    bind($('hdr-sub'),'text',S.view === 'mapa' ? L('map.platformSub') : L('nav.workspace'));
  }
  act.append(
    el('button', { cls: 'btn ghost hdr-icon', type: 'button', 'aria-label': L('ann.helpBtn'), title: L('ann.helpBtn'), on: { click: () => visualAnnotator.isActive() ? visualAnnotator.stop() : visualAnnotator.start() } }, '?'),
    el('button', { cls: 'btn ghost hdr-icon', type: 'button', 'aria-label': L('nav.history'), on: { click: modalHistorial } },
      svgIcon(['M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9', 'M13.73 21a2 2 0 0 1-3.46 0']),
      (S.proj?.events?.length ? el('i', { cls: 'hdr-dot' }) : false)
    ),
    el('button', { cls: 'btn ghost hdr-icon', type: 'button', 'aria-label': L('account.title'), on: { click: modalCuenta } },
      svgIcon(['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 21v-2a8 8 0 0 1 16 0v2'])
    )
  );
  for (const b of $('dock').querySelectorAll('button')) {
    if (b.dataset.nav === S.view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  vp.classList.remove('is-proj-zero');
  if (S.view === 'inicio') renderInicio(vp);
  else if (S.view === 'proyecto') renderProyecto(vp);
  else if (S.view === 'agentes') renderAgentes(vp);
  else if (S.view === 'mapa') {
    vp.replaceChildren(renderPlatformMap({
      el, L,
      ctx: { projects: S.projects, user: S.user, katuOn: S.katuOn !== false, bridgeKeys: S.bridgeKeys || [], theme: S.theme, lang, online: navigator.onLine !== false },
      mode: S.mapMode,
      selectedStation: S.platStation,
      onSelectStation: k => { S.platStation = k; },
      onMode: m => { S.mapMode = m; try { localStorage.setItem('edt_map_mode', m); } catch {} render(); },
      onAction: act => {
        if (act === 'account') modalCuenta();
        else if (act === 'projects') go('inicio');
        else if (act === 'team') go('agentes');
        else if (act === 'drive') { S.agentMode = 'drive'; go('agentes'); }
        else if (act === 'preview') go('vivo');
      }
    }));
  }
  else renderVivo(vp);
  if (opts.resetScroll) vp.scrollTop = 0;
  else if (opts.focusTicket) document.getElementById("edt-active-ticket")?.scrollIntoView({ behavior: "smooth", block: "start" });
  syncKatu();
}

function saveLocalCache(kind, val, projectId = '') {
  const uid = S.user?.uid || '';
  const key = kind === 'projects' ? cacheKeyForProjects(uid) : cacheKeyForProject(uid, projectId);
  return saveScopedCache(localStorage, key, val, { uid, projectId });
}
function readLocalCache(kind, projectId = '') {
  const uid = S.user?.uid || '';
  const key = kind === 'projects' ? cacheKeyForProjects(uid) : cacheKeyForProject(uid, projectId);
  return readScopedCache(localStorage, key, { expectedUid: uid, expectedProjectId: projectId });
}

function applyOpenedProject(data, silent) {
  const _q = readOfflineQueue(localStorage, offlineUid(), data?.project?.id);
  S.proj = _q.length ? applyOpsToProject(data, _q) : data;
  S.invites = []; S.invitesLoaded = false; S.selExec = ''; S.selTask = ''; S.liveHtml = ''; S.liveMeta = null; S.liveSlot = '';
  if (!silent) {
    S.view = 'proyecto';
    S.collapsedMods = {};
    const tks = S.proj?.tickets || [];
    if (tks.length > 10) {
      const firstPath = parseModulePath(tks[0]?.mission);
      const keep = new Set(firstPath.map((_, i) => firstPath.slice(0, i + 1).join(' / ')));
      for (const t of tks) {
        const segs = parseModulePath(t.mission);
        for (let i = 0; i < segs.length; i++) {
          const p = segs.slice(0, i + 1).join(' / ');
          if (!keep.has(p)) S.collapsedMods[p] = true;
        }
      }
    }
  }
  render({ resetScroll: !silent });
  scheduleAutoHydrate();
}

async function abrirProyecto(id, silent = false) {
  if (S.localMode) {
    const localData = await localStore.getProject(id);
    if (localData) { applyOpenedProject(localData, silent); return; }
    toast(L('error.project'));
    return;
  }
  if (!silent) toast(L('project.opening'));
  try {
    const data = await syncApi({ action: 'abrirProyectoEdt', projectId: id });
    saveLocalCache('project', data, id);
    applyOpenedProject(data, silent);
  } catch (e) {
    const cached = readLocalCache('project', id);
    if (cached) {
      applyOpenedProject(cached, silent);
      toast(L('map.offlineCache'));
      return;
    }
    toast(issue(e, 'error.project'));
  }
}

async function cargarEntrada(openId = null) {
  if (S.localMode) {
    S.projects = await localStore.listProjects();
    $('auth-view').hidden = true; $('app-shell').hidden = false;
    if (openId) await abrirProyecto(openId); else render();
    return;
  }
  bind($('auth-msg'), 'text', L('auth.loading'));
  try {
    const d = await syncApi({ action: 'abrirEntradaEdt' });
    S.projects = d.proyectos || [];
    saveLocalCache('projects', S.projects);
    $('auth-view').hidden = true; $('app-shell').hidden = false;
    if (openId) await abrirProyecto(openId); else render();
  } catch (e) {
    const cached = readLocalCache('projects');
    if (Array.isArray(cached) && cached.length) {
      S.projects = cached;
      $('auth-view').hidden = true; $('app-shell').hidden = false;
      toast(L('map.offlineCache'));
      if (openId) await abrirProyecto(openId); else render();
      return;
    }
    $('auth-view').hidden = false; $('app-shell').hidden = true;
    $('auth-actions').hidden = true; $('auth-err-box').hidden = false;
    bind($('auth-msg'), 'text', issue(e, 'error.workspace'));
  }
}

$('btn-back').onclick = () => go('inicio');
for (const b of $('dock').querySelectorAll('button')) b.onclick = () => go(b.dataset.nav);
let cloudBootPromise = null;
function ensureCloudBoot() {
  if (cloudBootPromise) return cloudBootPromise;
  cloudBootPromise = bootFirebase(u => {
    if (S.localMode) return;
    const prevUid = S.user?.uid || '';
    clearLegacyUnscopedCache(localStorage);
    if (!u || (prevUid && prevUid !== u.uid)) {
      if (prevUid) clearAccountCache(localStorage, prevUid);
      S.projects = []; S.proj = null; S.tid = null; S.mapPage = 1; S.mapSearch = ''; S.refTab = 'list'; lienzoStore.clear();
    }
    S.user = u;
    if (!u) { $('app-shell').hidden = true; $('auth-view').hidden = false; $('auth-actions').hidden = false; $('auth-err-box').hidden = true; bind($('auth-msg'),'text',''); syncKatu(); return; }
    if (!u.emailVerified) { $('app-shell').hidden = true; $('auth-view').hidden = false; $('auth-actions').hidden = true; $('auth-err-box').hidden = false; bind($('auth-msg'),'text',L('auth.verify')); return; }
    cargarEntrada();
  }).catch(e => {
    cloudBootPromise = null;
    if (S.localMode) return;
    $('auth-actions').hidden = false;
    $('auth-err-box').hidden = true;
    bind($('auth-msg'), 'text', navigator.onLine === false
      ? (lang === 'en' ? 'Offline · Use 100% local mode or retry when back online.' : 'Sin conexión · Usa el modo 100 % local o reintenta cuando vuelva internet.')
      : issue(e, 'error.boot'));
  });
  return cloudBootPromise;
}

async function entrarModoLocal() {
  const ok = await pedirDesbloqueoLocal();
  if (!ok) {
    $('app-shell').hidden = true; $('auth-view').hidden = false; $('auth-actions').hidden = false;
    return;
  }
  const prof = await localStore.saveProfile({});
  S.localMode = true;
  try { localStorage.setItem('edt.mode', 'local'); } catch {}
  S.projects = []; S.proj = null; S.tid = null; S.view = 'inicio';
  S.user = { uid: prof.uid || 'local-sovereign', email: prof.alias || 'Modo 100 % Local', displayName: prof.alias || 'Usuario Local', emailVerified: true, isLocal: true };
  await cargarEntrada();
}

function salirModoLocal() {
  S.localMode = false;
  try { localStorage.removeItem('edt.mode'); } catch {}
  S.projects = []; S.proj = null; S.tid = null; S.user = null;
  $('app-shell').hidden = true; $('auth-view').hidden = false; $('auth-actions').hidden = false; $('auth-err-box').hidden = true;
  bind($('auth-msg'), 'text', '');
  syncKatu();
  if (navigator.onLine !== false) void ensureCloudBoot();
}

$('btn-offline-enter')?.addEventListener('click', () => { void entrarModoLocal(); });
$('btn-google').onclick = async () => { if (location.hostname === 'edt.local.geokatu.com' && typeof window.KatuNearby?.openCloudMode === 'function') { window.KatuNearby.openCloudMode(); return; } bind($('auth-msg'),'text',L('auth.googleWait')); try { await ensureCloudBoot(); await loginGoogle(); } catch (e) { bind($('auth-msg'),'text',issue(e,'error.google')); } };
$('btn-toggle-reg').onclick = () => { S.regMode = !S.regMode; bind($('btn-email-go'),'text',S.regMode ? L('auth.create') : L('auth.signin')); bind($('btn-toggle-reg'),'text',S.regMode ? L('auth.existing') : L('auth.register')); };
$('form-email').onsubmit = async e => { e.preventDefault(); bind($('auth-msg'),'text',L('auth.wait')); try { await ensureCloudBoot(); if (S.regMode) { await registerEmail($('in-email').value, $('in-pass').value); bind($('auth-msg'),'text',L('auth.created')); } else await loginEmail($('in-email').value, $('in-pass').value); } catch (err) { bind($('auth-msg'),'text',issue(err,'error.auth')); } };
$('btn-retry').onclick = () => { if (S.localMode) void cargarEntrada(); else void ensureCloudBoot().then(() => cargarEntrada()); };
$('btn-auth-out').onclick = () => { if (S.localMode) salirModoLocal(); else logout(); };

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register('/edt/sw-edt.js', { scope: '/edt' }).catch(() => {});
}

let savedMode = '';
try { savedMode = localStorage.getItem('edt.mode') || ''; } catch {}
if (savedMode === 'local' || location.hostname === 'edt.local.geokatu.com') {
  void entrarModoLocal();
} else if (navigator.onLine === false) {
  $('app-shell').hidden = true; $('auth-view').hidden = false; $('auth-actions').hidden = false; $('auth-err-box').hidden = true;
  bind($('auth-msg'), 'text', lang === 'en' ? 'Offline · Use 100% local mode or retry when back online.' : 'Sin conexión · Usa el modo 100 % local o reintenta cuando vuelva internet.');
} else {
  void ensureCloudBoot();
}

$('btn-reset-pass')?.addEventListener('click', async () => {
  const em = $('in-email')?.value?.trim();
  if (!em) return toast(L('auth.enterEmail'));
  try { await resetPassword(em); toast(L('auth.sent')); } catch (e) { toast(issue(e)); }
});

// __EDT_AGENT_ADAPTER_V1__ · Control JSON directo de EDT (caja negra auditable, 0 DOM)
if (typeof window !== 'undefined') {
  const registrarEdtEnBus = (bus) => {
    if (!bus || typeof bus.registerModule !== 'function') return;
    bus.registerModule('edt', {
      version: '1.1',
      descripcion: 'Caja negra auditable de proyectos, tickets por tipo, gramatica de flags y cierre diario.',
      flagsRecomendados: ['EDT', 'CREAR', 'ACTUALIZAR', 'CERRAR', 'CIERRE_DIARIO', 'OFFLINE', 'NUBE', 'VERIFICADO'],
      opsMeta: {
        'proyectos.listar': { datos: 'ninguno', salida: 'Lista compacta de proyectos/carpetas disponibles' },
        'proyecto.abrir': { datos: '{ projectId }', salida: 'Abre proyecto/carpeta en memoria' },
        'tickets.listar': { datos: '{ state?, type?, limit? }', salida: 'Lista compacta de tickets del proyecto abierto' },
        'ticket.leer': { datos: '{ ticketId }', salida: 'Detalle estructurado de un ticket' },
        'ticket.actualizar': { datos: '{ ticketId, patch, comment? }', salida: 'Actualiza ticket (offline o nube) con diff' },
        'ticket.flags': { datos: '{ ticketId, flags: string[], nota?, patch? }', salida: 'Registra huella traducida ($0 IA) y cadena SHA-256' },
        'cierre.consolidar': { datos: '{ fecha?, nota? }', salida: 'Consolida resumen diario de tickets en un bloque auditable' }
      },
      state: () => ({
        localMode: Boolean(S.localMode),
        view: S.view || 'inicio',
        projectId: S.proj?.project?.id || null,
        projectName: S.proj?.project?.nombre || null,
        totalProjects: Array.isArray(S.projects) ? S.projects.length : 0,
        totalTickets: Array.isArray(S.proj?.tickets) ? S.proj.tickets.length : 0,
        ticketActivo: S.tid || null
      }),
      handlers: {
        'proyectos.listar': () => ({
          ok: true,
          resumen: (S.projects || []).map((pr) => ({
            id: pr.id,
            nombre: pr.nombre || pr.id,
            abierto: Boolean(S.proj?.project?.id === pr.id)
          })),
          flags: ['EDT', 'AUDITAR', 'VERIFICADO']
        }),
        'proyecto.abrir': async (datos) => {
          const pid = String(datos?.projectId || '').trim();
          if (!pid) return { ok: false, resumen: { error: 'PROJECT_ID_REQUERIDO' } };
          const previo = S.proj?.project?.id || null;
          await abrirProyecto(pid);
          return {
            ok: Boolean(S.proj && S.proj.project && S.proj.project.id === pid),
            antes: { projectId: previo },
            despues: { projectId: S.proj?.project?.id || null },
            resumen: S.proj?.project ? { id: S.proj.project.id, nombre: S.proj.project.nombre, tickets: (S.proj.tickets || []).length } : { error: 'NO_ABIERTO' },
            flags: ['EDT', 'ACTUALIZAR', 'VERIFICADO']
          };
        },
        'tickets.listar': (datos) => {
          if (!S.proj) return { ok: false, resumen: { error: 'SIN_PROYECTO_ABIERTO' } };
          const stFilter = datos?.state ? String(datos.state) : '';
          const tpFilter = datos?.type ? String(datos.type) : '';
          const limit = Math.max(1, Math.min(200, Number(datos?.limit) || 50));
          const items = (S.proj.tickets || [])
            .filter((t) => (!stFilter || t.state === stFilter) && (!tpFilter || t.type === tpFilter || t.tipo === tpFilter))
            .slice(0, limit)
            .map((t) => ({
              id: t.id,
              titulo: String(t.title || t.titulo || '').slice(0, 100),
              state: t.state || 'pendiente',
              type: t.type || t.tipo || 'general',
              revision: Number(t.revision || 1)
            }));
          return {
            ok: true,
            resumen: { projectId: S.proj.project?.id || null, total: items.length, items },
            flags: ['EDT', 'AUDITAR', 'VERIFICADO']
          };
        },
        'ticket.leer': (datos) => {
          if (!S.proj) return { ok: false, resumen: { error: 'SIN_PROYECTO_ABIERTO' } };
          const tid = String(datos?.ticketId || S.tid || '').trim();
          const t = (S.proj.tickets || []).find((x) => x.id === tid);
          if (!t) return { ok: false, resumen: { error: 'TICKET_NO_ENCONTRADO', ticketId: tid } };
          return { ok: true, resumen: t, flags: ['EDT', 'AUDITAR', 'VERIFICADO'] };
        },
        'ticket.actualizar': async (datos) => {
          if (!S.proj) return { ok: false, resumen: { error: 'SIN_PROYECTO_ABIERTO' } };
          const tid = String(datos?.ticketId || S.tid || '').trim();
          const cur = (S.proj.tickets || []).find((x) => x.id === tid);
          if (!cur) return { ok: false, resumen: { error: 'TICKET_NO_ENCONTRADO', ticketId: tid } };
          const patch = Object.assign({}, datos?.patch && typeof datos.patch === 'object' ? datos.patch : {});
          if (datos?.comment) patch.comment = String(datos.comment).slice(0, 400);
          const antes = { state: cur.state || null, revision: Number(cur.revision || 1) };
          const ok = await guardarTicket(tid, patch, 'Actualizado via JSON');
          const after = (S.proj.tickets || []).find((x) => x.id === tid) || cur;
          const despues = { state: after.state || null, revision: Number(after.revision || 1) };
          return {
            ok: Boolean(ok),
            antes,
            despues,
            resumen: { ticketId: tid, state: despues.state, revision: despues.revision },
            flags: ['EDT', 'ACTUALIZAR', S.localMode ? 'OFFLINE' : 'NUBE', 'AUTO_AGENTE']
          };
        },
        'ticket.flags': async (datos, ctx) => {
          const flags = Array.isArray(datos?.flags) && datos.flags.length ? datos.flags : ctx.flags;
          const trad = ctx.bus.describeFlags(flags, 'ticket.flags');
          if (!trad.orden.length) return { ok: false, resumen: { error: 'FLAGS_REQUERIDOS' } };
          const tid = String(datos?.ticketId || ctx.ticketId || S.tid || '').trim();
          const nota = datos?.nota ? ' · ' + String(datos.nota).slice(0, 180) : '';
          const lineaHuella = '[' + trad.huella + '] ' + trad.texto + nota;
          let guardadoEnTicket = false;
          if (S.proj && tid && (S.proj.tickets || []).some((x) => x.id === tid)) {
            const patch = Object.assign({}, datos?.patch && typeof datos.patch === 'object' ? datos.patch : {}, { comment: lineaHuella });
            guardadoEnTicket = Boolean(await guardarTicket(tid, patch, 'Huella registrada'));
          }
          return {
            ok: true,
            resumen: { ticketId: tid || null, guardadoEnTicket, lineaHuella },
            flags: trad.orden
          };
        },
        'cierre.consolidar': (datos) => {
          const fecha = String(datos?.fecha || new Date().toISOString().slice(0, 10)).slice(0, 10);
          const tks = Array.isArray(S.proj?.tickets) ? S.proj.tickets : [];
          const porEstado = {};
          for (const t of tks) {
            const st = String(t.state || 'sin_estado');
            porEstado[st] = (porEstado[st] || 0) + 1;
          }
          return {
            ok: true,
            resumen: {
              fecha,
              projectId: S.proj?.project?.id || null,
              totalTickets: tks.length,
              porEstado,
              nota: datos?.nota ? String(datos.nota).slice(0, 240) : null
            },
            flags: ['EDT', 'CIERRE_DIARIO', S.localMode ? 'OFFLINE' : 'NUBE', 'VERIFICADO']
          };
        }
      }
    });
  };
  if (window.GEOKATU_AGENT) registrarEdtEnBus(window.GEOKATU_AGENT);
  else {
    window.__GEOKATU_AGENT_QUEUE__ = window.__GEOKATU_AGENT_QUEUE__ || [];
    window.__GEOKATU_AGENT_QUEUE__.push(registrarEdtEnBus);
  }
}

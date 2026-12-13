import { getLang, setLang, t, tCount, stateLabel, applyStaticI18n } from './i18n.mjs';
import { bootFirebase, loginGoogle, loginEmail, registerEmail, resetPassword, resendVerification, logout, syncApi, agentLink, agentRun, bridgeKeys } from './api.mjs';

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
    "file.empty": "No file selected",
    "auto.activity": "Tipo de proyecto",
    "auto.goal": "Objetivo",
    "auto.result": "Resultado esperado",
    "auto.pending": "Por definir con el propietario del proyecto.",
    "auto.title": "Definir el alcance y el primer paso",
    "auto.criteria": "Acordar con el propietario cómo comprobar el resultado.",
    "auth.required": "Completa este campo.",
    "error.copyCode": "No pudimos copiar el código. Selecciónalo y cópialo manualmente."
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
    "error.copyCode": "Couldn’t copy the code. Select it and copy it manually."
  }
};
try {
  const resp = await fetch(new URL('./EDT-Studio.es-en.json?v=lang1', import.meta.url), { cache: 'no-cache', signal: AbortSignal.timeout(2500) });
  if (resp.ok) {
    const catalog = await resp.json();
    const vars = str => JSON.stringify(str.match(/\{\w+\}/g)?.sort() || []);
    if (['es', 'en'].every(l => Object.keys(dictionary[l]).every(k => typeof catalog[l]?.[k] === 'string' && catalog[l][k].trim() && vars(catalog[l][k]) === vars(dictionary[l][k])))) dictionary = catalog;
  }
} catch {}
let lang = 'es';
try { if (localStorage.getItem('edt.language') === 'en') lang = 'en'; } catch {}
const readLabel = v => typeof v === 'function' ? v() : String(v);
const L = (key, args = {}) => () => dictionary[lang][key].replace(/\{(\w+)\}/g, (_, k) => readLabel(args[k]));
function issue(e, fallback = 'error.generic') {
  const code = e?.code || e?.message;
  const known = { 'auth/invalid-email': 'email', 'auth/weak-password': 'password', 'auth/invalid-credential': 'credentials', 'auth/invalid-login-credentials': 'credentials', 'auth/wrong-password': 'credentials', 'auth/user-not-found': 'credentials', 'auth/email-already-in-use': 'used', 'auth/too-many-requests': 'busy', 'auth/network-request-failed': 'offline', 'auth/popup-closed-by-user': 'cancel', 'NO_AUTENTICADO': 'session', 401: 'session', 403: 'denied', 404: 'missing', 409: 'conflict', 429: 'busy' };
  const key = (Object.hasOwn(known, code) && known[code]) || known[e?.status];
  return L(!navigator.onLine ? 'error.offline' : key ? 'error.' + key : e instanceof SyntaxError && fallback === 'error.import' ? 'error.json' : fallback);
}
const redraw = new WeakMap();
function bind(node, slot, label) {
  let map = redraw.get(node);
  if (!map) redraw.set(node, map = new Map());
  const apply = () => { const text = readLabel(label); if (slot === 'text') node.textContent = text; else node.setAttribute(slot, text); };
  if (typeof label === 'function') map.set(slot, apply); else map.delete(slot);
  apply();
}
function localizedText(label) {
  const n = document.createTextNode('');
  bind(n, 'text', label);
  return n;
}
function switchLang() {
  lang = lang === 'es' ? 'en' : 'es';
  try { localStorage.setItem('edt.language', lang); } catch {}
  for (const input of document.querySelectorAll('#form-email input')) input.setCustomValidity('');
  document.documentElement.lang = lang;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
  let n; while ((n = walker.nextNode())) redraw.get(n)?.forEach(fn => fn());
}
function languageButton() {
  const b = document.createElement('button'); b.className = 'lang-toggle'; b.type = 'button';
  bind(b, 'aria-label', L('language.switch')); bind(b, 'title', L('language.switch'));
  bind(b, 'text', () => lang === 'es' ? 'EN' : 'ES'); b.addEventListener('click', switchLang); return b;
}
document.documentElement.lang = lang;
document.querySelectorAll('[data-msg]').forEach(n => bind(n, 'text', L(n.dataset.msg)));
document.querySelectorAll('[data-ph]').forEach(n => { for (const attr of ['placeholder', 'aria-label']) bind(n, attr, L(n.dataset.ph)); });
document.querySelectorAll('[data-label]').forEach(n => bind(n, 'aria-label', L(n.dataset.label)));
for (const sel of ['.brand', '.topbar']) document.querySelector(sel)?.append(languageButton());
function goalView(text) {
  const match = /^Actividad: (Negocio|Crear web|Contenido|Organización|Otro)\nObjetivo: ([\s\S]*?)\nResultado verificable: ([\s\S]*)$/.exec(text || '');
  if (!match) return text;
  const category = ['business', 'website', 'content', 'organization', 'other'][CATS.indexOf(match[1])];
  const result = match[3] === 'por acordar con el propietario.' ? L('auto.pending') : match[3];
  return () => [L('auto.activity')() + ': ' + L('category.' + category)(), L('auto.goal')() + ': ' + match[2], L('auto.result')() + ': ' + readLabel(result)].join('\n');
}
function diagnostic(t) {
  return t?.id === 'diagnostico' && t.title === 'Aclarar alcance y primer paso' && typeof goalView(t.goal) === 'function';
}
function taskTitle(t) { return diagnostic(t) ? L('auto.title') : t.title || t.id; }
for (const input of document.querySelectorAll('#form-email input')) {
  input.addEventListener('invalid', () => { input.setCustomValidity(''); input.setCustomValidity(L(input.validity.typeMismatch ? 'error.email' : 'auth.required')()); });
  input.addEventListener('input', () => input.setCustomValidity(''));
}

const $ = id => document.getElementById(id);
const EST = { pendiente: L('state.pending'), activo: L('state.active'), revision: L('state.review'), bloqueado: L('state.blocked'), aprobado: L('state.approved') };
const CATS = ['Negocio', 'Crear web', 'Contenido', 'Organización', 'Otro'];
const S = {
  user: null, view: 'inicio', projects: [], proj: null, tid: null, face: 'obj',
  agentMode: 'owner', invites: [], lastCode: '', selExec: '', selTask: '',
  grants: [], execCtx: null, execTask: '', lease: null, regMode: false, invitesLoaded: false, liveUrl: '/pos', editMode: false, refs: [], liveSlot: '', liveHtml: '', liveMeta: null, liveSession: '', liveFrame: null,
  theme: localStorage.getItem('edt_theme') || 'dark'
};

document.documentElement.dataset.theme = S.theme;
let toastTimer;
function toast(msg) {
  const t = $('toast'); bind(t, 'text', msg); t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 2800);
}
function el(tag, attrs = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (typeof v === 'function' && ['title', 'placeholder', 'aria-label'].includes(k)) { bind(n, k, v); if (k === 'placeholder') bind(n, 'aria-label', v); }
    else if (k === 'cls') n.className = v;
    else if (k === 'on') for (const [ev, fn] of Object.entries(v)) n.addEventListener(ev, fn);
    else if (k.startsWith('data-') || k.startsWith('aria-')) n.setAttribute(k, String(v));
    else n[k] = v;
  }
  for (const c of kids.flat()) if (c != null && c !== false) n.append(c.nodeType ? c : localizedText(c));
  return n;
}
function appendNodes(parent, ...nodes) {
  for (const n of nodes.flat()) if (n != null && n !== false) parent.append(n.nodeType ? n : document.createTextNode(String(n)));
}
function toggleLang() {
  setLang(getLang() === "es" ? "en" : "es");
  applyStaticI18n();
  if (S.user) render();
}
function openModal(title, bodyNode) {
  const root = $('modal-root');
  const close = () => { root.hidden = true; root.replaceChildren(); };
  const sheet = el('div', { cls: 'modal-sheet stack' },
    el('div', { cls: 'row-between' }, el('h2', { style: 'margin:0' }, title), languageButton(), el('button', { cls: 'btn sm ghost', type: 'button', on: { click: close } }, L('common.close'))),
    bodyNode
  );
  root.onclick = e => { if (e.target === root) close(); };
  root.replaceChildren(sheet); root.hidden = false;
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

function modalNuevoProyecto() {
  let cat = 'Negocio';
  const chips = el('div', { cls: 'chips' });
  const paintCats = () => chips.replaceChildren(...CATS.map(c =>
    el('button', { cls: 'chip', type: 'button', 'aria-pressed': c === cat, on: { click: () => { cat = c; paintCats(); } } }, c)
  ));
  paintCats();
  const goal = el('textarea', { placeholder: '¿Qué quieres lograr? Ej: Lanzar el catálogo de mi tienda…' });
  const succ = el('input', { type: 'text', placeholder: '¿Cómo sabrás que se logró? (opcional)' });
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    if (!goal.value.trim()) return toast('Describe tu objetivo primero');
    btn.disabled = true;
    try {
      const r = await syncApi({ action: 'crearProyectoEdt', draft: { draftId: crypto.randomUUID(), activity: cat, goal: goal.value.trim(), success: succ.value.trim() } });
      close(); toast('Proyecto creado'); await cargarEntrada(r.projectId);
    } catch (e) { toast('Error: ' + e.message); btn.disabled = false; }
  } } }, 'Crear proyecto');
  const close = openModal('Nuevo proyecto', el('div', { cls: 'stack' }, el('h3', {}, 'Tipo de proyecto'), chips, goal, succ, btn));
}

function modalImportarPlan() {
  const area = el('textarea', { placeholder: 'Pega aquí el JSON EDT/1 (type: "plan")…', style: 'min-height:130px;font-family:monospace;font-size:13px' });
  const fileIn = el('input', { type: 'file', accept: '.json,application/json', on: { change: async () => { if (fileIn.files[0]) area.value = await fileIn.files[0].text(); } } });
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    btn.disabled = true;
    try {
      const plan = JSON.parse(area.value);
      const r = await syncApi({ action: 'importarPlanEdt', plan });
      close(); toast(`Plan listo (${r.count} tickets)`); await cargarEntrada(r.projectId);
    } catch (e) { toast('JSON inválido: ' + e.message); btn.disabled = false; }
  } } }, 'Importar plan EDT/1');
  const close = openModal('Importar plan JSON', el('div', { cls: 'stack' }, el('p', { cls: 'muted' }, 'Selecciona un archivo .json o pega el plan directamente.'), fileIn, area, btn));
}
function modalNuevoTicket(preset = null) {
  if (!S.proj) return;
  const idIn = el('input', { type: 'text', placeholder: 'Código opcional (ej. GK-01)' });
  const tit = el('input', { type: 'text', value: preset?.title || '', placeholder: 'Título breve de la misión' });
  const goal = el('textarea', { value: preset?.goal || '', placeholder: 'Objetivo y detalles técnicos…' });
  const crit = el('textarea', { placeholder: 'Criterios de cierre (uno por línea)' });
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    if (!tit.value.trim()) return toast('Escribe un título');
    btn.disabled = true;
    try {
      const criteria = crit.value.split('\n').map(x => x.trim()).filter(Boolean);
      const r = await syncApi({ action: 'crearTicketEdt', projectId: spaceId(), ticket: { id: idIn.value.trim() || undefined, title: tit.value.trim(), goal: goal.value.trim(), mission: 'Misión', criteria } });
      close(); S.tid = r.ticketId; toast('Ticket creado: ' + r.ticketId); await abrirProyecto(S.proj.project.id);
    } catch (e) { toast('Error: ' + e.message); btn.disabled = false; }
  } } }, 'Guardar ticket');
  const close = openModal('Nuevo ticket', el('div', { cls: 'stack' }, idIn, tit, goal, crit, btn));
}

function modalPublicarRama(cur) {
  if (!S.proj || !cur) return;
  const slug = String(cur.id || 'ticket').toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  const fileIn = el('input', { type: 'text', placeholder: 'ID del archivo .json en Drive' });
  const shaIn = el('input', { type: 'text', placeholder: 'SHA-256 esperado (64 hex)' });
  const baseIn = el('input', { type: 'text', value: 'edt-vivo', placeholder: 'Rama base' });
  const branchIn = el('input', { type: 'text', value: 'feat/' + slug, placeholder: 'Rama destino (feat/...)' });
  const msgIn = el('input', { type: 'text', value: cur.id + ': ' + (cur.title || 'Entrega'), placeholder: 'Mensaje commit' });
  const pathsIn = el('textarea', { value: (cur.files || []).join('\n'), placeholder: 'Rutas permitidas (una por línea)' });
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    const allowedPaths = pathsIn.value.split('\n').map(x => x.trim()).filter(Boolean);
    if (!fileIn.value.trim() || !shaIn.value.trim() || !branchIn.value.trim() || !allowedPaths.length) return toast('Completa ID Drive, SHA-256, rama y rutas');
    btn.disabled = true;
    try {
      const r = await syncApi({ action: 'publicarRamaEdt', projectId: spaceId(), ticketId: cur.id, fileId: fileIn.value.trim(), expectedSha256: shaIn.value.trim(), baseBranch: baseIn.value.trim() || 'edt-vivo', targetBranch: branchIn.value.trim(), commitMessage: msgIn.value.trim() || (cur.id + ': entrega'), allowedPaths });
      close(); toast('Rama publicada: ' + r.branch + ' @ ' + r.sha.slice(0, 7)); await abrirProyecto(S.proj.project.id, true);
    } catch (e) { toast('Error puente: ' + e.message); btn.disabled = false; }
  } } }, 'Confirmar publicación en GitHub');
  const close = openModal('Publicar rama · ' + cur.id, el('div', { cls: 'stack' }, el('p', { cls: 'muted', style: 'margin:0' }, 'Solo propietario. Bloquea rescate-mapas, main y rutas protegidas.'), fileIn, shaIn, baseIn, branchIn, msgIn, pathsIn, btn));
}
function modalDesplegarVivo(cur) {
  if (!S.proj || !cur) return;
  let soloValidar = true;
  const refIn = el('input', { type: 'text', value: 'edt-vivo', placeholder: 'Rama GitHub Actions' });
  const chips = el('div', { cls: 'chips' });
  const paint = () => chips.replaceChildren(
    el('button', { cls: 'chip', type: 'button', 'aria-pressed': soloValidar, on: { click: () => { soloValidar = true; paint(); } } }, 'Solo validar (Preflight)'),
    el('button', { cls: 'chip', type: 'button', 'aria-pressed': !soloValidar, on: { click: () => { soloValidar = false; paint(); } } }, 'Desplegar a vivo (/edt)')
  );
  paint();
  const btn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
    btn.disabled = true;
    try {
      const r = await syncApi({ action: 'desplegarVivoEdt', projectId: spaceId(), ticketId: cur.id, ref: refIn.value.trim() || 'edt-vivo', soloValidar });
      close(); toast((r.soloValidar ? 'Preflight disparado en ' : 'Deploy disparado en ') + r.ref); await abrirProyecto(S.proj.project.id, true);
    } catch (e) { toast('Error deploy: ' + e.message); btn.disabled = false; }
  } } }, 'Confirmar ejecución');
  const close = openModal('Desplegar a vivo · ' + cur.id, el('div', { cls: 'stack' }, el('p', { cls: 'muted', style: 'margin:0' }, 'Dispara el workflow aislado de /edt sin tocar POS, PIRO ni WhatsApp.'), chips, refIn, btn));
}
async function guardarTicket(tid, patch, msg = 'Actualizado') {
  try {
    await syncApi({ action: 'actualizarTicketEdt', projectId: spaceId(), ticketId: tid, patch });
    toast(msg); await abrirProyecto(S.proj.project.id, true);
  } catch (e) { toast('No se guardó: ' + e.message); }
}

function renderInicio(vp) {
  const list = S.projects.length
    ? el('div', { cls: 'stack' }, ...S.projects.map(p =>
        el('button', { cls: 'btn proj-card', type: 'button', on: { click: () => abrirProyecto(p.id) } },
          el('strong', {}, p.nombre || p.id), el('span', { cls: 'pill' }, 'Abrir'))
      ))
    : el('div', { cls: 'card' }, el('p', { cls: 'muted', style: 'margin:0' }, 'Aún no tienes proyectos. Crea el primero o importa un plan EDT/1.'));
  vp.replaceChildren(
    el('div', { cls: 'card stack' },
      el('p', { cls: 'eyebrow' }, 'BIENVENIDO A GEOKATU'),
      el('h1', {}, '¿Qué quieres construir hoy?'),
      el('div', { cls: 'row-gap' },
        el('button', { cls: 'btn primary', type: 'button', on: { click: modalNuevoProyecto } }, t('btn_new_proj')),
        el('button', { cls: 'btn ghost', type: 'button', on: { click: modalImportarPlan } }, t('btn_import_json'))
      )
    ),
    el('h3', { style: 'margin:10px 4px' }, t('my_projects', { n: S.projects.length })),
    list
  );
}

function renderProyecto(vp) {
  if (!S.proj) {
    vp.replaceChildren(el('div', { cls: 'card stack' }, el('h2', {}, 'Sin proyecto abierto'), el('p', { cls: 'muted' }, 'Elige uno desde Inicio para ver su riel de misiones.'), el('button', { cls: 'btn primary', type: 'button', on: { click: () => go('inicio') } }, 'Ir a Inicio')));
    return;
  }
  const { project, tickets, events } = S.proj;
  const done = tickets.filter(t => t.state === 'aprobado').length;
  const pct = tickets.length ? Math.round((done / tickets.length) * 100) : 0;
  if (!tickets.some(t => t.id === S.tid)) S.tid = tickets[0]?.id || null;
  const cur = tickets.find(t => t.id === S.tid);

  const rail = el('div', { cls: 'rail' }, ...(tickets.length ? tickets.map(t =>
    el('button', { cls: 't-card', type: 'button', 'aria-pressed': t.id === S.tid, on: { click: () => { S.tid = t.id; render(); } } },
      el('div', { cls: 'row-between' }, el('span', { cls: 't-id' }, t.id), el('span', { cls: 'pill', 'data-s': t.state }, stateLabel(t.state))),
      el('span', { cls: 't-title' }, t.title || t.id),
      t.asignado ? el('small', { cls: 'muted' }, t.responsable || 'Asignado') : false
    )
  ) : [el('p', { cls: 'muted' }, 'Sin tickets. Pulsa + Ticket arriba.')]));

  const body = [];
  if (cur) {
    const seg = el('div', { cls: 'seg' }, ...[['obj', t('tab_obj')], ['elem', t('tab_elem')], ['bit', t('tab_bit')]].map(([k, l]) =>
      el('button', { type: 'button', 'aria-pressed': S.face === k, on: { click: () => { S.face = k; render(); } } }, l)
    ));
    const faceBox = el('div', { cls: 'stack' });
    if (S.face === 'obj') {
      const stChips = el('div', { cls: 'chips' }, ...Object.keys(EST).map(k => { const l = stateLabel(k); return
        el('button', { cls: 'chip', type: 'button', 'aria-pressed': cur.state === k, on: { click: () => k !== cur.state && guardarTicket(cur.id, { state: k }, t('lbl_state') + ': ' + l) } }, l); }) );
      const cks = (cur.criteria || []).map((txt, i) => {
        const cb = el('input', { type: 'checkbox', checked: !!(cur.checks || [])[i], on: { change: () => {
          const next = (cur.criteria || []).map((_, idx) => idx === i ? cb.checked : !!(cur.checks || [])[idx]);
          guardarTicket(cur.id, { checks: next }, 'Criterio guardado');
        } } });
        return el('label', { cls: 'check-row' }, cb, el('span', {}, txt));
      });
      const reviewBar = cur.deliveryState === 'recibida' && Number.isSafeInteger(cur.execRev)
        ? el('div', { cls: 'ev-item stack' },
            el('strong', {}, 'Entrega lista para revisar' + (cur.lastDelivery?.artifact?.previewId ? ' · ' + cur.lastDelivery.artifact.previewId : '')),
            el('div', { cls: 'row-gap' },
              el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => {
                try {
                  const checks = (cur.criteria?.length ? cur.criteria : ['OK']).map(() => true);
                  await agentRun({ op: 'aprobar', spaceId: spaceId(), ticketId: cur.id, execRev: cur.execRev, checks, requestId: crypto.randomUUID() });
                  toast('Entrega aprobada'); await abrirProyecto(S.proj.project.id, true);
                } catch (e) { toast(e.message); }
              } } }, 'Me gusta (Aprobar)'),
              el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => {
                const inp = el('textarea', { placeholder: '¿Qué quieres cambiar?' });
                const okBtn = el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => {
                  if (!inp.value.trim()) return toast('Describe el cambio');
                  okBtn.disabled = true;
                  try {
                    await agentRun({ op: 'pedirAjustes', spaceId: spaceId(), ticketId: cur.id, execRev: cur.execRev, notes: inp.value.trim(), requestId: crypto.randomUUID() });
                    close(); toast('Ajustes solicitados'); await abrirProyecto(S.proj.project.id, true);
                  } catch (e) { toast(e.message); okBtn.disabled = false; }
                } } }, 'Enviar solicitud de cambio');
                const close = openModal('Pedir cambios · ' + cur.id, el('div', { cls: 'stack' }, inp, okBtn));
              } } }, 'Quiero cambiar algo')
            )
          )
        : false;
      appendNodes(faceBox, reviewBar, el('h3', {}, t('lbl_state')), stChips, el('h3', {}, t('lbl_goal')), el('p', { cls: 'prose' }, cur.goal || t('no_goal')), el('h3', {}, t('lbl_criteria')), ...(cks.length ? cks : [el('p', { cls: 'muted' }, t('no_criteria'))]));
    } else if (S.face === 'elem') {
      const items = [...(cur.files || []), ...(cur.pieces || []), ...(cur.changes || []), ...(cur.receipts || []).map(r => r.title || r)];
      const addIn = el('input', { type: 'text', placeholder: 'Añadir ruta, commit o enlace de elemento…' });
      faceBox.append(
        ...(items.length ? items.map(x => el('div', { cls: 'ev-item' }, typeof x === 'string' ? x : (x.title || x.name || ''))) : [el('p', { cls: 'muted' }, 'Aún no hay elementos registrados.')]),
        el('div', { cls: 'row-gap' }, addIn, el('button', { cls: 'btn primary sm', type: 'button', on: { click: () => { if (addIn.value.trim()) guardarTicket(cur.id, { files: [...(cur.files || []), addIn.value.trim()] }, 'Elemento añadido'); } } }, 'Añadir'))
      );
    } else {
      const txt = el('textarea', { placeholder: 'Escribe un comentario, avance o referencia de evidencia…' });
      const evs = (events || []).filter(e => e.ticketId === cur.id || e.ticket === cur.id);
      appendNodes(faceBox,
        cur.proof ? el('div', { cls: 'ev-item' }, el('small', {}, t('lbl_proof')), el('div', { cls: 'prose' }, cur.proof)) : false,
        cur.notes ? el('div', { cls: 'ev-item' }, el('small', {}, t('lbl_notes')), el('div', { cls: 'prose' }, cur.notes)) : false,
        txt,
        el('div', { cls: 'row-gap' },
          el('button', { cls: 'btn primary sm', type: 'button', on: { click: () => txt.value.trim() && guardarTicket(cur.id, { comment: txt.value.trim() }, 'Comentario guardado') } }, 'Comentar'),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => txt.value.trim() && guardarTicket(cur.id, { proof: txt.value.trim(), comment: 'Evidencia registrada' }, 'Evidencia guardada') } }, 'Guardar evidencia')
        ),
        ...evs.map(e => el('div', { cls: 'ev-item' }, el('small', {}, `${e.actorLabel || 'Sistema'} · ${(e.at || '').slice(0, 16).replace('T', ' ')}`), e.event))
      );
    }
    body.push(el('article', { cls: 'card' }, el('div', { cls: 'row-between' }, el('h2', { style: 'margin:0' }, cur.title || cur.id), el('span', { cls: 'pill', 'data-s': cur.state }, stateLabel(cur.state))), seg, faceBox));
  }

  vp.replaceChildren(
    el('div', { cls: 'card' },
      el('div', { cls: 'row-between' }, el('strong', {}, t('approved_prog', { done, total: tickets.length, pct })), el('span', { cls: 'muted' }, project.id.slice(0, 14))),
      el('div', { cls: 'prog-bar' }, el('i', { style: `width:${pct}%` })),
      project.goal ? el('p', { cls: 'muted prose', style: 'margin:6px 0 0' }, project.goal.slice(0, 220)) : false
    ),
    rail, ...body
  );
}
function appsScriptTemplate(bridgeId) {
  return [
    "const PUENTE_URL = 'https://www.geokatu.com/edt-api/puente/orden';",
    "const BRIDGE_ID = '" + (bridgeId || 'PEGA_TU_BRIDGE_ID') + "';",
    "const CARPETA_RAIZ = 'GEOKATU_Buzon_Gemini';",
    "",
    "function procesarBuzonEdt() {",
    "  const secret = (PropertiesService.getScriptProperties().getProperty('EDT_PUENTE_SECRET') || '').trim();",
    "  if (!secret) throw new Error('Falta EDT_PUENTE_SECRET en Propiedades del Script');",
    "  const raiz = getOrCreateFolder_(DriveApp.getRootFolder(), CARPETA_RAIZ);",
    "  const entrada = getOrCreateFolder_(raiz, 'entrada');",
    "  const salida = getOrCreateFolder_(raiz, 'salida');",
    "  const recibos = getOrCreateFolder_(salida, 'recibos');",
    "  const procesados = getOrCreateFolder_(raiz, 'procesados');",
    "  const files = entrada.getFiles();",
    "  while (files.hasNext()) {",
    "    const f = files.next();",
    "    if (!f.getName().endsWith('.json')) continue;",
    "    const rawBody = f.getBlob().getDataAsString('UTF-8');",
    "    const ts = String(Date.now());",
    "    const nonce = Utilities.getUuid();",
    "    const sig = hmacHex_(ts + '.' + nonce + '.' + rawBody, secret);",
    "    const res = UrlFetchApp.fetch(PUENTE_URL, {",
    "      method: 'post', contentType: 'application/json', muteHttpExceptions: true,",
    "      headers: { 'X-Edt-Ts': ts, 'X-Edt-Nonce': nonce, 'X-Edt-Sig': sig, 'X-Edt-Bridge-Id': BRIDGE_ID },",
    "      payload: rawBody",
    "    });",
    "    const text = res.getContentText();",
    "    upsertJson_(recibos, f.getName(), text);",
    "    try {",
    "      const parsed = JSON.parse(text);",
    "      if (parsed.ok && parsed.board && parsed.board.project) {",
    "        upsertJson_(salida, 'tablero_' + parsed.board.project.id + '.json', JSON.stringify(parsed.board, null, 2));",
    "      }",
    "    } catch (_) {}",
    "    f.moveTo(procesados);",
    "  }",
    "}",
    "function hmacHex_(msg, secret) {",
    "  return Utilities.computeHmacSha256Signature(msg, secret, Utilities.Charset.UTF_8)",
    "    .map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');",
    "}",
    "function getOrCreateFolder_(p, n) { const it = p.getFoldersByName(n); return it.hasNext() ? it.next() : p.createFolder(n); }",
    "function upsertJson_(f, n, c) { const it = f.getFilesByName(n); if (it.hasNext()) it.next().setContent(c); else f.createFile(n, c, MimeType.PLAIN_TEXT); }"
  ].join('\n');
}

function renderPuenteDriveCard() {
  const refreshKeys = async () => {
    try {
      S.bridgeLoaded = true;
      S.bridgeKeys = (await bridgeKeys({ op: 'listar' })).llaves || [];
      render();
    } catch (e) { toast(e.message); }
  };
  if (!S.bridgeLoaded) { S.bridgeLoaded = true; void refreshKeys(); }
  const lblIn = el('input', { type: 'text', placeholder: 'Nombre del puente (ej. Drive Principal)' });
  const crearLlave = async () => {
    try {
      const r = await bridgeKeys({ op: 'crear', label: lblIn.value.trim() || 'Mi puente Drive' });
      S.lastBridge = { bridgeId: r.bridgeId, secret: r.secret, label: r.label };
      lblIn.value = '';
      toast('Llave de puente creada');
      await refreshKeys();
    } catch (e) { toast(e.message); }
  };
  const copyTxt = (txt, msg) => navigator.clipboard.writeText(txt).then(() => toast(msg)).catch(() => toast('No se pudo copiar'));
  const nb = S.lastBridge;
  return el('div', { cls: 'card stack' },
    el('h2', {}, t('bridge_title')),
    el('p', { cls: 'muted' }, t('bridge_sub')),
    lblIn,
    el('div', { cls: 'row-gap' },
      el('button', { cls: 'btn primary sm', type: 'button', on: { click: crearLlave } }, t('bridge_gen')),
      el('button', { cls: 'btn ghost sm', type: 'button', on: { click: refreshKeys } }, t('bridge_refresh'))
    ),
    nb ? el('div', { cls: 'stack' },
      el('small', { cls: 'muted' }, 'Guarda el secreto ahora (no volverá a mostrarse):'),
      el('div', { cls: 'code-box', style: 'font-size:12px;word-break:break-all' }, 'Bridge ID: ' + nb.bridgeId + '\nSecret: ' + nb.secret),
      el('div', { cls: 'row-gap' },
        el('button', { cls: 'btn sm ghost', type: 'button', on: { click: () => copyTxt(nb.bridgeId, 'Bridge ID copiado') } }, 'Copiar ID'),
        el('button', { cls: 'btn sm ghost', type: 'button', on: { click: () => copyTxt(nb.secret, 'Secreto copiado') } }, 'Copiar secreto'),
        el('button', { cls: 'btn sm primary', type: 'button', on: { click: () => copyTxt(appsScriptTemplate(nb.bridgeId), 'Script listo copiado') } }, 'Copiar script listo')
      )
    ) : false,
    ...(S.bridgeKeys || []).map(k => el('div', { cls: 'ev-item row-between' },
      el('div', {},
        el('strong', {}, (k.label || 'Puente') + ' · ' + k.bridgeId),
        el('small', {}, k.active ? t('bridge_active') : t('bridge_revoked'))
      ),
      k.active ? el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => {
        try { await bridgeKeys({ op: 'revocar', bridgeId: k.bridgeId }); toast('Llave revocada'); await refreshKeys(); } catch (e) { toast(e.message); }
      } } }, t('bridge_revoke')) : false
    ))
  );
}

function renderAgentes(vp) {
  const sw = el('div', { cls: 'seg two' },
    el('button', { type: 'button', 'aria-pressed': S.agentMode === 'owner', on: { click: () => { S.agentMode = 'owner'; render(); } } }, t('seg_owner')),
    el('button', { type: 'button', 'aria-pressed': S.agentMode === 'exec', on: { click: () => { S.agentMode = 'exec'; render(); } } }, t('seg_exec'))
  );
  const box = el('div', { cls: 'stack' });
  if (S.agentMode === 'owner') {
    if (!S.proj) {
      box.append(el('div', { cls: 'card stack' }, el('p', { cls: 'muted' }, 'Abre primero un proyecto para invitar colaboradores o agentes.'),
        el('div', { cls: 'chips' }, ...S.projects.map(p => el('button', { cls: 'chip', type: 'button', on: { click: () => abrirProyecto(p.id).then(() => go('agentes')) } }, p.nombre)))
      ));
    } else {
      const sid = spaceId();
      const refreshInv = async () => { try { S.invitesLoaded = true; S.invites = (await agentLink({ op: 'listar', projectId: sid })).invitations || []; render(); } catch (e) { toast(e.message); } };
        if (!S.invitesLoaded) { S.invitesLoaded = true; void refreshInv(); }
      const mailIn = el('input', { type: 'email', placeholder: 'Correo del invitado (opcional: sin vencimiento)' });
      const genInv = async () => { try { const em = mailIn.value.trim(); const body = { op: 'crear', projectId: sid, scope: 'ejecutor', provider: 'chatgpt', draftId: crypto.randomUUID(), ...(em ? { targetEmail: em } : {}) }; const r = await agentLink(body); S.lastCode = r.code || ''; mailIn.value = ''; toast(em ? 'Código vinculado a ' + em + ' (sin vencimiento)' : 'Código clásico generado (7 días)'); await refreshInv(); } catch (e) { toast(e.message); } };
      const invCard = el('div', { cls: 'card stack' },
        el('h2', {}, 'Invitaciones · ' + S.proj.project.name),
        mailIn,
        el('div', { cls: 'row-gap' },
          el('button', { cls: 'btn primary sm', type: 'button', on: { click: genInv } }, 'Generar código'),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: refreshInv } }, 'Ver solicitudes')
        ),
        S.lastCode ? el('div', { cls: 'stack' }, el('div', { cls: 'code-box' }, S.lastCode), el('button', { cls: 'btn sm ghost', type: 'button', on: { click: () => navigator.clipboard.writeText(S.lastCode).then(() => toast('Código copiado')) } }, 'Copiar código')) : false,
        ...S.invites.filter(i => i.scope === 'ejecutor').map(i => el('div', { cls: 'ev-item row-between' },
          el('div', {}, el('strong', {}, i.requesterAlias || 'Ejecutor'), el('small', {}, i.state)),
          el('div', { cls: 'row-gap' },
            i.state === 'solicitada' ? el('button', { cls: 'btn primary sm', type: 'button', on: { click: () => agentLink({ op: 'aprobar', scope: 'ejecutor', projectId: sid, id: i.id }).then(() => { toast('Aprobado'); refreshInv(); }) } }, 'Aprobar') : false,
            ['pendiente', 'solicitada', 'aprobada'].includes(i.state) ? el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => agentLink({ op: 'revocar', projectId: sid, id: i.id }).then(() => { toast('Revocado'); refreshInv(); }) } }, t('bridge_revoke')) : false
          )
        ))
      );
      const execs = S.invites.filter(i => i.scope === 'ejecutor' && i.state === 'aprobada');
      const freeT = S.proj.tickets.filter(t => t.state === 'pendiente' && !t.asignado);
      const assignCard = el('div', { cls: 'card stack' },
        el('h2', {}, 'Asignar tarea'),
        el('h3', {}, '1. Ejecutor aprobado'),
        execs.length ? el('div', { cls: 'chips' }, ...execs.map(x => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.selExec === x.id, on: { click: () => { S.selExec = x.id; render(); } } }, x.requesterAlias || 'Ejecutor'))) : el('p', { cls: 'muted' }, 'Pulsa «Ver solicitudes» para cargar ejecutores aprobados.'),
        el('h3', {}, '2. Tarea pendiente'),
        freeT.length ? el('div', { cls: 'chips' }, ...freeT.map(t => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.selTask === t.id, on: { click: () => { S.selTask = t.id; render(); } } }, t.id + ' · ' + (t.title || '').slice(0, 22)))) : el('p', { cls: 'muted' }, 'No hay tareas pendientes libres.'),
        el('button', { cls: 'btn primary full', type: 'button', disabled: !(S.selExec && S.selTask), on: { click: async () => {
          const tk = freeT.find(t => t.id === S.selTask); if (!tk) return;
          try { await agentRun({ op: 'asignar', spaceId: sid, ticketId: tk.id, generation: S.selExec, baseRev: tk.revision, requestId: crypto.randomUUID() }); toast('Tarea asignada'); await abrirProyecto(S.proj.project.id, true); } catch (e) { toast(e.message); }
        } } }, 'Asignar tarea')
      );
      box.append(invCard, assignCard);
    }
  } else {
    const codeIn = el('input', { type: 'text', placeholder: 'Pega el código de invitación recibido' });
    const reqCard = el('div', { cls: 'card stack' },
      el('h2', {}, 'Entrar como colaborador / agente'),
      codeIn,
      el('div', { cls: 'row-gap' },
        el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => { if (!codeIn.value.trim()) return; try { await agentLink({ op: 'solicitar', code: codeIn.value.trim(), scope: 'ejecutor' }); codeIn.value = ''; toast('Solicitud enviada al propietario'); } catch (e) { toast(e.message); } } } }, 'Solicitar acceso'),
        el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => { try { S.grants = (await agentLink({ op: 'recibir' })).grants || []; render(); } catch (e) { toast(e.message); } } } }, 'Mis accesos')
      ),
      ...S.grants.filter(g => g.scope === 'ejecutor').map((g, i) => el('button', { cls: 'chip', type: 'button', on: { click: async () => { try { S.execCtx = await agentLink({ op: 'acceso', id: g.id }); S.execTask = S.execCtx.assigned?.[0]?.id || ''; S.lease = null; render(); } catch (e) { toast(e.message); } } } }, 'Abrir proyecto #' + (i + 1)))
    );
    box.append(reqCard);
    if (S.execCtx) {
      const ctx = S.execCtx, notes = el('textarea', { placeholder: 'Resultado del trabajo…' }), proof = el('textarea', { placeholder: 'Enlace o evidencia verificable…' }); const verIn = el('input', { type: 'number', value: '1', min: '1', placeholder: 'Versión (ej. 1)' }), htmlIn = el('textarea', { placeholder: 'HTML de la app (opcional, activa Entrega v2 + En vivo)…', style: 'min-height:96px;font-family:monospace;font-size:12px' });
      box.append(el('div', { cls: 'card stack' },
        el('h2', {}, ctx.project?.name || 'Proyecto asignado'),
        el('div', { cls: 'chips' }, ...(ctx.assigned || []).map(t => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.execTask === t.id, on: { click: () => { S.execTask = t.id; render(); } } }, t.id + ' · ' + (stateLabel(t.state))))),
        el('div', { cls: 'row-gap' },
          el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => { try { const r = await agentRun({ op: 'reclamar', spaceId: ctx.spaceId, ticketId: S.execTask, generation: ctx.generation, requestId: crypto.randomUUID() }); S.lease = { ticketId: S.execTask, execRev: r.execRev }; toast('Reserva tomada'); } catch (e) { toast(e.message); } } } }, 'Reclamar'),
          el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => { try { const r = await agentRun({ op: 'consultarEntrega', spaceId: ctx.spaceId, ticketId: S.execTask, generation: ctx.generation, requestId: crypto.randomUUID() }); toast(r.status === 'confirmada' ? 'Entrega confirmada en servidor' : 'Sin recibo aún'); } catch (e) { toast(e.message); } } } }, 'Comprobar entrega')
        ),
        notes, proof, verIn, htmlIn,
        el('button', { cls: 'btn primary full', type: 'button', on: { click: async () => { if (!S.lease) return toast('Primero reclama la tarea'); try { const body = { op: 'entregar', spaceId: ctx.spaceId, ticketId: S.lease.ticketId, generation: ctx.generation, execRev: S.lease.execRev, notes: notes.value, proof: proof.value, requestId: crypto.randomUUID() }; if (htmlIn.value.trim()) body.delivery = await buildDeliveryV2(htmlIn.value, verIn.value); const r = await agentRun(body); S.lease = null; notes.value = proof.value = htmlIn.value = ''; toast(r.previewId ? 'Entrega v2 registrada: ' + r.previewId : 'Entrega registrada'); } catch (e) { toast(e.message); } } } }, 'Devolver para revisión')
      ));
    }
  }
  box.append(renderPuenteDriveCard());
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

function modalCuenta() {
  const setTheme = th => { S.theme = th; localStorage.setItem('edt_theme', th); document.documentElement.dataset.theme = th; close(); modalCuenta(); };
  const close = openModal('Mi cuenta', el('div', { cls: 'stack' },
    el('p', { cls: 'eyebrow', style: 'margin:0' }, 'SESIÓN ACTIVA'),
    el('strong', {}, S.user?.email || 'Cuenta GEOKATU'),
    el('h3', {}, 'Apariencia'),
    el('div', { cls: 'seg two' },
      el('button', { type: 'button', 'aria-pressed': S.theme === 'dark', on: { click: () => setTheme('dark') } }, 'Oscuro'),
      el('button', { type: 'button', 'aria-pressed': S.theme === 'light', on: { click: () => setTheme('light') } }, 'Claro')
    ),
    (!S.user?.emailVerified ? el('button', { cls: 'btn ghost full', type: 'button', on: { click: async () => { try { await resendVerification(); toast('Correo de verificación reenviado'); } catch (e) { toast(e.message); } } } }, 'Reenviar correo de verificación') : false),
    el('button', { cls: 'btn primary full', type: 'button', on: { click: () => { close(); logout(); } } }, 'Cerrar sesión')
  ));
}

function modalHistorial() {
  if (!S.proj) return toast('Abre un proyecto para ver su historial');
  let tab = 'evs';
  const box = el('div', { cls: 'stack' });
  const paint = () => {
    const sw = el('div', { cls: 'seg two' },
      el('button', { type: 'button', 'aria-pressed': tab === 'evs', on: { click: () => { tab = 'evs'; paint(); } } }, 'Actividad (' + (S.proj.events || []).length + ')'),
      el('button', { type: 'button', 'aria-pressed': tab === 'done', on: { click: () => { tab = 'done'; paint(); } } }, 'Concluidos (' + S.proj.tickets.filter(t => t.state === 'aprobado').length + ')')
    );
    const list = tab === 'evs'
      ? (S.proj.events || []).slice(0, 60).map(e => el('div', { cls: 'ev-item' },
          el('small', {}, (e.ticketId || e.ticket || 'Proyecto') + ' · ' + (e.actorLabel || 'Sistema') + ' · ' + (e.at || '').slice(0, 16).replace('T', ' ')),
          e.event))
      : S.proj.tickets.filter(t => t.state === 'aprobado').map(t => el('button', { cls: 'btn proj-card', type: 'button', on: { click: () => { S.tid = t.id; S.view = 'proyecto'; close(); render(); } } },
          el('strong', {}, t.id + ' · ' + (t.title || '')), el('span', { cls: 'pill', 'data-s': 'aprobado' }, 'Aprobado')));
    box.replaceChildren(sw, ...(list.length ? list : [el('p', { cls: 'muted' }, 'Sin registros todavía.')]));
  };
  paint();
  const close = openModal('Historial · ' + S.proj.project.name, box);
}

function modalInspectorElemento(info) {
  const tickets = S.proj?.tickets || [];
  const compId = (info.componentId || '').trim();
  const compHist = compId ? (S.proj?.componentHistory?.[compId] || []) : [];
  const routeKey = (info.path || '/').replace(/^\/+/, '').toLowerCase();
  const tokens = [compId, routeKey, info.id, info.cls].filter(Boolean).map(x => x.toLowerCase());
  const related = tickets.filter(t => {
    const hay = [t.id, t.title, t.goal, ...(t.files || []), ...(t.lastDelivery?.changes || []).map(c => c.componentId)].join(' ').toLowerCase();
    return tokens.some(k => k.length > 2 && hay.includes(k));
  });
  const list = related.length ? related : tickets.slice(0, 6);
  const box = el('div', { cls: 'stack' });
  const paint = () => {
    const refText = S.refs.length ? 'Referencias activas: ' + S.refs.join(', ') : 'Sin tickets referenciados aún.';
    box.replaceChildren(
      el('div', { cls: 'ev-item' },
        el('small', {}, compId ? 'Componente ' + compId + ' · ' + info.path : 'Elemento en ' + info.path),
        el('strong', {}, info.selector),
        info.label ? el('div', { cls: 'muted' }, info.label) : false
      ),
      el('p', { cls: 'muted', style: 'margin:0' }, refText),
      el('button', { cls: 'btn primary full', type: 'button', on: { click: () => {
        close();
        if (!S.proj) return toast('Abre un proyecto primero');
        const refsLine = S.refs.length ? '\nReferencias: ' + S.refs.join(', ') : '';
        modalNuevoTicket({
          title: 'Ajuste en ' + (compId || info.path) + ' (' + (info.label || info.selector).slice(0, 28) + ')',
          goal: (compId ? 'Componente (data-edt-id): ' + compId + '\n' : '') + 'Ruta: ' + info.path + '\nSelector: ' + info.selector + (info.label ? '\nTexto: ' + info.label : '') + refsLine + '\n\nCambio solicitado:'
        });
      } } }, 'Crear ticket sobre este elemento'),
      ...(compHist.length ? [
        el('h3', {}, 'Historial exacto de ' + compId),
        ...compHist.map(h => el('div', { cls: 'ev-item' },
          el('small', {}, 'V' + (h.version || '?') + ' · ' + h.ticketId + ' · ' + (h.actorLabel || 'Agente') + ' · ' + (h.action || '')),
          h.summary || h.selector || h.route || 'Modificación registrada'
        ))
      ] : []),
      el('h3', {}, related.length ? 'Tickets relacionados (referenciar)' : 'Tickets del proyecto (referenciar)'),
      ...list.map(t => {
        const isRef = S.refs.includes(t.id);
        return el('div', { cls: 'ev-item row-between' },
          el('div', {}, el('strong', {}, t.id + ' · ' + (t.title || '').slice(0, 36)), el('small', {}, stateLabel(t.state))),
          el('button', { cls: isRef ? 'btn primary sm' : 'btn ghost sm', type: 'button', on: { click: () => {
            S.refs = isRef ? S.refs.filter(x => x !== t.id) : [...S.refs, t.id];
            paint();
          } } }, isRef ? 'Referenciado' : 'Referenciar')
        );
      })
    );
  };
  paint();
  const close = openModal('Inspector visual', box);
}

function attachLiveInspector(frame) {
  let doc;
  try { doc = frame.contentDocument; } catch { return; }
  if (!doc || !doc.body) return;
  if (doc.__gkInspectorAttached) { doc.__gkEditMode = S.editMode; return; }
  doc.__gkInspectorAttached = true;
  doc.__gkEditMode = S.editMode;
  let lastEl = null;
  const stop = e => {
    if (!doc.__gkEditMode) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    if (e.type !== 'click') return;
    if (lastEl?.style) lastEl.style.outline = '';
    const n = e.target?.closest?.('[data-edt-id]') || e.target;
    lastEl = n;
    if (n?.style) n.style.outline = '2px solid #ff6b00';
    const tag = (n?.tagName || 'div').toLowerCase();
    const id = n?.id ? '#' + n.id : '';
    const clsRaw = typeof n?.className === 'string' ? n.className.trim() : '';
    const cls = clsRaw ? '.' + clsRaw.split(/\s+/).slice(0, 2).join('.') : '';
    modalInspectorElemento({
      componentId: n?.getAttribute?.('data-edt-id') || '',
      path: frame.contentWindow?.location?.pathname || S.liveUrl,
      selector: tag + id + cls, id: n?.id || '', cls: clsRaw.split(/\s+/)[0] || '',
      label: (n?.innerText || n?.getAttribute?.('aria-label') || n?.getAttribute?.('placeholder') || '').trim().slice(0, 60)
    });
  };
  doc.addEventListener('click', stop, true);
  doc.addEventListener('submit', stop, true);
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
  } catch (e) { toast('Error cargando versión: ' + e.message); }
}

function renderVivo(vp) {
  const vers = S.proj?.versions || {};
  const slots = [['enRevision', 'En revisión'], ['aprobada', 'Aprobada'], ['publicada', 'Publicada']].filter(([k]) => !!vers[k]);
  if (!S.liveSlot && slots.length) {
    S.liveSlot = slots[0][0];
    void cargarVersionEnVivo(slots[0][0], vers[slots[0][0]]);
  }
  const useSandbox = !!S.liveHtml && S.liveSlot !== 'local';
  const frame = useSandbox
    ? el('iframe', { cls: 'live-frame' + (S.editMode ? ' edit-on' : ''), sandbox: 'allow-scripts', srcdoc: buildSandboxedDoc(S.liveHtml, S.liveSession, spaceId(), S.editMode), title: 'Vista previa aislada' })
    : el('iframe', { cls: 'live-frame' + (S.editMode ? ' edit-on' : ''), src: S.liveUrl, title: 'Vista en vivo' });
  S.liveFrame = frame;
  if (!useSandbox) frame.addEventListener('load', () => attachLiveInspector(frame));

  const toggleEdit = () => {
    S.editMode = !S.editMode;
    frame.classList.toggle('edit-on', S.editMode);
    if (useSandbox) frame.contentWindow?.postMessage({ type: 'edt:mode', sessionId: S.liveSession, editMode: S.editMode }, '*');
    else attachLiveInspector(frame);
    toast(S.editMode ? 'Modo edición activo: toca cualquier elemento' : 'Modo navegación normal');
    render();
  };

  const controls = [];
  if (slots.length) {
    const curPreviewId = vers[S.liveSlot] || '';
    controls.push(el('div', { cls: 'chips' },
      ...slots.map(([k, lbl]) => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.liveSlot === k, on: { click: () => cargarVersionEnVivo(k, vers[k]) } }, lbl + ' · ' + vers[k])),
      el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.liveSlot === 'local', on: { click: () => { S.liveSlot = 'local'; render(); } } }, 'Rutas locales')
    ));
    controls.push(el('div', { cls: 'row-gap' },
      el('button', { cls: S.editMode ? 'btn primary sm' : 'btn ghost sm', type: 'button', on: { click: toggleEdit } }, S.editMode ? 'Edición: ON' : 'Modo edición'),
      curPreviewId && S.liveSlot !== 'publicada' ? el('button', { cls: 'btn primary sm', type: 'button', on: { click: async () => {
        try { await syncApi({ action: 'publicarVersionEdt', projectId: spaceId(), previewId: curPreviewId }); toast('Versión publicada: ' + curPreviewId); await abrirProyecto(S.proj.project.id, true); } catch (e) { toast(e.message); }
      } } }, 'Publicar esta versión') : false,
      vers.anteriorPublicada ? el('button', { cls: 'btn ghost sm', type: 'button', on: { click: async () => {
        try { const r = await syncApi({ action: 'recuperarVersionEdt', projectId: spaceId() }); toast('Recuperada: ' + r.publicada); await abrirProyecto(S.proj.project.id, true); } catch (e) { toast(e.message); }
      } } }, 'Recuperar anterior') : false
    ));
  } else {
    const urlIn = el('input', { type: 'text', value: S.liveUrl, placeholder: '/pos, /mapatienda, /piro-shell…' });
    const loadPath = p => { const c = p.startsWith('/') ? p : '/' + p; S.liveUrl = c; urlIn.value = c; frame.src = c; };
    controls.push(
      el('div', { cls: 'live-bar' }, urlIn, el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => loadPath(urlIn.value.trim() || '/') } }, 'Ir'), el('button', { cls: S.editMode ? 'btn primary sm' : 'btn ghost sm', type: 'button', on: { click: toggleEdit } }, S.editMode ? 'Edición: ON' : 'Modo edición')),
      el('div', { cls: 'chips' }, ...['/pos', '/mapatienda', '/inventario', '/piro-shell', '/edt'].map(r => el('button', { cls: 'chip', type: 'button', 'aria-pressed': S.liveUrl === r, on: { click: () => loadPath(r) } }, r)))
    );
  }
  vp.replaceChildren(el('div', { cls: 'live-wrap' }, el('div', { cls: 'stack' }, ...controls), frame));
}

function go(v) { S.view = v; render(); }
function render() {
  const vp = $('viewport'), act = $('hdr-actions'); act.replaceChildren();
  $('btn-back').hidden = S.view === 'inicio';
  if (S.view === 'proyecto' && S.proj) {
    bind($('hdr-title'), 'text', S.proj.project.name);
    $('hdr-sub').textContent = tCount(S.proj.tickets.length, 'mission_one', 'mission_many');
    act.append(
      el('button', { cls: 'btn primary sm', type: 'button', on: { click: modalNuevoTicket } }, '+ Ticket'),
      el('button', { cls: 'btn ghost sm', type: 'button', on: { click: () => abrirProyecto(S.proj.project.id, true) } }, 'Sync')
    );
  } else {
    $('hdr-title').textContent = S.view === 'agentes' ? t('hdr_agentes') : S.view === 'vivo' ? t('hdr_vivo') : 'EDT Studio';
    $('hdr-sub').textContent = t('hdr_sub_live');
  }
  act.append(
    el('button', { cls: 'btn ghost sm', type: 'button', 'aria-label': 'Idioma / Language', on: { click: toggleLang } }, getLang() === 'es' ? 'EN' : 'ES'),
    el('button', { cls: 'btn ghost hdr-icon', type: 'button', 'aria-label': 'Historial y notificaciones', on: { click: modalHistorial } },
      svgIcon(['M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9', 'M13.73 21a2 2 0 0 1-3.46 0']),
      (S.proj?.events?.length ? el('i', { cls: 'hdr-dot' }) : false)
    ),
    el('button', { cls: 'btn ghost hdr-icon', type: 'button', 'aria-label': 'Mi cuenta', on: { click: modalCuenta } },
      svgIcon(['M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z', 'M4 21v-2a8 8 0 0 1 16 0v2'])
    )
  );
  for (const b of $('dock').querySelectorAll('button')) {
    if (b.dataset.nav === S.view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  if (S.view === 'inicio') renderInicio(vp);
  else if (S.view === 'proyecto') renderProyecto(vp);
  else if (S.view === 'agentes') renderAgentes(vp);
  else renderVivo(vp);
  vp.scrollTop = 0;
}

async function abrirProyecto(id, silent = false) {
  if (!silent) toast('Abriendo proyecto…');
  try {
    S.proj = await syncApi({ action: 'abrirProyectoEdt', projectId: id });
    S.invites = []; S.invitesLoaded = false; S.selExec = ''; S.selTask = ''; S.liveHtml = ''; S.liveMeta = null; S.liveSlot = '';
    if (!silent) S.view = 'proyecto';
    render();
  } catch (e) { toast('Error abriendo proyecto: ' + e.message); }
}

async function cargarEntrada(openId = null) {
  $('auth-msg').textContent = 'Cargando tu estudio…';
  try {
    const d = await syncApi({ action: 'abrirEntradaEdt' });
    S.projects = d.proyectos || [];
    $('auth-view').hidden = true; $('app-shell').hidden = false;
    if (openId) await abrirProyecto(openId); else render();
  } catch (e) {
    $('auth-view').hidden = false; $('app-shell').hidden = true;
    $('auth-actions').hidden = true; $('auth-err-box').hidden = false;
    $('auth-msg').textContent = 'Error cargando espacio: ' + e.message;
  }
}

$('btn-back').onclick = () => go('inicio');
for (const b of $('dock').querySelectorAll('button')) b.onclick = () => go(b.dataset.nav);
$('btn-google').onclick = async () => { $('auth-msg').textContent = 'Abriendo Google…'; try { await loginGoogle(); } catch (e) { $('auth-msg').textContent = 'Error Google: ' + (e.code || e.message); } };
$('btn-toggle-reg').onclick = () => { S.regMode = !S.regMode; $('btn-email-go').textContent = S.regMode ? 'Crear cuenta' : 'Entrar con correo'; $('btn-toggle-reg').textContent = S.regMode ? 'Ya tengo cuenta' : 'Crear cuenta con correo'; };
$('form-email').onsubmit = async e => { e.preventDefault(); $('auth-msg').textContent = 'Procesando…'; try { if (S.regMode) { await registerEmail($('in-email').value, $('in-pass').value); $('auth-msg').textContent = 'Cuenta creada. Verifica tu correo y pulsa Reintentar.'; } else await loginEmail($('in-email').value, $('in-pass').value); } catch (err) { $('auth-msg').textContent = 'Error: ' + (err.code || err.message); } };
$('btn-retry').onclick = () => cargarEntrada();
$('btn-auth-out').onclick = () => logout();

bootFirebase(u => {
  S.user = u;
  if (!u) { $('app-shell').hidden = true; $('auth-view').hidden = false; $('auth-actions').hidden = false; $('auth-err-box').hidden = true; $('auth-msg').textContent = ''; return; }
  if (!u.emailVerified) { $('app-shell').hidden = true; $('auth-view').hidden = false; $('auth-actions').hidden = true; $('auth-err-box').hidden = false; $('auth-msg').textContent = 'Confirma tu correo electrónico para entrar.'; return; }
  cargarEntrada();
}).catch(e => { $('auth-msg').textContent = 'Error arranque: ' + e.message; });

$('btn-reset-pass')?.addEventListener('click', async () => {
  const em = $('in-email')?.value?.trim();
  if (!em) return toast('Escribe primero tu correo electrónico');
  try { await resetPassword(em); toast('Te enviamos un enlace para restablecer tu contraseña'); } catch (e) { toast(e.message); }
});


applyStaticI18n();
if ($('btn-lang-auth')) $('btn-lang-auth').addEventListener('click', toggleLang);

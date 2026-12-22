# GWA-11 · Notas de ingeniería para el piloto

## Trayecto real

1. waWebhook conserva la comprobación GET y la firma HMAC sobre el cuerpo original. El POST autenticado resuelve el comercio por Phone Number ID. Una transacción crea el evento de deduplicación, el índice de chat, la sesión comercial y la entrada cifrada. La respuesta HTTP 200 confirma recepción, no entrega al consumidor.
2. waAtender recibe por Eventarc el alta de la entrada. Comprueba titular, estado, versión del control humano, cuota y frecuencia. El turno vigente puede reunir fragmentos pendientes próximos de los últimos 3,5 segundos. No espera artificialmente una pausa del usuario. No garantiza que todos los mensajes de una ráfaga se agrupen.
3. Las reglas consideran saludos aislados, preguntas compuestas y contenido de mayor riesgo. Solo se seleccionan respuestas activas aprobadas o personalizadas. Faltantes de variables, cancelaciones, reclamaciones, pagos y dudas pasan al dueño. Hay acuses fijos de sistema para estas derivaciones. El usuario debe saber que habla con un asistente.
4. Ante ambigüedad y con autorización, el proveedor recibe una consulta reducida, con enmascaramiento básico, y hasta 12 opciones. El modelo propone hasta dos índices. No genera el mensaje final ni ejecuta herramientas. Un índice fuera del banco dispara revisión humana. El mecanismo reduce invenciones, pero todavía puede elegir una plantilla equivocada. Sin historial completo, algunas referencias como «el segundo» necesitan atención humana.
5. Se reserva capacidad antes de llamar. Se descuenta el uso informado por categoría si llega respuesta. Los fallos sin contabilidad fiable retienen la reserva por prudencia hasta la conciliación o el cambio de período. Revisar reserva y errores_ia si la cuota aparece agotada. La cuota cuenta tokens, no constituye un tope duro de gasto en moneda. Configura alertas y controles de presupuesto también en el proveedor.
6. Se vuelve a comprobar el control y la ventana en servidor antes de registrar el intento de envío. El ID de salida es estable. Si la petición ya salió, no puede retirarse. No se reintenta automáticamente un envío ambiguo. Los estados se actualizan mediante el webhook cuando la referencia ya está disponible. Si el estado llega antes de grabar la referencia, podría quedarse en aceptado. Revisar manualmente los estados en curso o inciertos. Un rechazo no se presenta como entrega.
7. waPortalApi atiende POST autenticados bajo /api/wa/v11/ para inicio, finalizar, historial, control, enviar, meta, proveedor y configurar. El titular se deriva del ID token y el destinatario del índice de chat. El navegador no elige un número arbitrario. Los secretos no se devuelven al cliente.

La versión anterior del motor se conserva para compatibilidad de módulos y regresión. El webhook y el simulador desplegados desde index.js usan el motor v11. La pestaña de pedidos conserva la lectura de registros existentes. En esta primera versión la IA no registra nuevas preórdenes, no completa reservas ni confirma existencias. Las solicitudes transaccionales se entregan al titular para evitar acciones no autorizadas. Los archivos multimedia se identifican como adjuntos, sin descarga, transcripción ni visualización. Sin coexistencia el cliente deberá escribir el detalle. No hay notificaciones push con el portal cerrado.

## Privacidad y continuidad

Guardar solo metadatos no permite recuperar un mensaje recibido con el celular apagado. La opción de esta entrega utiliza una bandeja temporal cifrada. El navegador muestra el texto en memoria y limpia el hilo al cambiar de cuenta. No se guarda el cuerpo nuevo en localStorage ni en una base local de conversaciones. Perfil, encuestas, borradores, datos de autenticación y cola de configuración tienen un ciclo distinto. No se ha hecho una limpieza retroactiva de cachés ni de datos antiguos.

| Grupo en Firestore | Uso y acceso | Vencimiento previsto |
|---|---|---|
| wa11_text | Cuerpo cifrado, dirección, fecha y estado. Solo servidor | 24 h por mensaje |
| wa11_chats | Últimos cuatro dígitos, dirección cifrada, control y tiempos. Titular y servidor | 48 h tras la última entrada |
| wa11_receipts | Relación opaca con estados de Meta | 24 h |
| wa11_signup | Autorización de uso único vinculada al UID | 15 min, campo vence |
| wa_eventos_dedupe | Identificador derivado de la entrada | 72 h para nuevas entradas |
| wa_telemetria_uso | Contadores de frecuencia y agregados mensuales | Solo los contadores breves reciben expiresAt |
| wa11_sim | Agregados de pruebas sin transcripciones | Retención administrativa |
| wa11_accounts, wa11_numbers, wa11_settings, wa_tenants y bóveda | Vinculación, configuración y credenciales | Mientras se presta el servicio, con baja administrada |

El endpoint excluye mensajes vencidos aunque la eliminación física siga pendiente. La pantalla renueva la visibilidad periódicamente. El filtrado de caducidad requiere hora correcta del equipo para la vista en vivo. La eliminación de Firestore por TTL no es instantánea. La primera pantalla del hilo carga los 60 últimos mensajes con paginación. El índice usa escucha en tiempo real. Un historial abierto puede volver a la página más reciente al recibir novedades.

El cifrado reutiliza la bóveda AES-GCM de la aplicación. El servidor tiene capacidad de descifrar para responder al titular. No es cifrado de extremo a extremo dentro de KATU. No se copian chats antiguos de wa_conversaciones. Evalúa la retención de esa colección, exportaciones, copias, registros, eventos, datos de Meta y proveedores por separado. El enmascaramiento de números largos, URL y correos no garantiza anonimización. OpenAI usa store=false, lo cual no elimina por sí solo los registros del proveedor. No habilites IA para datos sensibles sin evaluar finalidad y condiciones.

La ventana de envío de texto se renueva con cada entrada del cliente. La sesión comercial de cuota dura 24 h fijas desde su apertura. El mes cambia a medianoche de Bogotá. Una sesión que supera la cuota permanece visible para el dueño. La métrica de sesiones recibidas puede superar el cupo automático. En planes antiguos se leen los alias max_conversaciones_mes y max_tokens_mes. La consola escribe conversaciones_24h_mes y tokens_mes. Si faltan ambos topes, el motor v11 usa 500 sesiones y 1.500.000 tokens. Los paneles administrativos heredados muestran hasta 200 registros por consulta.

## Validación y alcance

- La carpeta pruebas contiene la salida TAP de la suite local, una captura del flujo simulado y el ensayo de navegador. Las pruebas antiguas de autenticación se adaptaron a UID, SDK local, dominios ya usados por la aplicación y aprobación explícita de la plantilla de prueba. Los tests antiguos del motor GWA-10 no acreditan las capacidades de la nueva ruta. El archivo test/v11.test.js comprueba los nuevos contratos.
- Para repetir la prueba de interfaz desde la raíz del checkout usa `npm ci --prefix docs/gwa11/pruebas` y `node docs/gwa11/pruebas/ui.mjs` en Linux compatible con Chromium. Usa sustitutos de Firebase, Meta y API. No se envían datos reales.
- La verificación local no incluye permisos de producción, aprobación de Meta, canje real de credenciales, recorrido de Eventarc desplegado, facturas, cuentas reales, entrega al teléfono, limpieza nativa de TTL ni cobros. No se ejecutó publicación. Las pruebas de Firestore se hicieron con Java 21, emulador 1.19.8 y Node 22.24.0 y 24. La evidencia TAP corresponde a Node 22, el runtime configurado para Firebase.
- Los SDK Firebase Web Compat 10.14.1 se incluyen en public/wa-cmv/sdk desde www.gstatic.com/firebasejs/10.14.1. Firebase Hosting suministra /__/firebase/init.js. El SDK JS de Meta se carga al preparar el alta. Verifica la lista de dominios permitidos, la política de ventanas emergentes y las reglas CSP de tu alojamiento.

## Referencias

- [Meta para proveedores de WhatsApp](https://developers.facebook.com/documentation/business-messaging/whatsapp/overview/)
- [Migración de Embedded Signup v4](https://help.twilio.com/articles/54890520784027)
- [Registro de línea en la colección de Meta](https://www.postman.com/meta/whatsapp-business-platform/request/mk4p87j/register-phone-number)
- [Versiones de Graph API](https://developers.facebook.com/docs/graph-api/changelog/versions/)
- [Política de WhatsApp](https://business.whatsapp.com/policy)
- [Precios y capacidades de GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna)
- [Datos en la API de OpenAI](https://developers.openai.com/api/docs/guides/your-data)
- [Tarifas de Gemini](https://ai.google.dev/gemini-api/docs/pricing)
- [Caducidad en Firestore](https://firebase.google.com/docs/firestore/ttl)
